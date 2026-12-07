// @vitest-environment jsdom
// Link details: the creator copies the link address again in one click (the server records it in the activity);
// supervisors never see it; links created before addresses were kept offer a new address instead.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShareLinkDetail from '../components/views/utilities/accountantAccess/ShareLinkDetail';
import api from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const LINK_ID = '11111111-2222-4333-8444-555555555555';
const ADDRESS = 'https://taxzilla.example/shared/reports#t=VACQywK2ZdJE1ejx';

const detail = ({ summary: summaryOverrides = {}, ...overrides } = {}) => ({
  summary: {
    id: LINK_ID, recipientName: 'CA Rao', recipientEmail: 'rao@ca.example', status: 'ACTIVE', own: true, canManage: true,
    creator: { name: 'Asha', role: 'ADMIN', email: 'asha@t.in' }, passcodeProtected: false, viewCount: 0, reportCount: 1,
    createdAt: '2026-12-02T10:00:00Z', expiresAt: '2027-01-01T10:00:00Z', ...summaryOverrides,
  },
  firms: [], reports: [], categories: [], dataScopeLabel: 'Own data',
  snapshot: { status: 'READY', version: 1, dataAsOf: '2026-12-02T10:00:00Z', memberCount: 1, rowCount: 3 },
  dataPreparing: false,
  addressAvailable: true,
  ...overrides,
});

let container;
let root;
let clipboard;

async function render(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(element));
  for (let i = 0; i < 4; i += 1) await act(async () => {});
}
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes(text));
const addressInput = () => container.querySelector(`#share-link-address-${LINK_ID}`);

beforeEach(() => {
  clipboard = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: clipboard }, configurable: true });
  vi.spyOn(api.accountantAccess, 'activity').mockResolvedValue({ content: [], totalPages: 0 });
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  vi.restoreAllMocks();
});

describe('Link details — link address', () => {
  it('the creator copies the address in one click; it is fetched once and the activity is refreshed', async () => {
    vi.spyOn(api.accountantAccess, 'getLink').mockResolvedValue(detail());
    const getAddress = vi.spyOn(api.accountantAccess, 'getLinkAddress').mockResolvedValue({ url: ADDRESS });
    await render(<ShareLinkDetail linkId={LINK_ID} />);

    expect(container.querySelector('[data-testid="link-address"]')).not.toBeNull();
    expect(addressInput().value).not.toContain('#t='); // not loaded (or logged) until asked for
    expect(getAddress).not.toHaveBeenCalled();
    const activityCalls = api.accountantAccess.activity.mock.calls.length;

    await act(async () => button('Copy link').click());
    expect(getAddress).toHaveBeenCalledWith(LINK_ID);
    expect(clipboard).toHaveBeenCalledWith(ADDRESS);
    expect(addressInput().value).toBe(ADDRESS);
    expect(button('Copied')).toBeTruthy();
    expect(api.accountantAccess.activity.mock.calls.length).toBeGreaterThan(activityCalls);

    await act(async () => container.querySelector('[data-testid="copy-link-address"]').click());
    expect(getAddress).toHaveBeenCalledTimes(1);
    expect(clipboard).toHaveBeenCalledTimes(2);
  });

  it('when the browser blocks the copy, the address is shown selected so it can be copied by hand', async () => {
    vi.spyOn(api.accountantAccess, 'getLink').mockResolvedValue(detail());
    vi.spyOn(api.accountantAccess, 'getLinkAddress').mockResolvedValue({ url: ADDRESS });
    clipboard.mockRejectedValue(new Error('NotAllowedError'));
    await render(<ShareLinkDetail linkId={LINK_ID} />);
    await act(async () => button('Copy link').click());
    expect(addressInput().value).toBe(ADDRESS);
    expect(document.activeElement === addressInput() || addressInput().selectionEnd > 0).toBe(true);
  });

  it('is not offered to a supervisor viewing someone else’s link, nor for a revoked link', async () => {
    vi.spyOn(api.accountantAccess, 'getLink').mockResolvedValue(detail({ addressAvailable: false, summary: { own: false } }));
    const getAddress = vi.spyOn(api.accountantAccess, 'getLinkAddress');
    await render(<ShareLinkDetail linkId={LINK_ID} />);
    expect(container.querySelector('[data-testid="link-address"]')).toBeNull();
    expect(container.querySelector('[data-testid="link-address-unavailable"]')).toBeNull();
    expect(getAddress).not.toHaveBeenCalled();

    await act(async () => root.unmount());
    container.remove();
    api.accountantAccess.getLink.mockResolvedValue(detail({ addressAvailable: false, summary: { status: 'REVOKED' } }));
    await render(<ShareLinkDetail linkId={LINK_ID} />);
    expect(container.querySelector('[data-testid="link-address"]')).toBeNull();
  });

  it('an older link offers to generate a copyable address (with the usual confirmation)', async () => {
    vi.spyOn(api.accountantAccess, 'getLink').mockResolvedValue(detail({ addressAvailable: false }));
    const rotate = vi.spyOn(api.accountantAccess, 'rotateLink').mockResolvedValue({ link: detail(), url: ADDRESS });
    await render(<ShareLinkDetail linkId={LINK_ID} />);
    expect(container.querySelector('[data-testid="link-address-unavailable"]').textContent).toContain('created before addresses could be copied again');

    await act(async () => button('Generate copyable address').click());
    expect(document.body.textContent).toContain('Generate a new link address?');
    expect(rotate).not.toHaveBeenCalled();
    await act(async () => button('Generate new address').click());
    for (let i = 0; i < 3; i += 1) await act(async () => {});
    expect(rotate).toHaveBeenCalledWith(LINK_ID);
    expect(container.querySelector('#share-created-url').value).toBe(ADDRESS);
  });
});
