import { Check, Loader2, Tag, X } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../../services/api';
import { gatewayErrorMessage } from '../../utils/razorpayCheckout';

const EMPTY_PLANS = [];

const formatRupees = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num)
    ? num.toLocaleString('en-IN')
    : num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatCouponBadge = (coupon) => {
  if (!coupon) return '';
  const type = String(coupon.type || coupon.discountType || 'PERCENT').toUpperCase();
  const value = Number(coupon.value ?? coupon.discountValue ?? 0);
  if (type === 'FLAT') {
    return `₹${formatRupees(value)} OFF`;
  }
  return `${value}% OFF`;
};

/**
 * Computes client-side estimated quote from an already-validated coupon's discount type/value
 * for rendering per-plan card discounts (server /quote remains authoritative for checkout).
 */
export function estimateDiscountForPrice(basePrice, couponLike) {
  const base = Math.max(0, Number(basePrice) || 0);
  if (!couponLike || base <= 0) {
    return { baseAmount: base, discountAmount: 0, finalAmount: base };
  }
  const type = String(couponLike.discountType || couponLike.type || 'PERCENT').toUpperCase();
  const value = Number(couponLike.discountValue ?? couponLike.value ?? 0);
  let discount = type === 'FLAT' ? value : (base * value) / 100;
  discount = Math.min(base, Math.max(0, Math.round(discount * 100) / 100));
  const finalAmount = Math.max(0, Math.round((base - discount) * 100) / 100);
  return { baseAmount: base, discountAmount: discount, finalAmount };
}

export function isCouponValidForPlan(planId, couponState) {
  if (!couponState?.quote || !(Number(couponState.quote.discountAmount) > 0)) return false;
  const planIds = couponState.planIds;
  if (!planIds || !String(planIds).trim() || !planId) return true;
  const allowed = String(planIds)
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(String(planId).toLowerCase());
}

/**
 * Reusable coupon picker, input, and server-validated discount preview for Super Admin subscription checkout.
 */
