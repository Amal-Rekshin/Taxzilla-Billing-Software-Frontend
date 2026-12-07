import React, { useState } from 'react';
import { Megaphone, X, ChevronDown, ChevronUp } from 'lucide-react';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { dashboardApi } from '../api/dashboardApi';

export function AnnouncementsBanner({ className = '' }) {
  const { data = [], isLoading, isError } = useDashboardQuery({
    widget: 'announcements',
    queryFn: () => dashboardApi.getAnnouncements(),
  });

  const [expandedId, setExpandedId] = useState(null);
  const [dismissedIds, setDismissedIds] = useState(new Set());

  if (isLoading || isError || !data || data.length === 0) {
    return null;
  }

  // Filter out locally dismissed announcements
  const activeList = data.filter((item) => !dismissedIds.has(item.id));
  if (activeList.length === 0) return null;

  const announcement = activeList[0]; // Show latest announcement
  const isExpanded = expandedId === announcement.id;

  const handleDismiss = async (e) => {
    e.stopPropagation();
    setDismissedIds((prev) => new Set([...prev, announcement.id]));
    try {
      await dashboardApi.dismissAnnouncement(announcement.id);
    } catch {
      // ignore
    }
  };

  const typeBadgeColors = {
    PRODUCT_UPDATE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    MAINTENANCE: 'bg-amber-100 text-amber-800 border-amber-200',
    ANNOUNCEMENT: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  };

  const badgeClass = typeBadgeColors[announcement.type] || 'bg-indigo-100 text-indigo-800 border-indigo-200';

  return (
    <div className={`rounded-xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50/90 via-sky-50/60 to-indigo-50/80 p-3.5 sm:p-4 text-xs shadow-xs relative ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 flex-1 min-w-0">
          <div className="p-1.5 rounded-lg bg-indigo-600 text-white shrink-0 mt-0.5 shadow-xs">
            <Megaphone className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border tracking-wider uppercase ${badgeClass}`}>
                {announcement.type ? announcement.type.replace('_', ' ') : 'NOTICE'}
              </span>
              <h4 className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                {announcement.title}
              </h4>
            </div>

            <div className={`text-slate-600 leading-relaxed text-[11px] sm:text-xs ${isExpanded ? '' : 'line-clamp-2'}`}>
              {announcement.body}
            </div>

            {announcement.body && announcement.body.length > 120 && (
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : announcement.id)}
                className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800 text-[11px] transition cursor-pointer pt-0.5"
              >
                <span>{isExpanded ? 'Show less' : 'Read more'}</span>
                {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 transition cursor-pointer shrink-0"
          title="Dismiss announcement"
          aria-label="Dismiss announcement"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
