// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { PreviewProvider } from '../context/PreviewContext';
import api, { authStore } from '../services/api';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';
import { PARTY_MESSAGES } from '../utils/partyValidation';
import { businessProfileService } from '../utils/businessProfile';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Every document form: Save without a party is blocked with the exact toast, the party field gets focus, the form
 * stays open and nothing is saved; after picking a party the save carries that party's id. No default party.
 */

const FIRM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CUSTOMER = {
  id: '11111111-1111-4111-8111-111111111111', name: 'Ravi Traders', phone: '9876543210', stateCode: '29',
  billingAddress: '12 MG Road, Bengaluru', type: 'CUSTOMER', currentBalance: 0,
};
const SUPPLIER = { ...CUSTOMER, id: '77777777-7777-4777-8777-777777777777', name: 'Metro Steel Supply', phone: '9123456780', type: 'SUPPLIER' };

let container;
let root;

async function render(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<MemoryRouter><PreviewProvider>{element}</PreviewProvider></MemoryRouter>);
  });
  await act(async () => {});
  await act(async () => {});
}

async function click(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await act(async () => {});
  await act(async () => {});
}

async function dblclick(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  });
  await act(async () => {});
  await act(async () => {});
}

const optionNamed = (name) => Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent.includes(name));
const saveButton = (labels) => Array.from(container.querySelectorAll('button')).find((b) => labels.includes(b.textContent.trim()));

let toasts;
const onToast = (e) => toasts.push(e.detail);

beforeEach(() => {
  toasts = [];
  window.addEventListener('taxzilla:toast', onToast);
  vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM_A);
  vi.spyOn(authStore, 'getToken').mockReturnValue('token');
  vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'u1', firmIds: [FIRM_A] });
  vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);
  vi.spyOn(window, 'alert').mockImplementation(() => {});
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  Element.prototype.scrollIntoView = vi.fn();
  partiesStorage.saveParties([]);
  salesStorage.clearSaleInvoiceDraftTabs();
  salesStorage.clearPurchaseDraftTabs();
  salesStorage.clearActiveEditPurchase();
});

