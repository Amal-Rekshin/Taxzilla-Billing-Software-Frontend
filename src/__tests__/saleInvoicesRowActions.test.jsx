// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PreviewProvider } from '../context/PreviewContext';
import api, { authStore } from '../services/api';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PARTY_ID = '11111111-1111-4111-8111-111111111111';
const INV = (n) => `2222222${n}-2222-4222-8222-222222222222`;

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const TODAY_DISPLAY = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
const TODAY_ISO = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

// Row actions exactly as the server sends them (InvoiceActionPolicy); the menu only renders them.
const ACTION_KEYS = ['EDIT', 'GENERATE_EINVOICE', 'RECEIVE_PAYMENT', 'CONVERT_TO_RETURN', 'PREVIEW_CHALLAN', 'CANCEL',
  'DELETE', 'DUPLICATE', 'OPEN_PDF', 'PREVIEW', 'PRINT', 'SHARE', 'VIEW_HISTORY'];
const allowed = (over = {}) => Object.fromEntries(ACTION_KEYS.map((k) => [k, over[k] || { state: 'ENABLED' }]));
const HIDDEN = (code, reason) => ({ state: 'HIDDEN', code, reason });
const DISABLED = (code, reason) => ({ state: 'DISABLED', code, reason });

const baseInvoice = (n, extra = {}) => ({
  allowedActions: allowed(),
  id: INV(n), docNo: `INV-000${n}`, invoiceNo: `INV-000${n}`, party: 'Ravi Traders', partyId: PARTY_ID,
  date: TODAY_DISPLAY, rawDate: TODAY_ISO, dueDate: TODAY_DISPLAY,
  total: 1000, received: 0, balance: 1000, status: 'Unpaid', paymentType: 'Credit',
  items: [{ id: 'l1', item: 'Widget', name: 'Widget', qty: 10, unit: 'NOS', hsn: '1001', amount: '1000' }],
  ...extra,
});

const { default: SaleInvoicesView } = await import('../components/views/sales/SaleInvoicesView');

let container;
let root;
let props;

async function render() {
  props = {
    onNavigateToCreateSale: vi.fn(),
    onNavigateToCreateCreditNote: vi.fn(),
    onNavigateToCreateDeliveryChallan: vi.fn(),
    onNavigateToSettings: vi.fn(),
  };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<MemoryRouter><PreviewProvider><SaleInvoicesView {...props} /></PreviewProvider></MemoryRouter>);
  });
  await act(async () => {});
}

const rowOf = (docNo) => [...container.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes(docNo));
const click = async (el) => { await act(async () => { el.click(); }); await act(async () => {}); };
const menuItem = (label) => [...document.body.querySelectorAll('div.w-52 button')].find((b) => b.textContent.trim().startsWith(label));
async function openMenu(docNo) { await click(rowOf(docNo).querySelector('button[title="More Actions"]')); }
async function chooseAction(docNo, label) { await openMenu(docNo); await click(menuItem(label)); }
async function setAmount(value) {
  const input = document.body.querySelector('input[type="number"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  await act(async () => { input.dispatchEvent(new Event('input', { bubbles: true })); });
}
const recordButton = () => [...document.body.querySelectorAll('button')].find((b) => b.textContent.includes('Record Payment'));
const statusOf = (docNo) => rowOf(docNo).querySelector('[data-testid="invoice-status"]').textContent;

beforeEach(() => {
  vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM);
  vi.spyOn(authStore, 'getToken').mockReturnValue('token');
  vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'u1', firmIds: [FIRM] });
  vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);
  vi.spyOn(api.invoiceTemplates, 'list').mockResolvedValue([]);
  vi.spyOn(api.invoiceTemplates, 'resolve').mockResolvedValue({});
  vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);
  vi.spyOn(partiesStorage, 'getParties').mockReturnValue([{ id: PARTY_ID, name: 'Ravi Traders', phone: '9876543210', gstin: '29ABCDE1234F1Z5' }]);
  vi.spyOn(window, 'alert').mockImplementation(() => {});
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  Element.prototype.scrollIntoView = vi.fn();
  salesStorage.setSaleInvoices([]);
});

