// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PreviewProvider } from '../context/PreviewContext';
import api, { authStore } from '../services/api';
import * as documentService from '../documents/documentService';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';
import {
  buildDuplicatePayload,
  buildPartyRowContext,
  buildPartyRowMenuConfig,
  canonicalPartyTxnType,
} from '../utils/partyTransactionActions';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PARTY_ID = '11111111-1111-4111-8111-111111111111';
const INV_ID = '22222221-2222-4222-8222-222222222222';
const BILL_ID = '33333331-3333-4333-8333-333333333333';
const EST_ID = '44444441-4444-4444-8444-444444444444';
const PAY_IN_ID = '55555551-5555-4555-8555-555555555555';

const ACTION_KEYS = [
  'EDIT', 'GENERATE_EINVOICE', 'RECEIVE_PAYMENT', 'CONVERT_TO_RETURN', 'PREVIEW_CHALLAN',
  'CANCEL', 'DELETE', 'DUPLICATE', 'OPEN_PDF', 'PREVIEW', 'PRINT', 'SHARE', 'VIEW_HISTORY',
];

const allEnabledActions = (overrides = {}) =>
  Object.fromEntries(ACTION_KEYS.map((k) => [k, overrides[k] || { state: 'ENABLED' }]));

const { default: PartyDetailsView } = await import('../components/views/parties/PartyDetailsView');

vi.mock('../documents/documentService', async (importOriginal) => ({
  ...(await importOriginal()),
  openDocumentPdf: vi.fn(async () => ({ ok: true })),
  printDocument: vi.fn(async () => ({ ok: true })),
}));

let container;
let root;
let props;

async function renderPartiesView() {
  props = {
    onNavigateToImportParties: vi.fn(),
    onNavigateToCreateSale: vi.fn(),
    onNavigateToCreatePurchase: vi.fn(),
    onNavigateToReport: vi.fn(),
    onNavigateToSettings: vi.fn(),
  };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <PreviewProvider>
          <PartyDetailsView {...props} />
        </PreviewProvider>
      </MemoryRouter>
    );
  });
  await act(async () => {});
}

const txnRowByTypeAndNumber = (typeSnippet, numSnippet) =>
  [...container.querySelectorAll('tbody tr')].find(
    (tr) => tr.textContent.includes(typeSnippet) && tr.textContent.includes(numSnippet)
  );

const openMenuForRow = async (tr) => {
  const btn = tr.querySelector('button[title="More Actions"]');
  expect(btn).toBeTruthy();
  await act(async () => {
    btn.click();
  });
};

