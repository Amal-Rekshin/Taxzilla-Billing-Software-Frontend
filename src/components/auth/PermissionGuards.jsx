import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { authStore } from '../../services/api';

const DEVELOPER_ALLOWED_CODES = new Set([
  'owner.create', 'org.view', 'plan.view', 'plan.edit', 'billing.view',
  'analytics.view', 'audit.view', 'audit.view_developer', 'backup.view',
  'backup.run', 'backup.restore', 'flag.edit', 'maintenance.toggle',
  'readonly.toggle', 'killswitch.use', 'forcelogout.use', 'integrity.run',
  'jobs.view', 'jobs.control', 'settings.platform.edit',
  'support.manage', 'template.manage', 'tenant.view_as',
  'api_explorer:view', 'api_explorer:execute', 'api_explorer:manage_environments', 'api_explorer:execute_production_write'
]);

/**
 * Hook returning true if the authenticated user holds the given permission code.
 * Platform governance role OWNER (Level 2) has full platform authority.
 * DEVELOPER (Level 1) has technical authority bounded by Developer role ceiling.
 */
export function usePermission(code) {
  const auth = useAuth();
  if (!code) return true;
  
  const isOwner =
    auth?.isOwner ||
    authStore.isOwner?.() ||
    authStore.getAccountType?.() === 'OWNER' ||
    authStore.getUser()?.accountType === 'OWNER';

  if (isOwner) {
    return true;
  }

  const isDev =
    auth?.isDeveloper ||
    authStore.isDeveloper?.() ||
    authStore.getAccountType?.() === 'DEVELOPER' ||
    authStore.getUser()?.accountType === 'DEVELOPER';

  if (isDev) {
    // If permissionCodes are explicitly populated, verify against them; otherwise fallback to developer ceiling
    if (typeof auth?.hasPermission === 'function') {
      return auth.hasPermission(code);
    }
    const userCodes = auth?.permissionCodes || authStore.getUser()?.permissionCodes;
    if (userCodes) {
      return Array.isArray(userCodes) ? userCodes.includes(code) : Boolean(userCodes.has?.(code));
    }
    return DEVELOPER_ALLOWED_CODES.has(code);
  }

  if (typeof auth?.hasPermission === 'function') {
    return auth.hasPermission(code);
  }
  const userCodes = auth?.permissionCodes || authStore.getUser()?.permissionCodes;
  if (userCodes) {
    return Array.isArray(userCodes) ? userCodes.includes(code) : Boolean(userCodes.has?.(code));
  }
  return false;
}

/**
 * Route/component guard checking role name(s) and/or maximum numeric level (1 = highest).
 */
export function RequireRole({ roles, maxLevel, fallback = null, redirectTo = null, children }) {
  const auth = useAuth();
  const accountType = (auth?.accountType || 'USER').toUpperCase();
  const level = typeof auth?.level === 'number' ? auth.level : 5;

  const roleOk = !roles || roles.length === 0 || roles.map((r) => r.toUpperCase()).includes(accountType);
  const levelOk = maxLevel == null || level <= maxLevel;

  if (roleOk && levelOk) {
    return <>{children}</>;
  }
  if (redirectTo) {
    return <Navigate to={redirectTo} replace />;
  }
  return fallback;
}

/**
 * Route/component guard checking a specific permission code.
 */
export function RequirePermission({ code, fallback = null, redirectTo = null, children }) {
  const allowed = usePermission(code);
  if (allowed) {
    return <>{children}</>;
  }
  if (redirectTo) {
    return <Navigate to={redirectTo} replace />;
  }
  if (fallback) {
    return fallback;
  }
  return (
    <div className="flex flex-col items-center justify-center min-h-[360px] p-8 text-center">
      <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-3">
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
        </svg>
      </div>
      <h3 className="text-sm font-bold text-slate-800">Permission Required</h3>
      <p className="text-xs text-slate-500 mt-1 max-w-sm">
        This area requires permission code <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]">{code}</code>.
      </p>
    </div>
  );
}