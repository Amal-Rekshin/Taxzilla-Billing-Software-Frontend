import { useCallback, useEffect, useRef, useState } from 'react';
import salesStorage from '../utils/salesStorage';
import { fetchFirmScopedCollections } from '../utils/firmScopedLists';
import useFirmFilter from './useFirmFilter';
import useSalesCollection from './useSalesCollection';

/**
 * Rows of one or more Sales / Purchase collections for a firm scope ('ALL' or another firm's ID), loaded from the
 * backend (server-side filter) and reloaded when sales/purchase data changes, the active firm changes or the tab
 * becomes visible again. With `scope` null nothing is loaded (the page shows its active-firm rows).
 *
 * Pages with their own active-firm loading use this as an overlay:
 *   const firmFilter = useFirmFilter('sales');
 *   const scoped = useFirmScopedRecords(firmFilter.scope, ['invoices']);
 *   const rows = firmFilter.scope ? scoped.records : activeRows;
 *
 * @returns {{records: Array, loading: boolean, error: string|null, reload: Function}}
 */
export function useFirmScopedRecords(scope, keys = [], resetKey = null) {
  const keysSignature = keys.join(',');
  const [state, setState] = useState({ scope: null, resetKey: null, records: [], loading: false, error: null });
  const reloadRef = useRef(() => {});

  useEffect(() => {
    if (!scope) return undefined;
    let alive = true;
    let seq = 0;
    const scopeKeys = keysSignature ? keysSignature.split(',') : [];
    const sameView = (prev) => prev.scope === scope && prev.resetKey === resetKey;

    const load = (force) => {
      const mine = ++seq;
      setState((prev) => ({ scope, resetKey, records: sameView(prev) ? prev.records : [], loading: true, error: null }));
      fetchFirmScopedCollections(scopeKeys, scope, { force })
        .then((rows) => {
          if (alive && mine === seq) setState({ scope, resetKey, records: rows, loading: false, error: null });
        })
        .catch((err) => {
          if (!alive || mine !== seq) return;
          setState((prev) => ({
            scope,
            resetKey,
            records: sameView(prev) ? prev.records : [],
            loading: false,
            error: err?.message || 'Unable to load records for the selected firm.',
          }));
        });
    };
    reloadRef.current = () => load(true);
    load(false);

    const onDataChanged = (e) => {
      const key = e?.detail?.key;
      if (key && key !== 'all') load(true);
    };
    const onFirmChanged = () => load(true);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') load(false);
    };
    window.addEventListener(salesStorage.EVENT_NAME, onDataChanged);
    window.addEventListener('taxzilla_active_firm_changed', onFirmChanged);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      alive = false;
      reloadRef.current = () => {};
      window.removeEventListener(salesStorage.EVENT_NAME, onDataChanged);
      window.removeEventListener('taxzilla_active_firm_changed', onFirmChanged);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [scope, keysSignature, resetKey]);

  const reload = useCallback(() => reloadRef.current(), []);
  const current = Boolean(scope) && state.scope === scope && state.resetKey === resetKey;
  return {
    records: current ? state.records : [],
    // Rows of the previous scope never show: until the new scope answers, the list is loading.
    loading: Boolean(scope) && (!current || state.loading),
    error: current ? state.error : null,
    reload,
  };
}

/**
 * useSalesCollection plus the module's Firm filter.
 *
 * - Firm filter on the active firm (the default): exactly useSalesCollection — the salesStorage collection, synced
 *   from the backend, no extra request.
 * - "All Firms" or another firm: the same collection(s) for that scope via useFirmScopedRecords.
 *
 * @param {() => Array} getRecords   reads the active firm's collection from salesStorage
 * @param {string[]} keys            salesStorage.KEYS values of this list (also the firm-scoped sources to load)
 * @param {*} resetKey               re-run when this changes (e.g. sale vs purchase returns)
 * @param {'sales'|'purchase'} module  which module's Firm filter applies
 * @returns {[Array, Function, boolean, string|null, object]} records, setRecords, isLoading, error, firmFilter
 */
export default function useFirmScopedCollection(getRecords, keys = [], resetKey = null, module = 'sales') {
  const firmFilter = useFirmFilter(module);
  const [activeRecords, setActiveRecords, activeLoading, activeError] = useSalesCollection(getRecords, keys, resetKey);
  const scoped = useFirmScopedRecords(firmFilter.scope, keys, resetKey);

  if (!firmFilter.scope) return [activeRecords, setActiveRecords, activeLoading, activeError, firmFilter];
  // In a firm-filtered view a page's local update (e.g. after deleting a row of the active firm) reloads the scoped
  // list instead of replacing it with the active firm's collection.
  return [scoped.records, scoped.reload, scoped.loading, scoped.error, firmFilter];
}
