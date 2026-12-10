import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api, { authStore } from '../services/api';

const STORAGE_KEY_PREFIX = 'taxzilla_selected_fy_';
export const FY_CHANGED_EVENT = 'taxzilla_active_fy_changed';

function readStoredFyId(firmId) {
  if (!firmId || typeof sessionStorage === 'undefined') return null;
  try {
    return sessionStorage.getItem(`${STORAGE_KEY_PREFIX}${firmId}`) || null;
  } catch {
    return null;
  }
}

function writeStoredFyId(firmId, fyId) {
  if (!firmId || typeof sessionStorage === 'undefined') return;
  try {
    if (fyId) {
      sessionStorage.setItem(`${STORAGE_KEY_PREFIX}${firmId}`, String(fyId));
    } else {
      sessionStorage.removeItem(`${STORAGE_KEY_PREFIX}${firmId}`);
    }
  } catch {}
}

export function getSelectedFinancialYearForFirm(firmId) {
  if (!firmId || typeof window === 'undefined') return null;
  return window.__TAXZILLA_ACTIVE_FY__?.[String(firmId)] || null;
}

export function setSelectedFinancialYearForFirm(firmId, fy) {
  if (!firmId || typeof window === 'undefined') return;
  window.__TAXZILLA_ACTIVE_FY__ = window.__TAXZILLA_ACTIVE_FY__ || {};
  window.__TAXZILLA_ACTIVE_FY__[String(firmId)] = fy || null;
  writeStoredFyId(firmId, fy?.id || null);
  window.dispatchEvent(new CustomEvent(FY_CHANGED_EVENT, { detail: { firmId, financialYear: fy } }));
}

export function useFinancialYear() {
  const { activeFirm, isAuthenticated } = useAuth() || {};
  const firmId = activeFirm?.id && activeFirm.id !== 'ALL' ? activeFirm.id : null;

  const [financialYears, setFinancialYears] = useState([]);
  const [currentFinancialYear, setCurrentFinancialYear] = useState(null);
  const [selectedFinancialYear, setSelectedFinancialYear] = useState(() => getSelectedFinancialYearForFirm(firmId));
  const [expiredPendingClosing, setExpiredPendingClosing] = useState([]);
  const [transitionMessage, setTransitionMessage] = useState(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!firmId || !isAuthenticated || !authStore.getToken()) {
      setFinancialYears([]);
      setCurrentFinancialYear(null);
      setSelectedFinancialYear(null);
      setExpiredPendingClosing([]);
      return null;
    }
    setLoading(true);
    try {
      const res = await api.financialYears.current();
      const list = Array.isArray(res?.financialYears) ? res.financialYears : [];
      const current = res?.currentFinancialYear || list.find((y) => y.isCurrent) || list[0] || null;
      setFinancialYears(list);
      setCurrentFinancialYear(current);
      setExpiredPendingClosing(Array.isArray(res?.expiredPendingClosing) ? res.expiredPendingClosing : []);
      setTransitionMessage(res?.transitionMessage || null);

      const storedId = readStoredFyId(firmId);
      const matched = (storedId && list.find((y) => String(y.id) === String(storedId))) || current;
      setSelectedFinancialYear(matched);
      if (typeof window !== 'undefined') {
        window.__TAXZILLA_ACTIVE_FY__ = window.__TAXZILLA_ACTIVE_FY__ || {};
        window.__TAXZILLA_ACTIVE_FY__[String(firmId)] = matched;
      }
      return res;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, [firmId, isAuthenticated]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const onChanged = (e) => {
      if (!firmId) return;
      if (e?.detail?.firmId && String(e.detail.firmId) !== String(firmId)) return;
      if (e?.detail?.financialYear) {
        setSelectedFinancialYear(e.detail.financialYear);
      } else {
        refresh();
      }
    };
    window.addEventListener(FY_CHANGED_EVENT, onChanged);
    window.addEventListener('taxzilla_active_firm_changed', refresh);
    return () => {
      window.removeEventListener(FY_CHANGED_EVENT, onChanged);
      window.removeEventListener('taxzilla_active_firm_changed', refresh);
    };
  }, [firmId, refresh]);

  const selectFinancialYear = useCallback(
    (fyOrId) => {
      if (!firmId) return;
      const target =
        typeof fyOrId === 'object' && fyOrId !== null
          ? fyOrId
          : financialYears.find((y) => String(y.id) === String(fyOrId));
      if (target) {
        setSelectedFinancialYear(target);
        setSelectedFinancialYearForFirm(firmId, target);
      }
    },
    [firmId, financialYears]
  );

  const returnToActiveFinancialYear = useCallback(() => {
    if (currentFinancialYear && firmId) {
      selectFinancialYear(currentFinancialYear);
    }
  }, [currentFinancialYear, firmId, selectFinancialYear]);

  const isHistoricalReadOnly = Boolean(
    selectedFinancialYear && (selectedFinancialYear.readOnly || selectedFinancialYear.status === 'CLOSED' || selectedFinancialYear.status === 'ARCHIVED')
  );

  return {
    firmId,
    financialYears,
    currentFinancialYear,
    selectedFinancialYear: selectedFinancialYear || currentFinancialYear,
    expiredPendingClosing,
    transitionMessage,
    isHistoricalReadOnly,
    loading,
    refresh,
    selectFinancialYear,
    returnToActiveFinancialYear,
  };
}
