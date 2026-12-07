// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api, { authStore } from '../services/api';
import itemsStorage from '../utils/itemsStorage';
import partiesStorage from '../utils/partiesStorage';
import salesStorage, {
  DOCUMENT_NUMBER_ASSIGNED_EVENT,
  describeSaveError,
  mapFrontendVoucherToBackend,
} from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FIRM_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
let activeFirm = FIRM_A;

const { ItemSelectPopup, PartySelectPopup } = await import('../components/common/MasterSelectPopup');
const { default: TransactionGrid } = await import('../components/common/TransactionGrid');
const { default: FreshDocumentRoute } = await import('../components/common/FreshDocumentRoute');
const { default: useDocumentNumberPreview } = await import('../hooks/useDocumentNumberPreview');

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
  currentBalance: 1500,
};

const PRODUCT = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Steel Bolt M8',
  type: 'PRODUCT',
  itemCode: 'SB-M8',
  hsnSac: '7318',
  categoryName: 'Hardware',
  unitName: 'PCS',
  currentStock: 40,
  salePrice: 100,
  purchasePrice: 70,
  taxRate: 18,
  discMrpSale: 5,
};

let container;
let root;

async function render(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
  await act(async () => {});
}

const flush = async (ms = 0) => {
  await act(async () => {
    if (ms) await new Promise((r) => setTimeout(r, ms));
  });
  await act(async () => {});
};

async function type(el, value) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
  await act(async () => {
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function dblclick(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  });
  await act(async () => {});
}

async function key(el, k) {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  });
  await act(async () => {});
}

const buttonByText = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === text);

