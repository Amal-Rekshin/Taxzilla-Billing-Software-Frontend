import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { downloadReportPdf, printReport } from '../../../documents/documentService';
import { useReportAccessOverride } from '../ReportAccessContext';
import { registerPageReport } from './pageReport';
import { extractDocumentFromDom, fromColumnDocument, reportFileBase } from './reportDocument';

/**
 * Report actions for one report page (ReportPage wraps every report in a provider).
 *
 * A report supplies what its actions work on; the shared menu (ReportActionMenu) and the filter bar's buttons run them:
 *  - ReportTopBarFilters registers the report's filters, Refresh and Excel handlers (useRegisterReportTools), so
 *    every report that uses the shared filter bar gets them without code of its own.
 *  - A report with structured export data registers it (useReportDocumentSource); any other report is read from the
 *    tables it rendered inside the frame (reportFrameRef).
 *
 * Every action reports its outcome in one status notice, and Accountant & CA portal events are recorded here.
 */
const ReportActionsContext = createContext(null);

export function useReportActions() {
  return useContext(ReportActionsContext);
}

const sameCaps = (a, b) => a.refresh === b.refresh && a.excel === b.excel && a.refreshing === b.refreshing && a.excelLabel === b.excelLabel;

function filtersFrom(tools, frame) {
  const out = [];
  const f = tools?.filters || {};
  if (f.dateMode === 'asOf') {
    if (f.asOfDate) out.push(['As on', f.asOfDate]);
  } else if (f.period && /all dates/i.test(f.period)) {
    out.push(['Period', 'All dates']);
  } else if (f.fromDate || f.toDate) {
    const range = `${f.fromDate || '…'} – ${f.toDate || '…'}`;
    out.push(['Period', f.period && f.period !== 'Custom' ? `${f.period} (${range})` : range]);
  }
  if (f.firm && !/^all firms$/i.test(String(f.firm))) out.push(['Firm', f.firm]);
  if (f.godown) out.push(['Godown', f.godown]);
  return [...out, ...activeBarFilters(frame)];
}

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/**
 * Other filters chosen in the report's filter bars ([data-report-filters]): drop-downs not left at "All …", ticked
 * options and typed filters. Read at print time, so a report's own filters need no extra code.
 */
export function activeBarFilters(frame) {
  const out = [];
  const bars = frame?.querySelectorAll?.('[data-report-filters]') || [];
  bars.forEach((bar) => {
    bar.querySelectorAll('select').forEach((sel) => {
      const text = clean(sel.selectedOptions?.[0]?.textContent || sel.value);
      if (!text || /^(all|select)\b/i.test(text)) return;
      const label = clean(sel.getAttribute('aria-label') || sel.getAttribute('title') || '');
      out.push([label && !/^(all|select)\b/i.test(label) ? label.replace(/^filter by\s+/i, '') : 'Filter', text]);
    });
    bar.querySelectorAll('input[type="checkbox"]').forEach((box) => {
      if (box.checked) out.push([clean(box.closest('label')?.textContent) || 'Option', 'Yes']);
    });
    bar.querySelectorAll('input[type="text"], input[type="search"], input:not([type])').forEach((input) => {
      const hint = clean(input.getAttribute('placeholder') || input.getAttribute('aria-label') || '');
      if (!input.value || !/filter|search/i.test(hint)) return;
      out.push([hint.replace(/\.{2,}|…/g, '').replace(/^search\s*/i, 'Search ').trim() || 'Search', clean(input.value)]);
    });
  });
  return out;
}

const TONES = {
  success: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', Icon: CheckCircle2 },
  error: { cls: 'border-rose-200 bg-rose-50 text-rose-700', Icon: AlertTriangle },
  info: { cls: 'border-sky-200 bg-sky-50 text-sky-800', Icon: Info },
};

