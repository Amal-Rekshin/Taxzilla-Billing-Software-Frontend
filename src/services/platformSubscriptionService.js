import api from './api';
import { openRazorpayCheckout } from '../utils/razorpayCheckout';

/**
 * Buys or renews the Super Admin's Taxzilla subscription on Taxzilla's own Razorpay account:
 * server order (price computed on the server) → Razorpay Checkout → server verification (signature + Razorpay API).
 * Resolves with the verification result; throws on failure. `{ dismissed: true }` errors mean the user closed Checkout.
 */
export async function payPlatformSubscription({ planId, cycle, couponCode, prefill }) {
  const order = await api.paymentGateway.platform.createOrder({ planId, cycle, couponCode: couponCode || undefined });
  if (order.completed) return { status: 'SUCCESS', message: 'Activated with your coupon.' };
  const result = await openRazorpayCheckout({
    keyId: order.keyId,
    orderId: order.razorpayOrderId,
    amountPaise: order.amountPaise,
    currency: order.currency,
    name: 'Taxzilla',
    description: `${order.planName} (${order.cycle === 'YEARLY' ? 'Yearly' : 'Monthly'})`,
    prefill,
  });
  return api.paymentGateway.platform.verify(result);
}

export default payPlatformSubscription;

export const PAYMENT_NOT_COMPLETED = 'Payment was not completed. Your subscription has not been changed.';

/** App-wide toast (NotificationContext listens for this event). */
export function notifySubscription(message, type = 'info', title = null) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('taxzilla:toast', { detail: { message, type, title } }));
  }
}

/**
 * The Super Admin plan purchase / renewal used by every subscription screen: Razorpay Checkout on Taxzilla's platform
 * account, then server verification. The subscription changes only after the server has verified the payment.
 * Resolves with the verification result on success (or a pending confirmation); resolves with null when the payment
 * was not completed (closed, failed, or not verifiable): the user is told that nothing changed and can try again.
 * Other errors (for example the platform gateway not configured) are thrown for the screen to show.
 */
export async function buyPlan({ planId, cycle, couponCode, prefill }) {
  let result;
  try {
    result = await payPlatformSubscription({ planId, cycle, couponCode, prefill });
  } catch (err) {
    const notCompleted = err?.dismissed || err?.failed
      || ['INVALID_SIGNATURE', 'PAYMENT_MISMATCH', 'PAYMENT_ORDER_MISMATCH'].includes(err?.code);
    if (notCompleted) {
      notifySubscription(`${PAYMENT_NOT_COMPLETED} You can try again.`, 'error', 'Payment not completed');
      return null;
    }
    throw err;
  }
  if (result?.status === 'SUCCESS') {
    notifySubscription(
      result.validUntil ? `Payment successful. Your subscription is active until ${result.validUntil}.` : (result.message || 'Payment successful. Your subscription is active.'),
      'success',
      'Subscription updated'
    );
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('taxzilla_auth_changed'));
    return result;
  }
  if (result?.status === 'PENDING') {
    notifySubscription(result.message || 'Payment received. Confirmation from Razorpay is pending; your subscription updates automatically.', 'info', 'Payment pending');
    return result;
  }
  notifySubscription(`${PAYMENT_NOT_COMPLETED} You can try again.`, 'error', 'Payment not completed');
  return null;
}
