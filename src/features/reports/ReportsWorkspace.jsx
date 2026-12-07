import { useEffect, useRef, useState } from 'react';
import { useReportAccessOverride } from './ReportAccessContext';
import ReportNavSidebar from './components/ReportNavSidebar';
import ReportPage from './components/ReportPage';
import ReportsHome from './components/ReportsHome';
import useReportAccess from './hooks/useReportAccess';
import { getReport } from './reportCatalog';

/**
 * Reports workspace: /reports is the Reports home, /reports/:reportId is that report's own page.
 *
 * Layout follows the space the workspace actually gets beside the main app sidebar (container query "reports"):
 *   ≥ 56rem  report navigation sidebar (250px) + the selected report or home
 *   < 56rem  no permanent report sidebar; home shows categories as accordions and each report opens full width
 *            with a back button to Reports home
 */
export default function ReportsWorkspace({
  reportId = null,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  externalSearch,
  onExternalSearchChange,
}) {
  const { visibleCategories, canViewReport, canExport } = useReportAccess();
  const accessOverride = useReportAccessOverride();
  const isSharedViewOnly = Boolean(accessOverride?.readOnly);
  const [internalSearch, setInternalSearch] = useState('');
  const search = externalSearch !== undefined ? externalSearch : internalSearch;
  const setSearch = onExternalSearchChange || setInternalSearch;
  const scrollRef = useRef(null);

  const report = getReport(reportId);
  const activeCategoryKey = report?.categoryKey || null;

  // Each report starts at the top of its page.
  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: 0 });
  }, [reportId]);

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 bg-[#F8F9FB] font-['Inter',system-ui,-apple-system,'Segoe_UI',sans-serif] text-slate-800">
      {/* <TopNavbar
        showSearch={false}
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
        showAddSale
        showAddPurchase
      /> */}

      <div className="@container/reports flex-1 min-h-0 min-w-0 flex">
        <aside className="hidden lg:flex @3xl/reports:flex w-[250px] shrink-0 bg-white border-r border-slate-200 print:hidden">
          <ReportNavSidebar
            categories={visibleCategories}
            activeReportId={report?.id || null}
            activeCategoryKey={activeCategoryKey}
            search={search}
            onSearchChange={setSearch}
          />
        </aside>

        <div ref={scrollRef} className="flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden">
          {reportId ? (
            <ReportPage
              key={reportId}
              reportId={reportId}
              canView={canViewReport(reportId)}
              canExport={canExport}
              legacyProps={isSharedViewOnly ? {} : { onNavigateToCreateSale, onNavigateToCreatePurchase }}
            />
          ) : (
            <ReportsHome categories={visibleCategories} search={search} onSearchChange={setSearch} />
          )}
        </div>
      </div>
    </div>
  );
}
