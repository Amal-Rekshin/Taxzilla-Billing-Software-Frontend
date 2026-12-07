// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { PreviewProvider } from '../context/PreviewContext';
import api, { authStore } from '../services/api';
import salesStorage from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const CUSTOMER = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Ravi Traders',
  phone: '9876543210',
  email: 'ravi@example.com',
  gstin: '29ABCDE1234F1Z5',
  stateCode: '29',
  billingAddress: '12 MG Road, Bengaluru',
  shippingAddress: 'Warehouse 4, Peenya',
  type: 'CUSTOMER',
  currentBalance: 0,
};
const SUPPLIER = { ...CUSTOMER, id: '77777777-7777-4777-8777-777777777777', name: 'Metro Steel Supply', phone: '9123456780', stateCode: '27', type: 'SUPPLIER' };

const { default: CreateSaleInvoiceFull } = await import('../components/views/sales/CreateSaleInvoiceFull');
const { default: CreatePurchaseBillFull } = await import('../components/views/purchases/CreatePurchaseBillFull');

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

async function dblclick(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  });
  await act(async () => {});
  await act(async () => {});
}

async function type(el, value) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
  await act(async () => {
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const optionNamed = (name) => Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent.includes(name));

beforeEach(() => {
  vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM_A);
  vi.spyOn(authStore, 'getToken').mockReturnValue('token');
  vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'u1', firmIds: [FIRM_A] });
  vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);
  Element.prototype.scrollIntoView = vi.fn();
  salesStorage.clearSaleInvoiceDraftTabs();
  salesStorage.clearPurchaseDraftTabs();
  salesStorage.clearActiveEditPurchase();
});

afterEach(() => {
  if (root) act(() => root.unmount());
  root = null;
  container?.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('Sale invoice: New page', () => {
  it('shows the server’s next number as an automatic preview, fills the customer on double-click and keeps a typed number', async () => {
    const next = vi.spyOn(api.documents, 'getNextNumber').mockResolvedValue({ nextNumber: 'INV-0042' });
    vi.spyOn(api.parties, 'list').mockResolvedValue({ content: [CUSTOMER], last: true });

    await render(<CreateSaleInvoiceFull onClose={() => {}} onSave={() => {}} />);
    expect(next).toHaveBeenCalledWith({ type: 'SALE_INVOICE', offset: 0 });
    const numberInput = container.querySelector('input[aria-label="Invoice Number"]');
    expect(numberInput.value).toBe('INV-0042');
    expect(container.querySelector('[aria-label="Number is an automatic preview"]')).not.toBeNull();

    await dblclick(container.querySelector('input[aria-label="Customer"]'));
    expect(document.body.textContent).toContain('Select Customer');
    await dblclick(optionNamed('Ravi Traders'));

    expect(container.querySelector('input[aria-label="Customer"]').value).toBe('Ravi Traders');
    const values = Array.from(container.querySelectorAll('input, textarea')).map((i) => i.value);
    expect(values.some((v) => v.replace(/\D/g, '').endsWith('9876543210'))).toBe(true);
    expect(values).toContain('12 MG Road, Bengaluru');
    expect(values).toContain('Warehouse 4, Peenya');

    await type(numberInput, 'INV-CUSTOM-7');
    expect(container.querySelector('[aria-label="Number is an automatic preview"]')).toBeNull();
    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla_sales_data_updated', { detail: { key: 'invoices' } }));
      await new Promise((r) => setTimeout(r, 350));
    });
    expect(container.querySelector('input[aria-label="Invoice Number"]').value).toBe('INV-CUSTOM-7');
  });

  it('does not carry over a previous unsaved invoice', async () => {
    vi.spyOn(api.documents, 'getNextNumber').mockResolvedValue({ nextNumber: 'INV-0042' });
    salesStorage.saveSaleInvoiceDraftTabs([{ id: 1, title: 'Sale #1', invoiceNo: 'INV-0009', partySearch: 'Previous customer', rows: [] }]);
    salesStorage.clearSaleInvoiceDraftTabs(); // what the /create-sale route does when New is clicked
    await render(<CreateSaleInvoiceFull onClose={() => {}} onSave={() => {}} />);
    expect(container.querySelector('input[aria-label="Customer"]').value).toBe('');
    expect(container.querySelector('input[aria-label="Invoice Number"]').value).toBe('INV-0042');
  });

  it('editing an existing invoice keeps its own number', async () => {
    const next = vi.spyOn(api.documents, 'getNextNumber').mockResolvedValue({ nextNumber: 'INV-0042' });
    await render(
      <CreateSaleInvoiceFull
        editInvoiceData={{ id: '88888888-8888-4888-8888-888888888888', docNo: 'INV-0003', invoiceNo: 'INV-0003', party: 'Ravi Traders', rows: [] }}
        onClose={() => {}}
        onSave={() => {}}
      />
    );
    expect(next).not.toHaveBeenCalled();
    expect(container.querySelector('input[aria-label="Invoice Number"]').value).toBe('INV-0003');
  });
});

