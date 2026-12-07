import { useCallback, useMemo } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useReportAccessOverride } from '../ReportAccessContext';
import { REPORT_CATEGORIES, getCategory, getReport } from '../reportCatalog';

/**
 * Report permissions in the active firm.
 *  - A category is visible when the account has its menu key (sidebar access control). All keys sit under
 *    "reports", so this also requires the per-firm `reports.view` permission (utils/firmPermissions.js).
 *  - Export (Excel / PDF / print) needs the per-firm `reports.export` permission.
 * The backend still enforces access on every API the reports call; this only keeps the UI honest.
 *
 * In the Accountant & CA portal, ReportAccessOverrideContext supplies the shared reports instead.
 */
export default function useReportAccess() {
  const auth = useAuth();
  const override = useReportAccessOverride();

  const canViewCategory = useCallback(
    (categoryKey) => {
      const category = getCategory(categoryKey);
      if (!category) return false;
      if (!auth || typeof auth.hasMenuAccess !== 'function') return true;
      return Boolean(auth.hasMenuAccess(category.menuKey));
    },
    [auth]
  );

  const canViewReport = useCallback(
    (reportId) => {
      const report = getReport(reportId);
      return Boolean(report && canViewCategory(report.categoryKey));
    },
    [canViewCategory]
  );

  const canExport = useMemo(() => {
    if (!auth || typeof auth.hasFirmPermission !== 'function') return true;
    return auth.hasFirmPermission('reports.export') !== false;
  }, [auth]);

  const visibleCategories = useMemo(
    () => REPORT_CATEGORIES.filter((c) => canViewCategory(c.key)),
    [canViewCategory]
  );

  if (override) return override;
  return { canViewCategory, canViewReport, canExport, visibleCategories };
}
