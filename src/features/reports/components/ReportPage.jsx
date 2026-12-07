import { Component, lazy, Suspense } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useReportAccessOverride } from '../ReportAccessContext';
import ReportActionMenu from '../actions/ReportActionMenu';
import { ReportActionsProvider, useReportActions } from '../actions/ReportActionsContext';
import { ALL_REPORTS, getCategory, getReport } from '../reportCatalog';
import ReportEmptyState from './ReportEmptyState';
import ReportHeader from './ReportHeader';
import ReportLoadingState from './ReportLoadingState';
import ReportPageLayout from './ReportPageLayout';

// One lazy component per report, created once at module load (each chunk downloads only when its page opens).
const REPORT_COMPONENTS = new Map(ALL_REPORTS.map((r) => [r.id, lazy(r.load)]));

/** Keeps a crash in one report from taking down the workspace. The page is keyed by report id, so it resets per report. */
class ReportErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(`Report "${this.props.reportId}" failed to render`, error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl">
          <ReportEmptyState
            variant="error"
            title="This report could not be displayed"
            message="Something went wrong while building the report. Reload the page; if it keeps happening, contact support."
            action={
              <button
                type="button"
                onClick={() => this.setState({ error: null })}
                className="h-11 px-4 rounded-lg bg-theme-purple text-white text-sm font-semibold hover:bg-theme-purple-dark cursor-pointer"
              >
                Try again
              </button>
            }
          />
        </div>
      );
    }
    return this.props.children;
  }
}

/** Frame of an earlier report body; Print and PDF read the report's rendered tables from it. */
function LegacyReportFrame({ readOnly, children }) {
  const actions = useReportActions();
  return (
    <div
      ref={actions?.frameRef}
      data-testid="legacy-report-frame"
      data-read-only={readOnly ? 'true' : undefined}
      className="flex-1 min-h-[480px] min-w-0 flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] print:border-0 print:shadow-none"
    >
      {children}
    </div>
  );
}

const backToReports = (
  <Link to="/reports" className="inline-flex h-11 items-center px-4 rounded-lg bg-theme-purple text-white text-sm font-semibold hover:bg-theme-purple-dark">
    Back to Reports
  </Link>
);

/**
 * One report's page: access check, header (title, description, breadcrumb, back) and the report body.
 * Rebuilt reports render their own ReportHeader (they add export actions and context) from `headerProps`.
 * Earlier report bodies keep their own filters, data loading and calculations unchanged inside a framed area.
 */
export default function ReportPage({ reportId, canView, canExport, legacyProps }) {
  const navigate = useNavigate();
  const accessOverride = useReportAccessOverride();
  const isSharedViewOnly = Boolean(accessOverride?.readOnly);
  const effectiveCanExport = isSharedViewOnly ? Boolean(accessOverride?.canExport) : Boolean(canExport);
  const safeLegacyProps = isSharedViewOnly ? {} : (legacyProps || {});
  const report = getReport(reportId);
  const category = report ? getCategory(report.categoryKey) : null;
  const ReportComponent = report ? REPORT_COMPONENTS.get(report.id) : null;

  if (!report) {
    return (
      <ReportPageLayout>
        <div className="bg-white border border-slate-200 rounded-xl">
          <ReportEmptyState variant="notFound" title="Report not found" message={`There is no report called “${reportId}”. It may have been renamed.`} action={backToReports} />
        </div>
      </ReportPageLayout>
    );
  }

  const headerProps = {
    icon: category.icon,
    title: report.title,
    description: report.description,
    breadcrumbs: [{ label: 'Reports', to: '/reports' }, { label: category.label }, { label: report.label }],
    onBack: () => navigate('/reports'),
  };

  if (!canView) {
    return (
      <ReportPageLayout>
        <ReportHeader {...headerProps} />
        <div className="bg-white border border-slate-200 rounded-xl">
          <ReportEmptyState
            variant="denied"
            title="You don't have access to this report"
            message={`${category.label} are not enabled for your account in this firm. Ask your administrator if you need them.`}
            action={backToReports}
          />
        </div>
      </ReportPageLayout>
    );
  }

  // Every report page gets the same ⋮ actions (Refresh, Share, Print, PDF, Excel) through one provider.
  const actionMenu = <ReportActionMenu report={report} />;

  if (report.rebuilt) {
    return (
      <ReportActionsProvider report={report}>
        <ReportPageLayout>
          <div data-read-only={isSharedViewOnly ? 'true' : undefined}>
            <ReportErrorBoundary reportId={report.id}>
              <Suspense fallback={
                <div className="bg-white border border-slate-200 rounded-xl"><ReportLoadingState /></div>
              }>
                <ReportComponent report={report} headerProps={{ ...headerProps, actions: actionMenu }} canExport={effectiveCanExport} readOnly={isSharedViewOnly} />
              </Suspense>
            </ReportErrorBoundary>
          </div>
        </ReportPageLayout>
      </ReportActionsProvider>
    );
  }

  return (
    <ReportActionsProvider report={report}>
      <ReportPageLayout fill>
        <ReportHeader {...headerProps} actions={actionMenu} />
        <ReportErrorBoundary reportId={report.id}>
          <LegacyReportFrame readOnly={isSharedViewOnly}>
            <Suspense fallback={<ReportLoadingState />}>
              <ReportComponent currentReport={report} topSearch="" readOnly={isSharedViewOnly} canExport={effectiveCanExport} {...safeLegacyProps} />
            </Suspense>
          </LegacyReportFrame>
        </ReportErrorBoundary>
      </ReportPageLayout>
    </ReportActionsProvider>
  );
}
