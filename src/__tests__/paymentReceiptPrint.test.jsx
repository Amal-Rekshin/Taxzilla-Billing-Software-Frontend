import { describe, it, expect, vi } from 'vitest';
import { getPaymentReceiptHtml, printPaymentReceipt } from '../templates/paymentReceiptPrint';

describe('Payment Statement & Receipt Template Engine', () => {
  it('generates a complete GST-compliant HTML payment statement with standard CGST/SGST', () => {
    const payment = {
      id: 'pay_9988aabbcc',
      amount: 6999,
      planName: 'Pro Enterprise Master Plan',
      billingCycle: 'YEARLY',
      paymentMethod: 'CARD',
      transactionRef: 'txn_razorpay_12345',
      gatewayOrderId: 'order_987654321',
      createdAt: '2026-11-20T12:00:00Z',
    };

    const options = {
      user: { name: 'Rekshin Super Admin', email: 'amalrekshin@gmail.com' },
    };

    const html = getPaymentReceiptHtml(payment, options);

    // Verify key content in the HTML
    expect(html).toContain('TAXZILLA');
    expect(html).toContain('Accounts Solutions Pvt. Ltd.');
    expect(html).toContain('Payment Statement');
    expect(html).toContain('33AABCT2345M1Z2'); // GSTIN
    expect(html).toContain('Pro Enterprise Master Plan');
    expect(html).toContain('998313'); // SAC code
    expect(html).toContain('Rekshin Super Admin');
    expect(html).toContain('amalrekshin@gmail.com');
    expect(html).toContain('txn_razorpay_12345');
    expect(html).toContain('Central GST (CGST 9%)');
    expect(html).toContain('State GST (SGST 9%)');
    expect(html).toContain('₹ 6,999.00');
    expect(html).toContain('TAXZILLA VERIFIED TRANSACTION');
    expect(html).toContain('Information Technology Act 2000');
  });

  it('generates IGST breakdown when igst is specified or inter-state', () => {
    const payment = {
      id: 'pay_interstate_123',
      amount: 10000,
      subtotal: 8474.58,
      igst: 1525.42,
      planName: 'Custom Enterprise Plan',
      billingCycle: 'MONTHLY',
      transactionRef: 'txn_igst_999',
    };

    const html = getPaymentReceiptHtml(payment);

    expect(html).toContain('Integrated GST (IGST 18%)');
    expect(html).not.toContain('Central GST (CGST 9%)');
    expect(html).toContain('₹ 10,000.00');
  });

  it('injects print iframe and triggers window.print execution', () => {
    // Mock DOM iframe creation
    const writeMock = vi.fn();
    const openMock = vi.fn();
    const closeMock = vi.fn();

    const mockIframe = {
      id: 'taxzilla-payment-print-frame',
      style: {},
      contentWindow: {
        document: {
          open: openMock,
          write: writeMock,
          close: closeMock,
        },
      },
    };

    vi.spyOn(document, 'getElementById').mockReturnValue(null);
    vi.spyOn(document, 'createElement').mockReturnValue(mockIframe);
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => mockIframe);

    printPaymentReceipt({
      amount: 4999,
      planName: 'Starter License',
      transactionRef: 'ref_123',
    });

    expect(openMock).toHaveBeenCalled();
    expect(writeMock).toHaveBeenCalled();
    expect(closeMock).toHaveBeenCalled();
    const injectedHtml = writeMock.mock.calls[0][0];
    expect(injectedHtml).toContain('Starter License');
  });
});
