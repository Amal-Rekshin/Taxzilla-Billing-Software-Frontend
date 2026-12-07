import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BalanceSheetReportView from '../components/views/reports/BalanceSheetReportView';
import Gstr3BReportView from '../components/views/reports/Gstr3BReportView';
import PartyReportByItemReportView from '../components/views/reports/PartyReportByItemReportView';
import { accountsStorage } from '../utils/accountsStorage';
import { formatDateDisplay } from '../utils/dateUtils';
import itemsStorage from '../utils/itemsStorage';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';

describe('Reports Database & Live Showcase Tests - Part 2', () => {
  const today = formatDateDisplay(new Date());

  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('BalanceSheetReportView', () => {
    it('renders live database assets, liabilities, and equity without static dummy values', () => {
      // Mock Bank & Cash accounts
      vi.spyOn(accountsStorage, 'getAccounts').mockReturnValue([
        { id: 'acc-1', name: 'ICICI Current Account', type: 'BANK', balance: 85000 },
        { id: 'acc-2', name: 'Petty Cash', type: 'CASH', balance: 15000 },
      ]);

      // Mock Parties: Debtors (>0) and Creditors (<0)
      vi.spyOn(partiesStorage, 'getParties').mockReturnValue([
        { id: 'p-1', name: 'Apex Tech Solutions', currentBalance: 45000 },
        { id: 'p-2', name: 'Vertex Raw Materials', currentBalance: -25000 },
      ]);

      // Mock Invoices (Sales) and Bills (Purchases)
      vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
        {
          id: 'inv-1',
          invoiceNo: 'INV-2024-001',
          date: today,
          party: 'Apex Tech Solutions',
          total: 120000,
          totalTax: 21600,
          paidAmount: 75000,
        },
      ]);

      vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
        {
          id: 'bill-1',
          billNo: 'PB-2024-001',
          date: today,
          party: 'Vertex Raw Materials',
          total: 70000,
          totalTax: 12600,
          paidAmount: 45000,
        },
      ]);

      // Mock Expenses
      vi.spyOn(salesStorage, 'getExpenses').mockReturnValue([
        {
          id: 'exp-1',
          expenseNo: 'EXP-001',
          date: today,
          amount: 8000,
          categoryName: 'Office Rent & Electricity',
        },
      ]);

      const html = renderToString(<BalanceSheetReportView />);

      // Verify Report Title and Subtitle
      expect(html).toContain('Balance Sheet');
      expect(html).toContain('Balance Sheet as on');

      // Verify Action Buttons
      expect(html).toContain('Download Excel');
      expect(html).toContain('Print Report');
      expect(html).toContain('Refresh');

      // Verify 4 KPI Cards
      expect(html).toContain('Total Assets');
      expect(html).toContain('Equities &amp; Liabilities');
      expect(html).toContain('Net Working Capital');
      expect(html).toContain('Net Profit (P&amp;L)');

      // Verify live dynamic account names
      expect(html).toContain('ICICI Current Account');
      expect(html).toContain('Petty Cash');
      expect(html).toContain('Apex Tech Solutions');
      expect(html).toContain('Vertex Raw Materials');

      // Verify old static dummy numbers are absent
      expect(html).not.toContain('22098');
      expect(html).not.toContain('12098');
      expect(html).not.toContain('10000');
      expect(html).not.toContain('9999');
    });
  });

  describe('PartyReportByItemReportView', () => {
    it('aggregates live database sales and purchases by party and item', () => {
      // Mock Products
      vi.spyOn(itemsStorage, 'getProducts').mockReturnValue([
        { id: 'p-1', name: 'Dell XPS 15 Laptop', category: 'Laptops', salePrice: 150000, purchasePrice: 120000 },
        { id: 'p-2', name: 'Logitech MX Master 3S', category: 'Accessories', salePrice: 9000, purchasePrice: 6500 },
      ]);

      // Mock Sale Invoices
      vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
        {
          id: 'inv-1',
          invoiceNo: 'INV-101',
          date: today,
          party: 'Infosys BPM',
          items: [
            { itemId: 'p-1', name: 'Dell XPS 15 Laptop', qty: 3, pricePerUnit: 150000, amount: 450000 },
          ],
        },
      ]);

      // Mock Purchase Bills
      vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
        {
          id: 'bill-1',
          billNo: 'BILL-101',
          date: today,
          party: 'Dell Authorized Distributor',
          items: [
            { itemId: 'p-1', name: 'Dell XPS 15 Laptop', qty: 5, pricePerUnit: 120000, amount: 600000 },
          ],
        },
      ]);

      const html = renderToString(<PartyReportByItemReportView />);

      // Verify Report Title
      expect(html).toContain('Party Report by Item');

      // Verify 4 KPI Summary Cards
      expect(html).toContain('Total Parties');
      expect(html).toContain('Total Sale Quantity');
      expect(html).toContain('Total Sale Amount');
      expect(html).toContain('Total Purchase Amount');

      // Verify Parties & Items from database
      expect(html).toContain('Infosys BPM');
      expect(html).toContain('Dell Authorized Distributor');
      expect(html).toContain('Dell XPS 15 Laptop');

      // Verify Quantities & Amounts
      expect(html).toContain('4,50,000.00');
      expect(html).toContain('6,00,000.00');

      // Verify Action Controls
      expect(html).toContain('Excel Report');
      expect(html).toContain('Print');
      expect(html).toContain('Refresh');
    });
  });

  describe('Gstr3BReportView', () => {
    it('computes live GSTR-3B tax summary from outward sales and inward purchase bills', () => {
      // Mock Outward Taxable Invoices
      vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
        {
          id: 'inv-301',
          invoiceNo: 'INV-GST-01',
          date: today,
          party: 'Domestic Retailer',
          stateOfSupply: 'Maharashtra',
          total: 118000,
          totalTax: 18000,
          items: [
            {
              itemId: 'item-1',
              name: 'Enterprise Server',
              qty: 1,
              pricePerUnit: 100000,
              amount: 100000,
              taxPercent: '18%',
              taxAmount: 18000,
            },
          ],
        },
      ]);

      // Mock Inward Eligible ITC Purchase Bills
      vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
        {
          id: 'bill-301',
          billNo: 'BILL-GST-01',
          date: today,
          party: 'Hardware Wholesaler',
          total: 59000,
          totalTax: 9000,
          items: [
            {
              itemId: 'item-comp',
              name: 'Server RAM 64GB',
              qty: 4,
              pricePerUnit: 12500,
              amount: 50000,
              taxPercent: '18%',
              taxAmount: 9000,
            },
          ],
        },
      ]);

      const html = renderToString(<Gstr3BReportView />);

      // Verify Section Headers
      expect(html).toContain('GSTR-3B MONTHLY RETURN SUMMARY');
      expect(html).toContain('1. Details of outward supplies and inward supplies liable to reverse charge');
      expect(html).toContain('2. Details of inter-State supplies made to unregistered persons');
      expect(html).toContain('3. Details of eligible Input Tax Credit');
      expect(html).toContain('4. Details of exempt, nil-rated and non-GST inward supplies');

      // Verify KPI Overview Cards
      expect(html).toContain('Outward Taxable Value');
      expect(html).toContain('Output Tax Liability');
      expect(html).toContain('Eligible ITC (Credit)');
      expect(html).toContain('Net GST Position');

      // Verify Action Controls
      expect(html).toContain('Export GSTR-3B to Excel');
      expect(html).toContain('Print GSTR-3B Report');
      expect(html).toContain('Refresh Data');

      // Verify dummy mock numbers like 10099, -1999 are absent
      expect(html).not.toContain('10099');
      expect(html).not.toContain('-1999');
    });
  });
});