afterEach(() => {
  window.removeEventListener('taxzilla:toast', onToast);
  if (root) act(() => root.unmount());
  root = null;
  container?.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const pages = [
  { name: 'Sale Invoice', path: '../components/views/sales/CreateSaleInvoiceFull', save: 'saveSaleInvoice', party: 'Customer', record: CUSTOMER, missing: PARTY_MESSAGES.customerMissing, button: ['Save'] },
  { name: 'Estimate', path: '../components/views/sales/CreateEstimateFull', save: 'saveEstimate', party: 'Customer', record: CUSTOMER, missing: PARTY_MESSAGES.customerMissing, button: ['Save'] },
  { name: 'Proforma Invoice', path: '../components/views/sales/CreateProformaInvoiceFull', save: 'saveProforma', party: 'Customer', record: CUSTOMER, missing: PARTY_MESSAGES.customerMissing, button: ['Save'] },
  { name: 'Sale Order', path: '../components/views/sales/CreateSaleOrderFull', save: 'saveSaleOrder', party: 'Customer', record: CUSTOMER, missing: PARTY_MESSAGES.customerMissing, button: ['Save'] },
  { name: 'Delivery Challan', path: '../components/views/sales/CreateDeliveryChallanFull', save: 'saveDeliveryChallan', party: 'Customer', record: CUSTOMER, missing: PARTY_MESSAGES.customerMissing, button: ['Save'] },
  { name: 'Credit Note', path: '../components/views/sales/CreateCreditNoteFull', save: 'saveSaleReturn', party: 'Customer', record: CUSTOMER, missing: PARTY_MESSAGES.customerMissing, button: ['Save'] },
  { name: 'Purchase Bill', path: '../components/views/purchases/CreatePurchaseBillFull', save: 'savePurchaseBill', party: 'Supplier', record: SUPPLIER, missing: PARTY_MESSAGES.partyMissing, button: ['Save'] },
  { name: 'Purchase Order', path: '../components/views/purchases/CreatePurchaseOrderFull', save: 'savePurchaseOrder', party: 'Supplier', record: SUPPLIER, missing: PARTY_MESSAGES.partyMissing, button: ['Save Purchase Order'] },
];

describe('Mandatory party on every document form', () => {
  it.each(pages)('$name: Save without a party is blocked (toast + focus, form kept, nothing saved)', async (page) => {
    const { default: Page } = await import(/* @vite-ignore */ page.path);
    vi.spyOn(api.documents, 'getNextNumber').mockResolvedValue({ nextNumber: 'DOC-0001' });
    vi.spyOn(api.parties, 'list').mockResolvedValue({ content: [page.record], last: true });
    const save = vi.spyOn(salesStorage, page.save).mockResolvedValue([]);
    const onClose = vi.fn();
    const onSave = vi.fn();

    await render(<Page onClose={onClose} onSave={onSave} />);
    await click(saveButton(page.button));

    expect(save).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(toasts).toEqual([expect.objectContaining({ message: page.missing, type: 'error' })]);
    expect(document.activeElement?.getAttribute('data-party-field')).toBeTruthy();
    expect(window.alert).not.toHaveBeenCalled();
    // Nothing was filled in automatically.
    const field = container.querySelector(`[aria-label="${page.party}"]`);
    if (field.tagName === 'INPUT') expect(field.value).toBe('');
  });

  it.each(pages)('$name: after picking a party the save carries exactly that party', async (page) => {
    const { default: Page } = await import(/* @vite-ignore */ page.path);
    vi.spyOn(api.documents, 'getNextNumber').mockResolvedValue({ nextNumber: 'DOC-0001' });
    vi.spyOn(api.parties, 'list').mockResolvedValue({ content: [page.record], last: true });
    vi.spyOn(api.parties, 'update').mockResolvedValue(null);
    partiesStorage.saveParties([{ ...page.record }]);
    // The sale invoice also needs the seller's state for GST (unrelated rule); give the firm one.
    vi.spyOn(businessProfileService, 'getProfile').mockReturnValue({ stateCode: '29', state: 'Karnataka' });
    const save = vi.spyOn(salesStorage, page.save).mockResolvedValue([]);

    await render(<Page onClose={() => {}} onSave={() => {}} />);
    await dblclick(container.querySelector(`[aria-label="${page.party}"]`));
    await dblclick(optionNamed(page.record.name));
    await click(saveButton(page.button));

    expect(toasts.filter((t) => Object.values(PARTY_MESSAGES).includes(t.message))).toEqual([]);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0]).toMatchObject({ partyId: page.record.id });
  });
});

