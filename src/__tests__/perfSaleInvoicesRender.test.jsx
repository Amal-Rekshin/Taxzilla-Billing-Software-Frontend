import React, { act, Profiler } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PreviewProvider } from '../context/PreviewContext';
import api, { authStore } from '../services/api';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';

/**
 * Render cost of the largest list screen (Sale Invoices) with 500 invoices, measured with React's Profiler:
 * initial render, each search keystroke, and the debounced filter. Guards against regressions that would re-render
 * the whole table on every keystroke or render every row at once.
 */
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PARTY_ID = '11111111-1111-4111-8111-111111111111';
const N = 500;
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const TODAY_DISPLAY = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
const TODAY_ISO = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const id = (n) => `33333333-3333-4333-8333-${String(n).padStart(12, '0')}`;
const invoice = (n) => ({
  id: id(n), docNo: `INV-${String(n).padStart(5, '0')}`, invoiceNo: `INV-${String(n).padStart(5, '0')}`,
  party: n % 2 ? 'Ravi Traders' : 'Kumar Stores', partyId: PARTY_ID, date: TODAY_DISPLAY, rawDate: TODAY_ISO,
  dueDate: TODAY_DISPLAY, total: 1000 + n, received: 0, balance: 1000 + n, status: 'Unpaid', paymentType: 'Credit',
  items: [{ id: 'l1', item: 'Widget', name: 'Widget', qty: 1, unit: 'NOS', hsn: '1001', amount: String(1000 + n) }],
});

const { default: SaleInvoicesView } = await import('../components/views/sales/SaleInvoicesView');

let container;
let root;
const commits = [];
const onRender = (_id, phase, actualDuration) => commits.push({ phase, actualDuration });

beforeEach(() => {
  vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM);
  vi.spyOn(authStore, 'getToken').mockReturnValue('token');
  vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'u1', firmIds: [FIRM] });
  vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);
  vi.spyOn(api.invoiceTemplates, 'list').mockResolvedValue([]);
  vi.spyOn(api.invoiceTemplates, 'resolve').mockResolvedValue({});
  vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);
  vi.spyOn(partiesStorage, 'getParties').mockReturnValue([{ id: PARTY_ID, name: 'Ravi Traders' }]);
  Element.prototype.scrollIntoView = vi.fn();
  salesStorage.setSaleInvoices(Array.from({ length: N }, (_, i) => invoice(i + 1)));
  commits.length = 0;
});

afterEach(() => {
  if (root) act(() => root.unmount());
  root = null;
  container?.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const sum = (list) => list.reduce((s, c) => s + c.actualDuration, 0);

describe('Sale Invoices render cost (500 invoices)', () => {
  it('renders a bounded number of rows and typing does not re-render the table per keystroke', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <Profiler id="sales" onRender={onRender}>
          <MemoryRouter><PreviewProvider><SaleInvoicesView onNavigateToCreateSale={vi.fn()} /></PreviewProvider></MemoryRouter>
        </Profiler>,
      );
    });
    await act(async () => {});
    const initial = sum(commits);
    const rowsRendered = container.querySelectorAll('tbody tr').length;

    // The search box is always visible (it used to open from a toolbar button).
    const input = container.querySelector('input[placeholder="Search Transactions"]');
    expect(input).toBeTruthy();
    const perKey = [];
    for (const ch of 'Kumar') {
      const before = commits.length;
      const next = input.value + ch;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, next);
      await act(async () => { input.dispatchEvent(new Event('input', { bubbles: true })); });
      perKey.push(sum(commits.slice(before)));
    }
    const beforeFilter = commits.length;
    await act(async () => { await new Promise((r) => setTimeout(r, 600)); }); // debounce window
    const filterCost = sum(commits.slice(beforeFilter));
    const rowsAfter = container.querySelectorAll('tbody tr').length;

    console.log(`[perf] SaleInvoicesView ${N} invoices: initial ${initial.toFixed(1)} ms, rows rendered ${rowsRendered}; ` +
      `keystrokes ${perKey.map((d) => d.toFixed(1)).join('/')} ms; debounced filter ${filterCost.toFixed(1)} ms, rows after ${rowsAfter}`);

    expect(rowsRendered).toBeGreaterThan(0);
    expect(rowsAfter).toBeGreaterThan(0);
    // Every visible row is a Kumar Stores invoice after filtering.
    [...container.querySelectorAll('tbody tr')].forEach((tr) => expect(tr.textContent).toContain('Kumar'));
    // A keystroke must stay well under one full table render (debounced search, no per-key table rebuild).
    perKey.forEach((d) => expect(d).toBeLessThan(Math.max(initial * 0.5, 50)));
  });

  it('"All" mounts invoices in batches of 200 (item 11), and Show more adds the next batch', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<MemoryRouter><PreviewProvider><SaleInvoicesView onNavigateToCreateSale={vi.fn()} /></PreviewProvider></MemoryRouter>);
    });
    await act(async () => {});
    const allBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === 'All');
    await act(async () => { allBtn.click(); });
    const invoiceRows = () => container.querySelectorAll('tbody tr[title^="Double-click"]').length;
    expect(invoiceRows()).toBe(200);
    const more = container.querySelector('[data-testid="invoice-rows-more"]');
    expect(more.textContent).toContain('Showing 200 of 500 invoices');
    await act(async () => { more.querySelector('button').click(); });
    expect(invoiceRows()).toBe(400);
    await act(async () => { container.querySelector('[data-testid="invoice-rows-more"] button').click(); });
    expect(invoiceRows()).toBe(500);
    expect(container.querySelector('[data-testid="invoice-rows-more"]')).toBeNull();
  });
});
