import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import ProfitAndLossReportView from '../components/views/reports/ProfitAndLossReportView';
import { formatDateDisplay } from '../utils/dateUtils';
import itemsStorage from '../utils/itemsStorage';
import salesStorage from '../utils/salesStorage';

// Item 10: figures come from the server only; see serverAccountingReports.test.jsx for the P&L figures.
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
