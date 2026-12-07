import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  FileEdit,
  Flame,
  FolderKanban,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import React from 'react';
import {
  getCategoryLabel,
  getEffectiveStatus,
  getStatusMeta,
  RUNBOOK_CATEGORIES,
} from './runbookConstants';

export default function RunbooksOverviewDashboard({
  dashboard,
  isDark = false,
  onSelectRunbook,
  onSelectCategory,
}) {
  const summary = dashboard?.summary || {};
  const categoryCounts = dashboard?.categoryCounts || {};
  const recentlyUpdated = Array.isArray(dashboard?.recentlyUpdated) ? dashboard.recentlyUpdated : [];
  const frequentlyUsed = Array.isArray(dashboard?.frequentlyUsed) ? dashboard.frequentlyUsed : [];
  const recentlyAdded = Array.isArray(dashboard?.recentlyAdded) ? dashboard.recentlyAdded : [];
  const pendingReviews = Array.isArray(dashboard?.pendingReviews) ? dashboard.pendingReviews : [];

  const summaryCards = [
    {
      label: 'Total Runbooks',
      value: summary.totalRunbooks ?? 0,
      icon: BookOpen,
      tone: isDark
        ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
        : 'bg-purple-50 text-[#753C8D] border-purple-200/80',
    },
    {
      label: 'Published Runbooks',
      value: summary.publishedRunbooks ?? 0,
      icon: CheckCircle2,
      tone: isDark
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    },
    {
      label: 'Draft Runbooks',
      value: summary.draftRunbooks ?? 0,
      icon: FileEdit,
      tone: isDark
        ? 'bg-slate-800 text-slate-300 border-slate-700'
        : 'bg-slate-50 text-slate-700 border-slate-200',
    },
    {
      label: 'Application Categories',
      value: summary.categoryCount ?? RUNBOOK_CATEGORIES.length,
      icon: FolderKanban,
      tone: isDark
        ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
        : 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    },
    {
      label: 'Recently Updated',
      value: summary.recentlyUpdatedCount ?? recentlyUpdated.length,
      icon: Clock,
      tone: isDark
        ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
        : 'bg-sky-50 text-sky-700 border-sky-200/80',
    },
    {
      label: 'Pending Reviews',
      value: summary.pendingReviewsCount ?? pendingReviews.length,
      icon: AlertCircle,
      tone: isDark
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : 'bg-amber-50 text-amber-700 border-amber-200/80',
    },
  ];

  const cardShellClass = isDark
    ? 'bg-slate-900 border-slate-800 shadow-none'
    : 'bg-white border-slate-200/80 shadow-2xs';
  const sectionHeaderBorder = isDark ? 'border-slate-800' : 'border-slate-100';
  const headingTextClass = isDark ? 'text-white' : 'text-slate-900';
  const mutedTextClass = isDark ? 'text-slate-400' : 'text-slate-500';

  const renderMiniRunbookList = (items, emptyText, accent) => {
    if (!items || items.length === 0) {
      return <p className={`text-xs py-4 text-center ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>{emptyText}</p>;
    }
    return (
      <div className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
        {items.map((rb) => {
          const st = getStatusMeta(getEffectiveStatus(rb), isDark);
          return (
            <button
              key={rb.slug || rb.id}
              type="button"
              onClick={() => onSelectRunbook?.(rb)}
              className={`w-full py-2.5 px-1 text-left flex items-start justify-between gap-3 rounded-lg transition cursor-pointer group ${
                isDark ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50/80'
              }`}
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                      isDark
                        ? 'text-purple-300 bg-[#753C8D]/20 border-[#753C8D]/40'
                        : 'text-[#753C8D] bg-purple-50 border-purple-100'
                    }`}
                  >
                    {rb.referenceId || 'RB-OPS'}
                  </span>
                  <span className={`text-[10px] font-semibold ${mutedTextClass}`}>
                    {getCategoryLabel(rb.category)}
                  </span>
                </div>
                <div
                  className={`text-xs font-bold truncate ${
                    isDark ? 'text-slate-100 group-hover:text-purple-300' : 'text-slate-800 group-hover:text-[#753C8D]'
                  }`}
                >
                  {rb.title}
                </div>
                <div className={`text-[11px] truncate ${mutedTextClass}`}>
                  {rb.applicationModule || 'Application Operations'} • v{rb.versionNumber || 1}
                </div>
              </div>

              <div className="shrink-0 flex flex-col items-end gap-1">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badgeClass}`}>
                  {st.label}
                </span>
                {accent === 'usage' ? (
                  <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    <Eye className="w-3 h-3" /> {rb.usageCount ?? 0} views
                  </span>
                ) : (
                  <span className={`text-[10px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    {rb.updatedAt ? new Date(rb.updatedAt).toLocaleDateString() : ''}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 6 Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-2 ${cardShellClass}`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold uppercase tracking-wide leading-tight ${mutedTextClass}`}>
                  {card.label}
                </span>
                <span className={`p-1.5 rounded-lg border ${card.tone}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className={`text-2xl font-black ${headingTextClass}`}>{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Important Operational Instructions Banner */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          isDark
            ? 'bg-gradient-to-r from-[#753C8D]/20 via-slate-900 to-[#85C041]/10 border-[#753C8D]/40'
            : 'bg-gradient-to-r from-purple-50 via-white to-lime-50/70 border-purple-200/70'
        }`}
      >
        <div className="space-y-1">
          <div
            className={`flex items-center gap-2 text-xs font-black uppercase tracking-wider ${
              isDark ? 'text-purple-300' : 'text-[#753C8D]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Important Operational Governance Guidelines</span>
          </div>
          <p className={`text-xs leading-relaxed max-w-4xl ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            Every procedure in this Knowledge Center describes verified in-application workflows across organizations, users, firms, subscriptions, billing, shared reports, support tickets, and audit controls. Verify scope and required permissions before performing billing, refund, ownership transfer, or suspension actions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectCategory?.('AUDIT_OPERATIONS')}
          className="px-3.5 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap self-start md:self-auto"
        >
          Review Audit Procedures
        </button>
      </div>

      {/* Main Dashboard Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className={`rounded-2xl border p-5 space-y-3 ${cardShellClass}`}>
          <div className={`flex items-center justify-between border-b pb-2.5 ${sectionHeaderBorder}`}>
            <div className="flex items-center gap-2">
              <Clock className={`w-4 h-4 ${isDark ? 'text-purple-400' : 'text-[#753C8D]'}`} />
              <h3 className={`text-sm font-bold ${headingTextClass}`}>Recently Updated Procedures</h3>
            </div>
            <button
              type="button"
              onClick={() => onSelectCategory?.('ALL')}
              className={`text-[11px] font-bold hover:underline cursor-pointer ${isDark ? 'text-purple-300' : 'text-[#753C8D]'}`}
            >
              View All
            </button>
          </div>
          {renderMiniRunbookList(recentlyUpdated, 'No recently updated procedures available.')}
        </div>

        <div className={`rounded-2xl border p-5 space-y-3 ${cardShellClass}`}>
          <div className={`flex items-center justify-between border-b pb-2.5 ${sectionHeaderBorder}`}>
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-500" />
              <h3 className={`text-sm font-bold ${headingTextClass}`}>Frequently Used Runbooks</h3>
            </div>
            <span className={`text-[11px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Most referenced</span>
          </div>
          {renderMiniRunbookList(frequentlyUsed, 'No usage data recorded yet.', 'usage')}
        </div>

        <div className={`rounded-2xl border p-5 space-y-3 ${cardShellClass}`}>
          <div className={`flex items-center justify-between border-b pb-2.5 ${sectionHeaderBorder}`}>
            <div className="flex items-center gap-2">
              <Sparkles className={`w-4 h-4 ${isDark ? 'text-[#85C041]' : 'text-[#548021]'}`} />
              <h3 className={`text-sm font-bold ${headingTextClass}`}>Recently Added Workflows</h3>
            </div>
            <span className={`text-[11px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Latest SOPs</span>
          </div>
          {renderMiniRunbookList(recentlyAdded, 'No newly added workflows.')}
        </div>

        <div className={`rounded-2xl border p-5 space-y-3 ${cardShellClass}`}>
          <div className={`flex items-center justify-between border-b pb-2.5 ${sectionHeaderBorder}`}>
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500" />
              <h3 className={`text-sm font-bold ${headingTextClass}`}>Procedures Requiring Review</h3>
            </div>
            <span className={`text-[11px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Draft &amp; In Review</span>
          </div>
          {renderMiniRunbookList(pendingReviews, 'All permitted operational runbooks are published and up to date.')}
        </div>
      </div>

      {/* Category Directory Quick Cards */}
      <div className={`rounded-2xl border p-5 space-y-3 ${cardShellClass}`}>
        <div className="flex items-center justify-between">
          <h3 className={`text-sm font-bold ${headingTextClass}`}>Application Operational Domains</h3>
          <span className={`text-[11px] ${mutedTextClass}`}>Click any category to open procedures</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {RUNBOOK_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory?.(cat.id)}
              className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                isDark
                  ? 'border-slate-800 bg-slate-950/60 hover:border-purple-500/50 hover:bg-[#753C8D]/15'
                  : 'border-slate-200 hover:border-[#753C8D]/50 hover:bg-purple-50/40'
              }`}
            >
              <div className="min-w-0">
                <div className={`text-xs font-bold truncate ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>{cat.label}</div>
                <div className={`text-[11px] truncate ${mutedTextClass}`}>{cat.defaultModule}</div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                  isDark ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {categoryCounts[cat.id] ?? 0}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
