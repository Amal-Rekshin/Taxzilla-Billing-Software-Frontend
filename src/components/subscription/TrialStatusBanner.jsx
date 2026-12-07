import React from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import TrialCountdown from './TrialCountdown';

/**
 * Top banner shown while a Super Admin (or tenant user) is on an active 7-day free trial.
 */
export default function TrialStatusBanner({ daysRemaining = 0, onUpgrade, canPurchase = true }) {
  const urgent = Number(daysRemaining) <= 2;

  return (
    <div
      data-testid="trial-status-banner"
      className={`px-4 py-2 text-xs flex items-center justify-between gap-3 border-b shrink-0 z-30 ${
        urgent
          ? 'bg-amber-50 border-amber-200 text-amber-950'
          : 'bg-purple-50/90 border-purple-200 text-slate-800'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#753C8D] text-white shrink-0">
          <Sparkles className="w-3 h-3" />
          7-Day Trial
        </span>
        <TrialCountdown daysRemaining={daysRemaining} className="truncate text-[#753C8D]" />
      </div>

      {canPurchase && typeof onUpgrade === 'function' && (
        <button
          type="button"
          onClick={onUpgrade}
          data-testid="trial-upgrade-btn"
          className="px-3.5 py-1.5 rounded-lg bg-[#85C041] hover:bg-[#76ad37] text-white text-xs font-bold transition shadow-2xs cursor-pointer shrink-0 inline-flex items-center gap-1.5"
        >
          <span>Upgrade Plan</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
