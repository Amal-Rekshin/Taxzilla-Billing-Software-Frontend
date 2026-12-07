// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DocumentHydrationGate from '../components/common/DocumentHydrationGate';
import { applyLoadedDocument, resolveDocumentLoad } from '../hooks/useFullDocument';
import api from '../services/api';
import { mapBackendAccount } from '../utils/accountsStorage';
import { mapBackendItemToFrontend, mapFrontendItemToBackend, taxRateLabelFor } from '../utils/itemsStorage';
import { mapBackendPartyToFrontend, mapFrontendPartyToBackend } from '../utils/partiesStorage';

const DOC_ID = '0f6b3a52-8a3e-4d6f-9d0a-6c1f2e3d4b5a';
const PARTY_ID = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';

/** A document as the list endpoint returns it after mapping: every header field, but no line items. */
const listRow = (overrides = {}) => ({
  id: DOC_ID, rawType: 'ESTIMATE', partyName: 'Acme Traders', total: 236, items: [], rows: [], tableRows: [], ...overrides,
});

/** The detail endpoint's response for the same document. */
const backendDetail = (type = 'ESTIMATE') => ({
  id: DOC_ID, type, prefix: 'EST-', number: '7', date: '2026-11-20', partyId: PARTY_ID, partyName: 'Acme Traders',
  subtotal: 200, total: 236, paidAmount: 0, balance: 236, status: 'OPEN', notes: 'Deliver by Friday',
  lines: [{ id: 'aa1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e40', itemName: 'Steel Rod', quantity: 2, rate: 100, taxRate: 18, lineTotal: 236 }],
});

describe('resolveDocumentLoad: what an edit / convert / duplicate / preview must load first', () => {
  it('edit of a saved document loads that document and takes every field from the server', () => {
    expect(resolveDocumentLoad(listRow(), 'SALE_ORDER')).toEqual({ mode: 'merge', type: 'ESTIMATE', id: DOC_ID });
  });

  it('uses the route type when the row has none', () => {
    expect(resolveDocumentLoad({ id: DOC_ID }, 'PURCHASE_BILL')).toEqual({ mode: 'merge', type: 'PURCHASE_BILL', id: DOC_ID });
  });

  it('conversion payload (estimate -> invoice) copies only the source lines into the new document', () => {
    const payload = { party: 'Acme', rows: [], sourceDocType: 'estimate', sourceDocId: DOC_ID, isConversion: true };
    expect(resolveDocumentLoad(payload, 'SALE_INVOICE')).toEqual({ mode: 'copy-lines', type: 'ESTIMATE', id: DOC_ID });
  });

  it('credit note from an invoice row loads the invoice', () => {
    const payload = { ...listRow({ rawType: 'SALE_INVOICE' }), isConversion: true, sourceInvoiceId: DOC_ID };
    expect(resolveDocumentLoad(payload, 'SALE_RETURN')).toEqual({ mode: 'merge', type: 'SALE_INVOICE', id: DOC_ID });
  });

  it('duplicate copies the lines of its source invoice', () => {
    const payload = { ...listRow({ rawType: 'SALE_INVOICE' }), id: undefined, isDuplicate: true, isConversion: true, duplicateSourceId: DOC_ID };
    expect(resolveDocumentLoad(payload, 'SALE_INVOICE')).toEqual({ mode: 'copy-lines', type: 'SALE_INVOICE', id: DOC_ID });
  });

  it('loads nothing for a new document, an unsaved local record or an already loaded one', () => {
    expect(resolveDocumentLoad(null, 'SALE_INVOICE')).toBeNull();
    expect(resolveDocumentLoad({ id: 1732960000000 }, 'SALE_INVOICE')).toBeNull();
    expect(resolveDocumentLoad({ ...listRow(), linesLoaded: true }, 'ESTIMATE')).toBeNull();
  });

  it('merge keeps UI flags; copy-lines never gives the new document the source id', () => {
    const full = { id: DOC_ID, items: [{ id: 'l1' }], rows: [{ id: 'l1' }], tableRows: [{ id: 'l1' }], notes: 'server' };
    expect(applyLoadedDocument({ id: DOC_ID, notes: 'stale', openPrint: true }, full, 'merge'))
      .toMatchObject({ id: DOC_ID, notes: 'server', openPrint: true, linesLoaded: true });
    const conv = applyLoadedDocument({ isConversion: true, sourceDocId: DOC_ID, rows: [] }, full, 'copy-lines');
    expect(conv.id).toBeUndefined();
    expect(conv.rows).toHaveLength(1);
    expect(conv.items).toHaveLength(1);
  });
});

describe('DocumentHydrationGate', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  const render = async (editData, child) => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <DocumentHydrationGate editData={editData} routeType="ESTIMATE">{child}</DocumentHydrationGate>
        </MemoryRouter>,
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  };

  it('mounts the form only after the saved document (all fields and line items) has loaded by its ID', async () => {
    const getEstimate = vi.spyOn(api.sales, 'getEstimate').mockResolvedValue(backendDetail());
    const seen = [];
    await render(listRow(), (data) => {
      seen.push(data);
      return <div data-testid="form">{data.items.length} items</div>;
    });

    expect(getEstimate).toHaveBeenCalledWith(DOC_ID);
    expect(seen).toHaveLength(1); // never rendered with the line-less row
    expect(seen[0].items).toHaveLength(1);
    expect(seen[0].items[0].name || seen[0].items[0].itemName).toBe('Steel Rod');
    expect(seen[0].partyId).toBe(PARTY_ID);
    expect(seen[0].notes || seen[0].description).toBe('Deliver by Friday');
    expect(container.querySelector('[data-testid="form"]').textContent).toBe('1 items');
  });

  it('renders the create form straight away when there is nothing to load', async () => {
    const getEstimate = vi.spyOn(api.sales, 'getEstimate');
    await render(null, (data) => <div data-testid="form">{data === null ? 'new' : 'edit'}</div>);
    expect(getEstimate).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="form"]').textContent).toBe('new');
  });

  it('shows an error with Retry instead of an empty form when the load fails, and recovers on retry', async () => {
    const getEstimate = vi.spyOn(api.sales, 'getEstimate')
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(backendDetail());
    const child = vi.fn((data) => <div data-testid="form">{data.items.length} items</div>);

    await render(listRow(), child);
    expect(child).not.toHaveBeenCalled();
    const alert = container.querySelector('[data-testid="document-load-error"]');
    expect(alert.textContent).toContain('Network down');

    const retry = [...alert.querySelectorAll('button')].find((b) => b.textContent.includes('Retry'));
    await act(async () => { retry.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });

    expect(getEstimate).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[data-testid="form"]').textContent).toBe('1 items');
  });
});

