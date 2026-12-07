import { env } from '../config/env';

// Razorpay Checkout loader and opener.
// The browser only ever receives an order id and the public key id; it never sees a key secret. The result of
// Checkout is a *claim* that must be verified by the backend (signature + Razorpay API) before anything is marked paid.

const CHECKOUT_SRC = env.razorpayCheckoutUrl;
let loading = null;

/** Loads checkout.js once; resolves to window.Razorpay or rejects if it cannot be loaded (offline, blocked). */
export function loadRazorpayCheckout() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Razorpay Checkout needs a browser'));
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay Checkout did not initialise')));
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('Could not load Razorpay Checkout. Check your connection or ad blocker and try again.'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Opens Checkout for a server-created order.
 * Resolves with { razorpayOrderId, razorpayPaymentId, razorpaySignature } on success,
 * rejects with { dismissed: true } if the customer closes it, or with the Razorpay error on failure.
 */
export async function openRazorpayCheckout({ keyId, orderId, amountPaise, currency = 'INR', name, description, prefill, notes }) {
  if (!keyId || !orderId) throw new Error('The payment order is incomplete. Please try again.');
  const Razorpay = await loadRazorpayCheckout();
  return new Promise((resolve, reject) => {
    const rzp = new Razorpay({
      key: keyId,
      order_id: orderId,
      amount: amountPaise,
      currency,
      name: name || 'Taxzilla',
      description: description || '',
      prefill: {
        name: prefill?.name || undefined,
        email: prefill?.email || undefined,
        contact: prefill?.contact || undefined,
      },
      notes: notes || {},
      theme: { color: '#753C8D' },
      handler: (response) =>
        resolve({
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        }),
      modal: { ondismiss: () => reject(Object.assign(new Error('Payment window closed'), { dismissed: true })) },
    });
    rzp.on('payment.failed', (resp) => {
      reject(Object.assign(new Error(resp?.error?.description || 'Payment failed'), { failed: true }));
    });
    rzp.open();
  });
}

/** Idempotency key for one user action (double clicks reuse it, a new action gets a new one). */
export function newIdempotencyKey(prefix = 'tz') {
  const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${id}`;
}

/** Readable message from an api.js error (message may start with a machine code, e.g. "INVALID_SIGNATURE: ..."). */
export function gatewayErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const raw = err?.message || err?.data?.message || fallback;
  return String(raw).replace(/^[A-Z_]{3,}:\s*/, '');
}