function ActionNotice({ notice, onClose }) {
  if (!notice) return null;
  const { cls, Icon } = TONES[notice.tone] || TONES.info;
  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto z-[70] flex justify-end pointer-events-none print:hidden">
      <div
        role={notice.tone === 'error' ? 'alert' : 'status'}
        data-testid="report-action-notice"
        className={`pointer-events-auto flex items-start gap-2 max-w-sm rounded-lg border px-3 py-2.5 text-[13px] shadow-lg ${cls}`}
      >
        <Icon className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">{notice.text}</span>
        <button type="button" onClick={onClose} aria-label="Dismiss" className="p-0.5 -m-0.5 rounded hover:bg-black/5 cursor-pointer">
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ReportActionsProvider({ report, children }) {
  const auth = useAuth();
  const override = useReportAccessOverride();
  const frameRef = useRef(null);
  const toolsRef = useRef(null);
  const sourceRef = useRef(null);
  const busyRef = useRef(new Set());
  const [caps, setCaps] = useState({ refresh: false, excel: false, refreshing: false, excelLabel: '' });
  const [busy, setBusy] = useState(null); // 'print' | 'pdf' | 'excel' | null
  const [notice, setNotice] = useState(null);
  const noticeTimer = useRef(null);

  const notify = useCallback((tone, text) => {
    clearTimeout(noticeTimer.current);
    setNotice({ tone, text });
    noticeTimer.current = setTimeout(() => setNotice(null), tone === 'error' ? 8000 : 4000);
  }, []);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const registerTools = useCallback((tools) => {
    toolsRef.current = tools;
    const next = {
      refresh: typeof tools?.onRefresh === 'function',
      excel: typeof tools?.onExportExcel === 'function',
      refreshing: Boolean(tools?.isLoading),
      excelLabel: tools?.excelLabel || '',
    };
    setCaps((cur) => (sameCaps(cur, next) ? cur : next));
  }, []);

  const unregisterTools = useCallback((tools) => {
    if (toolsRef.current !== tools) return;
    toolsRef.current = null;
    setCaps({ refresh: false, excel: false, refreshing: false, excelLabel: '' });
  }, []);

  const company = useMemo(() => {
    if (override?.readOnly) return { name: override?.firm?.name || '', gstin: override?.firm?.gstin || '' };
    const firm = auth?.activeFirm || {};
    return { name: firm.name || firm.firmName || firm.businessName || '', gstin: firm.gstin || '' };
  }, [auth?.activeFirm, override]);

  /** The complete report as a document for Print and PDF. */
  const buildDocument = useCallback(() => {
    const now = new Date();
    const source = sourceRef.current?.();
    const body = source
      ? fromColumnDocument(source)
      : { ...extractDocumentFromDom(frameRef.current), filters: filtersFrom(toolsRef.current, frameRef.current) };
    return {
      title: report?.title || 'Report',
      description: report?.description || '',
      key: report?.id || '',
      category: report?.category || '',
      company,
      // A shared report belongs to another firm: it is drawn without this account's print settings.
      foreignFirm: Boolean(override?.readOnly),
      watermark: override?.readOnly ? override?.watermarkText || '' : '',
      generatedAt: now,
      fileBase: reportFileBase(report?.title, now),
      ...body,
    };
  }, [report, company, override]);

  /** Runs one action at a time per kind (a double click does not print twice). */
  const guarded = useCallback(
    async (kind, fn) => {
      if (busyRef.current.has(kind)) return undefined;
      busyRef.current.add(kind);
      setBusy(kind);
      try {
        return await fn();
      } finally {
        busyRef.current.delete(kind);
        setBusy((b) => (b === kind ? null : b));
      }
    },
    []
  );

  const exportBlockedByOverride = Boolean(override?.readOnly && !override?.canExport);

  const print = useCallback(
    () =>
      guarded('print', async () => {
        if (exportBlockedByOverride) return;
        try {
          const doc = buildDocument();
          override?.onEvent?.('REPORT_PRINTED', 'print');
          await printReport(doc);
        } catch (err) {
          notify('error', `The print preview could not be opened: ${err?.message || 'unknown error'}.`);
        }
      }),
    [guarded, exportBlockedByOverride, buildDocument, override, notify]
  );

  const downloadPdf = useCallback(
    () =>
      guarded('pdf', async () => {
        if (exportBlockedByOverride) return;
        try {
          const doc = buildDocument();
          override?.onEvent?.('REPORT_EXPORTED', 'pdf');
          const { fileName } = await downloadReportPdf(doc);
          notify('success', `${fileName} downloaded.`);
        } catch (err) {
          notify('error', `The PDF could not be created: ${err?.message || 'unknown error'}.`);
        }
      }),
    [guarded, exportBlockedByOverride, buildDocument, override, notify]
  );

  const exportExcel = useCallback(
    () =>
      guarded('excel', async () => {
        if (exportBlockedByOverride) return;
        const handler = toolsRef.current?.onExportExcel;
        if (typeof handler !== 'function') return;
        try {
          override?.onEvent?.('REPORT_EXPORTED', 'xlsx');
          await handler();
        } catch (err) {
          notify('error', `The Excel file could not be created: ${err?.message || 'unknown error'}.`);
        }
      }),
    [guarded, exportBlockedByOverride, override, notify]
  );

  const refresh = useCallback(async () => {
    const handler = toolsRef.current?.onRefresh;
    if (typeof handler !== 'function') return;
    try {
      await handler();
    } catch (err) {
      notify('error', `The report could not be refreshed: ${err?.message || 'unknown error'}.`);
    }
  }, [notify]);

  const value = useMemo(
    () => ({
      report,
      company,
      frameRef,
      sourceRef,
      caps,
      busy,
      registerTools,
      unregisterTools,
      buildDocument,
      print,
      downloadPdf,
      exportExcel,
      refresh,
      notify,
    }),
    [report, company, caps, busy, registerTools, unregisterTools, buildDocument, print, downloadPdf, exportExcel, refresh, notify]
  );

  useEffect(() => registerPageReport({ print }), [print]);

  return (
    <ReportActionsContext.Provider value={value}>
      {children}
      <ActionNotice notice={notice} onClose={() => setNotice(null)} />
    </ReportActionsContext.Provider>
  );
}

/**
 * Called by the shared filter bar: makes the report's filters, Refresh and Excel export available to the report's
 * action menu. Outside a report page (no provider) it does nothing.
 */
export function useRegisterReportTools(tools) {
  const ctx = useContext(ReportActionsContext);
  const register = ctx?.registerTools;
  const unregister = ctx?.unregisterTools;
  const holder = useRef(null);
  // Latest handlers every render (they are usually inline functions); availability changes re-render the menu.
  useLayoutEffect(() => {
    if (!register) return;
    holder.current = tools;
    register(tools);
  });
  useEffect(() => {
    if (!unregister) return undefined;
    return () => unregister(holder.current);
  }, [unregister]);
}

/**
 * For reports that already build an export document (utils/reportExport.js contract): Print and PDF use it instead
 * of reading the rendered tables. `build` is called at the moment of printing, with the report's current rows.
 */
export function useReportDocumentSource(build) {
  const ctx = useContext(ReportActionsContext);
  const sourceRef = ctx?.sourceRef;
  useLayoutEffect(() => {
    if (!sourceRef) return undefined;
    sourceRef.current = build;
    return () => {
      if (sourceRef.current === build) sourceRef.current = null;
    };
  });
}
