import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Minimal DOM helpers (the project renders with react-dom/client + act, no testing-library).
const mounted = [];
function render(el) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(el));
  const handle = { container, unmount: () => act(() => root.unmount()) };
  mounted.push(handle);
  return handle;
}
const byTestId = (id) => document.querySelector(`[data-testid="${id}"]`);
const click = (el) => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
function type(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function waitFor(assertion, timeout = 2000) {
  const start = Date.now();
  for (;;) {
    try {
      assertion();
      return;
    } catch (e) {
      if (Date.now() - start > timeout) throw e;
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });
    }
  }
}
const screen = {
  getByTestId: (id) => {
    const el = byTestId(id);
    if (!el) throw new Error(`No element with data-testid=${id}`);
    return el;
  },
  findByText: async (text) => {
    let found;
    await waitFor(() => {
      found = Array.from(document.querySelectorAll('body *')).find((n) => n.children.length === 0 && n.textContent === text);
      if (!found) throw new Error(`Text not found: ${text}`);
    });
    return found;
  },
  findButton: async (re) => {
    let found;
    await waitFor(() => {
      found = Array.from(document.querySelectorAll('button')).find((b) => re.test(b.textContent));
      if (!found) throw new Error(`Button not found: ${re}`);
    });
    return found;
  },
};
const fireEvent = { click, change: (input, { target }) => type(input, target.value) };

vi.mock('../services/api', () => {
  const api = {
    paymentGateway: {
      invoiceQr: { get: vi.fn(), generate: vi.fn(), check: vi.fn(), image: vi.fn() },
      platform: { createOrder: vi.fn(), verify: vi.fn() },
      superAdmin: { save: vi.fn() },
      owner: {
        get: vi.fn(), save: vi.fn(), test: vi.fn(), enable: vi.fn(), disable: vi.fn(), audit: vi.fn(), reseal: vi.fn(),
      },
    },
    subscriptions: { listPlans: vi.fn(), verifyPayment: vi.fn() },
  };
  return { default: api, authStore: { getUser: () => ({ name: 'SA', email: 'sa@x.in' }) } };
});

import api from '../services/api';
import GatewayConfigPanel, { GatewayStatusBadge } from '../components/paymentgateway/GatewayConfigPanel';
import InvoicePaymentQrPanel from '../components/paymentgateway/InvoicePaymentQrPanel';
import PurchaseRequiredScreen from '../components/subscription/PurchaseRequiredScreen';
import OwnerPlatformPaymentGatewayView from '../components/views/owner/OwnerPlatformPaymentGatewayView';
import { gatewayErrorMessage } from '../utils/razorpayCheckout';

const view = (overrides = {}) => ({
  encryptionReady: true,
  activeEnvironment: null,
  test: {
    id: 't1', environment: 'TEST', status: 'PENDING_VERIFICATION', keyIdMasked: 'rzp_test_••••AB12',
    keySecretSaved: true, webhookSecretSaved: false, webhookUrlIssued: true, active: false, verified: false,
  },
  live: { id: null, environment: 'LIVE', status: 'NOT_CONFIGURED' },
  ...overrides,
});

/** Fake Razorpay Checkout: immediately "pays" (or closes) when opened. */
function installCheckout(behaviour = 'pay') {
  window.Razorpay = vi.fn(function Razorpay(options) {
    this.on = vi.fn();
    this.open = () => {
      if (behaviour === 'pay') {
        options.handler({ razorpay_order_id: options.order_id, razorpay_payment_id: 'pay_123', razorpay_signature: 'sig' });
      } else {
        options.modal.ondismiss();
      }
    };
    window.__lastCheckoutOptions = options;
  });
}

afterEach(() => {
  while (mounted.length) mounted.pop().unmount();
  document.body.innerHTML = '';
  delete window.Razorpay;
  delete window.__lastCheckoutOptions;
  vi.clearAllMocks();
});

describe('Gateway status', () => {
  it('shows saved-but-untested credentials as Pending Verification, never Connected', () => {
    render(<GatewayStatusBadge status="PENDING_VERIFICATION" />);
    expect(screen.getByTestId('gateway-status').textContent).toBe('Pending Verification');
  });

  it('maps every server status to a label', () => {
    for (const [status, label] of [
      ['NOT_CONFIGURED', 'Not Configured'], ['CONFIGURATION_INCOMPLETE', 'Configuration Incomplete'], ['CONNECTED', 'Connected'],
      ['ACTIVE', 'Active'], ['DISABLED', 'Disabled'], ['VERIFICATION_FAILED', 'Verification Failed'],
      ['CREDENTIALS_EXPIRED', 'Credentials Expired'], ['WEBHOOK_NOT_CONFIGURED', 'Webhook Not Configured'],
    ]) {
      const { unmount } = render(<GatewayStatusBadge status={status} />);
      expect(screen.getByTestId('gateway-status').textContent).toContain(label);
      unmount();
    }
  });
});