async function setValue(el, value) {
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  await act(async () => {
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
  await act(async () => {});
}

describe('Mandatory party on receipts and payments', () => {
  it('Payment-Out: no party -> toast + focus, nothing saved; a picked party is saved with its id', async () => {
    const { default: CreatePaymentOutModal } = await import('../components/views/purchases/CreatePaymentOutModal');
    partiesStorage.saveParties([{ ...SUPPLIER }]);
    vi.spyOn(api.parties, 'list').mockResolvedValue({ content: [SUPPLIER], last: true });
    const create = vi.spyOn(api.payments, 'create').mockResolvedValue({ id: '99999999-9999-4999-8999-999999999991' });
    const saveLocal = vi.spyOn(salesStorage, 'savePaymentOut').mockReturnValue([]);
    const onClose = vi.fn();

    await render(<CreatePaymentOutModal onClose={onClose} onSave={() => {}} />);
    await setValue(container.querySelector('input[placeholder="0.00"]'), '500');
    await click(saveButton(['Save Payment-Out']));
    expect(toasts).toEqual([expect.objectContaining({ message: PARTY_MESSAGES.partyMissing, type: 'error' })]);
    expect(document.activeElement?.getAttribute('data-party-field')).toBe('party');
    expect(create).not.toHaveBeenCalled();
    expect(saveLocal).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector('input[placeholder="0.00"]').value).toBe('500');

    await setValue(container.querySelector('select[data-party-field]'), SUPPLIER.name);
    await click(saveButton(['Save Payment-Out']));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ partyId: SUPPLIER.id, direction: 'OUT' }));
    expect(saveLocal.mock.calls[0][0]).toMatchObject({ partyId: SUPPLIER.id, partyName: SUPPLIER.name });
  });

  it('Payment-In: no party -> toast, nothing saved; text typed after a pick never reuses the old party', async () => {
    const { default: CreatePaymentInModal } = await import('../components/views/sales/CreatePaymentInModal');
    partiesStorage.saveParties([{ ...CUSTOMER }]);
    vi.spyOn(api.parties, 'list').mockResolvedValue({ content: [CUSTOMER], last: true });
    const create = vi.spyOn(api.payments, 'create').mockResolvedValue({ id: '99999999-9999-4999-8999-999999999992' });
    const saveLocal = vi.spyOn(salesStorage, 'savePaymentIn').mockReturnValue([]);

    await render(<CreatePaymentInModal onClose={() => {}} onSave={() => {}} editData={{ partyName: CUSTOMER.name }} />);
    // Picked "Ravi Traders" (via editData), then the user types another name without picking it.
    await setValue(container.querySelector('input[data-party-field]'), 'Someone Else');
    await click(saveButton(['Save']));
    expect(toasts).toEqual([expect.objectContaining({ message: PARTY_MESSAGES.partyInvalid, type: 'error' })]);
    expect(create).not.toHaveBeenCalled();
    expect(saveLocal).not.toHaveBeenCalled();

    // A fresh receipt with nothing selected.
    act(() => root.unmount());
    container.remove();
    toasts = [];
    await render(<CreatePaymentInModal onClose={() => {}} onSave={() => {}} />);
    await click(saveButton(['Save']));
    expect(toasts).toEqual([expect.objectContaining({ message: PARTY_MESSAGES.partyMissing, type: 'error' })]);
    expect(create).not.toHaveBeenCalled();
  });

  it('Payment-In and Payment-Out do NOT save locally or close when backend rejects POST /payments', async () => {
    const { default: CreatePaymentInModal } = await import('../components/views/sales/CreatePaymentInModal');
    const { default: CreatePaymentOutModal } = await import('../components/views/purchases/CreatePaymentOutModal');
    partiesStorage.saveParties([{ ...CUSTOMER }, { ...SUPPLIER }]);
    vi.spyOn(api.parties, 'list').mockResolvedValue({ content: [CUSTOMER, SUPPLIER], last: true });
    vi.spyOn(api.accounts, 'list').mockResolvedValue({ content: [{ id: '22222222-2222-4222-8222-222222222222', name: 'Cash', type: 'CASH' }] });
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    const rejectCreate = vi.spyOn(api.payments, 'create').mockRejectedValue(new Error('Allocated amount exceeds payment amount'));
    const saveInSpy = vi.spyOn(salesStorage, 'savePaymentIn').mockReturnValue([]);
    const saveOutSpy = vi.spyOn(salesStorage, 'savePaymentOut').mockReturnValue([]);
    const onCloseIn = vi.fn();
    const onCloseOut = vi.fn();

    await render(<CreatePaymentInModal onClose={onCloseIn} onSave={() => {}} editData={{ partyName: CUSTOMER.name, receivedAmount: '30' }} />);
    await click(saveButton(['Save']));
    expect(rejectCreate).toHaveBeenCalledTimes(1);
    expect(saveInSpy).not.toHaveBeenCalled();
    expect(onCloseIn).not.toHaveBeenCalled();

    act(() => root.unmount());
    container.remove();

    await render(<CreatePaymentOutModal onClose={onCloseOut} onSave={() => {}} />);
    await setValue(container.querySelector('select[data-party-field]'), SUPPLIER.name);
    await setValue(container.querySelector('input[placeholder="0.00"]'), '500');
    await click(saveButton(['Save Payment-Out']));
    expect(rejectCreate).toHaveBeenCalledTimes(2);
    expect(saveOutSpy).not.toHaveBeenCalled();
    expect(onCloseOut).not.toHaveBeenCalled();
  });
});
