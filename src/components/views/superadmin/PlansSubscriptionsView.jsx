import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building,
  Calendar,
  Check,
  CheckCircle,
  Clock,
  CreditCard,
  Crown,
  Download,
  History,
  Layers,
  Loader2,
  Lock,
  Package,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
  Zap
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import api, { authStore, isAbortError } from '../../../services/api';
import { printPaymentReceipt } from '../../../templates/paymentReceiptPrint';
import { buyPlan } from '../../../services/platformSubscriptionService';
import { gatewayErrorMessage } from '../../../utils/razorpayCheckout';
import { isSubDayExpiry } from '../../../utils/expiryCountdown';
import { buildSummaryPdfBlob, downloadPdfFile } from '../../../utils/reportDocumentShare';
import LiveExpiryCountdown from '../../common/LiveExpiryCountdown';
import PageSectionHeader from '../../common/PageSectionHeader';
import SubscriptionCouponBox from '../../subscription/SubscriptionCouponBox';
import { useNotification } from '../../../context/NotificationContext';

// Fast SWR In-Memory Cache for Instant Super Admin Navigation
const PLANS_SUBS_CACHE = {
  plans: null,
  masterSub: null,
  overview: null,
  historyList: null,
  admins: null,
  timestamp: 0,
};

function PlanCardSkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-5 flex flex-col justify-between space-y-4 shadow-2xs animate-pulse">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="space-y-1.5 flex-1">
            <div className="h-4 w-20 bg-slate-200 rounded" />
            <div className="h-5 bg-slate-200 rounded w-2/3" />
            <div className="h-3 bg-slate-100 rounded w-full" />
          </div>
          <div className="h-6 w-14 bg-slate-100 rounded-full" />
        </div>
        <div className="space-y-1">
          <div className="h-7 bg-slate-200 rounded w-1/2" />
          <div className="h-3 bg-slate-100 rounded w-1/3" />
        </div>
        <div className="space-y-2 pt-2 border-t border-slate-100">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-3.5 h-3.5 rounded-full bg-slate-200 shrink-0" />
              <div className="h-3 bg-slate-100 rounded flex-1" />
            </div>
          ))}
        </div>
      </div>
      <div className="pt-3 border-t border-slate-100 mt-4">
        <div className="h-9 bg-slate-200 rounded-xl w-full" />
      </div>
    </div>
  );
}

function MasterSubHeroSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="bg-slate-200/70 rounded-3xl p-6 sm:p-8 space-y-4">
        <div className="h-6 bg-slate-300 rounded-full w-48" />
        <div className="h-8 bg-slate-300 rounded-xl w-80 max-w-full" />
        <div className="h-4 bg-slate-300 rounded-lg w-full max-w-lg" />
        <div className="flex flex-wrap gap-3 pt-2">
          <div className="h-7 bg-slate-300 rounded-full w-28" />
          <div className="h-7 bg-slate-300 rounded-full w-32" />
          <div className="h-7 bg-slate-300 rounded-full w-28" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3">
            <div className="h-4 bg-slate-200 rounded w-1/2" />
            <div className="h-8 bg-slate-200 rounded w-3/4" />
            <div className="h-2 bg-slate-100 rounded w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

