import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import businessProfileService from '../utils/businessProfile';
import { mapBackendTransactionToFrontend } from '../utils/salesStorage';
import { quickPages, resolveDocument } from '../documents/documentService';

const TN_PROFILE = { businessName: 'TN Traders', gstin: '33AAACT2727Q1Z3', stateName: 'Tamil Nadu', stateCode: '33' };

const savedInvoice = (placeOfSupplyStateCode, totals, lineSplit) => mapBackendTransactionToFrontend({
  id: 'tx-1', type: 'SALE_INVOICE', number: 'INV-1', date: '2026-11-24', dueDate: '2026-12-08',
  partyName: 'Acme', placeOfSupplyStateCode, priceTaxType: 'With Tax',
  subtotal: 1386, taxableTotal: 1320, total: 1386, ...totals,
  lines: [
    { id: 'l1', itemName: 'Notebook', hsnSac: '4820', quantity: 5, rate: 231, taxRate: 5, taxableAmount: 1100, lineTotal: 1155, priceIncludesTax: true, ...lineSplit[0] },
    { id: 'l2', itemName: 'Notebook', hsnSac: '4820', quantity: 1, rate: 231, taxRate: 5, taxableAmount: 220, lineTotal: 231, priceIncludesTax: true, ...lineSplit[1] },
  ],
});

beforeEach(() => {
  vi.spyOn(businessProfileService, 'getProfile').mockReturnValue({ ...TN_PROFILE });
});
afterEach(() => vi.restoreAllMocks());

const model = (rec) => resolveDocument(rec, 'sale').model;
const html = (rec) => quickPages(rec, 'sale', { printer: 'regular' }).layout.pages.join('');
const total = (m, id) => m.totals.find((t) => t.id === id)?.value ?? 0;

describe('Printed invoice: GST split and inclusive prices', () => {
  const inter = () => savedInvoice('29', { cgstTotal: 0, sgstTotal: 0, igstTotal: 66 }, [{ igst: 55 }, { igst: 11 }]);
  const intra = () => savedInvoice('33', { cgstTotal: 33, sgstTotal: 33, igstTotal: 0 }, [{ cgst: 27.5, sgst: 27.5 }, { cgst: 5.5, sgst: 5.5 }]);

  it('inter-state: IGST only, from the stored values', () => {
    const d = model(inter());
    expect(d.gstType).toBe('INTER');
    expect([total(d, 'cgst'), total(d, 'sgst'), total(d, 'igst'), total(d, 'taxable'), d.total]).toEqual([0, 0, 66, 1320, 1386]);
    expect(d.lines.map((r) => r.amount)).toEqual([1155, 231]);
    expect(d.lines.map((r) => r.igstAmount)).toEqual([55, 11]);
    const out = html(inter());
    expect(out).toContain('data-total="igst"');
    expect(out).not.toContain('data-total="cgst"');
    expect(out).not.toContain('data-total="sgst"');
    expect(out).not.toContain('data-testid="gst-warning"');
    expect(out).toContain('Karnataka (29)');
  });

  it('intra-state: CGST + SGST only, from the stored values', () => {
    const d = model(intra());
    expect(d.gstType).toBe('INTRA');
    expect([total(d, 'cgst'), total(d, 'sgst'), total(d, 'igst')]).toEqual([33, 33, 0]);
    const out = html(intra());
    expect(out).toContain('data-total="cgst"');
    expect(out).toContain('data-total="sgst"');
    expect(out).not.toContain('data-total="igst"');
    expect(out).toContain('Tamil Nadu (33)');
  });

  it('the totals reconcile for tax-inclusive prices: taxable + tax = total', () => {
    const d = model(inter());
    expect(total(d, 'taxable') + total(d, 'igst')).toBe(d.total);
    expect(total(d, 'discount')).toBe(0);
  });

  it('an unsaved tax-inclusive form is computed from the entered price (no tax added on top)', () => {
    const d = model({
      party: 'Acme', invoiceNo: 'INV-9', stateOfSupply: 'Karnataka', total: 1386,
      rows: [
        { item: 'Notebook', hsn: '4820', qty: 5, pricePerUnit: 231, taxPercent: 5, taxIncluded: true },
        { item: 'Notebook', hsn: '4820', qty: 1, pricePerUnit: 231, taxPercent: 5, taxIncluded: true },
      ],
    });
    expect(d.gstType).toBe('INTER');
    expect([total(d, 'taxable'), total(d, 'igst'), d.total]).toEqual([1320, 66, 1386]);
    expect(d.lines.map((r) => r.amount)).toEqual([1155, 231]);
  });

  it('a missing state of supply is not printed as CGST + SGST: the split is withheld and a warning shown', () => {
    const rec = { party: 'Acme', invoiceNo: 'INV-9', total: 1050, rows: [{ item: 'Pen', hsn: '9608', qty: 10, pricePerUnit: 100, taxPercent: 5 }] };
    const d = model(rec);
    expect(d.gstType).toBe('UNKNOWN');
    expect(d.gstWarning).toMatch(/state of supply/i);
    const out = html(rec);
    expect(out).toContain('data-testid="gst-warning"');
    ['cgst', 'sgst', 'igst'].forEach((id) => expect(out).not.toContain(`data-total="${id}"`));
    expect(out).toContain('data-total="gst"');
  });

  it('a POS bill keeps its unit, rate, quantity and total', () => {
    const d = model({ docNo: 'POS-0002', partyName: 'Guna', total: 35, amountReceived: 35, items: [{ name: 'COFFEE', hsn: '0901', qty: 1, unit: 'LTR', price: 35, priceWithoutTax: 35, amount: 35 }] });
    expect(d.lines[0]).toMatchObject({ name: 'COFFEE', hsn: '0901', quantity: 1, unit: 'LTR', amount: 35 });
    expect([d.totalQty, d.total]).toEqual([1, 35]);
  });
});
