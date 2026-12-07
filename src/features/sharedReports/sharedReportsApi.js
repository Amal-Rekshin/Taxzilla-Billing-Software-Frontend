import { env } from '../../config/env';

/**
 * HTTP client of the Accountant & CA portal (/api/public/shared-reports). It deliberately does not use
 * services/api.js: no Taxzilla login is involved, and in portal mode that module answers from the snapshot instead.
 * The recipient session travels only in the X-Share-Session header; tokens never go into URLs.
 */
export function resolveSharedReportsApiBase() {
  if (env.apiBaseUrl) return env.apiBaseUrl.replace(/\/+$/, '');
  if (typeof window !== 'undefined') {
    const host = window.location?.hostname || '';
    const isLocal = !host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local');
    if (!isLocal && window.location?.protocol?.startsWith('http') && env.sharedReportsApiBaseUrl) {
      return env.sharedReportsApiBaseUrl.replace(/\/+$/, '');
    }
  }
  return '';
}

const KEYS = { link: 'tz_share_link', session: 'tz_share_session', expires: 'tz_share_session_expires', firm: 'tz_share_firm' };

function store() {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

/** Per-tab portal state (survives a reload of this tab only; never shared with other tabs or the app). */
export const portalState = {
  get(key) {
    try {
      return store()?.getItem(KEYS[key]) || null;
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      if (value === null || value === undefined) store()?.removeItem(KEYS[key]);
      else store()?.setItem(KEYS[key], String(value));
    } catch {
      // Private mode or blocked storage: the portal still works for this page view.
    }
  },
  clearSession() {
    this.set('session', null);
    this.set('expires', null);
  },
};

/** Reads the link token from the URL fragment (#t=...) or query (?t=...) and removes it from the address bar. */
export function takeTokenFromUrl() {
  if (typeof window === 'undefined') return null;
  const hashMatch = /(?:^#|&)t=([A-Za-z0-9_-]{20,128})(?:&|$)/.exec(window.location.hash || '');
  const queryMatch = !hashMatch && window.location.search
    ? new URLSearchParams(window.location.search).get('t')
    : null;
  const token = hashMatch?.[1] || (queryMatch && /^[A-Za-z0-9_-]{20,128}$/.test(queryMatch) ? queryMatch : null);
  if (!token) return null;
  try {
    let nextSearch = window.location.search || '';
    if (queryMatch) {
      const sp = new URLSearchParams(nextSearch);
      sp.delete('t');
      const qs = sp.toString();
      nextSearch = qs ? `?${qs}` : '';
    }
    window.history.replaceState(null, '', `${window.location.pathname}${nextSearch}`);
  } catch {
    // ignore
  }
  return token;
}

async function call(path, { method = 'GET', body, session } = {}) {
  let res;
  try {
    res = await fetch(`${resolveSharedReportsApiBase()}/api/public/shared-reports${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(session ? { 'X-Share-Session': session } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    const err = new Error('Unable to connect to the shared reports service. Please try again shortly.');
    err.code = 'NETWORK';
    throw err;
  }
  if (res.status === 204) return null;
  let data = null;
  const rawText = await res.text().catch(() => '');
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const fallbackMessage = res.status === 403
      ? 'Access to these shared reports was blocked or denied.'
      : 'Something went wrong. Please try again.';
    const err = new Error(data?.message || fallbackMessage);
    err.status = res.status;
    err.code = data?.code || `HTTP_${res.status}`;
    throw err;
  }
  return data;
}

export const sharedReportsApi = {
  access: (token, passcode) => call('/access', { method: 'POST', body: passcode ? { token, passcode } : { token } }),
  manifest: (session) => call('/manifest', { session }),
  firmData: (session, firmId) => call(`/firms/${encodeURIComponent(firmId)}/data`, { session }),
  event: (session, payload) => call('/events', { method: 'POST', body: payload, session }).catch(() => null),
  logout: (session) => call('/logout', { method: 'POST', session }).catch(() => null),
};
