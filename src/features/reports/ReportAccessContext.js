import { createContext, useContext } from 'react';

/**
 * Optional override of report access, provided only by the Accountant & CA portal (features/sharedReports).
 * Shape: { readOnly, visibleCategories, canViewCategory(key), canViewReport(id), canExport, onEvent(type, format),
 *         firm: { id, name, gstin }, watermarkText }.
 * In the app it is null and report access comes from the signed-in account (hooks/useReportAccess.js).
 */
export const ReportAccessOverrideContext = createContext(null);

export function useReportAccessOverride() {
  return useContext(ReportAccessOverrideContext);
}

export function useIsSharedViewOnly() {
  return Boolean(useContext(ReportAccessOverrideContext)?.readOnly);
}
