import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ItemReportByPartyReportView from '../components/views/reports/ItemReportByPartyReportView';
import PartyReportByItemReportView from '../components/views/reports/PartyReportByItemReportView';
import itemsStorage from '../utils/itemsStorage';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';

describe('Report Subtitle Filters Test Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders workable subtitle filter section in PartyReportByItemReportView with parties, categories, and items', () => {
    const today = new Date().toISOString().split('T')[0];

    // Mock products
    vi.spyOn(itemsStorage, 'getProducts').mockReturnValue([
      { id: 'p-1', name: 'MacBook Pro M3', category: 'Laptops', salePrice: 199999 },
      { id: 'p-2', name: 'Magic Mouse', category: 'Accessories', salePrice: 7500 },
    ]);

    // Mock categories
    vi.spyOn(itemsStorage, 'getCategories').mockReturnValue([
      { id: 'cat-1', name: 'Laptops' },
      { id: 'cat-2', name: 'Accessories' },
    ]);

    // Mock parties
    vi.spyOn(partiesStorage, 'getParties').mockReturnValue([
      { id: 'pty-1', name: 'Tata Consultancy Services' },
      { id: 'pty-2', name: 'Wipro Technologies' },
    ]);

    // Mock sales invoices
    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
      {
        id: 'inv-101',
        invoiceNo: 'INV-101',
        date: today,
        party: 'Tata Consultancy Services',
        items: [
          { itemId: 'p-1', name: 'MacBook Pro M3', qty: 2, pricePerUnit: 199999, amount: 399998, category: 'Laptops' },
        ],
      },
    ]);

    // Mock purchase bills
    vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
      {
        id: 'bill-201',
        billNo: 'BILL-201',
        date: today,
        party: 'Apple India Supplier',
        items: [
          { itemId: 'p-1', name: 'MacBook Pro M3', qty: 5, pricePerUnit: 170000, amount: 850000, category: 'Laptops' },
        ],
      },
    ]);

    const html = renderToString(<PartyReportByItemReportView />);

    // Check Subtitle Bar
    expect(html).toContain('Party Report by Item');
    expect(html).toContain('Between');

    // Check Subtitle Filter Row
    expect(html).toContain('FILTERS:');
    expect(html).toContain('All Parties');
    expect(html).toContain('Tata Consultancy Services');
    expect(html).toContain('All Categories');
    expect(html).toContain('Laptops');
    expect(html).toContain('All Items');
    expect(html).toContain('MacBook Pro M3');

    // Check Data Rendered
    expect(html).toContain('3,99,998.00');
    expect(html).toContain('8,50,000.00');
  });

  it('renders workable subtitle filter section in ItemReportByPartyReportView with date range and party filters', () => {
    const today = new Date().toISOString().split('T')[0];

    // Mock sales invoices
    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
      {
        id: 'inv-301',
        invoiceNo: 'INV-301',
        date: today,
        party: 'Reliance Retail',
        items: [
          { name: 'Ergonomic Office Chair', qty: 10, pricePerUnit: 12000, amount: 120000 },
        ],
      },
    ]);

    // Mock purchase bills
    vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
      {
        id: 'bill-301',
        billNo: 'BILL-301',
        date: today,
        party: 'Godrej Interio',
        items: [
          { name: 'Ergonomic Office Chair', qty: 15, pricePerUnit: 8000, amount: 120000 },
        ],
      },
    ]);

    const html = renderToString(<ItemReportByPartyReportView />);

    // Check Subtitle Bar & Filters
    expect(html).toContain('DETAILS');
    expect(html).toContain('Between');
    expect(html).toContain('FILTERS:');
    expect(html).toContain('All Parties');
    expect(html).toContain('Reliance Retail');

    // Check Table data
    expect(html).toContain('Ergonomic Office Chair');
    expect(html).toContain('1,20,000.00');
  });
});
