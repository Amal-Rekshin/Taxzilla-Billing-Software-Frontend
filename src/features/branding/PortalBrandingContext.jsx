import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { authStore } from '../../services/api';
import { loadPortalBranding, PORTAL_BRANDING_CHANGED_EVENT, releasePortalLogos } from './portalBranding';

const PortalBrandingContext = createContext(null);
const REVALIDATE_MS = 60_000;

/**
 * One portal-branding state for the whole app (one request per sign-in / logo change, not one per logo on screen).
 * The state is tied to the account it was loaded for: after a sign-out or an account switch nothing of the previous
 * account's branding is shown, even for a moment.
 */
export function PortalBrandingProvider({ children }) {
  const auth = useAuth();
  const accountId = auth?.user?.id && authStore.getToken?.() ? String(auth.user.id) : null;
  const [state, setState] = useState({ accountId: null, status: 'idle', logoSrc: null, source: 'NONE', isCustomLogo: false });
  const seqRef = useRef(0);
  const lastLoadRef = useRef(0);

  const load = useCallback(() => {
    if (!accountId) return;
    const seq = ++seqRef.current;
    lastLoadRef.current = Date.now();
    setState((prev) => (prev.accountId === accountId ? prev : { accountId, status: 'loading', logoSrc: null, source: 'NONE', isCustomLogo: false }));
    loadPortalBranding(accountId)
      .then((b) => {
        if (seq === seqRef.current) setState({ accountId, status: 'ready', ...b });
      })
      .catch(() => {
        // Unreachable backend or broken image: the default Taxzilla logo, never another account's logo.
        if (seq === seqRef.current) setState({ accountId, status: 'ready', logoSrc: null, source: 'NONE', isCustomLogo: false });
      });
  }, [accountId]);

  useEffect(() => {
    releasePortalLogos(accountId);
    if (!accountId) {
      // Signed out: drop any answer still in flight. The value below already hides a state of another account.
      seqRef.current += 1;
      return undefined;
    }
    load();
    const onChanged = () => load();
    const onFocus = () => {
      if (Date.now() - lastLoadRef.current > REVALIDATE_MS) load();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onFocus();
    };
    window.addEventListener(PORTAL_BRANDING_CHANGED_EVENT, onChanged);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener(PORTAL_BRANDING_CHANGED_EVENT, onChanged);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [accountId, load]);

  const value = useMemo(() => {
    // A state loaded for another account is never exposed.
    const current = state.accountId === accountId;
    return {
      status: !accountId ? 'idle' : current ? state.status : 'loading',
      logoSrc: current ? state.logoSrc : null,
      source: current ? state.source : 'NONE',
      isCustomLogo: current ? state.isCustomLogo : false,
      reload: load,
    };
  }, [state, accountId, load]);

  return <PortalBrandingContext.Provider value={value}>{children}</PortalBrandingContext.Provider>;
}

const OUTSIDE_PROVIDER = { status: 'idle', logoSrc: null, source: 'NONE', isCustomLogo: false, reload: () => {} };

/** The signed-in account's portal branding (`logoSrc` null = the default Taxzilla logo). */
export function usePortalBranding() {
  return useContext(PortalBrandingContext) || OUTSIDE_PROVIDER;
}
