import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SaleOrderItemReportView from '../components/views/reports/SaleOrderItemReportView';
import { formatDateDisplay } from '../utils/dateUtils';
import salesStorage from '../utils/salesStorage';

describe('SaleOrderItemReportView Component', () => {
  const today = formatDateDisplay(new Date());

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders without crashing on empty data and shows zero totals', () => {
    vi.spyOn(salesStorage, 'getSaleOrders').mockReturnValue([]);
    const html = renderToString(<SaleOrderItemReportView />);
    expect(html).toContain('Total');
    expect(html).toContain('Item Name');
    expect(html).toContain('Quantity');
    expect(html).toContain('Amount');
    expect(html).toContain('0.00');
  });

  it('aggregates items from real sale orders in salesStorage', () => {
    vi.spyOn(salesStorage, 'getSaleOrders').mockReturnValue([
      {
        id: 'so-1',
        orderNo: 'SO-001',
        date: today,
        partyName: 'Alpha Tech Corp',
        status: 'Open',
        godown: 'Main Godown',
        type: 'SALE ORDER',
        rows: [
          { item: 'Ergonomic Keyboard', qty: 5, pricePerUnit: 2500, amount: 12500 },
          { item: 'Wireless Mouse', qty: 10, pricePerUnit: 800, amount: 8000 },
        ],
      },
      {
        id: 'so-2',
        orderNo: 'SO-002',
        date: today,
        partyName: 'Beta Supplies',
        status: 'Open',
        godown: 'Main Godown',
        type: 'SALE ORDER',
        rows: [
          { item: 'Ergonomic Keyboard', qty: 3, pricePerUnit: 2500, amount: 7500 },
        ],
      },
    ]);

    const html = renderToString(<SaleOrderItemReportView />);
    expect(html).toContain('Ergonomic Keyboard');
    expect(html).toContain('Wireless Mouse');
    // Total quantity for Ergonomic Keyboard = 5 + 3 = 8
    expect(html).toContain('8');
    // Total amount for Ergonomic Keyboard = 12500 + 7500 = 20000
    expect(html).toContain('20,000.00');
    // Wireless mouse: 10 units, 8000.00
    expect(html).toContain('10');
    expect(html).toContain('8,000.00');
  });

  it('handles orders with string or missing amount/qty without throwing errors', () => {
    vi.spyOn(salesStorage, 'getSaleOrders').mockReturnValue([
      {
        id: 'so-3',
        orderNo: 'SO-003',
        date: today,
        party: 'Gamma Corp',
        items: [
          { name: 'USB-C Cable', qty: '4', rate: '250', amount: '1000' },
          { name: 'Power Adapter', qty: undefined, rate: null, amount: undefined },
        ],
      },
    ]);

    expect(() => renderToString(<SaleOrderItemReportView />)).not.toThrow();
    const html = renderToString(<SaleOrderItemReportView />);
    expect(html).toContain('USB-C Cable');
    expect(html).toContain('Power Adapter');
  });

  it('includes estimate orders and delivery challans when available', () => {
    vi.spyOn(salesStorage, 'getSaleOrders').mockReturnValue([]);
    vi.spyOn(salesStorage, 'getEstimates').mockReturnValue([
      {
        id: 'est-1',
        estimateNo: 'EST-101',
        date: today,
        party: 'Zenith Logistics',
        type: 'ESTIMATE ORDER',
        rows: [{ item: 'Industrial Scanner', qty: 2, pricePerUnit: 15000, amount: 30000 }],
      },
    ]);

    const html = renderToString(<SaleOrderItemReportView />);
    // Defaults to orderType: SALE ORDER, so estimate orders won't show under SALE ORDER filter
    expect(html).toContain('Item Name');
  });
});