afterEach(() => {
  if (root) act(() => root.unmount());
  root = null;
  container?.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

/** The server applies the payment to the invoice; mirror that so the post-save re-sync shows it. */
function serverAppliesPayment() {
  return vi.spyOn(api.payments, 'create').mockImplementation(async (payload) => {
    const { transactionId, amount } = payload.allocations[0];
    salesStorage.setSaleInvoices(salesStorage.getAllSaleInvoices().map((i) => {
      if (i.id !== transactionId) return i;
      const received = i.received + amount;
      const balance = i.total - received;
      return { ...i, received, paidAmount: received, balance, status: balance <= 0 ? 'Paid' : 'Partial' };
    }));
    return { id: 'pay-1', ...payload };
  });
}

describe('Sale Invoices ⋮ → Receive Payment', () => {
  it('opens prefilled with the balance and records a FULL payment (Unpaid → Paid)', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    const create = serverAppliesPayment();
    await render();
    expect(statusOf('INV-0001')).toBe('Unpaid');

    await chooseAction('INV-0001', 'Receive Payment');
    expect(document.body.querySelector('input[type="number"]').value).toBe('1000');
    await act(async () => { recordButton().click(); });
    await act(async () => {});

    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0]).toMatchObject({ direction: 'IN', partyId: PARTY_ID, amount: 1000, allocations: [{ transactionId: INV(1), amount: 1000 }] });
    expect(statusOf('INV-0001')).toBe('Paid');
    expect(document.body.textContent).not.toContain('Receive Payment for');
  });

  it('records a PARTIAL payment (Unpaid → Partial, balance reduced)', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    const create = serverAppliesPayment();
    await render();
    await chooseAction('INV-0001', 'Receive Payment');
    await setAmount('400');
    await act(async () => { recordButton().click(); });
    await act(async () => {});

    expect(create.mock.calls[0][0].amount).toBe(400);
    expect(statusOf('INV-0001')).toBe('Partial');
    expect(rowOf('INV-0001').textContent).toContain('600.00');
  });

  it('blocks an amount above the balance: no payment is created', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    const create = serverAppliesPayment();
    await render();
    await chooseAction('INV-0001', 'Receive Payment');
    await setAmount('1500');
    await act(async () => { recordButton().click(); });
    await act(async () => {});

    expect(create).not.toHaveBeenCalled();
    expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/cannot exceed the balance/i));
    expect(statusOf('INV-0001')).toBe('Unpaid');
  });

  it('server failure: the user is told, the invoice is NOT marked paid', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    vi.spyOn(api.payments, 'create').mockRejectedValue(new Error('No cash account configured'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await render();
    await chooseAction('INV-0001', 'Receive Payment');
    await act(async () => { recordButton().click(); });
    await act(async () => {});

    expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/NOT recorded: No cash account configured/));
    expect(statusOf('INV-0001')).toBe('Unpaid');
    expect(rowOf('INV-0001').textContent).toContain('1,000.00');
  });

  it('is hidden for paid and cancelled invoices, exactly as the server says', async () => {
    salesStorage.setSaleInvoices([
      baseInvoice(1, { received: 1000, balance: 0, status: 'Paid', allowedActions: allowed({
        RECEIVE_PAYMENT: HIDDEN('FULLY_PAID', 'Invoice is fully paid'),
        DELETE: HIDDEN('PAYMENTS_ALLOCATED', 'Payments are recorded'),
        CANCEL: DISABLED('PAYMENTS_ALLOCATED', 'Reverse those payments first, then cancel'),
      }) }),
      baseInvoice(2, { status: 'Cancelled', balance: 1000, allowedActions: allowed({
        RECEIVE_PAYMENT: HIDDEN('INVOICE_CANCELLED'), CANCEL: HIDDEN('INVOICE_CANCELLED'), SHARE: HIDDEN('INVOICE_CANCELLED'),
        EDIT: { state: 'VIEW_ONLY', code: 'INVOICE_CANCELLED', reason: 'Cancelled invoices are view only' },
      }) }),
    ]);
    await render();
    await openMenu('INV-0001');
    expect(menuItem('Receive Payment')).toBeUndefined();
    expect(menuItem('Delete')).toBeUndefined();
    expect(menuItem('Cancel Invoice').disabled).toBe(true);
    expect(menuItem('Cancel Invoice').title).toMatch(/Reverse those payments first/);
    await click(document.body.querySelector('div.fixed.inset-0'));
    await openMenu('INV-0002');
    expect(menuItem('Receive Payment')).toBeUndefined();
    expect(menuItem('Cancel Invoice')).toBeUndefined();
    expect(menuItem('View/Edit')).toBeTruthy();
    expect(rowOf('INV-0002').querySelector('button[title="Share"]')).toBeNull();
    expect(rowOf('INV-0001').querySelector('button[title="Share"]')).not.toBeNull();
  });

  it('walk-in invoice without a party: the server disables it with the reason and no payment is posted', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1, { partyId: null, party: 'Walk-in Customer', allowedActions: allowed({
      RECEIVE_PAYMENT: DISABLED('NO_PARTY', 'Link a party to this invoice to record a payment against it'),
      GENERATE_EINVOICE: HIDDEN('EINVOICE_NOT_ELIGIBLE'),
    }) })]);
    const create = vi.spyOn(api.payments, 'create');
    await render();
    await openMenu('INV-0001');
    expect(menuItem('Receive Payment').disabled).toBe(true);
    expect(menuItem('Receive Payment').title).toMatch(/Link a party/);
    expect(menuItem('Generate e-Invoice')).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });
});

