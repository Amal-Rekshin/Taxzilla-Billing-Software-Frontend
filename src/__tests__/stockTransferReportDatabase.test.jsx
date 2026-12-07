import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StockTransferReportView from '../components/views/reports/StockTransferReportView';
import { formatDateDisplay } from '../utils/dateUtils';
import itemsStorage from '../utils/itemsStorage';

describe('StockTransferReportView Database & Live Data Integration', () => {
  const today = formatDateDisplay(new Date());

  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders inter-godown stock transfers retrieved from database / storage', () => {
    // Mock database transfers in itemsStorage
    vi.spyOn(itemsStorage, 'getGodownTransfers').mockReturnValue([
      {
        id: 'trf-101',
        transferNo: 'TRF-001',
        date: today,
        fromGodown: 'Main Warehouse (Chennai)',
        toGodown: 'City Branch Outlet',
        notes: 'Monthly distribution',
        items: [
          { itemId: 'itm-1', name: 'Organic Neem Shampoo 200ml', transferQty: 50, unit: 'PCS' },
          { itemId: 'itm-2', name: 'Handmade Herbal Soap 100g', transferQty: 100, unit: 'BARS' },
        ],
      },
      {
        id: 'trf-102',
        transferNo: 'TRF-002',
        date: today,
        fromGodown: 'Hub North Godown',
        toGodown: 'City Branch Outlet',
        notes: 'Urgent restocking',
        items: [
          { itemId: 'itm-3', name: 'Ayurvedic Hair Oil 100ml', transferQty: 80, unit: 'BTL' },
        ],
      },
    ]);

    const html = renderToString(<StockTransferReportView />);

    // Top bar filters & actions
    expect(html).toContain('Filter by :');
    expect(html).toContain('Refresh');

    // Live Database indicator
    expect(html).toContain('Live Database Data');
    expect(html).toContain('2 transfers');

    // Table Headers
    expect(html).toContain('TRANSACTION DATE');
    expect(html).toContain('FROM');
    expect(html).toContain('TO');
    expect(html).toContain('ITEMS');
    expect(html).toContain('NO OF ITEMS');
    expect(html).toContain('QUANTITY TRANSFERRED');
    expect(html).toContain('ACTIONS');

    // Transferred Godowns
    expect(html).toContain('Main Warehouse (Chennai)');
    expect(html).toContain('City Branch Outlet');
    expect(html).toContain('Hub North Godown');

    // Transferred Items
    expect(html).toContain('Organic Neem Shampoo 200ml, Handmade Herbal Soap 100g');
    expect(html).toContain('Ayurvedic Hair Oil 100ml');

    // Reference challan numbers
    expect(html).toContain('Ref: TRF-001');
    expect(html).toContain('Ref: TRF-002');

    // Quantities: 150 PCS, 80 BTL
    expect(html).toContain('150 PCS');
    expect(html).toContain('80 BTL');

    // Footer Totals: Total items transferred = 2 + 1 = 3; Total Qty = 150 + 80 = 230
    expect(html).toContain('Total Items Transferred:');
    expect(html).toContain('3');
    expect(html).toContain('Total Quantity Transferred:');
    expect(html).toContain('230');
  });

  it('renders friendly empty state when no stock transfers exist in database', () => {
    vi.spyOn(itemsStorage, 'getGodownTransfers').mockReturnValue([]);

    const html = renderToString(<StockTransferReportView />);

    expect(html).toContain('No Stock Transfer Transactions Found.');
    expect(html).toContain('Inter-godown stock transfers are recorded through Godown Management');
    expect(html).toContain('Refresh from DB');
    expect(html).toContain('Live Database Data (0 transfers)');
  });
});
