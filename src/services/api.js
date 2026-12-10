  /**
 * api.js
 * Central HTTP client and REST API integration layer for Taxzilla Frontend.
 * Communicates directly with Spring Boot backend (port 8080 or Vite proxy).
 * Automatically injects JWT Bearer token and X-Business-Id tenant header.
 */

import { backendConnectivityManager } from './backendConnectivityManager';
import { env } from '../config/env';
import { getUserFriendlyErrorMessage } from '../utils/userFriendlyMessages';
import {
  broadcastCrossTabLogout,
  clearLastActivity,
  formatIdleExpirationMessage,
  getConfiguredTimeoutMinutes,
  isIdleExpiredNow,
  markUserActivity,
  recordSignedOutReason,
} from '../utils/idleSession';
import { recordSessionEvent } from '../utils/sessionDiagnostics';

const API_BASE_URL = env.apiBaseUrl;

/** Absolute URL of a backend path (e.g. a logo path returned by the branding API); other URLs are returned as is. */
export function resolveApiUrl(path) {
  if (!path || typeof path !== 'string') return null;
  if (!path.startsWith('/')) return path;
  return `${API_BASE_URL.replace(/\/+$/, '')}${path}`;
}

// ─── In-flight GET request deduplication ────────────────────────────────────
// If two components fire the same GET URL at the same time, only ONE network
// request is made and both callers receive the same Promise.
const _inFlight = new Map(); // key → Promise

function _dedupeGet(key, fn) {
  if (_inFlight.has(key)) return _inFlight.get(key);
  const p = fn().finally(() => {
    if (_inFlight.get(key) === p) _inFlight.delete(key);
  });
  _inFlight.set(key, p);
  return p;
}
// ────────────────────────────────────────────────────────────────────────────

// Keys for persistent auth store
const STORAGE_KEYS = {
  TOKEN: 'taxzilla_jwt_token',
  BUSINESS_ID: 'taxzilla_active_business_id',
  USER: 'taxzilla_auth_user',
};

function safeGetStorage(key) {
  try {
    let val = null;
    if (typeof sessionStorage !== 'undefined') {
      val = sessionStorage.getItem(key);
    }
    if (!val && typeof localStorage !== 'undefined') {
      val = localStorage.getItem(key);
    }
    return val || null;
  } catch {
    return null;
  }
}

function safeGetStorageJson(key) {
  const raw = safeGetStorage(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function safeSetStorage(key, value) {
  try {
    if (value === null || value === undefined) {
      sessionStorage.removeItem(key);
      if (typeof localStorage !== 'undefined') {
        try { localStorage.removeItem(key); } catch {}
      }
    } else {
      const strVal = typeof value === 'string' ? value : JSON.stringify(value);
      sessionStorage.setItem(key, strVal);
      if (typeof localStorage !== 'undefined') {
        try { localStorage.setItem(key, strVal); } catch {}
      }
    }
  } catch {}
}

// Internal in-memory credentials (mirrored to safe sessionStorage for session resilience)
let inMemoryToken = safeGetStorage(STORAGE_KEYS.TOKEN);
let inMemoryRefreshToken = safeGetStorage('taxzilla_refresh_token');
let inMemoryBusinessId = safeGetStorage(STORAGE_KEYS.BUSINESS_ID);
let inMemoryUser = null;

export function isJwtExpired(token) {
  if (!token || typeof token !== 'string') return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64Url = parts[1];
    let base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    let jsonPayload;
    if (typeof atob === 'function') {
      jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
    } else if (typeof globalThis !== 'undefined' && typeof globalThis.Buffer !== 'undefined') {
      jsonPayload = globalThis.Buffer.from(base64, 'base64').toString('utf8');
    } else {
      return false;
    }
    const decoded = JSON.parse(jsonPayload);
    if (!decoded.exp) return false;
    return decoded.exp * 1000 <= Date.now() + 10000;
  } catch {
    return false;
  }
}

export function parseJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    let base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    let jsonPayload;
    if (typeof atob === 'function') {
      jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
    } else if (typeof globalThis !== 'undefined' && typeof globalThis.Buffer !== 'undefined') {
      jsonPayload = globalThis.Buffer.from(base64, 'base64').toString('utf8');
    } else {
      return null;
    }
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

const REFRESH_TOKEN_KEY = 'taxzilla_refresh_token';

function readStore(storeName, key) {
  try {
    return (typeof globalThis[storeName] !== 'undefined' && globalThis[storeName].getItem(key)) || null;
  } catch {
    return null;
  }
}

/** The access token this tab signed in with, even if it has expired. */
function getTabToken() {
  return inMemoryToken || readStore('sessionStorage', STORAGE_KEYS.TOKEN);
}

/**
 * Another tab may have renewed the session. Its tokens are used only when they belong to the same account and are
 * newer than this tab's, because different tabs can be signed in to different accounts.
 */
function adoptNewerSharedSession() {
  const sharedToken = readStore('localStorage', STORAGE_KEYS.TOKEN);
  const ownToken = getTabToken();
  if (!sharedToken || !ownToken || sharedToken === ownToken) return false;
  const shared = parseJwtPayload(sharedToken);
  const own = parseJwtPayload(ownToken);
  if (!shared?.userId || shared.userId !== own?.userId) return false;
  if (!(Number(shared.exp) > Number(own.exp))) return false;
  const sharedRefreshToken = readStore('localStorage', REFRESH_TOKEN_KEY);
  inMemoryToken = sharedToken;
  if (sharedRefreshToken) inMemoryRefreshToken = sharedRefreshToken;
  try {
    sessionStorage.setItem(STORAGE_KEYS.TOKEN, sharedToken);
    if (sharedRefreshToken) sessionStorage.setItem(REFRESH_TOKEN_KEY, sharedRefreshToken);
  } catch {}
  return true;
}

/** Non-secret identifiers for session diagnostics. */
function sessionIdentity() {
  const payload = parseJwtPayload(getTabToken());
  return { userId: payload?.userId, role: payload?.role, sessionId: payload?.sessionId };
}

// Active credentials & tenant store
export const authStore = {
  // An expired token is never returned, but it stays in storage: deleting it would tell the other tabs that the
  // user signed out, although the refresh token can still renew the session.
  getToken() {
    if (!inMemoryToken) {
      inMemoryToken = safeGetStorage(STORAGE_KEYS.TOKEN);
    }
    if (inMemoryToken && isJwtExpired(inMemoryToken)) {
      adoptNewerSharedSession();
      if (isJwtExpired(inMemoryToken)) return null;
    }
    return inMemoryToken;
  },
  setToken(token) {
    inMemoryToken = token;
    safeSetStorage(STORAGE_KEYS.TOKEN, token);
  },
  getRefreshToken() {
    adoptNewerSharedSession();
    return inMemoryRefreshToken || safeGetStorage('taxzilla_refresh_token');
  },
  setRefreshToken(token) {
    inMemoryRefreshToken = token;
    safeSetStorage('taxzilla_refresh_token', token);
  },
  getBusinessId() {
    if (!inMemoryBusinessId || !/^(?:[0-9a-fA-F-]{36}|ALL)$/i.test(String(inMemoryBusinessId).trim())) {
      inMemoryBusinessId =
        safeGetStorage(STORAGE_KEYS.BUSINESS_ID) ||
        safeGetStorage('taxzilla_active_firm_id') ||
        (typeof localStorage !== 'undefined' ? localStorage.getItem('taxzilla_active_firm_id') : null) ||
        (typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.BUSINESS_ID) : null) ||
        (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('taxzilla_active_firm_id') : null) ||
        (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('taxzilla_active_business_id') : null);
    }
    if (!inMemoryBusinessId) {
      const user = this.getUser();
      const directId = user?.businessId || user?.firmId || user?.currentBusinessId;
      if (directId && /^[0-9a-fA-F-]{36}$/.test(String(directId).trim())) {
        inMemoryBusinessId = String(directId).trim();
        this.setBusinessId(inMemoryBusinessId);
      } else {
        const firstFirm = user?.firms?.[0] || user?.firmIds?.[0];
        if (firstFirm) {
          const id = typeof firstFirm === 'object' ? firstFirm.id : firstFirm;
          if (id && /^[0-9a-fA-F-]{36}$/.test(String(id).trim())) {
            inMemoryBusinessId = String(id).trim();
            this.setBusinessId(inMemoryBusinessId);
          }
        }
      }
    }
    if (inMemoryBusinessId) {
      const s = String(inMemoryBusinessId).trim();
      if (/^[0-9a-fA-F-]{36}$/.test(s) || s.toUpperCase() === 'ALL') {
        return s;
      }
    }
    return null;
  },
  setBusinessId(bizId) {
    inMemoryBusinessId = bizId;
    // The active firm is per tab (sessionStorage only). New tabs restore it from 'taxzilla_active_firm_id' below.
    try {
      if (bizId === null || bizId === undefined) sessionStorage.removeItem(STORAGE_KEYS.BUSINESS_ID);
      else sessionStorage.setItem(STORAGE_KEYS.BUSINESS_ID, String(bizId));
    } catch {}
    try { localStorage.removeItem(STORAGE_KEYS.BUSINESS_ID); } catch {}
    safeSetStorage('taxzilla_active_firm_id', bizId);
  },
  setActiveFirmId(firmId) {
    this.setBusinessId(firmId);
  },
  hasBusiness() {
    const bizId = this.getBusinessId();
    return Boolean(bizId && String(bizId).trim().length > 0);
  },
  // Signed in: a valid access token, or an expired one that the refresh token can still renew.
  isAuthenticated() {
    return Boolean(this.hasSession() && this.getUser());
  },
  hasSession() {
    return Boolean(this.getToken() || this.getRefreshToken());
  },
  getUser() {
    if (!inMemoryUser) {
      const renewable = Boolean(this.getRefreshToken());
      const token = this.getToken() || (renewable ? getTabToken() || safeGetStorage(STORAGE_KEYS.TOKEN) : null);
      if (token || renewable) {
        const stored = safeGetStorageJson(STORAGE_KEYS.USER) || safeGetStorageJson('taxzilla_user');
        if (stored && typeof stored === 'object' && (stored.id || stored.email)) {
          inMemoryUser = stored;
          return inMemoryUser;
        }
        const payload = parseJwtPayload(token);
        if (payload) {
          const cachedMenuKeys = safeGetStorageJson('taxzilla_menu_keys');
          inMemoryUser = {
            id: payload.userId || payload.sub,
            email: payload.sub || payload.email,
            role: payload.role,
            accountType: payload.accountType,
            organizationId: payload.organizationId,
            businessId: payload.businessId,
            activeBusinessId: payload.activeBusinessId,
            firms: safeGetStorageJson('taxzilla_firms') || [],
            menuKeys: Array.isArray(cachedMenuKeys) ? cachedMenuKeys : [],
          };
        }
      }
    }
    return inMemoryUser;
  },
  setUser(user) {
    // If response is wrapped in { user, organization, firms, menuKeys }, unwrap to user object
    const normalizedUser = user?.user
      ? {
          ...user.user,
          firms: user.firms || user.user.firms || [],
          activeFirm: user.activeFirm || user.user.activeFirm || null,
          organization: user.organization || user.user.organization || null,
          organizationId: user.organization?.id || user.user.organizationId || null,
          menuKeys: user.menuKeys || user.user.menuKeys || [],
        }
      : user;
    inMemoryUser = normalizedUser;
    if (normalizedUser) {
      safeSetStorage(STORAGE_KEYS.USER, normalizedUser);
      if (normalizedUser.menuKeys && Array.isArray(normalizedUser.menuKeys)) {
        safeSetStorage('taxzilla_menu_keys', normalizedUser.menuKeys);
      }
      if (normalizedUser.firms && Array.isArray(normalizedUser.firms)) {
        safeSetStorage('taxzilla_firms', normalizedUser.firms);
      }
      if (normalizedUser.activeFirm) {
        safeSetStorage('taxzilla_active_firm', normalizedUser.activeFirm);
      }
    } else {
      safeSetStorage(STORAGE_KEYS.USER, null);
      safeSetStorage('taxzilla_menu_keys', null);
      safeSetStorage('taxzilla_firms', null);
      safeSetStorage('taxzilla_active_firm', null);
    }
  },
  getAccountType() {
    const token = this.getToken();
    if (token) {
      const payload = parseJwtPayload(token);
      const tokenAccountType = (payload?.accountType || '').toUpperCase();
      if (tokenAccountType) return tokenAccountType;
      const tokenRole = (payload?.role || '').toUpperCase().replace(/^ROLE_/, '');
      if (tokenRole) return tokenRole;
    }
    const user = this.getUser();
    if (!user) return 'USER';
    const raw = (user.accountType || user.role || user.roleName || 'USER').toString().toUpperCase().replace(/^ROLE_/, '');
    return raw;
  },
  isDeveloper() {
    if (this.getAccountType() === 'DEVELOPER') return true;
    const u = this.getUser();
    return Boolean(u?.accountType === 'DEVELOPER' || u?.role === 'ROLE_DEVELOPER' || u?.role === 'DEVELOPER');
  },
  isOwner() {
    if (this.getAccountType() === 'OWNER') return true;
    const u = this.getUser();
    return Boolean(u?.accountType === 'OWNER' || u?.role === 'ROLE_OWNER' || u?.role === 'OWNER');
  },
  isPlatformRole() {
    const t = this.getAccountType();
    return t === 'DEVELOPER' || t === 'OWNER' || t === 'SUPER_ADMIN' || this.isSuperAdmin();
  },
  isPlatformGovernance() {
    return this.isDeveloper() || this.isOwner();
  },
  isViewingAs() {
    try {
      if (this.getViewAsSessionId()) return true;
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('taxzilla_dev_view_as_token')) {
        return true;
      }
    } catch {}
    return false;
  },
  shouldSkipFirmSync() {
    // Only Developer/Owner without an active View-As session lack tenant firm scope.
    // Tenant SUPER_ADMIN owns firms and must sync transactions, items, parties, and accounts.
    if (this.isPlatformGovernance() && !this.isViewingAs()) {
      return true;
    }
    return false;
  },
  getViewAsSessionId() {
    try {
      return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('taxzilla_view_as_session_id') : null;
    } catch {
      return null;
    }
  },
  setViewAsSessionId(sessionId) {
    try {
      if (typeof sessionStorage === 'undefined') return;
      // Announce only a real change: listeners reload the session on this event and store its id again, so announcing
      // an unchanged id looped forever (hundreds of requests a second while a View-as session was active).
      const next = sessionId ? String(sessionId) : null;
      if (sessionStorage.getItem('taxzilla_view_as_session_id') === next) return;
      if (sessionId) {
        sessionStorage.setItem('taxzilla_view_as_session_id', String(sessionId));
      } else {
        sessionStorage.removeItem('taxzilla_view_as_session_id');
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('taxzilla_view_as_changed', { detail: { sessionId: sessionId || null } }));
      }
    } catch {}
  },
  isSuperAdmin() {
    const token = this.getToken();
    if (token) {
      const payload = parseJwtPayload(token);
      const tokenRole = (payload?.role || '').toUpperCase();
      const tokenAccountType = (payload?.accountType || '').toUpperCase();
      const tokenEmail = (payload?.sub || payload?.email || '').toLowerCase();
      if (
        tokenAccountType === 'DEVELOPER' ||
        tokenAccountType === 'OWNER' ||
        tokenAccountType === 'SUPER_ADMIN' ||
        tokenAccountType === 'PLATFORM_SUPER_ADMIN' ||
        tokenRole === 'ROLE_DEVELOPER' ||
        tokenRole === 'ROLE_OWNER' ||
        tokenRole === 'ROLE_SUPER_ADMIN' ||
        tokenRole === 'SUPER_ADMIN' ||
        tokenEmail.startsWith('superadmin')
      ) {
        return true;
      }
    }
    const user = this.getUser();
    if (!user) return false;
    const role = (user.role || user.roleId || user.roleName || user.accountType || '').toString().toUpperCase();
    const email = (user.email || '').toString().toLowerCase();
    return (
      role.includes('DEVELOPER') ||
      role.includes('OWNER') ||
      role.includes('SUPER_ADMIN') ||
      role === 'SUPERADMIN' ||
      role === 'SUPER ADMIN' ||
      email.startsWith('superadmin')
    );
  },
  isAdmin() {
    if (this.isSuperAdmin()) return true;
    const token = this.getToken();
    if (token) {
      const payload = parseJwtPayload(token);
      const role = (payload?.role || '').toUpperCase();
      const accountType = (payload?.accountType || '').toUpperCase();
      if (
        role === 'ROLE_ADMIN' ||
        role === 'ADMIN' ||
        role === 'ROLE_SUPER_ADMIN' ||
        role === 'SUPER_ADMIN' ||
        accountType === 'ADMIN' ||
        accountType === 'SUPER_ADMIN'
      ) {
        return true;
      }
    }
    const user = this.getUser();
    if (!user) return false;
    const role = (user.role || user.roleId || user.roleName || user.accountType || '').toString().toUpperCase();
    return Boolean(
      role.includes('ADMIN') ||
      role === 'ADMIN' ||
      role === 'ROLE_ADMIN' ||
      user.accountType === 'ADMIN' ||
      (env.adminEmail && user.email === env.adminEmail)
    );
  },
  canAccessPage(pageKey) {
    if (!pageKey || pageKey === 'home') return true;
    if (this.isSuperAdmin && this.isSuperAdmin()) return true;
    if (pageKey === 'adminPanel' || pageKey === 'admin-panel' || pageKey === 'admin' || pageKey === 'admin-console') {
      return this.isAdmin();
    }
    const user = this.getUser();
    if (!user) return false;
    // Check menuKeys if present on user or cached
    const menuKeys = user.menuKeys || user.accessibleMenuKeys;
    if (menuKeys && (Array.isArray(menuKeys) || menuKeys instanceof Set)) {
      const keys = menuKeys instanceof Set ? menuKeys : new Set(menuKeys);
      if (keys.size > 0) {
        if (keys.has(pageKey)) return true;
        const dotIndex = pageKey.indexOf('.');
        if (dotIndex > 0 && keys.has(pageKey.substring(0, dotIndex))) return true;
        return false;
      }
    }
    const allowedList = Array.isArray(user.allowedPages)
      ? user.allowedPages
      : (typeof user.allowedPages === 'string'
          ? user.allowedPages.split(',').map((s) => s.trim())
          : null);
    if (allowedList) {
      if (allowedList.includes('*')) return true;
      if (allowedList.includes(pageKey)) return true;
      const dotIndex = pageKey.indexOf('.');
      if (dotIndex > 0 && allowedList.includes(pageKey.substring(0, dotIndex))) return true;
    }
    const coreKeys = ['home', 'parties', 'items', 'sale', 'purchase', 'cashBank', 'accounting', 'reports'];
    if (coreKeys.includes(pageKey)) return true;
    if (this.isAdmin()) return true;
    return false;
  },
  setAuth(user, token = null, businessId = null) {
    if (user) this.setUser(user);
    if (token) this.setToken(token);
    if (businessId) this.setBusinessId(businessId);
  },
  clear(silent = false, reason = silent ? 'CLEARED' : 'SIGN_OUT') {
    const hadAuth = Boolean(inMemoryToken || inMemoryUser || safeGetStorage(STORAGE_KEYS.TOKEN) || safeGetStorage(STORAGE_KEYS.USER));
    if (hadAuth) recordSessionEvent('session_ended', { reason, ...sessionIdentity() });
    inMemoryToken = null;
    inMemoryRefreshToken = null;
    inMemoryBusinessId = null;
    inMemoryUser = null;
    safeSetStorage(STORAGE_KEYS.TOKEN, null);
    safeSetStorage(STORAGE_KEYS.BUSINESS_ID, null);
    safeSetStorage(STORAGE_KEYS.USER, null);
    safeSetStorage('taxzilla_refresh_token', null);
    safeSetStorage('taxzilla_menu_keys', null);
    safeSetStorage('taxzilla_firms', null);
    safeSetStorage('taxzilla_active_firm', null);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_KEYS.TOKEN);
        localStorage.removeItem(STORAGE_KEYS.USER);
        localStorage.removeItem(STORAGE_KEYS.BUSINESS_ID);
        localStorage.removeItem('taxzilla_active_firm_id');
        localStorage.removeItem('taxzilla_menu_keys');
        localStorage.removeItem('taxzilla_firms');
        localStorage.removeItem('taxzilla_active_firm');
        localStorage.removeItem('taxzilla_last_page');
        localStorage.removeItem('taxzilla_user');
      }
      sessionStorage.removeItem('taxzilla_active_firm_id');
      sessionStorage.removeItem('taxzilla_auth');
      sessionStorage.removeItem('taxzilla_auth_user');
      sessionStorage.removeItem('taxzilla_user');
      sessionStorage.removeItem('taxzilla_menu_keys');
      sessionStorage.removeItem('taxzilla_firms');
      sessionStorage.removeItem('taxzilla_active_firm');
      sessionStorage.removeItem('taxzilla_just_logged_in_superadmin');
      sessionStorage.removeItem('taxzilla_just_logged_in_admin');
      sessionStorage.removeItem('taxzilla_just_logged_in');
      sessionStorage.removeItem('taxzilla_just_logged_in_owner');
      sessionStorage.removeItem('taxzilla_just_logged_in_developer');
      sessionStorage.removeItem('taxzilla_last_page');
      sessionStorage.removeItem('taxzilla_active_settings_tab');
    } catch {}
    if (!silent) {
      broadcastCrossTabLogout();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('taxzilla_auth_changed', { detail: { loggedOut: true } }));
      }
    }
  },
};

