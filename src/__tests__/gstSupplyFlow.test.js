import { describe, expect, it } from 'vitest';
import { mapBackendTransactionToFrontend, mapFrontendVoucherToBackend } from '../utils/salesStorage';
import { mapRecordToDocument } from '../utils/documentDataService';
import { evaluateSupply } from '../utils/supplyCheck';
import { deriveCompanyStateCode } from '../utils/businessProfile';
import { mapFrontendPartyToBackend } from '../utils/partiesStorage';

const TN = { gstin: '33AAACT2727Q1Z3', stateCode: '33', state: 'Tamil Nadu' };

const voucher = (extra = {}) => ({
  party: 'Acme',
  partyId: '77777777-7777-4777-8777-777777777777', // documents need a selected party
  date: '2026-11-24',
  paymentTerms: 'Net 14 days',
  rows: [{ item: 'Notebook', qty: 6, pricePerUnit: 231, taxPercent: 5, taxIncluded: true }],
  ...extra,
});

describe('save request (mapFrontendVoucherToBackend)', () => {
  it('sends the resolved place-of-supply code from a state name, "(NN)" text or bare code', () => {
    expect(mapFrontendVoucherToBackend(voucher({ stateOfSupply: 'Karnataka' })).placeOfSupplyStateCode).toBe('29');
    expect(mapFrontendVoucherToBackend(voucher({ stateOfSupply: 'Tamil Nadu (33)' })).placeOfSupplyStateCode).toBe('33');
    expect(mapFrontendVoucherToBackend(voucher({ stateOfSupply: '33' })).placeOfSupplyStateCode).toBe('33');
  });

  it('no longer defaults the place of supply to 29', () => {
    expect(mapFrontendVoucherToBackend(voucher()).placeOfSupplyStateCode).toBeUndefined();
    expect(mapFrontendVoucherToBackend(voucher({ stateOfSupply: 'Select' })).placeOfSupplyStateCode).toBeUndefined();
  });

  it('passes an unrecognised state through unchanged so the server can reject it by name', () => {
    expect(mapFrontendVoucherToBackend(voucher({ stateOfSupply: 'Atlantis' })).placeOfSupplyStateCode).toBe('Atlantis');
  });

  it('sends the per-line price-includes-tax flag', () => {
    const [line] = mapFrontendVoucherToBackend(voucher()).lines;
    expect(line.priceIncludesTax).toBe(true);
  });

  it('derives a missing due date from the payment term', () => {
    expect(mapFrontendVoucherToBackend(voucher()).dueDate).toBe('2026-12-08');
    expect(mapFrontendVoucherToBackend(voucher({ dueDate: '2026-12-20' })).dueDate).toBe('2026-12-20');
    expect(mapFrontendVoucherToBackend(voucher({ paymentTerms: '' })).dueDate).toBe('2026-11-24');
  });
});

