import { describe, expect, it } from 'vitest';
import { calculateDocumentTotals, splitLineGst } from '../utils/taxCalculationService.js';

// Item 2: screen = server (GstCalculator). CGST == SGST on every line and on the total.
describe('equal CGST/SGST halves (matches backend GstCalculator)', () => {
  it('1 x 10.20 @5% same state: 0.26 + 0.26, total 10.72', () => {
    const t = calculateDocumentTotals({
      rows: [{ qty: 1, pricePerUnit: 10.2, taxPercent: 'GST@5%' }],
      isRoundOff: false, businessStateCode: '29', placeOfSupplyStateCode: '29',
    });
    expect(t.cgstTotal).toBe(0.26);
    expect(t.sgstTotal).toBe(0.26);
    expect(t.exactGrandTotal).toBe(10.72);
  });

  it('5 x 999 @18% with 10% line discount same state: 404.60 + 404.60, 5,305 after round-off', () => {
    const t = calculateDocumentTotals({
      rows: [{ qty: 5, pricePerUnit: 999, discountPercent: 10, taxPercent: 'GST@18%' }],
      isRoundOff: true, businessStateCode: '29', placeOfSupplyStateCode: '29',
    });
    expect(t.taxableTotal).toBe(4495.5);
    expect(t.cgstTotal).toBe(404.6);
    expect(t.sgstTotal).toBe(404.6);
    expect(t.grandTotal).toBe(5305);
  });

  it('GST gate: 10 x 1,000 @18% = 11,800 (900 + 900) same state, IGST 1,800 other state', () => {
    const rows = [{ qty: 10, pricePerUnit: 1000, taxPercent: 'GST@18%' }];
    const intra = calculateDocumentTotals({ rows, businessStateCode: '29', placeOfSupplyStateCode: '29' });
    expect([intra.cgstTotal, intra.sgstTotal, intra.grandTotal]).toEqual([900, 900, 11800]);
    const inter = calculateDocumentTotals({ rows, businessStateCode: '29', placeOfSupplyStateCode: '27' });
    expect([inter.igstTotal, inter.cgstTotal, inter.grandTotal]).toEqual([1800, 0, 11800]);
  });

  it('tax-inclusive odd case keeps the entered price as the line total', () => {
    const g = splitLineGst({ rate: 5, isInterState: false, inclusiveNet: 10.72 });
    expect(g.cgst).toBe(g.sgst);
    expect(Math.round((g.taxable + g.cgst + g.sgst) * 100) / 100).toBe(10.72);
  });
});