const getOpenMenuButtons = () => [...document.body.querySelectorAll('div.fixed ~ div button')];
const findMenuButton = (label) => getOpenMenuButtons().find((b) => b.textContent.includes(label));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(authStore, 'getToken').mockReturnValue('test-jwt-token');
  vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM_ID);
  vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'u1', role: 'ADMIN', firmIds: [FIRM_ID] });

  const party = {
    id: PARTY_ID,
    name: 'Acme Enterprise',
    phone: '9876543210',
    email: 'acme@example.com',
    gstin: '29ABCDE1234F1Z5',
    billingAddress: '12 MG Road, Bengaluru',
    shippingAddress: '44 Indiranagar, Bengaluru',
    balance: '1000.00',
    currentBalance: 1000,
    status: 'Receivable',
    txns: [],
  };

  vi.spyOn(partiesStorage, 'getParties').mockReturnValue([party]);
  vi.spyOn(partiesStorage, 'syncFromBackend').mockResolvedValue([party]);
  vi.spyOn(partiesStorage, 'saveParties').mockImplementation(() => {});
  vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue();

  vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
    {
      id: INV_ID,
      docNo: 'INV-0001',
      invoiceNo: 'INV-0001',
      rawType: 'SALE_INVOICE',
      type: 'Sale Invoice',
      partyId: PARTY_ID,
      party: 'Acme Enterprise',
      partyName: 'Acme Enterprise',
      date: '02/12/2026',
      dueDate: '09/12/2026',
      total: 1000,
      received: 0,
      paidAmount: 0,
      balance: 1000,
      status: 'Unpaid',
      businessId: FIRM_ID,
      allowedActions: allEnabledActions({
        GENERATE_EINVOICE: { state: 'DISABLED', code: 'EINVOICE_NOT_CONFIGURED', reason: 'e-Invoice integration not configured' },
      }),
      items: [{ id: 'l1', item: 'Consulting', qty: 2, unit: 'NOS', rate: 500, amount: 1000 }],
      linesLoaded: true,
    },
  ]);

  vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
    {
      id: BILL_ID,
      docNo: 'INV-0001', // Same displayed number as Sale Invoice to verify ID+type disambiguation!
      billNo: 'INV-0001',
      billNumber: 'INV-0001',
      rawType: 'PURCHASE_BILL',
      type: 'Purchase Bill',
      partyId: PARTY_ID,
      party: 'Acme Enterprise',
      partyName: 'Acme Enterprise',
      date: '01/12/2026',
      dueDate: '08/12/2026',
      total: 500,
      received: 0,
      paidAmount: 0,
      balance: 500,
      status: 'Unpaid',
      businessId: FIRM_ID,
      items: [{ id: 'p1', item: 'Raw Copper', qty: 5, unit: 'KG', rate: 100, amount: 500 }],
      linesLoaded: true,
    },
  ]);

  vi.spyOn(salesStorage, 'getEstimates').mockReturnValue([
    {
      id: EST_ID,
      docNo: 'EST-0001',
      estimateNo: 'EST-0001',
      rawType: 'ESTIMATE',
      type: 'Estimate',
      partyId: PARTY_ID,
      partyName: 'Acme Enterprise',
      date: '01/12/2026',
      total: 750,
      balance: 750,
      status: 'Unpaid',
      businessId: FIRM_ID,
      items: [{ id: 'e1', item: 'Setup Service', qty: 1, unit: 'NOS', rate: 750, amount: 750 }],
      linesLoaded: true,
    },
  ]);

  vi.spyOn(salesStorage, 'getPaymentsIn').mockReturnValue([
    {
      id: PAY_IN_ID,
      docNo: 'RCPT-001',
      receiptNo: 'RCPT-001',
      rawType: 'PAYMENT_IN',
      type: 'Payment In',
      partyId: PARTY_ID,
      partyName: 'Acme Enterprise',
      date: '02/12/2026',
      total: 400,
      receivedAmount: 400,
      balance: 0,
      status: 'Received',
      paymentType: 'UPI',
      businessId: FIRM_ID,
    },
  ]);

  vi.spyOn(salesStorage, 'getSaleOrders').mockReturnValue([]);
  vi.spyOn(salesStorage, 'getDeliveryChallans').mockReturnValue([]);
  vi.spyOn(salesStorage, 'getJobWorkOuts').mockReturnValue([]);
  vi.spyOn(salesStorage, 'getProformas').mockReturnValue([]);
  vi.spyOn(salesStorage, 'getSaleReturns').mockReturnValue([]);
  vi.spyOn(salesStorage, 'getPurchaseOrders').mockReturnValue([]);
  vi.spyOn(salesStorage, 'getPurchaseReturns').mockReturnValue([]);
  vi.spyOn(salesStorage, 'getPaymentsOut').mockReturnValue([]);
  vi.spyOn(salesStorage, 'getExpenses').mockReturnValue([]);
});

afterEach(() => {
  if (root) {
    act(() => root.unmount());
    root = null;
  }
  if (container && container.parentNode) {
    container.parentNode.removeChild(container);
    container = null;
  }
  window.taxzillaConfirm = undefined;
  vi.restoreAllMocks();
});