describe('Sale Invoices ⋮ → Duplicate', () => {
  it('opens a NEW pre-filled form (no id, no number, today, zero payments) and leaves the original untouched', async () => {
    const original = baseInvoice(1, { received: 400, balance: 600, status: 'Partial', date: '01/01/2026', rawDate: '2026-01-01', irn: 'abc' });
    salesStorage.setSaleInvoices([original]);
    const save = vi.spyOn(salesStorage, 'saveSaleInvoice');
    await render();
    // the default "This Month" filter hides a January invoice; use today's date for the list but keep payments
    salesStorage.setSaleInvoices([{ ...original, date: TODAY_DISPLAY, rawDate: TODAY_ISO }]);
    await act(async () => {});
    await chooseAction('INV-0001', 'Duplicate');

    expect(save).not.toHaveBeenCalled();
    expect(props.onNavigateToCreateSale).toHaveBeenCalledTimes(1);
    const sent = props.onNavigateToCreateSale.mock.calls[0][0];
    expect(sent).toMatchObject({ isConversion: true, isDuplicate: true, duplicateOf: 'INV-0001', status: 'Unpaid', received: 0, balance: 1000, date: TODAY_DISPLAY });
    expect(sent.id).toBeUndefined();
    expect(sent.docNo).toBeUndefined();
    expect(sent.irn).toBeUndefined();
    expect(sent.party).toBe('Ravi Traders');
    expect(sent.items).toEqual(original.items);
    expect(salesStorage.getAllSaleInvoices()).toHaveLength(1);
    expect(salesStorage.getAllSaleInvoices()[0].received).toBe(400);
  });
});

describe('Sale Invoices ⋮ → Convert To Return', () => {
  it('opens the credit note form as a NEW return linked to the invoice id', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    vi.spyOn(salesStorage, 'getSaleReturns').mockReturnValue([]);
    await render();
    await chooseAction('INV-0001', 'Convert To Return');
    expect(props.onNavigateToCreateCreditNote).toHaveBeenCalledWith(expect.objectContaining({
      isConversion: true, sourceInvoiceId: INV(1), sourceInvoiceNo: 'INV-0001',
    }));
  });

  it('is hidden once the server reports everything returned, still offered after a partial return', async () => {
    salesStorage.setSaleInvoices([
      baseInvoice(1, { allowedActions: allowed({ CONVERT_TO_RETURN: HIDDEN('FULLY_RETURNED', 'Everything on this invoice has already been returned') }) }),
      baseInvoice(2),
    ]);
    await render();
    await openMenu('INV-0001');
    expect(menuItem('Convert To Return')).toBeUndefined();
    await click(document.body.querySelector('div.fixed.inset-0'));
    await openMenu('INV-0002');
    expect(menuItem('Convert To Return').disabled).toBe(false);
  });
});

