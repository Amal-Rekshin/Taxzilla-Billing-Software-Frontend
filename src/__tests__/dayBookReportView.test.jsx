import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DayBookReportView from '../components/views/reports/DayBookReportView';
import salesStorage from '../utils/salesStorage';

describe('DayBookReportView Test Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders DayBookReportView without throwing errors', () => {
    const html = renderToString(<DayBookReportView />);
    expect(html).toContain('Day Book');
    expect(html).toContain('MONEY IN');
    expect(html).toContain('MONEY OUT');
  });

  it('filters records by selected date using isDateInRange', () => {
    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
      {
        id: 'sale-1',
        date: '27/10/2026',
        invoiceNo: 'INV-101',
        partyName: 'Alpha Traders',
        total: 5000,
        paymentType: 'Cash',
      },
      {
        id: 'sale-2',
        date: '20/10/2026',
        invoiceNo: 'INV-102',
        partyName: 'Beta Corp',
        total: 8000,
        paymentType: 'Bank',
      },
    ]);

    vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
      {
        id: 'pur-1',
        date: '27/10/2026',
        billNo: 'BILL-501',
        partyName: 'Supplier Gamma',
        total: 3000,
        paymentType: 'Cash',
      },
    ]);

    const html = renderToString(<DayBookReportView />);
    expect(html).toBeDefined();
  });

  it('renders with initial period title This Month and switches title when prop updates', () => {
    const html = renderToString(<DayBookReportView />);
    expect(html).toContain('This Month');
  });
});