describe('Parties Transaction-Type Action Mapping & Guards', () => {
  it('enforces transaction-type-specific actions across Sale, Purchase, Return, Order, Estimate, Payment & Expense types', () => {
    const typesToCheck = [
      'Sale Invoice',
      'Sale Return',
      'Payment In',
      'Estimate',
      'Sale Order',
      'Delivery Challan',
      'Proforma Invoice',
      'Job Work Out',
      'Purchase Bill',
      'Purchase Order',
      'Purchase Return',
      'Payment Out',
      'Expense',
    ];

    for (const label of typesToCheck) {
      const canon = canonicalPartyTxnType(label);
      expect(canon).not.toBe('UNKNOWN');
      const ctx = buildPartyRowContext({
        id: '99999999-9999-4999-8999-999999999999',
        type: label,
        number: 'DOC-1',
        total: 1000,
        balance: 500,
        status: 'Unpaid',
        gstin: '29ABCDE1234F1Z5',
        partyId: PARTY_ID,
        allowedActions: canon === 'SALE_INVOICE' ? allEnabledActions() : null,
      });

      const cfg = buildPartyRowMenuConfig({ rowContext: ctx, eInvoiceEnabled: false });
      const labels = cfg.customMenuItems.length > 0
        ? cfg.customMenuItems.map((i) => i.label)
        : ['View/Edit', 'Generate e-Invoice', 'Receive Payment', 'Convert To Return', 'Preview Delivery Challan', 'Cancel Invoice', 'Delete', 'Duplicate', 'Open PDF', 'Preview', 'Print', 'View History'].filter((l) => !cfg.hiddenActions.includes(l));

      if (canon === 'SALE_INVOICE') {
        expect(labels).toContain('Receive Payment');
        expect(labels).toContain('Convert To Return');
        expect(labels).toContain('Generate e-Invoice');
      } else {
        expect(labels).not.toContain('Receive Payment');
        expect(labels).not.toContain('Convert To Return');
        expect(labels).not.toContain('Generate e-Invoice');
      }

      if (canon === 'PURCHASE_BILL') {
        expect(labels).toContain('Record Payment');
        expect(labels).toContain('Cancel Bill');
      }
      if (['ESTIMATE', 'SALE_ORDER', 'DELIVERY_CHALLAN', 'PROFORMA'].includes(canon)) {
        expect(labels).toContain('Convert to Sale Invoice');
      }
      if (canon === 'PURCHASE_ORDER') {
        expect(labels).toContain('Convert to Purchase Bill');
      }
      if (['PAYMENT_IN', 'PAYMENT_OUT'].includes(canon)) {
        expect(labels).toEqual(['View/Edit', 'Delete', 'Duplicate', 'Open PDF', 'Preview', 'Print', 'View History']);
      }
    }
  });

  it('hides restricted delete/create/edit mutations when user lacks permissions and strips ID/numbers/payments on duplicate', () => {
    const ctx = buildPartyRowContext({
      id: BILL_ID,
      rawType: 'PURCHASE_BILL',
      type: 'Purchase Bill',
      number: 'BILL-1',
      total: 1200,
      paidAmount: 200,
      balance: 1000,
      status: 'Partial',
      partyId: PARTY_ID,
      items: [{ item: 'Cable', qty: 2, rate: 600, amount: 1200 }],
    });

    const restrictedCfg = buildPartyRowMenuConfig({
      rowContext: ctx,
      permissions: new Set(['purchase.view']), // view-only, no create/edit/delete or accounting.create
    });
    const labels = restrictedCfg.customMenuItems.map((i) => i.label);
    expect(labels).not.toContain('Delete');
    expect(labels).not.toContain('Duplicate');
    expect(labels).not.toContain('Cancel Bill');
    expect(labels).not.toContain('Record Payment');
    expect(labels).toContain('View/Edit');
    expect(labels).toContain('Open PDF');

    const dup = buildDuplicatePayload(ctx, 'PURCHASE_BILL');
    expect(dup.id).toBeUndefined();
    expect(dup.billNo).toBeUndefined();
    expect(dup.billNumber).toBeUndefined();
    expect(dup.docNo).toBeUndefined();
    expect(dup.received).toBe(0);
    expect(dup.paidAmount).toBe(0);
    expect(dup.balance).toBe(1200);
    expect(dup.isDuplicate).toBe(true);
    expect(dup.duplicateSourceId).toBe(BILL_ID);
    expect(dup.items).toHaveLength(1);
  });
});