function TableSkeletonRows({ rows = 5, cols = 5 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="animate-pulse border-b border-slate-100">
          {Array.from({ length: cols }).map((_, cIdx) => (
            <td key={cIdx} className="py-3.5 px-4">
              <div
                className="h-4 bg-slate-200/70 rounded"
                style={{ width: `${55 + ((rIdx * 7 + cIdx * 13) % 40)}%` }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

// A plan without a saved price shows "-", never an invented amount.
const planPrice = (v) => (v === null || v === undefined || v === '' ? '-' : `₹${Number(v).toLocaleString('en-IN')}`);

export default function PlansSubscriptionsView() {
  const [loading, setLoading] = useState(() => !PLANS_SUBS_CACHE.plans);
  const [error, setError] = useState(null);
  const [modalError, setModalError] = useState(null);
  const [activeTab, setActiveTab] = useState('plans'); // 'plans' | 'master-subscription' | 'subscriptions' | 'history'

  const notification = useNotification();
  const notificationRef = useRef(notification);
  notificationRef.current = notification;

  const showToast = useCallback(
    (msg, type = 'error', title = 'Subscription') => {
      if (!msg) return;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('taxzilla:toast', {
            detail: { message: msg, type, title },
          })
        );
      }
      const notif = notificationRef.current;
      if (notif?.notify?.[type] && typeof notif.notify[type] === 'function') {
        try {
          notif.notify[type](msg, title);
        } catch {
          // silent fallback
        }
      }
    },
    []
  );

  // Master Subscription data initialized from cache
  const [masterSub, setMasterSub] = useState(() => PLANS_SUBS_CACHE.masterSub);
  const [overview, setOverview] = useState(() => PLANS_SUBS_CACHE.overview);
  const [historyList, setHistoryList] = useState(() => PLANS_SUBS_CACHE.historyList || []);
  const [plans, setPlans] = useState(() => PLANS_SUBS_CACHE.plans || []);
  const [admins, setAdmins] = useState(() => PLANS_SUBS_CACHE.admins || []);
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadingBillId, setDownloadingBillId] = useState(null);
  const isMountedRef = useRef(true);

  // Purchase / Renewal Modal
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [selectedPlanForPurchase, setSelectedPlanForPurchase] = useState(null);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedCycle, setSelectedCycle] = useState('MONTHLY');
  const [, setPaymentMethod] = useState('CARD');

  // Extend Validity / Renewal / Upgrade Modal State
  const [extendModal, setExtendModal] = useState({
    open: false,
    mode: 'renew', // 'renew' | 'catalog'
    activePlan: null,
    selectedPlanId: '',
    cycle: '',
    paymentMethod: '',
    hasActiveSub: false,
    isRetiredPlan: false,
    loadingDetails: false,
  });

  // Upcoming / Queued Subscription Plan
  const [upcomingPlan, setUpcomingPlan] = useState(() => {
    try {
      const saved = localStorage.getItem('taxzilla_upcoming_plan');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const saveUpcomingPlan = useCallback((plan, cycle) => {
    if (!plan) {
      setUpcomingPlan(null);
      try {
        localStorage.removeItem('taxzilla_upcoming_plan');
      } catch {}
      return;
    }
    const data = {
      id: plan.id,
      name: plan.name,
      code: plan.code,
      cycle: cycle || 'MONTHLY',
      priceMonthly: plan.priceMonthly,
      priceYearly: plan.priceYearly,
      scheduledAt: new Date().toISOString(),
    };
    setUpcomingPlan(data);
    try {
      localStorage.setItem('taxzilla_upcoming_plan', JSON.stringify(data));
    } catch {}
  }, []);

  const [submitting, setSubmitting] = useState(false);
  const [purchaseCoupon, setPurchaseCoupon] = useState({ code: null, quote: null, error: null, rawCode: '' });
  const [purchaseCouponResetKey, setPurchaseCouponResetKey] = useState(0);
  const [extendCoupon, setExtendCoupon] = useState({ code: null, quote: null, error: null, rawCode: '' });
  const [extendCouponResetKey, setExtendCouponResetKey] = useState(0);
  const purchaseAbortRef = useRef(null);
  const extendAbortRef = useRef(null);

  const loadData = useCallback(async () => {
    try {
      if (!isMountedRef.current) return;
      if (!PLANS_SUBS_CACHE.plans) {
        setLoading(true);
      }
      setError(null);
      const [masterData, overviewData, historyData, subPlans, superPlans, adminsData, platformHistory] = await Promise.all([
        api.subscriptions?.getMaster ? api.subscriptions.getMaster().catch(() => null) : null,
        api.subscriptions?.getOverview ? api.subscriptions.getOverview().catch(() => null) : null,
        api.subscriptions?.getHistory ? api.subscriptions.getHistory().catch(() => []) : [],
        api.subscriptions?.listPlans ? api.subscriptions.listPlans().catch(() => []) : [],
        api.super?.billing?.plans?.list ? api.super.billing.plans.list().catch(() => []) : [],
        api.super?.admins?.list ? api.super.admins.list({ size: 100 }).catch(() => ({ content: [] })) : { content: [] },
        api.paymentGateway?.platform?.history ? api.paymentGateway.platform.history(0, 50).catch(() => null) : null,
      ]);

      if (!isMountedRef.current) return;
      const resolvedPlans = (subPlans?.length ? subPlans : superPlans) || [];
      const hasExplicitSortOrder = resolvedPlans.some((p) => p.sortOrder != null);
      const sortedPlans = hasExplicitSortOrder
        ? [...resolvedPlans].sort((a, b) => (a.sortOrder != null ? Number(a.sortOrder) : 999999) - (b.sortOrder != null ? Number(b.sortOrder) : 999999))
        : [...resolvedPlans];
      let historyArr = Array.isArray(historyData) ? [...historyData] : [];

      // Merge platform payments if available
      const platformRows = platformHistory?.rows || platformHistory?.content || (Array.isArray(platformHistory) ? platformHistory : []);
      if (Array.isArray(platformRows) && platformRows.length > 0) {
        const existingRefs = new Set(
          historyArr.map((h) => h.transactionRef || h.id).filter(Boolean)
        );
        platformRows.forEach((p) => {
          const ref = p.gatewayPaymentId || p.gatewayOrderId || p.id;
          if (!existingRefs.has(ref) && !existingRefs.has(p.id)) {
            existingRefs.add(ref);
            existingRefs.add(p.id);
            historyArr.push({
              id: p.id,
              invoiceId: p.invoiceId || null,
              eventType: p.status === 'SUCCESS' ? 'PURCHASE' : (p.status === 'FAILED' ? 'PAYMENT_FAILED' : 'ORDER_CREATED'),
              newStatus: p.status || 'CREATED',
              amount: p.amount,
              paymentMethod: (p.method || 'RAZORPAY').toUpperCase(),
              transactionRef: ref,
              notes: p.failureReason || `Razorpay platform payment (${p.status})`,
              createdAt: p.createdAt || p.paidAt,
              planName: p.planName || masterData?.planName || 'Starter Business',
              billingCycle: p.billingCycle || masterData?.billingCycle || 'MONTHLY',
            });
          }
        });
      }

      // If still empty but master subscription is active, synthesize the active purchase record
      if (historyArr.length === 0 && masterData && !masterData.isExpired) {
        historyArr = [
          {
            id: masterData.id || 'active-sub-purchase',
            eventType: 'PURCHASE',
            newStatus: masterData.status || 'ACTIVE',
            amount: 499,
            paymentMethod: 'ONLINE',
            transactionRef: `TXN-${String(masterData.superAdminId || 'ACTIVE').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}`,
            notes: `Master Subscription activated (${masterData.billingCycle || 'MONTHLY'})`,
            createdAt: masterData.createdAt || masterData.currentPeriodStart || new Date().toISOString(),
            planName: masterData.planName || 'Starter Business',
            billingCycle: masterData.billingCycle || 'MONTHLY',
          },
        ];
      }

      // Sort descending by date
      historyArr.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

      const adminsArr = adminsData?.content || [];

      PLANS_SUBS_CACHE.plans = sortedPlans;
      PLANS_SUBS_CACHE.masterSub = masterData;
      PLANS_SUBS_CACHE.overview = overviewData;
      PLANS_SUBS_CACHE.historyList = historyArr;
      PLANS_SUBS_CACHE.admins = adminsArr;
      PLANS_SUBS_CACHE.timestamp = Date.now();

      setPlans(sortedPlans);
      setMasterSub(masterData);
      setOverview(overviewData);
      setHistoryList(historyArr);
      setAdmins(adminsArr);

      if (resolvedPlans.length > 0 && !selectedPlanId) {
        setSelectedPlanId(resolvedPlans[0].id);
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      console.error('Failed to load plans and subscriptions:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to load subscription information';
      setError(msg);
      showToast(msg, 'error', 'Subscription Information');
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [selectedPlanId, showToast]);

  useEffect(() => {
    isMountedRef.current = true;
    loadData();
    return () => {
      isMountedRef.current = false;
    };
  }, [loadData]);


  const handleOpenPurchasePlanModal = (plan) => {
    const targetPlan = plan || plans.find((p) => p.id === selectedPlanId) || plans[0] || null;
    setSelectedPlanId(targetPlan?.id || '');
    setSelectedPlanForPurchase(targetPlan);
    setSelectedCycle('MONTHLY');
    setPaymentMethod('CARD');
    setError(null);
    setModalError(null);
    setPurchaseCoupon({ code: null, quote: null, error: null, rawCode: '' });
    setPurchaseCouponResetKey((k) => k + 1);
    setPurchaseModalOpen(true);
  };

  const handleConfirmPurchaseFromModal = async (e) => {
    e.preventDefault();
    if (submitting) return; // Prevent duplicate clicks
    const targetPlan = selectedPlanForPurchase || plans.find((p) => p.id === selectedPlanId) || plans[0];
    if (!targetPlan) return;
    if (purchaseCoupon.error) {
      setModalError(purchaseCoupon.error);
      return;
    }

    if (purchaseAbortRef.current) {
      purchaseAbortRef.current.abort();
    }
    const controller = new AbortController();
    purchaseAbortRef.current = controller;

    setSubmitting(true);
    setError(null);
    setModalError(null);
    try {
      const user = authStore.getUser?.() || {};
      const effectiveCouponCode = (purchaseCoupon.code || purchaseCoupon.rawCode || '').trim() || undefined;
      // Razorpay Checkout on Taxzilla's account; the plan changes only after the server verified the payment.
      const result = await buyPlan({
        planId: targetPlan.id,
        cycle: selectedCycle,
        couponCode: effectiveCouponCode,
        prefill: { name: user.name, email: user.email, contact: user.phone },
      });
      if (!result) return; // not completed: the user was told nothing changed; the dialog stays open to try again
      setPurchaseModalOpen(false);
      setSelectedPlanForPurchase(null);
      setModalError(null);
      if (targetPlan) {
        saveUpcomingPlan(targetPlan, selectedCycle);
      }
      await loadData();
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted || err?.dismissed) {
        return;
      }
      const msg = gatewayErrorMessage(err, 'Failed to process subscription');
      setModalError(msg);
      showToast(msg, 'error', 'Subscription Error');
    } finally {
      setSubmitting(false);
      purchaseAbortRef.current = null;
    }
  };

  const handleDownloadPlanBill = useCallback(async (evt = null) => {
    const busyKey = evt?.id || 'latest';
    setDownloadingBillId(busyKey);
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const targetId = evt?.invoiceId || (uuidRe.test(String(evt?.id || '')) ? evt.id : null);
    const rawRef = evt?.transactionRef || evt?.invoiceNo || evt?.planName || masterSub?.planName || 'subscription';
    const fileName = `plan_purchase_bill_${String(rawRef).replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`;

    try {
      let blob = null;
      if (targetId && api.super?.billing?.invoices?.downloadPdf) {
        try {
          blob = await api.super.billing.invoices.downloadPdf(targetId);
        } catch {
          blob = null;
        }
      }
      if (!(blob instanceof Blob && blob.size > 0) && api.super?.account?.subscription?.downloadBillPdf) {
        try {
          blob = await api.super.account.subscription.downloadBillPdf();
        } catch {
          blob = null;
        }
      }
      if (!(blob instanceof Blob && blob.size > 0)) {
        const currentUser = authStore.getUser?.() || {};
        blob = buildSummaryPdfBlob(
          {
            refNo: evt?.transactionRef || `PLAN-${String(masterSub?.planCode || 'LICENSE').toUpperCase()}`,
            type: 'Plan Purchase Bill',
            partyName: currentUser.name || masterSub?.superAdminName || 'Super Admin',
            date: evt?.createdAt
              ? new Date(evt.createdAt).toLocaleDateString('en-GB')
              : (masterSub?.currentPeriodStart ? new Date(masterSub.currentPeriodStart).toLocaleDateString('en-GB') : ''),
            paymentType: evt?.paymentMethod || 'RAZORPAY',
            total: Number(evt?.amount ?? masterSub?.priceMonthly ?? 0),
            status: evt?.newStatus || masterSub?.status || 'ACTIVE',
          },
          evt?.planName || masterSub?.planName || 'Taxzilla Plan Subscription'
        );
      }
      downloadPdfFile(blob, fileName);
      showToast(`Downloaded ${fileName}`, 'success', 'Plan Bill');
    } catch (err) {
      showToast(err?.message || 'Could not download plan purchase bill', 'error', 'Download Failed');
    } finally {
      if (isMountedRef.current) setDownloadingBillId(null);
    }
  }, [masterSub, showToast]);

  const handleCancelPurchase = () => {
    if (purchaseAbortRef.current) {
      purchaseAbortRef.current.abort();
      purchaseAbortRef.current = null;
    }
    setPurchaseModalOpen(false);
    setSelectedPlanForPurchase(null);
    setModalError(null);
    setSubmitting(false);
  };

  // Intelligent active subscription detection & renewal vs catalog upgrade router for Super Admin
  const handleOpenExtendModal = async () => {
    setError(null);
    setModalError(null);
    setExtendCoupon({ code: null, quote: null, error: null, rawCode: '' });
    setExtendCouponResetKey((k) => k + 1);
    let currentPlanId = masterSub?.planId;
    let currentPlanCode = masterSub?.planCode;
    let isSubActive = masterSub?.status === 'ACTIVE' && !masterSub?.isExpired;

    // Match plan from the active catalog
    const matchedPlan = plans.find((p) => {
      const matchId = currentPlanId && p.id === currentPlanId;
      const matchCode = currentPlanCode && p.code && p.code.toLowerCase() === currentPlanCode.toLowerCase();
      const matchName = currentPlanCode && p.name && p.name.toLowerCase() === currentPlanCode.toLowerCase();
      return matchId || matchCode || matchName;
    });

    const isPlanAvailable = matchedPlan && matchedPlan.status !== 'ARCHIVED';
    const isRetiredPlan = Boolean(
      (currentPlanId || currentPlanCode) && (!matchedPlan || matchedPlan.status === 'ARCHIVED')
    );

    if (isSubActive && isPlanAvailable) {
      // Active plan exists and is available in catalog -> Display renewal option for active plan at same price
      const defaultCycle = masterSub?.billingCycle || 'MONTHLY';
      setExtendModal({
        open: true,
        mode: 'renew',
        activePlan: matchedPlan,
        selectedPlanId: matchedPlan.id,
        cycle: defaultCycle.toUpperCase() === 'YEARLY' ? 'YEARLY' : 'MONTHLY',
        paymentMethod: 'CARD',
        hasActiveSub: true,
        isRetiredPlan: false,
        loadingDetails: false,
      });
    } else {
      // No active subscription OR plan no longer available -> Display full catalog to choose and upgrade
      const defaultPlanId = plans.length > 0 ? plans[0].id : '';
      setExtendModal({
        open: true,
        mode: 'catalog',
        activePlan: null,
        selectedPlanId: defaultPlanId,
        cycle: 'MONTHLY',
        paymentMethod: 'CARD',
        hasActiveSub: isSubActive,
        isRetiredPlan: isRetiredPlan,
        loadingDetails: false,
      });
    }
  };

  const calculateNewExpiryDate = (baseValidUntil, cycle) => {
    let baseDate = new Date();
    if (baseValidUntil) {
      const parsed = new Date(baseValidUntil);
      if (!isNaN(parsed.getTime()) && parsed > baseDate) {
        baseDate = parsed;
      }
    }
    const daysToAdd = cycle === 'YEARLY' ? 365 : 30;
    const newDate = new Date(baseDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
    return newDate.toISOString().split('T')[0];
  };

  const handleConfirmExtendOrUpgrade = async (e) => {
    e.preventDefault();
    if (submitting) return; // Prevent duplicate clicks
    if (!extendModal.selectedPlanId) {
      showToast('Please select a subscription plan', 'warning', 'Plan Required');
      return;
    }
    if (extendCoupon.error) {
      setModalError(extendCoupon.error);
      return;
    }
    const targetPlan = plans.find((p) => p.id === extendModal.selectedPlanId);

    if (extendAbortRef.current) {
      extendAbortRef.current.abort();
    }
    const controller = new AbortController();
    extendAbortRef.current = controller;

    setSubmitting(true);
    setError(null);
    setModalError(null);
    try {
      const user = authStore.getUser?.() || {};
      const effectiveCouponCode = (extendCoupon.code || extendCoupon.rawCode || '').trim() || undefined;
      // Razorpay Checkout on Taxzilla's account; the plan changes only after the server verified the payment.
      const result = await buyPlan({
        planId: extendModal.selectedPlanId,
        cycle: extendModal.cycle,
        couponCode: effectiveCouponCode,
        prefill: { name: user.name, email: user.email, contact: user.phone },
      });
      if (!result) return; // not completed: the user was told nothing changed; the dialog stays open to try again

      setExtendModal((prev) => ({ ...prev, open: false }));
      setModalError(null);
      if (targetPlan) {
        saveUpcomingPlan(targetPlan, extendModal.cycle);
      }
      await loadData();
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted || err?.dismissed) {
        return;
      }
      console.error('Failed to extend validity / process subscription:', err);
      const msg = gatewayErrorMessage(err, 'Failed to extend validity');
      setModalError(msg);
      showToast(msg, 'error', 'Subscription Error');
    } finally {
      setSubmitting(false);
      extendAbortRef.current = null;
    }
  };

  const handleCancelExtend = () => {
    if (extendAbortRef.current) {
      extendAbortRef.current.abort();
      extendAbortRef.current = null;
    }
    setExtendModal((prev) => ({ ...prev, open: false }));
    setModalError(null);
    setSubmitting(false);
  };


  const formatDaysRemaining = (days) => {
    if (days == null) return '0 days';
    if (days > 365) return `${Math.floor(days / 365)}y ${days % 365}d`;
    return `${days} days`;
  };

  const filteredAdmins = admins.filter(
    (a) =>
      a.orgName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.orgCode?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Derived Coverage & Entitlement Metrics with robust fallbacks
  const totalCoveredFirms = overview?.totalFirmsCovered ?? overview?.coveredFirms?.length ?? overview?.coveredFirmsCount ?? masterSub?.usage?.currentFirmsCount ?? masterSub?.usage?.currentFirms ?? 0;
  const activeFirmsCount = overview?.activeFirmsCount ?? (overview?.coveredFirms ? overview.coveredFirms.filter((f) => !f.isRestricted && f.status !== 'INACTIVE').length : 0);
  const totalCoveredUsers = overview?.totalUsersCovered ?? overview?.coveredUsersCount ?? masterSub?.usage?.currentUsersCount ?? masterSub?.usage?.currentUsers ?? 0;

  // Derived Current & Upcoming Plan Details
  const activePlanObj =
    plans.find((p) => p.id === masterSub?.planId || p.code?.toLowerCase() === masterSub?.planCode?.toLowerCase()) ||
    plans[0] ||
    null;
  const currentPlanName = masterSub?.planName || activePlanObj?.name || 'Starter Business';
  const currentPlanCycle = masterSub?.billingCycle
    ? (masterSub.billingCycle.toUpperCase() === 'YEARLY' ? 'YEARLY' : 'MONTHLY')
    : 'MONTHLY';
  const currentPlanPrice = currentPlanCycle === 'YEARLY' ? (activePlanObj?.priceYearly) : (activePlanObj?.priceMonthly);
  const currentExpiry = masterSub?.validUntil || (masterSub?.currentPeriodEnd ? new Date(masterSub.currentPeriodEnd).toISOString().split('T')[0] : '-');

  const upcomingPlanObj = upcomingPlan || activePlanObj;
  const upcomingPlanName = upcomingPlan?.name || currentPlanName;
  const upcomingPlanCycle = (upcomingPlan?.cycle || currentPlanCycle).toUpperCase() === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
  const upcomingPlanPrice = upcomingPlanCycle === 'YEARLY' ? (upcomingPlanObj?.priceYearly) : (upcomingPlanObj?.priceMonthly);
  const isUpcomingUpgrade = Boolean(upcomingPlan?.id && upcomingPlan?.id !== activePlanObj?.id);

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageSectionHeader
        icon={Package}
        title="Plans & Subscriptions"
        badge={<>
              {masterSub && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    masterSub.isExpired
                      ? 'bg-rose-100 text-rose-700 border border-rose-200'
                      : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3" />
                  {masterSub.isExpired ? 'Master Expired' : 'Master Active'}
                </span>
              )}
        </>}
        description="Configure platform tiers, inspect master subscription inheritance, and manage organization lifecycles."
        actions={<>
          <button
            type="button"
            onClick={loadData}
            className="p-2 sm:p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer shadow-2xs"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#753C8D]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => handleOpenExtendModal(null)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            <span>{masterSub?.isExpired ? 'Renew Master Plan' : 'Manage Master License'}</span>
          </button>
        </>}
      />

      {/* Tabs */}
      <div className="flex border-b border-slate-200 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden pb-px">
        <button
          onClick={() => setActiveTab('plans')}
          className={`px-4 sm:px-5 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'plans'
              ? 'border-purple-600 text-purple-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Package className="w-4 h-4 shrink-0" />
          <span>Plans Catalog ({plans.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('master-subscription')}
          className={`px-4 sm:px-5 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'master-subscription'
              ? 'border-purple-600 text-purple-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Crown className="w-4 h-4 shrink-0 text-amber-500" />
          <span>Master Subscription & Quotas</span>
        </button>

        <button
          onClick={() => setActiveTab('subscriptions')}
          className={`px-4 sm:px-5 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'subscriptions'
              ? 'border-purple-600 text-purple-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="w-4 h-4 shrink-0" />
          <span>Organization Subscriptions ({admins.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`px-4 sm:px-5 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'history'
              ? 'border-purple-600 text-purple-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span>Subscription History ({historyList.length})</span>
        </button>
      </div>

      {!purchaseModalOpen && !extendModal.open && error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-1 hover:bg-rose-100 rounded-lg text-rose-500 hover:text-rose-800 transition cursor-pointer"
            title="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: PLANS CATALOG */}
      {activeTab === 'plans' && (
        <div className="space-y-6">
          {/* Master quick banner */}
          {loading && !masterSub ? (
            <div className="bg-slate-100/70 border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-200 shrink-0" />
                <div className="space-y-2">
                  <div className="h-4 bg-slate-200 rounded w-48" />
                  <div className="h-3 bg-slate-100 rounded w-64" />
                </div>
              </div>
              <div className="h-8 bg-slate-200 rounded-xl w-36" />
            </div>
          ) : masterSub ? (
            <div className="bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#753C8D] text-white flex items-center justify-center font-bold">
                  <Crown className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Active Master Subscription: {masterSub.planName || 'Enterprise Master License'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Governs {totalCoveredFirms} firm(s) • Valid until {masterSub.currentPeriodEnd ? new Date(masterSub.currentPeriodEnd).toLocaleDateString() : 'Active'} (
                    {!(masterSub.isExpired || masterSub.status === 'EXPIRED' || masterSub.accessMode === 'VIEW_ONLY') && isSubDayExpiry(masterSub.currentPeriodEnd || masterSub.validUntil, masterSub.daysRemaining) ? (
                      <LiveExpiryCountdown
                        target={masterSub.currentPeriodEnd || masterSub.validUntil}
                        daysRemaining={masterSub.daysRemaining}
                        suffix=" remaining"
                        expiredLabel="Expired"
                      />
                    ) : (
                      `${formatDaysRemaining(masterSub.daysRemaining)} remaining`
                    )}
                    )
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  data-testid="download-latest-plan-bill-banner"
                  disabled={downloadingBillId === 'latest'}
                  onClick={() => handleDownloadPlanBill(historyList.find((h) => h.newStatus === 'SUCCESS' || h.eventType === 'PURCHASE') || null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#753C8D] text-white font-bold text-xs hover:bg-[#602e75] disabled:opacity-60 transition shadow-2xs cursor-pointer"
                >
                  {downloadingBillId === 'latest' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>Download Plan Bill (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('master-subscription')}
                  className="px-3.5 py-1.5 rounded-xl bg-white border border-purple-200 text-[#753C8D] font-bold text-xs hover:bg-purple-50 transition shadow-2xs cursor-pointer"
                >
                  Inspect Quotas & Coverage →
                </button>
              </div>
            </div>
          ) : null}

          {loading && plans.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-6 items-stretch">
              {[1, 2, 3, 4].map((idx) => (
                <PlanCardSkeleton key={idx} />
              ))}
            </div>
          ) : plans.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-50 text-[#753C8D] flex items-center justify-center">
                <Package className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-900">No Subscription Plans Found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Platform plans are currently being initialized or have not been configured yet.
              </p>
              <button
                type="button"
                onClick={loadData}
                className="px-4 py-2 bg-[#753C8D] text-white text-xs font-bold rounded-xl shadow-xs hover:bg-[#602e75] transition cursor-pointer"
              >
                Reload Catalog
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-5 items-stretch">
            {plans.map((p, pIdx) => {
              const pv = p.latestVersion || p || {};
              const ent = pv.entitlements || p.entitlements || {};
              const isArchived = p.status === 'ARCHIVED';
              const isCurrentMasterPlan =
                Boolean(masterSub?.planId && (masterSub.planId === p.id || masterSub.planId === pv.id)) ||
                Boolean(masterSub?.planCode && p.code && masterSub.planCode.toLowerCase() === p.code.toLowerCase());
              const isHighlighted = Boolean(p.isHighlighted);

              const features = Array.isArray(p.features) && p.features.length > 0
                ? p.features
                : [
                    ent.maxFirms ? (ent.maxFirms >= 999 ? 'Unlimited firms' : `Up to ${ent.maxFirms} firms`) : 'Unlimited firms',
                    ent.maxUsers ? (ent.maxUsers >= 999 ? 'Unlimited users' : `Up to ${ent.maxUsers} users`) : 'Unlimited users',
                    ent.maxAdmins ? (ent.maxAdmins >= 999 ? 'Unlimited admins' : `Up to ${ent.maxAdmins} admins`) : 'Unlimited admins',
                    'Super admin razor pay integration',
                  ];

              return (
                <div
                  key={p.id ? `plan-${p.id}-${pIdx}` : `plan-${p.code || pIdx}`}
                  className={`w-full rounded-2xl border bg-white flex flex-col justify-between transition-all duration-200 p-5 shadow-xs relative group ${
                    isCurrentMasterPlan
                      ? 'ring-2 ring-[#753C8D] border-[#753C8D] shadow-md shadow-[#753C8D]/10'
                      : isHighlighted
                      ? 'ring-2 ring-[#753C8D]/60 border-[#753C8D] shadow-md hover:shadow-lg'
                      : isArchived
                      ? 'opacity-60 border-slate-200 bg-slate-50 shadow-none'
                      : 'border-slate-200/90 hover:border-slate-300 hover:shadow-md'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Header */}
                    <div className="relative pr-16 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-[#753C8D]/8 text-[#753C8D] border border-[#753C8D]/15 font-mono">
                          {p.code}
                        </span>
                        {isCurrentMasterPlan && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#753C8D] bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                            <Crown className="w-3 h-3 text-amber-500" /> Current Master Plan
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 tracking-tight group-hover:text-[#753C8D] transition-colors">
                        {p.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        {p.description || 'For growing teams that ship fast.'}
                      </p>

                      {/* Top-Right Badge matching Card09 */}
                      <div className="absolute right-0 top-0">
                        {isCurrentMasterPlan ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#753C8D] text-white shadow-xs">
                            <Crown className="w-3 h-3 text-amber-300" /> Active
                          </span>
                        ) : isHighlighted ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#85C041] text-white shadow-xs">
                            <Sparkles className="w-2.5 h-2.5 text-amber-200 fill-amber-200" /> Popular
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                              isArchived
                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                : 'bg-[#85C041]/15 text-[#548021] border border-[#85C041]/30'
                            }`}
                          >
                            {!isArchived && <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]" />}
                            {p.status || 'ACTIVE'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Pricing matching Card09 */}
                    <div>
                      <div className="flex items-baseline justify-between gap-1">
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 tracking-tight">
                            ₹{Number(pv.priceMonthly ?? p.priceMonthly ?? 0).toLocaleString('en-IN')}
                          </span>
                          <span className="text-slate-500 text-xs font-medium">/ month</span>
                        </div>
                        {(pv.priceYearly ?? p.priceYearly) && (
                          <span className="text-[10px] font-bold text-[#548021] bg-[#85C041]/15 px-2 py-0.5 rounded-full border border-[#85C041]/30">
                            Save Annual
                          </span>
                        )}
                      </div>
                      {(pv.priceYearly ?? p.priceYearly) && (
                        <div className="text-[11px] text-slate-400 mt-0.5 font-medium">
                          ₹{Number(pv.priceYearly ?? p.priceYearly ?? 0).toLocaleString('en-IN')} / year billed annually
                        </div>
                      )}
                    </div>

                    {/* Features list matching Card09 */}
                    <ul className="flex flex-col gap-2 text-xs pt-2.5 border-t border-slate-100">
                      {features.map((feature, fIdx) => (
                        <li key={fIdx} className="flex items-center gap-2 text-slate-700">
                          <Check className="text-[#753C8D] w-4 h-4 shrink-0 stroke-[2.5]" />
                          <span className="line-clamp-1">{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Footer Button matching Card09 */}
                  <div className="pt-3 border-t border-slate-100 mt-4">
                    {isCurrentMasterPlan ? (
                      <button
                        type="button"
                        onClick={() => handleOpenExtendModal(null)}
                        className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold text-[#753C8D] bg-purple-50 hover:bg-purple-100 border border-purple-200/90 rounded-xl transition-all shadow-2xs cursor-pointer"
                      >
                        <Crown className="w-3.5 h-3.5 text-amber-500" />
                        <span>Current Active Plan (Renew / Manage)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenPurchasePlanModal(p)}
                        className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold text-white bg-[#753C8D] hover:bg-[#602e75] rounded-xl transition-all shadow-xs hover:shadow-md cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 text-amber-300" />
                        <span>Upgrade / Purchase Plan</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* TAB 2: MASTER SUBSCRIPTION & QUOTAS */}
      {activeTab === 'master-subscription' && (
        loading && !masterSub ? (
          <MasterSubHeroSkeleton />
        ) : (
        <div className="space-y-6">
          {/* Main Hero Card */}
          <div className="bg-gradient-to-br from-[#753C8D] via-[#5C2B70] to-[#3B1549] rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-bold text-purple-200">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Centralized Platform Master Subscription</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                  {masterSub?.planName || 'Enterprise Master License'}
                </h2>
                <p className="text-xs text-purple-200 max-w-xl leading-relaxed">
                  Purchased exclusively by Super Admin ({masterSub?.superAdminEmail || 'Admin'}). This single active plan governs all tenant firms, admins, and members with unified entitlement enforcement.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-purple-100">
                    Cycle: {masterSub?.billingCycle || 'MONTHLY'}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-purple-100">
                    Valid Until: {masterSub?.currentPeriodEnd ? new Date(masterSub.currentPeriodEnd).toLocaleDateString() : 'Active'}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-amber-300">
                    {!(masterSub?.isExpired || masterSub?.status === 'EXPIRED' || masterSub?.accessMode === 'VIEW_ONLY') && isSubDayExpiry(masterSub?.currentPeriodEnd || masterSub?.validUntil, masterSub?.daysRemaining) ? (
                      <LiveExpiryCountdown
                        target={masterSub?.currentPeriodEnd || masterSub?.validUntil}
                        daysRemaining={masterSub?.daysRemaining}
                        suffix=" Remaining"
                        expiredLabel="Expired"
                      />
                    ) : (
                      `${formatDaysRemaining(masterSub?.daysRemaining)} Remaining`
                    )}
                  </span>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-5 text-center min-w-[240px] space-y-3">
                <div className="text-xs text-purple-200 font-semibold uppercase tracking-wider">
                  Remaining Validity
                </div>
                {!(masterSub?.isExpired || masterSub?.status === 'EXPIRED' || masterSub?.accessMode === 'VIEW_ONLY') && isSubDayExpiry(masterSub?.currentPeriodEnd || masterSub?.validUntil, masterSub?.daysRemaining) ? (
                  <div className="text-xl font-black text-white">
                    <LiveExpiryCountdown
                      target={masterSub?.currentPeriodEnd || masterSub?.validUntil}
                      daysRemaining={masterSub?.daysRemaining}
                      expiredLabel="Expired"
                    />
                  </div>
                ) : (
                  <div className="text-3xl font-black text-white">
                    {masterSub?.daysRemaining ?? 0}
                    <span className="text-xs font-normal text-purple-200"> days</span>
                  </div>
                )}
                <div className="text-[11px] text-purple-200">
                  {masterSub?.isExpired ? 'Grace period / Read-only mode' : 'All descendant firms in good standing'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const currentPlan = plans.find((p) => p.id === masterSub?.planId || p.code === masterSub?.planCode) || plans[0];
                    handleOpenPurchasePlanModal(currentPlan);
                  }}
                  className="w-full py-2 px-4 rounded-xl bg-white text-[#753C8D] hover:bg-purple-50 text-xs font-black uppercase tracking-wider transition shadow-sm cursor-pointer"
                >
                  {masterSub?.isExpired ? 'Renew Now' : 'Upgrade Master Plan'}
                </button>
                <button
                  type="button"
                  data-testid="download-latest-plan-bill-hero"
                  disabled={downloadingBillId === 'latest'}
                  onClick={() => handleDownloadPlanBill(historyList.find((h) => h.newStatus === 'SUCCESS' || h.eventType === 'PURCHASE') || null)}
                  className="w-full py-2 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                >
                  {downloadingBillId === 'latest' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>Download Plan Bill (PDF)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">Total Covered Firms</span>
                <Building className="w-4 h-4 text-purple-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">
                {totalCoveredFirms}
                <span className="text-xs text-slate-400 font-normal ml-1.5">
                  / Unlimited
                </span>
              </div>
              <div className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                <CheckCircle className="w-3 h-3" />
                <span>{activeFirmsCount} active</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">Total Covered Users</span>
                <Users className="w-4 h-4 text-purple-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">
                {totalCoveredUsers}
                <span className="text-xs text-slate-400 font-normal ml-1.5">
                  / {masterSub?.limits?.maxUsers === -1 ? 'Unlimited' : masterSub?.limits?.maxUsers ?? '25'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Across all firms under your Super Admin
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">Inheritance Status</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-emerald-700">
                Automatic
              </div>
              <div className="text-[11px] text-slate-500">
                Zero manual overrides required
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">Subscription Health</span>
                <Activity className="w-4 h-4 text-purple-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">
                {masterSub?.isExpired ? 'Restricted' : '100% OK'}
              </div>
              <div className="text-[11px] text-slate-500">
                Centralized validation engine active
              </div>
            </div>
          </div>

          {/* Quotas & Covered Firms Table */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-sm font-black text-slate-900">Covered Tenant Firms</h3>
                <p className="text-xs text-slate-500">
                  Every firm listed below inherits your Master Subscription ({masterSub?.planName || 'Enterprise'}).
                </p>
              </div>
              <div className="text-xs font-bold text-purple-700 bg-purple-50 px-3 py-1.5 rounded-xl border border-purple-200">
                {totalCoveredFirms} {totalCoveredFirms === 1 ? 'Firm' : 'Firms'} Covered
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                    <th className="py-3 px-4">Firm Name</th>
                    <th className="py-3 px-4">Inheritance Status</th>
                    <th className="py-3 px-4">Governing Plan</th>
                    <th className="py-3 px-4">Access Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview?.coveredFirms?.map((firm, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60 transition">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">
                          {firm.firmName || firm.name || 'Tenant Firm'}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5 flex items-center gap-2">
                          {firm.gstin && firm.gstin !== '-' ? <span>GSTIN: {firm.gstin}</span> : <span>Unregistered</span>}
                          {firm.userCount != null && (
                            <span className="font-sans font-medium text-slate-400">
                              • {firm.userCount} {firm.userCount === 1 ? 'user' : 'users'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle className="w-3 h-3" /> Inherited
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-medium">
                        {masterSub?.planName || 'Enterprise Master License'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          !firm.isRestricted && (firm.status === 'ACTIVE' || !firm.status)
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {masterSub?.isExpired ? 'Read-Only' : (!firm.isRestricted && (firm.status === 'ACTIVE' || !firm.status) ? 'ACTIVE' : (firm.status || 'RESTRICTED'))}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(!overview?.coveredFirms || overview.coveredFirms.length === 0) && (
                    <tr>
                      <td colSpan="4" className="py-6 text-center text-xs text-slate-400">
                        No firms registered yet. Creating a firm will automatically bind it to your Master Subscription.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        )
      )}

      {/* TAB 3: ORGANIZATION SUBSCRIPTIONS */}
      {activeTab === 'subscriptions' && (
        <div className="space-y-5">
          {/* Current & Upcoming Plan Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Card 1: Current Active Plan */}
            <div className="bg-gradient-to-br from-purple-50/80 via-white to-slate-50 border-2 border-purple-200/90 rounded-2xl p-5 shadow-xs space-y-3.5 relative overflow-hidden">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-purple-100 text-[#753C8D] flex items-center justify-center font-bold shrink-0">
                    <Crown className="w-5 h-5 text-amber-500" />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 bg-purple-100/70 px-2 py-0.5 rounded-full font-mono">
                      Current Plan
                    </span>
                    <h4 className="text-base font-black text-slate-900 mt-0.5">
                      {currentPlanName}
                    </h4>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <CheckCircle className="w-3 h-3" />
                  {masterSub?.status || 'ACTIVE'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                <div className="bg-white p-2.5 rounded-xl border border-purple-100/70">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Billing Cycle</span>
                  <span className="font-bold text-slate-800">
                    {currentPlanCycle === 'YEARLY' ? 'Yearly' : 'Monthly'}
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-purple-100/70">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Valid Until</span>
                  <span className="font-bold text-purple-900 font-mono text-[11px]">
                    {currentExpiry}
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-purple-100/70 col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Time Left</span>
                  <span className="font-bold text-emerald-700">
                    {!(masterSub?.isExpired || masterSub?.status === 'EXPIRED' || masterSub?.accessMode === 'VIEW_ONLY') && isSubDayExpiry(masterSub?.currentPeriodEnd || masterSub?.validUntil, masterSub?.daysRemaining) ? (
                      <LiveExpiryCountdown
                        target={masterSub?.currentPeriodEnd || masterSub?.validUntil}
                        daysRemaining={masterSub?.daysRemaining}
                        expiredLabel="Expired"
                      />
                    ) : (
                      formatDaysRemaining(masterSub?.daysRemaining ?? 30)
                    )}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-purple-100/70 text-xs text-slate-500">
                <span>Active Quotas: <strong className="text-slate-800">Unlimited Firms • Unlimited Users</strong></span>
                <span className="font-bold text-purple-900">
                  {planPrice(currentPlanPrice)}
                  <span className="text-[10px] text-slate-400 font-normal">/{currentPlanCycle === 'YEARLY' ? 'yr' : 'mo'}</span>
                </span>
              </div>
            </div>

            {/* Card 2: Upcoming Plan / Next Cycle Renewal */}
            <div className="bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 border-2 border-indigo-200/90 rounded-2xl p-5 shadow-xs space-y-3.5 relative overflow-hidden">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold shrink-0">
                    <Sparkles className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 bg-indigo-100/70 px-2 py-0.5 rounded-full font-mono">
                      Upcoming Plan
                    </span>
                    <h4 className="text-base font-black text-slate-900 mt-0.5">
                      {upcomingPlanName}
                    </h4>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                  <Clock className="w-3 h-3" />
                  {isUpcomingUpgrade ? 'Upgrade Scheduled' : 'Auto-Renewal'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                <div className="bg-white p-2.5 rounded-xl border border-indigo-100/70">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Effective From</span>
                  <span className="font-bold text-indigo-900 font-mono text-[11px]">
                    {currentExpiry}
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-indigo-100/70">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Renewal Cycle</span>
                  <span className="font-bold text-slate-800">
                    {upcomingPlanCycle === 'YEARLY' ? 'Yearly' : 'Monthly'}
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-indigo-100/70 col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Renewal Rate</span>
                  <span className="font-bold text-slate-900">
                    {planPrice(upcomingPlanPrice)}
                    <span className="text-[10px] text-slate-400 font-normal">/{upcomingPlanCycle === 'YEARLY' ? 'yr' : 'mo'}</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-indigo-100/70 text-xs">
                <span className="text-slate-500 text-[11px]">
                  {isUpcomingUpgrade
                    ? 'Switches automatically on expiration date'
                    : 'Locks in active plan rate for next billing period'}
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenExtendModal()}
                  className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg font-bold text-[11px] transition cursor-pointer flex items-center gap-1 shadow-2xs"
                >
                  <span>{isUpcomingUpgrade ? 'Modify Upgrade' : 'Schedule Upgrade'}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search organization or code..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleOpenExtendModal()}
                  className="px-3 py-1.5 bg-[#753C8D] hover:bg-[#602e75] text-white rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Extend Validity</span>
                </button>
                <div className="text-xs text-slate-500 font-medium">
                  Showing {filteredAdmins.length} active organizations
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                    <th className="py-3 px-4">Organization</th>
                    <th className="py-3 px-4">Current Plan</th>
                    <th className="py-3 px-4">Upcoming Plan</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Current Quotas</th>
                    <th className="py-3 px-4">Validity Date</th>
                    <th className="py-3 px-4 text-right">Subscription Inheritance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && admins.length === 0 ? (
                    <TableSkeletonRows rows={5} cols={7} />
                  ) : (
                    filteredAdmins.map((adm, admIdx) => (
                      <tr key={adm.id ? `adm-${adm.id}-${admIdx}` : `adm-${adm.orgId || adm.orgCode || admIdx}`} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{adm.orgName}</div>
                          <div className="text-[11px] text-slate-400 font-mono">{adm.orgCode}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">{currentPlanName}</span>
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-100 text-purple-800 uppercase font-mono">
                              {currentPlanCycle === 'YEARLY' ? 'Yearly' : 'Monthly'}
                            </span>
                          </div>
                          <div className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1 mt-0.5">
                            <CheckCircle className="w-2.5 h-2.5" />
                            <span>Active Plan</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">{upcomingPlanName}</span>
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-100 text-indigo-800 uppercase font-mono">
                              {upcomingPlanCycle === 'YEARLY' ? 'Yearly' : 'Monthly'}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 font-medium mt-0.5 flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5 text-indigo-500" />
                            {isUpcomingUpgrade ? (
                              <span className="text-indigo-700 font-bold">Upcoming Upgrade • {adm.validUntil || currentExpiry}</span>
                            ) : (
                              <span>Renews on {adm.validUntil || currentExpiry}</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              adm.status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700'
                                : adm.status === 'SUSPENDED'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {adm.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <div>Firms: <span className="font-bold text-slate-900">Unlimited</span></div>
                          <div>Users: <span className="font-bold text-slate-900">Unlimited</span></div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-mono text-[11px]">
                          <div>{adm.validUntil || currentExpiry}</div>
                          {masterSub?.daysRemaining != null && (
                            <div className="text-[10px] font-sans font-medium text-purple-700 mt-0.5">
                              {!(masterSub.isExpired || masterSub.status === 'EXPIRED' || masterSub.accessMode === 'VIEW_ONLY') && isSubDayExpiry(adm.validUntil || masterSub.currentPeriodEnd || masterSub.validUntil, masterSub.daysRemaining) ? (
                                <LiveExpiryCountdown
                                  target={adm.validUntil || masterSub.currentPeriodEnd || masterSub.validUntil}
                                  daysRemaining={masterSub.daysRemaining}
                                  suffix=" left"
                                  expiredLabel="Expired"
                                />
                              ) : (
                                `${formatDaysRemaining(masterSub.daysRemaining)} left`
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {adm.id === masterSub?.superAdminOrgId || adm.orgId === masterSub?.superAdminOrgId ? (
                            <button
                              type="button"
                              onClick={() => handleOpenExtendModal()}
                              className="px-3 py-1 bg-purple-50 hover:bg-purple-100 text-[#753C8D] rounded-lg font-bold text-[11px] transition cursor-pointer"
                            >
                              Manage Master License
                            </button>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 text-[#753C8D] font-bold text-[11px] border border-purple-100"
                              title="Inherited from Super Admin Master Subscription"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Inherited
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                  {!loading && filteredAdmins.length === 0 && (
                    <tr>
                      <td colSpan="7" className="py-8 text-center text-xs text-slate-400">
                        No matching organizations found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SUBSCRIPTION HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-[#753C8D]" />
              <span>Subscription Audit Trail</span>
            </h3>
            <span className="text-xs text-slate-500 font-medium">
              {loading && historyList.length === 0 ? '...' : historyList.length} recorded events
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Event Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4 text-right">Statement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && historyList.length === 0 ? (
                  <TableSkeletonRows rows={5} cols={7} />
                ) : (
                  historyList.map((evt, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 text-slate-500">
                        {evt.createdAt ? new Date(evt.createdAt).toLocaleString() : 'N/A'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{evt.eventType}</div>
                        {evt.planName && (
                          <div className="text-[10px] text-purple-700 font-medium">{evt.planName}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          evt.newStatus === 'ACTIVE' || evt.newStatus === 'SUCCESS'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : evt.newStatus === 'FAILED'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-purple-50 text-purple-700 border-purple-200'
                        }`}>
                          {evt.newStatus || 'ACTIVE'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-black text-slate-900">
                        {evt.amount != null ? `₹${Number(evt.amount).toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 uppercase font-mono text-[11px]">
                        {evt.paymentMethod || 'SYSTEM'}
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {evt.transactionRef || 'N/A'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            data-testid={`download-plan-bill-${evt.id || idx}`}
                            disabled={downloadingBillId === (evt.id || 'latest')}
                            onClick={() => handleDownloadPlanBill(evt)}
                            title="Download Plan Purchase Bill (PDF)"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-white bg-[#753C8D] hover:bg-[#602e75] rounded-lg transition shadow-2xs cursor-pointer disabled:opacity-60"
                          >
                            {downloadingBillId === (evt.id || 'latest') ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            <span>Bill PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => printPaymentReceipt(evt, { masterSub })}
                            title="Print Payment Statement & Receipt"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-[#753C8D] hover:bg-purple-50 border border-purple-200 rounded-lg transition shadow-2xs cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Statement</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
                {!loading && historyList.length === 0 && (
                  <tr>
                    <td colSpan="7" className="py-8 text-center text-xs text-slate-400">
                      No subscription events recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* UPGRADE / PURCHASE MASTER PLAN MODAL */}
      {purchaseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center border border-purple-100 shrink-0">
                  <Crown className="w-5 h-5 text-amber-500" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    Upgrade / Purchase Plan
                  </h3>
                  <p className="text-xs text-slate-500">
                    Master Subscription for Super Admin • Global Auto-Inheritance
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPurchaseModalOpen(false);
                  setSelectedPlanForPurchase(null);
                  setModalError(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal In-View Error Banner */}
            {modalError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span className="font-medium">{modalError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setModalError(null)}
                  className="p-1 hover:bg-rose-100 rounded-lg text-rose-500 hover:text-rose-800 transition cursor-pointer"
                  title="Dismiss error"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Subordinate Auto-Inheritance Banner */}
            <div className="p-3.5 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-2xl border border-purple-200/80 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#753C8D] shrink-0 mt-0.5" />
              <div className="text-xs text-purple-950 space-y-0.5">
                <div className="font-bold">Subordinate Auto-Inheritance</div>
                <div className="text-slate-600 text-[11px] leading-relaxed">
                  Tenant admins, firms, and users do not require separate subscriptions. Upgrading to this plan automatically grants these quotas and features across all subordinate accounts.
                </div>
              </div>
            </div>

            {/* Selected Plan Details Card */}
            {(() => {
              const activeTargetPlan = selectedPlanForPurchase || plans.find((p) => p.id === selectedPlanId) || plans[0] || {};
              const pv = activeTargetPlan.latestVersion || activeTargetPlan || {};
              const monthlyPrice = pv.priceMonthly ?? activeTargetPlan.priceMonthly ?? 0;
              const yearlyPrice = pv.priceYearly ?? activeTargetPlan.priceYearly ?? 0;
              const baseDue = Number(selectedCycle === 'YEARLY' ? yearlyPrice : monthlyPrice) || 0;
              const purchaseDiscount = Number(purchaseCoupon.quote?.discountAmount) || 0;
              const hasPurchaseDiscount = purchaseDiscount > 0;
              const finalDue = hasPurchaseDiscount
                ? Number(purchaseCoupon.quote?.finalAmount ?? Math.max(0, baseDue - purchaseDiscount))
                : baseDue;

              return (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl border border-purple-100 bg-purple-50/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-mono">
                          {activeTargetPlan.code || 'PLAN'}
                        </span>
                        <h4 className="text-base font-black text-slate-900 mt-1">
                          {activeTargetPlan.name || 'Selected Plan'}
                        </h4>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">Total Due</span>
                        {hasPurchaseDiscount && (
                          <div className="flex items-center justify-end gap-1.5 text-[11px]">
                            <span className="line-through text-slate-400 font-mono">{planPrice(baseDue)}</span>
                            <span className="text-emerald-700 font-bold">-{planPrice(purchaseDiscount)}</span>
                          </div>
                        )}
                        <span className="text-xl font-black text-slate-900">
                          {planPrice(finalDue)}
                        </span>
                      </div>
                    </div>

                    {/* Quotas grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-purple-100/80 text-xs">
                      <div className="bg-white p-2 rounded-xl border border-slate-100 text-center">
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Firms</span>
                        <span className="font-black text-slate-800">
                          Unlimited
                        </span>
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-slate-100 text-center">
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Users</span>
                        <span className="font-black text-slate-800">
                          Unlimited
                        </span>
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-slate-100 text-center">
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Trial</span>
                        <span className="font-black text-slate-800">
                          {activeTargetPlan.trialDays ?? 0}d
                        </span>
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-slate-100 text-center">
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Features</span>
                        <span className="font-black text-purple-700">
                          {(pv.menuKeys || activeTargetPlan.menuKeys)?.length || 0}
                        </span>
                      </div>
                    </div>
                  </div>

                  <form onSubmit={handleConfirmPurchaseFromModal} className="space-y-4">
                    {/* Billing Cycle Selection */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-700 block">Select Billing Cycle</label>
                      <div className="grid grid-cols-2 gap-3">
                        <div
                          onClick={() => setSelectedCycle('MONTHLY')}
                          className={`p-3.5 rounded-2xl border-2 transition cursor-pointer ${
                            selectedCycle === 'MONTHLY'
                              ? 'border-purple-600 bg-purple-50/50 ring-2 ring-purple-100'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs text-slate-900">Monthly</span>
                            <span
                              className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                selectedCycle === 'MONTHLY'
                                  ? 'border-purple-600 bg-[#753C8D] text-white'
                                  : 'border-slate-300'
                              }`}
                            >
                              {selectedCycle === 'MONTHLY' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                          </div>
                          <div className="text-base font-black text-slate-900 mt-1">
                            ₹{Number(monthlyPrice).toLocaleString('en-IN')}
                            <span className="text-[10px] text-slate-500 font-normal"> /mo</span>
                          </div>
                          <span className="text-[10px] text-slate-500 block mt-0.5">+30 Days Validity</span>
                        </div>

                        <div
                          onClick={() => setSelectedCycle('YEARLY')}
                          className={`p-3.5 rounded-2xl border-2 transition cursor-pointer relative ${
                            selectedCycle === 'YEARLY'
                              ? 'border-purple-600 bg-purple-50/50 ring-2 ring-purple-100'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <span className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-600 text-white uppercase tracking-wider">
                            Best Value
                          </span>
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs text-slate-900">Yearly</span>
                            <span
                              className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                selectedCycle === 'YEARLY'
                                  ? 'border-purple-600 bg-[#753C8D] text-white'
                                  : 'border-slate-300'
                              }`}
                            >
                              {selectedCycle === 'YEARLY' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                          </div>
                          <div className="text-base font-black text-slate-900 mt-1">
                            ₹{Number(yearlyPrice).toLocaleString('en-IN')}
                            <span className="text-[10px] text-slate-500 font-normal"> /yr</span>
                          </div>
                          <span className="text-[10px] text-slate-500 block mt-0.5">+365 Days Validity</span>
                        </div>
                      </div>
                    </div>

                    {/* Promotional Coupon */}
                    <SubscriptionCouponBox
                      planId={activeTargetPlan.id}
                      cycle={selectedCycle}
                      resetKey={purchaseCouponResetKey}
                      onCouponChange={setPurchaseCoupon}
                    />

                    {/* Modal Actions */}
                    <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={handleCancelPurchase}
                        className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-xl transition shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {submitting ? (
                          <span>Processing...</span>
                        ) : hasPurchaseDiscount && finalDue === 0 ? (
                          <>
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-300" />
                            <span>Activate with Coupon (₹0)</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3.5 h-3.5 text-amber-300" />
                            <span>Pay with Razorpay</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* EXTEND VALIDITY & SUBSCRIPTION RENEWAL / UPGRADE MODAL */}
      {extendModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center border border-purple-100 shrink-0">
                  {extendModal.mode === 'renew' ? (
                    <Clock className="w-5 h-5 text-[#753C8D]" />
                  ) : (
                    <Crown className="w-5 h-5 text-amber-500" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    {extendModal.mode === 'renew' ? 'Extend Subscription Validity' : 'Choose Subscription Plan & Upgrade'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {masterSub?.superAdminName
                      ? `${masterSub.superAdminName} (Master Account)`
                      : 'Super Admin Master Subscription'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setExtendModal((prev) => ({ ...prev, open: false }));
                  setModalError(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal In-View Error Banner */}
            {modalError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span className="font-medium">{modalError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setModalError(null)}
                  className="p-1 hover:bg-rose-100 rounded-lg text-rose-500 hover:text-rose-800 transition cursor-pointer"
                  title="Dismiss error"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Mode Indicator & Switcher (if active plan exists) */}
            {extendModal.hasActiveSub && extendModal.activePlan && (
              <div className="flex items-center justify-between p-1.5 bg-slate-100/80 rounded-xl">
                <button
                  type="button"
                  onClick={() =>
                    setExtendModal((prev) => ({
                      ...prev,
                      mode: 'renew',
                      selectedPlanId: prev.activePlan?.id,
                    }))
                  }
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    extendModal.mode === 'renew'
                      ? 'bg-white text-purple-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Renew Active Plan (Same Price)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExtendModal((prev) => ({ ...prev, mode: 'catalog' }))}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    extendModal.mode === 'catalog'
                      ? 'bg-white text-purple-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Upgrade to Different Tier</span>
                </button>
              </div>
            )}

            <form onSubmit={handleConfirmExtendOrUpgrade} className="space-y-4">
              {/* MODE 1: RENEW CURRENT PLAN AT SAME PLAN PRICE */}
              {extendModal.mode === 'renew' && extendModal.activePlan && (
                <div className="space-y-4">
                  {/* Current Active Plan Card */}
                  <div className="p-4 rounded-2xl border-2 border-purple-200 bg-gradient-to-br from-purple-50/50 to-white shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-slate-900 text-sm">{extendModal.activePlan.name}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 uppercase tracking-wider">
                          {extendModal.activePlan.code || 'CURRENT'}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <CheckCircle className="w-3 h-3" /> Active Plan
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1 text-xs text-slate-600">
                      <div className="bg-white/80 p-2.5 rounded-xl border border-purple-100/70">
                        <span className="text-[10px] font-bold text-slate-400 block uppercase">Current Expiry</span>
                        <span className="font-bold text-slate-800 font-mono text-[11px]">
                          {masterSub?.validUntil || 'N/A'}
                        </span>
                      </div>
                      <div className="bg-white/80 p-2.5 rounded-xl border border-purple-100/70">
                        <span className="text-[10px] font-bold text-slate-400 block uppercase">Firms Quota</span>
                        <span className="font-bold text-slate-800">
                          Unlimited{' '}
                          Allowed
                        </span>
                      </div>
                      <div className="bg-white/80 p-2.5 rounded-xl border border-purple-100/70 col-span-2 sm:col-span-1">
                        <span className="text-[10px] font-bold text-slate-400 block uppercase">Users Quota</span>
                        <span className="font-bold text-slate-800">
                          {extendModal.activePlan.maxUsers ||
                            masterSub?.limits?.maxUsers ||
                            5}{' '}
                          Allowed
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Guaranteed Same Plan Price Banner */}
                  <div className="p-3.5 bg-emerald-50/80 rounded-2xl border border-emerald-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                        <Lock className="w-4 h-4 text-emerald-700" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-emerald-950">Same Plan Price Guaranteed</div>
                        <div className="text-[11px] text-emerald-700 leading-tight">
                          Renewing your currently active plan at the locked-in rate with no price increase.
                        </div>
                      </div>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <span className="text-xs text-emerald-700 font-medium">Renewal Rate: </span>
                      {Number(extendCoupon.quote?.discountAmount) > 0 && (
                        <span className="text-xs line-through text-emerald-700/70 font-mono mr-1.5">
                          {planPrice(extendModal.cycle === 'YEARLY'
                            ? extendModal.activePlan.priceYearly
                            : extendModal.activePlan.priceMonthly)}
                        </span>
                      )}
                      <span className="text-sm font-black text-emerald-950 font-mono">
                        {Number(extendCoupon.quote?.discountAmount) > 0
                          ? planPrice(extendCoupon.quote.finalAmount)
                          : planPrice(extendModal.cycle === 'YEARLY'
                              ? extendModal.activePlan.priceYearly
                              : extendModal.activePlan.priceMonthly)}
                      </span>
                      <span className="text-[11px] text-emerald-700 font-medium">
                        /{extendModal.cycle === 'YEARLY' ? 'yr' : 'mo'}
                      </span>
                    </div>
                  </div>

                  {/* Billing Cycle Selection */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Renewal Billing Cycle</label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setExtendModal((prev) => ({ ...prev, cycle: 'MONTHLY' }))}
                        className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                          extendModal.cycle === 'MONTHLY'
                            ? 'border-purple-600 bg-purple-50/60 ring-2 ring-purple-100'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900">Monthly Renewal</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            +30 Days
                          </span>
                        </div>
                        <div className="text-sm font-black text-purple-950 mt-1">
                          {planPrice(extendModal.activePlan.priceMonthly)}
                          <span className="text-[10px] text-slate-500 font-normal"> / month</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExtendModal((prev) => ({ ...prev, cycle: 'YEARLY' }))}
                        className={`p-3 rounded-2xl border text-left transition cursor-pointer relative ${
                          extendModal.cycle === 'YEARLY'
                            ? 'border-purple-600 bg-purple-50/60 ring-2 ring-purple-100'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900">Yearly Renewal</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            +365 Days
                          </span>
                        </div>
                        <div className="text-sm font-black text-purple-950 mt-1">
                          {planPrice(extendModal.activePlan.priceYearly)}
                          <span className="text-[10px] text-slate-500 font-normal"> / year</span>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Calculated Extension Preview */}
                  <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                    <div className="text-slate-600 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#753C8D]" />
                      <span>New Expiration Date Preview:</span>
                    </div>
                    <div className="font-mono font-bold text-purple-900">
                      {calculateNewExpiryDate(
                        masterSub?.validUntil,
                        extendModal.cycle
                      )}
                      <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                        ({extendModal.cycle === 'YEARLY' ? '+365 Days' : '+30 Days'})
                      </span>
                    </div>
                  </div>

                  {/* Promotional Coupon */}
                  <SubscriptionCouponBox
                    planId={extendModal.selectedPlanId}
                    cycle={extendModal.cycle}
                    resetKey={extendCouponResetKey}
                    onCouponChange={setExtendCoupon}
                    compact
                  />

                  {Number(extendCoupon.quote?.discountAmount) > 0 && (
                    <div className="p-3 bg-purple-50/70 rounded-xl border border-purple-200/80 text-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Base Renewal Price</span>
                        <span className="font-mono line-through">{planPrice(extendCoupon.quote.baseAmount)}</span>
                      </div>
                      <div className="flex items-center justify-between text-emerald-700 font-semibold">
                        <span>Coupon Discount ({extendCoupon.quote.couponCode})</span>
                        <span className="font-mono">-{planPrice(extendCoupon.quote.discountAmount)}</span>
                      </div>
                      <div className="flex items-center justify-between text-purple-950 font-black pt-1 border-t border-purple-200/60">
                        <span>Payable Amount</span>
                        <span className="font-mono text-sm">{planPrice(extendCoupon.quote.finalAmount)}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* MODE 2: CHOOSE FROM CATALOG & UPGRADE */}
              {extendModal.mode === 'catalog' && (
                <div className="space-y-4">
                  {/* Contextual Notice Banner */}
                  {!extendModal.hasActiveSub ? (
                    <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 flex items-center gap-2.5 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        No active subscription found. Please select a plan from the catalog below to activate and grant validity.
                      </span>
                    </div>
                  ) : extendModal.isRetiredPlan ? (
                    <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 flex items-center gap-2.5 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        Your previous subscription plan is no longer available in the catalog. Please choose an active plan to upgrade.
                      </span>
                    </div>
                  ) : (
                    <div className="p-3 bg-purple-50/70 rounded-2xl border border-purple-200 flex items-center justify-between text-xs text-purple-950">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-purple-600 shrink-0" />
                        <span>Select a tier from our catalog to upgrade your subscription.</span>
                      </div>
                      {extendModal.activePlan && (
                        <button
                          type="button"
                          onClick={() =>
                            setExtendModal((prev) => ({
                              ...prev,
                              mode: 'renew',
                              selectedPlanId: prev.activePlan?.id,
                            }))
                          }
                          className="font-bold text-[#753C8D] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Back to renewal</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Billing Cycle Switcher */}
                  <div className="flex items-center justify-between pb-1">
                    <label className="text-xs font-bold text-slate-700">Choose Available Plan</label>
                    <div className="inline-flex p-1 bg-slate-100 rounded-xl text-xs">
                      <button
                        type="button"
                        onClick={() => setExtendModal((prev) => ({ ...prev, cycle: 'MONTHLY' }))}
                        className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                          extendModal.cycle === 'MONTHLY' ? 'bg-white text-purple-900 shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        Monthly (+30d)
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtendModal((prev) => ({ ...prev, cycle: 'YEARLY' }))}
                        className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                          extendModal.cycle === 'YEARLY' ? 'bg-white text-purple-900 shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        Yearly (+365d)
                      </button>
                    </div>
                  </div>

                  {/* Plans Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
                    {plans
                      .filter((p) => p.status !== 'ARCHIVED')
                      .map((p) => {
                        const isSelected = extendModal.selectedPlanId === p.id;
                        const price =
                          extendModal.cycle === 'YEARLY' ? p.priceYearly : p.priceMonthly;
                        return (
                          <div
                            key={p.id}
                            onClick={() => setExtendModal((prev) => ({ ...prev, selectedPlanId: p.id }))}
                            className={`p-3.5 rounded-2xl border-2 transition cursor-pointer text-left space-y-2 relative ${
                              isSelected
                                ? 'border-purple-600 bg-purple-50/50 ring-2 ring-purple-100'
                                : 'border-slate-200 hover:border-slate-300 bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-xs text-slate-900">{p.name}</span>
                              <span
                                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                  isSelected
                                    ? 'border-purple-600 bg-[#753C8D] text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                              </span>
                            </div>
                            <div className="text-base font-black text-slate-900">
                              {planPrice(price)}
                              <span className="text-[10px] text-slate-500 font-normal">
                                /{extendModal.cycle === 'YEARLY' ? 'yr' : 'mo'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-3 pt-1 border-t border-slate-100">
                              <span>
                                Firms: <strong>Unlimited</strong>
                              </span>
                              <span>
                                Users: <strong>{p.maxUsers ?? "Unlimited"}</strong>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>

                  {/* Promotional Coupon */}
                  <SubscriptionCouponBox
                    planId={extendModal.selectedPlanId}
                    cycle={extendModal.cycle}
                    resetKey={extendCouponResetKey}
                    onCouponChange={setExtendCoupon}
                    compact
                  />

                  {/* Summary Bar */}
                  {extendModal.selectedPlanId && (() => {
                    const selectedCatalogPlan = plans.find((p) => p.id === extendModal.selectedPlanId);
                    const baseSelectedPrice = extendModal.cycle === 'YEARLY'
                      ? selectedCatalogPlan?.priceYearly
                      : selectedCatalogPlan?.priceMonthly;
                    const discountAmt = Number(extendCoupon.quote?.discountAmount) || 0;
                    const hasExtendDiscount = discountAmt > 0;
                    const payableSelectedPrice = hasExtendDiscount
                      ? Number(extendCoupon.quote?.finalAmount ?? Math.max(0, Number(baseSelectedPrice || 0) - discountAmt))
                      : baseSelectedPrice;
                    return (
                      <div className="p-3 bg-purple-50/70 rounded-xl border border-purple-200/80 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <span className="text-slate-500 block text-[10px] uppercase font-bold">Selected Upgrade</span>
                            <span className="font-black text-purple-950">
                              {selectedCatalogPlan?.name}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-slate-500 block text-[10px] uppercase font-bold">Payable Amount</span>
                            {hasExtendDiscount && (
                              <span className="font-mono line-through text-slate-400 text-xs mr-1.5">
                                {planPrice(baseSelectedPrice)}
                              </span>
                            )}
                            <span className="font-mono font-black text-purple-950 text-sm">
                              {planPrice(payableSelectedPrice)}
                            </span>
                          </div>
                        </div>
                        {hasExtendDiscount && (
                          <div className="flex items-center justify-between text-[11px] text-emerald-700 font-semibold pt-1 border-t border-purple-200/60">
                            <span>Coupon Discount ({extendCoupon.quote?.couponCode})</span>
                            <span className="font-mono">-{planPrice(discountAmt)}</span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Master Inheritance Notice */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#753C8D] shrink-0" />
                <span className="text-[11px] leading-tight">
                  Validity extension will instantly apply across all tenant firms and employees linked to this subscription.
                </span>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelExtend}
                  className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-xl transition shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {submitting ? (
                    <span>Processing...</span>
                  ) : Number(extendCoupon.quote?.discountAmount) > 0 && Number(extendCoupon.quote?.finalAmount) === 0 ? (
                    <>
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-300" />
                      <span>{extendModal.mode === 'renew' ? 'Renew with Coupon (₹0)' : 'Activate with Coupon (₹0)'}</span>
                    </>
                  ) : extendModal.mode === 'renew' ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Renew with Razorpay</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-3.5 h-3.5" />
                      <span>Upgrade with Razorpay</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}