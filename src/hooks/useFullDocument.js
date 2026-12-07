import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchFullDocument, resolveDocumentType } from '../utils/salesStorage';

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const isUuid = (v) => UUID_RE.test(String(v || '').trim());
const hasLines = (r) => ['items', 'rows', 'tableRows'].some((k) => Array.isArray(r?.[k]) && r[k].length > 0);

/**
 * What a document screen must load before it can show `data` (router state of an edit / conversion / duplicate,
 * or a row handed to the print preview). List rows carry no line items, so every saved document is loaded by ID.
 *
 *   mode 'merge'      – the screen shows that document itself (edit, preview, credit note from an invoice row):
 *                       every field comes from the server, the UI flags of `data` are kept.
 *   mode 'copy-lines' – the screen builds a NEW document from it (convert estimate → invoice, duplicate):
 *                       only the line items are taken; `data` keeps its own id-less conversion payload.
 *
 * Returns null when nothing has to be loaded (new document, unsaved local record, already loaded).
 */
export function resolveDocumentLoad(data, routeType = null) {
  if (!data || typeof data !== 'object' || data.linesLoaded) return null;

  if (data.isDuplicate) {
    const id = data.duplicateSourceId;
    const type = resolveDocumentType(data) || resolveDocumentType(routeType);
    return isUuid(id) && type ? { mode: 'copy-lines', type, id: String(id) } : null;
  }

  if (data.isConversion) {
    const id = data.sourceDocId || data.sourceInvoiceId;
    if (!isUuid(id)) return null;
    const type = data.sourceDocId
      ? resolveDocumentType(data.sourceDocType)
      : resolveDocumentType(data) || 'SALE_INVOICE';
    if (!type) return null;
    const mode = String(data.id || '') === String(id) ? 'merge' : 'copy-lines';
    return { mode, type, id: String(id) };
  }

  if (isUuid(data.id)) {
    const type = resolveDocumentType(data) || resolveDocumentType(routeType);
    return type ? { mode: 'merge', type, id: String(data.id) } : null;
  }
  return null;
}

/** Applies a loaded document to the screen data according to the load mode (see resolveDocumentLoad). */
export function applyLoadedDocument(data, full, mode) {
  if (!full) return data;
  if (mode === 'merge') {
    return { ...data, ...full, linesLoaded: true };
  }
  if (hasLines(data)) return { ...data, linesLoaded: true };
  return {
    ...data,
    items: full.items || [],
    rows: full.rows || full.items || [],
    tableRows: full.tableRows || full.items || [],
    linesLoaded: true,
  };
}

/**
 * Loads the complete document behind `data` by ID before a screen initializes from it.
 * `linesOnly` keeps every field of `data` and only adds the line items (for views built from a row, e.g. previews).
 * status: 'ready' (no load needed or loaded), 'loading', 'error'. `retry()` repeats a failed load.
 */
export default function useFullDocument(data, routeType = null, { linesOnly = false } = {}) {
  const target = useMemo(() => {
    const t = resolveDocumentLoad(data, routeType);
    return t && linesOnly ? { ...t, mode: 'copy-lines' } : t;
  }, [data, routeType, linesOnly]);
  const key = target ? `${target.mode}:${target.type}:${target.id}` : null;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ key: null, status: 'idle', data: null, error: null });

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    setState({ key, status: 'loading', data: null, error: null });
    fetchFullDocument(target.type, target.id)
      .then((full) => {
        if (!cancelled) setState({ key, status: 'ready', data: applyLoadedDocument(data, full, target.mode), error: null });
      })
      .catch((err) => {
        if (!cancelled) setState({ key, status: 'error', data: null, error: err });
      });
    return () => {
      cancelled = true;
    };
    // `data` is read only when its load key changes; a new object for the same document must not reload it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (!key) return { status: 'ready', data, error: null, retry };
  if (state.key !== key || state.status === 'idle') return { status: 'loading', data: null, error: null, retry };
  return { status: state.status, data: state.data, error: state.error, retry };
}
