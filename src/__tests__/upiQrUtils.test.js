import { describe, expect, it } from 'vitest';
import {
  buildUpiLink,
  encodeUpiValue,
  INVALID_UPI_ID_MESSAGE,
  parseUpiAmount,
  validateUpiId,
  validateUpiPayeeName,
} from '../utils/upiQr';
import { encodeQRMatrix, generateUpiPaymentString } from '../utils/qrCodeGenerator';

describe('UPI ID validation (same rule as the backend)', () => {
  it.each(['yourname@okhdfcbank', '9876543210@ybl', 'a.b-c_d@paytm', 'AB@UPI', '  shop@okaxis  '])('accepts %s', (v) => {
    expect(validateUpiId(v)).toBe('');
  });

  it.each(['plainname', 'a@b', 'x@okhdfc1', '@okaxis', 'a@', 'na me@upi', 'a@@upi', 'a@ok.axis', 'a+b@upi'])('rejects %s', (v) => {
    expect(validateUpiId(v)).toBe(INVALID_UPI_ID_MESSAGE);
  });

  it('treats blank as "no UPI ID" and rejects over-long IDs', () => {
    expect(validateUpiId('')).toBe('');
    expect(validateUpiId('   ')).toBe('');
    expect(validateUpiId(`${'a'.repeat(95)}@okaxis`)).toBe(INVALID_UPI_ID_MESSAGE);
  });

  it('bounds the payee name', () => {
    expect(validateUpiPayeeName('Acme Stores')).toBe('');
    expect(validateUpiPayeeName('x'.repeat(101))).toMatch(/at most 100/);
  });
});

describe('buildUpiLink', () => {
  it('builds an open-amount link', () => {
    expect(buildUpiLink({ upiId: 'Shop@OKHDFCBANK', payeeName: 'Acme Stores' })).toBe(
      'upi://pay?pa=shop@okhdfcbank&pn=Acme%20Stores&cu=INR'
    );
  });

  it('adds amount with 2 decimals and an encoded note', () => {
    expect(buildUpiLink({ upiId: 'shop@okhdfcbank', payeeName: 'Acme', amount: 1499.5, note: 'Invoice INV-7' })).toBe(
      'upi://pay?pa=shop@okhdfcbank&pn=Acme&cu=INR&am=1499.50&tn=Invoice%20INV-7'
    );
  });

  it('encodes like the backend: %20 for space, reserved characters escaped, @ kept', () => {
    expect(encodeUpiValue("R&D + Sons (50% off)!")).toBe('R%26D%20%2B%20Sons%20%2850%25%20off%29%21');
    expect(encodeUpiValue('a@b')).toBe('a@b');
  });

  it('leaves out zero / negative amounts and cuts the note to 50 characters', () => {
    expect(buildUpiLink({ upiId: 'a.b@ybl', payeeName: 'X', amount: 0 })).not.toContain('am=');
    const link = buildUpiLink({ upiId: 'a.b@ybl', payeeName: 'X', note: 'n'.repeat(80) });
    expect(link).toContain(`tn=${'n'.repeat(50)}`);
    expect(link).not.toContain('n'.repeat(51));
  });

  it('returns an empty link for a missing or invalid UPI ID (never guesses one)', () => {
    expect(buildUpiLink({ upiId: '', payeeName: 'X', amount: 10 })).toBe('');
    expect(buildUpiLink({ upiId: 'not a vpa', payeeName: 'X' })).toBe('');
    expect(generateUpiPaymentString({ payeeName: 'X', amount: 10 })).toBe('');
  });
});

describe('parseUpiAmount', () => {
  it('accepts positive amounts with up to 2 decimals', () => {
    expect(parseUpiAmount('1')).toEqual({ amount: 1, error: '' });
    expect(parseUpiAmount(' 1499.50 ')).toEqual({ amount: 1499.5, error: '' });
    expect(parseUpiAmount('')).toEqual({ amount: null, error: '' });
  });

  it.each(['0', '0.00', '-5', '10.001', 'abc', '1e3'])('rejects %s', (v) => {
    expect(parseUpiAmount(v).error).not.toBe('');
  });
});

describe('qrCodeGenerator matrix (qrcode library, level M)', () => {
  it('produces a square matrix with the three finder patterns', () => {
    const m = encodeQRMatrix('upi://pay?pa=shop@okhdfcbank&pn=Acme%20Traders&cu=INR');
    const n = m.length;
    expect(n).toBeGreaterThanOrEqual(21);
    expect((n - 17) % 4).toBe(0);
    m.forEach((row) => expect(row).toHaveLength(n));
    // Finder pattern corners: a 7x7 dark ring at three corners.
    for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      expect(m[r][c]).toBe(1);
      expect(m[r + 6][c + 6]).toBe(1);
      expect(m[r + 1][c + 1]).toBe(0);
      expect(m[r + 3][c + 3]).toBe(1);
    }
  });
});
