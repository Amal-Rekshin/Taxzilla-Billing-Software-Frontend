import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../utils/accountsStorage', () => ({
  default: {
    getInvoiceUpiAccount: vi.fn(() => null),
    getCachedUpiQrImage: vi.fn(() => null),
  },
}));

import accountsStorage from '../utils/accountsStorage';
import { resolveInvoiceUpiQr, upiQrCaption } from '../utils/invoiceUpiQr';

const bank = (over = {}) => ({
  id: '11111111-1111-1111-1111-111111111111',
  type: 'BANK',
  isDefault: true,
  printOfflineUPI: true,
  upiId: 'shop@okhdfcbank',
  upiPayeeName: 'Acme Stores',
  upiQrSource: 'GENERATED',
  upiQrImageId: null,
  ...over,
});

describe('resolveInvoiceUpiQr', () => {
  beforeEach(() => {
    accountsStorage.getInvoiceUpiAccount.mockReset().mockReturnValue(null);
    accountsStorage.getCachedUpiQrImage.mockReset().mockReturnValue(null);
  });

  it("uses the bank account's uploaded image (static QR, no amount) when it is the chosen source", () => {
    accountsStorage.getInvoiceUpiAccount.mockReturnValue(bank({ upiQrSource: 'UPLOADED', upiQrImageId: 'img-1' }));
    accountsStorage.getCachedUpiQrImage.mockReturnValue('data:image/png;base64,AAA');

    const r = resolveInvoiceUpiQr({ amountDue: 500, docNo: 'INV-1', payeeName: 'Firm', profileUpiId: 'firm@ybl' });

    expect(r.source).toBe('BANK_UPLOADED');
    expect(r.qrDataUrl).toBe('data:image/png;base64,AAA');
    expect(r.amount).toBeNull();
    expect(r.upiId).toBe('shop@okhdfcbank');
  });

  it("falls back to the account's UPI ID while the uploaded image is not loaded yet", () => {
    accountsStorage.getInvoiceUpiAccount.mockReturnValue(bank({ upiQrSource: 'UPLOADED', upiQrImageId: 'img-1' }));
    const r = resolveInvoiceUpiQr({ amountDue: 500, docNo: 'INV-1' });
    expect(r.source).toBe('BANK_GENERATED');
  });

  it("generates from the bank account's UPI ID for the amount due, with its payee name", () => {
    accountsStorage.getInvoiceUpiAccount.mockReturnValue(bank());
    const r = resolveInvoiceUpiQr({ amountDue: 1234.5, docNo: 'INV-9', payeeName: 'Firm', documentUpiId: 'doc@ybl', profileUpiId: 'firm@ybl' });
    expect(r.source).toBe('BANK_GENERATED');
    expect(r.upiLink).toBe('upi://pay?pa=shop@okhdfcbank&pn=Acme%20Stores&cu=INR&am=1234.50&tn=Invoice%20INV-9');
    expect(r.amount).toBe(1234.5);
    expect(r.qrDataUrl.startsWith('data:image/svg+xml;utf8,')).toBe(true);
  });

  it('uses the firm name when the account has no payee name, and an open amount when nothing is due', () => {
    accountsStorage.getInvoiceUpiAccount.mockReturnValue(bank({ upiPayeeName: '' }));
    const r = resolveInvoiceUpiQr({ amountDue: 0, payeeName: 'Wayne Enterprises' });
    expect(r.upiLink).toBe('upi://pay?pa=shop@okhdfcbank&pn=Wayne%20Enterprises&cu=INR');
    expect(r.amount).toBeNull();
  });

  it('without a bank account: document UPI ID, then the firm profile UPI ID', () => {
    expect(resolveInvoiceUpiQr({ amountDue: 10, documentUpiId: 'doc@ybl', profileUpiId: 'firm@ybl' }).source).toBe('DOCUMENT');
    expect(resolveInvoiceUpiQr({ amountDue: 10, profileUpiId: 'firm@ybl' }).source).toBe('PROFILE');
  });

  it('returns nothing when no valid UPI ID is configured anywhere', () => {
    const r = resolveInvoiceUpiQr({ amountDue: 10, profileUpiId: 'not a vpa' });
    expect(r).toEqual({ source: null, upiId: '', upiLink: '', qrDataUrl: '', amount: null });
  });

  it('captions fixed and open amounts', () => {
    expect(upiQrCaption(1500)).toBe('Scan to Pay ₹1500.00');
    expect(upiQrCaption(null)).toBe('Scan to Pay');
  });
});
