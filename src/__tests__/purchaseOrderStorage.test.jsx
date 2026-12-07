import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PurchaseOrderView from '../components/views/purchases/PurchaseOrderView';
import salesStorage, { mapBackendTransactionToFrontend } from '../utils/salesStorage';

describe('Purchase Order Storage & View Suite', () => {
  beforeEach(() => {
    salesStorage.setPurchaseOrders([]);
  });

  it('mapBackendTransactionToFrontend maps PURCHASE_ORDER correctly with poNo and Open status', () => {
    const rawBackendTx = {
      id: 'po-101',
      prefix: 'PO-',
      number: 'PO-0001',
      date: '2026-10-26',
      partyName: 'ABC Vendors',
      type: 'PURCHASE_ORDER',
      total: 1250,
      paidAmount: 0,
      balance: 1250,
      status: 'UNPAID',
      lines: [
        {
          id: 'line-1',
          itemName: 'Steel Rods',
          quantity: 10,
          rate: 125,
          lineTotal: 1250,
        },
      ],
    };

    const mapped = mapBackendTransactionToFrontend(rawBackendTx);
    expect(mapped.poNo).toBe('PO-0001');
    expect(mapped.partyName).toBe('ABC Vendors');
    expect(mapped.type).toBe('Purchase Order');
    expect(mapped.status).toBe('Open');
    expect(mapped.total).toBe(1250);
  });

  it('getNextPurchaseOrderNumber generates sequential PO numbers', () => {
    expect(salesStorage.getNextPurchaseOrderNumber()).toBe('PO-0001');

    salesStorage.setPurchaseOrders([
      { id: '1', poNo: 'PO-0001', partyName: 'V1', total: 100 },
      { id: '2', poNo: 'PO-0005', partyName: 'V2', total: 200 },
    ]);

    expect(salesStorage.getNextPurchaseOrderNumber()).toBe('PO-0006');
    expect(salesStorage.getNextPurchaseOrderNumber(1)).toBe('PO-0007');
  });

  it('savePurchaseOrder adds and updates purchase orders in memory', async () => {
    await salesStorage.savePurchaseOrder({
      id: 'po-custom-1',
      poNo: 'PO-0042',
      partyName: 'Supplier X',
      total: 5000,
    });

    const orders = salesStorage.getPurchaseOrders();
    expect(orders.length).toBe(1);
    expect(orders[0].poNo).toMatch(/^PO-\d+$/);
    expect(orders[0].partyName).toBe('Supplier X');
    expect(orders[0].total).toBe(5000);

    // Update existing
    await salesStorage.savePurchaseOrder({
      id: orders[0].id,
      poNo: orders[0].poNo,
      partyName: 'Supplier X Updated',
      total: 6000,
    });

    const updated = salesStorage.getPurchaseOrders();
    expect(updated.length).toBe(1);
    expect(updated[0].partyName).toBe('Supplier X Updated');
    expect(updated[0].total).toBe(6000);
  });

  it('renders PurchaseOrderView table with PO NO, Party Name, and Status', () => {
    salesStorage.setPurchaseOrders([
      {
        id: 'po-1',
        poNo: 'PO-0001',
        partyName: 'Acme Supplies',
        categoryName: 'Purchase Order',
        type: 'Purchase Order',
        total: 2500,
        status: 'Open',
        date: new Date().toLocaleDateString('en-GB'),
      },
    ]);

    const html = renderToString(
      <PurchaseOrderView
        onNavigateToCreatePO={() => {}}
        onNavigateToCreatePurchase={() => {}}
      />
    );

    expect(html).toContain('PO-0001');
    expect(html).toContain('Acme Supplies');
    expect(html).toContain('2,500.00');
    expect(html).toContain('Open');
  });

  it('shows skeleton rows first, then the illustration empty state when the response has no purchase orders', async () => {
    salesStorage.setPurchaseOrders([]);
    // First paint (before any backend response): skeleton, not a premature empty state.
    const firstPaint = renderToString(
      <PurchaseOrderView onNavigateToCreatePO={() => {}} onNavigateToCreatePurchase={() => {}} />
    );
    expect(firstPaint).toContain('table-skeleton-row');
    expect(firstPaint).not.toContain('Add Your First Purchase Order');

    // After the (empty) response: the illustration.
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const sync = vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
      await act(async () => {
        root.render(<PurchaseOrderView onNavigateToCreatePO={() => {}} onNavigateToCreatePurchase={() => {}} />);
      });
      await act(async () => {});
      expect(host.textContent).toContain('Add Your First Purchase Order');
      expect(host.textContent).toContain('Make & share purchase orders');
    } finally {
      await act(async () => root.unmount());
      host.remove();
      sync.mockRestore();
    }
  });
});