describe('Sale Invoices ⋮ → menu follows allowedActions', () => {
  it('Generate e-Invoice is disabled with the reason for a registered buyer and never creates an IRN', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1, { allowedActions: allowed({
      GENERATE_EINVOICE: DISABLED('EINVOICE_NOT_CONFIGURED', 'e-Invoice integration not configured'),
    }) })]);
    await render();
    await openMenu('INV-0001');
    expect(menuItem('Generate e-Invoice').disabled).toBe(true);
    expect(menuItem('Generate e-Invoice').title).toBe('e-Invoice integration not configured');
    expect(salesStorage.getAllSaleInvoices()[0].irn).toBeUndefined();
  });

  it('Delete in the middle of the series is disabled with "Cancel instead"', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1, { allowedActions: allowed({
      DELETE: DISABLED('NOT_LATEST_IN_SERIES', 'Cancel instead, to keep the number series unbroken'),
    }) })]);
    await render();
    await openMenu('INV-0001');
    expect(menuItem('Delete').disabled).toBe(true);
    expect(menuItem('Delete').title).toMatch(/Cancel instead/);
    expect(menuItem('Delete').textContent).toContain('Cancel instead, to keep the number series unbroken');
  });
});

describe('Sale Invoices ⋮ → Cancel Invoice', () => {
  it('a refused cancel shows the server reason and no success message; the row is unchanged', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    vi.spyOn(api.sales, 'cancelInvoice').mockRejectedValue(new Error('PAYMENTS_ALLOCATED: Reverse those payments first, then cancel'));
    await render();
    await chooseAction('INV-0001', 'Cancel Invoice');
    expect(window.alert).toHaveBeenCalledWith('Invoice INV-0001 was NOT cancelled: Reverse those payments first, then cancel');
    expect(document.body.textContent).not.toContain('has been cancelled');
    expect(statusOf('INV-0001')).toBe('Unpaid');
  });

  it('a double click sends one cancel request', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    let release;
    const cancel = vi.spyOn(api.sales, 'cancelInvoice').mockImplementation(() => new Promise((r) => { release = r; }));
    await render();
    await openMenu('INV-0001');
    const item = menuItem('Cancel Invoice');
    await act(async () => { item.click(); });
    // second attempt while the first request is still running
    await openMenu('INV-0001');
    expect(menuItem('Cancel Invoice').disabled).toBe(true);
    await act(async () => { menuItem('Cancel Invoice').click(); });
    await act(async () => { release(true); });
    await act(async () => {});
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(statusOf('INV-0001')).toBe('Cancelled');
  });
});

describe('Sale Invoices ⋮ → View History', () => {
  it('lists the server events for this invoice, newest first, with user and time', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    const history = vi.spyOn(api.sales, 'getInvoiceHistory').mockResolvedValue([
      { action: 'PAYMENT_RECEIVED', at: '2026-11-25T10:00:00Z', actorName: 'Meena', details: { amount: 400, mode: 'CASH', balanceAfter: 600 } },
      { action: 'INVOICE_CREATED', at: '2026-11-24T09:00:00Z', actorName: 'Arun', details: { total: 1000, partyName: 'Ravi Traders' } },
    ]);
    await render();
    await chooseAction('INV-0001', 'View History');
    expect(history).toHaveBeenCalledWith(INV(1));
    const items = [...document.body.querySelectorAll('[data-testid="history-list"] li')].map((li) => li.textContent);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatch(/Payment received.*Meena.*400\.00/s);
    expect(items[1]).toMatch(/Invoice created.*Arun/s);
    expect(document.body.textContent).not.toContain('By Admin User');
  });

  it('shows an error when the history cannot be loaded', async () => {
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    vi.spyOn(api.sales, 'getInvoiceHistory').mockRejectedValue(new Error('NOT_FOUND: Transaction not found'));
    await render();
    await chooseAction('INV-0001', 'View History');
    expect(document.body.querySelector('[data-testid="history-error"]').textContent).toMatch(/Could not load the history: Transaction not found/);
  });
});
