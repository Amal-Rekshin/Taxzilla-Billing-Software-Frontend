// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../services/api';
import partiesStorage from '../utils/partiesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'Alpha Traders' };
const auth = {
  activeFirm: FIRM,
  firms: [FIRM],
  user: { id: 'user-1', name: 'Asha' },
  isAdmin: false,
  isSuperAdmin: false,
  deniedMenus: new Set(),
  deniedPerms: new Set(),
  hasMenuAccess(key) {
    return !this.deniedMenus.has(key);
  },
  hasFirmPermission(perm) {
    return !this.deniedPerms.has(perm);
  },
};

vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../components/common/TopNavbar', () => ({ default: () => null }));

const { REPORT_CATEGORIES, ALL_REPORTS, filterCatalog, getReport } = await import('../features/reports/reportCatalog');
const data = await import('../features/reports/reports/saleInvoicesData');
const { buildSheetRows } = await import('../features/reports/utils/reportExport');
const { fromColumnDocument } = await import('../features/reports/actions/reportDocument');
const { quickReport } = await import('../documents/documentService');
const { default: ReportsWorkspace } = await import('../features/reports/ReportsWorkspace');

// Backend TransactionResponse shape (GET /sales/invoices content).
const tx = (over = {}) => ({
  id: over.id || `inv-${Math.random().toString(36).slice(2)}`,
  type: 'SALE_INVOICE',
  number: 'INV-1',
  date: '2026-11-10',
  dueDate: '2099-12-31',
  partyName: 'Acme Corp',
  partyId: 'p-1',
  total: 1000,
  paidAmount: 0,
  balance: 1000,
  status: 'UNPAID',
  paymentMode: 'CASH',
  createdBy: 'user-1',
  lines: [],
  ...over,
});

describe('reports catalog', () => {
  it('has a unique id, title, description and page loader for every report', () => {
    const ids = ALL_REPORTS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    ALL_REPORTS.forEach((r) => {
      expect(r.title, r.id).toBeTruthy();
      expect(r.description, r.id).toBeTruthy();
      expect(typeof r.load, r.id).toBe('function');
    });
  });

  it('keeps every report that had a route before the redesign', () => {
    const previous = [
      'sale', 'purchase', 'day-book', 'all-transactions', 'profit-and-loss', 'balance-sheet', 'trial-balance',
      'party-statement', 'all-parties', 'gstr-1', 'gstr-2', 'gstr-3b', 'gstr-9', 'stock-summary', 'bank-statement',
      'expense', 'cash-flow', 'bill-wise-profit', 'sale-aging', 'party-wise-profit-loss', 'party-report-by-item',
      'sale-purchase-by-party', 'sale-purchase-by-party-group', 'sale-summary-by-hsn', 'sac-report',
      'item-serial-report', 'item-batch-report', 'item-report-by-party', 'item-wise-profit-and-loss',
      'item-category-wise-profit-and-loss', 'low-stock-summary', 'stock-detail', 'item-detail',
      'sale-purchase-report-by-item-category', 'stock-summary-report-by-item-category', 'item-wise-discount',
      'manufacturing-report', 'consumption-report', 'stock-transfer-report', 'discount-report', 'gst-report',
      'gst-rate-report', 'form-27eq', 'tcs-receivable', 'tds-payable', 'tds-receivable', 'expense-category-report',
      'expense-item-report', 'sale-orders', 'sale-order-item', 'loan-statement',
    ];
    previous.forEach((id) => expect(getReport(id), id).not.toBeNull());
  });

  it('gives every category a reports menu key (so reports.view and sidebar access apply)', () => {
    REPORT_CATEGORIES.forEach((c) => expect(c.menuKey.startsWith('reports.')).toBe(true));
  });

  it('loads a page component for every report', async () => {
    for (const r of ALL_REPORTS) {
      const mod = await r.load();
      expect(typeof mod.default, r.id).toBe('function');
    }
  }, 60000);

  it('searches label, description, keywords and category', () => {
    expect(filterCatalog(REPORT_CATEGORIES, 'gstr').flatMap((c) => c.reports.map((r) => r.id))).toEqual(['gstr-1', 'gstr-2', 'gstr-3b', 'gstr-9']);
    expect(filterCatalog(REPORT_CATEGORIES, 'ageing').flatMap((c) => c.reports.map((r) => r.id))).toEqual(['sale-aging']);
    expect(filterCatalog(REPORT_CATEGORIES, 'zzzz')).toEqual([]);
  });
});

