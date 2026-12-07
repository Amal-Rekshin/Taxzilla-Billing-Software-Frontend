import { describe, expect, it } from 'vitest';
import { buildChannelUrl, buildShareMessage, isValidEmail, normalizeWhatsappPhone } from '../utils/invoiceShare';

describe('invoice sharing helpers', () => {
  it('normalises phones for WhatsApp', () => {
    expect(normalizeWhatsappPhone('98765 43210')).toBe('919876543210');
    expect(normalizeWhatsappPhone('+91 98765-43210')).toBe('919876543210');
    expect(normalizeWhatsappPhone('09876543210')).toBe('919876543210');
    expect(normalizeWhatsappPhone('-')).toBe('');
    expect(normalizeWhatsappPhone('123')).toBe('');
  });
  it('prefills WhatsApp, e-mail and SMS with the party contact', () => {
    expect(buildChannelUrl('whatsapp', { phone: '9876543210', text: 'hi there' })).toBe('https://wa.me/919876543210?text=hi%20there');
    expect(buildChannelUrl('whatsapp', { phone: '', text: 'x' })).toBe('https://wa.me/?text=x');
    expect(buildChannelUrl('email', { email: 'a@b.in', subject: 'S 1', text: 'b' })).toBe('mailto:a@b.in?subject=S%201&body=b');
    expect(buildChannelUrl('email', { email: '-', subject: 's', text: 'b' })).toBe('mailto:?subject=s&body=b');
    expect(buildChannelUrl('sms', { phone: '+91 98765 43210', text: 't' })).toBe('sms:+919876543210?body=t');
  });
  it('message states the truth about the PDF and the balance', () => {
    const row = { party: 'Guna', docNo: 'INV-0007', date: '23/11/2026', total: 462, balance: 462 };
    expect(buildShareMessage(row)).toContain('Balance due: ₹ 462.00');
    expect(buildShareMessage(row)).not.toMatch(/PDF/);
    expect(buildShareMessage(row, { pdf: 'attached' })).toContain('PDF is attached');
    expect(buildShareMessage(row, { pdf: 'download' })).toContain('please attach it');
    expect(buildShareMessage({ ...row, balance: 0 })).toContain('Paid in full');
  });
  it('validates e-mail', () => {
    expect(isValidEmail('x@y.com')).toBe(true);
    expect(isValidEmail('-')).toBe(false);
  });
});
