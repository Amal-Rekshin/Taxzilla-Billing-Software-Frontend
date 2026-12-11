import { Download, Maximize2, Minimize2, Printer, ZoomIn, ZoomOut } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import DocumentPages from '../../../../documents/DocumentPages';
import { downloadDocumentPdf, downloadReportPdf, layoutCopies, layoutReport, loadDocument, printLayout, quickReport } from '../../../../documents/documentService';
import { documentTypeOf } from '../../../../documents/documentTypes';
import { ALL_PRINTABLE_DOCUMENTS, resolveEffectivePrintConfig } from '../../../../utils/printConfigurationResolver';
import { getActiveFirmId } from '../../../../utils/settingsStorage';
import { latestRecord, sampleRecord, sampleReport } from './previewRecords';

/**
 * The designer's preview: the same pages Print and PDF produce, drawn with the settings being edited (`draft`).
 * Without a draft the saved settings are shown. `config` overrides both with one ready configuration.
 */
export default function PrintDocumentPreview({ draft = null, config = null, selectedDocType = 'sale', onSelectDocType, showNotification, useSampleOnly = false }) {
  const [zoom, setZoom] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loaded, setLoaded] = useState({});
  const [reportPages, setReportPages] = useState({});
  const [layout, setLayout] = useState(null);
  const firmId = getActiveFirmId();

  const meta = ALL_PRINTABLE_DOCUMENTS.find((d) => d.key === selectedDocType) || ALL_PRINTABLE_DOCUMENTS[0];
  const isReport = documentTypeOf(selectedDocType).kind === 'report';
  const effectiveConfig = useMemo(
    () => config || resolveEffectivePrintConfig(selectedDocType, firmId, draft),
    [config, selectedDocType, firmId, draft]
  );
  const isDownloadDefault = !isReport && effectiveConfig?.defaultAction === 'download';
  const copyCount = isReport ? 1 : Math.min(10, Math.max(1, Number(effectiveConfig?.printCopies) || 1));

  const row = useMemo(() => (isReport || useSampleOnly ? null : latestRecord(selectedDocType)), [isReport, useSampleOnly, selectedDocType, firmId]); // eslint-disable-line react-hooks/exhaustive-deps
  const sample = useMemo(() => (isReport ? null : sampleRecord(selectedDocType)), [isReport, selectedDocType]);

  useEffect(() => {
    if (!row) return undefined;
    let cancelled = false;
    loadDocument(row, selectedDocType)
      .then((record) => !cancelled && setLoaded({ row, record }))
      .catch(() => !cancelled && setLoaded({ row, record: null })); // the sample is shown instead
    return () => {
      cancelled = true;
    };
  }, [row, selectedDocType]);

  const record = row && loaded.row === row && loaded.record ? loaded.record : sample;
  const isSample = record === sample;

  const reportDoc = useMemo(() => (isReport ? sampleReport(selectedDocType, meta.defaultDocTitle) : null), [isReport, selectedDocType, meta]);
  const quick = useMemo(() => (reportDoc ? quickReport(reportDoc, { draft, config }) : null), [reportDoc, draft, config]);
  useEffect(() => {
    if (!reportDoc) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      layoutReport(reportDoc, { draft, config })
        .then((job) => !cancelled && setReportPages({ quick, layout: job.layout }))
        .catch(() => null);
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [reportDoc, quick, draft, config]);
  const reportLayout = reportPages.quick === quick ? reportPages.layout : quick;

  const handleDownloadPdf = async () => {
    try {
      if (isReport) {
        await downloadReportPdf(reportDoc, { draft, config });
      } else {
        await downloadDocumentPdf(record, selectedDocType, { printer: 'regular', draft, config });
      }
      showNotification?.('PDF downloaded using current print settings');
    } catch (err) {
      showNotification?.(`The PDF could not be generated: ${err?.message || 'unknown error'}`);
    }
  };

  const handlePrint = async () => {
    if (isDownloadDefault) {
      await handleDownloadPdf();
      return;
    }
    try {
      const job = isReport
        ? await layoutReport(reportDoc, { draft, config })
        : await layoutCopies(record, selectedDocType, { printer: 'regular', draft, config });
      await printLayout(job.layout);
      showNotification?.('Sent document to printer dialog');
    } catch (err) {
      showNotification?.(`The test page could not be printed: ${err?.message || 'unknown error'}`);
    }
  };

  const changeZoom = (delta) => setZoom((z) => Math.min(150, Math.max(50, z + delta)));
  const pageCount = layout && !layout.quick ? layout.pages.length : 0;

  return (
    <div className={`flex flex-col h-full bg-slate-100 rounded-xl border border-slate-300 shadow-sm overflow-hidden ${isFullscreen ? 'fixed inset-4 z-50 bg-white' : ''}`}>
      <div className="bg-slate-800 text-white px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Live Preview:</span>
          <select
            aria-label="Document to preview"
            value={selectedDocType}
            onChange={(e) => onSelectDocType?.(e.target.value)}
            className="bg-slate-700 text-white border border-slate-600 rounded px-2.5 py-1 text-xs font-bold outline-none cursor-pointer"
          >
            {ALL_PRINTABLE_DOCUMENTS.map((doc) => (
              <option key={doc.key} value={doc.key}>{doc.label} ({doc.category})</option>
            ))}
          </select>
          <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${isReport || isSample ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'}`}>
            {isReport || isSample ? 'Sample data' : 'Your latest document'}
          </span>
          {copyCount > 1 && <span className="text-[10px] text-slate-300">{copyCount} copies</span>}
          {pageCount > 1 && <span className="text-[10px] text-slate-300">{pageCount} pages</span>}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-700 rounded px-1.5 py-0.5 border border-slate-600">
            <button type="button" onClick={() => changeZoom(-10)} className="p-1 text-slate-300 hover:text-white cursor-pointer" title="Zoom Out"><ZoomOut className="w-3.5 h-3.5" /></button>
            <span className="text-[11px] font-mono px-1.5 text-slate-200">{zoom}%</span>
            <button type="button" onClick={() => changeZoom(10)} className="p-1 text-slate-300 hover:text-white cursor-pointer" title="Zoom In"><ZoomIn className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => setZoom(100)} className="text-[10px] text-slate-400 hover:text-white ml-1 border-l border-slate-600 pl-1 cursor-pointer">Reset</button>
          </div>
          <button type="button" onClick={handleDownloadPdf} className="flex items-center gap-1.5 bg-slate-700 hover:bg-slate-600 text-white border border-slate-500 px-2.5 py-1 rounded text-xs font-bold cursor-pointer" title="Download PDF with current print settings">
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 bg-theme-purple hover:bg-theme-purple-light text-white px-2.5 py-1 rounded text-xs font-bold cursor-pointer"
            title={isDownloadDefault ? 'Directly Download PDF (Default Print Action)' : 'Open Browser Print Dialog'}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{isDownloadDefault ? 'Test Print (PDF)' : 'Test Print'}</span>
          </button>
          <button type="button" onClick={() => setIsFullscreen(!isFullscreen)} className="p-1.5 hover:bg-slate-700 rounded text-slate-300 hover:text-white cursor-pointer" title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Preview'}>
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 bg-slate-200/70" id="live-print-document-preview">
        <div style={{ width: `${zoom}%`, margin: '0 auto' }}>
          {isReport
            ? <DocumentPages layout={reportLayout} onLayout={setLayout} />
            : <DocumentPages record={record} type={selectedDocType} printer="regular" draft={draft} config={config} showCopies={true} onLayout={setLayout} />}
        </div>
      </div>
    </div>
  );
}
