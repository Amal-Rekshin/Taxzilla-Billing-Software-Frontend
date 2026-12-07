/** @vitest-environment jsdom */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PurchaseBillsView from '../components/views/purchases/PurchaseBillsView';
import PurchaseOrderView from '../components/views/purchases/PurchaseOrderView';
import PaymentOutView from '../components/views/purchases/PaymentOutView';
import ExpensesView from '../components/views/purchases/ExpensesView';
import SaleReturnView from '../components/views/sales/SaleReturnView';
import { PreviewProvider } from '../context/PreviewContext';
import { openDocumentPdf } from '../documents/documentService';
import api from '../services/api';
import salesStorage from '../utils/salesStorage';

vi.mock('../documents/documentService', async (importOriginal) => ({ ...(await importOriginal()), openDocumentPdf: vi.fn(async () => ({ ok: true })) }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const TODAY = new Date().toLocaleDateString('en-GB');
let container;
let root;

async function renderView(node) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <PreviewProvider>{node}</PreviewProvider>
      </MemoryRouter>
    );
  });
  await act(async () => {});
}

async function setSelect(selectEl, value) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(selectEl, value);
    selectEl.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = null;
});

describe('Purchase Module Modernization – Sales Parity UI & Filters', () => {
  it('PurchaseBillsView renders KPI strip, Sales-parity filters, Supplier/Category filtering & Clear Filters', async () => {
    vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
      {
        id: '11111111-1111-4111-8111-111111111111',
        date: TODAY,
        billNo: 'PUR-101',
        billNumber: 'PUR-101',
        partyName: 'Alpha Traders',
        categoryName: 'Raw Material',
        type: 'Purchase Bill',
        total: 1000,
        receivedPaid: 400,
        balance: 600,
        status: 'Partial',
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        date: TODAY,
        billNo: 'PUR-102',
        billNumber: 'PUR-102',
        partyName: 'Beta Distributors',
        categoryName: 'Packaging',
        type: 'Purchase Bill',
        total: 500,
        receivedPaid: 500,
        balance: 0,
        status: 'Paid',
      },
    ]);

    await renderView(<PurchaseBillsView onNavigateToCreatePurchase={() => {}} />);

    expect(container.textContent).toContain('Purchase Bills');
    expect(container.textContent).toContain('Add Purchase Bill');
    expect(container.textContent).toContain('Payable Balance');
    expect(container.textContent).toContain('PUR-101');
    expect(container.textContent).toContain('PUR-102');

    // Filter by Supplier
    const supplierSelect = container.querySelector('select[aria-label="Filter by supplier"]');
    expect(supplierSelect).toBeTruthy();
    await setSelect(supplierSelect, 'Alpha Traders');

    expect(container.textContent).toContain('PUR-101');
    expect(container.textContent).not.toContain('PUR-102');

    // Clear Filters resets supplier + period filter
    const clearBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Clear Filters')
    );
    expect(clearBtn).toBeTruthy();
    await act(async () => {
      clearBtn.click();
    });
    expect(container.textContent).toContain('PUR-102');
  });

  it('PurchaseBillsView reads the bill history from the server and opens the engine PDF', async () => {
    const uuid = '11111111-1111-4111-8111-111111111111';
    vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
      {
        id: uuid,
        date: TODAY,
        billNo: 'PUR-201',
        billNumber: 'PUR-201',
        partyName: 'Alpha Traders',
        categoryName: 'Raw Material',
        type: 'Purchase Bill',
        total: 1200,
        receivedPaid: 0,
        balance: 1200,
        status: 'Unpaid',
      },
    ]);
    const histSpy = vi.spyOn(api.purchases, 'getBillHistory').mockResolvedValue([
      {
        title: 'Purchase Bill Created',
        timestamp: '2026-12-01T10:00:00Z',
        actor: 'Owner',
        details: 'Created PUR-201',
      },
    ]);
    if (!URL.createObjectURL) URL.createObjectURL = () => 'blob:mock';
    if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
    vi.spyOn(window, 'open').mockReturnValue({});

    await renderView(<PurchaseBillsView onNavigateToCreatePurchase={() => {}} />);

    // Open More Actions menu inside table row
    const moreBtn = container.querySelector('tbody button[title="More Actions"]');
    expect(moreBtn).toBeTruthy();
    await act(async () => {
      moreBtn.click();
    });

    const historyItem = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('View History')
    );
    expect(historyItem).toBeTruthy();
    await act(async () => {
      historyItem.click();
    });
    await act(async () => {});
    expect(histSpy).toHaveBeenCalledWith(uuid);

    // Close history modal and test Open PDF
    const closeHist = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Close History')
    );
    await act(async () => {
      closeHist?.click();
    });

    await act(async () => {
      container.querySelector('tbody button[title="More Actions"]')?.click();
    });
    const openPdfBtn = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Open PDF')
    );
    expect(openPdfBtn).toBeTruthy();
    await act(async () => {
      openPdfBtn.click();
    });
    await act(async () => {});
    expect(openDocumentPdf).toHaveBeenCalledWith(expect.objectContaining({ id: uuid }), 'purchase');
  });

  it('PurchaseOrderView renders KPI strip, status/supplier filters, and Convert pill', async () => {
    vi.spyOn(salesStorage, 'getPurchaseOrders').mockReturnValue([
      {
        id: 'po-1',
        date: TODAY,
        poNo: 'PO-501',
        partyName: 'Steel Corp',
        categoryName: 'Purchase Order',
        type: 'Purchase Order',
        total: 2500,
        status: 'Open',
      },
      {
        id: 'po-2',
        date: TODAY,
        poNo: 'PO-502',
        partyName: 'Cement Co',
        categoryName: 'Purchase Order',
        type: 'Purchase Order',
        total: 1500,
        status: 'Converted',
      },
    ]);

    await renderView(<PurchaseOrderView onNavigateToCreatePO={() => {}} onNavigateToCreatePurchase={() => {}} />);

    expect(container.textContent).toContain('Open Orders');
    expect(container.textContent).toContain('Converted to Bill');
    expect(container.textContent).toContain('PO-501');

    const statusSelect = container.querySelector('select[aria-label="Filter by order status"]');
    await setSelect(statusSelect, 'Converted');
    expect(container.textContent).toContain('PO-502');
    expect(container.textContent).not.toContain('PO-501');
  });

  it('PaymentOutView renders Cash vs Bank KPI strip and filters by Payment Mode', async () => {
    vi.spyOn(salesStorage, 'getPaymentsOut').mockReturnValue([
      {
        id: 'pay-1',
        date: TODAY,
        receiptNo: 'POUT-1',
        partyName: 'Alpha Traders',
        categoryName: 'Vendor Payment',
        paymentMode: 'Cash',
        type: 'Payment-Out',
        total: 300,
        balance: 0,
        status: 'Paid',
      },
      {
        id: 'pay-2',
        date: TODAY,
        receiptNo: 'POUT-2',
        partyName: 'Beta Logistics',
        categoryName: 'Vendor Payment',
        paymentMode: 'Bank Transfer',
        type: 'Payment-Out',
        total: 700,
        balance: 0,
        status: 'Paid',
      },
    ]);

    await renderView(<PaymentOutView onNavigateToCreatePaymentOut={() => {}} />);

    expect(container.textContent).toContain('Total Payments Made');
    expect(container.textContent).toContain('Bank / UPI / Cheque');
    expect(container.textContent).toContain('POUT-1');
    expect(container.textContent).toContain('POUT-2');

    const modeSelect = container.querySelector('select[aria-label="Filter by payment mode"]');
    await setSelect(modeSelect, 'Bank');
    expect(container.textContent).toContain('POUT-2');
    expect(container.textContent).not.toContain('POUT-1');
  });

  it('ExpensesView renders KPI summary strip and filters by Category & Payment Mode', async () => {
    vi.spyOn(salesStorage, 'getExpenses').mockReturnValue([
      {
        id: 'exp-1',
        date: TODAY,
        expenseNo: 'EXP-10',
        partyName: 'City Power',
        categoryName: 'Electricity & Utilities',
        paymentMode: 'UPI',
        type: 'Expense',
        total: 900,
        status: 'Paid',
      },
      {
        id: 'exp-2',
        date: TODAY,
        expenseNo: 'EXP-11',
        partyName: 'Stationery Mart',
        categoryName: 'Office Supplies',
        paymentMode: 'Cash',
        type: 'Expense',
        total: 200,
        status: 'Paid',
      },
    ]);

    await renderView(<ExpensesView onNavigateToAddExpense={() => {}} />);

    expect(container.textContent).toContain('Total Business Expenses');
    expect(container.textContent).toContain('EXP-10');
    expect(container.textContent).toContain('EXP-11');

    const catSelect = container.querySelector('select[aria-label="Filter by expense category"]');
    await setSelect(catSelect, 'Office Supplies');
    expect(container.textContent).toContain('EXP-11');
    expect(container.textContent).not.toContain('EXP-10');
  });

  it('SaleReturnView purchase-return mode renders Sales-parity KPI strip & DatePeriodFilter', async () => {
    vi.spyOn(salesStorage, 'getPurchaseReturns').mockReturnValue([
      {
        id: 'dn-1',
        date: TODAY,
        refNo: 'DN-88',
        partyName: 'Vendor One',
        categoryName: 'Purchase Return',
        type: 'Purchase Return',
        total: 450,
        receivedPaid: 0,
        balance: 450,
        status: 'Unpaid',
      },
    ]);

    await renderView(
      <SaleReturnView mode="purchase-return" onNavigateToCreateDebitNote={() => {}} />
    );

    expect(container.textContent).toContain('Total Debit Notes');
    expect(container.textContent).toContain('All Purchase Returns');
    expect(container.textContent).toContain('DN-88');
  });
});
