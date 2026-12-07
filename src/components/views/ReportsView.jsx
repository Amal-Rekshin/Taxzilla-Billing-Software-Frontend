import ReportsWorkspace from '../../features/reports/ReportsWorkspace';

/**
 * Route entry for the Reports module (kept at this path for App.jsx and existing imports).
 * The workspace, catalog and shared report components live in src/features/reports.
 * `initialReportId` = null/undefined shows Reports home; otherwise that report's own page.
 */
export default function ReportsView({ initialReportId = null, onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  return (
    <ReportsWorkspace
      reportId={initialReportId || null}
      onNavigateToCreateSale={onNavigateToCreateSale}
      onNavigateToCreatePurchase={onNavigateToCreatePurchase}
    />
  );
}