// ─── Accountant & CA portal mode ─────────────────────────────────────────────
// The external portal (/shared/reports) runs the same report pages against a read-only snapshot. In portal mode no
// Taxzilla session is used or changed: authStore reports "signed out" without touching the browser's stored session
// (a Taxzilla user may be signed in in another tab), every apiRequest is answered by the portal's data source, and
// every write is refused before it leaves the page.
let sharedPortal = null;

export function enterSharedPortalMode(dataSource, firmId) {
  sharedPortal = { dataSource, firmId };
  inMemoryToken = null;
  inMemoryRefreshToken = null;
  inMemoryBusinessId = null;
}

export function isSharedPortalMode() {
  return sharedPortal !== null;
}

(function isolateAuthStoreInPortalMode() {
  const answers = {
    getToken: () => null,
    getRefreshToken: () => null,
    getUser: () => null,
    getViewAsSessionId: () => null,
    getAccountType: () => null,
    getBusinessId: () => sharedPortal.firmId || null,
    hasBusiness: () => Boolean(sharedPortal.firmId),
    isAuthenticated: () => false,
    hasSession: () => false,
    isDeveloper: () => false,
    isOwner: () => false,
    isPlatformRole: () => false,
    isPlatformGovernance: () => false,
    isViewingAs: () => false,
    shouldSkipFirmSync: () => true,
    isSuperAdmin: () => false,
    isAdmin: () => false,
    canAccessPage: () => false,
  };
  const noOps = ['setToken', 'setRefreshToken', 'setBusinessId', 'setActiveFirmId', 'setUser', 'setViewAsSessionId', 'setAuth', 'clear'];
  Object.keys(answers).forEach((name) => {
    const original = authStore[name];
    if (typeof original !== 'function') return;
    authStore[name] = function portalAware(...args) {
      return sharedPortal ? answers[name]() : original.apply(this, args);
    };
  });
  noOps.forEach((name) => {
    const original = authStore[name];
    if (typeof original !== 'function') return;
    authStore[name] = function portalAware(...args) {
      return sharedPortal ? undefined : original.apply(this, args);
    };
  });
})();

let refreshInFlight = null;
let refreshCooldownUntil = 0;

export function resetRefreshCooldown() {
  refreshCooldownUntil = 0;
}

// A hung renewal must not block the other tabs, which wait for it.
const REFRESH_TIMEOUT_MS = 30000;

/** Runs the renewal in one tab at a time, so two tabs never send the same one-time refresh token. */
async function withRefreshLock(task) {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks?.request) return task();
  return locks.request(`taxzilla-refresh:${sessionIdentity().userId || 'unknown'}`, task);
}

/** The server said the refresh token is no longer valid: this is the only automatic sign-out caused by a renewal. */
function endRejectedSession(status) {
  refreshCooldownUntil = Date.now() + 10000; // 10s cooldown to prevent refresh token reuse loops
  recordSignedOutReason('Your session has ended. Please sign in again.');
  authStore.clear(true, `REFRESH_REJECTED_${status}`); // Silent clear: break recursive event cascades
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('taxzilla:session_ended'));
  }
}

function keepSessionForRetry(error, details) {
  refreshCooldownUntil = Date.now() + 3000;
  recordSessionEvent('refresh_postponed', { ...details, ...sessionIdentity() });
  backendConnectivityManager.reportFailure(error);
  return null;
}

async function sendRefresh(refreshToken) {
  const isDev = Boolean(
    authStore.isDeveloper?.() ||
    authStore.getAccountType?.() === 'DEVELOPER' ||
    authStore.getUser()?.accountType === 'DEVELOPER' ||
    authStore.getUser()?.role === 'ROLE_DEVELOPER' ||
    authStore.getUser()?.role === 'DEVELOPER'
  );
  const refreshUrl = isDev ? `${API_BASE_URL}/api/dev/auth/refresh` : `${API_BASE_URL}/auth/refresh`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS) : null;
  try {
    const response = await fetch(refreshUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      signal: controller?.signal,
    });
    return { response, data: response.ok ? await response.json() : null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function renewSession(tokenAtStart) {
  // Another tab may have renewed while this one waited.
  adoptNewerSharedSession();
  const current = authStore.getToken();
  if (current && current !== tokenAtStart) return current;

  const startedAt = Date.now();
  recordSessionEvent('refresh_started', sessionIdentity());
  try {
    let sentToken = authStore.getRefreshToken?.();
    if (!sentToken && !getTabToken()) return null; // signed out while waiting
    let { response, data } = await sendRefresh(sentToken);
    if (response.status === 401) {
      // A tab without lock support may have renewed in the meantime: try its newer token once.
      const newerToken = authStore.getRefreshToken?.();
      if (newerToken && newerToken !== sentToken) {
        sentToken = newerToken;
        ({ response, data } = await sendRefresh(sentToken));
      }
    }
    const details = {
      status: response.status,
      latencyMs: Date.now() - startedAt,
      traceId: response.headers?.get?.('X-Trace-Id') || undefined,
    };

    if (response.status === 401 || (response.status === 403 && data?.code === 'IP_NOT_ALLOWED')) {
      if (!authStore.hasSession()) return null; // the user signed out while the reply was on its way
      recordSessionEvent('refresh_rejected', { ...details, ...(data?.code ? { code: data.code } : {}), ...sessionIdentity() });
      endRejectedSession(response.status);
      return null;
    }
    // Any other failure (5xx, 429, a proxy page, ...) says nothing about the refresh token: keep the session.
    if (!response.ok || !data?.accessToken) {
      const error = new Error(`Refresh returned HTTP ${response.status}`);
      error.status = response.status;
      return keepSessionForRetry(error, { ...details, reason: 'SERVER_ERROR' });
    }

    // The user signed out, or signed in again, while the reply was on its way: do not bring the old session back.
    if (authStore.getRefreshToken?.() !== sentToken) {
      recordSessionEvent('refresh_discarded', details);
      return authStore.getToken();
    }
    refreshCooldownUntil = 0;
    authStore.setToken(data.accessToken);
    if (data.refreshToken) {
      authStore.setRefreshToken(data.refreshToken);
    }
    if (data.user) {
      authStore.setUser(data.user);
    }
    recordSessionEvent('refresh_succeeded', { ...details, ...sessionIdentity() });
    return data.accessToken;
  } catch (fetchErr) {
    // Network outage / connection refused / timeout:
    // DO NOT clear authStore! (Requirements 10, 11)
    return keepSessionForRetry(fetchErr, {
      reason: fetchErr?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
      latencyMs: Date.now() - startedAt,
      errorName: fetchErr?.name,
    });
  }
}

/**
 * F1 & B4: Renew token once with POST /auth/refresh. Returns the new access token, or null. After null,
 * `authStore.hasSession()` tells the two cases apart: true = temporary failure (session kept, try again later),
 * false = the server ended the session. Callers must not clear the session themselves.
 */
export async function refreshAccessToken() {
  if (isIdleExpiredNow()) {
    const msg = formatIdleExpirationMessage(getConfiguredTimeoutMinutes());
    broadcastCrossTabLogout(msg);
    clearLastActivity();
    authStore.clear(false, 'IDLE_TIMEOUT');
    return null;
  }
  if (Date.now() < refreshCooldownUntil) {
    return null;
  }
  if (refreshInFlight) {
    return refreshInFlight;
  }

  // Read before looking at other tabs: a token another tab has just renewed needs no second renewal.
  const tabToken = getTabToken();
  const tokenAtStart = isJwtExpired(tabToken) ? null : tabToken;
  if (!authStore.getRefreshToken?.() && !tokenAtStart) {
    return null;
  }

  refreshInFlight = withRefreshLock(() => renewSession(tokenAtStart)).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/** Error for a request that got no valid token: temporary when the session is kept, otherwise signed out. */
function missingTokenError() {
  if (!authStore.hasSession()) return new Error('Authentication required');
  const err = new Error("We're temporarily unable to reach the service. Please try again shortly.");
  err.status = 503;
  err.isBackendOffline = true;
  err.code = 'SESSION_RENEWAL_PENDING';
  return err;
}

export function buildQueryString(params) {
  if (!params || typeof params !== 'object') return '';
  const searchParams = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '' && val !== 'undefined' && val !== 'null') {
      searchParams.append(key, String(val));
    }
  }
  return searchParams.toString();
}

export function isAbortError(err) {
  return Boolean(err && (err.name === 'AbortError' || err.isAborted || err.message === 'Request was aborted'));
}

/**
 * Universal JSON Fetch Wrapper with Bearer Auth & Tenant context injection.
 * GET requests with identical URLs are automatically deduplicated — only one
 * network request fires even if multiple components call the same endpoint
 * simultaneously (unless a cancellation signal or skipDedupe is specified).
 */
export async function apiRequest(endpoint, options = {}) {
  if (sharedPortal) {
    return sharedPortal.dataSource(endpoint, options);
  }
  // Deduplicate concurrent GET requests to the same URL, except when cancellation signal is present
  const isGetRequest = !options.method || options.method.toUpperCase() === 'GET';
  if (isGetRequest && !options._retry && !options.signal && !options.skipDedupe) {
    // An explicit firm header (firm filter: one firm or ALL) is part of the key: the same URL for another firm is
    // a different response and must never be shared.
    // The active firm and the signed-in token are part of it too, so a request still running for the previous firm or
    // account is never handed to a caller of the next one.
    const firm = options.headers?.['X-Business-Id'] || authStore.getBusinessId() || '';
    const dedupeKey = `${endpoint}#firm=${firm}#auth=${authStore.getToken() || ''}`;
    return _dedupeGet(dedupeKey, () => _doApiRequest(endpoint, options));
  }
  if (!isGetRequest) {
    // A read that started before this write may return the old data: never share it with a read made after the write.
    _inFlight.clear();
    return _doApiRequest(endpoint, options).finally(() => _inFlight.clear());
  }
  return _doApiRequest(endpoint, options);
}

async function _doApiRequest(endpoint, options = {}) {
  // 0. Fast-gate request when backend is confirmed offline (Requirement 5)
  const isHealthCheck = endpoint.includes('/api/public/health') || Boolean(options.headers?.['X-Health-Check']);
  if (!isHealthCheck && !options.skipConnectivityGate && backendConnectivityManager.isOffline()) {
    const offlineError = new Error('Unable to connect. Please check your internet connection.');
    offlineError.isBackendOffline = true;
    offlineError.status = 503;
    throw offlineError;
  }

  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  let token = authStore.getToken();
  const PUBLIC_ENDPOINTS = [
    '/auth/login',
    '/auth/refresh',
    '/auth/register',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/setup',
    '/auth/mfa/verify',
    '/api/v1/auth/login',
    '/api/v1/auth/refresh',
    '/api/v1/auth/register',
    '/api/v1/auth/forgot-password',
    '/api/v1/auth/reset-password',
    '/api/v1/auth/setup',
    '/api/v1/auth/mfa/verify',
    '/api/dev/auth/login',
    '/api/dev/auth/refresh',
    '/api/dev/auth/enroll/confirm',
  ];
  const isPublicAuth = PUBLIC_ENDPOINTS.some((p) => endpoint.startsWith(p)) || endpoint.startsWith('/api/dev/auth/');
  const isPublicEndpoint =
    isPublicAuth ||
    endpoint.startsWith('/api/public/') ||
    endpoint.startsWith('/public/') ||
    endpoint === '/api/system/status' ||
    endpoint === '/states' ||
    endpoint.startsWith('/states');

  const isLogoutEndpoint = endpoint === '/auth/logout' || endpoint === '/api/v1/auth/logout';
  if (!isPublicEndpoint && !isLogoutEndpoint && isIdleExpiredNow()) {
    const msg = formatIdleExpirationMessage(getConfiguredTimeoutMinutes());
    broadcastCrossTabLogout(msg);
    clearLastActivity();
    authStore.clear(false, 'IDLE_TIMEOUT');
    throw new Error(msg);
  }

  if (!isPublicEndpoint && !isLogoutEndpoint) {
    if (!token || isJwtExpired(token)) {
      const refreshToken = authStore.getRefreshToken?.();
      // Only call refresh if there was an active token or refresh token session and not in cooldown
      if ((token || refreshToken) && Date.now() >= refreshCooldownUntil) {
        token = await refreshAccessToken();
      }
      if (!token && (endpoint !== '/auth/me' || authStore.hasSession())) {
        throw missingTokenError();
      }
    }
  }

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    Accept: 'application/json, */*',
    ...(options.headers || {}),
  };
  if (!isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      const viewAsToken = sessionStorage.getItem('taxzilla_dev_view_as_token');
      if (viewAsToken && !headers['X-View-As-Token']) {
        headers['X-View-As-Token'] = viewAsToken;
      }
    }
  } catch  {}

  let businessId = authStore.getBusinessId();
  if (!businessId) {
    const user = authStore.getUser();
    const firstFirm = user?.firms?.[0] || user?.firmIds?.[0];
    if (firstFirm) {
      const id = typeof firstFirm === 'object' ? firstFirm.id : firstFirm;
      if (id && /^[0-9a-fA-F-]{36}$/.test(String(id).trim())) {
        businessId = String(id).trim();
        authStore.setBusinessId(businessId);
      }
    }
  }
  // An explicit X-Business-Id (e.g. a queued settings save for the firm it was made in) wins;
  // the backend still verifies the caller may access that firm.
  if (!headers['X-Business-Id'] && businessId) {
    const trimmed = String(businessId).trim();
    if (/^[0-9a-fA-F-]{36}$/.test(trimmed) || trimmed.toUpperCase() === 'ALL') {
      headers['X-Business-Id'] = trimmed;
    }
  }

  const viewAsSessionId = authStore.getViewAsSessionId?.();
  if (viewAsSessionId && /^[0-9a-fA-F-]{36}$/.test(String(viewAsSessionId).trim())) {
    headers['X-View-As-Session'] = viewAsSessionId.trim();
  }

  const fetchOptions = {
    ...options,
    credentials: 'include',
    headers,
  };
  // Prioritize active component/user requests over background prefetching
  if (options.priority) {
    fetchOptions.priority = options.priority;
  }

  let response;
  try {
    response = await fetch(url, fetchOptions);
  } catch (fetchErr) {
    if (fetchErr.name === 'AbortError' || options.signal?.aborted) {
      const abortErr = new Error('Request was aborted');
      abortErr.name = 'AbortError';
      abortErr.isAborted = true;
      throw abortErr;
    }
    // Report connection failure to connectivity manager (Requirements 2, 12)
    backendConnectivityManager.reportFailure(fetchErr);
    const networkErr = new Error('Unable to connect. Please check your internet connection.');
    networkErr.isBackendOffline = true;
    networkErr.status = 503;
    throw networkErr;
  }

  // Handle server outage HTTP status codes 502, 503, 504
  if (response.status >= 502 && response.status <= 504) {
    const outageErr = new Error("We're temporarily unable to reach the service. Please try again shortly.");
    outageErr.isBackendOffline = true;
    outageErr.status = response.status;
    backendConnectivityManager.reportFailure(outageErr);
    throw outageErr;
  }

  // Report successful API communication
  backendConnectivityManager.reportSuccess();

  const isStepUpEndpoint = endpoint.includes('/step-up');

  // If 401 on an authenticated call, renew once via refresh endpoint and retry (except on /auth/me and step-up verification endpoints)
  if (response.status === 401 && !isPublicAuth && !options._retry && endpoint !== '/auth/me' && !isStepUpEndpoint) {
    const refreshedToken = await refreshAccessToken();
    if (refreshedToken) {
      return apiRequest(endpoint, { ...options, _retry: true });
    } else {
      // refreshAccessToken already ended the session if the server rejected it; a temporary failure keeps it.
      throw missingTokenError();
    }
  }

  if (response.status === 204) {
    return null;
  }

  // Handle PDF or binary blob responses
  const contentType = response.headers.get('content-type') || '';
  if (options.responseType === 'blob' || contentType.includes('application/pdf') || contentType.includes('application/octet-stream')) {
    if (!response.ok) {
      throw new Error(`Failed to download file (status: ${response.status})`);
    }
    return response.blob();
  }

  let body;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    if (
      response.status === 403 &&
      body?.code === 'IP_NOT_ALLOWED' &&
      !isPublicAuth &&
      (authStore.getUser()?.accountType === 'OWNER' || endpoint === '/auth/me')
    ) {
      authStore.clear(true, 'IP_NOT_ALLOWED');
    }
    if (response.status === 503 && body?.code === 'MAINTENANCE') {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('taxzilla:maintenance', { detail: body }));
        if (!window.location.pathname.startsWith('/maintenance') && !window.location.pathname.startsWith('/super-admin')) {
          window.location.href = '/maintenance';
        }
      }
    }
    if (response.status === 403 && (
      body?.code === 'SUBSCRIPTION_EXPIRED' ||
      body?.error === 'SUBSCRIPTION_EXPIRED' ||
      body?.code === 'ORG_EXPIRED_READ_ONLY' ||
      body?.error === 'ORG_EXPIRED_READ_ONLY' ||
      body?.code === 'SUPER_ADMIN_SUBSCRIPTION_EXPIRED' ||
      body?.error === 'SUPER_ADMIN_SUBSCRIPTION_EXPIRED'
    )) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('taxzilla:subscription_expired', {
          detail: {
            code: body?.code || body?.error || 'SUBSCRIPTION_EXPIRED',
            message: body?.message || 'Your subscription has expired. Renew your plan to perform this action.'
          }
        }));
      }
    }
    const rawErrorMsg = body?.message || body?.error || `Request failed with status ${response.status}`;
    const friendlyMsg = getUserFriendlyErrorMessage({ status: response.status, data: body, message: rawErrorMsg });
    const err = new Error(friendlyMsg);
    err.status = response.status;
    err.data = body;
    err.code = body?.code;
    throw err;
  }

  return body;
}