describe('Parties Transactions Table Row Actions Execution', () => {
  it('routes View/Edit by transaction type and respects overlapping numbers across Sale Invoice vs Purchase Bill', async () => {
    vi.spyOn(api.payments, 'get').mockResolvedValue({
      id: PAY_IN_ID,
      direction: 'IN',
      partyId: PARTY_ID,
      amount: 400,
      mode: 'UPI',
      reference: 'RCPT-001',
      allocations: [],
    });

    await renderPartiesView();

    const saleRow = txnRowByTypeAndNumber('Sale Invoice', 'INV-0001');
    const billRow = txnRowByTypeAndNumber('Purchase Bill', 'INV-0001');
    const payInRow = txnRowByTypeAndNumber('Payment In', 'RCPT-001');
    expect(saleRow).toBeTruthy();
    expect(billRow).toBeTruthy();
    expect(payInRow).toBeTruthy();

    await openMenuForRow(billRow);
    expect(findMenuButton('Receive Payment')).toBeUndefined();
    expect(findMenuButton('Record Payment')).toBeTruthy();
    await act(async () => findMenuButton('View/Edit').click());
    expect(props.onNavigateToCreatePurchase).toHaveBeenCalledWith(expect.objectContaining({ id: BILL_ID, rawType: 'PURCHASE_BILL' }));

    await openMenuForRow(saleRow);
    expect(findMenuButton('Generate e-Invoice').disabled).toBe(true);
    expect(findMenuButton('Convert To Return')).toBeTruthy();
    await act(async () => findMenuButton('View/Edit').click());
    expect(props.onNavigateToCreateSale).toHaveBeenCalledWith(expect.objectContaining({ id: INV_ID, rawType: 'SALE_INVOICE' }));

    await openMenuForRow(payInRow);
    await act(async () => findMenuButton('View/Edit').click());
    expect(document.body.textContent).toContain('Payment-In');
  });

  it('collects payment on Sale Invoice, updates via api.payments.create, refreshes ledger & party balance, and blocks duplicates', async () => {
    let resolvePayment;
    const createPaySpy = vi.spyOn(api.payments, 'create').mockImplementation(
      () => new Promise((resolve) => { resolvePayment = resolve; })
    );

    await renderPartiesView();

    const saleRow = txnRowByTypeAndNumber('Sale Invoice', 'INV-0001');
    await openMenuForRow(saleRow);
    await act(async () => findMenuButton('Receive Payment').click());

    expect(document.body.textContent).toContain('Receive Payment');
    expect(document.body.textContent).toContain('INV-0001');

    const saveBtn = [...document.body.querySelectorAll('button')].find((b) => b.textContent.includes('Save Payment'));
    expect(saveBtn).toBeTruthy();

    await act(async () => { saveBtn.click(); });
    // Second rapid click while request is in flight must not create duplicate payment
    await act(async () => { saveBtn.click(); });

    expect(createPaySpy).toHaveBeenCalledTimes(1);
    expect(createPaySpy).toHaveBeenCalledWith(expect.objectContaining({
      direction: 'IN',
      partyId: PARTY_ID,
      amount: 1000,
      allocations: [{ transactionId: INV_ID, amount: 1000 }],
    }));

    await act(async () => {
      resolvePayment({ id: '66666666-6666-4666-8666-666666666666' });
    });
    expect(salesStorage.syncFromBackend).toHaveBeenCalledWith(true);
    expect(partiesStorage.syncFromBackend).toHaveBeenCalledWith(true);
  });

  it('executes Convert To Return, Delivery Challan Preview, Cancel, Delete, Duplicate, Open PDF, Print, and View History', async () => {
    const navEvents = [];
    const navListener = (e) => navEvents.push(e.detail);
    window.addEventListener('taxzilla_navigate', navListener);

    window.taxzillaConfirm = vi.fn().mockResolvedValue(true);
    const cancelSpy = vi.spyOn(api.sales, 'cancelInvoice').mockResolvedValue({});
    const deleteEstSpy = vi.spyOn(api.sales, 'deleteEstimate').mockResolvedValue({});
    const historySpy = vi.spyOn(api.documents, 'getHistory').mockResolvedValue([
      { action: 'INVOICE_CREATED', at: '2026-12-02T09:00:00Z', actorName: 'Owner', details: { total: 1000 } },
    ]);
    vi.spyOn(api.paymentGateway.invoiceQr, 'get').mockResolvedValue({ qr: null });
    vi.spyOn(window, 'open').mockReturnValue({});

    await renderPartiesView();

    const saleRow = txnRowByTypeAndNumber('Sale Invoice', 'INV-0001');

    // 1. Convert To Return
    await openMenuForRow(saleRow);
    await act(async () => findMenuButton('Convert To Return').click());
    expect(navEvents.at(-1)).toMatchObject({
      route: '/create-credit-note',
      data: expect.objectContaining({ isConversion: true, sourceInvoiceId: INV_ID, sourceInvoiceNo: 'INV-0001' }),
    });

    // 2. Preview Delivery Challan
    await openMenuForRow(saleRow);
    await act(async () => findMenuButton('Preview Delivery Challan').click());
    expect(document.body.textContent).toContain('Delivery Challan Preview — INV-0001');
    expect(document.body.textContent).toContain('Consulting');
    await act(async () => {
      const closeBtn = [...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Close');
      closeBtn?.click();
    });

    // 3. Open PDF
    await openMenuForRow(saleRow);
    await act(async () => findMenuButton('Open PDF').click());
    expect(documentService.openDocumentPdf).toHaveBeenCalledWith(expect.objectContaining({ id: INV_ID }), expect.anything());

    // 4. Print
    await openMenuForRow(saleRow);
    await act(async () => findMenuButton('Print').click());
    await act(async () => {});
    expect(documentService.printDocument).toHaveBeenCalledWith(expect.objectContaining({ id: INV_ID }), expect.anything());

    // 5. View History
    await openMenuForRow(saleRow);
    await act(async () => findMenuButton('View History').click());
    await act(async () => {});
    expect(historySpy).toHaveBeenCalledWith('sale-invoice', INV_ID);
    expect(document.body.textContent).toContain('Invoice Created');
    expect(document.body.textContent).toContain('by Owner');
    await act(async () => {
      const closeBtn = [...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Close');
      closeBtn?.click();
    });

    // 6. Duplicate Estimate -> opens /create-estimate without original id or number
    const estRow = txnRowByTypeAndNumber('Estimate', 'EST-0001');
    await openMenuForRow(estRow);
    await act(async () => findMenuButton('Duplicate').click());
    expect(navEvents.at(-1)).toMatchObject({
      route: '/create-estimate',
      data: expect.objectContaining({ isDuplicate: true, duplicateSourceId: EST_ID, id: undefined }),
    });

    // 7. Purchase Bill Record Payment & Cancel Bill
    const billRow = txnRowByTypeAndNumber('Purchase Bill', 'INV-0001');
    const createOutPaySpy = vi.spyOn(api.payments, 'create').mockResolvedValue({ id: '77777777-7777-4777-8777-777777777777' });
    const cancelBillSpy = vi.spyOn(api.purchases, 'cancelBill').mockResolvedValue({});
    await openMenuForRow(billRow);
    await act(async () => findMenuButton('Record Payment').click());
    expect(document.body.textContent).toContain('Record Payment Out');
    const saveBillPayBtn = [...document.body.querySelectorAll('button')].find((b) => b.textContent.includes('Save Payment'));
    await act(async () => { saveBillPayBtn.click(); });
    expect(createOutPaySpy).toHaveBeenCalledWith(expect.objectContaining({
      direction: 'OUT',
      partyId: PARTY_ID,
      amount: 500,
      allocations: [{ transactionId: BILL_ID, amount: 500 }],
    }));

    await openMenuForRow(billRow);
    await act(async () => findMenuButton('Cancel Bill').click());
    await act(async () => {});
    expect(cancelBillSpy).toHaveBeenCalledWith(BILL_ID);

    // 8. Cancel Sale Invoice
    await openMenuForRow(saleRow);
    await act(async () => findMenuButton('Cancel Invoice').click());
    await act(async () => {});
    expect(cancelSpy).toHaveBeenCalledWith(INV_ID);

    // 9. Delete Estimate
    await openMenuForRow(estRow);
    await act(async () => findMenuButton('Delete').click());
    await act(async () => {});
    expect(deleteEstSpy).toHaveBeenCalledWith(EST_ID);

    window.removeEventListener('taxzilla_navigate', navListener);
  });
});