describe('GatewayConfigPanel', () => {
  let actions;
  beforeEach(() => {
    actions = {
      save: vi.fn().mockResolvedValue({ message: 'Saved.', webhookUrl: 'https://api.x/api/webhooks/razorpay/business/TOKEN123' }),
      test: vi.fn().mockResolvedValue({ success: true, message: 'Connected' }),
      enable: vi.fn().mockResolvedValue({}),
      disable: vi.fn().mockResolvedValue({}),
    };
  });

  it('never pre-fills secrets, sends only typed values, clears them after saving and shows the webhook URL once', async () => {
    render(<GatewayConfigPanel view={view()} actions={actions} onChanged={vi.fn()} />);
    const card = screen.getByTestId('gateway-env-TEST');
    const [keyInput, secretInput, webhookInput] = card.querySelectorAll('input:not([type="checkbox"])');
    expect(secretInput.type).toBe('password');
    expect(secretInput.value).toBe('');
    expect(webhookInput.value).toBe('');

    fireEvent.change(secretInput, { target: { value: 'new_secret_value' } });
    fireEvent.change(webhookInput, { target: { value: 'whsec_value_1' } });
    fireEvent.click(card.querySelector('button[type="submit"]'));

    await waitFor(() => expect(actions.save).toHaveBeenCalledTimes(1));
    expect(actions.save).toHaveBeenCalledWith({ environment: 'TEST', regenerateWebhookUrl: false, keySecret: 'new_secret_value', webhookSecret: 'whsec_value_1' });
    await waitFor(() => expect(secretInput.value).toBe(''));
    expect(webhookInput.value).toBe('');
    expect(keyInput.value).toBe('');
    expect(await screen.findByText('https://api.x/api/webhooks/razorpay/business/TOKEN123')).toBeTruthy();
  });

  it('requires explicit confirmation before enabling LIVE', async () => {
    const live = { id: 'l1', environment: 'LIVE', status: 'CONNECTED', keySecretSaved: true, active: false, verified: true };
    render(<GatewayConfigPanel view={view({ live })} actions={actions} onChanged={vi.fn()} />);
    const card = screen.getByTestId('gateway-env-LIVE');
    const enable = Array.from(card.querySelectorAll('button')).find((b) => b.textContent.includes('Enable'));

    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    fireEvent.click(enable);
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(actions.enable).not.toHaveBeenCalled();
    await waitFor(() => expect(enable.disabled).toBe(false)); // busy guard released

    confirm.mockReturnValueOnce(true);
    fireEvent.click(enable);
    await waitFor(() => expect(actions.enable).toHaveBeenCalledWith('LIVE', true));
    confirm.mockRestore();
  });

  it('is read-only when the firm may not override the gateway', () => {
    render(<GatewayConfigPanel view={view()} readOnly actions={actions} />);
    expect(screen.getByTestId('gateway-env-TEST').querySelector('input')).toBeNull();
  });

  it('provides a toggle to switch between Test and Live credential values', async () => {
    render(<GatewayConfigPanel view={view()} actions={actions} onChanged={vi.fn()} />);
    const panel = screen.getByTestId('gateway-config-panel');
    expect(panel).toBeTruthy();

    const testCard = screen.getByTestId('gateway-env-TEST').parentElement;
    const liveCard = screen.getByTestId('gateway-env-LIVE').parentElement;

    // Initially Test credentials are visible, Live credentials hidden
    expect(testCard.className).toContain('block');
    expect(liveCard.className).toContain('hidden');

    // Toggle switch flips to Live credentials
    const toggleSwitch = panel.querySelector('button[role="switch"]');
    expect(toggleSwitch).toBeTruthy();
    fireEvent.click(toggleSwitch);

    await waitFor(() => {
      expect(testCard.className).toContain('hidden');
      expect(liveCard.className).toContain('block');
    });

    // Clicking Test credentials tab flips back
    const testTab = Array.from(panel.querySelectorAll('button[role="tab"]')).find((b) => b.textContent.includes('Test credentials'));
    expect(testTab).toBeTruthy();
    fireEvent.click(testTab);

    await waitFor(() => {
      expect(testCard.className).toContain('block');
      expect(liveCard.className).toContain('hidden');
    });
  });
});

