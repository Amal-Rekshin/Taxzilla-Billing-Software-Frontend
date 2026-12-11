import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const today = new Date();
const ISO = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
// What GET /expenses returns (ExpenseService.taxSplit / itcSplit): the posted tax split and whether the credit is eligible.
const EXPENSES = [
  { id: 'e1', date: ISO, amount: 1180, taxAmount: 180, supplyType: 'INTRA', itcEligible: true, taxCgst: 90, taxSgst: 90, taxIgst: 0, itcCgst: 90, itcSgst: 90, itcIgst: 0 },
  { id: 'e2', date: ISO, amount: 590, taxAmount: 90, supplyType: 'INTER', itcEligible: true, taxCgst: 0, taxSgst: 0, taxIgst: 90, itcCgst: 0, itcSgst: 0, itcIgst: 90 },
  { id: 'e3', date: ISO, amount: 100.01, taxAmount: 0.05, supplyType: 'INTRA', itcEligible: true, taxCgst: 0.03, taxSgst: 0.02, taxIgst: 0, itcCgst: 0.03, itcSgst: 0.02, itcIgst: 0 },
  // Staff food: blocked under section 17(5).
  { id: 'e4', date: ISO, amount: 1180, taxAmount: 180, supplyType: 'INTRA', itcEligible: false, taxCgst: 90, taxSgst: 90, taxIgst: 0, itcCgst: 0, itcSgst: 0, itcIgst: 0 },
];

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  const empty = vi.fn().mockResolvedValue({ content: [], last: true });
  return {
    ...actual,
    default: {
      ...actual.default,
      sales: { ...actual.default.sales, listInvoices: empty, listReturns: empty },
      purchases: { ...actual.default.purchases, listBills: empty, listReturns: empty },
      parties: { ...actual.default.parties, list: empty },
      expenses: { ...actual.default.expenses, list: vi.fn().mockResolvedValue({ content: EXPENSES, last: true }) },
    },
  };
});

const { default: Gstr3BReportView } = await import('../components/views/reports/Gstr3BReportView');

let root;
let host;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

const rowText = (testId) => [...host.querySelectorAll(`[data-testid="${testId}"] td`)].map((td) => td.textContent.trim()).join(' ');

describe('GSTR-3B Table 4: input tax on expenses', () => {
  it('puts all expense tax in (A)(5), reverses blocked 17(5) credit in (B)(1), and (C) equals the claimed ITC', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root.render(<Gstr3BReportView />); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });

    // (B)(1): the staff-food tax, 90 + 90.
    expect(rowText('gstr3b-reversed175')).toMatch(/0 90 90 0$/);
    // (C) = claimed ITC: CGST 90 + 0.03, SGST 90 + 0.02, IGST 90 (fmt rounds to whole rupees as filed).
    expect(rowText('gstr3b-net')).toMatch(/90 90 90 0$/);
    // (A)(5) includes the blocked tax as well: CGST 90 + 0.03 + 90.
    expect(host.textContent).toContain('(5) All other ITC (purchases and expenses)');
  });
});
