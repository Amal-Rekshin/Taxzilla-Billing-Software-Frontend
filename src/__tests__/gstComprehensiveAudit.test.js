import { describe, it, expect } from 'vitest';
import {
  calculateLineValues,
  calculateDocumentTotals,
  isUnionTerritoryWithoutLegislature,
  roundTo,
} from '../utils/taxCalculationService.js';

describe('Frontend GST Comprehensive Audit Test Suite', () => {
  // Scenario 1: Single item with 5% GST
  it('Scenario 1: Single item with 5% GST', () => {
    const line = calculateLineValues({
      qty: 2,
      pricePerUnit: 500,
      taxPercent: '5',
      priceTaxType: 'Without Tax',
    });
    expect(line.taxableAmount).toBe(1000.0);
    expect(line.taxAmount).toBe(50.0);
    expect(line.totalAmount).toBe(1050.0);

    const doc = calculateDocumentTotals({
      rows: [line],
      businessStateCode: '33',
      placeOfSupplyStateCode: '33',
    });
    expect(doc.cgstTotal).toBe(25.0);
    expect(doc.sgstTotal).toBe(25.0);
    expect(doc.grandTotal).toBe(1050.0);
  });

  // Scenario 2: Single item with 12% GST
  it('Scenario 2: Single item with 12% GST', () => {
    const line = calculateLineValues({
      qty: 1,
      pricePerUnit: 1200,
      taxPercent: '12',
      priceTaxType: 'Without Tax',
    });
    expect(line.taxableAmount).toBe(1200.0);
    expect(line.taxAmount).toBe(144.0);
    expect(line.totalAmount).toBe(1344.0);
  });

  // Scenario 3: Single item with 18% GST
  it('Scenario 3: Single item with 18% GST', () => {
    const line = calculateLineValues({
      qty: 3,
      pricePerUnit: 1000,
      taxPercent: '18',
      priceTaxType: 'Without Tax',
    });
    expect(line.taxableAmount).toBe(3000.0);
    expect(line.taxAmount).toBe(540.0);
    expect(line.totalAmount).toBe(3540.0);
  });

  // Scenario 4: Single item with 28% GST
  it('Scenario 4: Single item with 28% GST', () => {
    const line = calculateLineValues({
      qty: 1,
      pricePerUnit: 10000,
      taxPercent: '28',
      priceTaxType: 'Without Tax',
    });
    expect(line.taxableAmount).toBe(10000.0);
    expect(line.taxAmount).toBe(2800.0);
    expect(line.totalAmount).toBe(12800.0);
  });

  // Scenario 5: Multiple items with different GST rates
  it('Scenario 5: Multiple items with different GST rates', () => {
    const line1 = calculateLineValues({ qty: 2, pricePerUnit: 1000, taxPercent: '18' });
    const line2 = calculateLineValues({ qty: 5, pricePerUnit: 200, taxPercent: '5' });
    const line3 = calculateLineValues({ qty: 1, pricePerUnit: 500, taxPercent: '12' });

    const doc = calculateDocumentTotals({
      rows: [line1, line2, line3],
      businessStateCode: '33',
      placeOfSupplyStateCode: '33',
    });
    expect(doc.taxableTotal).toBe(3500.0);
    expect(doc.totalTax).toBe(470.0); // 360 + 50 + 60
    expect(doc.cgstTotal).toBe(235.0);
    expect(doc.sgstTotal).toBe(235.0);
    expect(doc.grandTotal).toBe(3970.0);
  });

  // Scenario 6: Tax-inclusive pricing
  it('Scenario 6: Tax-inclusive pricing', () => {
    const line = calculateLineValues({
      qty: 1,
      pricePerUnit: 1180,
      taxPercent: '18',
      priceTaxType: 'With Tax',
    });
    expect(line.taxableAmount).toBe(1000.0);
    expect(line.taxAmount).toBe(180.0);
    expect(line.totalAmount).toBe(1180.0);
  });

  // Scenario 7: Tax-exclusive pricing
  it('Scenario 7: Tax-exclusive pricing', () => {
    const line = calculateLineValues({
      qty: 1,
      pricePerUnit: 1000,
      taxPercent: '18',
      priceTaxType: 'Without Tax',
    });
    expect(line.taxableAmount).toBe(1000.0);
    expect(line.taxAmount).toBe(180.0);
    expect(line.totalAmount).toBe(1180.0);
  });

  // Scenario 8: Intra-state CGST + SGST (and Section 8 Sample Test from prompt)
  it('Scenario 8 & Section 8: Intra-state CGST + SGST Sample Calculation', () => {
    const itemA = calculateLineValues({
      qty: 2,
      pricePerUnit: 1000,
      taxPercent: '18',
      discountPercent: 10,
      priceTaxType: 'Without Tax',
    });
    expect(itemA.grossAmount).toBe(2000.0);
    expect(itemA.discountAmount).toBe(200.0);
    expect(itemA.taxableAmount).toBe(1800.0);
    expect(itemA.taxAmount).toBe(324.0);

    const itemB = calculateLineValues({
      qty: 5,
      pricePerUnit: 200,
      taxPercent: '5',
      discountPercent: 0,
      priceTaxType: 'Without Tax',
    });
    expect(itemB.grossAmount).toBe(1000.0);
    expect(itemB.discountAmount).toBe(0.0);
    expect(itemB.taxableAmount).toBe(1000.0);
    expect(itemB.taxAmount).toBe(50.0);

    const doc = calculateDocumentTotals({
      rows: [itemA, itemB],
      businessStateCode: '33', // Tamil Nadu
      placeOfSupplyStateCode: '33',
    });
    expect(doc.taxableTotal).toBe(2800.0);
    expect(doc.totalTax).toBe(374.0);
    expect(doc.cgstTotal).toBe(187.0);
    expect(doc.sgstTotal).toBe(187.0);
    expect(doc.igstTotal).toBe(0.0);
    expect(doc.grandTotal).toBe(3174.0);
  });

  // Scenario 9: Inter-state IGST
  it('Scenario 9: Inter-state IGST', () => {
    const line = calculateLineValues({
      qty: 1,
      pricePerUnit: 2000,
      taxPercent: '18',
      priceTaxType: 'Without Tax',
    });
    const doc = calculateDocumentTotals({
      rows: [line],
      businessStateCode: '33', // TN
      placeOfSupplyStateCode: '29', // Karnataka
    });
    expect(doc.isInterState).toBe(true);
    expect(doc.igstTotal).toBe(360.0);
    expect(doc.cgstTotal).toBe(0.0);
    expect(doc.sgstTotal).toBe(0.0);
    expect(doc.grandTotal).toBe(2360.0);
  });

  // Scenario 10: Item-wise percentage discount
  it('Scenario 10: Item-wise percentage discount', () => {
    const line = calculateLineValues({
      qty: 4,
      pricePerUnit: 250,
      taxPercent: '18',
      discountPercent: 20, // 200 discount on 1000 gross
      priceTaxType: 'Without Tax',
    });
    expect(line.taxableAmount).toBe(800.0);
    expect(line.taxAmount).toBe(144.0);
    expect(line.totalAmount).toBe(944.0);
  });

  // Scenario 11: Fixed amount discount
  it('Scenario 11: Fixed amount discount', () => {
    const line = calculateLineValues({
      qty: 1,
      pricePerUnit: 1000,
      taxPercent: '18',
      discountAmount: 150,
      priceTaxType: 'Without Tax',
    });
    expect(line.taxableAmount).toBe(850.0);
    expect(line.taxAmount).toBe(153.0);
    expect(line.totalAmount).toBe(1003.0);
  });

  // Scenario 12: Invoice-level discount
  it('Scenario 12: Invoice-level discount', () => {
    const line = calculateLineValues({ qty: 2, pricePerUnit: 1000, taxPercent: '18' });
    const doc = calculateDocumentTotals({
      rows: [line],
      overallDiscountAmount: 200,
      businessStateCode: '33',
      placeOfSupplyStateCode: '33',
    });
    expect(doc.taxableTotal).toBe(1800.0); // 2000 - 200
    expect(doc.grandTotal).toBe(2160.0); // 1800 taxable + 360 tax
  });

  // Scenario 13: Additional charges
  it('Scenario 13: Additional charges', () => {
    const line = calculateLineValues({ qty: 1, pricePerUnit: 1000, taxPercent: '18' });
    const doc = calculateDocumentTotals({
      rows: [line],
      shippingCharge: 100,
      packagingCharge: 50,
      businessStateCode: '33',
      placeOfSupplyStateCode: '33',
    });
    expect(doc.additionalCharges).toBe(150.0);
    expect(doc.taxableTotal).toBe(1150.0);
  });

  // Scenario 14: GST-exempt items
  it('Scenario 14: GST-exempt items', () => {
    const line = calculateLineValues({
      qty: 10,
      pricePerUnit: 100,
      taxPercent: '18',
      isExempt: true,
    });
    expect(line.taxableAmount).toBe(1000.0);
    expect(line.taxAmount).toBe(0.0);
    expect(line.totalAmount).toBe(1000.0);
  });

  // Scenario 15: Zero-rated items
  it('Scenario 15: Zero-rated items', () => {
    const line = calculateLineValues({
      qty: 5,
      pricePerUnit: 200,
      taxPercent: '0',
    });
    expect(line.taxableAmount).toBe(1000.0);
    expect(line.taxAmount).toBe(0.0);
    expect(line.totalAmount).toBe(1000.0);
  });

  // Scenario 16: Quantity with decimal values
  it('Scenario 16: Quantity with decimal values', () => {
    const line = calculateLineValues({
      qty: 2.75,
      pricePerUnit: 340.50,
      taxPercent: '18',
      priceTaxType: 'Without Tax',
    });
    // gross = 2.75 * 340.50 = 936.375 -> round to 936.38
    expect(line.taxableAmount).toBe(936.38);
    // tax = 936.38 * 18% = 168.5484 -> round to 168.55
    expect(line.taxAmount).toBe(168.55);
    expect(line.totalAmount).toBe(1104.93);
  });

  // Scenario 17: Price with decimal values
  it('Scenario 17: Price with decimal values', () => {
    const line = calculateLineValues({
      qty: 10,
      pricePerUnit: 99.99,
      taxPercent: '5',
    });
    expect(line.taxableAmount).toBe(999.90);
    expect(line.taxAmount).toBe(50.00);
    expect(line.totalAmount).toBe(1049.90);
  });

  // Scenario 18: Rounding edge cases & UTGST
  it('Scenario 18: Rounding edge cases & UTGST detection', () => {
    expect(isUnionTerritoryWithoutLegislature('04')).toBe(true); // Chandigarh
    expect(isUnionTerritoryWithoutLegislature('38')).toBe(true); // Ladakh
    expect(isUnionTerritoryWithoutLegislature('33')).toBe(false); // Tamil Nadu
    expect(isUnionTerritoryWithoutLegislature('07')).toBe(false); // Delhi (has legislature)

    const line = calculateLineValues({ qty: 1, pricePerUnit: 100.55, taxPercent: '18' });
    const doc = calculateDocumentTotals({
      rows: [line],
      businessStateCode: '04', // Chandigarh (UT without legislature)
      placeOfSupplyStateCode: '04',
      isRoundOff: true,
    });
    expect(doc.isUtgst).toBe(true);
    expect(doc.utgstTotal).toBeGreaterThan(0);
    expect(doc.sgstTotal).toBe(0);
    expect(doc.grandTotal).toBe(Math.round(doc.exactGrandTotal));
  });

  // Scenario 19: Compensation Cess
  it('Scenario 19: Compensation Cess calculation', () => {
    const line = calculateLineValues({
      qty: 1,
      pricePerUnit: 10000,
      taxPercent: '28',
      cessRate: 12,
      priceTaxType: 'Without Tax',
    });
    expect(line.taxableAmount).toBe(10000.0);
    expect(line.taxAmount).toBe(2800.0);
    expect(line.cessAmount).toBe(1200.0);
    expect(line.totalAmount).toBe(14000.0);

    const doc = calculateDocumentTotals({
      rows: [line],
      businessStateCode: '33',
      placeOfSupplyStateCode: '33',
    });
    expect(doc.cessTotal).toBe(1200.0);
    expect(doc.grandTotal).toBe(14000.0);
  });
});
