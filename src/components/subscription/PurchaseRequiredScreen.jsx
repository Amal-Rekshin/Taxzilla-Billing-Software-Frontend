import React, { useEffect, useState } from 'react';
import { Check, CreditCard, Headphones, Lock, LogOut, ShieldCheck, Sparkles } from 'lucide-react';
import api, { authStore } from '../../services/api';
import { gatewayErrorMessage } from '../../utils/razorpayCheckout';
import { PAYMENT_NOT_COMPLETED, buyPlan } from '../../services/platformSubscriptionService';
import SubscriptionCouponBox, { estimateDiscountForPrice, isCouponValidForPlan } from './SubscriptionCouponBox';

/**
 * Dedicated landing screen for Super Admins created without a 7-day free trial (PURCHASE_REQUIRED / BILLING_ONLY).
 * Monthly/yearly plan selection and Razorpay Checkout on Taxzilla's platform account; the server verifies the payment
 * before access is restored. Renewal is manual (automatic renewal is not available yet).
 */
export default function PurchaseRequiredScreen({
  user,
  onOpenFullBilling,
  onActivated,
  onLogout,
}) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [billingCycle, setBillingCycle] = useState('MONTHLY'); // MONTHLY | YEARLY
  const [couponState, setCouponState] = useState({ code: null, quote: null, planIds: null, error: null, rawCode: '' });
  const [processingPlanId, setProcessingPlanId] = useState(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const list = await api.subscriptions?.listPlans?.();
        if (active && Array.isArray(list)) {
          setPlans(list.filter((p) => p.code !== 'free_trial_7d' && (Number(p.priceMonthly) > 0 || Number(p.priceYearly) > 0)));
        }
      } catch (err) {
        if (active) setError(err?.message || 'Unable to load subscription plans.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleCheckout = async (plan) => {
    setError('');
    setSuccessMsg('');
    if (couponState.error) {
      setError(couponState.error);
      return;
    }
    setProcessingPlanId(plan.id);
    try {
      const u = authStore.getUser?.() || user || {};
      const effectiveCoupon = (couponState.code || couponState.rawCode || '').trim() || undefined;
      const res = await buyPlan({
        planId: plan.id,
        cycle: billingCycle,
        couponCode: effectiveCoupon,
        prefill: { name: u.name, email: u.email, contact: u.phone },
      });
      if (!res) {
        setError(`${PAYMENT_NOT_COMPLETED} Choose a plan to try again.`);
        return;
      }
      if (res?.status !== 'SUCCESS') {
        setSuccessMsg(res?.message || 'Payment received. Your workspace unlocks as soon as Razorpay confirms it.');
        return;
      }
      setSuccessMsg('Payment verified! Activating your Taxzilla workspace...');
      window.dispatchEvent(new CustomEvent('taxzilla:subscription_activated', { detail: { planId: plan.id } }));
      if (typeof onActivated === 'function') {
        onActivated();
      }
    } catch (err) {
      if (err?.dismissed) return;
      setError(gatewayErrorMessage(err, 'Payment failed. Please try again or open Plans & Subscription.'));
    } finally {
      setProcessingPlanId(null);
    }
  };

  return (
    <div data-testid="purchase-required-screen" className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#753C8D] text-white flex items-center justify-center font-black text-base shadow-xs">
            T
          </div>
          <div>
            <div className="font-black text-slate-900 text-sm tracking-tight">Taxzilla Billing &amp; Accounting</div>
            <div className="text-[11px] text-slate-500">Account Activation &amp; Subscription Gate</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <div className="text-xs font-bold text-slate-800">{user?.name || 'Super Admin'}</div>
            <div className="text-[11px] text-slate-500">{user?.email}</div>
          </div>
          {typeof onOpenFullBilling === 'function' && (
            <button
              type="button"
              onClick={onOpenFullBilling}
              className="px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50 text-[#753C8D] text-xs font-bold hover:bg-purple-100 cursor-pointer"
            >
              Plans &amp; Subscription
            </button>
          )}
          {typeof onLogout === 'function' && (
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8 space-y-6">
        {/* Activation Banner */}
        <div className="bg-white rounded-2xl border border-purple-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-50 text-[#753C8D] border border-purple-200">
              <Lock className="w-3.5 h-3.5" />
              Purchase Required to Activate Workspace
            </span>
            <h1 className="text-xl font-black text-slate-900">
              Activate Your Taxzilla Super Admin Subscription
            </h1>
            <p className="text-xs text-slate-600 max-w-2xl">
              Your account was provisioned without a 7-day free trial. Select a plan below and complete Razorpay checkout to unlock firms, invoicing, inventory, GST reports, and team management.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            {/* Monthly / Yearly Toggle */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setBillingCycle('MONTHLY')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  billingCycle === 'MONTHLY' ? 'bg-[#753C8D] text-white shadow-2xs' : 'text-slate-600'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('YEARLY')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  billingCycle === 'YEARLY' ? 'bg-[#753C8D] text-white shadow-2xs' : 'text-slate-600'
                }`}
              >
                Yearly
              </button>
            </div>

            <span className="text-xs font-semibold text-slate-500 self-center">Manual renewal: pay again before your plan ends to extend it.</span>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
            {successMsg}
          </div>
        )}

        {!loading && plans.length > 0 && (
          <SubscriptionCouponBox
            plans={plans}
            cycle={billingCycle}
            resetKey={0}
            onCouponChange={setCouponState}
            compact
          />
        )}

        {/* Plans Grid */}
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">Loading available Taxzilla plans...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {plans.map((plan) => {
              const price = billingCycle === 'YEARLY' ? plan.priceYearly : plan.priceMonthly;
              const couponApplies = isCouponValidForPlan(plan.id, couponState);
              const pricing = couponApplies ? estimateDiscountForPrice(price, couponState.quote) : null;
              const finalPrice = pricing ? pricing.finalAmount : price;
              return (
                <div
                  key={plan.id}
                  className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-2xs hover:border-[#753C8D]/50 transition"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-black text-slate-900">{plan.name}</h2>
                      <Sparkles className="w-4 h-4 text-[#753C8D]" />
                    </div>
                    <p className="text-xs text-slate-500">{plan.description || 'Complete GST billing, inventory, and accounting suite.'}</p>
                    <div className="pt-2 border-t border-slate-100">
                      {pricing && pricing.discountAmount > 0 && (
                        <div className="flex items-center gap-2 text-xs mb-0.5">
                          <span className="line-through text-slate-400 font-mono">₹{Number(price || 0).toLocaleString('en-IN')}</span>
                          <span className="text-emerald-700 font-bold">
                            -₹{Number(pricing.discountAmount).toLocaleString('en-IN')} ({couponState.quote?.couponCode})
                          </span>
                        </div>
                      )}
                      <div className="text-2xl font-black text-slate-900">
                        ₹{Number(finalPrice || 0).toLocaleString('en-IN')}
                        <span className="text-xs font-semibold text-slate-500">/{billingCycle === 'YEARLY' ? 'year' : 'month'}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">Renewal: Manual</div>
                    </div>
                    <ul className="space-y-1.5 pt-2 text-xs text-slate-700">
                      <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#85C041]" /> Multi-Firm &amp; GST Compliance</li>
                      <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#85C041]" /> Inventory, Banking &amp; Accounting</li>
                      <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#85C041]" /> Instant Backend Entitlement Activation</li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={processingPlanId === plan.id}
                    onClick={() => handleCheckout(plan)}
                    className="mt-6 w-full py-2.5 px-4 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {processingPlanId === plan.id
                        ? 'Verifying Payment...'
                        : pricing && pricing.finalAmount === 0
                          ? 'Activate with Coupon (₹0)'
                          : 'Pay with Razorpay'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Payment Support Info */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#85C041] shrink-0" />
            <span>Payments are verified server-side via Razorpay. Entitlements activate immediately upon confirmation.</span>
          </div>
          <div className="flex items-center gap-2 text-slate-700 font-semibold">
            <Headphones className="w-4 h-4 text-[#753C8D]" />
            <span>Billing Support: billing@taxzilla.in</span>
          </div>
        </div>
      </main>
    </div>
  );
}