// ----------------------------------------------------------------------
// Scheduler (Background Jobs / Scheduled Jobs) — shared by the Developer (/api/dev/scheduler)
// and Owner (/api/owner/scheduler) panels. The server decides what each caller may see and do.
/** Random key for the server's Idempotency-Key support (crypto.randomUUID where available). */
export function newIdempotencyKey() {
  const c = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

// ----------------------------------------------------------------------
function createSchedulerApi(base) {
  const stepUpHeaders = (stepUpToken) => (stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {});
  const post = (path, body, headers = {}) =>
    apiRequest(`${base}${path}`, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  const job = (code) => `/jobs/${encodeURIComponent(code)}`;
  return {
    overview: () => apiRequest(`${base}/overview`),
    jobs: () => apiRequest(`${base}/jobs`),
    job: (code) => apiRequest(`${base}${job(code)}`),
    preview: (code) => post(`${job(code)}/preview`),
    requestExecution: (code, { reason, scheduledFor, recurring, idempotencyKey } = {}) =>
      post(`${job(code)}/request-execution`, { reason, scheduledFor: scheduledFor || null, recurring: Boolean(recurring) },
        idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    pause: (code, reason, stepUpToken) => post(`${job(code)}/pause`, { reason }, stepUpHeaders(stepUpToken)),
    resume: (code, reason, stepUpToken) => post(`${job(code)}/resume`, { reason }, stepUpHeaders(stepUpToken)),
    enable: (code, reason, stepUpToken) => post(`${job(code)}/enable`, { reason }, stepUpHeaders(stepUpToken)),
    disable: (code, reason, stepUpToken) => post(`${job(code)}/disable`, { reason }, stepUpHeaders(stepUpToken)),
    runNow: (code) => post(`${job(code)}/run-now`),
    stop: (code, reason, stepUpToken) => post(`${job(code)}/stop`, { reason }, stepUpHeaders(stepUpToken)),
    previewSchedule: (code, schedule) => post(`${job(code)}/schedule/preview`, schedule),
    updateSchedule: (code, payload, stepUpToken) =>
      apiRequest(`${base}${job(code)}/schedule`, {
        method: 'PUT',
        headers: stepUpHeaders(stepUpToken),
        body: JSON.stringify(payload || {}),
      }),
    resetSchedule: (code, reason, stepUpToken) =>
      post(`${job(code)}/schedule/reset`, { reason }, stepUpHeaders(stepUpToken)),
    updateConfig: (code, payload, stepUpToken) =>
      apiRequest(`${base}${job(code)}/config`, {
        method: 'PUT',
        headers: stepUpHeaders(stepUpToken),
        body: JSON.stringify(payload || {}),
      }),
    requests: (params = {}) => {
      const qs = buildQueryString(params);
      return apiRequest(`${base}/requests${qs ? `?${qs}` : ''}`);
    },
    runs: (params = {}) => {
      const qs = buildQueryString(params);
      return apiRequest(`${base}/runs${qs ? `?${qs}` : ''}`);
    },
    exportUrl: (params = {}) => {
      const qs = buildQueryString(params);
      return `${API_BASE_URL}${base}/executions/export${qs ? `?${qs}` : ''}`;
    },
    request: (id) => apiRequest(`${base}/requests/${id}`),
    approve: (id, { reason, recurringDays } = {}, stepUpToken) =>
      post(`/approvals/${id}/approve`, { reason, recurringDays: recurringDays || null }, stepUpHeaders(stepUpToken)),
    reject: (id, reason) => post(`/approvals/${id}/reject`, { reason }),
    requestInfo: (id, reason) => post(`/approvals/${id}/request-info`, { reason }),
    respond: (id, reason) => post(`/requests/${id}/respond`, { reason }),
    cancel: (id, reason) => post(`/requests/${id}/cancel`, { reason }),
    // Developer only (the Owner API returns 404/403 for these)
    settings: () => apiRequest(`${base}/settings`),
    updateSettings: (payload, stepUpToken) =>
      apiRequest(`${base}/settings`, { method: 'PUT', headers: stepUpHeaders(stepUpToken), body: JSON.stringify(payload || {}) }),
    haltExecutions: (enabled, reason, stepUpToken) =>
      post('/emergency/halt-executions', { enabled, reason }, stepUpHeaders(stepUpToken)),
    pauseNonCritical: (enabled, reason, stepUpToken) =>
      post('/emergency/pause-non-critical', { enabled, reason }, stepUpHeaders(stepUpToken)),
    cancelPending: (reason, stepUpToken) => post('/emergency/cancel-pending', { reason }, stepUpHeaders(stepUpToken)),
    stopRunning: (reason, stepUpToken) => post('/emergency/stop-running', { reason }, stepUpHeaders(stepUpToken)),
    recoverEmergency: (reason, stepUpToken) => post('/emergency/recover', { reason }, stepUpHeaders(stepUpToken)),
  };
}

// ----------------------------------------------------------------------
// REST API Modules
// ----------------------------------------------------------------------

// /auth/me de-duplication state (see api.auth.getMe).
let meInFlight = null;
let meCache = { token: null, at: 0, value: null };

export const api = {
  // Fast Initial Bootstrap for single-roundtrip instant data hydration
  bootstrap: {
    async getAll(options = {}) {
      return apiRequest('/api/bootstrap', { priority: 'high', ...options });
    },
  },

  setActiveFirmId(firmId) {
    const prev = authStore.getBusinessId();
    authStore.setBusinessId(firmId);
    try {
      if (typeof sessionStorage !== 'undefined') {
        if (firmId) sessionStorage.setItem('taxzilla_active_firm_id', firmId);
        else sessionStorage.removeItem('taxzilla_active_firm_id');
      }
      if (typeof localStorage !== 'undefined') {
        if (firmId) localStorage.setItem('taxzilla_active_firm_id', firmId);
        else localStorage.removeItem('taxzilla_active_firm_id');
      }
      if (typeof window !== 'undefined' && String(prev || '') !== String(firmId || '')) {
        window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed', { detail: { firmId } }));
      }
    } catch {}
  },
  setActiveFirm(firm) {
    this.setActiveFirmId(firm?.id || null);
  },
  getActiveFirmId() {
    return authStore.getBusinessId();
  },

  // 1. Auth & Users
  auth: {
    async login({ email, password }) {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (res?.accessToken) {
        resetRefreshCooldown();
        markUserActivity();
        authStore.setToken(res.accessToken);
        if (res.refreshToken) {
          authStore.setRefreshToken(res.refreshToken);
        }
        authStore.setUser(res.user);
      }
      return res;
    },

    async register({ name, email, password, phone }) {
      const res = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, phone }),
      });
      if (res?.accessToken) {
        resetRefreshCooldown();
        markUserActivity();
        authStore.setToken(res.accessToken);
        if (res.refreshToken) {
          authStore.setRefreshToken(res.refreshToken);
        }
        authStore.setUser(res.user);
      }
      return res;
    },

    /**
     * GET /auth/me with de-duplication. Concurrent callers share one request, and a caller that passes
     * `{ maxAgeMs }` accepts a response at most that old instead of a new round trip (used by the periodic
     * access check in App.jsx, which otherwise duplicated AuthContext's own 60 s refresh). Both are keyed by
     * the current access token, so nothing is reused across sign-out, account switch or token refresh.
     */
    async getMe(options = {}) {
      const token = authStore.getToken() || '';
      const maxAgeMs = Number(options?.maxAgeMs) || 0;
      if (maxAgeMs > 0 && meCache.token === token && meCache.value && Date.now() - meCache.at < maxAgeMs) {
        return meCache.value;
      }
      if (meInFlight && meInFlight.token === token) {
        return meInFlight.promise;
      }
      const promise = apiRequest('/auth/me')
        .then((res) => {
          meCache = { token, at: Date.now(), value: res };
          return res;
        })
        .finally(() => {
          if (meInFlight && meInFlight.promise === promise) meInFlight = null;
        });
      meInFlight = { token, promise };
      return promise;
    },

    async forgotPassword(email) {
      return apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    },

    async validateResetToken(token) {
      return apiRequest(`/auth/reset-password/validate?token=${encodeURIComponent(token)}`);
    },

    async resetPasswordWithToken(token, newPassword) {
      return apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
    },

    async changePassword(currentPassword, newPassword) {
      return apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
    },

    async setup({ token, password }) {
      const res = await apiRequest('/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      if (res?.accessToken) {
        resetRefreshCooldown();
        authStore.setToken(res.accessToken);
        if (res.refreshToken) {
          authStore.setRefreshToken(res.refreshToken);
        }
        authStore.setUser(res.user);
      }
      return res;
    },

    async verifySetupToken(token) {
      return apiRequest(`/auth/setup/verify?token=${encodeURIComponent(token || '')}`);
    },

    async stepUp(arg, options = {}) {
      const payload = typeof arg === 'string' ? { password: arg } : (arg || {});
      const { headers: optHeaders, ...restOptions } = options;
      const isDev = Boolean(
        authStore.isDeveloper?.() ||
        authStore.getAccountType?.() === 'DEVELOPER' ||
        authStore.getUser()?.accountType === 'DEVELOPER' ||
        authStore.getUser()?.role === 'ROLE_DEVELOPER' ||
        authStore.getUser()?.role === 'DEVELOPER'
      );
      if (isDev) {
        try {
          return await apiRequest('/api/dev/auth/step-up', {
            method: 'POST',
            headers: { ...(optHeaders || {}) },
            body: JSON.stringify(payload),
            ...restOptions,
          });
        } catch (err) {
          if (err?.status !== 404 && err?.message && !err.message.includes('404')) {
            throw err;
          }
        }
      }
      return apiRequest('/auth/step-up', {
        method: 'POST',
        headers: { ...(optHeaders || {}) },
        body: JSON.stringify(payload),
        ...restOptions,
      });
    },

    async enrollMfa() {
      return apiRequest('/auth/mfa/enroll', { method: 'POST' });
    },

    async confirmMfa(code) {
      return apiRequest('/auth/mfa/enroll/confirm', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
    },

    async verifyMfa({ sessionToken, code }) {
      const res = await apiRequest('/auth/mfa/verify', {
        method: 'POST',
        body: JSON.stringify({ sessionToken, code }),
      });
      if (res?.accessToken) {
        resetRefreshCooldown();
        markUserActivity();
        authStore.setToken(res.accessToken);
        if (res.refreshToken) {
          authStore.setRefreshToken(res.refreshToken);
        }
        authStore.setUser(res.user);
      }
      return res;
    },

    async logout() {
      try {
        await apiRequest('/auth/logout', { method: 'POST', body: JSON.stringify({}) });
      } catch {}
      clearLastActivity();
      authStore.clear();
    },

    async refresh() {
      return refreshAccessToken();
    },
  },

  // 1.1 Users & Administration
  users: {
    async list() {
      return apiRequest('/users');
    },

    async create(userData) {
      return apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify(userData),
      });
    },

    async update(id, userData) {
      return apiRequest(`/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(userData),
      });
    },

    async updatePageAuthority(id, allowedPages) {
      return apiRequest(`/users/${id}/page-authority`, {
        method: 'PUT',
        body: JSON.stringify({ allowedPages }),
      });
    },

    async updateFirmAccess(id, firmIds) {
      return apiRequest(`/users/${id}/firm-access`, {
        method: 'PUT',
        body: JSON.stringify({ firmIds }),
      });
    },

    async delete(id) {
      return apiRequest(`/users/${id}`, {
        method: 'DELETE',
      });
    },

    async resetPassword(id, password) {
      return apiRequest(`/users/${id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
    },

    async getPasswordResetRequests() {
      return apiRequest('/users/password-reset-requests');
    },

    async approvePasswordReset(id) {
      return apiRequest(`/users/password-reset-requests/${id}/approve`, {
        method: 'POST',
      });
    },

    async rejectPasswordReset(id, reason = 'Declined by Administrator') {
      return apiRequest(`/users/password-reset-requests/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
    },
  },

  // Security & Audit Logs Module (Server-only writes; read-only on client)
  auditLogs: {
    async list({ module, severity, search, page = 0, size = 200 } = {}) {
      const params = new URLSearchParams();
      if (module && module !== 'ALL') params.set('module', module);
      if (severity && severity !== 'ALL') params.set('severity', severity);
      if (search) params.set('search', search);
      params.set('page', String(page));
      params.set('size', String(size));
      return apiRequest(`/audit-logs?${params.toString()}`);
    },
  },

  // 2. Businesses / Multi-Firm
  businesses: {
    async list() {
      return apiRequest('/businesses');
    },

    async create(data) {
      return apiRequest('/businesses', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async get(id) {
      return apiRequest(`/businesses/${id}`);
    },

    async update(id, data) {
      return apiRequest(`/businesses/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },

    async delete(id) {
      return apiRequest(`/businesses/${id}`, {
        method: 'DELETE',
      });
    },

    async getMembers(id) {
      return apiRequest(`/businesses/${id}/members`);
    },

    async addMember(id, memberData) {
      return apiRequest(`/businesses/${id}/members`, {
        method: 'POST',
        body: JSON.stringify(memberData),
      });
    },
  },

  // 2.0 Self-service Firm Management (no approval, no firm limit). Ownership is assigned by the
  // server from the logged-in account; these calls never send organization/admin/owner IDs.
  /** What the signed-in account may do in each firm it can open (per-firm permissions). */
  firmPermissions: {
    async mine() {
      return apiRequest('/api/me/firm-permissions');
    },
  },

  firms: {
    async list({ q, status } = {}) {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (status) params.set('status', status);
      const qs = params.toString();
      return apiRequest(`/api/firms${qs ? `?${qs}` : ''}`);
    },
    async get(id) {
      return apiRequest(`/api/firms/${encodeURIComponent(id)}`);
    },
    async create(data) {
      return apiRequest('/api/firms', { method: 'POST', body: JSON.stringify(data) });
    },
    async update(id, data) {
      return apiRequest(`/api/firms/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) });
    },
    async activate(id) {
      return apiRequest(`/api/firms/${encodeURIComponent(id)}/activate`, { method: 'POST' });
    },
    async deactivate(id) {
      return apiRequest(`/api/firms/${encodeURIComponent(id)}/deactivate`, { method: 'POST' });
    },
    async remove(id) {
      return apiRequest(`/api/firms/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    /** Server-side check before switching; the backend re-validates the firm on every request. */
    async switch(id) {
      return apiRequest(`/api/firms/${encodeURIComponent(id)}/switch`, { method: 'POST', skipDedupe: true });
    },
  },

  // 2.1 Reference Data: Indian States & GST Codes
  states: {
    async list() {
      return apiRequest('/states');
    },
    async getByCode(code) {
      return apiRequest(`/states/${code}`);
    },
    async getByName(name) {
      return apiRequest(`/states/by-name?name=${encodeURIComponent(name)}`);
    },
  },

  // 3. Parties (Customers & Suppliers)
  parties: {
    async list({ type, search, page = 0, size = 500 } = {}) {
      const params = new URLSearchParams();
      if (type) params.set('type', type);
      if (search) params.set('search', search);
      if (page !== undefined) params.set('page', String(page));
      if (size !== undefined) params.set('size', String(size));
      const query = params.toString() ? `?${params.toString()}` : '';
      return apiRequest(`/parties${query}`);
    },

    async create(party) {
      return apiRequest('/parties', {
        method: 'POST',
        body: JSON.stringify(party),
      });
    },

    async get(id) {
      return apiRequest(`/parties/${id}`);
    },

    async update(id, party) {
      return apiRequest(`/parties/${id}`, {
        method: 'PUT',
        body: JSON.stringify(party),
      });
    },

    async delete(id) {
      return apiRequest(`/parties/${id}`, {
        method: 'DELETE',
      });
    },

    async getStatement(id, { fromDate, toDate } = {}) {
      const params = new URLSearchParams();
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);
      const query = params.toString() ? `?${params.toString()}` : '';
      return apiRequest(`/parties/${id}/statement${query}`);
    },
  },

  // 4. Items, Inventory, Categories, Units
  items: {
    async list({ type, categoryId, lowStockOnly, search, page = 0, size = 100 } = {}) {
      const params = new URLSearchParams();
      if (type) params.set('type', type);
      if (categoryId) params.set('categoryId', categoryId);
      if (lowStockOnly) params.set('lowStockOnly', 'true');
      if (search) params.set('search', search);
      params.set('page', String(page));
      params.set('size', String(size));
      return apiRequest(`/items?${params.toString()}`);
    },

    async create(item) {
      return apiRequest('/items', {
        method: 'POST',
        body: JSON.stringify(item),
      });
    },

    async get(id) {
      return apiRequest(`/items/${id}`);
    },

    async update(id, item) {
      return apiRequest(`/items/${id}`, {
        method: 'PUT',
        body: JSON.stringify(item),
      });
    },

    async delete(id) {
      return apiRequest(`/items/${id}`, {
        method: 'DELETE',
      });
    },

    async adjustStock(id, { quantityChange, date, reason }) {
      return apiRequest(`/items/${id}/adjust-stock`, {
        method: 'POST',
        body: JSON.stringify({ quantityChange, date, reason }),
      });
    },

    async getStockHistory(id) {
      return apiRequest(`/items/${id}/stock-history`);
    },

    // Categories
    async listCategories() {
      return apiRequest('/items/categories');
    },

    async createCategory(name) {
      return apiRequest('/items/categories', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
    },
    async updateCategory(id, name) {
      return apiRequest(`/items/categories/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name }),
      });
    },

    // Units
    async listUnits() {
      return apiRequest('/items/units');
    },

    async createUnit({ name, shortName }) {
      return apiRequest('/items/units', {
        method: 'POST',
        body: JSON.stringify({ name, shortName }),
      });
    },

    async updateUnit(id, { name, shortName }) {
      return apiRequest(`/items/units/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name, shortName }),
      });
    },

    async deleteUnit(idOrName) {
      const isUuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(String(idOrName).trim());
      const endpoint = isUuid ? `/items/units/${idOrName}` : `/items/units/by-name/${encodeURIComponent(idOrName)}`;
      return apiRequest(endpoint, {
        method: 'DELETE',
      });
    },

    // Unit Conversions
    async listUnitConversions() {
      return apiRequest('/items/unit-conversions');
    },

    async createUnitConversion(payload) {
      return apiRequest('/items/unit-conversions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async updateUnitConversion(id, payload) {
      return apiRequest(`/items/unit-conversions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    async deleteUnitConversion(id) {
      return apiRequest(`/items/unit-conversions/${id}`, {
        method: 'DELETE',
      });
    },
  },

  // Godown & Warehouse Module
  godowns: {
    async list() {
      return apiRequest('/godowns');
    },
    async get(id) {
      return apiRequest(`/godowns/${id}`);
    },
    async create(data) {
      return apiRequest('/godowns', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async update(id, data) {
      return apiRequest(`/godowns/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async delete(id) {
      return apiRequest(`/godowns/${id}`, {
        method: 'DELETE',
      });
    },
    async listTransfers() {
      return apiRequest('/godowns/transfers');
    },
    async createTransfer(data) {
      return apiRequest('/godowns/transfers', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async getItemStocks(itemId) {
      return apiRequest(`/godowns/stocks/${itemId}`);
    },
  },

  // 5. Sales Transactions
  sales: {
    // Invoices
    async listInvoices(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return apiRequest(`/sales/invoices${qs ? `?${qs}` : ''}`);
    },
    async createInvoice(data, { idempotencyKey = newIdempotencyKey() } = {}) {
      // One key per save: if this exact request is sent again (token-refresh replay, proxy retry), the server
      // returns the invoice it already created instead of saving a second one.
      return apiRequest('/sales/invoices', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(data),
      });
    },
    async getInvoice(id) {
      return apiRequest(`/sales/invoices/${id}`);
    },
    async updateInvoice(id, data) {
      return apiRequest(`/sales/invoices/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async deleteInvoice(id) {
      return apiRequest(`/sales/invoices/${id}`, {
        method: 'DELETE',
      });
    },
    async cancelInvoice(id) {
      return apiRequest(`/sales/invoices/${id}/cancel`, {
        method: 'POST',
      });
    },
    async getInvoicePdf(id) {
      return apiRequest(`/sales/invoices/${id}/pdf`);
    },
    /** Events of one invoice from the audit trail, newest first. */
    async getInvoiceHistory(id) {
      return apiRequest(`/sales/invoices/${id}/history`);
    },

    // Estimates
    async listEstimates(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return apiRequest(`/sales/estimates${qs ? `?${qs}` : ''}`);
    },
    async getEstimate(id) {
      return apiRequest(`/sales/estimates/${id}`);
    },
    async createEstimate(data) {
      return apiRequest('/sales/estimates', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async updateEstimate(id, data) {
      return apiRequest(`/sales/estimates/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async deleteEstimate(id) {
      return apiRequest(`/sales/estimates/${id}`, {
        method: 'DELETE',
      });
    },
    async convertEstimateToInvoice(id) {
      return apiRequest(`/sales/estimates/${id}/convert-to-invoice`, {
        method: 'POST',
      });
    },

    // Sale Orders
    async listOrders(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return apiRequest(`/sales/orders${qs ? `?${qs}` : ''}`);
    },
    async getOrder(id) {
      return apiRequest(`/sales/orders/${id}`);
    },
    async createOrder(data) {
      return apiRequest('/sales/orders', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async updateOrder(id, data) {
      return apiRequest(`/sales/orders/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async deleteOrder(id) {
      return apiRequest(`/sales/orders/${id}`, {
        method: 'DELETE',
      });
    },
    async convertOrderToInvoice(id) {
      return apiRequest(`/sales/orders/${id}/convert-to-invoice`, {
        method: 'POST',
      });
    },

    // Delivery Challans
    async listChallans(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return apiRequest(`/sales/challans${qs ? `?${qs}` : ''}`);
    },
    async getChallan(id) {
      return apiRequest(`/sales/challans/${id}`);
    },
    async createChallan(data) {
      return apiRequest('/sales/challans', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async updateChallan(id, data) {
      return apiRequest(`/sales/challans/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async deleteChallan(id) {
      return apiRequest(`/sales/challans/${id}`, {
        method: 'DELETE',
      });
    },
    async convertChallanToInvoice(id) {
      return apiRequest(`/sales/challans/${id}/convert-to-invoice`, {
        method: 'POST',
      });
    },

    // Sale Returns (Credit Notes)
    async listReturns(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return apiRequest(`/sales/returns${qs ? `?${qs}` : ''}`);
    },
    async getReturn(id) {
      return apiRequest(`/sales/returns/${id}`);
    },
    async createReturn(data) {
      return apiRequest('/sales/returns', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async updateReturn(id, data) {
      return apiRequest(`/sales/returns/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async deleteReturn(id) {
      return apiRequest(`/sales/returns/${id}`, {
        method: 'DELETE',
      });
    },

    // Proforma Invoices
    async listProformas(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return apiRequest(`/sales/proformas${qs ? `?${qs}` : ''}`);
    },
    async getProforma(id) {
      return apiRequest(`/sales/proformas/${id}`);
    },
    async createProforma(data) {
      return apiRequest('/sales/proformas', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async updateProforma(id, data) {
      return apiRequest(`/sales/proformas/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async deleteProforma(id) {
      return apiRequest(`/sales/proformas/${id}`, {
        method: 'DELETE',
      });
    },

    // Job Work Out (Challans)
    async listJobWorkOuts(params = {}) {
      const qs = new URLSearchParams(params).toString();
      const res = await apiRequest(`/sales/job-work-outs${qs ? `?${qs}` : ''}`);
      return res?.content || (Array.isArray(res) ? res : []);
    },
    async createJobWorkOut(data) {
      return apiRequest('/sales/job-work-outs', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async getJobWorkOut(id) {
      return apiRequest(`/sales/job-work-outs/${id}`);
    },
    async updateJobWorkOut(id, data) {
      return apiRequest(`/sales/job-work-outs/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async deleteJobWorkOut(id) {
      return apiRequest(`/sales/job-work-outs/${id}`, {
        method: 'DELETE',
      });
    },
    async restoreJobWorkOut(id) {
      return apiRequest(`/sales/job-work-outs/${id}/restore`, {
        method: 'POST',
      });
    },
    async getNextJobWorkOutNumber() {
      const res = await apiRequest('/sales/job-work-outs/next-number');
      return res?.nextJobNo || 'JOB-001';
    },
  },

  // Job Work Out Module (Top-level client)
  jobWorkOut: {
    async list(params = {}) {
      const qs = new URLSearchParams(params).toString();
      const res = await apiRequest(`/sales/job-work-outs${qs ? `?${qs}` : ''}`);
      return res?.content || (Array.isArray(res) ? res : []);
    },
    async get(id) {
      return apiRequest(`/sales/job-work-outs/${id}`);
    },
    async create(data) {
      return apiRequest('/sales/job-work-outs', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async update(id, data) {
      return apiRequest(`/sales/job-work-outs/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async delete(id) {
      return apiRequest(`/sales/job-work-outs/${id}`, {
        method: 'DELETE',
      });
    },
    async restore(id) {
      return apiRequest(`/sales/job-work-outs/${id}/restore`, {
        method: 'POST',
      });
    },
    async getNextNumber() {
      const res = await apiRequest('/sales/job-work-outs/next-number');
      return res?.nextJobNo || 'JOB-001';
    },
  },

  // 6. Purchases
  purchases: {
    // Purchase Bills
    async listBills(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return apiRequest(`/purchases/bills${qs ? `?${qs}` : ''}`);
    },
    async createBill(data, { idempotencyKey = newIdempotencyKey() } = {}) {
      return apiRequest('/purchases/bills', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(data),
      });
    },
    async getBill(id) {
      return apiRequest(`/purchases/bills/${id}`);
    },
    async updateBill(id, data) {
      return apiRequest(`/purchases/bills/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async deleteBill(id) {
      return apiRequest(`/purchases/bills/${id}`, {
        method: 'DELETE',
      });
    },
    async cancelBill(id) {
      return apiRequest(`/purchases/bills/${id}/cancel`, {
        method: 'POST',
      });
    },
    async getBillPdf(id) {
      return apiRequest(`/purchases/bills/${id}/pdf`);
    },
    async getBillHistory(id) {
      return apiRequest(`/purchases/bills/${id}/history`);
    },

    // Purchase Orders
    async listOrders(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return apiRequest(`/purchases/orders${qs ? `?${qs}` : ''}`);
    },
    async getOrder(id) {
      return apiRequest(`/purchases/orders/${id}`);
    },
    async createOrder(data) {
      return apiRequest('/purchases/orders', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async updateOrder(id, data) {
      return apiRequest(`/purchases/orders/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async deleteOrder(id) {
      return apiRequest(`/purchases/orders/${id}`, {
        method: 'DELETE',
      });
    },
    async convertOrderToBill(id) {
      return apiRequest(`/purchases/orders/${id}/convert-to-bill`, {
        method: 'POST',
      });
    },
    async getOrderPdf(id) {
      return apiRequest(`/purchases/orders/${id}/pdf`);
    },

    // Purchase Returns (Debit Notes)
    async listReturns(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return apiRequest(`/purchases/returns${qs ? `?${qs}` : ''}`);
    },
    async getReturn(id) {
      return apiRequest(`/purchases/returns/${id}`);
    },
    async createReturn(data) {
      return apiRequest('/purchases/returns', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async updateReturn(id, data) {
      return apiRequest(`/purchases/returns/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async deleteReturn(id) {
      return apiRequest(`/purchases/returns/${id}`, {
        method: 'DELETE',
      });
    },
    async getReturnPdf(id) {
      return apiRequest(`/purchases/returns/${id}/pdf`);
    },
  },

  // 7. Payments (Payment-In & Payment-Out)
  payments: {
    async list({ direction, partyId, mode, search, size = 500, page = 0, fromDate, toDate, sort } = {}) {
      const params = new URLSearchParams();
      if (direction) params.set('direction', direction);
      if (partyId) params.set('partyId', partyId);
      if (mode) params.set('mode', mode);
      if (search) params.set('search', search);
      if (size !== undefined && size !== null) params.set('size', size);
      if (page !== undefined && page !== null) params.set('page', page);
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);
      if (sort) params.set('sort', sort);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiRequest(`/payments${qs}`);
    },

    async create(data, { idempotencyKey = newIdempotencyKey() } = {}) {
      // See sales.createInvoice: a replay of the same request cannot record the payment twice.
      return apiRequest('/payments', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(data),
      });
    },

    async update(id, data) {
      return apiRequest(`/payments/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },

    async get(id) {
      return apiRequest(`/payments/${id}`);
    },

    async delete(id) {
      return apiRequest(`/payments/${id}`, {
        method: 'DELETE',
      });
    },
  },

  // 8. Expenses
  // Loan accounts of the active firm (server-side since V6)
  loans: {
    async list() {
      return apiRequest('/api/loan-accounts');
    },
    async get(id) {
      return apiRequest(`/api/loan-accounts/${id}`);
    },
    async create(data) {
      return apiRequest('/api/loan-accounts', { method: 'POST', body: JSON.stringify(data) });
    },
    async update(id, data) {
      return apiRequest(`/api/loan-accounts/${id}`, { method: 'PUT', body: JSON.stringify(data) });
    },
    async delete(id) {
      return apiRequest(`/api/loan-accounts/${id}`, { method: 'DELETE' });
    },
    async addRepayment(id, data) {
      return apiRequest(`/api/loan-accounts/${id}/repayments`, { method: 'POST', body: JSON.stringify(data) });
    },
    /** Reverses a repayment: the cash / bank account gets the amount back and the loan balance goes up. */
    async reverseRepayment(id, repaymentId, reason) {
      return apiRequest(`/api/loan-accounts/${id}/repayments/${repaymentId}/reverse`, { method: 'POST', body: JSON.stringify({ reason }) });
    },
  },

  // Reports -> Loan Statement (from the general ledger)
  loanStatements: {
    async list() {
      return apiRequest('/api/reports/loan-statements');
    },
    async get(loanId, { from, to } = {}) {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const q = qs.toString();
      return apiRequest(`/api/reports/loan-statements/${loanId}${q ? `?${q}` : ''}`);
    },
  },

  // General ledger (journal vouchers and loans, V9)
  ledger: {
    async trialBalance({ asOf } = {}) {
      return apiRequest(`/api/ledger/trial-balance${asOf ? `?asOf=${encodeURIComponent(asOf)}` : ''}`);
    },
    async account(accountKey, { from, to } = {}) {
      const qs = new URLSearchParams({ accountKey });
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      return apiRequest(`/api/ledger/account?${qs.toString()}`);
    },
    async postings(sourceType, sourceId) {
      return apiRequest(`/api/ledger/postings?sourceType=${encodeURIComponent(sourceType)}&sourceId=${encodeURIComponent(sourceId)}`);
    },
  },

  // Share a document with its party by Email (email outbox) or WhatsApp (click-to-chat), with a secure PDF link.
  // type: sale-invoice, estimate, proforma, sale-order, delivery-challan, credit-note, purchase-bill, purchase-order,
  // debit-note, payment-in, payment-out
  documentShare: {
    async context(type, id) {
      return apiRequest(`/api/documents/${encodeURIComponent(type)}/${encodeURIComponent(id)}/share`, { cache: 'no-store' });
    },
    async email(type, id) {
      return apiRequest(`/api/documents/${encodeURIComponent(type)}/${encodeURIComponent(id)}/share/email`, { method: 'POST' });
    },
    async whatsapp(type, id) {
      return apiRequest(`/api/documents/${encodeURIComponent(type)}/${encodeURIComponent(id)}/share/whatsapp`, { method: 'POST' });
    },
    async outcome(type, id, eventId, outcome) {
      return apiRequest(`/api/documents/${encodeURIComponent(type)}/${encodeURIComponent(id)}/share/events/${encodeURIComponent(eventId)}/outcome`, {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      });
    },
    async events(type, id) {
      return apiRequest(`/api/documents/${encodeURIComponent(type)}/${encodeURIComponent(id)}/share/events`, { cache: 'no-store' });
    },
    async revokeLinks(type, id) {
      return apiRequest(`/api/documents/${encodeURIComponent(type)}/${encodeURIComponent(id)}/share/links`, { method: 'DELETE' });
    },
  },

  // Journal vouchers of the active firm (server-side since V7)
  journal: {
    async list() {
      return apiRequest('/api/journal-entries');
    },
    async get(id) {
      return apiRequest(`/api/journal-entries/${id}`);
    },
    async create(data) {
      return apiRequest('/api/journal-entries', { method: 'POST', body: JSON.stringify(data) });
    },
    async update(id, data) {
      return apiRequest(`/api/journal-entries/${id}`, { method: 'PUT', body: JSON.stringify(data) });
    },
    async delete(id) {
      return apiRequest(`/api/journal-entries/${id}`, { method: 'DELETE' });
    },
  },

  expenses: {
    async list(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return apiRequest(`/expenses${qs ? `?${qs}` : ''}`);
    },

    async get(id) {
      return apiRequest(`/expenses/${id}`);
    },

    async create(data) {
      return apiRequest('/expenses', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async update(id, data) {
      return apiRequest(`/expenses/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },

    async delete(id) {
      return apiRequest(`/expenses/${id}`, {
        method: 'DELETE',
      });
    },

    // Receipt images / documents of an expense (stored on the server, per firm)
    attachments: {
      async list(expenseId) {
        return apiRequest(`/expenses/${expenseId}/attachments`);
      },
      async upload(expenseId, file) {
        const formData = new FormData();
        formData.append('file', file);
        return apiRequest(`/expenses/${expenseId}/attachments`, { method: 'POST', body: formData });
      },
      /** The file as a Blob (inline=true asks the server to allow viewing in the browser). */
      async download(expenseId, attachmentId, { inline = false } = {}) {
        return apiRequest(`/expenses/${expenseId}/attachments/${attachmentId}${inline ? '?inline=true' : ''}`, { responseType: 'blob' });
      },
      async delete(expenseId, attachmentId) {
        return apiRequest(`/expenses/${expenseId}/attachments/${attachmentId}`, { method: 'DELETE' });
      },
    },

    async listCategories() {
      return apiRequest('/expenses/categories');
    },

    async createCategory(name, { itcEligible } = {}) {
      return apiRequest('/expenses/categories', {
        method: 'POST',
        body: JSON.stringify(itcEligible === false ? { name, itcEligible } : { name }),
      });
    },

    /** Sets a category's default input tax credit eligibility (section 17(5) blocked credits). */
    async updateCategory(id, { itcEligible }) {
      return apiRequest(`/expenses/categories/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ itcEligible: Boolean(itcEligible) }),
      });
    },
  },

  // 9. Accounts (Cash & Bank)
  accounts: {
    async list() {
      return apiRequest('/accounts');
    },

    async create(data) {
      return apiRequest('/accounts', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async get(id) {
      return apiRequest(`/accounts/${id}`);
    },
    async update(id, data) {
      return apiRequest(`/accounts/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },

    async transfer(data) {
      return apiRequest('/accounts/transfers', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    /** UPI deep link of the account's Scan & Pay QR: { upiLink, upiId, payeeName, amount, note }. */
    async upiQr(id, { amount, note } = {}) {
      const params = new URLSearchParams();
      if (amount !== undefined && amount !== null && amount !== '') params.set('amount', String(amount));
      if (note) params.set('note', note);
      const qs = params.toString();
      return apiRequest(`/accounts/${id}/upi-qr${qs ? `?${qs}` : ''}`);
    },

    /** Uploads (or replaces) the account's own QR image; returns the updated account. */
    async uploadUpiQrImage(id, file) {
      const formData = new FormData();
      formData.append('file', file);
      return apiRequest(`/accounts/${id}/upi-qr-image`, { method: 'PUT', body: formData });
    },

    /** The uploaded QR image as a Blob. */
    async getUpiQrImage(id) {
      return apiRequest(`/accounts/${id}/upi-qr-image`, { responseType: 'blob' });
    },

    /** Removes the uploaded QR image; the account goes back to the generated QR. Returns the updated account. */
    async deleteUpiQrImage(id) {
      return apiRequest(`/accounts/${id}/upi-qr-image`, { method: 'DELETE' });
    },

    async getCashInHand() {
      return apiRequest('/accounts/cash-in-hand');
    },

    async adjustCash(data) {
      return apiRequest('/accounts/cash-adjust', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async listCheques() {
      return apiRequest('/accounts/cheques');
    },

    async depositCheque(id, data) {
      return apiRequest(`/accounts/cheques/${id}/deposit`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async updateChequeStatus(id, data) {
      return apiRequest(`/accounts/cheques/${id}/status`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async deleteCheque(id, sourceType = 'PAYMENT') {
      return apiRequest(`/accounts/cheques/${id}?sourceType=${encodeURIComponent(sourceType)}`, {
        method: 'DELETE',
      });
    },
  },

  // 10. Reports: business figures, then the issue reports sent up the hierarchy (one object: a second `reports` key
  // would replace this one).
  reports: {
    async create(data, files = []) {
      if (files && files.length > 0) {
        const formData = new FormData();
        formData.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }));
        files.forEach((f) => formData.append('files', f));
        return apiRequest('/api/reports', { method: 'POST', body: formData });
      }
      return apiRequest('/api/reports', { method: 'POST', body: JSON.stringify(data) });
    },
    async myReports(params = {}) {
      const qs = new URLSearchParams();
      if (params.status) qs.append('status', params.status);
      if (params.category) qs.append('category', params.category);
      if (params.priority) qs.append('priority', params.priority);
      if (params.search) qs.append('search', params.search);
      if (params.page !== undefined) qs.append('page', params.page);
      if (params.size) qs.append('size', params.size);
      const q = qs.toString();
      return apiRequest(`/api/reports/my-reports${q ? `?${q}` : ''}`);
    },
    async getById(id) {
      return apiRequest(`/api/reports/${id}`);
    },
    async addResponse(id, { message, isInternalNote = false }) {
      return apiRequest(`/api/reports/${id}/response`, {
        method: 'POST',
        body: JSON.stringify({ message, isInternalNote }),
      });
    },
    async uploadAttachment(id, file) {
      const formData = new FormData();
      formData.append('file', file);
      return apiRequest(`/api/reports/${id}/attachments`, { method: 'POST', body: formData });
    },

    async getDashboard() {
      return apiRequest('/reports/dashboard/summary');
    },

    async getGstSummary({ fromDate, toDate } = {}) {
      const params = new URLSearchParams();
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiRequest(`/reports/gst-summary${qs}`);
    },

    async getDayBook(date) {
      const params = new URLSearchParams();
      if (date) params.set('date', date);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiRequest(`/reports/day-book${qs}`);
    },

    async getStockSummary() {
      return apiRequest('/reports/stock-summary');
    },

    async getProfitLoss({ fromDate, toDate } = {}) {
      const params = new URLSearchParams();
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiRequest(`/reports/profit-and-loss${qs}`);
    },
    // Item 10: accounting reports are computed by the server (ledger for verified firms; `basis` says what is covered).
    async getTrialBalance({ asOf } = {}) {
      return apiRequest(`/reports/trial-balance${asOf ? `?asOf=${encodeURIComponent(asOf)}` : ''}`);
    },
    async getBalanceSheet({ asOf } = {}) {
      return apiRequest(`/reports/balance-sheet${asOf ? `?asOf=${encodeURIComponent(asOf)}` : ''}`);
    },
    async getGstr1({ fromDate, toDate } = {}) {
      const params = new URLSearchParams();
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiRequest(`/reports/gstr-1${qs}`);
    },
  },

  // Immutable Audit Trail API (/api/audit)
  audit: {
    async list({ level, actor, organization, action, result, from, to, q, page = 0, size = 25 } = {}) {
      const params = new URLSearchParams();
      if (level) params.set('level', String(level));
      if (actor) params.set('actor', actor);
      if (organization) params.set('organization', organization);
      if (action) params.set('action', action);
      if (result) params.set('result', result);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (q) params.set('q', q);
      params.set('page', String(page));
      params.set('size', String(size));
      return apiRequest(`/api/audit?${params.toString()}`);
    },
    exportUrl({ level, actor, organization, action, result, from, to, q } = {}) {
      const params = new URLSearchParams();
      if (level) params.set('level', String(level));
      if (actor) params.set('actor', actor);
      if (organization) params.set('organization', organization);
      if (action) params.set('action', action);
      if (result) params.set('result', result);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (q) params.set('q', q);
      return `${API_BASE_URL}/api/audit/export?${params.toString()}`;
    },
  },

  // Security Monitoring API (/api/security)
  security: {
    async loginHistory({ page = 0, size = 25 } = {}) {
      return apiRequest(`/api/security/login-history?page=${page}&size=${size}`);
    },
    async failedLogins({ page = 0, size = 25 } = {}) {
      return apiRequest(`/api/security/failed-logins?page=${page}&size=${size}`);
    },
    async events({ type, page = 0, size = 25 } = {}) {
      const params = new URLSearchParams({ page: String(page), size: String(size) });
      if (type) params.set('type', type);
      return apiRequest(`/api/security/events?${params.toString()}`);
    },
  },

  // Developer Portal API (/api/dev)
  dev: {
    auth: {
      async login(payload) {
        const res = await apiRequest('/api/dev/auth/login', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res?.accessToken) {
          resetRefreshCooldown();
          markUserActivity();
          authStore.setToken(res.accessToken);
          if (res.refreshToken) authStore.setRefreshToken(res.refreshToken);
          if (res.user) authStore.setUser(res.user);
        }
        return res;
      },
      async confirmEnrollment(payload) {
        const res = await apiRequest('/api/dev/auth/enroll/confirm', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res?.accessToken) {
          resetRefreshCooldown();
          markUserActivity();
          authStore.setToken(res.accessToken);
          if (res.refreshToken) authStore.setRefreshToken(res.refreshToken);
          if (res.user) authStore.setUser(res.user);
        }
        return res;
      },
      async refresh(refreshToken) {
        return apiRequest('/api/dev/auth/refresh', {
          method: 'POST',
          body: JSON.stringify({ refreshToken }),
        });
      },
      async stepUp(arg, options = {}) {
        return api.auth.stepUp(arg, options);
      },
    },
    async dashboard() {
      return apiRequest('/api/dev/dashboard');
    },
    owners: {
      async list({ status, search, page = 0, size = 25 } = {}) {
        const params = new URLSearchParams({ page: String(page), size: String(size) });
        if (status) params.set('status', status);
        if (search) params.set('search', search);
        return apiRequest(`/api/dev/owners?${params.toString()}`);
      },
      async create(payload, stepUpToken) {
        return apiRequest('/api/dev/owners', {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(payload),
        });
      },
      async suspend(id, reason, stepUpToken) {
        return apiRequest(`/api/dev/owners/${id}/suspend`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async reactivate(id, reason) {
        return apiRequest(`/api/dev/owners/${id}/reactivate`, {
          method: 'POST',
          body: JSON.stringify({ reason: reason || 'Reactivated by Developer' }),
        });
      },
      async resetPassword(id, reason) {
        return apiRequest(`/api/dev/owners/${id}/reset-password`, {
          method: 'POST',
          body: JSON.stringify({ reason: reason || 'Password reset by Developer' }),
        });
      },
      async forceLogout(id) {
        return apiRequest(`/api/dev/owners/${id}/force-logout`, { method: 'POST' });
      },
    },
    accountTree: {
      async list({ parentId, page = 0, size = 25 } = {}) {
        const params = new URLSearchParams({ page: String(page), size: String(size) });
        if (parentId) params.set('parentId', parentId);
        return apiRequest(`/api/dev/account-tree?${params.toString()}`);
      },
    },
    accounts: {
      async get(id) {
        return apiRequest(`/api/dev/accounts/${id}`);
      },
      async emergencyLock(id, reason, stepUpToken) {
        return apiRequest(`/api/dev/accounts/${id}/emergency-lock`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async emergencyUnlock(id, reason, stepUpToken) {
        return apiRequest(`/api/dev/accounts/${id}/emergency-unlock`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
    },
    ipAllowlist: {
      async list() {
        return apiRequest('/api/dev/ip-allowlist');
      },
      async add(payload, stepUpToken) {
        return apiRequest('/api/dev/ip-allowlist', {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(payload),
        });
      },
      async remove(id, stepUpToken) {
        return apiRequest(`/api/dev/ip-allowlist/${id}`, {
          method: 'DELETE',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
        });
      },
    },
    system: {
      async health() {
        return apiRequest('/api/dev/system/health');
      },
    },
    async metrics(range = '24h') {
      return apiRequest(`/api/dev/metrics?range=${encodeURIComponent(range)}`);
    },
    logs: {
      frontend: {
        async list({ level, q, from, to, page = 0, size = 25 } = {}) {
          const params = new URLSearchParams({ page: String(page), size: String(size) });
          if (level) params.set('level', level);
          if (q) params.set('q', q);
          if (from) params.set('from', from);
          if (to) params.set('to', to);
          return apiRequest(`/api/dev/logs/frontend?${params.toString()}`);
        },
        async record(logData) {
          return apiRequest('/api/dev/logs/frontend', {
            method: 'POST',
            body: JSON.stringify(logData),
          });
        },
        async clear() {
          return apiRequest('/api/dev/logs/frontend', { method: 'DELETE' });
        },
      },
      backend: {
        async list({ status, method, level, q, page = 0, size = 25 } = {}) {
          const params = new URLSearchParams({ page: String(page), size: String(size) });
          if (status) params.set('status', String(status));
          if (method) params.set('method', method);
          if (level) params.set('level', level);
          if (q) params.set('q', q);
          return apiRequest(`/api/dev/logs/backend?${params.toString()}`);
        },
      },
      database: {
        async get() {
          return apiRequest('/api/dev/logs/database');
        },
      },
      async list({ level, organization, endpoint, status, from, to, q, page = 0, size = 25 } = {}) {
        const params = new URLSearchParams({ page: String(page), size: String(size) });
        if (level) params.set('level', level);
        if (organization) params.set('organization', organization);
        if (endpoint) params.set('endpoint', endpoint);
        if (status) params.set('status', String(status));
        if (from) params.set('from', from);
        if (to) params.set('to', to);
        if (q) params.set('q', q);
        return apiRequest(`/api/dev/logs?${params.toString()}`);
      },
      async groups({ level, endpoint, q } = {}) {
        const params = new URLSearchParams();
        if (level) params.set('level', level);
        if (endpoint) params.set('endpoint', endpoint);
        if (q) params.set('q', q);
        return apiRequest(`/api/dev/logs/groups?${params.toString()}`);
      },
      exportUrl({ level, endpoint, q } = {}) {
        const params = new URLSearchParams();
        if (level) params.set('level', level);
        if (endpoint) params.set('endpoint', endpoint);
        if (q) params.set('q', q);
        return `${API_BASE_URL}/api/dev/logs/export?${params.toString()}`;
      },
    },
    jobs: {
      async list() {
        return apiRequest('/api/dev/jobs');
      },
      async runNow(name) {
        return apiRequest(`/api/dev/jobs/${encodeURIComponent(name)}/run-now`, { method: 'POST' });
      },
      async pause(name, stepUpToken) {
        return apiRequest(`/api/dev/jobs/${encodeURIComponent(name)}/pause`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
        });
      },
      async resume(name, stepUpToken) {
        return apiRequest(`/api/dev/jobs/${encodeURIComponent(name)}/resume`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
        });
      },
    },
    scheduler: createSchedulerApi('/api/dev/scheduler'),
    alerts: {
      async list() {
        return apiRequest('/api/dev/alerts');
      },
      async rules() {
        return apiRequest('/api/dev/alerts/rules');
      },
      async updateRule(id, payload) {
        return apiRequest(`/api/dev/alerts/rules/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      },
      async acknowledge(id) {
        return apiRequest(`/api/dev/alerts/${id}/acknowledge`, { method: 'POST' });
      },
    },
    tenants: {
      async list({ search, status } = {}) {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (status && status !== 'ALL') params.set('status', status);
        const qs = params.toString();
        return apiRequest(`/api/dev/tenants${qs ? `?${qs}` : ''}`);
      },
      async detail(orgId) {
        return apiRequest(`/api/dev/tenants/${orgId}`);
      },
      async forceLogout(orgId, reason) {
        return apiRequest(`/api/dev/tenants/${orgId}/force-logout`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
      },
      async lock(orgId, reason, stepUpToken) {
        return apiRequest(`/api/dev/tenants/${orgId}/lock`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async unlock(orgId, reason, stepUpToken) {
        return apiRequest(`/api/dev/tenants/${orgId}/unlock`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async resetPassword(orgId, reason) {
        return apiRequest(`/api/dev/tenants/${orgId}/reset-password`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
      },
      async updateSettings(orgId, payload) {
        return apiRequest(`/api/dev/tenants/${orgId}/settings`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      },
      async downloadExport(orgId, reason) {
        const qs = new URLSearchParams({ reason: reason || 'Support export' }).toString();
        return apiRequest(`/api/dev/tenants/${orgId}/export?${qs}`, {
          responseType: 'blob',
        });
      },
      exportUrl(orgId, reason) {
        return `${API_BASE_URL}/api/dev/tenants/${orgId}/export?reason=${encodeURIComponent(reason || 'Support export')}`;
      },
    },
    viewAs: {
      async start({ adminId, reason, ticketRef }) {
        return apiRequest('/api/dev/view-as', {
          method: 'POST',
          body: JSON.stringify({ adminId, reason, ticketRef }),
        });
      },
    },
    backups: {
      async list() {
        return apiRequest('/api/dev/backups');
      },
      async run() {
        return apiRequest('/api/dev/backups/run', { method: 'POST' });
      },
      async cancel(id, reason = 'Cancelled by developer', options = {}) {
        return apiRequest(`/api/dev/backups/${id}/cancel`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
          ...options,
        });
      },
      downloadUrl(id) {
        return `${API_BASE_URL}/api/dev/backups/${id}/download`;
      },
      async download(id) {
        const token = authStore.getToken();
        const base = API_BASE_URL || '';
        const res = await fetch(`${base}/api/dev/backups/${id}/download`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) {
          let errText = `Download failed (HTTP ${res.status})`;
          try {
            const errJson = await res.json();
            if (errJson.message) errText = errJson.message;
          } catch {
            try {
              const text = await res.text();
              if (text) errText = text;
            } catch {}
          }
          throw new Error(errText);
        }
        const blob = await res.blob();
        const disposition = res.headers.get('content-disposition');
        let filename = `taxzilla_backup_${id}.dump`;
        if (disposition && disposition.includes('filename=')) {
          const match = disposition.match(/filename=["']?([^"';]+)["']?/i);
          if (match && match[1]) {
            filename = match[1].trim();
          }
        }
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        return { filename, size: blob.size };
      },
      async restoreTest(id) {
        return apiRequest(`/api/dev/backups/${id}/restore-test`, { method: 'POST' });
      },
      async restore(id, { confirmation, reason }, stepUpToken) {
        return apiRequest(`/api/dev/backups/${id}/restore`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ confirmation, reason }),
        });
      },
    },
    integrity: {
      async run() {
        return apiRequest('/api/dev/integrity/run', { method: 'POST' });
      },
      async runs() {
        return apiRequest('/api/dev/integrity/runs');
      },
      async findings(runId) {
        return apiRequest(`/api/dev/integrity/runs/${runId}/findings`);
      },
      async recalculatePreview() {
        return apiRequest('/api/dev/integrity/recalculate-preview');
      },
      async recalculateApply(reason, stepUpToken) {
        return apiRequest('/api/dev/integrity/recalculate-apply', {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
    },
    dataExplorer: {
      async query({ sql, unmask = false, reason = '' }) {
        return apiRequest('/api/dev/data-explorer/query', {
          method: 'POST',
          body: JSON.stringify({ sql, unmask, reason }),
        });
      },
      async savedQueries() {
        return apiRequest('/api/dev/data-explorer/saved-queries');
      },
      async saveQuery({ name, sql }) {
        return apiRequest('/api/dev/data-explorer/saved-queries', {
          method: 'POST',
          body: JSON.stringify({ name, sql }),
        });
      },
      async deleteSavedQuery(id) {
        return apiRequest(`/api/dev/data-explorer/saved-queries/${id}`, {
          method: 'DELETE',
        });
      },
    },
    apiExplorer: {
      async getRegistry() {
        return apiRequest('/api/dev/api-explorer/registry');
      },
      async getCategories() {
        return apiRequest('/api/dev/api-explorer/registry/categories');
      },
      async getEndpoints(category) {
        const query = category ? `?category=${encodeURIComponent(category)}` : '';
        return apiRequest(`/api/dev/api-explorer/registry/endpoints${query}`);
      },
      async getEndpointDetail(id) {
        // IDs contain slashes (e.g. "POST_/api/billing/checkout"); encoded %2F in a path is rejected with 400, so pass as a query param.
        return apiRequest(`/api/dev/api-explorer/registry/endpoint-detail?id=${encodeURIComponent(id)}`);
      },
      async getEnvironments() {
        return apiRequest('/api/dev/api-explorer/environments');
      },
      async createEnvironment(data) {
        return apiRequest('/api/dev/api-explorer/environments', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      },
      async updateEnvironment(id, data) {
        return apiRequest(`/api/dev/api-explorer/environments/${id}`, {
          method: 'PUT',
          body: JSON.stringify(data),
        });
      },
      async deleteEnvironment(id) {
        return apiRequest(`/api/dev/api-explorer/environments/${id}`, {
          method: 'DELETE',
        });
      },
      async execute(payload) {
        return apiRequest('/api/dev/api-explorer/execute', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      },
      async executeProductionWrite(payload) {
        return apiRequest('/api/dev/api-explorer/execute/production', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      },
      async getHistory(params = {}) {
        const searchParams = new URLSearchParams();
        if (params.page != null) searchParams.set('page', String(params.page));
        if (params.size != null) searchParams.set('size', String(params.size));
        if (params.environmentType) searchParams.set('environmentType', params.environmentType);
        const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
        return apiRequest(`/api/dev/api-explorer/history${query}`);
      },
      async getHistoryDetail(id) {
        return apiRequest(`/api/dev/api-explorer/history/${id}`);
      },
      async clearHistory() {
        return apiRequest('/api/dev/api-explorer/history/clear', {
          method: 'POST',
        });
      },
      async getStats(scope = 'REAL') {
        return apiRequest(`/api/dev/api-explorer/stats?scope=${encodeURIComponent(scope)}`);
      },
      async resetDemoState() {
        return apiRequest('/api/dev/api-explorer/demo/reset', {
          method: 'POST',
        });
      },
    },
    flags: {
      async list() {
        return apiRequest('/api/dev/flags');
      },
      async save(payload) {
        return apiRequest('/api/dev/flags', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      },
      async update(id, payload) {
        return apiRequest(`/api/dev/flags/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      },
    },
    controls: {
      async get(options = {}) {
        return apiRequest('/api/dev/controls', options);
      },
      async setMaintenance(payload, stepUpToken, options = {}) {
        const { headers: optHeaders, ...restOptions } = options;
        return apiRequest('/api/dev/controls/maintenance', {
          method: 'POST',
          headers: {
            ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            ...(optHeaders || {}),
          },
          body: JSON.stringify(payload),
          ...restOptions,
        });
      },
      async setReadOnly(payload, stepUpToken, options = {}) {
        const { headers: optHeaders, ...restOptions } = options;
        return apiRequest('/api/dev/controls/read-only', {
          method: 'POST',
          headers: {
            ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            ...(optHeaders || {}),
          },
          body: JSON.stringify(payload),
          ...restOptions,
        });
      },
      async setJobsPaused(payload, stepUpToken, options = {}) {
        const { headers: optHeaders, ...restOptions } = options;
        return apiRequest('/api/dev/controls/jobs-pause', {
          method: 'POST',
          headers: {
            ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            ...(optHeaders || {}),
          },
          body: JSON.stringify(payload),
          ...restOptions,
        });
      },
      async setNotificationsPaused(payload, stepUpToken, options = {}) {
        const { headers: optHeaders, ...restOptions } = options;
        return apiRequest('/api/dev/controls/notifications-pause', {
          method: 'POST',
          headers: {
            ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            ...(optHeaders || {}),
          },
          body: JSON.stringify(payload),
          ...restOptions,
        });
      },
      async releaseNotifications(payload, stepUpToken, options = {}) {
        const { headers: optHeaders, ...restOptions } = options;
        return apiRequest('/api/dev/controls/notifications-release', {
          method: 'POST',
          headers: {
            ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            ...(optHeaders || {}),
          },
          body: JSON.stringify(payload),
          ...restOptions,
        });
      },
      async setOrgKillSwitch(orgId, payload, stepUpToken, options = {}) {
        const { headers: optHeaders, ...restOptions } = options;
        return apiRequest(`/api/dev/controls/org-kill-switch/${orgId}`, {
          method: 'POST',
          headers: {
            ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            ...(optHeaders || {}),
          },
          body: JSON.stringify(payload),
          ...restOptions,
        });
      },
      async forceLogoutAll(payload, stepUpToken, options = {}) {
        const { headers: optHeaders, ...restOptions } = options;
        return apiRequest('/api/dev/controls/force-logout-all', {
          method: 'POST',
          headers: {
            ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            ...(optHeaders || {}),
          },
          body: JSON.stringify(payload),
          ...restOptions,
        });
      },
      async forceLogoutOrg(orgId, payload, stepUpToken, options = {}) {
        const { headers: optHeaders, ...restOptions } = options;
        return apiRequest(`/api/dev/controls/force-logout-org/${orgId}`, {
          method: 'POST',
          headers: {
            ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            ...(optHeaders || {}),
          },
          body: JSON.stringify(payload),
          ...restOptions,
        });
      },
    },
    templates: {
      async list() {
        return apiRequest('/api/owner/templates');
      },
      async create(payload) {
        return apiRequest('/api/owner/templates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      },
      async update(id, payload) {
        return apiRequest(`/api/owner/templates/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      },
      async delete(id) {
        return apiRequest(`/api/owner/templates/${id}`, {
          method: 'DELETE',
        });
      },
      async remove(id) {
        return apiRequest(`/api/owner/templates/${id}`, {
          method: 'DELETE',
        });
      },
    },
    permissionMatrix: {
      async get() {
        return apiRequest('/api/owner/permission-matrix');
      },
      async updateTemplate(templateId, permissionCodes) {
        return apiRequest(`/api/owner/permission-matrix/${templateId}`, {
          method: 'PUT',
          body: JSON.stringify({ permissionCodes }),
        });
      },
      /** Saves the differences of one or more templates in one transaction. */
      async applyChanges(changes) {
        return apiRequest('/api/owner/permission-matrix', {
          method: 'PATCH',
          body: JSON.stringify({ changes }),
        });
      },
    },
    plans: {
      async list() {
        return apiRequest('/api/owner/plans');
      },
      async get(id) {
        return apiRequest(`/api/owner/plans/${id}`);
      },
      async versions(id) {
        return apiRequest(`/api/owner/plans/${id}/versions`);
      },
      async create(data) {
        return apiRequest('/api/owner/plans', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      },
      async update(id, data, stepUpToken) {
        const headers = stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {};
        return apiRequest(`/api/owner/plans/${id}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(data),
        });
      },
      async reorder(id, sortOrder) {
        return apiRequest(`/api/owner/plans/${id}/reorder`, {
          method: 'PUT',
          body: JSON.stringify({ sortOrder }),
        });
      },
      async archive(id) {
        return apiRequest(`/api/owner/plans/${id}`, {
          method: 'DELETE',
        });
      },
    },
  },

  features: {
    async list() {
      return apiRequest('/api/features');
    },
  },

  systemStatus: {
    async get() {
      return apiRequest('/api/system/status');
    },
  },

  owner: {
    scheduler: createSchedulerApi('/api/owner/scheduler'),
    async dashboard() {
      return apiRequest('/api/owner/dashboard');
    },
    superAdmins: {
      async list(params) {
        let url = '/api/owner/super-admins';
        if (params) {
          const qs = buildQueryString(params);
          if (qs) url += `?${qs}`;
        }
        return apiRequest(url);
      },
      async detail(id) {
        return apiRequest(`/api/owner/super-admins/${id}`);
      },
      async update(id, payload) {
        return apiRequest(`/api/owner/super-admins/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      },
      async create(payload, stepUpToken) {
        return apiRequest('/api/owner/super-admins', {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(payload),
        });
      },
      async suspend(id, reason, stepUpToken) {
        return apiRequest(`/api/owner/super-admins/${id}/suspend`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async reactivate(id, reason, stepUpToken) {
        return apiRequest(`/api/owner/super-admins/${id}/reactivate`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async resetPassword(id, payload, stepUpToken) {
        return apiRequest(`/api/owner/super-admins/${id}/reset-password`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(payload),
        });
      },
      async forceLogout(id, reason, stepUpToken) {
        return apiRequest(`/api/owner/super-admins/${id}/force-logout`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async assignTemplates(id, templateIds) {
        return apiRequest(`/api/owner/super-admins/${id}/templates`, {
          method: 'POST',
          body: JSON.stringify({ templateIds }),
        });
      },
      async assignTemplate(id, templateId) {
        return apiRequest(`/api/owner/super-admins/${id}/templates/${templateId}`, {
          method: 'POST',
        });
      },
      async extendValidity(id, days = 30) {
        return apiRequest(`/api/owner/super-admins/${id}/extend-validity`, {
          method: 'POST',
          body: JSON.stringify({ days }),
        });
      },
      async grantTrial(id, reason) {
        return apiRequest(`/api/owner/super-admins/${id}/grant-trial`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
      },
      async removeTemplate(id, templateId) {
        return apiRequest(`/api/owner/super-admins/${id}/templates/${templateId}`, {
          method: 'DELETE',
        });
      },
      async activity(id, { action, from, to, page = 0, size = 25 } = {}) {
        const params = new URLSearchParams();
        if (action) params.set('action', action);
        if (from) params.set('from', from);
        if (to) params.set('to', to);
        params.set('page', String(page));
        params.set('size', String(size));
        return apiRequest(`/api/owner/super-admins/${id}/activity?${params.toString()}`);
      },
      async seedActivity(id) {
        return apiRequest(`/api/owner/super-admins/${id}/seed-activity`, {
          method: 'POST',
        });
      },
    },
    admins: {
      async list({ search, superAdminId, plan, status, needsReassignment, backfilled, page = 0, size = 25 } = {}) {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (superAdminId) params.set('superAdminId', superAdminId);
        if (plan) params.set('plan', plan);
        if (status && status !== 'ALL') params.set('status', status);
        if (needsReassignment !== undefined && needsReassignment !== null && needsReassignment !== '') {
          params.set('needsReassignment', String(needsReassignment));
        }
        if (backfilled !== undefined && backfilled !== null && backfilled !== '') {
          params.set('backfilled', String(backfilled));
        }
        params.set('page', String(page));
        params.set('size', String(size));
        return apiRequest(`/api/owner/admins?${params.toString()}`);
      },
      async get(id) {
        return apiRequest(`/api/owner/admins/${id}`);
      },
      async update(id, payload) {
        return apiRequest(`/api/owner/admins/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      },
      async reassign(payload, stepUpToken) {
        return apiRequest('/api/owner/admins/reassign', {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(payload),
        });
      },
    },
    templates: {
      async list() {
        return apiRequest('/api/owner/templates');
      },
      async create(payload) {
        return apiRequest('/api/owner/templates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      },
      async update(id, payload) {
        return apiRequest(`/api/owner/templates/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      },
      async delete(id) {
        return apiRequest(`/api/owner/templates/${id}`, {
          method: 'DELETE',
        });
      },
      async remove(id) {
        return apiRequest(`/api/owner/templates/${id}`, {
          method: 'DELETE',
        });
      },
    },
    permissionMatrix: {
      async get() {
        return apiRequest('/api/owner/permission-matrix');
      },
      async updateTemplate(templateId, permissionCodes) {
        return apiRequest(`/api/owner/permission-matrix/${templateId}`, {
          method: 'PUT',
          body: JSON.stringify({ permissionCodes }),
        });
      },
      /** Saves the differences of one or more templates in one transaction. */
      async applyChanges(changes) {
        return apiRequest('/api/owner/permission-matrix', {
          method: 'PATCH',
          body: JSON.stringify({ changes }),
        });
      },
    },
    analytics: {
      async bySuperAdmin() {
        return apiRequest('/api/owner/analytics/by-super-admin');
      },
      bySuperAdminExportUrl(format = 'csv') {
        return `${API_BASE_URL}/api/owner/analytics/by-super-admin/export?format=${encodeURIComponent(format)}`;
      },
    },
    plans: {
      async list() {
        return apiRequest('/api/owner/plans');
      },
      async get(id) {
        return apiRequest(`/api/owner/plans/${id}`);
      },
      async versions(id) {
        return apiRequest(`/api/owner/plans/${id}/versions`);
      },
      async create(data) {
        return apiRequest('/api/owner/plans', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      },
      async update(id, data, stepUpToken) {
        const headers = stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {};
        return apiRequest(`/api/owner/plans/${id}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(data),
        });
      },
      async reorder(id, sortOrder) {
        return apiRequest(`/api/owner/plans/${id}/reorder`, {
          method: 'PUT',
          body: JSON.stringify({ sortOrder }),
        });
      },
      async archive(id) {
        return apiRequest(`/api/owner/plans/${id}`, {
          method: 'DELETE',
        });
      },
    },
    coupons: {
      async list() {
        return apiRequest('/api/owner/coupons');
      },
      async create(payload) {
        return apiRequest('/api/owner/coupons', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      },
      async update(id, payload) {
        return apiRequest(`/api/owner/coupons/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      },
      async pause(id) {
        return apiRequest(`/api/owner/coupons/${id}/pause`, {
          method: 'POST',
        });
      },
      async resume(id) {
        return apiRequest(`/api/owner/coupons/${id}/resume`, {
          method: 'POST',
        });
      },
      async redemptions(id) {
        const url = id ? `/api/owner/coupons/${id}/redemptions` : '/api/owner/coupons/redemptions';
        return apiRequest(url);
      },
    },
    announcements: {
      async list(pageOrOptions = 0, maybeSize = 20) {
        let page = 0;
        let size = 20;
        if (typeof pageOrOptions === 'object' && pageOrOptions !== null) {
          page = Number(pageOrOptions.page ?? 0) || 0;
          size = Number(pageOrOptions.size ?? 20) || 20;
        } else {
          page = Number(pageOrOptions) || 0;
          size = Number(maybeSize) || 20;
        }
        return apiRequest(`/api/super/announcements?page=${page}&size=${size}`);
      },
      async get(id) {
        return apiRequest(`/api/super/announcements/${id}`);
      },
      async previewAudience(data) {
        return apiRequest('/api/super/announcements/preview-audience', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      },
      async create(data) {
        return apiRequest('/api/super/announcements', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      },
      async update(id, data) {
        return apiRequest(`/api/super/announcements/${id}`, {
          method: 'PUT',
          body: JSON.stringify(data),
        });
      },
      async cancel(id) {
        return apiRequest(`/api/super/announcements/${id}/cancel`, { method: 'POST' });
      },
      async send(payloadOrId) {
        if (typeof payloadOrId === 'string') {
          return apiRequest(`/api/super/announcements/${payloadOrId}/send`, { method: 'POST' });
        }
        return apiRequest('/api/super/announcements', {
          method: 'POST',
          body: JSON.stringify(payloadOrId),
        });
      },
    },
    notifications: {
      async list({ unread, page = 0, size = 20 } = {}) {
        const params = new URLSearchParams({ page: String(page), size: String(size) });
        if (typeof unread === 'boolean') params.set('unread', String(unread));
        return apiRequest(`/api/owner/notifications?${params.toString()}`);
      },
      async unreadCount() {
        return apiRequest('/api/owner/notifications/unread-count');
      },
      async markRead(id) {
        return apiRequest(`/api/owner/notifications/${id}/read`, { method: 'POST' });
      },
      async markAllRead() {
        return apiRequest('/api/owner/notifications/read-all', { method: 'POST' });
      },
    },
    developerActivity(limit = 100) {
      return apiRequest(`/api/owner/developer-activity?limit=${limit}`);
    },
    oversight: {
      async audit({ actorLevel, actorId, action, result, page = 0, size = 25 } = {}) {
        const params = new URLSearchParams({ page: String(page), size: String(size) });
        if (actorLevel) params.set('actorLevel', String(actorLevel));
        if (actorId) params.set('actorId', actorId);
        if (action) params.set('action', action);
        if (result) params.set('result', result);
        return apiRequest(`/api/owner/oversight/audit?${params.toString()}`);
      },
      async developerActivity(limit = 50) {
        return apiRequest(`/api/owner/oversight/developer-activity?limit=${limit}`);
      },
      async notifications() {
        return apiRequest('/api/owner/oversight/notifications');
      },
      async markNotificationRead(id) {
        return apiRequest(`/api/owner/oversight/notifications/${id}/read`, { method: 'POST' });
      },
      async adminOwnership() {
        return apiRequest('/api/owner/oversight/admin-ownership');
      },
      async superAdminActivity() {
        return apiRequest('/api/owner/oversight/super-admin-activity');
      },
    },
    billing: {
      async getDashboard() {
        return apiRequest('/api/owner/platform-billing/dashboard');
      },
      invoices: {
        async list() {
          return apiRequest('/api/owner/platform-billing/invoices');
        },
        async get(id) {
          return apiRequest(`/api/owner/platform-billing/invoices/${id}`);
        },
        async downloadPdf(id) {
          return apiRequest(`/api/owner/platform-billing/invoices/${id}/pdf`, { responseType: 'blob' });
        },
        async export() {
          return apiRequest('/api/owner/platform-billing/invoices/export', { responseType: 'blob' });
        },
      },
      creditNotes: {
        async list() {
          return apiRequest('/api/owner/platform-billing/credit-notes');
        },
        async create(payload, stepUpToken, idempotencyKey) {
          return apiRequest('/api/owner/platform-billing/credit-notes', {
            method: 'POST',
            headers: {
              ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
              ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
            },
            body: JSON.stringify(payload),
          });
        },
        async downloadPdf(id) {
          return apiRequest(`/api/owner/platform-billing/credit-notes/${id}/pdf`, { responseType: 'blob' });
        },
      },
      payments: {
        async list({ status = 'ALL', page = 0, size = 20 } = {}) {
          const params = new URLSearchParams({ page: String(page), size: String(size) });
          if (status && status !== 'ALL') params.set('status', status);
          return apiRequest(`/api/owner/platform-billing/payments?${params.toString()}`);
        },
        async stats() {
          return apiRequest('/api/owner/platform-billing/dashboard');
        },
        async refund(id, { reason, amount }, stepUpToken, idempotencyKey) {
          return apiRequest(`/api/owner/platform-billing/payments/${id}/refund`, {
            method: 'POST',
            headers: {
              ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
              ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
            },
            body: JSON.stringify({ reason, amount }),
          });
        },
        async recordOffline(payload, stepUpToken, idempotencyKey) {
          return apiRequest('/api/owner/platform-billing/offline-payments', {
            method: 'POST',
            headers: {
              ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
              ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
            },
            body: JSON.stringify(payload),
          });
        },
        async verifyOffline(id, stepUpToken) {
          return apiRequest(`/api/owner/platform-billing/offline-payments/${id}/verify`, {
            method: 'POST',
            headers: {
              ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            },
          });
        },
      },
      settings: {
        async get() {
          return apiRequest('/api/owner/platform-billing/settings');
        },
        async update(payload, stepUpToken) {
          return apiRequest('/api/owner/platform-billing/settings', {
            method: 'PUT',
            headers: {
              ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            },
            body: JSON.stringify(payload),
          });
        },
      },
      organizations: {
        async getHistory(orgId) {
          return apiRequest(`/api/owner/platform-billing/organizations/${orgId}/history`);
        },
      },
    },
    menuCatalog: {
      async list() {
        return apiRequest('/api/owner/menu-catalog');
      },
      async create(payload) {
        return apiRequest('/api/owner/menu-catalog', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      },
      async update(key, payload) {
        return apiRequest(`/api/owner/menu-catalog/${encodeURIComponent(key)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      },
      async delete(key) {
        return apiRequest(`/api/owner/menu-catalog/${encodeURIComponent(key)}`, {
          method: 'DELETE',
        });
      },
      async reorder(items) {
        return apiRequest('/api/owner/menu-catalog/reorder', {
          method: 'PUT',
          body: JSON.stringify(items),
        });
      },
      async seed() {
        return apiRequest('/api/owner/menu-catalog/seed', {
          method: 'POST',
        });
      },
    },
    sidebarAccess: {
      async list(organizationId) {
        let url = '/api/owner/sidebar-access';
        if (organizationId) url += `?organizationId=${encodeURIComponent(organizationId)}`;
        return apiRequest(url);
      },
      async getByRole(role, organizationId) {
        let url = `/api/owner/sidebar-access/${encodeURIComponent(role)}`;
        if (organizationId) url += `?organizationId=${encodeURIComponent(organizationId)}`;
        return apiRequest(url);
      },
      async update(role, payload, organizationId) {
        let url = `/api/owner/sidebar-access/${encodeURIComponent(role)}`;
        if (organizationId) url += `?organizationId=${encodeURIComponent(organizationId)}`;
        return apiRequest(url, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      },
    },
    ipAllowlist: {
      async list() {
        return apiRequest('/api/owner/ip-allowlist');
      },
      async add(payload, stepUpToken) {
        return apiRequest('/api/owner/ip-allowlist', {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(payload),
        });
      },
      async remove(id, stepUpToken) {
        return apiRequest(`/api/owner/ip-allowlist/${id}`, {
          method: 'DELETE',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
        });
      },
    },
    settings: {
      async get() {
        return apiRequest('/api/owner/settings');
      },
      async updateGroup(group, updates, stepUpToken) {
        return apiRequest(`/api/owner/settings/${group}`, {
          method: 'PUT',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(updates),
        });
      },
      async testEmail(to) {
        return apiRequest('/api/owner/settings/email/test', {
          method: 'POST',
          body: JSON.stringify({ to }),
        });
      },
    },
  },

  superCoupons: {
    async list() {
      return apiRequest('/api/super/coupons');
    },
    async apply(payload) {
      return apiRequest('/api/super/coupons/apply', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  },

  // Role Hierarchy & Access Governance API (/api/hierarchy)
  hierarchy: {
    async capabilities() {
      return apiRequest('/api/hierarchy/capabilities');
    },
    async tree() {
      return apiRequest('/api/hierarchy/tree');
    },
    async accessibleFirms() {
      return apiRequest('/api/hierarchy/accessible-firms');
    },
    async firms({ scopeType = 'ALL', targetId } = {}) {
      const params = new URLSearchParams({ scopeType });
      if (targetId) params.set('targetId', targetId);
      return apiRequest(`/api/hierarchy/firms?${params.toString()}`);
    },
    /**
     * Combined business figures across the caller's hierarchy, computed and authorized by the backend:
     * Super Admin = every Admin they created and those Admins' Users; Admin = self + their Users; User = self.
     */
    async businessOverview({ from, to } = {}) {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const qs = params.toString();
      return apiRequest(`/api/hierarchy/business-overview${qs ? `?${qs}` : ''}`);
    },
    accounts: {
      async list({ accountType, status, search, page = 0, size = 25 } = {}) {
        const params = new URLSearchParams();
        if (accountType) params.set('accountType', accountType);
        if (status && status !== 'ALL') params.set('status', status);
        if (search) params.set('search', search);
        params.set('page', String(page));
        params.set('size', String(size));
        return apiRequest(`/api/hierarchy/accounts?${params.toString()}`);
      },
      async create(payload) {
        return apiRequest('/api/hierarchy/accounts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      },
      async suspend(id, reason, stepUpToken) {
        return apiRequest(`/api/hierarchy/accounts/${id}/suspend`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async activate(id, reason, stepUpToken) {
        return apiRequest(`/api/hierarchy/accounts/${id}/activate`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async resetPassword(id, reason, stepUpToken) {
        return apiRequest(`/api/hierarchy/accounts/${id}/reset-password`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async remove(id, reason, stepUpToken) {
        return apiRequest(`/api/hierarchy/accounts/${id}`, {
          method: 'DELETE',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ reason }),
        });
      },
      async updatePermissions(id, payload, stepUpToken) {
        return apiRequest(`/api/hierarchy/accounts/${id}/permissions`, {
          method: 'PUT',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(payload),
        });
      },
    },
    admins: {
      async reassign(adminId, payload, stepUpToken) {
        return apiRequest(`/api/hierarchy/admins/${adminId}/reassign`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(payload),
        });
      },
    },
    auditLogs: {
      async list({ orgId, actorId, actorType, module, action, result, before, q, limit = 50 } = {}) {
        const params = new URLSearchParams();
        if (orgId) params.set('orgId', orgId);
        if (actorId) params.set('actorId', actorId);
        if (actorType) params.set('actorType', actorType);
        if (module) params.set('module', module);
        if (action) params.set('action', action);
        if (result) params.set('result', result);
        if (before) params.set('before', before);
        if (q) params.set('q', q);
        params.set('limit', String(limit));
        return apiRequest(`/api/hierarchy/audit-logs?${params.toString()}`);
      },
    },
    viewAs: {
      async start(payload, stepUpToken) {
        const res = await apiRequest('/api/hierarchy/view-as/start', {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(payload),
        });
        if (res?.sessionId) {
          authStore.setViewAsSessionId(res.sessionId);
        }
        return res;
      },
      async stop(sessionId) {
        const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
        try {
          return await apiRequest(`/api/hierarchy/view-as/stop${query}`, { method: 'POST' });
        } finally {
          authStore.setViewAsSessionId(null);
        }
      },
      async active() {
        return apiRequest('/api/hierarchy/view-as/active');
      },
    },
  },

  // Super Admin API (/api/super)
  super: {
    admins: {
      async list({ status, search, page = 0, size = 25 } = {}) {
        const params = new URLSearchParams();
        if (status && status !== 'ALL') params.set('status', status);
        if (search) params.set('search', search);
        params.set('page', String(page));
        params.set('size', String(size));
        return apiRequest(`/api/super/admins?${params.toString()}`);
      },
      async create(data) {
        return apiRequest('/api/super/admins', { method: 'POST', body: JSON.stringify(data) });
      },
      async get(orgId) {
        return apiRequest(`/api/super/admins/${orgId}`);
      },
      async update(orgId, data) {
        return apiRequest(`/api/super/admins/${orgId}`, { method: 'PUT', body: JSON.stringify(data) });
      },
      async suspend(orgId, reason) {
        return apiRequest(`/api/super/admins/${orgId}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) });
      },
      async activate(orgId) {
        return apiRequest(`/api/super/admins/${orgId}/activate`, { method: 'POST' });
      },
      async resetAccess(orgId) {
        return apiRequest(`/api/super/admins/${orgId}/reset-access`, { method: 'POST' });
      },
      async extendValidity(orgId, validUntil) {
        return apiRequest(`/api/super/admins/${orgId}/extend-validity`, { method: 'POST', body: JSON.stringify({ validUntil }) });
      },
      async delete(orgId, confirmationOrgName, stepUpToken) {
        return apiRequest(`/api/super/admins/${orgId}`, {
          method: 'DELETE',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify({ confirmationOrgName }),
        });
      },
      // Read-only: the menus Admins see come from the global Sidebar Access Control configuration.
      async getMenuAccess(orgId) {
        return apiRequest(`/api/super/admins/${orgId}/menu-access`);
      },
      async getSummary(orgId) {
        return apiRequest(`/api/super/admins/${orgId}/summary`);
      },
      async getUsers(orgId, { page = 0, size = 25 } = {}) {
        return apiRequest(`/api/super/admins/${orgId}/users?page=${page}&size=${size}`);
      },
      async createUser(orgId, data) {
        return apiRequest(`/api/super/admins/${orgId}/users`, { method: 'POST', body: JSON.stringify(data) });
      },
      async assignUserFirms(orgId, userId, firmIds) {
        return apiRequest(`/api/super/admins/${orgId}/users/${userId}/firms`, {
          method: 'PUT',
          body: JSON.stringify({ firmIds }),
        });
      },
      async getFirms(orgId) {
        return apiRequest(`/api/super/admins/${orgId}/firms`);
      },
      async createFirm(orgId, data) {
        return apiRequest(`/api/super/admins/${orgId}/firms`, { method: 'POST', body: JSON.stringify(data) });
      },
      async getActivity(orgId, { limit = 50 } = {}) {
        return apiRequest(`/api/super/admins/${orgId}/activity?limit=${limit}`);
      },
    },
    dashboard: {
      async get() {
        return apiRequest('/api/super/dashboard');
      },
      async getTrend({ metric = 'sales', days = 30 } = {}) {
        return apiRequest(`/api/super/dashboard/trend?metric=${metric}&days=${days}`);
      },
      async getTopAdmins() {
        return apiRequest('/api/super/dashboard/top-admins');
      },
      async getExpiring() {
        return apiRequest('/api/super/dashboard/expiring');
      },
    },
    dataExplorer: {
      async querySales(queryParams = {}) {
        const params = new URLSearchParams();
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '') params.set(k, String(v));
        });
        return apiRequest(`/api/super/data-explorer/sales?${params.toString()}`);
      },
      async queryParties(queryParams = {}) {
        const params = new URLSearchParams();
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '') params.set(k, String(v));
        });
        return apiRequest(`/api/super/data-explorer/parties?${params.toString()}`);
      },
      async queryItems(queryParams = {}) {
        const params = new URLSearchParams();
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '') params.set(k, String(v));
        });
        return apiRequest(`/api/super/data-explorer/items?${params.toString()}`);
      },
    },
    exportJobs: {
      async startAuditExport(queryParams = {}, stepUpToken, options = {}) {
        const params = new URLSearchParams();
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '') params.set(k, String(v));
        });
        return apiRequest(`/api/super/export-jobs/audit-logs?${params.toString()}`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          ...options,
        });
      },
      async getStatus(jobId, options = {}) {
        return apiRequest(`/api/super/export-jobs/audit-logs/${jobId}`, options);
      },
      async cancelAudit(jobId, reason = 'Cancelled by user', options = {}) {
        return apiRequest(`/api/super/export-jobs/audit-logs/${jobId}/cancel`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
          ...options,
        });
      },
      getDownloadUrl(jobId) {
        return `/api/super/export-jobs/audit-logs/${jobId}/download`;
      },
    },
    menuTemplates: {
      async list() {
        return [];
      },
    },
    users: {
      async list({ search, accountType, orgId, page = 0, size = 25 } = {}) {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (accountType) params.set('accountType', accountType);
        if (orgId) params.set('orgId', orgId);
        params.set('page', String(page));
        params.set('size', String(size));
        return apiRequest(`/api/super/users?${params.toString()}`);
      },
      async updateLastLogin(id, lastLoginAt) {
        return apiRequest(`/api/super/users/${id}/last-login`, {
          method: 'PUT',
          body: JSON.stringify({ lastLoginAt }),
        });
      },
    },
    auditLogs: {
      async list(queryParams = {}) {
        const params = new URLSearchParams();
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '') params.set(k, String(v));
        });
        const res = await apiRequest(`/api/super/audit-logs?${params.toString()}`);
        const items = res?.items || res?.logs || res?.content || [];
        return {
          ...res,
          items,
          logs: items,
          content: items,
          nextCursor: res?.nextCursor || res?.nextBefore || null,
          nextBefore: res?.nextBefore || res?.nextCursor || null,
        };
      },
      async export(stepUpToken) {
        return apiRequest('/api/super/audit-logs/export', {
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
        });
      },
    },
    settings: {
      async get() {
        return apiRequest('/api/super/settings');
      },
      async updateGroup(group, updates, stepUpToken) {
        return apiRequest(`/api/super/settings/${group}`, {
          method: 'PUT',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          body: JSON.stringify(updates),
        });
      },
      async testEmail(to) {
        return apiRequest('/api/super/settings/email/test', {
          method: 'POST',
          body: JSON.stringify({ to }),
        });
      },
    },
    account: {
      subscription: {
        async get() {
          return apiRequest('/api/super/account/subscription');
        },
        async downloadBillPdf() {
          return apiRequest('/api/super/account/bill/pdf', { responseType: 'blob' });
        },
        async subscribe(data) {
          return apiRequest('/api/super/account/subscribe', {
            method: 'POST',
            body: JSON.stringify(data),
          });
        },
        async renew(data) {
          return apiRequest('/api/super/account/renew', {
            method: 'POST',
            body: JSON.stringify(data),
          });
        },
      },
      async get() {
        return apiRequest('/api/super/account');
      },
      async update(updates) {
        return apiRequest('/api/super/account', {
          method: 'PUT',
          body: JSON.stringify(updates),
        });
      },
    },
    announcements: {
      async list(pageOrOptions = 0, maybeSize = 20) {
        let page = 0;
        let size = 20;
        if (typeof pageOrOptions === 'object' && pageOrOptions !== null) {
          page = Number(pageOrOptions.page ?? 0) || 0;
          size = Number(pageOrOptions.size ?? 20) || 20;
        } else {
          page = Number(pageOrOptions) || 0;
          size = Number(maybeSize) || 20;
        }
        return apiRequest(`/api/super/announcements?page=${page}&size=${size}`);
      },
      async get(id) {
        return apiRequest(`/api/super/announcements/${id}`);
      },
      async previewAudience(data) {
        return apiRequest('/api/super/announcements/preview-audience', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      },
      async create(data) {
        return apiRequest('/api/super/announcements', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      },
      async update(id, data) {
        return apiRequest(`/api/super/announcements/${id}`, {
          method: 'PUT',
          body: JSON.stringify(data),
        });
      },
      async send(id) {
        return apiRequest(`/api/super/announcements/${id}/send`, { method: 'POST' });
      },
      async cancel(id) {
        return apiRequest(`/api/super/announcements/${id}/cancel`, { method: 'POST' });
      },
    },
    templates: {
      async list() {
        return apiRequest('/api/super/notification-templates');
      },
      async get(key) {
        return apiRequest(`/api/super/notification-templates/${key}`);
      },
      async create(data) {
        return apiRequest('/api/super/notification-templates', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      },
      async update(key, data) {
        return apiRequest(`/api/super/notification-templates/${key}`, {
          method: 'PUT',
          body: JSON.stringify(data),
        });
      },
      async reset(key) {
        return apiRequest(`/api/super/notification-templates/${key}/reset`, {
          method: 'POST',
        });
      },
    },
    emailOutbox: {
      async list({ status, page = 0, size = 20 } = {}) {
        const params = new URLSearchParams();
        if (status && status !== 'ALL') params.set('status', status);
        params.set('page', String(page));
        params.set('size', String(size));
        return apiRequest(`/api/super/email-outbox?${params.toString()}`);
      },
      async retry(id) {
        return apiRequest(`/api/super/email-outbox/${id}/retry`, { method: 'POST' });
      },
      async retryAll() {
        return apiRequest('/api/super/email-outbox/retry-all', { method: 'POST' });
      },
    },
    reminders: {
      async dryRun() {
        return apiRequest('/api/super/reminders/dry-run', { method: 'POST' });
      },
    },
    tickets: {
      async list(queryParams = {}) {
        const params = new URLSearchParams();
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '' && v !== 'ALL') params.set(k, String(v));
        });
        const qs = params.toString() ? `?${params.toString()}` : '';
        return apiRequest(`/api/super/tickets${qs}`);
      },
      async stats() {
        return apiRequest('/api/super/tickets/stats');
      },
      async get(id) {
        return apiRequest(`/api/super/tickets/${id}`);
      },
      async update(id, data) {
        return apiRequest(`/api/super/tickets/${id}`, {
          method: 'PUT',
          body: JSON.stringify(data),
        });
      },
      async assignMe(id) {
        return apiRequest(`/api/super/tickets/${id}/assign-me`, {
          method: 'POST',
        });
      },
      async addMessage(id, formDataOrPayload) {
        const isFormData = typeof FormData !== 'undefined' && formDataOrPayload instanceof FormData;
        return apiRequest(`/api/super/tickets/${id}/messages`, {
          method: 'POST',
          body: isFormData ? formDataOrPayload : JSON.stringify(formDataOrPayload),
        });
      },
      async downloadAttachment(ticketId, attachmentId) {
        return apiRequest(`/api/super/tickets/attachments/${attachmentId}`, {
          responseType: 'blob',
        });
      },
      async unsuspend(id, reason) {
        return apiRequest(`/api/super/tickets/${id}/unsuspend`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
      },
    },
    analytics: {
      async getSummary() {
        return apiRequest('/api/super/analytics/summary');
      },
      async getReport(report, queryParams = {}) {
        const params = new URLSearchParams();
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '') params.set(k, String(v));
        });
        const qs = params.toString() ? `?${params.toString()}` : '';
        return apiRequest(`/api/super/analytics/${report}${qs}`);
      },
      async exportReport(report, format = 'csv', queryParams = {}) {
        const params = new URLSearchParams({ format });
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '') params.set(k, String(v));
        });
        return apiRequest(`/api/super/analytics/${report}/export?${params.toString()}`, {
          responseType: 'blob',
        });
      },
    },
    system: {
      async getHealth() {
        const user = authStore?.getUser?.();
        const accType = user?.accountType || authStore?.getAccountType?.();
        const isSuperAdmin = accType === 'SUPER_ADMIN' || authStore?.isSuperAdmin?.();
        return apiRequest(isSuperAdmin ? '/api/super/system/health/summary' : '/api/super/system/health');
      },
      async getMetrics() {
        const user = authStore?.getUser?.();
        const accType = user?.accountType || authStore?.getAccountType?.();
        if (accType === 'SUPER_ADMIN' || authStore?.isSuperAdmin?.()) {
          return { uptime: 'Operational', cpu: 'Normal', memory: 'Normal', status: 'UP' };
        }
        return apiRequest('/api/super/system/metrics');
      },
      async getJobs() {
        const user = authStore?.getUser?.();
        const accType = user?.accountType || authStore?.getAccountType?.();
        if (accType === 'SUPER_ADMIN' || authStore?.isSuperAdmin?.()) {
          return [];
        }
        return apiRequest('/api/super/system/jobs');
      },
    },
    backups: {
      async list() {
        return apiRequest('/api/super/backups');
      },
      async run(stepUpToken) {
        return apiRequest('/api/super/backups/run', {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
        });
      },
      async download(id) {
        const token = authStore.getToken();
        const res = await fetch(`/api/super/backups/${id}/download`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
        const blob = await res.blob();
        const disposition = res.headers.get('content-disposition');
        let filename = `taxzilla_backup_${id}.dump`;
        if (disposition && disposition.includes('filename=')) {
          filename = disposition.split('filename=')[1].replace(/["']/g, '').trim();
        }
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      },
      async delete(id) {
        return apiRequest(`/api/super/backups/${id}`, { method: 'DELETE' });
      },
    },
    export: {
      async request(orgId, stepUpToken, options = {}) {
        return apiRequest(`/api/super/admins/${orgId}/export`, {
          method: 'POST',
          headers: stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {},
          ...options,
        });
      },
      async getStatus(jobId, options = {}) {
        return apiRequest(`/api/super/export-jobs/${jobId}`, options);
      },
      async cancel(jobId, reason = 'Cancelled by user', options = {}) {
        return apiRequest(`/api/super/export-jobs/${jobId}/cancel`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
          ...options,
        });
      },
      async download(jobId, token, options = {}) {
        return apiRequest(`/api/super/export-jobs/${jobId}/download?token=${encodeURIComponent(token)}`, {
          responseType: 'blob',
          ...options,
        });
      },
    },
    help: {
      async listArticles(queryParams = {}) {
        const params = new URLSearchParams();
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '' && v !== 'ALL') params.set(k, String(v));
        });
        const qs = params.toString() ? `?${params.toString()}` : '';
        return apiRequest(`/api/super/help/articles${qs}`);
      },
      async searchPaged(queryParams = {}) {
        const params = new URLSearchParams();
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '' && v !== 'ALL') params.set(k, String(v));
        });
        const qs = params.toString() ? `?${params.toString()}` : '';
        return apiRequest(`/api/super/help/articles/search${qs}`);
      },
      async getDashboard() {
        return apiRequest('/api/super/help/dashboard');
      },
      async getArticle(slug) {
        return apiRequest(`/api/super/help/articles/${slug}`);
      },
      async recordView(slug) {
        return apiRequest(`/api/super/help/articles/${slug}/view`, {
          method: 'POST',
        });
      },
      async createArticle(data) {
        return apiRequest('/api/super/help/articles', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      },
      async updateArticle(slug, data) {
        return apiRequest(`/api/super/help/articles/${slug}`, {
          method: 'PUT',
          body: JSON.stringify(data),
        });
      },
      async changeStatus(slug, status, changeSummary) {
        return apiRequest(`/api/super/help/articles/${slug}/status`, {
          method: 'POST',
          body: JSON.stringify({ status, changeSummary }),
        });
      },
      async duplicateArticle(slug) {
        return apiRequest(`/api/super/help/articles/${slug}/duplicate`, {
          method: 'POST',
        });
      },
      async getVersions(slug) {
        return apiRequest(`/api/super/help/articles/${slug}/versions`);
      },
      async restoreVersion(slug, versionNumber) {
        return apiRequest(`/api/super/help/articles/${slug}/versions/${versionNumber}/restore`, {
          method: 'POST',
        });
      },
      async deleteArticle(slug) {
        return apiRequest(`/api/super/help/articles/${slug}`, {
          method: 'DELETE',
        });
      },
    },
    billing: {
      plans: {
        async list() {
          return apiRequest('/api/super/plans');
        },
        async get(id) {
          return apiRequest(`/api/super/plans/${id}`);
        },
        async assign(data) {
          return apiRequest('/api/super/plans/assign', { method: 'POST', body: JSON.stringify(data) });
        },
        async create(data) {
          return apiRequest('/api/super/plans', { method: 'POST', body: JSON.stringify(data) });
        },
        async update(id, data) {
          return apiRequest(`/api/super/plans/${id}`, { method: 'PUT', body: JSON.stringify(data) });
        },
        async archive(id) {
          return apiRequest(`/api/super/plans/${id}`, { method: 'DELETE' });
        },
      },
      payments: {
        async list({ status, page = 0, size = 20 } = {}) {
          const params = new URLSearchParams();
          if (status && status !== 'ALL') params.set('status', status);
          params.set('page', String(page));
          params.set('size', String(size));
          return apiRequest(`/api/super/payments?${params.toString()}`);
        },
        async stats() {
          return apiRequest('/api/super/payments/stats');
        },
        async getOrgPayments(orgId) {
          return apiRequest(`/api/super/admins/${orgId}/payments`);
        },
        async verify(id) {
          return apiRequest(`/api/super/payments/${id}/verify`, { method: 'POST' });
        },
        async recordOffline(payload, stepUpToken, idempotencyKey) {
          const headers = {};
          if (stepUpToken) headers['X-Step-Up-Token'] = stepUpToken;
          if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
          const normalized = {
            ...payload,
            orgId: payload.orgId || payload.organizationId,
            cycle: payload.cycle || payload.billingCycle,
            method: payload.method || payload.paymentMethod,
            bankReference: payload.bankReference || payload.paymentReference,
          };
          if (!normalized.planId) delete normalized.planId;
          if (!normalized.planVersionId) delete normalized.planVersionId;
          return apiRequest('/api/super/payments/offline', {
            method: 'POST',
            headers,
            body: JSON.stringify(normalized),
          });
        },
        async refund(id, payload, stepUpToken, idempotencyKey) {
          const headers = {};
          if (stepUpToken) headers['X-Step-Up-Token'] = stepUpToken;
          if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
          return apiRequest(`/api/super/payments/${id}/refund`, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
          });
        },
      },
      invoices: {
        async list() {
          return apiRequest('/api/super/invoices');
        },
        async downloadPdf(id) {
          return apiRequest(`/api/super/invoices/${id}/pdf`, { responseType: 'blob' });
        },
      },
      creditNotes: {
        async list() {
          return apiRequest('/api/super/credit-notes');
        },
        async downloadPdf(id) {
          return apiRequest(`/api/super/credit-notes/${id}/pdf`, { responseType: 'blob' });
        },
      },
      subscriptions: {
        async get(orgId) {
          return apiRequest(`/api/super/subscriptions/${orgId}`);
        },
        async extendValidity(orgId, days) {
          return apiRequest(`/api/super/subscriptions/${orgId}/extend-validity`, {
            method: 'POST',
            body: JSON.stringify({ days }),
          });
        },
      },
    },
  },

  // Organization Space Management API (/api/org)
  org: {
    users: {
      async get(id) {
        return apiRequest(`/api/org/users/${id}`);
      },
      /** Users of the caller's organization; optional search (name / e-mail / phone), status and firm filters. */
      async list({ page = 0, size = 25, q, status, firmId } = {}) {
        const params = new URLSearchParams({ page: String(page), size: String(size) });
        if (q && q.trim()) params.set('q', q.trim());
        if (status && status !== 'ALL') params.set('status', status);
        if (firmId) params.set('firmId', firmId);
        return apiRequest(`/api/org/users?${params.toString()}`);
      },
      async create(data) {
        return apiRequest('/api/org/users', { method: 'POST', body: JSON.stringify(data) });
      },
      async update(id, data) {
        return apiRequest(`/api/org/users/${id}`, { method: 'PUT', body: JSON.stringify(data) });
      },
      async suspend(id) {
        return apiRequest(`/api/org/users/${id}/suspend`, { method: 'POST' });
      },
      async activate(id) {
        return apiRequest(`/api/org/users/${id}/activate`, { method: 'POST' });
      },
      async resetAccess(id) {
        return apiRequest(`/api/org/users/${id}/reset-access`, { method: 'POST' });
      },
      async delete(id) {
        return apiRequest(`/api/org/users/${id}`, { method: 'DELETE' });
      },
    },
    firms: {
      async list() {
        return apiRequest('/api/org/firms');
      },
      async create(data) {
        return apiRequest('/api/org/firms', { method: 'POST', body: JSON.stringify(data) });
      },
      async update(id, data) {
        return apiRequest(`/api/org/firms/${id}`, { method: 'PUT', body: JSON.stringify(data) });
      },
      async deactivate(id) {
        return apiRequest(`/api/org/firms/${id}/deactivate`, { method: 'POST' });
      },
      async activate(id) {
        return apiRequest(`/api/org/firms/${id}/activate`, { method: 'POST' });
      },
    },
    /** Modules and actions an Admin can grant to a User in each firm. */
    permissionCatalog: {
      async get() {
        return apiRequest('/api/org/permission-catalog');
      },
    },
    auditLogs: {
      async list(queryParams = {}) {
        const params = new URLSearchParams();
        Object.entries(queryParams).forEach(([k, v]) => {
          if (v != null && v !== '') params.set(k, String(v));
        });
        const res = await apiRequest(`/api/org/audit-logs?${params.toString()}`);
        const items = res?.items || res?.logs || res?.content || [];
        return {
          ...res,
          items,
          logs: items,
          content: items,
          nextCursor: res?.nextCursor || res?.nextBefore || null,
          nextBefore: res?.nextBefore || res?.nextCursor || null,
        };
      },
    },
    menuCatalog: {
      async get() {
        return apiRequest('/api/org/menu-catalog');
      },
    },
  },

  // In-app Notifications
  notifications: {
    async get() {
      return apiRequest('/api/notifications');
    },
    async markAllAsRead() {
      return apiRequest('/api/notifications/read-all', { method: 'POST' });
    },
  },

  // Public Platform Status & Health
  public: {
    async getPlatformStatus() {
      if (typeof window !== 'undefined' && window._taxzilla_platform_status_cache) {
        const cached = window._taxzilla_platform_status_cache;
        if (Date.now() < cached.expiresAt) {
          return cached.data;
        }
      }
      try {
        const res = await apiRequest('/api/public/platform-status');
        if (typeof window !== 'undefined' && res) {
          window._taxzilla_platform_status_cache = {
            data: res,
            expiresAt: Date.now() + 60_000,
          };
        }
        return res;
      } catch (err) {
        if (typeof window !== 'undefined' && window._taxzilla_platform_status_cache?.data) {
          return window._taxzilla_platform_status_cache.data;
        }
        throw err;
      }
    },
    async health() {
      return apiRequest('/api/public/health');
    },
  },

  // Authenticated User Announcements
  announcements: {
    async getActive() {
      return apiRequest('/api/announcements/active');
    },
    async dismiss(id) {
      return apiRequest(`/api/announcements/${id}/dismiss`, { method: 'POST' });
    },
  },

  // Hierarchical support desk (/api/v1/.../support): User -> Admin -> Super Admin -> Owner -> Developer on one ticket.
  // `panel` is 'admin' | 'super-admin' | 'owner' | 'developer'; requester calls use /api/v1/support.
  supportDesk: {
    _query(params = {}) {
      const q = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '' && v !== false) q.set(k, String(v));
      });
      const s = q.toString();
      return s ? `?${s}` : '';
    },
    categories() {
      return apiRequest('/api/v1/support/categories');
    },
    create({ category, subject, description, priority, files = [] }) {
      if (files.length) {
        const fd = new FormData();
        fd.append('category', category);
        fd.append('subject', subject);
        fd.append('description', description);
        if (priority) fd.append('priority', priority);
        files.forEach((f) => fd.append('attachments', f));
        return apiRequest('/api/v1/support/requests', { method: 'POST', body: fd });
      }
      return apiRequest('/api/v1/support/requests', {
        method: 'POST',
        body: JSON.stringify({ category, subject, description, priority }),
      });
    },
    my(params = {}) {
      return apiRequest(`/api/v1/support/requests/my${this._query(params)}`);
    },
    queue(panel, params = {}) {
      return apiRequest(`/api/v1/${panel}/support/requests${this._query(params)}`);
    },
    get(id, panel) {
      return panel === 'developer'
        ? apiRequest(`/api/v1/developer/support/requests/${id}`)
        : apiRequest(`/api/v1/support/requests/${id}`);
    },
    reply(id, { message, internal = false, developerNote = false, files = [] }, panel) {
      if (files.length) {
        const fd = new FormData();
        fd.append('message', message);
        if (internal) fd.append('internal', 'true');
        if (developerNote) fd.append('developerNote', 'true');
        files.forEach((f) => fd.append('attachments', f));
        return apiRequest(`/api/v1/support/requests/${id}/reply`, { method: 'POST', body: fd });
      }
      const base = panel && panel !== 'requester' ? `/api/v1/${panel}/support` : '/api/v1/support';
      return apiRequest(`${base}/requests/${id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ message, internal, developerNote }),
      });
    },
    attach(id, files, note) {
      const fd = new FormData();
      files.forEach((f) => fd.append('attachments', f));
      if (note) fd.append('note', note);
      return apiRequest(`/api/v1/support/requests/${id}/attachments`, { method: 'POST', body: fd });
    },
    downloadAttachment(url) {
      return apiRequest(url, { responseType: 'blob' });
    },
    assignees(id) {
      return apiRequest(`/api/v1/support/requests/${id}/assignees`);
    },
    assign(panel, id, assigneeUserId, reason) {
      return apiRequest(`/api/v1/${panel}/support/requests/${id}/assign`, {
        method: 'POST',
        body: JSON.stringify({ assigneeUserId: assigneeUserId || null, reason: reason || null }),
      });
    },
    escalate(panel, id, reason) {
      return apiRequest(`/api/v1/${panel}/support/requests/${id}/escalate`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
    },
    updateStatus(panel, id, { status, priority, note }) {
      return apiRequest(`/api/v1/${panel}/support/requests/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: status || null, priority: priority || null, note: note || null }),
      });
    },
    approve(id, note) {
      return apiRequest(`/api/v1/owner/support/requests/${id}/approve`, { method: 'POST', body: JSON.stringify({ note: note || null }) });
    },
    reject(id, note) {
      return apiRequest(`/api/v1/owner/support/requests/${id}/reject`, { method: 'POST', body: JSON.stringify({ note }) });
    },
    reopen(panel, id, note) {
      const base = panel && panel !== 'requester' ? `/api/v1/${panel}/support` : '/api/v1/support';
      return apiRequest(`${base}/requests/${id}/reopen`, { method: 'POST', body: JSON.stringify({ note: note || null }) });
    },
    analytics() {
      return apiRequest('/api/v1/developer/support/analytics');
    },
    auditLogs(params = {}) {
      return apiRequest(`/api/v1/developer/support/audit-logs${this._query(params)}`);
    },
  },

  // Support Tickets API (/api/support)
  support: {
    tickets: {
      async list() {
        return apiRequest('/api/support/tickets');
      },
      async get(id) {
        return apiRequest(`/api/support/tickets/${id}`);
      },
      async create(formData) {
        return apiRequest('/api/support/tickets', {
          method: 'POST',
          body: formData,
        });
      },
      async addMessage(id, formData) {
        return apiRequest(`/api/support/tickets/${id}/messages`, {
          method: 'POST',
          body: formData,
        });
      },
      async downloadAttachment(ticketId, attachmentId) {
        return apiRequest(`/api/support/tickets/attachments/${attachmentId}`, {
          responseType: 'blob',
        });
      },
    },
    suspended: {
      getToken() {
        try {
          return sessionStorage.getItem('taxzilla_suspended_support_token') || '';
        } catch {
          return '';
        }
      },
      setToken(token) {
        try {
          if (token) sessionStorage.setItem('taxzilla_suspended_support_token', token);
        } catch {}
      },
      clearToken() {
        try {
          sessionStorage.removeItem('taxzilla_suspended_support_token');
        } catch {}
      },
      async requestOtp(email) {
        return apiRequest('/auth/suspended-support/request-otp', {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({ email }),
        });
      },
      async verifyOtp(email, otp) {
        const res = await apiRequest('/auth/suspended-support/verify-otp', {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({ email, otp }),
        });
        if (res?.supportToken) {
          this.setToken(res.supportToken);
        }
        return res;
      },
      _headers(extra = {}) {
        const token = this.getToken();
        return {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...extra,
        };
      },
      async accountInfo() {
        return apiRequest('/api/support/suspended/account-info', {
          skipAuth: true,
          headers: this._headers(),
        });
      },
      async list() {
        return apiRequest('/api/support/suspended/tickets', {
          skipAuth: true,
          headers: this._headers(),
        });
      },
      async create(formData) {
        return apiRequest('/api/support/suspended/tickets', {
          method: 'POST',
          skipAuth: true,
          headers: this._headers(),
          body: formData,
        });
      },
      async get(id) {
        return apiRequest(`/api/support/suspended/tickets/${id}`, {
          skipAuth: true,
          headers: this._headers(),
        });
      },
      async addMessage(id, formData) {
        return apiRequest(`/api/support/suspended/tickets/${id}/messages`, {
          method: 'POST',
          skipAuth: true,
          headers: this._headers(),
          body: formData,
        });
      },
      async downloadAttachment(attachmentId) {
        return apiRequest(`/api/support/suspended/attachments/${attachmentId}`, {
          skipAuth: true,
          headers: this._headers(),
          responseType: 'blob',
        });
      },
    },
  },

  // Platform Billing API for Tenants / Admins (/api/billing)
  billing: {
    async getPlans() {
      return apiRequest('/api/billing/plans');
    },
    async validateCoupon({ code, planId, cycle }) {
      return apiRequest('/api/billing/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code, planId, cycle }),
      });
    },
    async checkout(data) {
      return apiRequest('/api/billing/checkout', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async getPaymentStatus(paymentId) {
      return apiRequest(`/api/billing/payments/${paymentId}/status`);
    },
    async getSubscription() {
      return apiRequest('/api/billing/subscription');
    },
    async getInvoices() {
      return apiRequest('/api/billing/invoices');
    },
    async downloadInvoicePdf(invoiceId) {
      return apiRequest(`/api/billing/invoices/${invoiceId}/pdf`, { responseType: 'blob' });
    },
  },

  adminReports: {
    async list(params = {}) {
      const qs = new URLSearchParams();
      if (params.status) qs.append('status', params.status);
      if (params.category) qs.append('category', params.category);
      if (params.priority) qs.append('priority', params.priority);
      if (params.search) qs.append('search', params.search);
      if (params.page !== undefined) qs.append('page', params.page);
      if (params.size) qs.append('size', params.size);
      const q = qs.toString();
      return apiRequest(`/api/admin/reports${q ? `?${q}` : ''}`);
    },
    async getById(id) {
      return apiRequest(`/api/admin/reports/${id}`);
    },
    async updateStatus(id, { status, remarks }) {
      return apiRequest(`/api/admin/reports/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status, remarks }),
      });
    },
    async addResponse(id, { message, isInternalNote = false }) {
      return apiRequest(`/api/admin/reports/${id}/response`, {
        method: 'POST',
        body: JSON.stringify({ message, isInternalNote }),
      });
    },
    async submitEscalation(data, files = []) {
      if (files && files.length > 0) {
        const formData = new FormData();
        formData.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }));
        files.forEach((f) => formData.append('files', f));
        return apiRequest('/api/admin/reports', { method: 'POST', body: formData });
      }
      return apiRequest('/api/admin/reports', { method: 'POST', body: JSON.stringify(data) });
    },
    async myEscalations(params = {}) {
      const qs = new URLSearchParams();
      if (params.status) qs.append('status', params.status);
      if (params.page !== undefined) qs.append('page', params.page);
      if (params.size) qs.append('size', params.size);
      const q = qs.toString();
      return apiRequest(`/api/admin/reports/my-escalations${q ? `?${q}` : ''}`);
    },
  },

  superAdminReports: {
    async list(params = {}) {
      const qs = new URLSearchParams();
      if (params.organizationId) qs.append('organizationId', params.organizationId);
      if (params.status) qs.append('status', params.status);
      if (params.category) qs.append('category', params.category);
      if (params.priority) qs.append('priority', params.priority);
      if (params.search) qs.append('search', params.search);
      if (params.page !== undefined) qs.append('page', params.page);
      if (params.size) qs.append('size', params.size);
      const q = qs.toString();
      return apiRequest(`/api/super-admin/reports${q ? `?${q}` : ''}`);
    },
    async getById(id) {
      return apiRequest(`/api/super-admin/reports/${id}`);
    },
    async updateStatus(id, { status, remarks }) {
      return apiRequest(`/api/super-admin/reports/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status, remarks }),
      });
    },
    async addResponse(id, { message }) {
      return apiRequest(`/api/super-admin/reports/${id}/response`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
    },
  },

  sessions: {
    async list() {
      return apiRequest('/api/me/sessions');
    },
    async revoke(id) {
      return apiRequest(`/api/me/sessions/${id}`, { method: 'DELETE' });
    },
    async revokeOthers() {
      return apiRequest('/api/me/sessions/revoke-others', { method: 'POST' });
    },
  },

  sync: {
    async getOverview() {
      return apiRequest('/api/sync/overview');
    },
    async trigger() {
      return apiRequest('/api/sync/trigger', { method: 'POST' });
    },
    async getStaff() {
      return apiRequest('/api/sync/staff');
    },
    async addStaff(data) {
      return apiRequest('/api/sync/staff', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async updateStaff(id, data) {
      return apiRequest(`/api/sync/staff/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async toggleStaffStatus(id, status) {
      return apiRequest(`/api/sync/staff/${id}/status`, {
        method: 'POST',
        body: JSON.stringify(status ? { status } : {}),
      });
    },
    async deleteStaff(id) {
      return apiRequest(`/api/sync/staff/${id}`, {
        method: 'DELETE',
      });
    },
    async getHistory() {
      return apiRequest('/api/sync/history');
    },
    async getSettings() {
      return apiRequest('/api/sync/settings');
    },
    async updateSettings(data) {
      return apiRequest('/api/sync/settings', {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async pairDevice() {
      return apiRequest('/api/sync/devices/pair', {
        method: 'POST',
      });
    },
  },

  subscriptions: {
    async listPlans() {
      return apiRequest('/api/subscriptions/plans');
    },
    async purchase(data) {
      return apiRequest('/api/subscriptions/purchase', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async verifyPayment(data) {
      return apiRequest('/api/subscriptions/verify-payment', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async getMaster() {
      return apiRequest('/api/subscriptions/master');
    },
    async getOverview() {
      return apiRequest('/api/subscriptions/overview');
    },
    async getInherited() {
      return apiRequest('/api/subscriptions/inherited');
    },
    async getHistory() {
      return apiRequest('/api/subscriptions/history');
    },
    async getValidationStatus(firmId) {
      const q = firmId ? `?firmId=${encodeURIComponent(firmId)}` : '';
      return apiRequest(`/api/subscriptions/validation-status${q}`);
    },
  },

  me: {
    async getProfile() {
      return apiRequest('/api/me/profile');
    },
    async updateProfile(data) {
      return apiRequest('/api/me/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async getLoginHistory() {
      return apiRequest('/api/me/login-history');
    },
    async changePassword(currentPassword, newPassword) {
      return apiRequest('/api/me/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
    },
  },

  jobs: {
    async get(jobId, options = {}) {
      return apiRequest(`/api/jobs/${jobId}`, options);
    },
    async cancel(jobId, reason = 'Cancelled by user', options = {}) {
      return apiRequest(`/api/jobs/${jobId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
        ...options,
      });
    },
  },

  invoiceTemplates: {
    async listPresets(options = {}) {
      return apiRequest('/api/invoice-templates/presets', options);
    },
    async list(options = {}) {
      return apiRequest('/api/invoice-templates', options);
    },
    async get(id, options = {}) {
      return apiRequest(`/api/invoice-templates/${id}`, options);
    },
    async create(data, options = {}) {
      return apiRequest('/api/invoice-templates', {
        method: 'POST',
        body: JSON.stringify(data),
        ...options,
      });
    },
    async update(id, data, options = {}) {
      return apiRequest(`/api/invoice-templates/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
        ...options,
      });
    },
    async delete(id, options = {}) {
      return apiRequest(`/api/invoice-templates/${id}`, {
        method: 'DELETE',
        ...options,
      });
    },
    async getFirmDefault(options = {}) {
      return apiRequest('/api/invoice-templates/defaults/firm', options);
    },
    async setFirmDefault(templateId, options = {}) {
      return apiRequest('/api/invoice-templates/defaults/firm', {
        method: 'PUT',
        body: JSON.stringify({ templateId }),
        ...options,
      });
    },
    async getUserDefault(options = {}) {
      return apiRequest('/api/invoice-templates/defaults/user', options);
    },
    async setUserDefault(templateId, options = {}) {
      return apiRequest('/api/invoice-templates/defaults/user', {
        method: 'PUT',
        body: JSON.stringify({ templateId }),
        ...options,
      });
    },
    async resolve(options = {}) {
      return apiRequest('/api/invoice-templates/resolve', options);
    },
  },

  documentConfigurations: {
    async get(documentType, options = {}) {
      return apiRequest(`/api/document-configurations/${documentType}`, options);
    },
    async getAll(options = {}) {
      return apiRequest(`/api/document-configurations/all`, options);
    },
    async save(documentType, data, options = {}) {
      return apiRequest(`/api/document-configurations/${documentType}`, {
        method: 'PUT',
        body: JSON.stringify(data),
        ...options,
      });
    },
    async reset(documentType, options = {}) {
      return apiRequest(`/api/document-configurations/${documentType}`, {
        method: 'DELETE',
        ...options,
      });
    },
    async resetAll(options = {}) {
      return apiRequest(`/api/document-configurations/reset-all`, {
        method: 'DELETE',
        ...options,
      });
    },
  },

  // Firm-scoped application settings (Settings screen). `firmId` pins the request to the firm the
  // data belongs to; the backend verifies membership via BusinessTenantFilter.
  firmSettings: {
    _opts(firmId, extra = {}) {
      const headers = { ...(extra.headers || {}) };
      if (firmId && /^[0-9a-fA-F-]{36}$/.test(String(firmId))) headers['X-Business-Id'] = String(firmId);
      return { ...extra, headers, skipDedupe: true };
    },
    async getAll(firmId, options = {}) {
      return apiRequest('/api/firm-settings', this._opts(firmId, options));
    },
    async patch(namespace, settings, firmId, options = {}) {
      return apiRequest(`/api/firm-settings/${encodeURIComponent(namespace)}`, this._opts(firmId, {
        ...options,
        method: 'PATCH',
        body: JSON.stringify({ settings }),
      }));
    },
    async replace(namespace, settings, firmId, version, options = {}) {
      return apiRequest(`/api/firm-settings/${encodeURIComponent(namespace)}`, this._opts(firmId, {
        ...options,
        method: 'PUT',
        body: JSON.stringify({ settings, version: version ?? null }),
      }));
    },
    async reset(namespace, firmId, options = {}) {
      return apiRequest(`/api/firm-settings/${encodeURIComponent(namespace)}`, this._opts(firmId, { ...options, method: 'DELETE' }));
    },
    async setPasscode(pin, firmId) {
      return apiRequest('/api/firm-settings/security/passcode', this._opts(firmId, { method: 'PUT', body: JSON.stringify({ pin }) }));
    },
    async clearPasscode(firmId) {
      return apiRequest('/api/firm-settings/security/passcode', this._opts(firmId, { method: 'DELETE' }));
    },
    async verifyPasscode(pin, firmId) {
      return apiRequest('/api/firm-settings/security/passcode/verify', this._opts(firmId, { method: 'POST', body: JSON.stringify({ pin }) }));
    },
    async patchPreferences(namespace, settings, firmId) {
      return apiRequest(`/api/firm-settings/preferences/${encodeURIComponent(namespace)}`, this._opts(firmId, {
        method: 'PATCH',
        body: JSON.stringify({ settings }),
      }));
    },
  },

  printSettings: {
    async getBundle(options = {}) {
      return apiRequest('/api/print-settings/bundle', { skipDedupe: true, ...options });
    },
    async resetMyCustomization(options = {}) {
      return apiRequest('/api/print-settings/reset-my-customization', {
        method: 'POST',
        ...options,
      });
    },
    async getGlobal(options = {}) {
      return apiRequest('/api/print-settings', options);
    },
    async saveGlobal(data, options = {}) {
      return apiRequest('/api/print-settings', {
        method: 'PUT',
        body: JSON.stringify(data),
        ...options,
      });
    },
    async saveBulk(data, options = {}) {
      return apiRequest('/api/print-settings/bulk', {
        method: 'PUT',
        body: JSON.stringify(data),
        ...options,
      });
    },
    async getAllDocuments(options = {}) {
      return apiRequest('/api/print-settings/documents', options);
    },
    async getDocument(documentType, options = {}) {
      return apiRequest(`/api/print-settings/documents/${documentType}`, options);
    },
    async saveDocument(documentType, data, options = {}) {
      return apiRequest(`/api/print-settings/documents/${documentType}`, {
        method: 'PUT',
        body: JSON.stringify(data),
        ...options,
      });
    },
    async resetDocument(documentType, options = {}) {
      return apiRequest(`/api/print-settings/documents/${documentType}/reset`, {
        method: 'POST',
        ...options,
      });
    },
    async resetAll(options = {}) {
      return apiRequest('/api/print-settings/reset-all', {
        method: 'POST',
        ...options,
      });
    },
    developer: {
      async getBundle(options = {}) {
        return apiRequest('/api/dev/print-settings/bundle', { skipDedupe: true, ...options });
      },
      async saveBulk(data, options = {}) {
        return apiRequest('/api/dev/print-settings/bulk', {
          method: 'PUT',
          body: JSON.stringify(data),
          ...options,
        });
      },
      async resetPlatform(options = {}) {
        return apiRequest('/api/dev/print-settings/reset-platform', {
          method: 'POST',
          ...options,
        });
      },
      async resetOverrides(options = {}) {
        return apiRequest('/api/dev/print-settings/reset-overrides', {
          method: 'POST',
          ...options,
        });
      },
    },
    owner: {
      async getFirms(options = {}) {
        return apiRequest('/api/owner/print-settings/firms', { skipDedupe: true, ...options });
      },
      async getBundle(firmId = null, options = {}) {
        const qs = firmId ? `?firmId=${encodeURIComponent(firmId)}` : '';
        return apiRequest(`/api/owner/print-settings/bundle${qs}`, { skipDedupe: true, ...options });
      },
      async saveBulk(data, firmId = null, options = {}) {
        const qs = firmId ? `?firmId=${encodeURIComponent(firmId)}` : '';
        return apiRequest(`/api/owner/print-settings/bulk${qs}`, {
          method: 'PUT',
          body: JSON.stringify(data),
          ...options,
        });
      },
      async resetFirm(firmId = null, options = {}) {
        const qs = firmId ? `?firmId=${encodeURIComponent(firmId)}` : '';
        return apiRequest(`/api/owner/print-settings/reset-firm${qs}`, {
          method: 'POST',
          ...options,
        });
      },
    },
  },

  documents: {
    /**
     * Next number of a sales/purchase document type for the active firm (X-Business-Id). Display only:
     * nothing is reserved, and the server issues the final number when the document is saved.
     */
    async getNextNumber({ type, offset = 0 } = {}) {
      const params = new URLSearchParams({ type });
      if (offset) params.set('offset', String(offset));
      return apiRequest(`/api/documents/next-number?${params.toString()}`);
    },
    async getPreview(documentType, documentId, options = {}) {
      return apiRequest(`/api/documents/${documentType}/${documentId}/preview`, options);
    },
    getPdfUrl(documentType, documentId) {
      return `/api/documents/${documentType}/${documentId}/pdf`;
    },
    async downloadPdf(documentType, documentId) {
      return apiRequest(`/api/documents/${encodeURIComponent(documentType)}/${encodeURIComponent(documentId)}/pdf`, {
        responseType: 'blob',
      });
    },
    async getHistory(documentType, documentId) {
      return apiRequest(`/api/documents/${encodeURIComponent(documentType)}/${encodeURIComponent(documentId)}/history`);
    },
    async recordPrint(documentType, documentId, printData = {}, options = {}) {
      return apiRequest(`/api/documents/${documentType}/${documentId}/print-data`, {
        method: 'POST',
        body: JSON.stringify(printData),
        ...options,
      });
    },
  },

  // Razorpay payment gateways (V37). Secrets are write-only: no GET ever returns a key secret or webhook secret.
  paymentGateway: {
    superAdmin: {
      get: () => apiRequest('/api/super-admin/payment-gateway'),
      save: (data) => apiRequest('/api/super-admin/payment-gateway', { method: 'PUT', body: JSON.stringify(data) }),
      test: (environment) => apiRequest('/api/super-admin/payment-gateway/test', { method: 'POST', body: JSON.stringify({ environment }) }),
      enable: (environment, confirmLive = false) =>
        apiRequest('/api/super-admin/payment-gateway/enable', { method: 'POST', body: JSON.stringify({ environment, confirmLive }) }),
      disable: (environment) => apiRequest('/api/super-admin/payment-gateway/disable', { method: 'POST', body: JSON.stringify({ environment }) }),
      disconnect: () => apiRequest('/api/super-admin/payment-gateway/disconnect', { method: 'POST' }),
      firms: () => apiRequest('/api/super-admin/payment-gateway/firms'),
      transactions: ({ firmId, status, page = 0, size = 20 } = {}) => {
        const q = new URLSearchParams({ page: String(page), size: String(size) });
        if (firmId) q.set('firmId', firmId);
        if (status) q.set('status', status);
        return apiRequest(`/api/super-admin/payment-gateway/transactions?${q.toString()}`);
      },
      summary: () => apiRequest('/api/super-admin/payment-gateway/transactions/summary'),
      refund: (paymentId, data, idempotencyKey) =>
        apiRequest(`/api/super-admin/payment-gateway/transactions/${paymentId}/refund`, {
          method: 'POST',
          headers: { 'Idempotency-Key': idempotencyKey },
          body: JSON.stringify(data || {}),
        }),
      audit: (page = 0, size = 20) => apiRequest(`/api/super-admin/payment-gateway/audit?page=${page}&size=${size}`),
    },
    // Razorpay payment QR of a sale invoice (current firm, X-Business-Id). The account is always the firm's Platform
    // Super Admin's; the amount is the invoice balance computed by the server. Admins and Users have no gateway settings.
    invoiceQr: {
      get: (invoiceId) => apiRequest(`/api/invoice-payments/${invoiceId}/qr`),
      generate: (invoiceId) => apiRequest(`/api/invoice-payments/${invoiceId}/qr`, { method: 'POST' }),
      check: (invoiceId) => apiRequest(`/api/invoice-payments/${invoiceId}/qr/check`, { method: 'POST' }),
      image: (invoiceId) => apiRequest(`/api/invoice-payments/${invoiceId}/qr/image`, { responseType: 'blob' }),
    },
    // Taxzilla subscription checkout (Super Admin), on Taxzilla's own Razorpay account.
    platform: {
      status: () => apiRequest('/api/platform/subscriptions/payment-gateway/status'),
      coupons: (planId) => apiRequest(`/api/platform/subscriptions/coupons${planId ? `?planId=${encodeURIComponent(planId)}` : ''}`),
      quote: (data) => apiRequest('/api/platform/subscriptions/quote', { method: 'POST', body: JSON.stringify(data) }),
      createOrder: (data) => apiRequest('/api/platform/subscriptions/orders', { method: 'POST', body: JSON.stringify(data) }),
      verify: (data) => apiRequest('/api/platform/subscriptions/payments/verify', { method: 'POST', body: JSON.stringify(data) }),
      history: (page = 0, size = 20) => apiRequest(`/api/platform/subscriptions/payments/history?page=${page}&size=${size}`),
    },
    // Taxzilla's own merchant account (Owner only).
    owner: {
      get: () => apiRequest('/api/owner/payment-gateway'),
      save: (data) => apiRequest('/api/owner/payment-gateway', { method: 'PUT', body: JSON.stringify(data) }),
      test: (environment) => apiRequest('/api/owner/payment-gateway/test', { method: 'POST', body: JSON.stringify({ environment }) }),
      enable: (environment, confirmLive = false) =>
        apiRequest('/api/owner/payment-gateway/enable', { method: 'POST', body: JSON.stringify({ environment, confirmLive }) }),
      disable: (environment) => apiRequest('/api/owner/payment-gateway/disable', { method: 'POST', body: JSON.stringify({ environment }) }),
      audit: (page = 0, size = 20) => apiRequest(`/api/owner/payment-gateway/audit?page=${page}&size=${size}`),
      reseal: () => apiRequest('/api/owner/payment-gateway/encryption/reseal', { method: 'POST' }),
    },
  },

  accountantAccess: {
    options: () => apiRequest('/api/accountant-access/options'),
    createLink: (payload) => apiRequest('/api/accountant-access/links', { method: 'POST', body: JSON.stringify(payload) }),
    listLinks: (params = {}) => {
      const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
      return apiRequest(`/api/accountant-access/links${qs ? `?${qs}` : ''}`, { skipDedupe: true });
    },
    summary: (scope = 'mine') => apiRequest(`/api/accountant-access/summary?scope=${encodeURIComponent(scope)}`, { skipDedupe: true }),
    filters: () => apiRequest('/api/accountant-access/filters'),
    getLink: (id) => apiRequest(`/api/accountant-access/links/${id}`, { skipDedupe: true }),
    activity: (id, page = 0, size = 50) => apiRequest(`/api/accountant-access/links/${id}/activity?page=${page}&size=${size}`, { skipDedupe: true }),
    revokeLink: (id, reason) => apiRequest(`/api/accountant-access/links/${id}/revoke`, { method: 'POST', body: JSON.stringify({ reason: reason || null }) }),
    extendLink: (id, days) => apiRequest(`/api/accountant-access/links/${id}/extend`, { method: 'POST', body: JSON.stringify({ days }) }),
    refreshLink: (id) => apiRequest(`/api/accountant-access/links/${id}/refresh`, { method: 'POST' }),
    rotateLink: (id) => apiRequest(`/api/accountant-access/links/${id}/rotate`, { method: 'POST' }),
    /** The link's current address, for its creator to copy again (recorded in the link's activity). */
    getLinkAddress: (id) => apiRequest(`/api/accountant-access/links/${id}/address`, { method: 'POST' }),
  },

  subscriptionAccess: {
    async getStatus(firmId) {
      const qs = firmId ? `?firmId=${encodeURIComponent(firmId)}` : '';
      return apiRequest(`/api/subscription-access/status${qs}`);
    },
    async getTrialConfig() {
      return apiRequest('/api/dev/trial-config');
    },
    async updateTrialConfig(payload) {
      return apiRequest('/api/dev/trial-config', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
  },

  // Portal logo: one independent configuration per Super Admin hierarchy, resolved by the backend from the signed-in
  // account (never from an id sent by the browser). The login page does not use these: it shows the default logo.
  branding: {
    /** The signed-in account's resolved portal branding ({ logoUrl, source, isCustomLogo, width, height }). */
    getMine() {
      return apiRequest('/api/me/branding');
    },
    owner: {
      get: () => apiRequest('/api/owner/branding'),
      upload(file) {
        const formData = new FormData();
        formData.append('file', file);
        return apiRequest('/api/owner/branding/logo', { method: 'POST', body: formData });
      },
      remove: () => apiRequest('/api/owner/branding/logo', { method: 'DELETE' }),
    },
    superAdmin: {
      get: () => apiRequest('/api/super-admin/branding'),
      upload(file) {
        const formData = new FormData();
        formData.append('file', file);
        return apiRequest('/api/super-admin/branding/logo', { method: 'POST', body: formData });
      },
      remove: () => apiRequest('/api/super-admin/branding/logo', { method: 'DELETE' }),
    },
  },
  emailManagement: {
    async getFeatures() {
      return apiRequest('/api/email-management/features');
    },
    async getPolicies({ scopeType, superAdminId } = {}) {
      const params = new URLSearchParams();
      if (scopeType) params.set('scopeType', scopeType);
      if (superAdminId) params.set('superAdminId', superAdminId);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiRequest(`/api/email-management/policies${qs}`);
    },
    async updatePolicy(featureKey, data, { scopeType, superAdminId } = {}) {
      const params = new URLSearchParams();
      if (scopeType) params.set('scopeType', scopeType);
      if (superAdminId) params.set('superAdminId', superAdminId);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiRequest(`/api/email-management/policies/${encodeURIComponent(featureKey)}${qs}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async bulkUpdatePolicies(data) {
      return apiRequest('/api/email-management/policies/bulk', {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    async getConfiguration({ scopeType, superAdminId } = {}) {
      const params = new URLSearchParams();
      if (scopeType) params.set('scopeType', scopeType);
      if (superAdminId) params.set('superAdminId', superAdminId);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiRequest(`/api/email-management/configurations${qs}`);
    },
    async saveConfiguration(data) {
      return apiRequest('/api/email-management/configurations', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async testConfiguration(data) {
      return apiRequest('/api/email-management/configurations/test', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    async getLogs({ page = 0, size = 20, status, featureKey } = {}) {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('size', String(size));
      if (status && status !== 'ALL') params.set('status', status);
      if (featureKey && featureKey !== 'ALL') params.set('featureKey', featureKey);
      return apiRequest(`/api/email-management/logs?${params.toString()}`);
    },
    async retryLog(id) {
      return apiRequest(`/api/email-management/logs/${encodeURIComponent(id)}/retry`, {
        method: 'POST',
      });
    },
    async getStatistics() {
      return apiRequest('/api/email-management/statistics');
    },
    async getOverview() {
      return apiRequest('/api/email-management/overview');
    },
  },

  financialYears: {
    async list() {
      return apiRequest('/api/financial-years');
    },
    async current() {
      return apiRequest('/api/financial-years/current');
    },
    async create(payload) {
      return apiRequest('/api/financial-years', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async activate(id) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/activate`, {
        method: 'POST',
      });
    },
    async summary(id) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/summary`);
    },
    async validate(id, closingDate) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/validate`, {
        method: 'POST',
        body: JSON.stringify(closingDate ? { closingDate } : {}),
      });
    },
    async closingReports(id, closingDate) {
      const qs = closingDate ? `?closingDate=${encodeURIComponent(closingDate)}` : '';
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/closing-reports${qs}`);
    },
    async backup(id, payload = {}) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/backup`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async backupStatus(id) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/backup/status`);
    },
    async downloadBackup(id, backupId) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/backup/${encodeURIComponent(backupId)}/download`, {
        responseType: 'blob',
      });
    },
    async restoreBackup(id, backupId, payload) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/backup/${encodeURIComponent(backupId)}/restore`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async calculateOpeningBalances(id, payload = {}) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/calculate-opening-balances`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async getOpeningBalances(id) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/opening-balances`);
    },
    async adjustOpeningBalance(id, payload) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/opening-balances/adjust`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async approveOpeningBalances(id, payload = {}) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/opening-balances/approve`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async getSequences(id) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/sequences`);
    },
    async updateSequences(id, payload) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/sequences`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    async close(id, payload) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/close`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async reopen(id, payload) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/reopen`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async auditLogs(id) {
      return apiRequest(`/api/financial-years/${encodeURIComponent(id)}/audit-logs`);
    },
  },
};

api.superAdmin = api.super;
api.settings = api.super?.settings;

export default api;
