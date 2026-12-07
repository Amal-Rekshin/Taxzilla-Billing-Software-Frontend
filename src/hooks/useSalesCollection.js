import { useEffect, useRef, useState } from 'react';
import { parseDate } from '../utils/dateUtils';
import salesStorage from '../utils/salesStorage';

const DEFAULT_DATE_KEYS = new Set(['date', 'dueDate', 'poDate']);
const DEFAULT_NUMERIC_KEYS = new Set(['total', 'receivedPaid', 'paidAmount', 'received', 'balance', 'amount']);

/**
 * Sorts a collection chronologically for date fields, numerically for amount fields,
 * and case-insensitively for text fields.
 */
export function sortSalesRecords(list, sortConfig) {
  if (!Array.isArray(list) || !sortConfig?.key || !sortConfig?.direction) return list || [];
  const { key, direction } = sortConfig;
  const dir = direction === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const aRaw = a?.[key];
    const bRaw = b?.[key];
    if (DEFAULT_DATE_KEYS.has(key)) {
      const aTime = parseDate(aRaw)?.getTime() ?? 0;
      const bTime = parseDate(bRaw)?.getTime() ?? 0;
      return aTime === bTime ? 0 : (aTime < bTime ? -dir : dir);
    }
    if (DEFAULT_NUMERIC_KEYS.has(key)) {
      const aNum = Number(aRaw ?? 0);
      const bNum = Number(bRaw ?? 0);
      if (!Number.isNaN(aNum) && !Number.isNaN(bNum)) {
        return aNum === bNum ? 0 : (aNum < bNum ? -dir : dir);
      }
    }
    const aStr = String(aRaw ?? '').toLowerCase();
    const bStr = String(bRaw ?? '').toLowerCase();
    return aStr === bStr ? 0 : (aStr < bStr ? -dir : dir);
  });
}

/**
 * Records of one salesStorage collection (purchase bills, expenses, ...), kept current while the page is open:
 *
 * 1. First paint comes from the in-memory cache, so a page opened again shows its rows at once.
 * 2. On mount the backend is synced (salesStorage throttles to one sync per 15 s and shares an in-flight one), then
 *    the rows are re-read.
 * 3. Every salesStorage update re-reads the rows: the collection's own key, and also the consolidated 'all' event that
 *    a backend sync and a firm switch emit. (Pages that ignored 'all' stayed empty after a reload and kept showing the
 *    previous firm's rows after a firm switch.)
 * 4. On firm switch (`taxzilla_active_firm_changed`), stale rows clear synchronously and loading resumes until the
 *    new firm's sync finishes.
 * 5. When the browser tab becomes visible again the backend is synced again, so data changed elsewhere appears.
 *
 * @param {() => Array} getRecords   reads the collection from salesStorage
 * @param {string[]} keys            salesStorage.KEYS values that belong to this collection
 * @param {*} resetKey               re-run the subscription when this changes (e.g. sale vs purchase returns)
 * @returns {[Array, Function, boolean, string|null]} records, setRecords, isLoading, syncError
 */
export default function useSalesCollection(getRecords, keys = [], resetKey = null) {
  const getRecordsRef = useRef(getRecords);
  getRecordsRef.current = getRecords;
  const keysRef = useRef(keys);
  keysRef.current = keys;

  const [records, setRecords] = useState(() => getRecords() || []);
  // True from the first paint until the first backend response, so pages show a skeleton, never a premature
  // "no records" state.
  const [isLoading, setIsLoading] = useState(true);
  const [syncError, setSyncError] = useState(null);
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  const refreshSeqRef = useRef(0);

  // Synchronously switch dataset if resetKey changes (e.g. Sale Return <-> Purchase Return) so old mode's rows never flash for 1 frame.
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    setRecords(getRecords() || []);
    setIsLoading(true);
    setSyncError(null);
  }

  useEffect(() => {
    let alive = true;
    const reload = () => {
      if (alive) setRecords(getRecordsRef.current() || []);
    };
    const refresh = (force = false) => {
      const seq = ++refreshSeqRef.current;
      setIsLoading(true);
      Promise.resolve()
        .then(() => salesStorage.syncFromBackend(force))
        .then(() => {
          if (!alive || seq !== refreshSeqRef.current) return;
          const err = typeof salesStorage.getLastSyncError === 'function' ? salesStorage.getLastSyncError() : null;
          setSyncError(err || null);
        })
        .catch((err) => {
          if (!alive || seq !== refreshSeqRef.current) return;
          setSyncError(err?.message || 'Unable to sync records from server.');
        })
        .finally(() => {
          if (!alive || seq !== refreshSeqRef.current) return;
          reload();
          setIsLoading(false);
        });
    };

    reload();
    refresh(false);

    const onUpdate = (e) => {
      const key = e?.detail?.key;
      if (!key || key === 'all' || keysRef.current.includes(key)) {
        reload();
        if (key === 'all' && typeof salesStorage.getLastSyncError === 'function' && !salesStorage.getLastSyncError()) {
          setSyncError(null);
        }
      }
    };
    const onFirmChanged = () => {
      if (!alive) return;
      setRecords([]);
      setSyncError(null);
      refresh(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh(false);
    };

    window.addEventListener(salesStorage.EVENT_NAME, onUpdate);
    window.addEventListener('taxzilla_active_firm_changed', onFirmChanged);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      alive = false;
      window.removeEventListener(salesStorage.EVENT_NAME, onUpdate);
      window.removeEventListener('taxzilla_active_firm_changed', onFirmChanged);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [resetKey]);

  return [records, setRecords, isLoading, syncError];
}
