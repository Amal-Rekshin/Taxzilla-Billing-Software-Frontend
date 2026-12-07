import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import ProfitAndLossReportView from '../components/views/reports/ProfitAndLossReportView';
import { formatDateDisplay } from '../utils/dateUtils';
import itemsStorage from '../utils/itemsStorage';
import salesStorage from '../utils/salesStorage';

describe('ProfitAndLossReportView Component', () => {
  beforeEach(() => {
    salesStorage.setSaleInvoices([]);
    salesStorage.setSaleReturns([]);
    salesStorage.setPurchaseBills([]);
    salesStorage.setPurchaseReturns([]);
    salesStorage.setExpenses([]);
    itemsStorage.setProducts([]);
  });

  it('renders report title, date range, actions and view switchers', () => {
    const html = renderToString(<ProfitAndLossReportView />);

    expect(html).toContain('PROFIT AND LOSS REPORT');
    expect(html).toContain('taxzilla');
    expect(html).toContain('Accounting');
    expect(html).toContain('Download Excel Report');
    expect(html).toContain('Print Report');
    expect(html).toContain('Refresh Data');
  });

  it('renders 4 KPI overview cards for real business financial metrics', () => {
    const html = renderToString(<ProfitAndLossReportView />);

    expect(html).toContain('Net Sales (Revenue)');
    expect(html).toContain('Net Purchases (Cost)');
    expect(html).toContain('Total Expenses');
    expect(html).toContain('margin');
  });

  it('displays real profitable data from sales, purchases and expenses with Gross Profit and Net Profit', () => {
    const today = formatDateDisplay(new Date());

    salesStorage.setSaleInvoices([
      { id: 1, invoiceNo: 'INV-001', date: today, total: 100000, totalTax: 18000 },
    ]);
    salesStorage.setSaleReturns([
      { id: 1, returnNo: 'RET-001', date: today, total: 5000 },
    ]);
    salesStorage.setPurchaseBills([
      { id: 1, billNo: 'BILL-001', date: today, total: 40000, totalTax: 7200 },
    ]);
    salesStorage.setExpenses([
      { id: 1, expenseNo: 'EXP-001', date: today, categoryName: 'Freight Inward', total: 5000 },
      { id: 2, expenseNo: 'EXP-002', date: today, categoryName: 'Office Rent', total: 10000 },
    ]);

    const html = renderToString(<ProfitAndLossReportView />);

    // Net Sales = 100,000 - 5,000 = 95,000
    expect(html).toContain('95,000.00');
    // Net Purchases = 40,000
    expect(html).toContain('40,000.00');
    // Total Expenses = 15,000
    expect(html).toContain('15,000.00');
    // Should show Gross Profit and Net Profit
    expect(html).toContain('Gross Profit');
    expect(html).toContain('Net Profit');
    expect(html).not.toContain('Gross Loss');
    expect(html).not.toContain('Net Loss');
  });

  it('displays real loss data when expenses and purchases exceed sales', () => {
    const today = formatDateDisplay(new Date());

    salesStorage.setSaleInvoices([
      { id: 1, invoiceNo: 'INV-002', date: today, total: 20000 },
    ]);
    salesStorage.setPurchaseBills([
      { id: 1, billNo: 'BILL-002', date: today, total: 50000 },
    ]);
    salesStorage.setExpenses([
      { id: 2, expenseNo: 'EXP-003', date: today, categoryName: 'Direct Labour', total: 10000 },
    ]);

    const html = renderToString(<ProfitAndLossReportView />);

    // Net Sales = 20,000, Purchases = 50,000, Direct = 10,000 -> Gross Loss = -40,000
    expect(html).toContain('Gross Loss');
    expect(html).toContain('Net Loss');
  });

  it('correctly filters out records outside the selected period', () => {
    const oldDate = '01/01/2020';

    salesStorage.setSaleInvoices([
      { id: 1, invoiceNo: 'INV-OLD', date: oldDate, total: 800000 },
    ]);

    const html = renderToString(<ProfitAndLossReportView />);

    // In current month view, the 2020 invoice of 800,000 should NOT be included
    expect(html).not.toContain('800,000.00');

    // Should render TopBarFilters elements: Period button, Filter by :, Between
    expect(html).toContain('Filter by :');
    expect(html).toContain('This Month');
    expect(html).toContain('Between');
  });
});
