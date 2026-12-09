// @vitest-environment jsdom
/**
 * Item 10: Trial Balance, Balance Sheet, Profit & Loss and GSTR-1 show what the server computes. No figure comes from
 * the browser's copies of invoices / parties / items, and there is no balancing plug: difference and unclassified
 * accounts are shown. Firms whose history is not yet in the ledger get a note instead of wrong figures.
 */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BalanceSheetReportView from '../components/views/reports/BalanceSheetReportView';
import Gstr1ReportView from '../components/views/reports/Gstr1ReportView';
import ProfitAndLossReportView from '../components/views/reports/ProfitAndLossReportView';
import TrialBalanceReportView from '../components/views/reports/TrialBalanceReportView';
import api, { authStore } from '../services/api';
import salesStorage from '../utils/salesStorage';
import { buildGstr1JsonFromServer } from '../utils/gstr1Json';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;
const flush = async () => {
  for (let i = 0; i < 4; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => { await Promise.resolve(); });
  }
};
const render = async (el) => {
  act(() => root.render(<MemoryRouter>{el}</MemoryRouter>));
  await flush();
};
const byTestId = (id) => container.querySelector(`[data-testid="${id}"]`);

beforeEach(() => {
  vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
  vi.spyOn(authStore, 'hasBusiness').mockReturnValue(true);
  vi.spyOn(authStore, 'getBusinessId').mockReturnValue('0f6b3a52-8a3e-4d6f-9d0a-6c1f2e3d4b5a');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const parties = (n, code, sign) => Array.from({ length: n }, (_, i) => ({
  accountKey: `party:${code}-${i}`, accountCode: code, accountName: `Party ${String(i).padStart(4, '0')}`,
  accountType: code === '1200' ? 'ASSET' : 'LIABILITY', balance: sign * 10,
}));

describe('Trial Balance (server)', () => {
  it('shows the server balances, totals and difference; parties grouped and virtualised; never reads local storages', async () => {
    const local = vi.spyOn(salesStorage, 'getSaleInvoices');
    const tb = vi.spyOn(api.reports, 'getTrialBalance').mockResolvedValue({
      asOf: '2027-03-31', basis: 'LEDGER', totalDebit: 30000, totalCredit: 30000, difference: 0, balanced: true,
      accounts: [
        { accountKey: 'acct:c', accountName: 'Cash in Hand', accountType: 'ASSET', balance: 15000 },
        ...parties(3000, '1200', 1),
        { accountKey: 'name:sales', accountCode: '4000', accountName: 'Sales Revenue', accountType: 'INCOME', balance: -45000 },
        { accountKey: 'name:x', accountName: 'Zero account', accountType: 'EXPENSE', balance: 0 },
      ],
    });
    await render(<TrialBalanceReportView />);

    expect(tb).toHaveBeenCalledTimes(1);
    expect(local).not.toHaveBeenCalled();
    expect(byTestId('tb-total-debit').textContent).toBe('₹ 45,000.00');
    expect(byTestId('tb-total-credit').textContent).toBe('₹ 45,000.00');
    expect(byTestId('tb-difference').textContent).toContain('Balanced');
    expect(container.textContent).toContain('Sundry Debtors');
    expect(container.textContent).toContain('(3,000 parties)');
    expect(container.textContent).not.toContain('Zero account'); // zero balances hidden by default
    expect(container.textContent).not.toContain("Owner's Equity"); // no plug
    expect(byTestId('report-basis-note')).toBeNull();

    // jsdom has no layout: give elements a size so the virtualiser can compute its window.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 360, top: 0, left: 0, right: 800, bottom: 360, x: 0, y: 0, toJSON: () => ({}) });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(360);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
    act(() => byTestId('tb-group-1200').click());
    await flush();
    const rows = byTestId('tb-group-rows-1200');
    expect(rows).not.toBeNull();
    // Virtualised: only a window of the 3,000 party rows is in the DOM.
    expect(rows.querySelectorAll('span.truncate').length).toBeLessThan(100);
  });

  it('shows a difference instead of hiding it, and the basis note for a firm not yet verified', async () => {
    vi.spyOn(api.reports, 'getTrialBalance').mockResolvedValue({
      basis: 'JOURNALS_AND_LOANS_ONLY', difference: 1.5, balanced: false,
      accounts: [{ accountKey: 'a', accountName: 'A', accountType: 'ASSET', balance: 10 }, { accountKey: 'b', accountName: 'B', accountType: 'LIABILITY', balance: -8.5 }],
    });
    await render(<TrialBalanceReportView />);
    expect(byTestId('tb-difference').textContent).toContain('Out of balance by ₹ 1.50');
    expect(byTestId('report-basis-note').textContent).toContain('journal vouchers and loans only');
  });

  it('shows the server error with Retry', async () => {
    const tb = vi.spyOn(api.reports, 'getTrialBalance').mockRejectedValueOnce(new Error('Network down')).mockResolvedValue({ accounts: [], difference: 0 });
    await render(<TrialBalanceReportView />);
    expect(container.querySelector('[role="alert"]').textContent).toContain('Network down');
    act(() => container.querySelector('[role="alert"] button').click());
    await flush();
    expect(tb).toHaveBeenCalledTimes(2);
  });
});

describe('Balance Sheet (server)', () => {
  const bs = {
    basis: 'LEDGER', totalAssets: 150000, totalLiabilities: 40000, equityAccountsTotal: 80000, netProfit: 30000, totalEquity: 110000,
    totalLiabilitiesAndEquity: 150000, difference: 0,
    assets: [{ accountKey: 'acct:c', accountName: 'Cash in Hand', amount: 100000 }, ...parties(2, '1200', 1).map((p) => ({ ...p, amount: 25000 }))],
    liabilities: [{ accountKey: 'name:out', accountCode: '2110', accountName: 'Output CGST', amount: 40000 }],
    equity: [{ accountKey: 'name:obe', accountCode: '3000', accountName: 'Opening Balance Equity', amount: 80000 }],
    unclassifiedAccounts: [],
  };

  it('shows both sides, the profit to date and the server difference; no plug', async () => {
    vi.spyOn(api.reports, 'getBalanceSheet').mockResolvedValue(bs);
    await render(<BalanceSheetReportView />);
    expect(byTestId('bs-total-assets').textContent).toBe('₹ 1,50,000.00');
    expect(byTestId('bs-total-le').textContent).toBe('₹ 1,50,000.00');
    expect(byTestId('bs-net-profit').textContent).toContain('30,000.00');
    expect(byTestId('bs-difference').textContent).toContain('Balanced');
    expect(container.textContent).toContain('Opening Balance Equity');
    expect(container.textContent).toContain('Profit & Loss to date');
    expect(container.textContent).toContain('Sundry Debtors');
    expect(byTestId('bs-unclassified')).toBeNull();
    expect(container.textContent).not.toContain("Owner's Equity");
  });

  it('lists unclassified accounts and a non-zero difference', async () => {
    vi.spyOn(api.reports, 'getBalanceSheet').mockResolvedValue({
      ...bs, difference: 250, unclassifiedAccounts: [{ accountKey: 'name:odd', accountName: 'Mystery account', amount: 250 }],
    });
    await render(<BalanceSheetReportView />);
    expect(byTestId('bs-unclassified').textContent).toContain('Mystery account');
    expect(byTestId('bs-difference').textContent).toContain('Out of balance by ₹ 250.00');
  });
});

describe('Profit & Loss (server)', () => {
  it('shows the server figures only (no merge with local documents)', async () => {
    salesStorage.setSaleInvoices([{ id: 1, invoiceNo: 'LOCAL-1', date: '01/04/2026', total: 999999 }]);
    vi.spyOn(api.reports, 'getProfitLoss').mockResolvedValue({
      totalSales: 100000, totalSaleReturns: 5000, totalPurchases: 40000, totalPurchaseReturns: 0, costOfGoodsSold: 38000,
      openingStock: 10000, closingStock: 12000, directExpenses: 5000, indirectExpenses: 10000, totalExpenses: 15000,
      grossProfit: 52000, netProfit: 42000, expenseCategories: { 'Office Rent': 10000, 'Freight Inward': 5000 },
    });
    await render(<ProfitAndLossReportView />);
    expect(container.textContent).toContain('95,000.00'); // net sales = 1,00,000 - 5,000
    expect(container.textContent).toContain('42,000.00'); // server net profit
    expect(container.textContent).not.toContain('9,99,999'); // the local copy is not used
  });

  it('shows an error instead of local figures when the server report fails', async () => {
    vi.spyOn(api.reports, 'getProfitLoss').mockRejectedValue(new Error('Server busy'));
    await render(<ProfitAndLossReportView />);
    expect(byTestId('pl-load-error').textContent).toContain('Server busy');
  });
});

describe('GSTR-1 (server)', () => {
  const report = {
    sellerGstin: '29ABCDE1234F1Z5',
    b2b: [{ id: 'i1', buyerGstin: '27AAAAA0000A1Z5', partyName: 'Reg Buyer', invoiceNo: 'INV-1', date: '2026-04-05', placeOfSupply: '27',
      invoiceType: 'R', reverseCharge: 'N', invoiceValue: 11800, taxableValue: 10000, igst: 1800, cgst: 0, sgst: 0, cess: 0,
      items: [{ taxRate: 18, taxableValue: 10000, igst: 1800, cgst: 0, sgst: 0, cess: 0 }] }],
    b2cl: [],
    exp: [],
    b2cs: [{ supplyType: 'INTRA', placeOfSupply: '29', typ: 'OE', taxRate: 18, taxableValue: 10000, igst: 0, cgst: 900, sgst: 900, cess: 0 }],
    cdnr: [],
    docIssue: [{ docNum: 1, docType: 'Invoices for outward supply', fromNumber: 'INV-1', toNumber: 'INV-2', totalCount: 2, cancelledCount: 0, netIssued: 2 }],
  };

  it('lists the server rows (B2B invoices and B2CS totals) without downloading every invoice', async () => {
    const list = vi.spyOn(api.sales, 'listInvoices');
    const g = vi.spyOn(api.reports, 'getGstr1').mockResolvedValue(report);
    await render(<Gstr1ReportView />);
    expect(g).toHaveBeenCalledTimes(1);
    expect(list).not.toHaveBeenCalled();
    expect(container.textContent).toContain('INV-1');
    expect(container.textContent).toContain('B2C (small)');
  });

  it('builds the portal JSON from the server sections', () => {
    const json = buildGstr1JsonFromServer(report, { period: '042026' });
    expect(json.gstin).toBe('29ABCDE1234F1Z5');
    expect(json.b2b[0].ctin).toBe('27AAAAA0000A1Z5');
    expect(json.b2b[0].inv[0]).toMatchObject({ inum: 'INV-1', idt: '05-04-2026', val: 11800, pos: '27' });
    expect(json.b2b[0].inv[0].itms[0].itm_det).toMatchObject({ rt: 18, txval: 10000, iamt: 1800 });
    expect(json.b2cs[0]).toMatchObject({ sply_ty: 'INTRA', pos: '29', rt: 18, camt: 900, samt: 900 });
    expect(json.doc_issue.doc_det[0].docs[0]).toMatchObject({ from: 'INV-1', to: 'INV-2', totnum: 2, net_issue: 2 });
    expect(() => buildGstr1JsonFromServer({ ...report, sellerGstin: '' }, { period: '042026' })).toThrow(/GSTIN/);
  });
});