describe('saved invoice -> print', () => {
  const saved = (placeOfSupplyStateCode, split) => mapBackendTransactionToFrontend({
    id: 'tx-1', type: 'SALE_INVOICE', number: 'INV-1', date: '2026-11-24', dueDate: '2026-12-08',
    partyName: 'Acme', placeOfSupplyStateCode, priceTaxType: 'With Tax',
    subtotal: 1386, taxableTotal: 1320, total: 1386, roundOff: 0,
    ...split,
    lines: [
      { id: 'l1', itemName: 'Notebook', hsnSac: '4820', quantity: 5, rate: 231, taxRate: 5, taxableAmount: 1100, lineTotal: 1155, priceIncludesTax: true, ...split.line5 },
      { id: 'l2', itemName: 'Notebook', hsnSac: '4820', quantity: 1, rate: 231, taxRate: 5, taxableAmount: 220, lineTotal: 231, priceIncludesTax: true, ...split.line1 },
    ],
  });

  it('keeps the place of supply, the stored CGST/SGST/IGST and the per-line flag on the record', () => {
    const rec = saved('29', { cgstTotal: 0, sgstTotal: 0, igstTotal: 66, line5: { igst: 55 }, line1: { igst: 11 } });
    expect(rec.stateOfSupply).toBe('Karnataka');
    expect(rec.placeOfSupplyStateCode).toBe('29');
    expect([rec.cgstTotal, rec.sgstTotal, rec.igstTotal]).toEqual([0, 0, 66]);
    expect(rec.items.every((i) => i.priceIncludesTax && i.taxIncluded)).toBe(true);
  });

  it('Tamil Nadu company -> Karnataka party prints IGST only', () => {
    const rec = saved('29', { cgstTotal: 0, sgstTotal: 0, igstTotal: 66, line5: { igst: 55 }, line1: { igst: 11 } });
    const doc = mapRecordToDocument(rec, 'sale', TN);
    expect(doc.gstType).toBe('INTER');
    expect(doc.gstTypeLabel).toMatch(/IGST/);
    expect([doc.cgstTotal, doc.sgstTotal, doc.igstTotal]).toEqual([0, 0, 66]);
    expect(doc.taxableTotal).toBe(1320);
    expect(doc.grandTotal).toBe(1386);
    expect(doc.itemRows.map((r) => r.priceWithTax)).toEqual([231, 231]);
  });

  it('Tamil Nadu company -> Tamil Nadu party prints CGST + SGST only', () => {
    const rec = saved('33', { cgstTotal: 33, sgstTotal: 33, igstTotal: 0, line5: { cgst: 27.5, sgst: 27.5 }, line1: { cgst: 5.5, sgst: 5.5 } });
    const doc = mapRecordToDocument(rec, 'sale', TN);
    expect(doc.gstType).toBe('INTRA');
    expect(doc.gstTypeLabel).toMatch(/CGST \+ SGST/);
    expect([doc.cgstTotal, doc.sgstTotal, doc.igstTotal]).toEqual([33, 33, 0]);
    expect(doc.grandTotal).toBe(1386);
  });
});

describe('evaluateSupply (create form check)', () => {
  it('known states are ok and classified', () => {
    expect(evaluateSupply({ company: TN, stateOfSupply: 'Karnataka', partyName: 'Acme' })).toMatchObject({ ok: true, type: 'INTER' });
    expect(evaluateSupply({ company: TN, stateOfSupply: 'Tamil Nadu', partyName: 'Acme' })).toMatchObject({ ok: true, type: 'INTRA' });
  });

  it('a named party with no state blocks saving with a message', () => {
    const r = evaluateSupply({ company: TN, stateOfSupply: '', partyName: 'Acme' });
    expect(r.ok).toBe(false);
    expect(r.type).toBe('UNKNOWN');
    expect(r.message).toMatch(/state of supply/i);
  });

  it('an unrecognised state blocks saving', () => {
    const r = evaluateSupply({ company: TN, stateOfSupply: 'Atlantis', partyName: 'Acme' });
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/not a recognised/i);
  });

  it('a cash sale with no state is supplied in the seller\'s own state', () => {
    expect(evaluateSupply({ company: TN, stateOfSupply: '', partyName: 'Cash Sale' })).toMatchObject({ ok: true, type: 'INTRA' });
    expect(evaluateSupply({ company: TN, stateOfSupply: '', partyName: '' })).toMatchObject({ ok: true, type: 'INTRA' });
  });

  it('an unknown company state blocks saving', () => {
    const r = evaluateSupply({ company: {}, stateOfSupply: 'Karnataka', partyName: 'Acme' });
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/company state/i);
  });
});

describe('no default state', () => {
  it('company state comes from the GSTIN or the saved state, never a default 29', () => {
    expect(deriveCompanyStateCode({ gstin: TN.gstin, stateCode: '29' })).toBe('33');
    expect(deriveCompanyStateCode({ stateCode: '33' })).toBe('33');
    expect(deriveCompanyStateCode({ stateName: 'Tamil Nadu' })).toBe('33');
    expect(deriveCompanyStateCode({})).toBe('');
  });

  it('a party saved without a state sends no state code instead of 29', () => {
    expect(mapFrontendPartyToBackend({ name: 'Acme' }).stateCode).toBeNull();
    expect(mapFrontendPartyToBackend({ name: 'Acme', gstin: '33AAACT2727Q1Z3' }).stateCode).toBe('33');
    expect(mapFrontendPartyToBackend({ name: 'Acme', state: 'Karnataka' }).stateCode).toBe('29');
  });
});