describe('OwnerPlatformPaymentGatewayView (/owner/payment-gateway)', () => {
  const owner = () => api.paymentGateway.owner;
  beforeEach(() => {
    owner().get.mockResolvedValue({ ...view(), overallStatus: 'PENDING_VERIFICATION' });
    owner().audit.mockResolvedValue({ content: [] });
    owner().save.mockResolvedValue({ message: 'Saved.', webhookUrl: 'https://api.x/api/webhooks/razorpay/platform/PTOKEN' });
  });

  it('loads the platform account through the Owner API and saves only to the Owner endpoint', async () => {
    render(<OwnerPlatformPaymentGatewayView />);
    await waitFor(() => expect(screen.getByTestId('owner-platform-gateway')).toBeTruthy());
    expect(document.querySelectorAll('[data-testid="page-section-header"]')).toHaveLength(1);
    expect(document.body.textContent).not.toContain('Payment Gateway Credentials');
    expect(owner().get).toHaveBeenCalledTimes(1);
    expect(owner().audit).toHaveBeenCalledWith(0, 20);

    const card = screen.getByTestId('gateway-env-TEST');
    const [, secretInput, webhookInput] = card.querySelectorAll('input:not([type="checkbox"])');
    expect(secretInput.value).toBe(''); // write-only: never pre-filled
    fireEvent.change(secretInput, { target: { value: 'platform_secret' } });
    fireEvent.change(webhookInput, { target: { value: 'whsec_platform' } });
    fireEvent.click(card.querySelector('button[type="submit"]'));

    await waitFor(() => expect(owner().save).toHaveBeenCalledTimes(1));
    expect(owner().save).toHaveBeenCalledWith(expect.objectContaining({ environment: 'TEST', keySecret: 'platform_secret', webhookSecret: 'whsec_platform' }));
    expect(api.paymentGateway.superAdmin.save).not.toHaveBeenCalled();
    expect(await screen.findByText('https://api.x/api/webhooks/razorpay/platform/PTOKEN')).toBeTruthy();
  });

  it('re-seals secrets only after confirmation and shows load errors', async () => {
    owner().reseal.mockResolvedValue({ resealed: 2 });
    render(<OwnerPlatformPaymentGatewayView />);
    const btn = await screen.findButton(/Re-seal all gateway secrets/);

    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    fireEvent.click(btn);
    expect(owner().reseal).not.toHaveBeenCalled();
    confirm.mockReturnValueOnce(true);
    fireEvent.click(btn);
    expect(await screen.findByText('2 configuration(s) moved to the active key.')).toBeTruthy();
    confirm.mockRestore();
  });

  it('shows an error instead of the form when the Owner API refuses', async () => {
    owner().get.mockRejectedValue(Object.assign(new Error('Forbidden'), { status: 403 }));
    render(<OwnerPlatformPaymentGatewayView />);
    await waitFor(() => expect(document.querySelector('[role="alert"]')).toBeTruthy());
    expect(document.querySelector('[data-testid="gateway-env-TEST"]')).toBeNull();
  });
});

describe('InvoicePaymentQrPanel', () => {
  const invoice = { id: '11111111-2222-3333-4444-555555555555' };
  const qr = (over = {}) => ({
    id: 'o1', reference: 'TZP-261128-ABCDEFGHJK', razorpayQrCodeId: 'qr_1', status: 'ACTIVE', amount: 1180, currency: 'INR',
    environment: 'TEST', stale: false, imageAvailable: true, expiresAt: null, ...over,
  });
  const viewOf = (over = {}) => ({ available: true, invoiceId: invoice.id, invoiceBalance: 1180, invoiceStatus: 'UNPAID', qr: null, payments: [], ...over });

  it('tells Admins and Users that online payment is not available when their Super Admin has not configured it', async () => {
    api.paymentGateway.invoiceQr.get.mockResolvedValue(viewOf({
      available: false, unavailableCode: 'GATEWAY_NOT_CONFIGURED', message: 'Online payment is not available yet. Please contact your administrator.',
    }));
    render(<InvoicePaymentQrPanel invoice={invoice} />);
    await screen.findByText('Online payment is not available yet. Please contact your administrator.');
    expect(Array.from(document.querySelectorAll('button')).some((b) => /Generate/.test(b.textContent))).toBe(false);
  });

  it('generates the QR on the server (no amount or account sent) and hands its image to preview/print', async () => {
    api.paymentGateway.invoiceQr.get.mockResolvedValue(viewOf());
    api.paymentGateway.invoiceQr.generate.mockResolvedValue(viewOf({ qr: qr() }));
    api.paymentGateway.invoiceQr.image.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
    const onQrImage = vi.fn();
    render(<InvoicePaymentQrPanel invoice={invoice} onQrImage={onQrImage} />);
    fireEvent.click(await screen.findButton(/Generate payment QR/));
    await waitFor(() => expect(onQrImage).toHaveBeenCalledWith(expect.stringMatching(/^data:image\/png/), 1180));
    expect(api.paymentGateway.invoiceQr.generate).toHaveBeenCalledWith(invoice.id);
    expect(api.paymentGateway.invoiceQr.generate.mock.calls[0]).toHaveLength(1);
    await waitFor(() => expect(document.querySelector('img[alt^="Payment QR"]')).not.toBeNull());
    expect(document.body.textContent).toContain('Scan to pay ₹1,180.00');
    expect(document.body.textContent).toContain('Test mode');
  });

  it('offers a new QR for the current balance after a partial payment, and does not print the outdated one', async () => {
    api.paymentGateway.invoiceQr.get.mockResolvedValue(viewOf({ invoiceBalance: 600, qr: qr({ stale: true }) }));
    const onQrImage = vi.fn();
    render(<InvoicePaymentQrPanel invoice={invoice} onQrImage={onQrImage} />);
    await screen.findButton(/Generate QR for ₹600.00/);
    expect(api.paymentGateway.invoiceQr.image).not.toHaveBeenCalled();
    expect(onQrImage).toHaveBeenCalledWith(null, null);
  });

  it('reports a payment only when the server says the QR is paid', async () => {
    api.paymentGateway.invoiceQr.get.mockResolvedValue(viewOf({ qr: qr() }));
    api.paymentGateway.invoiceQr.image.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
    api.paymentGateway.invoiceQr.check.mockResolvedValue(viewOf({ invoiceBalance: 0, qr: qr({ status: 'PAID' }) }));
    const onPaid = vi.fn();
    render(<InvoicePaymentQrPanel invoice={invoice} onPaid={onPaid} onMessage={vi.fn()} />);
    expect(onPaid).not.toHaveBeenCalled();
    fireEvent.click(await screen.findButton(/Check payment status/));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(api.paymentGateway.invoiceQr.check).toHaveBeenCalledWith(invoice.id);
  });

  it('is hidden for invoices that are not saved on the server yet', () => {
    const { container } = render(<InvoicePaymentQrPanel invoice={{ id: 'local-123' }} />);
    expect(container.innerHTML).toBe('');
    expect(api.paymentGateway.invoiceQr.get).not.toHaveBeenCalled();
  });
});

