import { BarChart3, ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageSectionHeader from '../../../components/common/PageSectionHeader';
import ReportActionMenu from '../actions/ReportActionMenu';
import { filterCatalog, getReport, reportPath } from '../reportCatalog';
import ReportEmptyState from './ReportEmptyState';
import ReportPageLayout from './ReportPageLayout';
import ReportSearchInput from './ReportSearchInput';

/**
 * Reports home. Wide containers show every category as a card with its reports listed; narrow containers show the
 * same categories as accordions. Each report opens its own page.
 */

export default function ReportsHome({ categories, search, onSearchChange }) {
  const [openKeys, setOpenKeys] = useState(() => new Set());
  const filtered = filterCatalog(categories, search);
  const searching = search.trim().length > 0;
  const total = categories.reduce((n, c) => n + c.reports.length, 0);

  const toggle = (key) =>
    setOpenKeys((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <ReportPageLayout>
      <PageSectionHeader
        icon={BarChart3}
        title="Reports"
        description={`${total} reports in ${categories.length} categories for the active firm. Pick one to open it.`}
      >
      </PageSectionHeader>

      {categories.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl">
          <ReportEmptyState variant="denied" title="No reports available" message="Your account has no access to reports in this firm. Ask your administrator for the Reports permission." />
        </div>
      )}

      {categories.length > 0 && filtered.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl">
          <ReportEmptyState compact title="No report found" message={`No report matches “${search.trim()}”.`} />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 @2xl/report:grid-cols-2 xl:grid-cols-3 @[52rem]/report:grid-cols-3 gap-4 items-start @3xl/report:items-stretch">
        {filtered.map((category) => {
          const Icon = category.icon;
          const open = searching || openKeys.has(category.key);
          const listId = `reports-home-${category.key}`;
          const headerContent = (
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <span
                className="w-9 h-9 rounded-lg bg-theme-purple-subtle text-theme-purple flex items-center justify-center shrink-0 mt-0.5"
                aria-hidden="true"
              >
                <Icon className="w-[18px] h-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-slate-900 leading-snug tracking-tight">
                  {category.label}
                </span>
                {/* Wide cards reserve two description lines so every card's header, and its first report row, line up. */}
                <span className="block text-xs text-slate-500 leading-normal mt-0.5 line-clamp-2 @3xl/report:min-h-9">
                  {category.description}
                </span>
              </div>
            </div>
          );
          return (
            <section key={category.key} className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] min-w-0 overflow-hidden flex flex-col">
              <h2>
                {/* Narrow: accordion toggle. Wide: static header, the list is always shown. */}
                <button
                  type="button"
                  onClick={() => toggle(category.key)}
                  aria-expanded={open}
                  aria-controls={listId}
                  className="@3xl/report:hidden w-full flex items-start justify-between gap-3 px-4 py-3.5 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-theme-purple/40"
                >
                  {headerContent}
                  <div className="flex items-center gap-2 shrink-0 self-start mt-0.5 ml-2">
                    <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 rounded-full px-2 py-0.5 tabular-nums">
                      {category.reports.length}
                    </span>
                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </div>
                </button>
                <div className="hidden @3xl/report:flex items-start justify-between gap-3 px-4 py-3.5">
                  {headerContent}
                  <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 rounded-full px-2 py-0.5 shrink-0 tabular-nums self-start mt-0.5 ml-3">
                    {category.reports.length}
                  </span>
                </div>
              </h2>
              <ul id={listId} className={`${open ? 'block' : 'hidden'} @3xl/report:block border-t border-slate-100 divide-y divide-slate-100`}>
                {category.reports.map((report) => (
                  <li key={report.id} className="flex items-center hover:bg-theme-purple-subtle/50 transition-colors">
                    <Link
                      to={reportPath(report.id)}
                      className="group flex-1 min-w-0 flex items-center justify-between gap-3 pl-4 pr-1 py-2.5 min-h-[52px] focus:outline-none focus-visible:bg-theme-purple-subtle/60"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-slate-800 group-hover:text-theme-purple transition-colors leading-snug">
                          {report.label}
                        </span>
                        <span className="block text-xs text-slate-500 leading-normal line-clamp-2 mt-0.5">
                          {report.description}
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-theme-purple shrink-0 ml-2 transition-colors" aria-hidden="true" />
                    </Link>
                    <div className="shrink-0 pr-2">
                      <ReportActionMenu report={getReport(report.id) || { ...report, categoryKey: category.key }} variant="home" />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </ReportPageLayout>
  );
}
