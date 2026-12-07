import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';

/**
 * Hook to retrieve the logged-in user's authorized assigned firms.
 * Returns:
 * - assignedFirms: Array of firm objects { id, name, ... }
 * - firmNames: Array of firm names e.g. ['Firm Alpha', 'Firm Beta']
 * - firmFilterOptions: Array of options starting with 'All Firms', e.g. ['All Firms', 'Firm Alpha']
 * - firmFilterOptionsUpper: Array of options starting with 'ALL FIRMS', e.g. ['ALL FIRMS', 'Firm Alpha']
 * - activeFirm: Currently active firm
 */
export function useAssignedFirms() {
  const auth = useAuth();
  const rawFirms = auth?.firms || [];
  const activeFirm = auth?.activeFirm || (rawFirms.length > 0 ? rawFirms[0] : null);

  const assignedFirms = useMemo(() => {
    if (!Array.isArray(rawFirms) || rawFirms.length === 0) {
      if (activeFirm?.name) {
        return [activeFirm];
      }
      return [];
    }
    return rawFirms;
  }, [rawFirms, activeFirm]);

  const firmNames = useMemo(() => {
    const names = assignedFirms
      .map((f) => (typeof f === 'string' ? f : (f?.name || f?.firmName || '')))
      .map((n) => n.trim())
      .filter(Boolean);

    const unique = Array.from(new Set(names));
    if (unique.length === 0 && activeFirm?.name) {
      return [activeFirm.name.trim()];
    }
    return unique;
  }, [assignedFirms, activeFirm]);

  const firmFilterOptions = useMemo(() => {
    if (firmNames.length === 0) {
      return ['All Firms'];
    }
    return ['All Firms', ...firmNames];
  }, [firmNames]);

  const firmFilterOptionsUpper = useMemo(() => {
    if (firmNames.length === 0) {
      return ['ALL FIRMS'];
    }
    return ['ALL FIRMS', ...firmNames];
  }, [firmNames]);

  return {
    assignedFirms,
    firmNames,
    firmFilterOptions,
    firmFilterOptionsUpper,
    activeFirm,
  };
}

export default useAssignedFirms;