describe('Purchase bill: New page', () => {
  it('previews the PUR number and fills the supplier (phone and state of supply) on double-click', async () => {
    vi.spyOn(api.documents, 'getNextNumber').mockResolvedValue({ nextNumber: 'PUR-0008' });
    const list = vi.spyOn(api.parties, 'list').mockResolvedValue({ content: [SUPPLIER], last: true });

    await render(<CreatePurchaseBillFull onClose={() => {}} onSave={() => {}} />);
    expect(container.querySelector('input[aria-label="Bill Number"]').value).toBe('PUR-0008');

    await dblclick(container.querySelector('input[aria-label="Supplier"]'));
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ type: 'SUPPLIER' }));
    await dblclick(optionNamed('Metro Steel Supply'));

    expect(container.querySelector('input[aria-label="Supplier"]').value).toBe('Metro Steel Supply');
    const values = Array.from(container.querySelectorAll('input, select')).map((i) => i.value);
    expect(values.some((v) => v.replace(/\D/g, '').endsWith('9123456780'))).toBe(true);
    expect(values).toContain('Maharashtra');
  });
});

describe('Every other Sales / Purchase create page', () => {
  const pages = [
    { name: 'Estimate / Quotation', path: '../components/views/sales/CreateEstimateFull', type: 'ESTIMATE', next: 'EST-007', numberLabel: 'Estimate Number', shown: 'EST-007', party: 'Customer', partyType: 'CUSTOMER' },
    { name: 'Proforma Invoice', path: '../components/views/sales/CreateProformaInvoiceFull', type: 'PROFORMA', next: 'PI-004', numberLabel: 'Proforma Number', shown: 'PI-004', party: 'Customer', partyType: 'CUSTOMER' },
    { name: 'Sale Order', path: '../components/views/sales/CreateSaleOrderFull', type: 'SALE_ORDER', next: 'SO-012', numberLabel: 'Sale Order Number', shown: '12', party: 'Customer', partyType: 'CUSTOMER' },
    { name: 'Delivery Challan', path: '../components/views/sales/CreateDeliveryChallanFull', type: 'DELIVERY_CHALLAN', next: 'DC-0003', numberLabel: 'Challan Number', shown: 'DC-0003', party: 'Customer', partyType: 'CUSTOMER' },
    { name: 'Credit Note (Sale Return)', path: '../components/views/sales/CreateCreditNoteFull', type: 'SALE_RETURN', next: 'CN-005', numberLabel: 'Credit Note Number', shown: '5', party: 'Customer', partyType: 'CUSTOMER' },
    { name: 'Purchase Order', path: '../components/views/purchases/CreatePurchaseOrderFull', type: 'PURCHASE_ORDER', next: 'PO-0002', numberLabel: 'Purchase Order Number', shown: 'PO-0002', party: 'Supplier', partyType: 'SUPPLIER' },
  ];

  it.each(pages)('$name: number preview and party double-click autofill', async (page) => {
    const { default: Page } = await import(/* @vite-ignore */ page.path);
    const next = vi.spyOn(api.documents, 'getNextNumber').mockResolvedValue({ nextNumber: page.next });
    const record = page.partyType === 'SUPPLIER' ? SUPPLIER : CUSTOMER;
    const list = vi.spyOn(api.parties, 'list').mockResolvedValue({ content: [record], last: true });

    await render(<Page onClose={() => {}} onSave={() => {}} />);
    expect(next).toHaveBeenCalledWith({ type: page.type, offset: 0 });
    expect(container.querySelector(`[aria-label="${page.numberLabel}"]`).value).toBe(page.shown);
    expect(container.querySelector('[aria-label="Number is an automatic preview"]')).not.toBeNull();

    const partyField = container.querySelector(`[aria-label="${page.party}"]`);
    await dblclick(partyField);
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ type: page.partyType }));
    await dblclick(optionNamed(record.name));

    const field = container.querySelector(`[aria-label="${page.party}"]`);
    expect(field.value ?? '').toBe(field.tagName === 'INPUT' ? record.name : '');
    if (field.tagName !== 'INPUT') expect(field.textContent).toContain(record.name);
  });
});
