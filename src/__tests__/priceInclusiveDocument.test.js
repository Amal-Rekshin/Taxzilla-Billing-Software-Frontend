import { describe, expect, it } from 'vitest';
import { mapItemRows, mapRecordToDocument } from '../utils/documentDataService';

const TN = { gstin: '33AAACT2727Q1Z3', stateCode: '33', state: 'Tamil Nadu' };

// The reference invoice: 5 + 1 units at Rs 231, price includes 5% GST.
// Taxable 1,320, tax 66, total 1,386.
const unsavedLine = (qty) => ({ name: 'Notebook', hsn: '4820', qty, price: 231, taxPercent: 5, priceIncludesTax: true });

const savedLine = (qty, taxable, tax, total, split) => ({
  name: 'Notebook', hsn: '4820', qty, price: 231, taxPercent: 5, priceIncludesTax: true,
  taxableAmount: taxable, taxAmount: tax, amount: total, ...split,
});

describe('price-inclusive document (qty 5 + 1 at 231, 5%)', () => {
  describe.each([
    ['INTRA', 'Tamil Nadu (33)', { cgstTotal: 33, sgstTotal: 33, igstTotal: 0 }, { cgst: [27.5, 5.5], sgst: [27.5, 5.5], igst: [0, 0] }],
    ['INTER', 'Karnataka (29)', { cgstTotal: 0, sgstTotal: 0, igstTotal: 66 }, { cgst: [0, 0], sgst: [0, 0], igst: [55, 11] }],
  ])('%s', (type, stateOfSupply, storedTotals, lineSplit) => {
    it('computes taxable 1,320, tax 66, total 1,386 from the lines when nothing is stored', () => {
      const doc = mapRecordToDocument({ stateOfSupply, items: [unsavedLine(5), unsavedLine(1)] }, 'sale', TN);
      expect(doc.gstType).toBe(type);
      expect(doc.taxableTotal).toBe(1320);
      expect(doc.totalTax).toBe(66);
      expect(doc.grandTotal).toBe(1386);
      expect(doc.cgstTotal + doc.sgstTotal + doc.igstTotal).toBe(66);
      expect(doc.cgstTotal).toBe(storedTotals.cgstTotal);
      expect(doc.sgstTotal).toBe(storedTotals.sgstTotal);
      expect(doc.igstTotal).toBe(storedTotals.igstTotal);
    });

    it('prints the stored backend taxable, tax, CGST/SGST/IGST and total without recomputing', () => {
      const record = {
        stateOfSupply,
        taxableTotal: 1320,
        total: 1386,
        ...storedTotals,
        items: [
          savedLine(5, 1100, 55, 1155, { cgst: lineSplit.cgst[0], sgst: lineSplit.sgst[0], igst: lineSplit.igst[0] }),
          savedLine(1, 220, 11, 231, { cgst: lineSplit.cgst[1], sgst: lineSplit.sgst[1], igst: lineSplit.igst[1] }),
        ],
      };
      const doc = mapRecordToDocument(record, 'sale', TN);
      expect(doc.gstType).toBe(type);
      expect(doc.taxableTotal).toBe(1320);
      expect(doc.totalTax).toBe(66);
      expect(doc.grandTotal).toBe(1386);
      expect(doc.itemRows.map((r) => r.taxableAmount)).toEqual([1100, 220]);
      expect(doc.itemRows.map((r) => r.taxAmount)).toEqual([55, 11]);
      expect(doc.itemRows.map((r) => r.amount)).toEqual([1155, 231]);
      expect(doc.itemRows.map((r) => r.cgstAmount)).toEqual(lineSplit.cgst);
      expect(doc.itemRows.map((r) => r.igstAmount)).toEqual(lineSplit.igst);
      expect(doc.hsnSummary.totals.taxable).toBe(1320);
      expect(doc.hsnSummary.totals.cgst + doc.hsnSummary.totals.sgst + doc.hsnSummary.totals.igst).toBeCloseTo(66, 2);
    });
  });

  it('the stored split decides the type even when the place of supply is missing from the record', () => {
    const record = { taxableTotal: 1320, total: 1386, cgstTotal: 0, sgstTotal: 0, igstTotal: 66, items: [savedLine(6, 1320, 66, 1386, { igst: 66 })] };
    const doc = mapRecordToDocument(record, 'sale', TN);
    expect(doc.gstType).toBe('INTER');
    expect(doc.igstTotal).toBe(66);
    expect(doc.cgstTotal).toBe(0);
  });
});

describe('mapItemRows price display', () => {
  it('shows an inclusive price as it is, without adding tax again', () => {
    const [row] = mapItemRows({ items: [unsavedLine(1)] }, 'INTRA');
    expect(row.price).toBe(231);
    expect(row.priceWithTax).toBe(231);
    expect(row.priceIncludesTax).toBe(true);
  });

  it('shows an exclusive price as price x (1 + tax%)', () => {
    const [row] = mapItemRows({ items: [{ name: 'Notebook', qty: 1, price: 220, taxPercent: 5, priceIncludesTax: false }] }, 'INTRA');
    expect(row.priceWithTax).toBe(231);
    expect(row.taxableAmount).toBe(220);
    expect(row.taxAmount).toBe(11);
    expect(row.amount).toBe(231);
  });

  it('takes inclusive from the document price type when the line has no flag', () => {
    const [row] = mapItemRows({ priceTaxType: 'With Tax', items: [{ name: 'Notebook', qty: 6, price: 231, taxPercent: 5 }] }, 'INTRA');
    expect(row.priceWithTax).toBe(231);
    expect(row.taxableAmount).toBe(1320);
    expect(row.taxAmount).toBe(66);
    expect(row.amount).toBe(1386);
  });

  it('applies a line discount before removing the tax from an inclusive price', () => {
    const [row] = mapItemRows({ items: [{ name: 'Notebook', qty: 1, price: 231, taxPercent: 5, discountAmount: 21, priceIncludesTax: true }] }, 'INTRA');
    expect(row.taxableAmount).toBe(200);
    expect(row.taxAmount).toBe(10);
    expect(row.amount).toBe(210);
  });

  it('splits an odd tax amount so CGST + SGST always equals the tax', () => {
    const [row] = mapItemRows({ items: [{ name: 'Pen', qty: 1, price: 1.01, taxPercent: 5 }] }, 'INTRA');
    expect(row.cgstAmount + row.sgstAmount).toBeCloseTo(row.taxAmount, 2);
  });
});
