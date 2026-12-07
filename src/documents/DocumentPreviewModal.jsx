import { Download, FileText, Printer, Share2, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import DocumentPages from './DocumentPages';
import { documentTypeOf, resolveDocumentKey } from './documentTypes';
import { buildDocumentModel } from './documentModel';
import { assertActiveFirm, downloadDocumentPdf, isThermalDefault, loadDocument, printDocument } from './documentService';
import { resolveEffectivePrintConfig } from '../utils/printConfigurationResolver';
import { shareDocumentWithPdf } from '../utils/reportDocumentShare';

// Loaded on demand by context/PreviewContext: the print engine is not needed until a preview opens.

/** Changes whenever saved print settings change, the firm changes or the settings were read from the server again. */
function useSettingsRevision() {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const bump = () => setRevision((r) => r + 1);
    const events = ['taxzilla_print_config_changed', 'taxzilla_settings_ns_updated', 'taxzilla_settings_updated', 'taxzilla_active_firm_changed'];
    events.forEach((e) => window.addEventListener(e, bump));
    return () => events.forEach((e) => window.removeEventListener(e, bump));
  }, []);
  return revision;
}

const Shell = ({ children, onClose, ...rest }) =>
  createPortal(
    <div className="fixed inset-0 z-999999 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 md:p-6 font-sans" onClick={onClose} {...rest}>
      {children}
    </div>,
    document.body,
  );

/** Preview of one document: exactly the pages Print and PDF produce, with the firm's saved print settings. */
export function DocumentPreviewModal({ data, type = 'sale', onClose, aside = null }) {
  const [state, setState] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!data) return undefined;
    let cancelled = false;
    setState({ status: 'loading' });
    loadDocument(data, type)
      .then((record) => {
        if (!cancelled) setState({ status: 'ready', record });
      })
      .catch((error) => {
        if (!cancelled) setState({ status: 'error', error });
      });
    return () => {
      cancelled = true;
    };
  }, [data, type, attempt]);

  if (!data) return null;
  if (state.status === 'ready') return <DocumentPreviewBody record={state.record} type={type} onClose={onClose} aside={aside} />;
  return (
    <Shell role={state.status === 'error' ? 'alert' : 'status'}>
      <div className="bg-white rounded-xl border border-slate-200 shadow-lg p-5 max-w-sm w-full text-sm text-slate-700">
        {state.status === 'error' ? (
          <>
            <p className="font-bold text-slate-900">The document could not be loaded</p>
            <p className="text-xs text-slate-500 mt-1">{state.error?.message || 'The server did not return the document.'}</p>
            <div className="flex justify-end gap-2 mt-4">
              <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer">Close</button>
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="px-3 py-1.5 rounded-lg bg-[#753C8D] text-white text-xs font-semibold cursor-pointer">Retry</button>
            </div>
          </>
        ) : (
          <p className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-[#753C8D] border-t-transparent rounded-full animate-spin" /> Loading the document…</p>
        )}
      </div>
    </Shell>
  );
}

function DocumentPreviewBody({ record, type, onClose, aside }) {
  const revision = useSettingsRevision();
  const key = resolveDocumentKey(type, record);
  const thermalPossible = documentTypeOf(key).kind !== 'report';
  const [printer, setPrinter] = useState(() => (thermalPossible && isThermalDefault() ? 'thermal' : 'regular'));
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');

  const model = useMemo(() => {
    try {
      assertActiveFirm(record);
      return buildDocumentModel(record, type, resolveEffectivePrintConfig(key));
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record, type, key, revision]);

  const run = (name, action) => async () => {
    if (busy) return;
    setBusy(name);
    setNotice('');
    try {
      const result = await action();
      if (result?.message) setNotice(result.message);
    } catch (err) {
      setNotice(err?.message || 'This could not be done.');
    } finally {
      setBusy('');
    }
  };

  const button = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer active:scale-95 disabled:opacity-60';
  return (
    <Shell onClose={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden border border-slate-200 flex flex-col max-h-[94vh]" role="dialog" aria-modal="true" aria-label="Document preview" onClick={(e) => e.stopPropagation()}>
        <div className="bg-[#753c8d] text-white px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-purple-200 shrink-0" />
            <h3 className="font-extrabold text-xs md:text-sm truncate max-w-xs md:max-w-md">
              {[`${model?.title || 'Document'} Preview`, model?.docNo].filter(Boolean).join(' — ')}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {thermalPossible && (
              <div className="flex items-center bg-black/20 rounded-lg p-0.5 text-xs font-semibold border border-white/20" role="group" aria-label="Printer">
                {[['regular', 'A4'], ['thermal', 'Thermal']].map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={printer === id} onClick={() => setPrinter(id)} className={`px-2 py-1 rounded-md cursor-pointer ${printer === id ? 'bg-white text-[#753c8d] font-bold' : 'text-white/80 hover:text-white'}`}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            <button type="button" disabled={Boolean(busy)} onClick={run('print', () => printDocument(record, type, { printer, direct: true }))} className={`${button} bg-white text-[#753c8d] hover:bg-purple-50`}>
              <Printer className="w-3.5 h-3.5" /> <span>{busy === 'print' ? 'Preparing…' : 'Print'}</span>
            </button>
            <button type="button" disabled={Boolean(busy)} onClick={run('pdf', () => downloadDocumentPdf(record, type, { printer }))} className={`${button} bg-white/15 hover:bg-white/25`}>
              <Download className="w-3.5 h-3.5" /> <span>{busy === 'pdf' ? 'Preparing…' : 'Download PDF'}</span>
            </button>
            <button type="button" disabled={Boolean(busy)} onClick={run('share', () => shareDocumentWithPdf({ channel: 'whatsapp', row: record, type }))} className={`${button} bg-emerald-600 hover:bg-emerald-700`}>
              <Share2 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">WhatsApp</span>
            </button>
            <button type="button" onClick={onClose} aria-label="Close preview" className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10 cursor-pointer ml-1">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        {notice && <p role="status" className="bg-slate-800 text-white text-xs px-4 py-1.5">{notice}</p>}
        <div className="p-4 md:p-6 overflow-auto bg-slate-100/70 flex-1 flex flex-col lg:flex-row gap-4">
          <div className="flex-1 min-w-0">
            <DocumentPages record={record} type={type} printer={printer} revision={revision} />
          </div>
          {aside && <div className="w-full lg:w-72 shrink-0">{aside}</div>}
        </div>
      </div>
    </Shell>
  );
}

export default DocumentPreviewModal;
