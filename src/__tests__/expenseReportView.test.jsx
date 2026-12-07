import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ExpenseReportView from '../components/views/reports/ExpenseReportView';
import { formatDateDisplay } from '../utils/dateUtils';
import salesStorage from '../utils/salesStorage';

describe('ExpenseReportView Component', () => {
  const today = formatDateDisplay(new Date());

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders without crashing on empty data and shows empty state', () => {
    vi.spyOn(salesStorage, 'getExpenses').mockReturnValue([]);
    const html = renderToString(<ExpenseReportView />);
    expect(html).toContain('Add your 1st Expense');
    expect(html).toContain('Add Expenses');
  });

  it('renders expenses list from salesStorage without throwing ReferenceError', () => {
    vi.spyOn(salesStorage, 'getExpenses').mockReturnValue([
      {
        id: 'exp-1',
        expenseNo: 'EXP-001',
        date: today,
        categoryName: 'Office Supplies',
        partyName: 'Stationery Mart',
        paymentType: 'Cash',
        total: 2500,
        amount: 2500,
        balance: 0,
        status: 'Paid',
        isGst: true,
      },
    ]);

    const html = renderToString(<ExpenseReportView />);
    expect(html).toContain('EXP-001');
    expect(html).toContain('Office Supplies');
    expect(html).toContain('Stationery Mart');
    expect(html).toContain('2,500.00');
  });

  it('handles expenses with undefined amount or balance safely', () => {
    vi.spyOn(salesStorage, 'getExpenses').mockReturnValue([
      {
        id: 'exp-2',
        expenseNo: 'EXP-002',
        date: today,
        categoryName: 'Travel',
        total: undefined,
        amount: undefined,
        balance: undefined,
      },
    ]);

    expect(() => renderToString(<ExpenseReportView />)).not.toThrow();
  });
});