describe('sale invoices report data', () => {
  it('sends only the filters that are set', () => {
    expect(data.buildInvoiceQuery({ from: '2026-11-01', to: '2026-11-30', partyId: '' }, 0)).toEqual({
      page: '0', size: '500', sort: 'date,desc', fromDate: '2026-11-01', toDate: '2026-11-30',
    });
    expect(data.buildInvoiceQuery({ from: '', to: '', partyId: 'p-9' }, 2)).toEqual({ page: '2', size: '500', sort: 'date,desc', partyId: 'p-9' });
  });

  it('follows every page so totals cover the whole period', async () => {
    const listInvoices = vi
      .fn()
      .mockResolvedValueOnce({ content: [tx({ id: 'a' })], last: false })
      .mockResolvedValueOnce({ content: [tx({ id: 'b' })], last: true });
    const { invoices, truncated } = await data.fetchSaleInvoices({ from: '2026-11-01', to: '2026-11-30' }, { listInvoices });
    expect(listInvoices).toHaveBeenCalledTimes(2);
    expect(listInvoices.mock.calls[1][0].page).toBe('1');
    expect(invoices.map((i) => i.id)).toEqual(['a', 'b']);
    expect(truncated).toBe(false);
  });

  it('stops at the safety cap and reports truncation', async () => {
    const listInvoices = vi.fn().mockResolvedValue({ content: [tx()], last: false });
    const { truncated } = await data.fetchSaleInvoices({}, { listInvoices });
    expect(listInvoices).toHaveBeenCalledTimes(40);
    expect(truncated).toBe(true);
  });

  it('does not invent dates or firms when the server sent none', () => {
    // The storage mapper fills a missing date with today; the report must not show that as the invoice date.
    const row = data.toReportRow({ id: 'x', rawDate: null, date: '27/11/2026', dueDate: '27/11/2026', total: 5, received: 0, balance: 5, status: 'Unpaid' });
    expect(row.date).toBe('');
    expect(row.dueDate).toBe('');
    expect(row).not.toHaveProperty('firm');
  });

  it('derives Overdue, Partial and Paid like the Sale Invoices screen', () => {
    const now = new Date(2026, 10, 27);
    const base = { rawDate: '2026-11-01', date: '01/11/2026', total: 100 };
    expect(data.toReportRow({ ...base, dueDate: '10/11/2026', received: 0, balance: 100, status: 'Unpaid' }, now).status).toBe('Overdue');
    expect(data.toReportRow({ ...base, dueDate: '31/12/2026', received: 40, balance: 60, status: 'Partial' }, now).status).toBe('Partial');
    expect(data.toReportRow({ ...base, dueDate: '31/12/2026', received: 100, balance: 0, status: 'Paid' }, now).status).toBe('Paid');
    expect(data.toReportRow({ ...base, dueDate: '31/12/2026', received: 0, balance: 100, status: 'Cancelled' }, now).status).toBe('Cancelled');
  });

  it('excludes cancelled invoices from every total', () => {
    const rows = [
      { total: 1000, received: 400, balance: 600, status: 'Partial', cancelled: false },
      { total: 500, received: 0, balance: 500, status: 'Overdue', cancelled: false },
      { total: 9999, received: 0, balance: 9999, status: 'Cancelled', cancelled: true },
    ];
    expect(data.summarize(rows)).toEqual({
      invoiceCount: 2, cancelledCount: 1, total: 1500, received: 400, balance: 1100, overdueBalance: 500, overdueCount: 1,
    });
  });

  it('applies status, payment type and user filters', () => {
    const rows = [
      { status: 'Paid', paymentType: 'Cash', createdBy: 'u1' },
      { status: 'Unpaid', paymentType: 'Credit', createdBy: 'u2' },
    ];
    expect(data.applyClientFilters(rows, { status: 'Paid' })).toHaveLength(1);
    expect(data.applyClientFilters(rows, { paymentType: 'Credit' })[0].createdBy).toBe('u2');
    expect(data.applyClientFilters(rows, { userId: 'u1' })[0].status).toBe('Paid');
  });
});

describe('report export', () => {
  const columns = [
    { key: 'party', label: 'Party' },
    { key: 'amount', label: 'Amount', type: 'money' },
    { key: 'internal', label: 'Internal', export: false },
  ];
  const doc = {
    title: 'Sale Invoices',
    meta: [['Firm', 'Alpha']],
    summary: [{ label: 'Total', value: '₹1,500.00' }],
    columns,
    rows: [{ party: '<b>Acme</b>', amount: 1000, internal: 'x' }, { party: 'Beta', amount: 500 }],
    totals: { amount: 1500 },
  };

  it('writes numbers as numbers and a totals row, skipping non-exported columns', () => {
    const rows = buildSheetRows(doc);
    expect(rows[0]).toEqual(['Sale Invoices']);
    expect(rows).toContainEqual(['Party', 'Amount']);
    expect(rows).toContainEqual(['Beta', 500]);
    expect(rows[rows.length - 1]).toEqual(['Total', 1500]);
  });

  it('escapes values in the print / PDF document', () => {
    const html = quickReport({ title: 'Sale Invoices', ...fromColumnDocument(doc) }).pages.join('');
    expect(html).toContain('&lt;b&gt;Acme&lt;/b&gt;');
    expect(html).not.toContain('<b>Acme</b>');
    expect(html).not.toContain('Internal');
  });
});

