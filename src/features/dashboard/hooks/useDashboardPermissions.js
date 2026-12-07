import { useCallback } from 'react';
import { useAuth } from '../../../context/AuthContext';

/**
 * Resolves allowed dashboard.* permissions for the active firm.
 * Super Admin, Admin, Owner, Developer are unrestricted (always return true).
 * User accounts check their specific assigned firm permissions.
 */
export function useDashboardPermissions() {
  const auth = useAuth();

  const can = useCallback(
    (permissionKey) => {
      if (!permissionKey) return true;
      if (typeof auth?.hasFirmPermission === 'function') {
        return auth.hasFirmPermission(permissionKey);
      }
      return true;
    },
    [auth]
  );

  return { can };
}
