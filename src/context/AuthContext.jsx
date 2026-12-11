import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { MENU_KEY_MAP } from '../config/menuCatalog';
import api, { authStore } from '../services/api';
import { syncSessionInBackground } from '../services/sessionSync';
import { permissionForMenuKey } from '../utils/firmPermissions';
import { isAdminEmail, isSuperAdminEmail } from '../utils/envUsers';
import { clearLastActivity, useIdleTimeout } from '../hooks/useIdleTimeout';
import {
  broadcastCrossTabLogout,
  CROSS_TAB_LOGOUT_EVENT_KEY,
  formatIdleExpirationMessage,
  getConfiguredTimeoutMinutes,
  isIdleExpiredNow,
  markUserActivity,
} from '../utils/idleSession';
import { backendConnectivityManager } from '../services/backendConnectivityManager';
import { confirmLosingWork } from '../utils/unsavedForms';
import { warnUnlessExpected } from '../utils/logger';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authStore.getUser());
  // Per-firm permissions of the signed-in account: { restricted, loaded, byFirm: { [firmId]: string[] } }.
  const [firmPerms, setFirmPerms] = useState({ restricted: false, loaded: false, byFirm: {} });
  const [organization, setOrganization] = useState(() => {
    const u = authStore.getUser();
    return u?.organization || null;
  });
  const [activeFirm, setActiveFirmState] = useState(() => {
    const u = authStore.getUser();
    if (u?.activeFirm) return u.activeFirm;
    try {
      const cached = sessionStorage.getItem('taxzilla_active_firm') || localStorage.getItem('taxzilla_active_firm');
      if (cached) return JSON.parse(cached);
    } catch {}
    return null;
  });
  const [firms, setFirms] = useState(() => {
    const u = authStore.getUser();
    if (Array.isArray(u?.firms) && u.firms.length > 0) return u.firms;
    try {
      const cached = sessionStorage.getItem('taxzilla_firms') || localStorage.getItem('taxzilla_firms');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [];
  });
  const [menuKeys, setMenuKeys] = useState(() => {
    const u = authStore.getUser();
    if (Array.isArray(u?.menuKeys) && u.menuKeys.length > 0) {
      return new Set(u.menuKeys);
    }
    try {
      const cached = sessionStorage.getItem('taxzilla_menu_keys') || localStorage.getItem('taxzilla_menu_keys');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return new Set(parsed);
      }
    } catch {}
    return new Set();
  });
  // True once the server has answered with this account's menu keys (an empty answer is a real answer:
  // every menu is switched off for the role). Until then the sidebar uses the start-up fallbacks below.
  const [menuKeysResolved, setMenuKeysResolved] = useState(() => menuKeys.size > 0);
  const applyServerMenuKeys = useCallback((keys) => {
    setMenuKeys(new Set(Array.isArray(keys) ? keys : []));
    setMenuKeysResolved(Array.isArray(keys));
  }, []);
  const [isLoading, setIsLoading] = useState(() => {
    return !authStore.getToken() || !authStore.getUser();
  });

  const loadMe = useCallback(async () => {
    try {
      const res = await api.auth.getMe();
      if (res && res.user) {
        const userWithMenu = { ...res.user, menuKeys: res.menuKeys || [], firms: res.firms || [] };
        authStore.setUser(userWithMenu);
        setUser(userWithMenu);
        setOrganization(res.organization || null);
        setFirms(res.firms || []);
        applyServerMenuKeys(res.menuKeys);

        // 1. Analyze sessionStorage for previously chosen active firm
        let targetFirm = null;
        if (typeof sessionStorage !== 'undefined') {
          const savedFirmId =
            sessionStorage.getItem('taxzilla_active_firm_id') ||
            sessionStorage.getItem('taxzilla_active_business_id');
          if (savedFirmId && Array.isArray(res.firms)) {
            targetFirm = res.firms.find((f) => String(f.id) === String(savedFirmId)) || null;
          }
        }

        // 2. Fall back to backend activeFirm or first accessible firm
        if (!targetFirm) {
          targetFirm = res.activeFirm || (res.firms && res.firms.length > 0 ? res.firms[0] : null);
        }

        if (targetFirm) {
          setActiveFirmState(targetFirm);
          if (typeof api?.setActiveFirmId === 'function') {
            api.setActiveFirmId(targetFirm.id);
          }
        }

        // 3. Automatically analyze all places using sessionStorage data
        syncSessionInBackground().catch(() => {});

        return true;
      }
    } catch (err) {
      console.warn('[AuthContext] Failed to load user profile:', err);
    }
    return false;
  }, []);

  // On mount: attempt silent refresh once with httpOnly cookie or load profile if token present
  useEffect(() => {
    let mounted = true;
    const initAuth = async () => {
      try {
        if (isIdleExpiredNow()) {
          const msg = formatIdleExpirationMessage(getConfiguredTimeoutMinutes());
          broadcastCrossTabLogout(msg);
          clearLastActivity();
          authStore.clear(false, 'IDLE_TIMEOUT');
          if (mounted) {
            setUser(null);
            setIsLoading(false);
          }
          return;
        }
        let token = authStore.getToken();
        if (!token && authStore.getRefreshToken()) {
          const refreshRes = await api.auth.refresh();
          token = typeof refreshRes === 'string' ? refreshRes : refreshRes?.accessToken;
        }
        if (mounted && token) {
          await loadMe();
        }
      } catch {
        // Not logged in or expired
        if (mounted && !authStore.hasSession()) {
          authStore.clear(true, 'NO_RENEWABLE_SESSION');
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };
    initAuth();
    return () => {
      mounted = false;
    };
  }, [loadMe]);

  // Synchronize when login or profile switch event occurs
  useEffect(() => {
    const handleAuthSync = (e) => {
      if (e?.detail?.loggedOut) {
        setUser(null);
        setOrganization(null);
        setActiveFirmState(null);
        setFirms([]);
        setMenuKeys(new Set());
        setMenuKeysResolved(false);
        return;
      }
      if (e?.detail) {
        const detail = e.detail;
        const normalized = detail.user ? { ...detail.user, ...detail } : detail;
        setUser(normalized);
        if (normalized.organization) setOrganization(normalized.organization);
        if (normalized.activeFirm) {
          setActiveFirmState(normalized.activeFirm);
          if (typeof api?.setActiveFirmId === 'function') {
            api.setActiveFirmId(normalized.activeFirm.id);
          }
        }
        if (Array.isArray(normalized.firms) && normalized.firms.length > 0) {
          setFirms(normalized.firms);
        }
        if (Array.isArray(normalized.menuKeys) && normalized.menuKeys.length > 0) {
          applyServerMenuKeys(normalized.menuKeys);
          try {
            sessionStorage.setItem('taxzilla_menu_keys', JSON.stringify(normalized.menuKeys));
          } catch {}
        }
        // If user profile is already provided in event detail (e.g. from login), skip redundant network call
        const hasDetailedUser = Boolean(normalized?.email || normalized?.id);
        if (authStore.getToken() && !hasDetailedUser) {
          loadMe();
        }
      } else if (authStore.getToken()) {
        loadMe();
      }
    };
    const handleStorageSync = (e) => {
      if (e?.key === CROSS_TAB_LOGOUT_EVENT_KEY) {
        authStore.clear(true, 'SIGNED_OUT_IN_ANOTHER_TAB');
        setUser(null);
        setOrganization(null);
        setActiveFirmState(null);
        setFirms([]);
        setMenuKeys(new Set());
        setMenuKeysResolved(false);
        return;
      }
      if (e?.key === 'taxzilla_menu_sync_event' || e?.key === 'taxzilla_auth_changed') {
        if (authStore.getToken()) {
          loadMe();
        }
      }
    };
    const handleSessionEnded = () => handleAuthSync({ detail: { loggedOut: true } });
    window.addEventListener('taxzilla:session_ended', handleSessionEnded);
    window.addEventListener('taxzilla_auth_changed', handleAuthSync);
    window.addEventListener('taxzilla_user_session_switched', handleAuthSync);
    window.addEventListener('taxzilla_menu_access_updated', handleAuthSync);
    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('taxzilla:session_ended', handleSessionEnded);
      window.removeEventListener('taxzilla_auth_changed', handleAuthSync);
      window.removeEventListener('taxzilla_user_session_switched', handleAuthSync);
      window.removeEventListener('taxzilla_menu_access_updated', handleAuthSync);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [loadMe]);

  // Periodic refetch: on window focus and every 60s while visible
  useEffect(() => {
    if (!user) return;

    let prevKeys = new Set(menuKeys);

    const checkAndReload = async () => {
      if (document.visibilityState === 'hidden') return;
      loadFirmPermissionsRef.current?.();
      try {
        const res = await api.auth.getMe();
        if (res?.user) {
          const userWithMenu = { ...res.user, menuKeys: res.menuKeys || [] };
          authStore.setUser(userWithMenu);
          setUser(userWithMenu);
          setOrganization(res.organization || null);
          setFirms(res.firms || []);

          const newKeys = new Set(res.menuKeys || []);
          // Detect if any previously granted keys were revoked
          let revoked = false;
          for (const key of prevKeys) {
            if (!newKeys.has(key)) {
              revoked = true;
              break;
            }
          }

          applyServerMenuKeys(res.menuKeys);
          prevKeys = newKeys;

          if (revoked) {
            window.dispatchEvent(new CustomEvent('taxzilla_access_revoked', {
              detail: { message: 'Your access was updated' }
            }));
          }

          if (res.activeFirm) {
            setActiveFirmState(res.activeFirm);
            if (typeof api?.setActiveFirmId === 'function') {
              api.setActiveFirmId(res.activeFirm.id);
            }
          }
        }
      } catch (err) {
        warnUnlessExpected('[AuthContext] Background refreshMe error:', err);
      }
    };

    let lastFocusCheck = Date.now();
    const handleFocus = () => {
      // Avoid hammering backend if focused within last 30 seconds
      if (Date.now() - lastFocusCheck > 30_000) {
        lastFocusCheck = Date.now();
        checkAndReload();
      }
    };

    window.addEventListener('focus', handleFocus);
    const interval = setInterval(() => {
      lastFocusCheck = Date.now();
      checkAndReload();
    }, 60_000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, [user]);

  /**
   * Loads what the account may do in each of its firms. Called on sign-in, on every firm switch and with the
   * periodic access refresh, so a change by the Admin reaches the open app. A permission removed in the
   * active firm raises `taxzilla_access_revoked` (open pages re-check their access).
   */
  const loadFirmPermissionsRef = React.useRef(null);
  const loadFirmPermissions = useCallback(async () => {
    if (!authStore.getToken()) return;
    try {
      const res = await api.firmPermissions.mine();
      const byFirm = {};
      (res?.firms || []).forEach((f) => {
        if (f?.firmId) byFirm[String(f.firmId)] = Array.isArray(f.permissions) ? f.permissions : [];
      });
      setFirmPerms((prev) => {
        const firmId = authStore.getBusinessId?.();
        if (prev.loaded && prev.restricted && firmId) {
          const before = prev.byFirm[String(firmId)] || [];
          const after = new Set(byFirm[String(firmId)] || []);
          if (before.some((p) => !after.has(p))) {
            window.dispatchEvent(new CustomEvent('taxzilla_access_revoked', {
              detail: { message: 'Your permissions in this firm were updated by your administrator.' },
            }));
          }
        }
        return { restricted: Boolean(res?.restricted), loaded: true, byFirm };
      });
    } catch (err) {
      warnUnlessExpected('[AuthContext] Could not load firm permissions:', err?.message || err);
    }
  }, []);
  loadFirmPermissionsRef.current = loadFirmPermissions;

  useEffect(() => {
    if (!user?.id) {
      setFirmPerms({ restricted: false, loaded: false, byFirm: {} });
      return undefined;
    }
    loadFirmPermissions();
    const onFirmChanged = () => loadFirmPermissions();
    window.addEventListener('taxzilla_active_firm_changed', onFirmChanged);
    return () => window.removeEventListener('taxzilla_active_firm_changed', onFirmChanged);
  }, [user?.id, loadFirmPermissions]);

  const activeFirmPermissions = useMemo(() => {
    if (!firmPerms.loaded || !firmPerms.restricted) return null;
    const firmId = activeFirm?.id || authStore.getBusinessId?.();
    return new Set(firmId ? firmPerms.byFirm[String(firmId)] || [] : []);
  }, [firmPerms, activeFirm]);

  /** True when the account may do `perm` (e.g. "sales.create") in the active firm. Admins: always. */
  const hasFirmPermission = useCallback(
    (perm) => {
      if (!perm) return true;
      if (!activeFirmPermissions) return true; // not a restricted account, or not loaded yet (backend still enforces)
      return activeFirmPermissions.has(perm);
    },
    [activeFirmPermissions]
  );

  const setActiveFirm = useCallback((firm) => {
    setActiveFirmState(firm);
    if (typeof api?.setActiveFirmId === 'function') {
      if (firm && firm.id) {
        api.setActiveFirmId(firm.id);
      } else {
        api.setActiveFirmId(null);
      }
    }
    syncSessionInBackground().catch(() => {});
  }, []);

  /**
   * Switches the active firm after the server confirms the caller may use it (ownership and Admin
   * hierarchy are checked on the backend, which also re-validates X-Business-Id on every request).
   * Firm-scoped data, settings and dashboards reload on `taxzilla_active_firm_changed`.
   */
  const switchFirm = useCallback(async (firmOrId) => {
    const id = typeof firmOrId === 'object' ? firmOrId?.id : firmOrId;
    if (!id) throw new Error('Select a firm');
    if (!(await confirmLosingWork('firm'))) {
      throw Object.assign(new Error('Firm not switched. Your unsaved work was kept.'), { code: 'UNSAVED_WORK_KEPT' });
    }
    const res = await api.firms.switch(id);
    const next = {
      id: res.id,
      name: res.name,
      gstin: res.gstin || null,
      stateCode: res.stateCode || null,
      status: res.status || 'ACTIVE',
    };
    setFirms((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      return list.some((f) => String(f.id) === String(next.id))
        ? list.map((f) => (String(f.id) === String(next.id) ? { ...f, ...next } : f))
        : [...list, next];
    });
    setActiveFirm(next);
    return next;
  }, [setActiveFirm]);

  const accountType = useMemo(() => {
    const raw = (user?.accountType || user?.role || user?.roleName || authStore.getAccountType?.() || 'USER')
      .toString()
      .toUpperCase()
      .replace(/^ROLE_/, '');
    return raw;
  }, [user]);

  const ROLE_LEVEL_MAP = {
    DEVELOPER: 1,
    OWNER: 2,
    SUPER_ADMIN: 3,
    ADMIN: 4,
    USER: 5,
  };

  const level = useMemo(() => {
    if (typeof user?.level === 'number') return user.level;
    return ROLE_LEVEL_MAP[accountType] || 5;
  }, [user, accountType]);

  const role = useMemo(() => {
    return user?.role || `ROLE_${accountType}`;
  }, [user, accountType]);

  const permissionCodes = useMemo(() => {
    if (Array.isArray(user?.permissionCodes)) {
      return new Set(user.permissionCodes);
    }
    return new Set();
  }, [user]);

  const isDeveloper = Boolean(
    accountType === 'DEVELOPER' ||
    user?.accountType === 'DEVELOPER' ||
    user?.role === 'ROLE_DEVELOPER' ||
    user?.role === 'DEVELOPER' ||
    authStore.isDeveloper?.()
  );
  const isOwner = Boolean(
    accountType === 'OWNER' ||
    user?.accountType === 'OWNER' ||
    user?.role === 'ROLE_OWNER' ||
    user?.role === 'OWNER' ||
    authStore.isOwner?.()
  );
  const isPlatformRole = isDeveloper || isOwner || accountType === 'SUPER_ADMIN';

  const hasPermission = useCallback(
    (code) => {
      if (!code) return true;
      if (isDeveloper || isOwner) return true;
      return permissionCodes.has(code);
    },
    [permissionCodes, isDeveloper, isOwner]
  );

  const isSuperAdmin = Boolean(
    isPlatformRole ||
    user?.accountType === 'SUPER_ADMIN' ||
    user?.accountType === 'PLATFORM_SUPER_ADMIN' ||
    user?.role === 'ROLE_SUPER_ADMIN' ||
    user?.role === 'SUPER_ADMIN' ||
    user?.roleName === 'SUPER_ADMIN' ||
    user?.roleName === 'ROLE_SUPER_ADMIN' ||
    isSuperAdminEmail(user?.email) ||
    user?.email?.toLowerCase().startsWith('superadmin') ||
    authStore.isSuperAdmin?.()
  );

  const isAdmin = Boolean(
    isSuperAdmin ||
    user?.accountType === 'ADMIN' ||
    user?.role === 'ROLE_ADMIN' ||
    user?.role === 'ADMIN' ||
    user?.roleName === 'ADMIN' ||
    user?.roleName === 'ROLE_ADMIN' ||
    isAdminEmail(user?.email) ||
    authStore.isAdmin?.()
  );

  const isUser = user?.accountType === 'USER';
  const isAuthenticated = Boolean(user && authStore.hasSession());

  // Plan expiration check: if plan is expired and not renewed, restrict all pages except Home for super admin, admin, user
  const isPlanExpired = useMemo(() => {
    if (isDeveloper || isOwner) return false;

    const uStatus = String(user?.subscriptionStatus || '').toUpperCase();
    if (uStatus === 'EXPIRED' || uStatus === 'PAYMENT_REQUIRED') return true;
    if (user?.validUntil) {
      try {
        const parts = String(user.validUntil).split('-');
        if (parts.length === 3) {
          const exp = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
          const now = new Date();
          const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          if (exp < today) return true;
        }
      } catch {}
    }

    const oStatus = String(organization?.status || '').toUpperCase();
    if (oStatus === 'EXPIRED' || oStatus === 'PAYMENT_REQUIRED') return true;
    if (organization?.validUntil) {
      try {
        const parts = String(organization.validUntil).split('-');
        if (parts.length === 3) {
          const exp = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
          const now = new Date();
          const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          if (exp < today) return true;
        }
      } catch {}
    }

    const sUser = authStore.getUser();
    if (sUser && !isDeveloper && !isOwner) {
      const sStatus = String(sUser.subscriptionStatus || '').toUpperCase();
      if (sStatus === 'EXPIRED' || sStatus === 'PAYMENT_REQUIRED') return true;
      if (sUser.validUntil) {
        try {
          const parts = String(sUser.validUntil).split('-');
          if (parts.length === 3) {
            const exp = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            if (exp < today) return true;
          }
        } catch {}
      }
    }

    if (typeof sessionStorage !== 'undefined') {
      if (sessionStorage.getItem('taxzilla_subscription_expired') === 'true') return true;
    }

    return false;
  }, [isDeveloper, isOwner, user, organization]);

  const [subscriptionAccess, setSubscriptionAccess] = useState(null);

  const refreshSubscriptionStatus = useCallback(async () => {
    if (!authStore.getToken() || isDeveloper || isOwner) {
      setSubscriptionAccess(null);
      return null;
    }
    if (backendConnectivityManager.isOffline()) {
      return null;
    }
    try {
      const status = await api.subscriptionAccess?.getStatus?.(activeFirm?.id);
      if (status) {
        setSubscriptionAccess(status);
        if (typeof sessionStorage !== 'undefined') {
          if (status.readOnly || status.trialExpired) {
            sessionStorage.setItem('taxzilla_subscription_expired', 'true');
          } else if (status.valid) {
            sessionStorage.removeItem('taxzilla_subscription_expired');
          }
        }
      }
      return status;
    } catch {
      return null;
    }
  }, [isDeveloper, isOwner, activeFirm?.id]);

  useEffect(() => {
    if (isAuthenticated && !isDeveloper && !isOwner) {
      refreshSubscriptionStatus();
    } else {
      setSubscriptionAccess(null);
    }
  }, [isAuthenticated, isDeveloper, isOwner, user?.id, user?.subscriptionStatus, refreshSubscriptionStatus]);

  useEffect(() => {
    const onActivated = () => {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('taxzilla_subscription_expired');
      }
      loadMe?.();
      refreshSubscriptionStatus();
    };
    const onExpired = () => {
      refreshSubscriptionStatus();
    };
    const onReconnected = () => {
      if (authStore.hasSession() && !isDeveloper && !isOwner) {
        loadMe?.();
        refreshSubscriptionStatus();
      }
    };
    window.addEventListener('taxzilla:subscription_activated', onActivated);
    window.addEventListener('taxzilla:subscription_expired', onExpired);
    window.addEventListener('taxzilla:backend_reconnected', onReconnected);
    return () => {
      window.removeEventListener('taxzilla:subscription_activated', onActivated);
      window.removeEventListener('taxzilla:subscription_expired', onExpired);
      window.removeEventListener('taxzilla:backend_reconnected', onReconnected);
    };
  }, [loadMe, refreshSubscriptionStatus, isDeveloper, isOwner]);

  const subscriptionState = useMemo(() => {
    if (isDeveloper || isOwner) return 'ACTIVE_PAID';
    if (subscriptionAccess?.subscriptionState) return String(subscriptionAccess.subscriptionState).toUpperCase();
    const raw = String(user?.subscriptionStatus || '').toUpperCase();
    if (raw === 'TRIAL') return 'TRIAL_ACTIVE';
    if (raw === 'PAYMENT_REQUIRED') return 'PURCHASE_REQUIRED';
    if (raw === 'ACTIVE') return 'ACTIVE_PAID';
    return raw || (isPlanExpired ? 'EXPIRED' : 'ACTIVE_PAID');
  }, [isDeveloper, isOwner, subscriptionAccess, user?.subscriptionStatus, isPlanExpired]);

  const accessMode = useMemo(() => {
    if (isDeveloper || isOwner) return 'FULL_ACCESS';
    if (subscriptionAccess?.accessMode) return String(subscriptionAccess.accessMode).toUpperCase();
    if (user?.accessMode) return String(user.accessMode).toUpperCase();
    if (subscriptionState === 'PURCHASE_REQUIRED') return 'BILLING_ONLY';
    if (subscriptionState === 'TRIAL_EXPIRED' || subscriptionState === 'EXPIRED' || subscriptionState === 'PAST_DUE' || isPlanExpired) {
      return 'READ_ONLY';
    }
    return 'FULL_ACCESS';
  }, [isDeveloper, isOwner, subscriptionAccess, user?.accessMode, subscriptionState, isPlanExpired]);

  const isTrialActive = !isDeveloper && !isOwner && subscriptionState === 'TRIAL_ACTIVE';
  const isTrialExpired = !isDeveloper && !isOwner && subscriptionState === 'TRIAL_EXPIRED';
  const isPurchaseRequired = !isDeveloper && !isOwner && (subscriptionState === 'PURCHASE_REQUIRED' || accessMode === 'BILLING_ONLY');
  const isBillingOnly = isPurchaseRequired;
  const effectiveReadOnly = !isDeveloper && !isOwner && (accessMode === 'READ_ONLY' || isTrialExpired || isPlanExpired);
  const trialDaysRemaining = subscriptionAccess?.trialDaysRemaining ?? user?.trialDaysRemaining ?? 0;
  const trialEndsAt = subscriptionAccess?.trialEndsAt ?? user?.trialEndsAt ?? null;

  const baseMenuAccess = useCallback(
    (key) => {
      if (!key || key === 'home') return true;

      // 1. Internal platform governance roles (Developer & Owner) have administrative access
      if (isDeveloper || isOwner) return true;

      // 2. Authoritative menuKeys from the global Sidebar Access Control configuration of the account's role.
      //    The server already drops submenus whose parent menu is off.
      if (menuKeysResolved || (menuKeys && menuKeys.size > 0)) {
        const cleanKey = key.startsWith('/') ? key.slice(1) : key;
        const mapped = MENU_KEY_MAP.get(cleanKey) || MENU_KEY_MAP.get(key) || MENU_KEY_MAP.get(cleanKey.toLowerCase()) || MENU_KEY_MAP.get(key.toLowerCase());

        const lowerKeys = new Set();
        for (const mk of menuKeys) lowerKeys.add(String(mk).toLowerCase());
        const hasKey = (k) => Boolean(k) && lowerKeys.has(String(k).toLowerCase());

        // A catalogued menu or submenu follows its own switch: an enabled parent must not re-enable a
        // submenu that was switched off.
        if (mapped) {
          if (hasKey(mapped.fullKey)) return true;
          // A catalogued group (no parent) is open when any of its submenus is open.
          if (!mapped.parentKey) {
            const prefix = mapped.fullKey.toLowerCase() + '.';
            for (const k of lowerKeys) if (k.startsWith(prefix)) return true;
          }
          return false;
        }

        if (hasKey(cleanKey)) return true;

        // Keys outside the catalog (e.g. 'super-admin-config.sa-payment-gateway') follow their parent menu.
        const dot = cleanKey.indexOf('.');
        if (dot > 0) return hasKey(cleanKey.slice(0, dot));

        // An uncatalogued group key is open when any of its submenus is open.
        const prefix = cleanKey.toLowerCase() + '.';
        for (const k of lowerKeys) if (k.startsWith(prefix)) return true;
        return false;
      }

      // 3. Fallback when menuKeys not yet loaded:
      // Super Admin and Admin fast-path before getMe resolves
      if ((isSuperAdmin || isAdmin) && (!menuKeys || menuKeys.size === 0)) {
        return true;
      }

      // 4. Fallback for staff user: check allowedPages array or comma-separated string if present
      const allowedList = Array.isArray(user?.allowedPages)
        ? user.allowedPages
        : (typeof user?.allowedPages === 'string'
            ? user.allowedPages.split(',').map((s) => s.trim())
            : null);
      if (allowedList && allowedList.length > 0) {
        if (allowedList.includes('*') || allowedList.includes(key)) return true;
        const dotIndex = key.indexOf('.');
        if (dotIndex > 0 && allowedList.includes(key.substring(0, dotIndex))) return true;
      }

      // 5. Default core fallback for logged in users on initial frame (prevents 5-8s blank sidebar)
      if (user || authStore.getToken()) {
        const defaultCorePages = ['home', 'parties', 'items', 'sale', 'purchase', 'cashBank', 'accounting', 'reports'];
        if (defaultCorePages.includes(key) || defaultCorePages.includes(key.split('.')[0])) {
          return true;
        }
      }

      // Fail closed when permissions cannot be resolved
      return false;
    },
    [user, menuKeys, menuKeysResolved, isDeveloper, isOwner, isSuperAdmin, isAdmin, isPlanExpired]
  );

  /** Menu / page access: the role and menu configuration, then the User's permissions in the active firm. */
  const hasMenuAccess = useCallback(
    (key) => {
      if (!baseMenuAccess(key)) return false;
      return hasFirmPermission(permissionForMenuKey(key));
    },
    [baseMenuAccess, hasFirmPermission]
  );

  const login = useCallback(
    async (credentials) => {
      const res = await api.auth.login(credentials);
      if (res?.mfaRequired) {
        return res; // caller will prompt MFA
      }
      if (res?.accessToken) {
        markUserActivity();
        if (res.menuKeys && res.firms) {
          const userWithMenu = { ...res.user, menuKeys: res.menuKeys || [], firms: res.firms || [] };
          authStore.setUser(userWithMenu);
          setUser(userWithMenu);
          setOrganization(res.organization || null);
          setFirms(res.firms || []);
          applyServerMenuKeys(res.menuKeys);
          if (res.activeFirm) {
            setActiveFirmState(res.activeFirm);
            if (typeof api?.setActiveFirmId === 'function') {
              api.setActiveFirmId(res.activeFirm.id);
            }
          }
        } else {
          await loadMe();
        }
      }
      return res;
    },
    [loadMe, applyServerMenuKeys]
  );

  const requestLogout = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('taxzilla_request_logout'));
    }
  }, []);

  const logout = useCallback(async (options = {}) => {
    const fromCrossTab = Boolean(options?.fromCrossTab);
    try {
      if (!fromCrossTab) {
        await api.auth.logout();
      }
    } catch {
      // Proceed cleanly even if backend token already expired
    } finally {
      clearLastActivity();
      authStore.clear(fromCrossTab, fromCrossTab ? 'SIGNED_OUT_IN_ANOTHER_TAB' : options?.isIdleTimeout ? 'IDLE_TIMEOUT' : 'SIGN_OUT');
      setUser(null);
      setOrganization(null);
      setActiveFirmState(null);
      setFirms([]);
      setMenuKeys(new Set());
      setMenuKeysResolved(false);
    }
  }, []);

  // Platform Settings ▸ Security ▸ Session timeout: sign out after 24 hours (default) without activity.
  useIdleTimeout({ enabled: isAuthenticated, onTimeout: logout });

  const value = useMemo(
    () => ({
      user,
      accountType,
      role,
      level,
      permissionCodes,
      hasPermission,
      organization,
      activeFirm,
      firms,
      menuKeys,
      isLoading,
      isAuthenticated,
      isDeveloper,
      isOwner,
      isPlatformRole,
      isSuperAdmin,
      isAdmin,
      isUser,
      isPlanExpired: Boolean(isPlanExpired || isTrialExpired),
      isReadOnlyMode: effectiveReadOnly,
      subscriptionAccess,
      subscriptionState,
      accessMode,
      isTrialActive,
      isTrialExpired,
      isPurchaseRequired,
      isBillingOnly,
      trialDaysRemaining,
      trialEndsAt,
      refreshSubscriptionStatus,
      setActiveFirm,
      switchFirm,
      hasMenuAccess,
      hasFirmPermission,
      activeFirmPermissions,
      refreshFirmPermissions: loadFirmPermissions,
      refreshMe: loadMe,
      loadMe,
      login,
      logout,
      requestLogout,
    }),
    [
      user,
      accountType,
      role,
      level,
      permissionCodes,
      hasPermission,
      organization,
      activeFirm,
      firms,
      menuKeys,
      isLoading,
      isAuthenticated,
      isDeveloper,
      isOwner,
      isPlatformRole,
      isSuperAdmin,
      isAdmin,
      isUser,
      isPlanExpired,
      subscriptionAccess,
      subscriptionState,
      accessMode,
      isTrialActive,
      isTrialExpired,
      isPurchaseRequired,
      isBillingOnly,
      trialDaysRemaining,
      trialEndsAt,
      refreshSubscriptionStatus,
      setActiveFirm,
      switchFirm,
      hasMenuAccess,
      hasFirmPermission,
      activeFirmPermissions,
      loadFirmPermissions,
      loadMe,
      login,
      logout,
      requestLogout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    const user = authStore.getUser();
    const expired = Boolean(
      user?.subscriptionStatus === 'EXPIRED' ||
      user?.subscriptionStatus === 'PAYMENT_REQUIRED' ||
      (user?.validUntil && new Date(user.validUntil) < new Date()) ||
      (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('taxzilla_subscription_expired') === 'true')
    );
    return {
      user,
      accountType: authStore.getAccountType?.() || 'USER',
      role: user?.role || 'ROLE_USER',
      level: user?.level || 5,
      permissionCodes: new Set(user?.permissionCodes || []),
      hasPermission: (code) => {
        if (!code) return true;
        if (authStore.isOwner?.() || authStore.isDeveloper?.()) return true;
        return Boolean(user?.permissionCodes?.includes?.(code));
      },
      organization: null,
      activeFirm: null,
      firms: user?.firms || [],
      menuKeys: new Set(user?.menuKeys || []),
      isLoading: false,
      isAuthenticated: authStore.isAuthenticated(),
      isSuperAdmin: authStore.isSuperAdmin(),
      isAdmin: authStore.isAdmin(),
      isUser: !authStore.isAdmin(),
      isPlanExpired: expired,
      isReadOnlyMode: expired,
      setActiveFirm: (firm) => {
        if (firm?.id) authStore.setActiveFirmId(firm.id);
      },
      switchFirm: async (firm) => {
        const id = typeof firm === 'object' ? firm?.id : firm;
        const res = await api.firms.switch(id);
        authStore.setActiveFirmId(res.id);
        return res;
      },
      hasMenuAccess: (key) => {
        return authStore.canAccessPage(key);
      },
      hasFirmPermission: () => true,
      activeFirmPermissions: null,
      refreshFirmPermissions: async () => {},
      refreshMe: async () => {},
      login: async () => {},
      logout: async () => authStore.clear(),
    };
  }
  return context;
}

