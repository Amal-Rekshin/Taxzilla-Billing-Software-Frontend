import { Download, FileText, Printer, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import DocumentPages from './DocumentPages';
import { downloadReportPdf, layoutReport, printLayout, printReport } from './documentService';

/** Preview of a report or statement: the pages that Print and Download PDF produce. `doc` is made by tableDocument(). */
export default function ReportPreviewModal({ doc, onClose }) {
  const [state, setState] = useState({});
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    layoutReport(doc)
      .then((job) => !cancelled && setState({ doc, layout: job.layout }))
      .catch((error) => !cancelled && setState({ doc, error }));
    return () => {
      cancelled = true;
    };
  }, [doc]);

  useEffect(() => {
    // A statement of the previous firm must not stay on screen after a firm switch.
    window.addEventListener('taxzilla_active_firm_changed', onClose);
    return () => window.removeEventListener('taxzilla_active_firm_changed', onClose);
  }, [onClose]);

  const run = (name, action) => async () => {
    if (busy) return;
    setBusy(name);
    setNotice('');
    try {
      await action(doc);
    } catch (err) {
      setNotice(err?.message || 'This could not be done.');
    } finally {
      setBusy('');
    }
  };

  const ready = state.doc === doc;
  const handlePrint = () => {
    if (ready && state.layout) {
      return printLayout({ ...state.layout, title: doc.fileBase || state.layout.title });
    }
    return printReport(doc);
  };
  const button = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60';
  return createPortal(
    <div className="fixed inset-0 z-999999 bg-slate-900/70 flex items-center justify-center p-3 md:p-6 font-sans" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden border border-slate-200 flex flex-col max-h-[94vh]" role="dialog" aria-modal="true" aria-label="Report preview" onClick={(e) => e.stopPropagation()}>
        <div className="bg-[#753c8d] text-white px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-extrabold text-sm"><FileText className="w-4 h-4" /> {doc.title} Preview</h3>
          <div className="flex items-center gap-2">
            <button type="button" disabled={Boolean(busy)} onClick={run('print', handlePrint)} className={`${button} bg-white text-[#753c8d]`}><Printer className="w-3.5 h-3.5" /> {busy === 'print' ? 'Preparing…' : 'Print'}</button>
            <button type="button" disabled={Boolean(busy)} onClick={run('pdf', downloadReportPdf)} className={`${button} bg-white/15 hover:bg-white/25`}><Download className="w-3.5 h-3.5" /> {busy === 'pdf' ? 'Preparing…' : 'Download PDF'}</button>
            <button type="button" onClick={onClose} aria-label="Close preview" className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"><X className="w-5 h-5" /></button>
          </div>
        </div>
        {notice && <p role="alert" className="bg-slate-800 text-white text-xs px-4 py-1.5">{notice}</p>}
        <div className="p-4 md:p-6 overflow-auto bg-slate-100/70 flex-1">
          {ready && state.error && <p role="alert" className="text-sm text-rose-700">{state.error.message}</p>}
          {ready && state.layout && <DocumentPages layout={state.layout} />}
          {!ready && <p role="status" className="text-sm text-slate-500 text-center p-8">Preparing the preview…</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
