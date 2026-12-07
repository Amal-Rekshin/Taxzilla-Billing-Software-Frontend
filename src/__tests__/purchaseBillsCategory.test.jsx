import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import PurchaseBillsView from '../components/views/purchases/PurchaseBillsView';
import salesStorage, { mapBackendTransactionToFrontend } from '../utils/salesStorage';

describe('PurchaseBillsView Category & Data Mapping', () => {
  beforeEach(() => {
    salesStorage.setPurchaseBills([]);
  });

  it('mapBackendTransactionToFrontend populates categoryName, receivedPaid, and formatted type', () => {
    const rawBackendTx = {
      id: 'tx-101',
      prefix: 'BILL-',
      number: '0001',
      date: '2026-10-26',
      partyName: 'Rekshin',
      type: 'PURCHASE_BILL',
      total: 840,
      paidAmount: 0,
      balance: 840,
      status: 'UNPAID',
      lines: [
        {
          id: 'line-1',
          itemName: 'General Item',
          quantity: 1,
          rate: 840,
          lineTotal: 840,
        },
      ],
    };

    const mapped = mapBackendTransactionToFrontend(rawBackendTx);
    expect(mapped.billNo).toBe('BILL-0001');
    expect(mapped.partyName).toBe('Rekshin');
    expect(mapped.categoryName).toBe('General Purchase');
    expect(mapped.type).toBe('Purchase Bill');
    expect(mapped.receivedPaid).toBe(0);
    expect(mapped.balance).toBe(840);
  });

  it('renders PurchaseBillsView table with Category Name, clean Type, and formatted Paid amount without NaN', () => {
    const todayStr = new Date().toLocaleDateString('en-GB');
    salesStorage.setPurchaseBills([
      {
        id: '1',
        billNo: 'BILL-0001',
        partyName: 'Rekshin',
        categoryName: 'General Purchase',
        type: 'Purchase Bill',
        total: 840,
        receivedPaid: 0,
        balance: 840,
        status: 'Unpaid',
        date: todayStr,
      },
    ]);

    const html = renderToString(<PurchaseBillsView onNavigateToCreatePurchase={() => {}} />);

    // Table header and cells
    expect(html).toContain('CATEGORY NAME');
    expect(html).toContain('General Purchase');
    expect(html).toContain('Purchase Bill');
    expect(html).toContain('BILL-0001');
    expect(html).toContain('Rekshin');

    // Never contain ₹ NaN
    expect(html).not.toContain('₹ NaN');
    expect(html).not.toContain('NaN');
  });

  it('safely handles legacy backend records that lack categoryName and receivedPaid', () => {
    const todayStr = new Date().toLocaleDateString('en-GB');
    // Simulating backend record directly loaded into purchase bills
    salesStorage.setPurchaseBills([
      {
        id: '2',
        billNo: 'BILL-0002',
        partyName: 'Vendor ABC',
        // missing categoryName and receivedPaid
        type: 'PURCHASE_BILL',
        total: 1200,
        balance: 1200,
        status: 'Unpaid',
        date: todayStr,
      },
    ]);

    const html = renderToString(<PurchaseBillsView onNavigateToCreatePurchase={() => {}} />);
    // Fallback category name should be rendered
    expect(html).toContain('General Purchase');
    expect(html).toContain('Purchase Bill');
    // Paid should show 0.00 and NEVER NaN
    expect(html).not.toContain('NaN');
  });
});
