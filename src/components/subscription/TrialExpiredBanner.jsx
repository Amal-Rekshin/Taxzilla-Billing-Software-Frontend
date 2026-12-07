import React from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';

/**
 * Persistent top banner shown when the 7-day free trial has expired and the account is in Read-Only Mode.
 */
export default function TrialExpiredBanner({ onPurchase, canPurchase = true }) {
  return (
    <div
      data-testid="trial-expired-banner"
      role="alert"
      className="bg-slate-900 border-b border-slate-800 text-slate-100 text-xs font-medium px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm shrink-0 z-30"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
        <span className="truncate">
          <strong className="text-amber-300 font-bold">Access temporarily limited:</strong>{' '}
          Your current plan does not allow editing. Please choose a plan to continue using all features.
        </span>
      </div>

      {canPurchase && typeof onPurchase === 'function' && (
        <button
          type="button"
          onClick={onPurchase}
          data-testid="trial-expired-purchase-btn"
          className="px-3.5 py-1.5 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold transition shadow-xs cursor-pointer shrink-0 inline-flex items-center gap-1.5"
        >
          <span>Choose Plan</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
