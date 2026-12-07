import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConsumptionReportView from '../components/views/reports/ConsumptionReportView';
import { formatDateDisplay } from '../utils/dateUtils';
import salesStorage from '../utils/salesStorage';

describe('ConsumptionReportView Database & Live Data Integration', () => {
  const today = formatDateDisplay(new Date());

  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders raw material consumption records retrieved from database / storage', () => {
    // Mock database job work outs in salesStorage
    vi.spyOn(salesStorage, 'getJobWorkOuts').mockReturnValue([
      {
        id: 1,
        jobNo: 'JOB-001',
        partyName: 'Apex Production Unit',
        invoiceDate: today,
        finishedGood: 'Cotton Casual Shirts',
        godown: 'Main Godown',
        rawMaterials: [
          { id: 101, name: 'Cotton Fabric 100% (Grey)', qty: '120', unit: 'METERS', price: '85' },
          { id: 102, name: 'Polyester Thread Rolls', qty: '10', unit: 'ROLLS', price: '45' },
        ],
      },
      {
        id: 2,
        jobNo: 'JOB-002',
        partyName: 'Denim Plant B',
        invoiceDate: today,
        finishedGood: 'Denim Standard Jeans',
        godown: 'Fabrics Godown',
        rawMaterials: [
          { id: 201, name: 'Heavy Denim Raw Fabric', qty: '200', unit: 'METERS', price: '150' },
        ],
      },
    ]);

    const html = renderToString(<ConsumptionReportView />);

    // Top bar filters & actions
    expect(html).toContain('Filter by :');
    expect(html).toContain('Refresh');

    // Live Database indicator
    expect(html).toContain('Live Database Data');
    expect(html).toContain('3 entries');

    // Table Headers
    expect(html).toContain('ITEM NAME');
    expect(html).toContain('DATE');
    expect(html).toContain('QTY CONSUMED');
    expect(html).toContain('AMOUNT');
    expect(html).toContain('DETAILS');

    // Raw Materials rendered from database
    expect(html).toContain('Cotton Fabric 100% (Grey)');
    expect(html).toContain('Polyester Thread Rolls');
    expect(html).toContain('Heavy Denim Raw Fabric');

    // Reference challan numbers
    expect(html).toContain('Ref: JOB-001');
    expect(html).toContain('Ref: JOB-002');

    // Quantities & Units
    expect(html).toContain('120 METERS');
    expect(html).toContain('10 ROLLS');
    expect(html).toContain('200 METERS');

    // Amounts: 120 * 85 = 10,200.00; 10 * 45 = 450.00; 200 * 150 = 30,000.00
    // Total Amount = 10,200 + 450 + 30,000 = 40,650.00
    // Total Qty = 120 + 10 + 200 = 330
    expect(html).toContain('10,200.00');
    expect(html).toContain('450.00');
    expect(html).toContain('30,000.00');

    // Footer Totals
    expect(html).toContain('Total Qty Consumed:');
    expect(html).toContain('330');
    expect(html).toContain('Total Amount:');
    expect(html).toContain('40,650.00');
  });

  it('renders friendly empty state when no job work out challans or raw materials exist in database', () => {
    vi.spyOn(salesStorage, 'getJobWorkOuts').mockReturnValue([]);

    const html = renderToString(<ConsumptionReportView />);

    expect(html).toContain('No raw material consumption data found.');
    expect(html).toContain('Consumption records are generated automatically from Job Work Out challans');
    expect(html).toContain('Refresh from DB');
    expect(html).toContain('Live Database Data (0 entries)');
  });
});