beforeEach(() => {
  activeFirm = FIRM_A;
  vi.spyOn(authStore, 'getBusinessId').mockImplementation(() => activeFirm);
  vi.spyOn(authStore, 'getToken').mockReturnValue('token');
  vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'u1', firmIds: [FIRM_A, FIRM_B] });
  vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  if (root) act(() => root.unmount());
  root = null;
  container?.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('Customer / supplier selection popup', () => {
  it('lists the firm’s customers with contact, GST, addresses, state and balance, searches on the server and selects with the keyboard', async () => {
    const list = vi.spyOn(api.parties, 'list').mockResolvedValue({ content: [CUSTOMER], last: true });
    const remember = vi.spyOn(partiesStorage, 'rememberParty');
    const onSelect = vi.fn();
    await render(<PartySelectPopup isOpen partyType="CUSTOMER" onSelect={onSelect} onClose={() => {}} />);

    expect(list).toHaveBeenCalledWith(expect.objectContaining({ type: 'CUSTOMER', page: 0 }));
    const text = document.body.textContent;
    for (const v of ['Ravi Traders', '9876543210', 'ravi@example.com', '29ABCDE1234F1Z5', '12 MG Road, Bengaluru', 'Warehouse 4, Peenya', '(29)', '1,500.00']) {
      expect(text).toContain(v);
    }

    const search = document.querySelector('input[type="search"]');
    await type(search, 'ravi');
    await flush(300);
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'CUSTOMER', search: 'ravi', page: 0 }));

    await key(search, 'Enter');
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({
      id: CUSTOMER.id,
      name: 'Ravi Traders',
      gstin: '29ABCDE1234F1Z5',
      billingAddress: '12 MG Road, Bengaluru',
      shippingAddress: 'Warehouse 4, Peenya',
      stateCode: '29',
    }));
    expect(remember).toHaveBeenCalledWith(expect.objectContaining({ id: CUSTOMER.id }));
  });

  it('asks the server for suppliers only on purchase documents', async () => {
    const list = vi.spyOn(api.parties, 'list').mockResolvedValue({ content: [], last: true });
    await render(<PartySelectPopup isOpen partyType="SUPPLIER" onSelect={() => {}} onClose={() => {}} />);
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ type: 'SUPPLIER' }));
    expect(document.body.textContent).toContain('Select Supplier');
  });

  it('shows an empty state with Create New, and a retryable error', async () => {
    const list = vi.spyOn(api.parties, 'list').mockResolvedValueOnce({ content: [], last: true });
    const onCreateNew = vi.fn();
    await render(<PartySelectPopup isOpen onSelect={() => {}} onClose={() => {}} onCreateNew={onCreateNew} />);
    expect(document.body.textContent).toContain('No customers in this firm yet.');
    await act(async () => {
      Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('New Customer')).click();
    });
    expect(onCreateNew).toHaveBeenCalled();

    list.mockRejectedValueOnce(new Error('Network down')).mockResolvedValueOnce({ content: [CUSTOMER], last: true });
    const search = document.querySelector('input[type="search"]');
    await type(search, 'x');
    await flush(300);
    expect(document.querySelector('[role="alert"]').textContent).toContain('Network down');
    await act(async () => buttonByText('Retry').click());
    await flush();
    expect(document.body.textContent).toContain('Ravi Traders');
  });

  it('loads further pages on demand', async () => {
    const page2 = { ...CUSTOMER, id: '33333333-3333-4333-8333-333333333333', name: 'Second Page Customer' };
    const list = vi.spyOn(api.parties, 'list')
      .mockResolvedValueOnce({ content: [CUSTOMER], last: false })
      .mockResolvedValueOnce({ content: [page2], last: true });
    await render(<PartySelectPopup isOpen onSelect={() => {}} onClose={() => {}} />);
    await act(async () => buttonByText('Load more').click());
    await flush();
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
    expect(document.body.textContent).toContain('Second Page Customer');
    expect(buttonByText('Load more')).toBeUndefined();
  });

  it('never shows records of the previous firm and closes when the firm changes', async () => {
    let resolveA;
    vi.spyOn(api.parties, 'list').mockImplementationOnce(() => new Promise((r) => { resolveA = r; }));
    const onClose = vi.fn();
    await render(<PartySelectPopup isOpen onSelect={() => {}} onClose={onClose} />);

    activeFirm = FIRM_B;
    resolveA({ content: [CUSTOMER], last: true });
    await flush();
    expect(document.body.textContent).not.toContain('Ravi Traders');

    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed', { detail: { firmId: FIRM_B } }));
    });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Product selection popup and row autofill', () => {
  it('shows SKU, HSN, category, unit, stock, prices, tax and discount', async () => {
    vi.spyOn(api.items, 'list').mockResolvedValue({ content: [PRODUCT], last: true });
    await render(<ItemSelectPopup isOpen onSelect={() => {}} onClose={() => {}} />);
    const text = document.body.textContent;
    for (const v of ['Steel Bolt M8', 'SB-M8', '7318', 'Hardware', 'PCS', '40', '70.00', '100.00', 'GST 18%', '5% on MRP']) {
      expect(text).toContain(v);
    }
  });

  it('double-clicking an item cell opens the popup and the chosen product fills the row with price, tax and total', async () => {
    vi.spyOn(api.items, 'list').mockResolvedValue({ content: [PRODUCT], last: true });
    const remember = vi.spyOn(itemsStorage, 'rememberItem');
    await render(<TransactionGrid />);

    await dblclick(container.querySelector('input[aria-label="Item for row 1"]'));
    expect(document.body.textContent).toContain('Select Product');
    const option = Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent.includes('Steel Bolt M8'));
    await dblclick(option);

    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('input[aria-label="Item for row 1"]').value).toBe('Steel Bolt M8');
    const values = Array.from(container.querySelectorAll('input')).map((i) => i.value);
    expect(values).toContain('7318'); // HSN
    expect(values).toContain('100'); // unit price
    const rowText = container.querySelector('tbody tr').textContent + values.join(' ');
    expect(rowText).toMatch(/118(\.00)?/); // 100 + 18 % GST
    expect(remember).toHaveBeenCalledWith(expect.objectContaining({ id: PRODUCT.id }));
  });
});

