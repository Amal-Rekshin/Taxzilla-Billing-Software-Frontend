import React, { Suspense, createContext, lazy, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

const PreviewContext = createContext(null);

const Overlay = ({ children, role = 'status', onClose }) =>
  createPortal(
    <div className="fixed inset-0 z-999999 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 md:p-6 font-sans" role={role} onClick={onClose}>
      <div className="bg-white rounded-xl border border-slate-200 shadow-lg p-5 max-w-sm w-full text-sm text-slate-700" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  );

/** Same look as the modal's own loading state, shown while its code downloads. */
const LoadingShell = () => (
  <Overlay>
    <p className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-[#753C8D] border-t-transparent rounded-full animate-spin" /> Loading the document…</p>
  </Overlay>
);

/** The preview code could not be downloaded (offline, or a new version was deployed since this tab opened). */
const PreviewLoadFailed = ({ onClose }) => (
  <Overlay role="alert" onClose={onClose}>
    <p className="font-bold text-slate-900">The preview could not be opened</p>
    <p className="text-xs text-slate-500 mt-1">Check your connection, or reload the page to get the latest version.</p>
    <div className="flex justify-end gap-2 mt-4">
      <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer">Close</button>
      <button type="button" onClick={() => window.location.reload()} className="px-3 py-1.5 rounded-lg bg-[#753C8D] text-white text-xs font-semibold cursor-pointer">Reload</button>
    </div>
  </Overlay>
);

// The modal pulls in the whole print engine (pages, model, PDF/print/share); it loads the first time a preview opens.
const LazyDocumentPreviewModal = lazy(() =>
  import('../documents/DocumentPreviewModal').catch(() => ({ default: PreviewLoadFailed })),
);

const openDocumentPreviewLazily = (record, type = 'sale') => {
  import('../documents/documentService').then((m) => m.openDocumentPreview(record, type));
};

export function usePreview() {
  const context = useContext(PreviewContext);
  if (!context) {
    return { openPreview: openDocumentPreviewLazily, closePreview: () => {}, isOpen: false, previewData: null, previewType: 'sale' };
  }
  return context;
}

/** Preview of one document: exactly the pages Print and PDF produce, with the firm's saved print settings. */
export function DocumentPreviewModal(props) {
  if (!props.data) return null;
  return (
    <Suspense fallback={<LoadingShell />}>
      <LazyDocumentPreviewModal {...props} />
    </Suspense>
  );
}

export function PreviewProvider({ children }) {
  const [previewState, setPreviewState] = useState({ isOpen: false, data: null, type: 'sale' });

  const openPreview = useCallback((data, type = 'sale') => {
    if (data) setPreviewState({ isOpen: true, data, type });
  }, []);
  const closePreview = useCallback(() => setPreviewState((prev) => ({ ...prev, isOpen: false, data: null })), []);

  useEffect(() => {
    window.__TAXZILLA_OPEN_PREVIEW__ = (data, type) => openPreview(data, type);
    // A document of the previous firm must not stay on screen after a firm switch.
    window.addEventListener('taxzilla_active_firm_changed', closePreview);
    return () => {
      delete window.__TAXZILLA_OPEN_PREVIEW__;
      window.removeEventListener('taxzilla_active_firm_changed', closePreview);
    };
  }, [openPreview, closePreview]);

  const value = useMemo(
    () => ({ openPreview, closePreview, isOpen: previewState.isOpen, previewData: previewState.data, previewType: previewState.type }),
    [openPreview, closePreview, previewState],
  );

  return (
    <PreviewContext.Provider value={value}>
      {children}
      {previewState.isOpen && previewState.data && (
        <DocumentPreviewModal data={previewState.data} type={previewState.type} onClose={closePreview} />
      )}
    </PreviewContext.Provider>
  );
}

export default PreviewContext;
