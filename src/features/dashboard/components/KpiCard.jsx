import React from 'react';
import { HelpCircle } from 'lucide-react';
import { formatCurrency, formatCompactCurrency } from '../utils/formatCurrency';
import { ChangeBadge } from './shared/ChangeBadge';

export function KpiCard({
  title,
  amount,
  count,
  countLabel = 'vouchers',
  changePct = null,
  extra = null,
  tooltip = null,
  badge = null,
  icon: Icon,
  className = '',
}) {
  const fullAmount = formatCurrency(amount);
  const compactAmount = formatCompactCurrency(amount);

  return (
    <div
      className={`p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs hover:shadow-xs transition-shadow flex flex-col justify-between h-full min-w-[180px] sm:min-w-0 ${className}`}
      title={`${title}: ${fullAmount}${tooltip ? ` — ${tooltip}` : ''}`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">{title}</span>
          {badge && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-amber-50 text-amber-700 border border-amber-200/60">
              {badge}
            </span>
          )}
          {tooltip && (
            <span title={tooltip} className="cursor-help text-slate-400 hover:text-slate-600">
              <HelpCircle className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
        {Icon && (
          <div className="w-7 h-7 rounded-lg bg-slate-50 flex items-center justify-center text-slate-600 shrink-0">
            <Icon className="w-4 h-4 text-brand-purple" />
          </div>
        )}
      </div>

      <div className="my-1">
        <div className="flex items-baseline gap-1.5 flex-wrap">
          <span className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight hidden sm:inline">
            {fullAmount}
          </span>
          <span className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight sm:hidden">
            {compactAmount}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100/80">
        {count !== undefined && count !== null ? (
          <span className="font-medium text-slate-500">
            {count} {countLabel}
          </span>
        ) : extra ? (
          <div className="text-[11px] text-slate-500 font-medium truncate max-w-[170px]" title={extra}>
            {extra}
          </div>
        ) : (
          <span></span>
        )}

        {changePct !== undefined && <ChangeBadge changePct={changePct} />}
      </div>
    </div>
  );
}
