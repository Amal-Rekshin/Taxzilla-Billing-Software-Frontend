import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import businessProfileService from '../utils/businessProfile';
import { mapBackendTransactionToFrontend } from '../utils/salesStorage';
import { quickPages } from '../documents/documentService';

// T10 from the audit (discount + round-off) exactly as the server stored it; the same invoice the backend test
// InvoiceActionsAuditIntegrationTest$Documents prints as a PDF: grand total 327.00, round-off -0.41.
const t10 = () => mapBackendTransactionToFrontend({
  id: 'tx-10', type: 'SALE_INVOICE', prefix: 'INV-', number: 'INV-0010', date: '2026-11-25', dueDate: '2026-11-25',
  partyName: 'Apex Traders', placeOfSupplyStateCode: '33', priceTaxType: 'Without Tax',
  subtotal: 299.97, discountTotal: 22.5, taxableTotal: 277.47, cgstTotal: 24.97, sgstTotal: 24.97, igstTotal: 0,
  roundOff: -0.41, total: 327, paidAmount: 0, balance: 327, status: 'UNPAID',
  lines: [{ id: 'l1', itemName: 'Steel Bottle', hsnSac: '7323', quantity: 3, rate: 99.99, discountPercent: 7.5,
    discountAmount: 22.5, taxRate: 18, taxableAmount: 277.47, cgst: 24.97, sgst: 24.97, igst: 0, lineTotal: 327.41 }],
});

const printed = (row) => quickPages(row, 'sale', { printer: 'regular' }).layout.pages.join('');

beforeEach(() => {
  vi.spyOn(businessProfileService, 'getProfile').mockReturnValue({ businessName: 'Audit Firm A', gstin: '33AAAAA0000A1Z5', stateCode: '33' });
});
afterEach(() => vi.restoreAllMocks());

describe('Print / Preview totals equal the list Amount (T10)', () => {
  it('the list row and the printed document show the stored grand total, GST split and round-off', () => {
    const row = t10();
    expect(row.total).toBe(327);
    const html = printed(row);
    expect(html).toMatch(/327\.00/);
    expect(html).toMatch(/24\.97/);
    expect(html).toMatch(/0\.41/);
    expect(html).toContain('<span>Grand Total</span><span>₹327.00</span>'); // the rounded total, not the sum of the lines (327.41)
  });

  it('a cancelled invoice prints with CANCELLED in the title', () => {
    const html = printed({ ...t10(), status: 'Cancelled' });
    expect(html).toContain('- Cancelled</span>');
    expect(html).toContain('<div class="wm">CANCELLED</div>');
  });
});