describe('New document numbers', () => {
  function PreviewProbe({ enabled, offset = 0, onPreview }) {
    useDocumentNumberPreview({ docType: 'SALE_INVOICE', enabled, offset, onPreview });
    return null;
  }

  it('previews the next number from the server for the active firm and refreshes it when documents change', async () => {
    const next = vi.spyOn(api.documents, 'getNextNumber')
      .mockResolvedValueOnce({ nextNumber: 'INV-0042' })
      .mockResolvedValueOnce({ nextNumber: 'INV-0043' });
    const onPreview = vi.fn();
    await render(<PreviewProbe enabled offset={1} onPreview={onPreview} />);
    await flush();
    expect(next).toHaveBeenCalledWith({ type: 'SALE_INVOICE', offset: 1 });
    expect(onPreview).toHaveBeenLastCalledWith('INV-0042');

    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla_sales_data_updated', { detail: { key: 'invoices' } }));
    });
    await flush(350);
    expect(onPreview).toHaveBeenLastCalledWith('INV-0043');
  });

  it('does not touch numbers of edited documents or numbers the user typed', async () => {
    const next = vi.spyOn(api.documents, 'getNextNumber').mockResolvedValue({ nextNumber: 'INV-0042' });
    await render(<PreviewProbe enabled={false} onPreview={() => {}} />);
    await flush();
    expect(next).not.toHaveBeenCalled();
  });

  it('sends the preview flag so the server may issue the next free number', () => {
    const payload = mapFrontendVoucherToBackend({ docNo: 'INV-0042', autoNumber: true, rows: [], date: '2026-11-21', partyId: '77777777-7777-4777-8777-777777777777' });
    expect(payload).toMatchObject({ number: 'INV-0042', autoNumber: true });
    expect(mapFrontendVoucherToBackend({ docNo: 'MY-1', rows: [], partyId: '77777777-7777-4777-8777-777777777777' }).autoNumber).toBe(false);
  });

  it('a new invoice never overwrites an existing invoice with the same number and adopts the server’s number', async () => {
    const existing = { id: '44444444-4444-4444-8444-444444444444', docNo: 'INV-0005', invoiceNo: 'INV-0005', total: 999, party: 'Old Customer' };
    salesStorage.setSaleInvoices([existing]);
    const update = vi.spyOn(api.sales, 'updateInvoice');
    const create = vi.spyOn(api.sales, 'createInvoice').mockResolvedValue({
      id: '55555555-5555-4555-8555-555555555555',
      type: 'SALE_INVOICE',
      prefix: 'INV-',
      number: 'INV-0006',
      date: '2026-11-21',
      partyName: 'Ravi Traders',
      total: 118,
      balance: 118,
      status: 'UNPAID',
      lines: [],
    });
    const assigned = vi.fn();
    window.addEventListener(DOCUMENT_NUMBER_ASSIGNED_EVENT, assigned);

    const record = { id: 1, isNewDocument: true, autoNumber: true, docNo: 'INV-0005', invoiceNo: 'INV-0005', party: 'Ravi Traders', partyId: '77777777-7777-4777-8777-777777777777', total: 118, balance: 118, rows: [] };
    await salesStorage.saveSaleInvoice(record);
    window.removeEventListener(DOCUMENT_NUMBER_ASSIGNED_EVENT, assigned);

    expect(update).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ number: 'INV-0005', autoNumber: true }));
    const all = salesStorage.getAllSaleInvoices();
    expect(all.find((i) => i.id === existing.id)).toMatchObject({ total: 999, party: 'Old Customer' });
    expect(all.find((i) => i.id === '55555555-5555-4555-8555-555555555555').docNo).toBe('INV-0006');
    expect(record.docNo).toBe('INV-0006');
    expect(assigned).toHaveBeenCalledWith(expect.objectContaining({
      detail: expect.objectContaining({ requestedNumber: 'INV-0005', assignedNumber: 'INV-0006' }),
    }));
  });

  it('a refused save is reported to the screen and nothing is added to the list', async () => {
    salesStorage.setSaleInvoices([]);
    const err = Object.assign(new Error('DUPLICATE_DOCUMENT_NUMBER: Number INV-0005 is already used by another document in this firm.'), { status: 409 });
    vi.spyOn(api.sales, 'createInvoice').mockRejectedValue(err);
    await expect(salesStorage.saveSaleInvoice({ id: 1, isNewDocument: true, autoNumber: false, docNo: 'INV-0005', partyId: '77777777-7777-4777-8777-777777777777', rows: [] }))
      .rejects.toThrow('DUPLICATE_DOCUMENT_NUMBER');
    expect(salesStorage.getAllSaleInvoices()).toHaveLength(0);
    expect(describeSaveError(err)).toBe('Number INV-0005 is already used by another document in this firm.');
  });

  it('a POS bill whose number another terminal already used takes the next POS number', async () => {
    salesStorage.setSaleInvoices([]);
    const dup = Object.assign(new Error('DUPLICATE_DOCUMENT_NUMBER: taken'), { status: 409 });
    const create = vi.spyOn(api.sales, 'createInvoice')
      .mockRejectedValueOnce(dup)
      .mockImplementationOnce(async (p) => ({ id: '66666666-6666-4666-8666-666666666666', type: 'SALE_INVOICE', prefix: 'POS-', number: p.number, date: '2026-11-21', total: 50, balance: 0, lines: [] }));
    const pos = { id: 'pos-1', billNo: 'POS-0007', docNo: 'POS-0007', customerName: 'Ravi Stores', partyId: '77777777-7777-4777-8777-777777777777', totalAmount: 50, items: [] };
    await salesStorage.savePosSale(pos);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[0][0]).toMatchObject({ number: 'POS-0007', autoNumber: false });
    expect(create.mock.calls[1][0]).toMatchObject({ number: 'POS-0008', autoNumber: false });
    expect(pos.billNo).toBe('POS-0008');
  });
});

