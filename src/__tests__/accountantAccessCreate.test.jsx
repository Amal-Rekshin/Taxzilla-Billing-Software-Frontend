// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CreateShareLink from '../components/views/utilities/accountantAccess/CreateShareLink';
import { REPORT_CATEGORIES } from '../features/reports/reportCatalog';
import api from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FIRM_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const FIRM_C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OPTIONS = {
  creator: { id: 'u', name: 'Asha', role: 'ADMIN' },
  dataScope: 'ADMIN_HIERARCHY',
  dataScopeLabel: "Admin's own data and their Users' data",
  adminCount: 0,
  userCount: 2,
  maxLinkDays: 365,
  categories: ['transaction', 'gst'],
  firms: [
    { id: FIRM_A, name: 'Alpha Traders', categories: ['transaction', 'gst'], canExport: true },
    { id: FIRM_B, name: 'Beta Exports', categories: ['transaction'], canExport: true },
    { id: FIRM_C, name: 'Gamma (no reports)', categories: [], canExport: false },
  ],
};
const expectedReports = REPORT_CATEGORIES.filter((c) => ['transaction', 'gst'].includes(c.key)).flatMap((c) => c.reports);

let container;
let root;

async function render(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(element); });
  await act(async () => { await Promise.resolve(); });
}

function type(id, value) {
  const input = container.querySelector(`#${id}`);
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

const button = (text) => Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes(text));

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  vi.restoreAllMocks();
});

describe('Create sharing link', () => {
  it('offers every report the creator may share, all selected by default, grouped by category', async () => {
    vi.spyOn(api.accountantAccess, 'options').mockResolvedValue(OPTIONS);
    await render(<CreateShareLink onDone={() => {}} onCancel={() => {}} />);
    expect(container.textContent).toContain(`${expectedReports.length} of ${expectedReports.length} reports selected in 2 categories`);
    expect(container.textContent).toContain('Transaction Reports');
    expect(container.textContent).toContain('GST Reports');
    expect(container.textContent).not.toContain('Item / Stock Reports');
    expect(container.textContent).toContain('Not shareable (no report access): Gamma (no reports)');
    expect(container.textContent).toContain('Available in 1 of 2 selected firms');

    await act(async () => { button('Select none').click(); });
    expect(container.textContent).toContain(`0 of ${expectedReports.length} reports selected`);
    await act(async () => { button('Select all').click(); });
    expect(container.textContent).toContain(`${expectedReports.length} of ${expectedReports.length} reports selected`);
  });

  it('validates the recipient and sends only the selected, authorised firms and reports', async () => {
    vi.spyOn(api.accountantAccess, 'options').mockResolvedValue(OPTIONS);
    const create = vi.spyOn(api.accountantAccess, 'createLink').mockResolvedValue({
      url: '/shared/reports#t=' + 'a'.repeat(43),
      link: { summary: { id: 'l1', recipientName: 'CA Mehta', recipientEmail: 'ca@example.com' } },
    });
    await render(<CreateShareLink onDone={() => {}} onCancel={() => {}} />);

    await act(async () => { container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(create).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Enter the CA or accountant’s name.');
    expect(container.textContent).toContain('Enter a valid email address.');

    await act(async () => {
      type('share-recipientName', 'CA Mehta');
      type('share-recipientEmail', 'ca@example.com');
    });
    await act(async () => { container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(create).toHaveBeenCalledTimes(1);
    const payload = create.mock.calls[0][0];
    expect(payload.firmIds.sort()).toEqual([FIRM_A, FIRM_B].sort());
    expect(payload.reports).toHaveLength(expectedReports.length);
    expect(payload.reports.every((r) => ['transaction', 'gst'].includes(r.categoryKey))).toBe(true);
    expect(payload.passcode).toBeNull();
    expect(container.querySelector('#share-created-url').value).toBe(`${window.location.origin}/shared/reports#t=${'a'.repeat(43)}`);
    expect(container.textContent).toContain('You can copy it again any time from the link’s details');
  });

  async function createFilled() {
    await render(<CreateShareLink onDone={() => {}} onCancel={() => {}} />);
    await act(async () => {
      type('share-recipientName', 'CA Mehta');
      type('share-recipientEmail', 'ca@example.com');
    });
    await act(async () => { container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  }
  const waitForPoll = () => act(async () => { await new Promise((r) => setTimeout(r, 1150)); });
  const CREATED = {
    url: '/shared/reports#t=' + 'b'.repeat(43),
    link: { summary: { id: 'l2', recipientName: 'CA Mehta', recipientEmail: 'ca@example.com' }, dataPreparing: true, snapshot: null },
  };

  it('shows the link at once while the report data is prepared in the background, then confirms it is ready', async () => {
    vi.spyOn(api.accountantAccess, 'options').mockResolvedValue(OPTIONS);
    vi.spyOn(api.accountantAccess, 'createLink').mockResolvedValue(CREATED);
    const getLink = vi.spyOn(api.accountantAccess, 'getLink').mockResolvedValue({
      ...CREATED.link, dataPreparing: false, snapshot: { status: 'READY', version: 1, rowCount: 256, firmCount: 2 },
    });
    await createFilled();
    expect(container.querySelector('#share-created-url').value).toContain('#t=' + 'b'.repeat(43));
    expect(container.querySelector('[data-testid="share-data-preparing"]').textContent).toContain('You can copy and send the link now');
    await waitForPoll();
    expect(getLink).toHaveBeenCalledWith('l2');
    expect(container.querySelector('[data-testid="share-data-preparing"]')).toBeNull();
    expect(container.querySelector('[data-testid="share-data-ready"]').textContent).toContain('256 records from 2 firms');
  });

  it('reports a failed preparation and retries it with Refresh', async () => {
    vi.spyOn(api.accountantAccess, 'options').mockResolvedValue(OPTIONS);
    vi.spyOn(api.accountantAccess, 'createLink').mockResolvedValue(CREATED);
    vi.spyOn(api.accountantAccess, 'getLink').mockResolvedValue({
      ...CREATED.link, dataPreparing: false, snapshot: { status: 'FAILED', version: 1, errorMessage: 'Share fewer firms per link.' },
    });
    const refresh = vi.spyOn(api.accountantAccess, 'refreshLink').mockResolvedValue({
      ...CREATED.link, dataPreparing: false, snapshot: { status: 'READY', version: 2, rowCount: 10, firmCount: 1 },
    });
    await createFilled();
    await waitForPoll();
    expect(container.querySelector('[data-testid="share-data-failed"]').textContent).toContain('Share fewer firms per link.');
    await act(async () => { button('Try again').click(); });
    expect(refresh).toHaveBeenCalledWith('l2');
    expect(container.querySelector('[data-testid="share-data-ready"]').textContent).toContain('10 records from 1 firm.');
  });
});
