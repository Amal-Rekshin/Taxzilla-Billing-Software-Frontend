import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ExpenseCategoryReportView from '../components/views/reports/ExpenseCategoryReportView';
import Gstr2ReportView from '../components/views/reports/Gstr2ReportView';
import Gstr9ReportView from '../components/views/reports/Gstr9ReportView';
import SacReportView from '../components/views/reports/SacReportView';
import SaleOrdersReportView from '../components/views/reports/SaleOrdersReportView';
import SaleSummaryByHsnReportView from '../components/views/reports/SaleSummaryByHsnReportView';
import StockSummaryReportByItemCategoryReportView from '../components/views/reports/StockSummaryReportByItemCategoryReportView';
import { formatDateDisplay } from '../utils/dateUtils';
import itemsStorage from '../utils/itemsStorage';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';

describe('Reports Database & Live Showcase Tests - Part 3', () => {
  const today = formatDateDisplay(new Date());

  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('Gstr2ReportView', () => {
    it('renders real inward purchase bills, computes eligible ITC, and shows 4 KPI cards', () => {
      vi.spyOn(partiesStorage, 'getParties').mockReturnValue([
        { id: 'p-1', name: 'Global Tech Suppliers', gstin: '27AABCU9603R1ZM', state: 'Maharashtra' },
      ]);

      vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
        {
          id: 'bill-1',
          billNo: 'PB-2024-99',
          date: today,
          partyName: 'Global Tech Suppliers',
          gstin: '27AABCU9603R1ZM',
          placeOfSupply: 'Maharashtra',
          total: 118000,
          totalTax: 18000,
          items: [
            {
              itemId: 'item-1',
              name: 'Enterprise Router',
              qty: 2,
              pricePerUnit: 50000,
              amount: 100000,
              taxPercent: '18%',
              taxAmount: 18000,
              igst: 18000,
            },
          ],
        },
      ]);

      const html = renderToString(<Gstr2ReportView />);

      // Verify Report Title and Controls
      expect(html).toContain('GSTR2 REPORT');
      expect(html).toContain('Export GSTR-2 to Excel');
      expect(html).toContain('Print GSTR-2 Report');
      expect(html).toContain('Refresh Data');

      // Verify 4 KPI Summary Cards
      expect(html).toContain('Total Inward Invoices');
      expect(html).toContain('Total Inward Value');
      expect(html).toContain('Total Taxable Value');
      expect(html).toContain('Total Eligible ITC');

      // Verify Supplier & Bill data from database
      expect(html).toContain('Global Tech Suppliers');
      expect(html).toContain('27AABCU9603R1ZM');
      expect(html).toContain('PB-2024-99');
      expect(html).toContain('118000');
      expect(html).toContain('100000');
    });
  });

  describe('Gstr9ReportView', () => {
    it('computes live annual GST return tables and dynamic KPIs from database without static mock values', () => {
      vi.spyOn(partiesStorage, 'getParties').mockReturnValue([
        { id: 'p-reg', name: 'Reliance Infocomm', gstin: '27AAACR5055K1Z8' },
        { id: 'p-unreg', name: 'Walk-in Retail Buyer', gstin: '' },
      ]);

      vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
        {
          id: 'inv-b2b',
          invoiceNo: 'INV-ANNUAL-01',
          date: today,
          party: 'Reliance Infocomm',
          gstin: '27AAACR5055K1Z8',
          total: 236000,
          totalTax: 36000,
          items: [
            { name: 'Cloud Infrastructure Service', qty: 1, pricePerUnit: 200000, amount: 200000, taxPercent: '18%', taxAmount: 36000 },
          ],
        },
        {
          id: 'inv-b2c',
          invoiceNo: 'INV-ANNUAL-02',
          date: today,
          party: 'Walk-in Retail Buyer',
          gstin: '',
          total: 59000,
          totalTax: 9000,
          items: [
            { name: 'Hardware Peripheral', qty: 1, pricePerUnit: 50000, amount: 50000, taxPercent: '18%', taxAmount: 9000 },
          ],
        },
      ]);

      vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
        {
          id: 'pb-annual',
          billNo: 'PB-ANNUAL-01',
          date: today,
          party: 'Cisco Systems India',
          gstin: '29AAACC1234A1Z5',
          total: 118000,
          totalTax: 18000,
          items: [
            { name: 'Core Network Switch', qty: 1, pricePerUnit: 100000, amount: 100000, taxPercent: '18%', taxAmount: 18000 },
          ],
        },
      ]);

      const html = renderToString(<Gstr9ReportView />);

      // Verify Actions and Tabs
      expect(html).toContain('Table 4: Outward Supplies (Tax Payable)');
      expect(html).toContain('Table 6: Input Tax Credit (ITC) Details');
      expect(html).toContain('Excel');
      expect(html).toContain('Print');
      expect(html).toContain('Refresh');

      // Verify 4 KPI Summary Cards
      expect(html).toContain('Total Annual Turnover');
      expect(html).toContain('Total Output Tax');
      expect(html).toContain('Total Eligible ITC');
      expect(html).toContain('Net Tax Paid in Cash');

      // Verify old static mock numbers are NOT present
      expect(html).not.toContain('20,67,000.00');
      expect(html).not.toContain('2,74,660.00');
      expect(html).not.toContain('2,22,000.00');
      expect(html).not.toContain('52,660.00');
    });
  });

  describe('SacReportView', () => {
    it('aggregates live database service line items by SAC and invoice type', () => {
      vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
        {
          id: 'inv-sac-1',
          invoiceNo: 'SRV-101',
          date: today,
          party: 'Mindtree Consulting',
          invoiceType: 'Tax Invoice',
          stateOfSupply: 'Maharashtra',
          items: [
            {
              itemId: 'srv-1',
              name: 'Custom Software Development',
              sac: '998314',
              qty: 1,
              pricePerUnit: 75000,
              amount: 75000,
              taxPercent: '18%',
              taxAmount: 13500,
            },
          ],
        },
      ]);

      const html = renderToString(<SacReportView />);

      // Verify Report Title and Controls
      expect(html).toContain('SAC REPORT');
      expect(html).toContain('Excel Report');
      expect(html).toContain('Print');
      expect(html).toContain('Refresh');

      // Verify 4 KPI Summary Cards
      expect(html).toContain('Total SAC Entries');
      expect(html).toContain('Total Service Turnover');
      expect(html).toContain('Total Taxable Value');
      expect(html).toContain('Total Service Tax');

      // Verify SAC code and values from database
      expect(html).toContain('998314');
      expect(html).toContain('Tax Invoice');
      expect(html).toContain('75,000.00');
    });
  });

  describe('SaleSummaryByHsnReportView', () => {
    it('groups live sales invoices by HSN code and renders expandable rows with 4 KPI cards', () => {
      vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
        {
          id: 'inv-hsn-1',
          invoiceNo: 'HSN-INV-01',
          date: today,
          party: 'Tata Technologies',
          items: [
            {
              itemId: 'item-hsn',
              name: 'Precision Milling Machine',
              hsnSac: '845929',
              qty: 3,
              pricePerUnit: 80000,
              amount: 240000,
              taxPercent: '18%',
              taxAmount: 43200,
            },
          ],
        },
      ]);

      const html = renderToString(<SaleSummaryByHsnReportView />);

      // Verify Report Title and Controls
      expect(html).toContain('SALE SUMMARY BY HSN');
      expect(html).toContain('Export to Excel');
      expect(html).toContain('Print Report');
      expect(html).toContain('Refresh Data');

      // Verify 4 KPI Summary Cards
      expect(html).toContain('Total HSN Codes');
      expect(html).toContain('Total Sale Quantity');
      expect(html).toContain('Total Taxable Value');
      expect(html).toContain('Total Sale Value');

      // Verify HSN code and quantities
      expect(html).toContain('845929');
      expect(html).toContain('Precision Milling Machine');
      expect(html).toContain('2,40,000.00');
    });
  });

  describe('StockSummaryReportByItemCategoryReportView', () => {
    it('calls itemsStorage.getStockSummaryByCategory() and renders category rows without throwing error', () => {
      vi.spyOn(itemsStorage, 'getStockSummaryByCategory').mockReturnValue([
        { id: 1, category: 'Hardware Components', stockQty: 150, stockValue: 75000 },
        { id: 2, category: 'Networking Equipment', stockQty: 45, stockValue: 120000 },
      ]);

      const html = renderToString(<StockSummaryReportByItemCategoryReportView />);

      expect(html).toContain('STOCK SUMMARY BY ITEM CATEGORY');
      expect(html).toContain('Hardware Components');
      expect(html).toContain('Networking Equipment');
    });
  });

  describe('ExpenseCategoryReportView', () => {
    it('calls salesStorage.getExpenseCategoriesSummary() and renders expense category breakdown without throwing error', () => {
      vi.spyOn(salesStorage, 'getExpenseCategoriesSummary').mockReturnValue([
        { id: 1, category: 'Office Rent & Maintenance', categoryType: 'Indirect Expense', amount: 35000 },
        { id: 2, category: 'Freight & Logistics', categoryType: 'Direct Expense', amount: 12500 },
      ]);

      const html = renderToString(<ExpenseCategoryReportView />);

      expect(html).toContain('Expense Category');
      expect(html).toContain('Office Rent');
      expect(html).toContain('Freight');
    });
  });

  describe('SaleOrdersReportView', () => {
    it('initializes availableParties without TDZ ReferenceError and renders orders table', () => {
      vi.spyOn(salesStorage, 'getSaleOrders').mockReturnValue([
        {
          id: 'so-1',
          orderNo: 'SO-2024-001',
          partyName: 'Reliance Retail',
          type: 'Sale Order',
          date: today,
          dueDate: today,
          status: 'Open',
          total: 54000,
          advance: 10000,
          balance: 44000,
        },
      ]);

      const html = renderToString(<SaleOrdersReportView />);

      expect(html).toContain('Sale Order');
      expect(html).toContain('Reliance Retail');
    });

    it('handles orders with undefined advance, balance, or total without throwing TypeError', () => {
      vi.spyOn(salesStorage, 'getSaleOrders').mockReturnValue([
        {
          id: 'so-2',
          orderNo: 'SO-2024-002',
          partyName: 'Apex Distributors',
          date: today,
          total: 12000,
          // advance and balance intentionally omitted / undefined
        },
      ]);

      expect(() => renderToString(<SaleOrdersReportView />)).not.toThrow();
      const html = renderToString(<SaleOrdersReportView />);
      expect(html).toContain('Apex Distributors');
      expect(html).toContain('12,000.00');
    });
  });
});

