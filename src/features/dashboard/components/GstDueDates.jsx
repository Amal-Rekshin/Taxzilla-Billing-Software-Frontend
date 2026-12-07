import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, AlertCircle, Clock, CheckCircle2, ArrowRight } from 'lucide-react';
import { WidgetCard } from './shared/WidgetCard';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { dashboardApi } from '../api/dashboardApi';
import { formatDate } from '../utils/formatDate';

export function GstDueDates({ className = '' }) {
  const navigate = useNavigate();
  const query = useDashboardQuery({
    queryKey: ['dashboard', 'gstDueDates'],
    queryFn: () => dashboardApi.getGstDueDates(),
  });

  const { data } = query;

  // If firm has no GST registration, hide the widget
  if (data && !data.hasGstRegistration) {
    return null;
  }

  const handleCardClick = (formName, dueDate) => {
    const route = formName === 'GSTR-1' ? '/reports/gstr-1' : '/reports/gstr-3b';
    navigate(route, { state: { prefillPeriod: dueDate } });
  };

  const renderDueDateCard = (item) => {
    if (!item) return null;

    const isCritical = item.urgency === 'CRITICAL';
    const isWarning = item.urgency === 'WARNING';

    const cardBg = isCritical
      ? 'bg-red-50/50 border-red-200/80 hover:bg-red-50'
      : isWarning
      ? 'bg-amber-50/50 border-amber-200/80 hover:bg-amber-50'
      : 'bg-slate-50/60 border-slate-200/80 hover:bg-slate-50';

    const badgeBg = isCritical
      ? 'bg-red-100 text-red-800'
      : isWarning
      ? 'bg-amber-100 text-amber-800'
      : 'bg-slate-200/80 text-slate-700';

    const Icon = isCritical ? AlertCircle : isWarning ? Clock : CheckCircle2;

    return (
      <div
        key={item.formName}
        onClick={() => handleCardClick(item.formName, item.dueDate)}
        className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between group min-w-0 ${cardBg}`}
        title={`Click to open ${item.formName} report`}
      >
        <div className="flex items-start justify-between gap-2 mb-2 min-w-0">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="font-extrabold text-sm text-slate-900 group-hover:text-brand-purple transition-colors shrink-0">
              {item.formName}
            </span>
            <span className="text-[11px] text-slate-500 font-medium truncate">({item.filingPeriod})</span>
          </div>

          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 self-start ${badgeBg}`}>
            <Icon className="w-2.5 h-2.5" />
            <span>
              {isCritical ? 'Due Today' : `${item.daysLeft} days left`}
            </span>
          </span>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600 mt-2 pt-2 border-t border-slate-200/40">
          <div className="text-[11px]">
            <span className="text-slate-400">Due on: </span>
            <span className="font-semibold text-slate-800">{formatDate(item.dueDate)}</span>
          </div>
          <span className="flex items-center gap-0.5 text-[11px] font-semibold text-brand-purple group-hover:translate-x-0.5 transition-transform shrink-0">
            <span>Filing</span>
            <ArrowRight className="w-3 h-3" />
          </span>
        </div>
      </div>
    );
  };

  return (
    <WidgetCard
      title="GST Due Dates"
      subtitle={data?.gstin ? `GSTIN: ${data.gstin}` : 'Upcoming compliance deadlines'}
      icon={Calendar}
      query={query}
      className={className}
    >
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-1">
          {renderDueDateCard(data.gstr1)}
          {renderDueDateCard(data.gstr3b)}
        </div>
      )}
    </WidgetCard>
  );
}
