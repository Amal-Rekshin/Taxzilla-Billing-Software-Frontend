import { describe, it, expect } from 'vitest';
import { mapFrontendVoucherToBackend } from '../utils/salesStorage';

// An invoice made from a quotation / order / challan (or a bill from a purchase order) is saved ONCE, carrying the
// source id; the server links and closes the source. The screen used to save and then call /convert as well,
// which made a second invoice.
const SOURCE = '11111111-2222-3333-4444-555555555555';
const base = { partyId: '99999999-8888-7777-6666-555555555555', date: '2026-12-10', rows: [{ itemName: 'Rod', qty: 1, rate: 100 }] };

describe('conversion source on save', () => {
  it('sends the source as convertedFromId', () => {
    const body = mapFrontendVoucherToBackend({ ...base, type: 'Sale Invoice', conversionSourceId: SOURCE });
    expect(body.convertedFromId).toBe(SOURCE);
  });

  it('a return still links its original invoice', () => {
    const body = mapFrontendVoucherToBackend({ ...base, type: 'Credit Note', originalInvoiceId: SOURCE });
    expect(body.convertedFromId).toBe(SOURCE);
  });

  it('a plain invoice has no source', () => {
    const body = mapFrontendVoucherToBackend({ ...base, type: 'Sale Invoice' });
    expect(body.convertedFromId).toBeUndefined();
  });

  it('ignores a source that is not a server id', () => {
    const body = mapFrontendVoucherToBackend({ ...base, type: 'Sale Invoice', conversionSourceId: 'local-123' });
    expect(body.convertedFromId).toBeUndefined();
  });
});
