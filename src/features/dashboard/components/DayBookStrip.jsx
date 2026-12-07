import React from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, ArrowDownLeft, ArrowUpRight, ArrowRight } from 'lucide-react';
import { WidgetCard } from './shared/WidgetCard';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { dashboardApi } from '../api/dashboardApi';
import { formatCurrency } from '../utils/formatCurrency';

export function DayBookStrip({ className = '' }) {
  const navigate = useNavigate();
  const query = useDashboardQuery({
    queryKey: ['dashboard', 'dayBook'],
    queryFn: () => dashboardApi.getDayBook(),
  });

  const { data } = query;

  return (
    <WidgetCard
      title="Day Book"
      subtitle="Today's cash movements"
      icon={BookOpen}
      query={query}
      headerAction={
        <button
          type="button"
          onClick={() => navigate('/reports/day-book')}
          className="flex items-center gap-1 text-xs font-semibold text-brand-purple hover:underline cursor-pointer"
        >
          <span>View Report</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      }
      className={className}
    >
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-0.5">
          {/* Opening Cash */}
          <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between h-4">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">Opening Cash</span>
            </div>
            <span className="text-base sm:text-lg font-bold text-slate-800 mt-2 truncate">
              {formatCurrency(data.openingCash)}
            </span>
          </div>

          {/* Cash In */}
          <div className="p-3 bg-emerald-50/40 rounded-xl border border-emerald-100/60 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between h-4">
              <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider truncate">Cash In</span>
              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            </div>
            <span className="text-base sm:text-lg font-bold text-emerald-700 mt-2 truncate">
              +{formatCurrency(data.cashIn)}
            </span>
          </div>

          {/* Cash Out */}
          <div className="p-3 bg-red-50/40 rounded-xl border border-red-100/60 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between h-4">
              <span className="text-[11px] font-semibold text-red-700 uppercase tracking-wider truncate">Cash Out</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-red-600 shrink-0" />
            </div>
            <span className="text-base sm:text-lg font-bold text-red-700 mt-2 truncate">
              -{formatCurrency(data.cashOut)}
            </span>
          </div>

          {/* Closing Cash */}
          <div className="p-3 bg-purple-50/40 rounded-xl border border-purple-100/60 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between h-4">
              <span className="text-[11px] font-semibold text-brand-purple uppercase tracking-wider truncate">Closing Cash</span>
            </div>
            <span className="text-base sm:text-lg font-bold text-slate-900 mt-2 truncate">
              {formatCurrency(data.closingCash)}
            </span>
          </div>
        </div>
      )}
    </WidgetCard>
  );
}