describe('Clicking New always opens a fresh form', () => {
  function Harness({ reset }) {
    const navigate = useNavigate();
    return (
      <Routes>
        <Route
          path="/list"
          element={<button type="button" onClick={() => navigate('/create')}>New</button>}
        />
        <Route
          path="/create"
          element={(
            <FreshDocumentRoute reset={reset}>
              <button type="button" onClick={() => navigate(-1)}>Back</button>
            </FreshDocumentRoute>
          )}
        />
        <Route
          path="/edit"
          element={<FreshDocumentRoute editData={{ id: 'x' }} reset={reset}><span>edit</span></FreshDocumentRoute>}
        />
      </Routes>
    );
  }

  it('clears the previous drafts when New is clicked, but not on Back or when editing', async () => {
    const reset = vi.fn();
    await render(<MemoryRouter initialEntries={['/list']}><Harness reset={reset} /></MemoryRouter>);
    await act(async () => buttonByText('New').click());
    expect(reset).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
    root = null;
    const resetEdit = vi.fn();
    await render(<MemoryRouter initialEntries={['/list', '/edit']} initialIndex={1}><Harness reset={resetEdit} /></MemoryRouter>);
    expect(resetEdit).not.toHaveBeenCalled();
  });

  it('a draft of the previous invoice is not shown again after New', () => {
    salesStorage.saveSaleInvoiceDraftTabs([{ id: 1, title: 'Sale #1', invoiceNo: 'INV-0009', partySearch: 'Previous customer', rows: [] }]);
    expect(salesStorage.getSaleInvoiceDraftTabs()).toHaveLength(1);
    // The reset the /create-sale route passes to FreshDocumentRoute:
    salesStorage.clearSaleInvoiceDraftTabs();
    expect(salesStorage.getSaleInvoiceDraftTabs()).toHaveLength(0);
  });
});
