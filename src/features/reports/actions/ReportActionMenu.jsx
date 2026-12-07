import { Eye, FileSpreadsheet, FileText, Loader2, MoreVertical, Printer, RefreshCw, Share2 } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { reportPath } from '../reportCatalog';
import FloatingMenu, { FloatingMenuDivider, FloatingMenuItem } from './FloatingMenu';
import { useReportActions } from './ReportActionsContext';
import useReportActionPermissions from './reportPermissions';
import ShareReportModal from './ShareReportModal';

const compactTriggerClass =
  'h-10 w-10 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 print:hidden';
const triggerClass =
  'h-11 w-11 @3xl/report:h-10 @3xl/report:w-10 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 print:hidden';

/**
 * The ⋮ action menu of a report.
 *
 *  variant "page" (report header): Refresh, Share, Print, Download PDF, Download Excel — run on the report as it is
 *  shown, with its current filters, through the page's ReportActionsProvider.
 *  variant "home" (a report in the Reports list): View report and Share report; printing needs the report open.
 *
 * Actions the report does not offer are left out; actions the viewer may not use stay visible, disabled, with the
 * reason. Shared-report recipients get no Share.
 */
export default function ReportActionMenu({ report, variant = 'page', className = '' }) {
  const anchorRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const navigate = useNavigate();
  const actions = useReportActions();
  const perms = useReportActionPermissions(report?.id);
  const close = useCallback(() => setOpen(false), []);

  if (!report) return null;
  const onPage = variant === 'page' && Boolean(actions);
  const busy = onPage ? actions.busy : null;
  const caps = onPage ? actions.caps : {};

  // Printing while the data is still loading would print an incomplete report.
  const exportBlocked = !perms.canExport || Boolean(caps.refreshing);
  const exportReason = !perms.canExport ? perms.exportReason : 'The report is still loading.';

  const run = (fn) => () => {
    setOpen(false);
    fn();
  };

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        data-testid="report-action-menu-button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${report.title}`}
        aria-busy={Boolean(busy)}
        title="Report actions"
        className={`${variant === 'home' ? compactTriggerClass : triggerClass} ${className}`}
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <MoreVertical className="w-4 h-4" aria-hidden="true" />}
      </button>

      <FloatingMenu anchorRef={anchorRef} open={open} onClose={close} label={`${report.title} actions`} testId="report-action-menu">
        {variant === 'home' && (
          <FloatingMenuItem icon={Eye} label="View report" testId="report-action-view" onSelect={run(() => navigate(reportPath(report.id)))} />
        )}
        {onPage && caps.refresh && (
          <FloatingMenuItem icon={RefreshCw} label="Refresh report" testId="report-action-refresh" busy={caps.refreshing} onSelect={run(actions.refresh)} />
        )}
        {!perms.readOnly && (
          <FloatingMenuItem
            icon={Share2}
            label="Share report"
            testId="report-action-share"
            disabled={!perms.canShare}
            reason={perms.shareReason}
            onSelect={run(() => setSharing(true))}
          />
        )}
        {onPage && (
          <>
            <FloatingMenuDivider />
            <FloatingMenuItem
              icon={Printer}
              label="Print report"
              testId="report-action-print"
              disabled={exportBlocked}
              reason={exportReason}
              busy={busy === 'print'}
              onSelect={run(actions.print)}
            />
            <FloatingMenuItem
              icon={FileText}
              label="Download PDF"
              testId="report-action-pdf"
              disabled={exportBlocked}
              reason={exportReason}
              busy={busy === 'pdf'}
              onSelect={run(actions.downloadPdf)}
            />
            {caps.excel && (
              <FloatingMenuItem
                icon={FileSpreadsheet}
                label={caps.excelLabel || 'Download Excel'}
                testId="report-action-excel"
                disabled={exportBlocked}
                reason={exportReason}
                busy={busy === 'excel'}
                onSelect={run(actions.exportExcel)}
              />
            )}
          </>
        )}
      </FloatingMenu>

      {sharing && <ShareReportModal report={report} open={sharing} onClose={() => setSharing(false)} />}
    </>
  );
}
