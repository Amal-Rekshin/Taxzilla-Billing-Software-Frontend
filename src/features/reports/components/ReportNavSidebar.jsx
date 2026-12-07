import { ChevronDown, LayoutGrid } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { filterCatalog, reportPath } from '../reportCatalog';
import ReportSearchInput from './ReportSearchInput';

/**
 * Desktop report navigation (≈250px). Search filters the list; categories collapse, and the category of the open
 * report is always expanded. Only categories the account may see are passed in.
 */
export default function ReportNavSidebar({ categories, activeReportId, activeCategoryKey, search, onSearchChange }) {
  const [collapsed, setCollapsed] = useState(() => new Set());
  const filtered = filterCatalog(categories, search);
  const searching = search.trim().length > 0;

  const toggle = (key) =>
    setCollapsed((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <nav aria-label="Reports" className="flex flex-col h-full min-h-0 w-full">
      <div className="p-3 border-b border-slate-200 space-y-2 shrink-0">
        <NavLink
          to="/reports"
          end
          className={({ isActive }) =>
            `flex items-center gap-2 h-9 px-2.5 rounded-lg text-sm font-semibold transition-colors ${
              isActive ? 'bg-theme-purple-subtle text-theme-purple' : 'text-slate-700 hover:bg-slate-100'
            }`
          }
        >
          <LayoutGrid className="w-4 h-4" aria-hidden="true" />
          All reports
        </NavLink>
        <ReportSearchInput value={search} onChange={onSearchChange} />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto py-2 [scrollbar-width:thin]">
        {filtered.length === 0 && <p className="px-4 py-6 text-xs text-slate-500 text-center">No report matches “{search.trim()}”.</p>}
        {filtered.map((category) => {
          const Icon = category.icon;
          const isCategoryActive = category.key === activeCategoryKey;
          const open = searching || isCategoryActive || !collapsed.has(category.key);
          const listId = `report-nav-${category.key}`;
          return (
            <div key={category.key} className="px-2 pb-1">
              <button
                type="button"
                onClick={() => toggle(category.key)}
                aria-expanded={open}
                aria-controls={listId}
                disabled={searching || isCategoryActive}
                className={`w-full flex items-center gap-2 h-8 px-2.5 rounded-md text-[11px] font-semibold uppercase tracking-wide transition-colors ${
                  isCategoryActive
                    ? 'text-theme-purple bg-theme-purple-subtle/40'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                } disabled:hover:bg-theme-purple-subtle/40 disabled:cursor-default cursor-pointer`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="flex-1 text-left truncate">{category.label}</span>
                <span className="text-[10px] font-medium text-slate-400 mr-0.5 tabular-nums">{category.reports.length}</span>
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform ${open ? '' : '-rotate-90'}`} aria-hidden="true" />
              </button>
              {open && (
                <ul id={listId} className="mt-1 mb-1.5 ml-4 border-l border-slate-200/80 pl-2.5 space-y-0.5">
                  {category.reports.map((report) => {
                    const isReportActive = report.id === activeReportId;
                    return (
                      <li key={report.id}>
                        <NavLink
                          to={reportPath(report.id)}
                          aria-current={isReportActive ? 'page' : undefined}
                          className={`block px-2.5 py-1.5 rounded-md text-[13px] leading-5 truncate transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 ${
                            isReportActive
                              ? 'bg-theme-purple text-white font-semibold shadow-xs'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                          title={report.title}
                        >
                          {report.label}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </nav>
  );
}
