import {
  ArrowRight,
  Building,
  Check,
  CheckCircle,
  CreditCard,
  Download,
  FileText,
  Printer,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Tag,
  Users,
  X,
  Zap
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import api, { authStore } from '../../../services/api';
import { gatewayErrorMessage, openRazorpayCheckout } from '../../../utils/razorpayCheckout';
import { printPaymentReceipt } from '../../../templates/paymentReceiptPrint';
import { isSubDayExpiry, parseExpiryTargetMs } from '../../../utils/expiryCountdown';
import LiveExpiryCountdown from '../../common/LiveExpiryCountdown';
import PageSectionHeader from '../../common/PageSectionHeader';

const DEFAULT_TIERS = [];

// In-Memory Fast SWR Cache for Instant Route Navigation (0ms retrieval)
const BILLING_CACHE = {
  plans: null,
  plansTime: 0,
  subscription: null,
  subTime: 0,
  invoices: null,
  invTime: 0,
};

export default function BillingView() {
  const auth = useAuth() || {};
  const user = auth.user;

  const isSuperAdmin = Boolean(
    auth.isSuperAdmin ||
    authStore.isSuperAdmin?.() ||
    user?.accountType === 'SUPER_ADMIN' ||
    user?.accountType === 'PLATFORM_SUPER_ADMIN' ||
    user?.role === 'SUPER_ADMIN' ||
    user?.role === 'ROLE_SUPER_ADMIN' ||
    user?.email?.toLowerCase().startsWith('superadmin')
  );

  // Billing Cycle Toggle
  const [billingCycle, setBillingCycle] = useState('YEARLY'); // 'MONTHLY' | 'YEARLY'

  // Instant state initialized from cache or defaults
  const [plans, setPlans] = useState(() => BILLING_CACHE.plans || DEFAULT_TIERS);
  const [subscription, setSubscription] = useState(() => (isSuperAdmin ? BILLING_CACHE.subscription : null));
  const [inheritedSub, setInheritedSub] = useState(() => (!isSuperAdmin ? BILLING_CACHE.subscription : null));
  const [invoices, setInvoices] = useState(() => BILLING_CACHE.invoices || []);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isMountedRef = useRef(true);

  // Checkout Modal State
  const [checkoutModal, setCheckoutModal] = useState({
    open: false,
    plan: null,
    planVersionId: null,
    couponCode: '',
    couponResult: null,
    couponError: null,
    validatingCoupon: false,
    processing: false,
    paymentSuccess: null,
    submitError: null,
  });

  const [downloadingId, setDownloadingId] = useState(null);

  // Fast concurrent retrieval for all data points
  const refreshAll = useCallback(async () => {
    if (!isMountedRef.current) return;
    setIsRefreshing(true);
    try {
      const [subPlans, billPlans, masterSub, billingSub, inheritedData, billInvs, subHistory] = await Promise.all([
        api.subscriptions?.listPlans ? api.subscriptions.listPlans().catch(() => []) : [],
        api.billing?.getPlans ? api.billing.getPlans().catch(() => []) : [],
        isSuperAdmin && api.subscriptions?.getMaster ? api.subscriptions.getMaster().catch(() => null) : null,
        isSuperAdmin && api.billing?.getSubscription ? api.billing.getSubscription().catch(() => null) : null,
        !isSuperAdmin && api.subscriptions?.getInherited ? api.subscriptions.getInherited().catch(() => null) : null,
        api.billing?.getInvoices ? api.billing.getInvoices().catch(() => []) : [],
        api.subscriptions?.getHistory ? api.subscriptions.getHistory().catch(() => []) : [],
      ]);

      if (!isMountedRef.current) return;

      // 1. Resolve plans
      const resolvedPlans = (Array.isArray(subPlans) && subPlans.length > 0)
        ? subPlans
        : (Array.isArray(billPlans) && billPlans.length > 0)
        ? billPlans
        : DEFAULT_TIERS;
      const hasExplicitSortOrder = resolvedPlans.some((p) => p.sortOrder != null);
      const sortedPlans = hasExplicitSortOrder
        ? [...resolvedPlans].sort((a, b) => (a.sortOrder != null ? Number(a.sortOrder) : 999999) - (b.sortOrder != null ? Number(b.sortOrder) : 999999))
        : [...resolvedPlans];
      setPlans(sortedPlans);
      BILLING_CACHE.plans = sortedPlans;
      BILLING_CACHE.plansTime = Date.now();

      // 2. Resolve subscription
      if (isSuperAdmin) {
        const activeSub = masterSub || billingSub || null;
        setSubscription(activeSub);
        BILLING_CACHE.subscription = activeSub;
      } else {
        setInheritedSub(inheritedData);
        BILLING_CACHE.subscription = inheritedData;
      }
      BILLING_CACHE.subTime = Date.now();

      // 3. Resolve invoices
      const resolvedInvoices = Array.isArray(billInvs) && billInvs.length > 0
        ? billInvs
        : Array.isArray(subHistory)
        ? subHistory
        : [];
      setInvoices(resolvedInvoices);
      BILLING_CACHE.invoices = resolvedInvoices;
      BILLING_CACHE.invTime = Date.now();
    } catch (err) {
      console.warn('Billing retrieval background sync notice:', err);
    } finally {
      if (isMountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    isMountedRef.current = true;
    // Always trigger background refresh on mount to ensure fresh state
    refreshAll();
    return () => {
      isMountedRef.current = false;
    };
  }, [refreshAll]);

  // Open Checkout Modal for a Plan
  const handleSelectPlan = async (plan) => {
    const pv = plan.latestVersion || plan || {};
    setCheckoutModal({
      open: true,
      plan,
      planVersionId: pv.id,
      couponCode: '',
      couponResult: null,
      couponError: null,
      validatingCoupon: false,
      processing: false,
      paymentSuccess: null,
      submitError: null,
    });

    // Auto calculate initial pricing with no coupon
    try {
      const initialCalc = await api.billing.validateCoupon({
        code: null,
        planId: plan.id,
        planVersionId: pv.id,
        cycle: billingCycle,
      });
      setCheckoutModal((prev) => ({
        ...prev,
        couponResult: initialCalc,
      }));
    } catch (err) {
      // Non-blocking offline calculation
      const rawPrice = billingCycle === 'YEARLY'
        ? (plan.priceYearly ?? pv.priceYearly ?? 0)
        : (plan.priceMonthly ?? pv.priceMonthly ?? 0);
      const basePrice = Number(rawPrice) || 0;
      const gst = Number((basePrice * 0.18).toFixed(2));
      setCheckoutModal((prev) => ({
        ...prev,
        couponResult: {
          basePrice,
          taxableAmount: basePrice,
          cgst: Number((gst / 2).toFixed(2)),
          sgst: Number((gst / 2).toFixed(2)),
          igst: 0,
          totalAmount: Number((basePrice + gst).toFixed(2)),
          discountAmount: 0,
          prorationCredit: 0,
        },
      }));
    }
  };

  // Validate coupon
  const handleApplyCoupon = async (e) => {
    if (e) e.preventDefault();
    if (!checkoutModal.couponCode.trim()) return;

    try {
      setCheckoutModal((prev) => ({ ...prev, validatingCoupon: true, couponError: null }));
      const result = await api.billing.validateCoupon({
        code: checkoutModal.couponCode.trim(),
        planId: checkoutModal.plan.id,
        planVersionId: checkoutModal.planVersionId,
        cycle: billingCycle,
      });
      setCheckoutModal((prev) => ({
        ...prev,
        couponResult: result,
        validatingCoupon: false,
        couponError: null,
      }));
    } catch (err) {
      setCheckoutModal((prev) => ({
        ...prev,
        couponError: err?.response?.data?.message || err?.message || 'Invalid or expired coupon',
        validatingCoupon: false,
      }));
    }
  };

  // Proceed with payment
  const handleProceedPayment = async () => {
    try {
      setCheckoutModal((prev) => ({ ...prev, processing: true, submitError: null }));

      const payload = {
        planId: checkoutModal.plan.id,
        planVersionId: checkoutModal.planVersionId,
        cycle: billingCycle,
        couponCode: checkoutModal.couponCode ? checkoutModal.couponCode.trim() : null,
      };

      const checkoutRes = await api.billing.checkout(payload);

      // If zero-value invoice (100% coupon or trial)
      if (checkoutRes.completed || checkoutRes.zeroAmount || !checkoutRes.keyId) {
        setCheckoutModal((prev) => ({
          ...prev,
          processing: false,
          submitError: null,
          paymentSuccess: {
            paymentId: checkoutRes.paymentId,
            message: 'Your plan has been activated immediately!',
          },
        }));
        refreshAll();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('taxzilla_auth_changed'));
        }
        return;
      }

      // Online Razorpay Checkout on Taxzilla's platform account. Activation happens on the server when Razorpay's
      // signed webhook confirms the capture; the browser callback alone never activates anything.
      try {
        await openRazorpayCheckout({
          keyId: checkoutRes.keyId,
          orderId: checkoutRes.orderId || checkoutRes.gatewayOrderId,
          amountPaise: checkoutRes.amountInPaise,
          currency: checkoutRes.currency || 'INR',
          name: 'Taxzilla',
          description: `Subscription: ${checkoutModal.plan.name} (${billingCycle})`,
          prefill: { name: checkoutRes.customerName, email: checkoutRes.customerEmail, contact: checkoutRes.customerPhone },
        });
        setCheckoutModal((prev) => ({
          ...prev,
          processing: false,
          submitError: null,
          paymentSuccess: {
            paymentId: checkoutRes.paymentId,
            message: 'Payment received. Your plan is activated as soon as Razorpay confirms it (usually within a minute).',
          },
        }));
        refreshAll();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('taxzilla_auth_changed'));
        }
      } catch (checkoutErr) {
        setCheckoutModal((prev) => ({
          ...prev,
          processing: false,
          submitError: checkoutErr?.dismissed ? null : gatewayErrorMessage(checkoutErr, 'Payment failed'),
        }));
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Payment initiation failed';
      setCheckoutModal((prev) => ({ ...prev, processing: false, submitError: msg }));
    }
  };

  const handleDownloadInvoice = async (inv) => {
    try {
      setDownloadingId(inv.id);
      const safeInvNo = inv.invoiceNo || (inv.transactionRef ? `INV-${String(inv.transactionRef).slice(-8).toUpperCase()}` : `INV-${String(inv.id).slice(0, 8).toUpperCase()}`);
      try {
        const blob = await api.billing.downloadInvoicePdf(inv.id);
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `TaxInvoice_${safeInvNo.replace(/[\/\\]/g, '_')}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      } catch (apiErr) {
        console.warn('PDF download fallback to client template:', apiErr);
        // Fallback: print/preview official payment statement & tax receipt
        printPaymentReceipt(inv);
      }
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to download invoice');
    } finally {
      setDownloadingId(null);
    }
  };

  const getPlanDetails = (p) => {
    const code = (p?.code || '').toLowerCase();
    if (code.includes('trial') || code.includes('free')) {
      return {
        icon: ShieldCheck,
        iconBg: 'bg-purple-50 text-[#753C8D] border-purple-100',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        cardBorder: 'border-slate-200/90',
        btnClass: 'bg-slate-900 hover:bg-[#753C8D] text-white',
        isPopular: false,
      };
    }
    if (code.includes('starter') || code.includes('basic')) {
      return {
        icon: Zap,
        iconBg: 'bg-emerald-50 text-[#548021] border-[#85C041]/30',
        badgeClass: 'bg-[#85C041]/15 text-[#548021] border-[#85C041]/30',
        cardBorder: 'border-slate-200/90',
        btnClass: 'bg-slate-900 hover:bg-[#753C8D] text-white',
        isPopular: false,
      };
    }
    // Enterprise / Pro
    return {
      icon: Sparkles,
      iconBg: 'bg-purple-50 text-[#753C8D] border-purple-100',
      badgeClass: 'bg-[#753C8D]/15 text-[#753C8D] border-[#753C8D]/30',
      cardBorder: 'border-2 border-[#753C8D] ring-4 ring-[#753C8D]/10 shadow-md',
      btnClass: 'bg-[#753C8D] hover:bg-[#602e75] text-white shadow-xs',
      isPopular: true,
    };
  };

  const gridColsClass =
    plans.length === 1
      ? 'grid-cols-1 max-w-lg mx-auto'
      : plans.length === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : plans.length === 3
      ? 'grid-cols-1 md:grid-cols-3'
      : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4';

  return (
    <div className="w-full min-h-full bg-slate-50/50 p-4 sm:p-6 lg:p-8 space-y-8 font-sans">
      {/* Firm Admin: Inherited Master Subscription View */}
      {!isSuperAdmin && (
        <div className="space-y-6">
          {/* Header */}
          <PageSectionHeader
            icon={ShieldCheck}
            title="Inherited Master Subscription"
            badge={<>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                    inheritedSub?.isExpired ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {inheritedSub?.isExpired ? 'Expired (Read-Only)' : 'Active (Inherited)'}
                  </span>
            </>}
            description="Your firm operates under the Master Subscription purchased and maintained by your Super Admin."
            actions={<>
              <button
                type="button"
                onClick={refreshAll}
                className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition cursor-pointer"
                title="Refresh Billing Data"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#753C8D]' : ''}`} />
              </button>
            </>}
          />

          {/* Super Admin Plan Notice Banner */}
          <div className="bg-purple-50/80 border border-purple-200/80 rounded-2xl p-4.5 flex items-start gap-3.5">
            <Shield className="w-5 h-5 text-[#753C8D] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-bold text-purple-950">
                Plan-Governed Quotas & Centralized Ownership
              </div>
              <p className="text-purple-800 leading-relaxed">
                Subscription purchases, tier renewals, and quota allocations are managed exclusively by your Super Admin ({inheritedSub?.superAdminEmail || 'Super Admin'}). Individual firm purchase controls are restricted by system policy.
              </p>
            </div>
          </div>

          {/* Master Plan Details Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                    {inheritedSub?.planCode || 'ENTERPRISE'}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    Governed by {inheritedSub?.superAdminName || 'Super Admin'}
                  </span>
                </div>
                <h2 className="text-2xl font-black text-slate-900 mt-2">
                  {inheritedSub?.planName || 'Enterprise Master License'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Billing Frequency: <strong className="text-slate-800 uppercase">{inheritedSub?.billingCycle || 'MONTHLY'}</strong>
                </p>
              </div>

              <div className="text-right">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Validity Period</div>
                <div className="text-base font-mono font-black text-slate-900 mt-0.5">
                  {inheritedSub?.currentPeriodEnd ? new Date(inheritedSub.currentPeriodEnd).toLocaleDateString() : 'Active'}
                </div>
                <div className="text-xs font-bold text-purple-700 mt-0.5">
                  {inheritedSub?.daysRemaining != null ? `${inheritedSub.daysRemaining} days remaining` : 'Active'}
                </div>
              </div>
            </div>

            {/* Quotas & Limits */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pt-1">
              <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/70 space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs">
                  <span className="font-semibold">Firm Limit</span>
                  <Building className="w-4 h-4 text-purple-600" />
                </div>
                <div className="text-lg font-black text-slate-900">
                  Unlimited Firms
                </div>
                <div className="text-[11px] text-slate-400">Allocated across Super Admin organization</div>
              </div>

              <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/70 space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs">
                  <span className="font-semibold">User Limit</span>
                  <Users className="w-4 h-4 text-purple-600" />
                </div>
                <div className="text-lg font-black text-slate-900">
                  {inheritedSub?.limits?.maxUsers === -1 ? 'Unlimited' : `${inheritedSub?.limits?.maxUsers ?? 25} Users`}
                </div>
                <div className="text-[11px] text-slate-400">Staff & operator access limit</div>
              </div>

              <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/70 space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs">
                  <span className="font-semibold">Access Mode</span>
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-lg font-black text-slate-900">
                  {inheritedSub?.isExpired ? 'Read-Only' : 'Full Access'}
                </div>
                <div className="text-[11px] text-slate-400">GST, Invoicing, Godown & Accounting</div>
              </div>
            </div>

            {/* Included Capabilities */}
            <div className="pt-2">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">Included Platform Modules</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 text-xs text-slate-700">
                {[
                  'Tax Invoicing & Quotations',
                  'GSTR-1, GSTR-3B Tax Filing Reports',
                  'E-Way Bill & E-Invoice Generator',
                  'Multi-Godown Inventory & Stock Alerts',
                  'Thermal & Laser Invoice Customizer',
                  'Daybook, Ledger & Balance Audits',
                ].map((feat, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-emerald-50/50 border border-emerald-100 text-slate-800">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Super Admin Tenant Selector Banner & Purchase Controls */}
      {isSuperAdmin && (
      <>
      {/* Current Subscription Status Card */}
      {subscription && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#753C8D]/10 text-[#753C8D] border border-[#753C8D]/20">
                  {subscription.planCode || 'ACTIVE TIER'}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    subscription.status === 'ACTIVE'
                      ? 'bg-[#85C041]/15 text-[#548021] border border-[#85C041]/30'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {subscription.status}
                </span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 mt-2">
                {subscription.planName || 'Enterprise Plan'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Billing Cycle: <strong className="text-slate-800">{subscription.billingCycle || 'YEARLY'}</strong>
              </p>
            </div>

            <div className="flex items-center gap-6">
              <div className="text-right">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Valid Until</div>
                <div className="text-base font-mono font-black text-slate-900 mt-0.5">
                  {subscription.validUntil || 'Unlimited'}
                </div>
                {subscription.validUntil && (
                  <span
                    className={`text-[10px] font-bold ${
                      subscription.isExpired
                        ? 'text-rose-600'
                        : subscription.daysLeft <= 7
                        ? 'text-rose-600'
                        : 'text-[#548021]'
                    }`}
                  >
                    {subscription.isExpired ||
                    subscription.status === 'EXPIRED' ||
                    (parseExpiryTargetMs(subscription.validUntil, subscription.daysLeft) !== null &&
                      parseExpiryTargetMs(subscription.validUntil, subscription.daysLeft) <= Date.now())
                      ? 'Expired'
                      : isSubDayExpiry(subscription.validUntil, subscription.daysLeft)
                      ? (
                        <LiveExpiryCountdown
                          target={subscription.validUntil}
                          daysRemaining={subscription.daysLeft}
                          suffix=" remaining"
                          expiredLabel="Expired"
                        />
                      )
                      : `${subscription.daysLeft} day${subscription.daysLeft === 1 ? '' : 's'} remaining`}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4 pt-2">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-purple-50 text-[#753C8D] border border-purple-100">
                <Building className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">
                  {subscription.firmCount || 0} / Unlimited
                </div>
                <div className="text-[11px] text-slate-400">Firms Registered</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-purple-50 text-[#753C8D] border border-purple-100">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">
                  {subscription.userCount || 0} / {subscription.maxUsers || 5}
                </div>
                <div className="text-[11px] text-slate-400">Users Provisioned</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-50 text-[#548021] border border-[#85C041]/30">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">
                  {subscription.entitlements?.supportLevel || 'STANDARD'}
                </div>
                <div className="text-[11px] text-slate-400">Support Level</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 border border-amber-200">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">GST Compliant</div>
                <div className="text-[11px] text-slate-400">B2B Tax Invoicing</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hero Header & Billing Toggle Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center border border-purple-100 shadow-2xs">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Upgrade or Renew Your Plan</h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#85C041]/15 text-[#548021] border border-[#85C041]/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#85C041] animate-pulse"></span>
                  GST-Compliant B2B Billing
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 max-w-2xl mt-1">
                Select a tier suited to your business scale. All plans include automated GST calculations and continuous cloud sync.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start md:self-center shrink-0">
          <button
            type="button"
            onClick={refreshAll}
            className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition cursor-pointer shadow-2xs"
            title="Refresh Plans &amp; Billing Data"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#753C8D]' : ''}`} />
          </button>

          {/* Monthly / Yearly Toggle */}
          <div className="inline-flex items-center p-1 rounded-2xl bg-slate-100 border border-slate-200 shadow-2xs">
            <button
              type="button"
              onClick={() => setBillingCycle('MONTHLY')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                billingCycle === 'MONTHLY'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('YEARLY')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                billingCycle === 'YEARLY'
                  ? 'bg-[#753C8D] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Yearly Billing</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#85C041] text-white font-black tracking-wide shadow-2xs">
                SAVE 17%
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Pricing Cards Grid */}
      {isRefreshing && plans.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="bg-white rounded-2xl p-7 border border-slate-200/80 shadow-xs space-y-6 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-200" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-slate-200 rounded w-1/2" />
                  <div className="h-3 bg-slate-100 rounded w-1/4" />
                </div>
              </div>
              <div className="h-10 bg-slate-100 rounded-xl" />
              <div className="h-20 bg-slate-100 rounded-xl" />
              <div className="space-y-2">
                <div className="h-3 bg-slate-100 rounded" />
                <div className="h-3 bg-slate-100 rounded" />
                <div className="h-3 bg-slate-100 rounded" />
              </div>
              <div className="h-10 bg-slate-200 rounded-xl" />
            </div>
          ))}
        </div>
      ) : (
        <div className={`grid ${gridColsClass} gap-6 items-stretch`}>
          {plans.map((p) => {
          const pv = p.latestVersion || p || {};
          const ent = p.entitlements || pv.entitlements || {};
          const isCurrent = subscription?.planCode === p.code;
          const theme = getPlanDetails(p);
          const isPopular = Boolean(p.isHighlighted) || theme.isPopular || p.code === 'pro';

          const rawPrice = billingCycle === 'YEARLY'
            ? (p.priceYearly ?? pv.priceYearly ?? 0)
            : (p.priceMonthly ?? pv.priceMonthly ?? 0);
          const price = Number(rawPrice);
          const Icon = theme.icon;

          return (
            <div
              key={p.id}
              className={`bg-white rounded-2xl p-6 sm:p-7 border relative flex flex-col justify-between space-y-6 transition-all duration-200 hover:shadow-lg ${
                isPopular
                  ? 'border-2 border-[#753C8D] ring-4 ring-[#753C8D]/10 shadow-sm'
                  : 'border-slate-200/90 shadow-xs'
              }`}
            >
              {isPopular && (
                <div className="absolute -top-3.5 left-1/2 transform -translate-x-1/2 bg-gradient-to-r from-theme-purple to-theme-purple-dark text-white text-[10px] font-black uppercase px-3.5 py-1 rounded-full shadow-xs tracking-wider flex items-center gap-1.5 whitespace-nowrap">
                  <Sparkles className="w-3 h-3 text-amber-200" />
                  <span>Most Popular Tier</span>
                </div>
              )}

              <div className="space-y-5">
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shadow-2xs ${theme.iconBg}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-slate-900 tracking-tight">{p.name}</h3>
                      <span className={`inline-block text-[10px] font-black px-2 py-0.5 rounded-full uppercase border mt-0.5 ${theme.badgeClass}`}>
                        {p.code}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-500 min-h-[36px] leading-relaxed">{p.description}</p>

                {/* Price Box */}
                <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-100 space-y-1">
                  <div className="flex items-baseline">
                    <span className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">₹{price ?? 0}</span>
                    <span className="text-xs font-bold text-slate-500 ml-1.5">
                      {billingCycle === 'YEARLY' ? '/ year' : '/ month'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-medium">
                    + 18% GST as applicable • Instant Cloud Provisioning
                  </div>
                </div>

                <hr className="border-slate-100" />

                {/* Features List */}
                <ul className="space-y-3 text-xs text-slate-700">
                  <li className="flex items-center gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-[#85C041]/15 text-[#548021] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                    <span className="font-medium text-slate-800">GST Invoicing, B2B Filing & Ledgers</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-[#85C041]/15 text-[#548021] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                    <span className="font-medium text-slate-800">Multi-Firm & Branch Cloud Accounting</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-[#85C041]/15 text-[#548021] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                    <span className="font-medium text-slate-800">Real-time Auto-Backup & Data Sync</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-[#85C041]/15 text-[#548021] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                    <span className="font-medium text-slate-800">Inventory, E-Way Bill & Quotations</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center shrink-0">
                      <Sparkles className="w-3 h-3" />
                    </div>
                    <span className="font-semibold text-[#753C8D]">
                      {ent.supportLevel === 'DEDICATED'
                        ? 'Dedicated 24/7 Enterprise Support'
                        : ent.supportLevel === 'PRIORITY'
                        ? 'Priority Business Support'
                        : 'Standard GST Compliance Updates'}
                    </span>
                  </li>
                </ul>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => handleSelectPlan(p)}
                  disabled={isCurrent}
                  className={`w-full py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer group ${
                    isCurrent
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : isPopular
                      ? 'bg-[#753C8D] hover:bg-[#602e75] text-white shadow-xs hover:shadow-md'
                      : 'bg-slate-900 hover:bg-[#753C8D] text-white shadow-xs hover:shadow-md'
                  }`}
                >
                  {isCurrent ? (
                    'Current Active Plan'
                  ) : (
                    <>
                      <span>Select {p.name}</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      )}
      </>
      )}

      {/* Tax Invoices Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight">Tax Invoices & Billing History</h2>
            <p className="text-xs text-slate-500">
              Download GST tax invoices for accounting, input tax credit (ITC), and expense reimbursement.
            </p>
          </div>
          <span className="self-start sm:self-auto text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
            {invoices.length} invoices recorded
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                  <th className="py-3.5 px-5">Invoice No</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Taxable Value</th>
                  <th className="py-3.5 px-4">GST</th>
                  <th className="py-3.5 px-4">Total Amount</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {isRefreshing && invoices.length === 0 ? (
                  [1, 2, 3].map((idx) => (
                    <tr key={idx} className="animate-pulse border-b border-slate-100">
                      <td className="py-3.5 px-5"><div className="h-4 bg-slate-200 rounded w-24" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-20" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-16" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-24" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 bg-slate-200 rounded w-20" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 bg-slate-100 rounded w-16" /></td>
                      <td className="py-3.5 px-5 text-right"><div className="h-7 bg-slate-200 rounded-lg w-24 ml-auto" /></td>
                    </tr>
                  ))
                ) : (
                  invoices.map((inv) => {
                    const invoiceNumber = inv.invoiceNo || (inv.transactionRef ? `INV-${String(inv.transactionRef).slice(-8).toUpperCase()}` : `INV-${String(inv.id).slice(0, 8).toUpperCase()}`);
                    const invoiceDateFormatted = inv.invoiceDate || (inv.createdAt ? new Date(inv.createdAt).toLocaleDateString() : 'Active');
                    const totalVal = Number(inv.totalAmount ?? inv.total ?? inv.amount ?? 0);
                    const taxableVal = inv.taxableValue != null ? Number(inv.taxableValue) : (inv.subtotal != null ? Number(inv.subtotal) : Math.round((totalVal / 1.18) * 100) / 100);
                    const totalTax = Math.round((totalVal - taxableVal) * 100) / 100;
                    const isIgst = Number(inv.igst || 0) > 0;
                    const cgstVal = isIgst ? 0 : Number(inv.cgst ?? Math.round((totalTax / 2) * 100) / 100);
                    const sgstVal = isIgst ? 0 : Number(inv.sgst ?? Math.round((totalTax - cgstVal) * 100) / 100);
                    const statusText = inv.status || inv.newStatus || 'PAID';

                    return (
                      <tr key={inv.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-5 font-mono font-bold text-slate-900">{invoiceNumber}</td>
                        <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">{invoiceDateFormatted}</td>
                        <td className="py-3.5 px-4 font-mono font-medium">₹{taxableVal.toFixed(2)}</td>
                        <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                          {isIgst ? (
                            <span>IGST: ₹{inv.igst}</span>
                          ) : (
                            <span>CGST: ₹{cgstVal.toFixed(2)} + SGST: ₹{sgstVal.toFixed(2)}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-black font-mono text-sm text-slate-900">₹{totalVal.toLocaleString()}</td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#85C041]/15 text-[#548021] border border-[#85C041]/30">
                            <CheckCircle className="w-3 h-3" />
                            {statusText}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => printPaymentReceipt(inv)}
                            title={`Print Statement for Invoice ${invoiceNumber}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 border border-slate-300 rounded-lg transition-all shadow-2xs cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#753C8D]" />
                            <span>Statement</span>
                          </button>
                          <button
                            type="button"
                            disabled={downloadingId === inv.id}
                            onClick={() => handleDownloadInvoice(inv)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#753C8D] hover:bg-purple-50 border border-purple-200 rounded-lg transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                          >
                            {downloadingId === inv.id ? (
                              <>
                                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#753C8D]" />
                                <span>Downloading...</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-3.5 h-3.5" />
                                <span>Tax Invoice</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
                {!isRefreshing && invoices.length === 0 && (
                  <tr>
                    <td colSpan="7" className="py-12 text-center">
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <div className="w-10 h-10 rounded-full bg-purple-50 text-[#753C8D] flex items-center justify-center border border-purple-100">
                          <FileText className="w-5 h-5 opacity-70" />
                        </div>
                        <p className="text-xs font-bold text-slate-600">No invoices issued yet.</p>
                        <p className="text-[11px] text-slate-400 max-w-sm">
                          GST tax invoices will appear here automatically upon plan upgrades or renewals.
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* CHECKOUT MODAL */}
      {isSuperAdmin && checkoutModal.open && checkoutModal.plan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-5 my-8 border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center border border-purple-100">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Order Summary &amp; Checkout</h3>
                  <p className="text-xs text-slate-500">
                    {checkoutModal.plan.name} • {billingCycle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutModal({ open: false, plan: null })}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {checkoutModal.paymentSuccess ? (
              <div className="py-8 text-center space-y-4">
                <div className="w-14 h-14 bg-[#85C041]/15 text-[#548021] rounded-full flex items-center justify-center mx-auto border border-[#85C041]/30">
                  <CheckCircle className="w-8 h-8" />
                </div>
                <h4 className="text-xl font-black text-slate-900">Payment Successful!</h4>
                <p className="text-xs text-slate-600 max-w-sm mx-auto">
                  {checkoutModal.paymentSuccess.message}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutModal({ open: false, plan: null });
                    refreshAll();
                  }}
                  className="px-6 py-2.5 bg-[#753C8D] hover:bg-[#602e75] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer transition"
                >
                  Done
                </button>
              </div>
            ) : (
              <>
                {/* Coupon Input */}
                <form onSubmit={handleApplyCoupon} className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700">Have a promotional coupon?</label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Enter coupon code (e.g. WELCOME20)"
                        value={checkoutModal.couponCode}
                        onChange={(e) =>
                          setCheckoutModal({
                            ...checkoutModal,
                            couponCode: e.target.value.toUpperCase(),
                            couponError: null,
                          })
                        }
                        className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl uppercase font-mono font-bold focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={checkoutModal.validatingCoupon || !checkoutModal.couponCode.trim()}
                      className="px-4 py-2 bg-slate-900 hover:bg-[#753C8D] text-white text-xs font-bold rounded-xl transition-all disabled:opacity-50 cursor-pointer shadow-xs"
                    >
                      {checkoutModal.validatingCoupon ? 'Checking...' : 'Apply'}
                    </button>
                  </div>
                  {checkoutModal.couponError && (
                    <div className="text-[11px] text-rose-600 font-semibold">{checkoutModal.couponError}</div>
                  )}
                  {checkoutModal.couponResult?.discountAmount > 0 && (
                    <div className="text-[11px] text-[#548021] font-semibold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      <span>Coupon applied: ₹{checkoutModal.couponResult.discountAmount} discount</span>
                    </div>
                  )}
                </form>

                {/* Price Breakdown */}
                {checkoutModal.couponResult && (
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 space-y-2.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Base Plan Price:</span>
                      <span className="font-mono font-medium">₹{checkoutModal.couponResult.basePrice}</span>
                    </div>

                    {checkoutModal.couponResult.prorationCredit > 0 && (
                      <div className="flex justify-between text-[#548021] font-semibold">
                        <span>Proration Credit (Unused Period):</span>
                        <span className="font-mono">- ₹{checkoutModal.couponResult.prorationCredit}</span>
                      </div>
                    )}

                    {checkoutModal.couponResult.discountAmount > 0 && (
                      <div className="flex justify-between text-[#548021] font-semibold">
                        <span>Discount:</span>
                        <span className="font-mono">- ₹{checkoutModal.couponResult.discountAmount}</span>
                      </div>
                    )}

                    <div className="flex justify-between text-slate-800 font-bold border-t border-slate-200/80 pt-2">
                      <span>Taxable Value:</span>
                      <span className="font-mono">₹{checkoutModal.couponResult.taxableAmount}</span>
                    </div>

                    {checkoutModal.couponResult.igst > 0 ? (
                      <div className="flex justify-between text-slate-500 text-[11px]">
                        <span>IGST (18%):</span>
                        <span className="font-mono">₹{checkoutModal.couponResult.igst}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between text-slate-500 text-[11px]">
                          <span>CGST (9%):</span>
                          <span className="font-mono">₹{checkoutModal.couponResult.cgst}</span>
                        </div>
                        <div className="flex justify-between text-slate-500 text-[11px]">
                          <span>SGST (9%):</span>
                          <span className="font-mono">₹{checkoutModal.couponResult.sgst}</span>
                        </div>
                      </>
                    )}

                    <div className="flex justify-between text-slate-900 font-black text-sm border-t border-slate-200/80 pt-2.5">
                      <span>Total Payable:</span>
                      <span className="font-mono text-[#753C8D]">₹{checkoutModal.couponResult.totalAmount}</span>
                    </div>
                  </div>
                )}

                {checkoutModal.submitError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-2">
                    <span>{checkoutModal.submitError}</span>
                    <button
                      type="button"
                      onClick={() => setCheckoutModal((prev) => ({ ...prev, submitError: null }))}
                      className="text-rose-500 hover:text-rose-700 text-sm font-bold"
                    >
                      ×
                    </button>
                  </div>
                )}

                <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setCheckoutModal({ open: false, plan: null })}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={checkoutModal.processing || !checkoutModal.couponResult}
                    onClick={handleProceedPayment}
                    className="px-6 py-2.5 text-xs font-bold text-white bg-[#753C8D] hover:bg-[#602e75] rounded-xl shadow-xs transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {checkoutModal.processing
                        ? 'Processing...'
                        : `Pay ₹${checkoutModal.couponResult?.totalAmount || '0'} & Activate`}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

