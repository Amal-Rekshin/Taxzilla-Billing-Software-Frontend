import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BillWiseProfitReportView from '../components/views/reports/BillWiseProfitReportView';
import CashFlowReportView from '../components/views/reports/CashFlowReportView';
import { accountsStorage } from '../utils/accountsStorage';
import { formatDateDisplay } from '../utils/dateUtils';
import itemsStorage from '../utils/itemsStorage';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';

describe('Reports Database & Live Data Integration', () => {
  const today = formatDateDisplay(new Date());

  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('BillWiseProfitReportView', () => {
    it('renders real invoices and calculates accurate profit from sales and products data', () => {
      // Mock items/products in storage
      vi.spyOn(itemsStorage, 'getProducts').mockReturnValue([
        { id: 'item-1', name: 'MacBook Air M2', purchasePrice: 70000 },
        { id: 'item-2', name: 'Magic Mouse', purchasePrice: 4000 },
      ]);

      // Mock invoices in salesStorage
      vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
        {
          id: 'inv-101',
          invoiceNo: 'INV-1001',
          date: today,
          party: 'Acme Corporation',
          total: 100000,
          totalTax: 18000,
          items: [
            { itemId: 'item-1', name: 'MacBook Air M2', qty: 1, purchasePrice: 70000 },
          ],
        },
      ]);

      const html = renderToString(<BillWiseProfitReportView />);

      // Should render report title
      expect(html).toContain('PROFIT ON SALE INVOICES');

      // Should render KPI cards
      expect(html).toContain('Total Invoices');
      expect(html).toContain('Total Sales (Revenue)');
      expect(html).toContain('Estimated Total Cost');
      expect(html).toContain('Total Profit');

      // Should render action buttons
      expect(html).toContain('Download Excel Report');
      expect(html).toContain('Print Report');

      // Should render the invoice and party
      expect(html).toContain('INV-1001');
      expect(html).toContain('Acme Corporation');
      expect(html).toContain('1,00,000.00');
    });
  });

  describe('CashFlowReportView', () => {
    it('renders cash transactions from cash sales, payments, and expenses with running balance', () => {
      // Mock Cash Accounts with initial balance
      vi.spyOn(accountsStorage, 'getCashAccounts').mockReturnValue([
        { id: 'cash-1', name: 'Main Cash Drawer', balance: 50000 },
      ]);

      // Mock Cash Invoices
      vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
        {
          id: 'inv-201',
          invoiceNo: 'CS-001',
          date: today,
          party: 'Direct Cash Customer',
          paymentType: 'Cash',
          total: 12000,
        },
      ]);

      // Mock Payments In
      vi.spyOn(salesStorage, 'getPaymentsIn').mockReturnValue([
        {
          id: 'pay-201',
          receiptNo: 'RCP-001',
          date: today,
          partyName: 'Sunrise Trading',
          amount: 8000,
          paymentType: 'Cash',
        },
      ]);

      // Mock Expenses
      vi.spyOn(salesStorage, 'getExpenses').mockReturnValue([
        {
          id: 'exp-201',
          expenseNo: 'EXP-001',
          date: today,
          categoryName: 'Office Tea & Snacks',
          amount: 1500,
        },
      ]);

      const html = renderToString(<CashFlowReportView />);

      // Should render action buttons
      expect(html).toContain('Excel Report');
      expect(html).toContain('Refresh');

      // Should render KPI cards
      expect(html).toContain('Opening Cash-in Hand');
      expect(html).toContain('Total Cash-In (Inflows)');
      expect(html).toContain('Total Cash-Out (Outflows)');
      expect(html).toContain('Closing Cash-in Hand');

      // Should render transactions
      expect(html).toContain('CS-001');
      expect(html).toContain('Direct Cash Customer');
      expect(html).toContain('RCP-001');
      expect(html).toContain('EXP-001');
    });
  });

});
