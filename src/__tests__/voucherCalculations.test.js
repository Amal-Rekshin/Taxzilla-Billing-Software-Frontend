import { describe, it, expect } from 'vitest';
import {
  calculateRowValues,
  createEmptyRow,
  calculateVoucherTotals,
} from '../hooks/useVoucherRows';

describe('Voucher Row Calculations', () => {
  it('creates a valid empty row schema', () => {
    const row = createEmptyRow(101, 'Without Tax');
    expect(row.id).toBe(101);
    expect(row.item).toBe('');
    expect(row.qty).toBe('');
    expect(row.pricePerUnit).toBe('');
    expect(row.unit).toBe('NOS');
    expect(row.taxPercent).toBe('Select');
    expect(row.priceWithoutTax).toBe(true);
  });

  describe('calculateRowValues - Without Tax mode', () => {
    it('calculates simple qty * rate without discount or tax', () => {
      const baseRow = createEmptyRow(1, 'Without Tax');
      let row = calculateRowValues(baseRow, 'qty', '5', 'Without Tax');
      row = calculateRowValues(row, 'pricePerUnit', '100', 'Without Tax');

      expect(row.amount).toBe('500.00');
      expect(row.taxAmount).toBe('');
    });

    it('calculates subtotal with discount percentage', () => {
      const baseRow = {
        ...createEmptyRow(1, 'Without Tax'),
        qty: '10',
        pricePerUnit: '100', // Gross = 1000
      };
      const row = calculateRowValues(baseRow, 'discountPercent', '10', 'Without Tax');

      expect(row.discountAmount).toBe('100.00');
      expect(row.amount).toBe('900.00');
    });

    it('calculates subtotal with discount amount and computes discount percentage', () => {
      const baseRow = {
        ...createEmptyRow(1, 'Without Tax'),
        qty: '10',
        pricePerUnit: '100', // Gross = 1000
      };
      const row = calculateRowValues(baseRow, 'discountAmount', '200', 'Without Tax');

      expect(row.discountPercent).toBe('20.00');
      expect(row.amount).toBe('800.00');
    });

    it('calculates GST on top of discounted subtotal', () => {
      const baseRow = {
        ...createEmptyRow(1, 'Without Tax'),
        qty: '2',
        pricePerUnit: '100', // Gross = 200
        taxPercent: 'GST@18%',
      };
      // Gross 200, no discount, 18% tax on 200 = 36.00, total = 236.00
      const row = calculateRowValues(baseRow, 'taxPercent', 'GST@18%', 'Without Tax');

      expect(row.taxAmount).toBe('36.00');
      expect(row.amount).toBe('236.00');
    });

    it('handles discount and GST combined in Without Tax mode', () => {
      const baseRow = {
        ...createEmptyRow(1, 'Without Tax'),
        qty: '2',
        pricePerUnit: '100', // Gross = 200
        discountPercent: '10', // Discount = 20, Taxable = 180
        taxPercent: 'GST@18%', // 18% on 180 = 32.40, Total = 212.40
      };
      const row = calculateRowValues(baseRow, 'taxPercent', 'GST@18%', 'Without Tax');

      expect(row.taxAmount).toBe('32.40');
      expect(row.amount).toBe('212.40');
    });
  });

  describe('calculateRowValues - With Tax mode (Tax Inclusive)', () => {
    it('back-calculates tax from inclusive price', () => {
      // 1 item at 118 with 18% tax inclusive:
      // Base = 118 / 1.18 = 100, Tax = 18, Total = 118.00
      const baseRow = {
        ...createEmptyRow(1, 'With Tax'),
        qty: '1',
        pricePerUnit: '118',
        taxPercent: 'GST@18%',
      };
      const row = calculateRowValues(baseRow, 'taxPercent', 'GST@18%', 'With Tax');

      expect(row.taxAmount).toBe('18.00');
      expect(row.amount).toBe('118.00');
    });

    it('recalculates row financial totals when toggling between Without Tax and With Tax', () => {
      const rowWithoutTax = {
        ...createEmptyRow(1, 'Without Tax'),
        qty: '1',
        pricePerUnit: '100',
        taxPercent: 'GST@18%',
      };
      const withoutTaxCalc = calculateRowValues(rowWithoutTax, 'pricePerUnit', '100', 'Without Tax');
      expect(withoutTaxCalc.taxAmount).toBe('18.00');
      expect(withoutTaxCalc.amount).toBe('118.00');

      // Toggle to With Tax with same price
      const withTaxCalc = calculateRowValues(
        { ...withoutTaxCalc, priceWithoutTax: false },
        'pricePerUnit',
        '100',
        'With Tax'
      );
      // In With Tax: 100 is inclusive of 18% -> Base = 84.75, Tax = 15.25, Total = 100.00
      expect(withTaxCalc.taxAmount).toBe('15.25');
      expect(withTaxCalc.amount).toBe('100.00');
    });
  });

  describe('calculateVoucherTotals', () => {
    it('aggregates total counts (packaging pieces = Count * Qty), quantities, discounts, taxes, and subtotal', () => {
      const rows = [
        {
          id: 1,
          count: '5',
          qty: '2',
          freeQty: '1',
          discountAmount: '20',
          taxAmount: '32.40',
          amount: '212.40',
        },
        {
          id: 2,
          count: '2',
          qty: '3',
          freeQty: '0',
          discountAmount: '0',
          taxAmount: '50.00',
          amount: '350.00',
        },
      ];

      const totals = calculateVoucherTotals(rows);

      // Row 1: 5 pieces/box * 2 boxes = 10 pieces
      // Row 2: 2 pieces/box * 3 boxes = 6 pieces
      // Total pieces = 10 + 6 = 16
      expect(totals.totalCountSum).toBe(16);
      expect(totals.totalQtySum).toBe(5);
      expect(totals.totalFreeQtySum).toBe(1);
      expect(totals.totalDiscountSum).toBe(20);
      expect(totals.totalTaxSum).toBe(82.4);
      expect(totals.subtotalSum).toBe(562.4);
    });

    it('correctly calculates Cake — Box of 12 (Count = 12 pieces per box, QTY = 3 boxes sold => Total pieces = 36)', () => {
      const rows = [
        {
          id: 1,
          item: 'Cake — Box of 12',
          count: '12',
          qty: '3',
          pricePerUnit: '100',
          amount: '300',
        },
      ];

      const totals = calculateVoucherTotals(rows);
      expect(totals.totalCountSum).toBe(36);
      expect(totals.totalQtySum).toBe(3);
    });

    it('safely handles empty rows or invalid number values', () => {
      const rows = [
        createEmptyRow(1),
        { id: 2, qty: 'invalid', amount: '' },
      ];
      const totals = calculateVoucherTotals(rows);

      expect(totals.totalCountSum).toBe(0);
      expect(totals.totalQtySum).toBe(0);
      expect(totals.totalDiscountSum).toBe(0);
      expect(totals.totalTaxSum).toBe(0);
      expect(totals.subtotalSum).toBe(0);
    });
  });
});