describe('PurchaseRequiredScreen', () => {
  it('pays through a server order + Razorpay + server verification (no client-made payment ids)', async () => {
    installCheckout('pay');
    api.subscriptions.listPlans.mockResolvedValue([{ id: 'plan1', code: 'pro', name: 'Pro', priceMonthly: 1499, priceYearly: 14999 }]);
    api.paymentGateway.platform.createOrder.mockResolvedValue({
      razorpayOrderId: 'order_p', keyId: 'rzp_test_TZX', amountPaise: 149900, currency: 'INR', planName: 'Pro', cycle: 'MONTHLY', completed: false,
    });
    api.paymentGateway.platform.verify.mockResolvedValue({ status: 'SUCCESS' });
    const onActivated = vi.fn();
    render(<PurchaseRequiredScreen user={{ name: 'SA' }} onActivated={onActivated} onLogout={vi.fn()} />);

    const pay = await screen.findButton(/Pay with Razorpay/);
    fireEvent.click(pay);
    await waitFor(() => expect(onActivated).toHaveBeenCalled());
    expect(api.paymentGateway.platform.createOrder).toHaveBeenCalledWith({ planId: 'plan1', cycle: 'MONTHLY', couponCode: undefined });
    expect(api.paymentGateway.platform.verify).toHaveBeenCalledWith({ razorpayOrderId: 'order_p', razorpayPaymentId: 'pay_123', razorpaySignature: 'sig' });
    expect(api.subscriptions.verifyPayment).not.toHaveBeenCalled();
  });

  it('closing Checkout changes nothing and says so', async () => {
    installCheckout('close');
    api.subscriptions.listPlans.mockResolvedValue([{ id: 'plan1', code: 'pro', name: 'Pro', priceMonthly: 1499, priceYearly: 14999 }]);
    api.paymentGateway.platform.createOrder.mockResolvedValue({
      razorpayOrderId: 'order_p', keyId: 'rzp_test_TZX', amountPaise: 149900, currency: 'INR', planName: 'Pro', cycle: 'MONTHLY', completed: false,
    });
    const onActivated = vi.fn();
    render(<PurchaseRequiredScreen user={{ name: 'SA' }} onActivated={onActivated} onLogout={vi.fn()} />);
    fireEvent.click(await screen.findButton(/Pay with Razorpay/));
    await waitFor(() => expect(document.body.textContent).toContain('Payment was not completed. Your subscription has not been changed.'));
    expect(api.paymentGateway.platform.verify).not.toHaveBeenCalled();
    expect(onActivated).not.toHaveBeenCalled();
  });
});

describe('gatewayErrorMessage', () => {
  it('strips the machine code from server messages', () => {
    expect(gatewayErrorMessage(new Error('OVER_REFUND: At most ₹700.00 can still be refunded'))).toBe('At most ₹700.00 can still be refunded');
    expect(gatewayErrorMessage(null, 'fallback')).toBe('fallback');
  });
});