export default function SubscriptionCouponBox({
  planId,
  plans = EMPTY_PLANS,
  cycle = 'MONTHLY',
  resetKey,
  onCouponChange,
  compact = false,
}) {
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [inputCode, setInputCode] = useState('');
  const [appliedQuote, setAppliedQuote] = useState(null);
  const [validating, setValidating] = useState(false);
  const [couponError, setCouponError] = useState(null);

  const appliedCodeRef = useRef(null);
  const onCouponChangeRef = useRef(onCouponChange);
  onCouponChangeRef.current = onCouponChange;
  const lastRevalidateKeyRef = useRef('');

  const notifyParent = useCallback((payload) => {
    if (typeof onCouponChangeRef.current === 'function') {
      onCouponChangeRef.current(payload);
    }
  }, []);

  // Reset state when modal re-opens
  useEffect(() => {
    setInputCode('');
    setAppliedQuote(null);
    setCouponError(null);
    setValidating(false);
    appliedCodeRef.current = null;
    lastRevalidateKeyRef.current = '';
    notifyParent({ code: null, quote: null, error: null, rawCode: '' });
  }, [resetKey, notifyParent]);

  // Load active coupons available for checkout (silently ignores unavailable API in partial mocks)
  useEffect(() => {
    let active = true;
    const fetchCoupons = async () => {
      if (typeof api.paymentGateway?.platform?.coupons !== 'function') return;
      try {
        const list = await api.paymentGateway.platform.coupons();
        if (active && Array.isArray(list)) {
          setAvailableCoupons(list);
        }
      } catch {
        if (active) setAvailableCoupons([]);
      }
    };
    fetchCoupons();
    return () => {
      active = false;
    };
  }, [resetKey]);

  const eligibleCoupons = useMemo(() => {
    if (!Array.isArray(availableCoupons) || availableCoupons.length === 0) return [];
    const candidatePlanIds = planId
      ? [String(planId).toLowerCase()]
      : (Array.isArray(plans) ? plans.map((p) => String(p?.id || '').toLowerCase()).filter(Boolean) : []);
    return availableCoupons.filter((c) => {
      if (!c?.code) return false;
      if (!c.planIds || !String(c.planIds).trim() || candidatePlanIds.length === 0) return true;
      const allowed = String(c.planIds)
        .split(/[,;\s]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      return candidatePlanIds.some((pid) => allowed.includes(pid));
    });
  }, [availableCoupons, planId, plans]);

  const resolveTargetPlanId = useCallback(
    (code, explicitPlanId) => {
      if (explicitPlanId) return explicitPlanId;
      const matched = availableCoupons.find((c) => String(c.code || '').toUpperCase() === code);
      if (matched?.planIds && String(matched.planIds).trim() && Array.isArray(plans) && plans.length > 0) {
        const allowed = String(matched.planIds)
          .split(/[,;\s]+/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        const eligiblePlan = plans.find((p) => allowed.includes(String(p?.id || '').toLowerCase()));
        if (eligiblePlan?.id) return eligiblePlan.id;
      }
      return plans?.[0]?.id || null;
    },
    [availableCoupons, plans]
  );

  const applyCode = useCallback(
    async (raw, targetPlanId = planId, targetCycle = cycle) => {
      const code = String(raw || '').trim().toUpperCase();
      if (!code) {
        setCouponError('Please enter a coupon code');
        return;
      }
      const resolvedPlanId = resolveTargetPlanId(code, targetPlanId);
      if (!resolvedPlanId) {
        setCouponError('Please select a plan first');
        return;
      }
      if (typeof api.paymentGateway?.platform?.quote !== 'function') {
        setCouponError('Coupon validation is unavailable right now');
        return;
      }
      setValidating(true);
      setCouponError(null);
      try {
        const quote = await api.paymentGateway.platform.quote({
          planId: resolvedPlanId,
          cycle: targetCycle,
          couponCode: code,
        });
        const normalizedCode = quote?.couponCode || code;
        const matched = availableCoupons.find((c) => String(c.code || '').toUpperCase() === normalizedCode);
        appliedCodeRef.current = normalizedCode;
        setInputCode(normalizedCode);
        setAppliedQuote(quote);
        setCouponError(null);
        notifyParent({
          code: normalizedCode,
          quote,
          planIds: matched?.planIds || null,
          error: null,
          rawCode: normalizedCode,
        });
      } catch (err) {
        const msg = gatewayErrorMessage(err, 'Coupon could not be applied');
        appliedCodeRef.current = null;
        setAppliedQuote(null);
        setCouponError(msg);
        notifyParent({ code: null, quote: null, planIds: null, error: msg, rawCode: code });
      } finally {
        setValidating(false);
      }
    },
    [planId, cycle, availableCoupons, resolveTargetPlanId, notifyParent]
  );

  const applyCodeRef = useRef(applyCode);
  applyCodeRef.current = applyCode;
  const plansKey = Array.isArray(plans) ? plans.map((p) => p?.id).filter(Boolean).join(',') : '';

  // Re-validate applied coupon only when selected plan(s) or billing cycle actually changes
  useEffect(() => {
    const nextKey = `${planId || ''}|${plansKey}|${cycle}`;
    if (nextKey === lastRevalidateKeyRef.current) return;
    lastRevalidateKeyRef.current = nextKey;
    if (!appliedCodeRef.current) return;
    if (!planId && !plansKey) return;
    applyCodeRef.current(appliedCodeRef.current, planId, cycle);
  }, [planId, plansKey, cycle]);

  const handleRemove = () => {
    appliedCodeRef.current = null;
    setInputCode('');
    setAppliedQuote(null);
    setCouponError(null);
    notifyParent({ code: null, quote: null, error: null, rawCode: '' });
  };

  const handleInputChange = (e) => {
    const val = e.target.value.toUpperCase();
    setInputCode(val);
    setCouponError(null);
    if (appliedCodeRef.current && val.trim() !== appliedCodeRef.current) {
      appliedCodeRef.current = null;
      setAppliedQuote(null);
      notifyParent({ code: null, quote: null, error: null, rawCode: val.trim() });
    } else if (!appliedCodeRef.current) {
      notifyParent({ code: null, quote: null, error: null, rawCode: val.trim() });
    }
  };

  return (
    <div
      data-testid="subscription-coupon-box"
      className={`rounded-2xl border border-slate-200/90 bg-slate-50/70 ${compact ? 'p-3 space-y-2' : 'p-3.5 space-y-2.5'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-[#753C8D]" />
          <span>Promotional / Discount Coupon</span>
        </label>
        {appliedQuote && (
          <button
            type="button"
            onClick={handleRemove}
            className="text-[11px] font-bold text-rose-600 hover:text-rose-700 flex items-center gap-0.5 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Remove</span>
          </button>
        )}
      </div>

      {eligibleCoupons.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
            Available:
          </span>
          {eligibleCoupons.map((c) => {
            const isApplied = appliedQuote?.couponCode?.toUpperCase() === String(c.code).toUpperCase();
            return (
              <button
                key={c.id || c.code}
                type="button"
                disabled={validating}
                onClick={() => {
                  setInputCode(String(c.code).toUpperCase());
                  applyCode(c.code);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer disabled:opacity-50 ${
                  isApplied
                    ? 'bg-[#753C8D] text-white border-[#753C8D] shadow-2xs'
                    : 'bg-white text-purple-900 border-purple-200 hover:border-purple-400 hover:bg-purple-50'
                }`}
              >
                {isApplied && <Check className="w-3 h-3" />}
                <span className="font-mono">{c.code}</span>
                <span className={isApplied ? 'text-purple-100' : 'text-emerald-700'}>
                  · {formatCouponBadge(c)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Tag className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={inputCode}
            onChange={handleInputChange}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (inputCode.trim() && !validating) {
                  applyCode(inputCode);
                }
              }
            }}
            placeholder="Enter coupon code (e.g. SAVE20)"
            aria-label="Coupon code"
            className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl uppercase font-mono font-bold text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:font-normal focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
          />
        </div>
        <button
          type="button"
          disabled={validating || !inputCode.trim()}
          onClick={() => applyCode(inputCode)}
          className="px-4 py-2 bg-slate-900 hover:bg-[#753C8D] text-white text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0"
        >
          {validating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Checking...</span>
            </>
          ) : (
            <span>{appliedQuote ? 'Re-apply' : 'Apply'}</span>
          )}
        </button>
      </div>

      {couponError && (
        <div className="text-[11px] font-semibold text-rose-600" role="alert">
          {couponError}
        </div>
      )}

      {appliedQuote && Number(appliedQuote.discountAmount) > 0 && (
        <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>
            Coupon <span className="font-mono font-bold">{appliedQuote.couponCode}</span> applied — you save ₹
            {formatRupees(appliedQuote.discountAmount)}
            {appliedQuote.discountType === 'PERCENT' && appliedQuote.discountValue != null
              ? ` (${Number(appliedQuote.discountValue)}% off)`
              : ''}
            !
          </span>
        </div>
      )}
    </div>
  );
}
