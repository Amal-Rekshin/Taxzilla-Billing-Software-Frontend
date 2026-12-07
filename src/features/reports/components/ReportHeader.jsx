import PageSectionHeader from '../../../components/common/PageSectionHeader';
import ReportBreadcrumb from './ReportBreadcrumb';

/**
 * Title block of a report page, built on the app-wide PageSectionHeader (one consistent header on every page).
 *  - Breadcrumb (Reports › Category › Report) sits on a slim line above the card on wider containers, so the header
 *    keeps its compact height; narrow containers rely on the back button instead.
 *  - `context` chips (firm, period) render under the title row; `actions` (export…) sit on the right.
 */
export default function ReportHeader({ icon, title, description, breadcrumbs, onBack, backLabel = 'Back to Reports', context, actions }) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      {breadcrumbs && (
        <div className="hidden @3xl/report:block px-1 print:hidden">
          <ReportBreadcrumb items={breadcrumbs} />
        </div>
      )}
      <PageSectionHeader
        icon={icon}
        title={title}
        description={description}
        onBack={onBack}
        backLabel={backLabel}
        actions={actions}
        data-testid="report-header"
      >
        {context && <div className="flex flex-wrap items-center gap-1.5">{context}</div>}
      </PageSectionHeader>
    </div>
  );
}

/** Small neutral chip for header context ("Alpha Traders", "This Month (01/11/2026 – 30/11/2026)"). */
export function ReportContextChip({ icon: Icon, children, title }) {
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 max-w-full rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600"
    >
      {Icon && <Icon className="w-3 h-3 shrink-0 text-slate-400" aria-hidden="true" />}
      <span className="truncate">{children}</span>
    </span>
  );
}