describe('Party edit form round-trip', () => {
  const backendParty = {
    id: PARTY_ID, name: 'Acme', type: 'CUSTOMER', openingBalance: 1000, currentBalance: 4200, creditLimit: 5000,
    extraDataJson: JSON.stringify({ partyGroup: 'Wholesale', gstType: 'Registered Business - Regular', additionalField1_value: 'Route 7' }),
  };

  it('restores every saved field, including those without a column', () => {
    const p = mapBackendPartyToFrontend(backendParty);
    expect(p).toMatchObject({
      partyGroup: 'Wholesale', gstType: 'Registered Business - Regular', additionalField1_value: 'Route 7',
      openingBalance: 1000, creditLimitType: 'custom-limit', creditLimitValue: '5000',
    });
  });

  it('saves the edited values: opening balance (never the current balance), credit limit and extra fields', () => {
    const edited = { ...mapBackendPartyToFrontend(backendParty), partyGroup: 'Retail', creditLimitType: 'custom-limit', creditLimitValue: '7000' };
    const payload = mapFrontendPartyToBackend(edited);
    expect(payload.openingBalance).toBe(1000);
    expect(payload.creditLimit).toBe(7000);
    expect(JSON.parse(payload.extraDataJson)).toMatchObject({ partyGroup: 'Retail', gstType: 'Registered Business - Regular', additionalField1_value: 'Route 7' });
    expect(mapFrontendPartyToBackend({ ...edited, creditLimitType: 'no-limit' }).creditLimit).toBe(0);
  });
});

describe('Item edit form round-trip', () => {
  const backendItem = {
    id: DOC_ID, name: 'Steel Rod', type: 'PRODUCT', salePrice: 118, purchasePrice: 60, taxRate: 18, priceIncludesTax: true,
    openingStock: 10, currentStock: 4, hsnSac: '7214',
    extraDataJson: JSON.stringify({ rawMaterials: [{ id: 1, name: 'Billet', qty: 2 }], purchaseTaxType: 'With Tax', taxRateLabel: 'IGST@18%', customField1: 'Grade A' }),
  };

  it('restores tax type, tax-rate label, opening stock and form-only fields', () => {
    const item = mapBackendItemToFrontend(backendItem);
    expect(item).toMatchObject({
      itemType: 'Product', salesTaxType: 'With Tax', purchaseTaxType: 'With Tax', openingStock: 10, currentStock: 4,
      customField1: 'Grade A', sac: '7214', price: 118,
    });
    expect(item.rawMaterials).toEqual([{ id: 1, name: 'Billet', qty: 2 }]);
    expect(taxRateLabelFor(item)).toBe('IGST@18%');
    expect(taxRateLabelFor({ taxRate: 5 })).toBe('GST@5%');
    expect(taxRateLabelFor({ taxRate: 0 })).toBe('None');
  });

  it('saves "With Tax" as tax-inclusive and keeps edited form-only fields', () => {
    const edited = { ...mapBackendItemToFrontend(backendItem), salesTaxType: 'With Tax', taxRate: 'GST@18%', rawMaterials: [{ id: 1, name: 'Billet', qty: 3 }] };
    const payload = mapFrontendItemToBackend(edited);
    expect(payload.priceIncludesTax).toBe(true);
    expect(payload.taxRate).toBe(18);
    const extras = JSON.parse(payload.extraDataJson);
    expect(extras.rawMaterials[0].qty).toBe(3);
    expect(extras.taxRateLabel).toBe('GST@18%');
    expect(extras.customField1).toBe('Grade A');
    expect(mapFrontendItemToBackend({ ...edited, salesTaxType: 'Without Tax' }).priceIncludesTax).toBe(false);
    expect(mapFrontendItemToBackend({ name: 'X', salesTaxType: 'Included' }).priceIncludesTax).toBe(true);
    expect(mapFrontendItemToBackend({ name: 'X', priceIncludesTax: true }).priceIncludesTax).toBe(true);
  });
});

describe('Bank account edit form round-trip', () => {
  it('restores the opening balance and display preferences stored with the account', () => {
    const acc = mapBackendAccount({
      id: DOC_ID, name: 'HDFC', type: 'BANK', bankName: 'HDFC Bank', accountNumber: '123', ifsc: 'HDFC0001',
      openingBalance: 800, currentBalance: 1250,
      extraDataJson: JSON.stringify({ branch: 'Indiranagar', upiId: 'acme@hdfc', printOfflineUPI: false, isDefault: true }),
    });
    expect(acc).toMatchObject({
      openingBalance: 800, balance: 1250, branch: 'Indiranagar', upiId: 'acme@hdfc', printOfflineUPI: false,
      printBankDetails: true, isDefault: true, bank: 'HDFC Bank', acNo: '123',
    });
  });
});
