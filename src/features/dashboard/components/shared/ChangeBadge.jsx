import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

/**
 * Accessible percentage change badge.
 * Always renders icon + text (never color alone, per Section 6 Rule 10).
 */
export function ChangeBadge({ changePct, className = '' }) {
  if (changePct === null || changePct === undefined) {
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-xs font-medium text-slate-400 ${className}`}
        title="No previous period data for comparison"
      >
        <Minus className="w-3.5 h-3.5" />
        <span>—</span>
      </span>
    );
  }

  const isPositive = changePct > 0;
  const isZero = changePct === 0;

  if (isZero) {
    return (
      <span className={`inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 ${className}`}>
        <Minus className="w-3.5 h-3.5" />
        <span>0.0%</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
        isPositive ? 'text-emerald-600' : 'text-rose-600'
      } ${className}`}
    >
      {isPositive ? (
        <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
      ) : (
        <ArrowDownRight className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
      )}
      <span>{isPositive ? `+${changePct.toFixed(1)}%` : `${changePct.toFixed(1)}%`}</span>
    </span>
  );
}
