import { AlertTriangle, CheckCircle2, CreditCard, History, Loader2, ShieldCheck } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import api from '../../../services/api';
import { authStore } from '../../../services/api';
import { gatewayErrorMessage } from '../../../utils/razorpayCheckout';
import { SectionCard, formatTime } from '../../paymentgateway/GatewayConfigPanel';
import { money } from '../../paymentgateway/PaymentTransactionsTable';
import { PAYMENT_NOT_COMPLETED, buyPlan, payPlatformSubscription } from '../../../services/platformSubscriptionService';
import PageSectionHeader from '../../common/PageSectionHeader';
import SubscriptionCouponBox, { estimateDiscountForPrice, isCouponValidForPlan } from '../../subscription/SubscriptionCouponBox';

export { payPlatformSubscription };

/** /super-admin/subscription/billing */
export default function PlatformSubscriptionBillingView() {
  const [status, setStatus] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [plans, setPlans] = useState([]);
  const [history, setHistory] = useState(null);
  const [cycle, setCycle] = useState('MONTHLY');
  const [couponState, setCouponState] = useState({ code: null, quote: null, planIds: null, error: null, rawCode: '' });
  const [payingPlan, setPayingPlan] = useState(null);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [st, sub, pl, hi] = await Promise.allSettled([
      api.paymentGateway.platform.status(),
      api.super.account.subscription.get(),
      api.subscriptions.listPlans(),
      api.paymentGateway.platform.history(0, 20),
    ]);
    if (st.status === 'fulfilled') setStatus(st.value);
    if (sub.status === 'fulfilled') setSubscription(sub.value);
    if (pl.status === 'fulfilled' && Array.isArray(pl.value)) {
      setPlans(pl.value.filter((p) => p.code !== 'free_trial_7d' && (Number(p.priceMonthly) > 0 || Number(p.priceYearly) > 0)));
    }
    if (hi.status === 'fulfilled') setHistory(hi.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pay = async (plan) => {
    if (payingPlan) return; // one checkout at a time
    if (couponState.error) {
      setNotice({ kind: 'error', text: couponState.error });
      return;
    }
    setPayingPlan(plan.id);
    setNotice(null);
    try {
      const user = authStore.getUser?.() || {};
      const effectiveCoupon = (couponState.code || couponState.rawCode || '').trim() || undefined;
      const res = await buyPlan({
        planId: plan.id,
        cycle,
        couponCode: effectiveCoupon,
        prefill: { name: user.name, email: user.email, contact: user.phone },
      });
      if (!res) {
        setNotice({ kind: 'error', text: `${PAYMENT_NOT_COMPLETED} You can try again.` });
        await load();
        return;
      }
      const ok = res?.status === 'SUCCESS';
      setNotice({ kind: ok ? 'ok' : 'info', text: ok && res?.validUntil ? `Payment successful. Your subscription is active until ${res.validUntil}.` : res?.message || (ok ? 'Subscription active.' : 'Payment is being confirmed.') });
      await load();
    } catch (err) {
      if (!err?.dismissed) setNotice({ kind: 'error', text: gatewayErrorMessage(err, 'Payment failed. You have not been charged twice; try again.') });
    } finally {
      setPayingPlan(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-xs text-slate-500 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading billing…
      </div>
    );
  }

  return (
    <div className="w-full min-h-full space-y-6 font-sans" data-testid="platform-subscription-billing">
      <PageSectionHeader
        icon={CreditCard}
        title="Taxzilla Subscription"
        description="Paid to Taxzilla. This is separate from the Razorpay account your firms use to collect invoice payments."
        actions={<>
        {subscription && (
          <div className="text-xs text-right">
            <p className="font-bold text-slate-900">{subscription.planName}</p>
            <p className="text-slate-500">
              {subscription.isExpired ? 'Expired' : `Valid until ${subscription.validUntil || '—'}`} · {subscription.billingCycle}
            </p>
          </div>
        )}
        </>}
      />

      {status && !status.available && (
        <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-xl text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {status.message || 'Online payment is not available right now.'}
        </div>
      )}
      {status?.available && status.environment === 'TEST' && (
        <p className="text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-xl p-3">Test mode: no real money is charged.</p>
      )}
      {notice && (
        <div
          role="status"
          className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
            notice.kind === 'ok' ? 'bg-[#85C041]/10 border-[#85C041]/30 text-[#4f7a1f]' : notice.kind === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-sky-50 border-sky-200 text-sky-800'
          }`}
        >
          {notice.kind === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {notice.text}
        </div>
      )}

      <SectionCard
        icon={CreditCard}
        title="Plans"
        subtitle="Renewal is manual: pay before or after expiry; paid days are added to your current validity."
        right={
          <div className="inline-flex rounded-xl border border-slate-200 p-0.5">
            {['MONTHLY', 'YEARLY'].map((c) => (
              <button key={c} type="button" onClick={() => setCycle(c)} className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${cycle === c ? 'bg-[#753C8D] text-white' : 'text-slate-600'}`}>
                {c === 'MONTHLY' ? 'Monthly' : 'Yearly'}
              </button>
            ))}
          </div>
        }
      >
        <SubscriptionCouponBox
          plans={plans}
          cycle={cycle}
          resetKey={0}
          onCouponChange={setCouponState}
        />
        {plans.length === 0 ? (
          <p className="text-slate-500">No plans are available.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {plans.map((plan) => {
              const price = cycle === 'YEARLY' ? plan.priceYearly : plan.priceMonthly;
              const couponApplies = isCouponValidForPlan(plan.id, couponState);
              const pricing = couponApplies ? estimateDiscountForPrice(price, couponState.quote) : null;
              const finalPrice = pricing ? pricing.finalAmount : price;
              return (
                <div key={plan.id} className={`rounded-2xl border p-4 space-y-2 ${plan.isHighlighted ? 'border-[#753C8D]' : 'border-slate-200'}`}>
                  <p className="font-bold text-slate-900">{plan.name}</p>
                  <p className="text-slate-500">{plan.description}</p>
                  <div>
                    {pricing && pricing.discountAmount > 0 && (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="line-through text-slate-400 font-mono">{money(price)}</span>
                        <span className="text-emerald-700 font-bold">-{money(pricing.discountAmount)} ({couponState.quote?.couponCode})</span>
                      </div>
                    )}
                    <p className="text-lg font-black text-slate-900">
                      {money(finalPrice)} <span className="text-xs font-semibold text-slate-500">/ {cycle === 'YEARLY' ? 'year' : 'month'} incl. GST</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => pay(plan)}
                    disabled={Boolean(payingPlan) || !status?.available || !(Number(price) > 0)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] disabled:bg-slate-300 text-white font-bold cursor-pointer disabled:cursor-not-allowed"
                  >
                    {payingPlan === plan.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}{' '}
                    {pricing && pricing.finalAmount === 0 ? 'Activate with Coupon (₹0)' : 'Pay with Razorpay'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard icon={History} title="Payment history">
        {!history?.content?.length ? (
          <p className="text-slate-500">No subscription payments yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="py-2 pr-3 font-semibold">Cycle</th>
                  <th className="py-2 pr-3 font-semibold text-right">Amount</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 font-semibold">Razorpay payment</th>
                </tr>
              </thead>
              <tbody>
                {history.content.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3">{formatTime(p.paidAt || p.createdAt)}</td>
                    <td className="py-2 pr-3">{p.billingCycle}</td>
                    <td className="py-2 pr-3 text-right font-semibold">{money(p.amount)}</td>
                    <td className="py-2 pr-3">{p.status}{p.failureReason ? ` · ${p.failureReason}` : ''}</td>
                    <td className="py-2 pr-3 font-mono">{p.gatewayPaymentId || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
