import { describe, it, expect, beforeEach, vi } from 'vitest';
import salesStorage, { renumberSubsequentItems } from '../utils/salesStorage';
import settingsStorage from '../utils/settingsStorage';

describe('Exact Invoice Numbering Behavior - DELETE vs CANCEL', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.clearAllMocks();
  });

  describe('DELETE Behavior', () => {
    it('renumbers subsequent invoices when an eligible invoice is deleted (INV-003 deleted -> INV-004 becomes INV-003, INV-005 becomes INV-004)', () => {
      const invoices = [
        { id: 'inv-1', docNo: 'INV-001', party: 'Customer A', total: 1000, status: 'Unpaid' },
        { id: 'inv-2', docNo: 'INV-002', party: 'Customer B', total: 2000, status: 'Unpaid' },
        { id: 'inv-3', docNo: 'INV-003', party: 'Customer C', total: 3000, status: 'Unpaid' },
        { id: 'inv-4', docNo: 'INV-004', party: 'Customer D', total: 4000, status: 'Unpaid' },
        { id: 'inv-5', docNo: 'INV-005', party: 'Customer E', total: 5000, status: 'Unpaid' },
      ];
      salesStorage.setSaleInvoices(invoices);

      settingsStorage.updateSetting('autoRenumberAfterDraftDeletion', true);
      const remaining = salesStorage.deleteSaleInvoice('inv-3');

      // Total count is 4
      expect(remaining).toHaveLength(4);

      // Verify exact numbers and primary keys
      const inv1 = remaining.find((x) => x.id === 'inv-1');
      const inv2 = remaining.find((x) => x.id === 'inv-2');
      const inv4 = remaining.find((x) => x.id === 'inv-4');
      const inv5 = remaining.find((x) => x.id === 'inv-5');

      expect(inv1.docNo).toBe('INV-001');
      expect(inv2.docNo).toBe('INV-002');
      expect(inv4.docNo).toBe('INV-003'); // Renumbered from INV-004
      expect(inv5.docNo).toBe('INV-004'); // Renumbered from INV-005

      // Internal primary keys are preserved
      expect(inv4.id).toBe('inv-4');
      expect(inv5.id).toBe('inv-5');

      // Next invoice number continues smoothly from INV-005
      expect(salesStorage.getNextSaleInvoiceNumber()).toBe('INV-0005');
    });

    it('keeps every other invoice number when auto-renumbering is off (the default)', () => {
      settingsStorage.updateSetting('autoRenumberAfterDraftDeletion', false);
      salesStorage.setSaleInvoices([
        { id: 'a', docNo: 'INV-001', status: 'Unpaid' },
        { id: 'b', docNo: 'INV-002', status: 'Unpaid' },
        { id: 'c', docNo: 'INV-003', status: 'Unpaid' },
      ]);
      expect(salesStorage.deleteSaleInvoice('b').map((x) => x.docNo)).toEqual(['INV-001', 'INV-003']);
    });

    it('applies gap-closing renumbering to Purchase Bills on delete', () => {
      const bills = [
        { id: 'pb-1', billNo: 'BILL-001', partyName: 'Vendor 1' },
        { id: 'pb-2', billNo: 'BILL-002', partyName: 'Vendor 2' },
        { id: 'pb-3', billNo: 'BILL-003', partyName: 'Vendor 3' },
        { id: 'pb-4', billNo: 'BILL-004', partyName: 'Vendor 4' },
      ];
      salesStorage.setPurchaseBills(bills);

      const remaining = salesStorage.deletePurchaseBill('pb-2');
      expect(remaining).toHaveLength(3);

      const pb1 = remaining.find((x) => x.id === 'pb-1');
      const pb3 = remaining.find((x) => x.id === 'pb-3');
      const pb4 = remaining.find((x) => x.id === 'pb-4');

      expect(pb1.billNo).toBe('BILL-001');
      expect(pb3.billNo).toBe('BILL-002'); // Renumbered from BILL-003
      expect(pb4.billNo).toBe('BILL-003'); // Renumbered from BILL-004
      expect(pb3.id).toBe('pb-3');
      expect(pb4.id).toBe('pb-4');
    });

    it('applies gap-closing renumbering to Sales Returns (Credit Notes) on delete', () => {
      const returns = [
        { id: 'cn-1', returnNo: 'CN-001', party: 'Customer 1' },
        { id: 'cn-2', returnNo: 'CN-002', party: 'Customer 2' },
        { id: 'cn-3', returnNo: 'CN-003', party: 'Customer 3' },
      ];
      salesStorage.setSaleReturns(returns);

      const remaining = salesStorage.deleteSaleReturn('cn-2');
      expect(remaining).toHaveLength(2);

      const cn1 = remaining.find((x) => x.id === 'cn-1');
      const cn3 = remaining.find((x) => x.id === 'cn-3');

      expect(cn1.returnNo).toBe('CN-001');
      expect(cn3.returnNo).toBe('CN-002'); // Renumbered from CN-003
      expect(cn3.id).toBe('cn-3');
    });

    it('applies gap-closing renumbering to Payments In on delete', () => {
      const payments = [
        { id: 'rcpt-1', receiptNo: 'RCPT-001', amount: 500 },
        { id: 'rcpt-2', receiptNo: 'RCPT-002', amount: 1000 },
        { id: 'rcpt-3', receiptNo: 'RCPT-003', amount: 1500 },
      ];
      salesStorage.setPaymentsIn(payments);

      const remaining = salesStorage.deletePaymentIn('rcpt-2');
      expect(remaining).toHaveLength(2);

      const r1 = remaining.find((x) => x.id === 'rcpt-1');
      const r3 = remaining.find((x) => x.id === 'rcpt-3');

      expect(r1.receiptNo).toBe('RCPT-001');
      expect(r3.receiptNo).toBe('RCPT-002'); // Renumbered from RCPT-003
      expect(r3.id).toBe('rcpt-3');
    });
  });

  describe('CANCEL Behavior', () => {
    it('does not renumber subsequent invoices when an invoice is cancelled', () => {
      const invoices = [
        { id: 'inv-1', docNo: 'INV-001', total: 1000, balance: 1000, status: 'Unpaid' },
        { id: 'inv-2', docNo: 'INV-002', total: 2000, balance: 2000, status: 'Unpaid' },
        { id: 'inv-3', docNo: 'INV-003', total: 3000, balance: 3000, status: 'Unpaid' },
        { id: 'inv-4', docNo: 'INV-004', total: 4000, balance: 4000, status: 'Unpaid' },
        { id: 'inv-5', docNo: 'INV-005', total: 5000, balance: 5000, status: 'Unpaid' },
      ];
      salesStorage.setSaleInvoices(invoices);

      const updated = salesStorage.cancelSaleInvoice('inv-3');

      // Record is preserved (not deleted)
      expect(updated).toHaveLength(5);

      const inv3 = updated.find((x) => x.id === 'inv-3');
      const inv4 = updated.find((x) => x.id === 'inv-4');
      const inv5 = updated.find((x) => x.id === 'inv-5');

      // Cancelled invoice keeps its number and balance is zeroed
      expect(inv3.docNo).toBe('INV-003');
      expect(inv3.status).toBe('Cancelled');
      expect(inv3.balance).toBe(0);

      // Subsequent invoice numbers are NOT changed
      expect(inv4.docNo).toBe('INV-004');
      expect(inv5.docNo).toBe('INV-005');

      // The cancelled invoice number is NEVER reused: next is INV-006
      expect(salesStorage.getNextSaleInvoiceNumber()).toBe('INV-0006');
    });

    it('preserves Purchase Bill numbers and does not renumber on cancel', () => {
      const bills = [
        { id: 'pb-1', billNo: 'BILL-001', status: 'Unpaid', balance: 500 },
        { id: 'pb-2', billNo: 'BILL-002', status: 'Unpaid', balance: 750 },
        { id: 'pb-3', billNo: 'BILL-003', status: 'Unpaid', balance: 1200 },
      ];
      salesStorage.setPurchaseBills(bills);

      const updated = salesStorage.cancelPurchaseBill('pb-2');
      expect(updated).toHaveLength(3);

      const pb2 = updated.find((x) => x.id === 'pb-2');
      const pb3 = updated.find((x) => x.id === 'pb-3');

      expect(pb2.billNo).toBe('BILL-002');
      expect(pb2.status).toBe('Cancelled');
      expect(pb3.billNo).toBe('BILL-003');
    });
  });
});
