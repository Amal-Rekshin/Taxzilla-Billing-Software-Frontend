/**
 * Report permission service: which report actions the viewer may use. It mirrors the backend rules so that the menu
 * shows each action as available, or disabled with the reason; the backend still decides on every request.
 *
 *  - Print / PDF / Excel: the per-firm `reports.export` permission (useReportAccess). In the Accountant & CA portal,
 *    the shared firm's "allow downloads" setting.
 *  - Share: Accountant & CA Access (POST /api/accountant-access/links). The backend allows Super Admin, Admin and
 *    User accounts that have the "utilities.accountant-access" menu, and only for report categories they can see in
 *    the firm. Developer and Owner accounts manage the platform, not firm data, so they have no Share.
 *  - Shared-report recipients (portal, readOnly) never get Share or any action that changes data.
 */
import { useMemo } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useReportAccessOverride } from '../ReportAccessContext';
import useReportAccess from '../hooks/useReportAccess';

export const SHARE_MENU_KEY = 'utilities.accountant-access';

export function resolveReportActionPermissions({ auth, override, canExport, canViewReport, reportId }) {
  const readOnly = Boolean(override?.readOnly);
  const exportAllowed = readOnly ? Boolean(override?.canExport) : Boolean(canExport);
  const exportReason = exportAllowed
    ? ''
    : readOnly
      ? 'Downloads are turned off for this shared firm.'
      : 'You do not have permission to export reports in this firm.';

  let shareAllowed = false;
  let shareReason = '';
  if (readOnly) {
    shareReason = 'Shared reports cannot be shared again.';
  } else if (!auth) {
    shareReason = 'Sign in to share reports.';
  } else if (auth.isDeveloper || auth.isOwner) {
    shareReason = 'Sharing is for Super Admin, Admin and User accounts.';
  } else if (typeof auth.hasMenuAccess === 'function' && !auth.hasMenuAccess(SHARE_MENU_KEY)) {
    shareReason = 'Accountant & CA Access is not enabled for your account.';
  } else if (reportId && typeof canViewReport === 'function' && !canViewReport(reportId)) {
    shareReason = 'You do not have access to this report.';
  } else {
    shareAllowed = true;
  }

  return { readOnly, canExport: exportAllowed, exportReason, canShare: shareAllowed, shareReason };
}

/** Hook form of resolveReportActionPermissions for the signed-in viewer (or the portal recipient). */
export default function useReportActionPermissions(reportId) {
  const auth = useAuth();
  const override = useReportAccessOverride();
  const { canExport, canViewReport } = useReportAccess();
  return useMemo(
    () => resolveReportActionPermissions({ auth, override, canExport, canViewReport, reportId }),
    [auth, override, canExport, canViewReport, reportId]
  );
}
