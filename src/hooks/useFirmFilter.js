import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { authStore } from '../services/api';

/**
 * Firm filter of the Sales and Purchase lists.
 *
 * Options are the firms the signed-in account can access, exactly as the backend returned them in /auth/me (built by
 * FirmAccessService, so other Super Admins' or Admins' firms never appear), plus "All Firms". Values are firm IDs.
 *
 * The selection is shared by every page of one module ("sales" or "purchase") and kept for the browser tab
 * (sessionStorage, per signed-in user), so moving between Sale Invoices and Payment-In keeps it. Nothing stored means
 * "the active firm" (top-bar firm picker), which is the default.
 *
 * `scope` tells the list where its rows come from:
 *   null   the active firm: the usual salesStorage collections (no extra request)
 *   'ALL'  every accessible firm: a firm-scoped fetch with X-Business-Id: ALL
 *   <id>   one other firm: a firm-scoped fetch with X-Business-Id: <id>
 * The backend re-validates the firm (or the permitted set for ALL) on every request.
 */

export const ALL_FIRMS = 'ALL';
export const FIRM_FILTER_EVENT = 'taxzilla_firm_filter_changed';
const STORAGE_PREFIX = 'taxzilla_firm_filter';

function currentUserId() {
  try {
    return authStore.getUser?.()?.id || 'anon';
  } catch {
    return 'anon';
  }
}

function storageKey(module) {
  return `${STORAGE_PREFIX}:${currentUserId()}:${module}`;
}

export function readFirmFilterSelection(module) {
  try {
    return sessionStorage.getItem(storageKey(module)) || null;
  } catch {
    return null;
  }
}

/** Stores the module's selection (`null` = the active firm) and tells every open list of that module. */
export function setFirmFilterSelection(module, value) {
  try {
    if (value) sessionStorage.setItem(storageKey(module), String(value));
    else sessionStorage.removeItem(storageKey(module));
  } catch {
    /* storage unavailable: the selection still applies through the event */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FIRM_FILTER_EVENT, { detail: { module, value: value || null } }));
  }
}

/** Clears every module's selection for this tab, so the lists follow the firm picked in the top bar. */
export function clearFirmFilterSelections() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith(`${STORAGE_PREFIX}:`)) sessionStorage.removeItem(key);
    }
  } catch {
    /* storage unavailable: nothing stored */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FIRM_FILTER_EVENT, { detail: { module: null, value: null } }));
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('taxzilla_active_firm_changed', clearFirmFilterSelections);
}

/** Normalized, selectable firms: real IDs only (never the Super Admin 'ALL' pseudo-firm), inactive firms left out. */
export function selectableFirms(firms) {
  const seen = new Set();
  return (Array.isArray(firms) ? firms : [])
    .map((f) => (typeof f === 'object' && f ? { id: f.id ? String(f.id) : '', name: f.name || f.firmName || '', status: f.status } : null))
    .filter((f) => f && f.id && f.id.toUpperCase() !== ALL_FIRMS && String(f.status || 'ACTIVE').toUpperCase() !== 'INACTIVE')
    .filter((f) => (seen.has(f.id) ? false : seen.add(f.id)))
    .map((f) => ({ id: f.id, name: f.name || 'Unnamed firm' }));
}

export function useFirmFilter(module) {
  const auth = useAuth();
  const firms = auth?.firms;
  const activeFirm = auth?.activeFirm;
  const [stored, setStored] = useState(() => readFirmFilterSelection(module));

  useEffect(() => {
    setStored(readFirmFilterSelection(module));
    const onChange = (e) => {
      if (!e?.detail?.module || e.detail.module === module) setStored(readFirmFilterSelection(module));
    };
    window.addEventListener(FIRM_FILTER_EVENT, onChange);
    return () => window.removeEventListener(FIRM_FILTER_EVENT, onChange);
  }, [module]);

  const firmList = useMemo(() => selectableFirms(firms), [firms]);
  const activeFirmId = String(activeFirm?.id || authStore.getBusinessId?.() || '') || null;

  // Global firm switcher (FirmPicker in TopHeader) governs scope across all views: when it is on "All Firms" every list
  // shows All Firms, and switching firm clears the per-page selections (see the listener below). Otherwise a per-page
  // selection applies only while it is still valid: a stored firm the account can no longer access falls back to the
  // active firm.
  const storedValid = stored && (stored === ALL_FIRMS || firmList.some((f) => f.id === stored)) ? stored : null;
  const selection = activeFirmId === ALL_FIRMS ? ALL_FIRMS : storedValid;
  const value = selection || activeFirmId || ALL_FIRMS;
  const scope = !selection || selection === activeFirmId ? null : selection;

  const firmNameById = useCallback(
    (id) => {
      if (!id) return '';
      const hit = firmList.find((f) => f.id === String(id));
      if (hit) return hit.name;
      return String(id) === String(activeFirm?.id) ? activeFirm?.name || '' : '';
    },
    [firmList, activeFirm]
  );

  const options = useMemo(
    () => [{ value: ALL_FIRMS, label: 'All Firms' }, ...firmList.map((f) => ({ value: f.id, label: f.name }))],
    [firmList]
  );

  const label = value === ALL_FIRMS ? 'All Firms' : firmNameById(value) || activeFirm?.name || 'Firm';

  const select = useCallback(
    (next) => setFirmFilterSelection(module, !next || String(next) === activeFirmId ? null : String(next)),
    [module, activeFirmId]
  );
  const clear = useCallback(() => setFirmFilterSelection(module, ALL_FIRMS), [module]);

  return {
    module,
    options,
    firms: firmList,
    value,
    label,
    scope,
    activeFirmId,
    isAllFirms: value === ALL_FIRMS,
    isLoading: !Array.isArray(firms),
    select,
    clear,
    firmNameById,
  };
}

export default useFirmFilter;