describe('reports workspace', () => {
  let container;
  let root;

  function Harness() {
    const { reportId } = useParams();
    return <ReportsWorkspace reportId={reportId || null} />;
  }

  async function renderAt(path) {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/reports" element={<Harness />} />
            <Route path="/reports/:reportId" element={<Harness />} />
          </Routes>
        </MemoryRouter>
      );
    });
    // Lazy report chunk + data fetch.
    for (let i = 0; i < 6; i += 1) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
    }
  }

  const text = () => container.textContent;

  beforeEach(() => {
    auth.deniedMenus = new Set();
    auth.deniedPerms = new Set();
    vi.spyOn(partiesStorage, 'getParties').mockReturnValue([
      { id: 'p-1', name: 'Acme Corp' },
      { id: 'p-2', name: 'Beta Stores' },
    ]);
  });

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    vi.restoreAllMocks();
  });

  it('shows Reports home with every category the account may see', async () => {
    auth.deniedMenus = new Set(['reports.report-gstr-1']);
    await renderAt('/reports');
    expect(text()).toContain('Transaction Reports');
    expect(text()).toContain('Party Reports');
    expect(text()).not.toContain('GST Reports');
    expect(text()).not.toContain('GSTR-1');
  });

  it('blocks a report of a category the account may not see', async () => {
    auth.deniedMenus = new Set(['reports.report-gstr-1']);
    await renderAt('/reports/gstr-1');
    expect(text()).toContain("You don't have access to this report");
  });

  it('shows a not-found page for an unknown report', async () => {
    await renderAt('/reports/does-not-exist');
    expect(text()).toContain('Report not found');
  });

  it('sale invoices: sends the period to the server and excludes cancelled invoices from totals', async () => {
    const list = vi.spyOn(api.sales, 'listInvoices').mockResolvedValue({
      content: [
        tx({ id: 'a', number: 'INV-1', total: 1000, paidAmount: 400, balance: 600, status: 'PARTIAL' }),
        tx({ id: 'b', number: 'INV-2', total: 250, paidAmount: 250, balance: 0, status: 'PAID' }),
        tx({ id: 'c', number: 'INV-3', total: 7777, paidAmount: 0, balance: 7777, status: 'CANCELLED' }),
      ],
      last: true,
    });
    await renderAt('/reports/sale');

    expect(list).toHaveBeenCalled();
    const query = list.mock.calls[0][0];
    expect(query.fromDate).toMatch(/^\d{4}-\d{2}-01$/);
    expect(query.toDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(query.partyId).toBeUndefined();

    expect(text()).toContain('Sale Invoices');
    expect(text()).toContain('Alpha Traders');
    expect(text()).toContain('₹1,250.00'); // 1000 + 250, cancelled 7777 excluded
    expect(text()).toContain('₹650.00'); // received 400 + 250
    expect(text()).toContain('1 cancelled excluded');
    expect(text()).toContain('INV-3'); // still listed
  });

  it('sale invoices: Generate report re-queries the server with the chosen party', async () => {
    const list = vi.spyOn(api.sales, 'listInvoices').mockResolvedValue({ content: [], last: true });
    await renderAt('/reports/sale');
    expect(text()).toContain('No sale invoices');

    const select = container.querySelector('#sale-report-party');
    await act(async () => {
      select.value = 'p-2';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(text()).toContain('generate the report to apply them');

    const generate = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Generate report'));
    await act(async () => {
      generate.click();
    });
    await act(async () => {});
    expect(list.mock.calls.at(-1)[0].partyId).toBe('p-2');
  });

  it('sale invoices: export needs the reports.export permission', async () => {
    auth.deniedPerms = new Set(['reports.export']);
    vi.spyOn(api.sales, 'listInvoices').mockResolvedValue({ content: [tx()], last: true });
    await renderAt('/reports/sale');
    // The report's ⋮ menu keeps Print / PDF / Excel visible but disabled, with the reason.
    await act(async () => {
      container.querySelector('[data-testid="report-action-menu-button"]').click();
    });
    for (const id of ['report-action-print', 'report-action-pdf', 'report-action-excel']) {
      const item = document.body.querySelector(`[data-testid="${id}"]`);
      expect(item.disabled).toBe(true);
      expect(item.textContent).toContain('permission');
    }
    await act(async () => {
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
  });

  it('sale invoices: shows an error state with retry when the server fails', async () => {
    vi.spyOn(api.sales, 'listInvoices').mockRejectedValue(Object.assign(new Error('Forbidden'), { status: 403 }));
    await renderAt('/reports/sale');
    expect(text()).toContain('The report could not be loaded');
    expect(text()).toContain('You do not have permission to view sale invoices in this firm.');
  });

  it('frames earlier reports on their own page with title and back navigation', async () => {
    await renderAt('/reports/gstr-3b');
    expect(text()).toContain('GSTR-3B · Monthly Summary');
    expect(container.querySelector('[aria-label="Back to Reports"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="legacy-report-frame"]')).not.toBeNull();
  });
});
