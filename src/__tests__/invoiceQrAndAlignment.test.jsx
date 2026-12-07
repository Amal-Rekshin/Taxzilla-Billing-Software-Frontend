import { describe, expect, it } from 'vitest';
import { quickPages, resolveDocument } from '../documents/documentService';
import {
  generateQRCodeDataUrl,
  generateQRCodeSVG,
  generateUpiPaymentString,
} from '../utils/qrCodeGenerator';

describe('QR Code Generation', () => {
  it('generates standard UPI payment string with wrapped total amount', () => {
    const upi = generateUpiPaymentString({
      upiId: 'taxzilla@upi',
      payeeName: 'Taxzilla Accounts Solutions',
      amount: 42.32,
      invoiceNo: 'Inv. 101',
      note: 'Invoice Inv. 101',
    });

    expect(upi).toContain('upi://pay?');
    // '@' stays literal in the payee address (RFC 3986 allows it; some UPI apps fail on %40).
    expect(upi).toContain('pa=taxzilla@upi');
    expect(upi).toContain('pn=Taxzilla%20Accounts%20Solutions');
    expect(upi).toContain('am=42.32');
    expect(upi).toContain('cu=INR');
    expect(upi).toContain('tn=Invoice%20Inv.%20101');
  });

  it('generates clean SVG and Data URL from UPI string', () => {
    const upi = 'upi://pay?pa=taxzilla@upi&pn=Demo&am=100.00&cu=INR';
    const svg = generateQRCodeSVG(upi, { size: 120 });
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox="0 0');
    expect(svg).toContain('<path');

    const dataUrl = generateQRCodeDataUrl(upi);
    expect(dataUrl.startsWith('data:image/svg+xml;utf8,')).toBe(true);
    expect(dataUrl).toContain('%3Csvg');
  });

  it('the document carries a QR for the amount due', () => {
    const { model } = resolveDocument({ invoiceNo: 'INV-999', total: 1250.75, received: 0, partyName: 'Apex Traders', upiId: 'apex@okaxis', items: [{ name: 'Widget A', qty: 2, price: 500, amount: 1000 }] }, 'sale');
    expect(model.total).toBe(1250.75);
    expect(model.qr.amount).toBe(1250.75);
    expect(model.qr.upiId).toBe('apex@okaxis');
    expect(model.qr.image).toMatch(/^data:image\//);
  });

  it('never invents a UPI ID when none is configured', () => {
    const { model } = resolveDocument({ invoiceNo: 'INV-1000', total: 500, partyName: 'Apex Traders', companyPhone: '9876543210', items: [{ name: 'Widget A', qty: 1, price: 500, amount: 500 }] }, 'sale');
    expect(model.qr).toBeNull();
  });
});

describe('QR on the printed document', () => {
  const invoice = { invoiceNo: 'INV-001', total: 42.32, received: 0, upiId: 'demo@okaxis', items: [{ name: 'Pen', qty: 1, price: 42.32, amount: 42.32 }] };
  const html = (over = {}) => {
    const { config } = resolveDocument(invoice, 'sale');
    return quickPages(invoice, 'sale', { printer: 'regular', config: { ...config, ...over } }).layout.pages.join('');
  };

  it('shows the code with the amount and the UPI ID', () => {
    expect(html()).toContain('alt="Payment QR"');
    expect(html()).toContain('Scan to pay ₹42.32');
    expect(html()).toContain('demo@okaxis');
  });

  it('is left out when the setting is off', () => {
    expect(html({ showQrCode: false })).not.toContain('alt="Payment QR"');
  });
});
