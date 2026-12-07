import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '');
let serial = 0;
const jwt = (seconds, userId = 'u1', accountType = 'ADMIN') =>
  `${b64({ alg: 'x' })}.${b64({ sub: `${userId}@t.in`, userId, accountType, n: ++serial, exp: Math.floor(Date.now() / 1000) + seconds })}.sig`;
const res = (status, body = {}) => ({ ok: status < 400, status, headers: { get: () => 'application/json' }, json: async () => body });
const load = async () => {
  vi.resetModules();
  return import('../services/api.js');
};
const seed = (seconds, { store = [sessionStorage, localStorage], refresh = 'R1', userId = 'u1', accountType = 'ADMIN' } = {}) => {
  const token = jwt(seconds, userId, accountType);
  store.forEach((s) => {
    s.setItem('taxzilla_jwt_token', token);
    s.setItem('taxzilla_refresh_token', refresh);
    s.setItem('taxzilla_auth_user', JSON.stringify({ id: userId, email: `${userId}@t.in`, accountType }));
  });
  return token;
};
const kept = () => localStorage.getItem('taxzilla_refresh_token');
const events = () => JSON.parse(localStorage.getItem('taxzilla_session_events') || '[]');

/** Counts renewals and answers them with `refresh`; every other call gets `other`. */
function network({ refresh, other = () => res(200, { ok: true }) }) {
  const sent = [];
  global.fetch = vi.fn(async (url, options) => {
    const u = String(url);
    if (u.includes('/auth/refresh')) {
      sent.push({ url: u, token: JSON.parse(options.body).refreshToken });
      return refresh(options);
    }
    return u.includes('/health') ? res(200) : other(u, options);
  });
  return sent;
}
/** Like the backend: each refresh token works once. */
function oneTimeServer() {
  const used = new Set();
  let n = 1;
  return (options) => {
    const t = JSON.parse(options.body).refreshToken;
    if (used.has(t)) return res(401);
    used.add(t);
    n += 1;
    return res(200, { accessToken: jwt(600 + n), refreshToken: `R${n}` });
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  delete navigator.locks;
  vi.restoreAllMocks();
});

describe('a temporary renewal failure never signs the user out', () => {
  const failures = {
    'network drop': () => { throw new TypeError('Failed to fetch'); },
    'HTTP 500': () => res(500), 'HTTP 503': () => res(503), 'HTTP 429': () => res(429), 'HTTP 403': () => res(403),
    'HTML page instead of JSON': () => ({ ...res(200), json: async () => { throw new SyntaxError('x'); } }),
  };
  Object.entries(failures).forEach(([name, refresh]) => {
    it.each([['expired token', -60], ['endpoint 401', 600]])(`${name} (%s)`, async (_, seconds) => {
      seed(seconds);
      const { apiRequest, authStore } = await load();
      network({ refresh, other: () => res(401) });
      await expect(apiRequest('/items')).rejects.toMatchObject({ code: 'SESSION_RENEWAL_PENDING' });
      await expect(apiRequest('/parties')).rejects.toBeTruthy(); // during the short cooldown
      expect(kept()).toBe('R1');
      expect(authStore.isAuthenticated()).toBe(true);
      expect(events().some((e) => e.event === 'session_ended')).toBe(false);
    });
  });

  it('works again once the server is back', async () => {
    seed(-60);
    const { apiRequest, resetRefreshCooldown } = await load();
    network({ refresh: () => res(500) });
    await apiRequest('/items').catch(() => {});
    resetRefreshCooldown();
    network({ refresh: oneTimeServer() });
    await expect(apiRequest('/items')).resolves.toEqual({ ok: true });
  });
});

describe('renewal', () => {
  it('ten requests cause one renewal', async () => {
    seed(-60);
    const { apiRequest } = await load();
    const sent = network({ refresh: oneTimeServer() });
    const out = await Promise.allSettled([...Array(10)].map((_, i) => apiRequest(`/x${i}`)));
    expect(out.every((o) => o.status === 'fulfilled')).toBe(true);
    expect(sent).toHaveLength(1);
  });

  it('a rejected refresh token signs out, with a reason', async () => {
    seed(-60);
    const { apiRequest, authStore } = await load();
    const ended = vi.fn();
    window.addEventListener('taxzilla:session_ended', ended);
    network({ refresh: () => res(401) });
    await expect(apiRequest('/items')).rejects.toThrow('Authentication required');
    expect(authStore.isAuthenticated()).toBe(false);
    expect(kept()).toBeNull();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(events().find((e) => e.event === 'session_ended').reason).toBe('REFRESH_REJECTED_401');
  });

  it('an endpoint that keeps answering 401 is retried once and does not sign out', async () => {
    seed(600);
    const { apiRequest, authStore } = await load();
    const sent = network({ refresh: oneTimeServer(), other: () => res(401) });
    await apiRequest('/items').catch(() => {});
    expect(sent).toHaveLength(1);
    expect(authStore.isAuthenticated()).toBe(true);
  });

  it('a 403 does not renew or sign out', async () => {
    seed(600);
    const { apiRequest, authStore } = await load();
    const sent = network({ refresh: oneTimeServer(), other: () => res(403) });
    await apiRequest('/items').catch(() => {});
    expect(sent).toHaveLength(0);
    expect(authStore.isAuthenticated()).toBe(true);
  });

  it('signing out during a renewal is not undone by its reply', async () => {
    seed(-60);
    const { refreshAccessToken, authStore } = await load();
    let reply;
    network({ refresh: () => new Promise((r) => { reply = r; }) });
    const pending = refreshAccessToken();
    await vi.waitFor(() => expect(reply).toBeTypeOf('function'));
    authStore.clear();
    reply(res(200, { accessToken: jwt(600), refreshToken: 'R2' }));
    await pending;
    expect(authStore.isAuthenticated()).toBe(false);
    expect(kept()).toBeNull();
  });

  it.each(['DEVELOPER', 'OWNER', 'SUPER_ADMIN', 'ADMIN', 'USER'])('keeps and renews a %s session after a reload', async (accountType) => {
    seed(-60, { accountType });
    const { apiRequest, authStore, resetRefreshCooldown } = await load();
    network({ refresh: () => res(503) });
    await apiRequest('/items').catch(() => {});
    expect(authStore.isAuthenticated()).toBe(true);
    expect(authStore.getUser().accountType).toBe(accountType);
    resetRefreshCooldown();
    const sent = network({ refresh: oneTimeServer() });
    await apiRequest('/items');
    expect(sent[0].url.includes('/api/dev/auth/refresh')).toBe(accountType === 'DEVELOPER');
  });

  it('MFA sign-in stores the refresh token', async () => {
    const { default: api } = await load();
    network({ refresh: () => res(500), other: () => res(200, { accessToken: jwt(600), refreshToken: 'MFA1', user: { id: 'u1' } }) });
    await api.auth.verifyMfa({ sessionToken: 's', code: '1' });
    expect(kept()).toBe('MFA1');
  });

  it('diagnostics never contain tokens', async () => {
    const token = seed(-60);
    const { apiRequest } = await load();
    network({ refresh: oneTimeServer() });
    await apiRequest('/items');
    const text = localStorage.getItem('taxzilla_session_events');
    expect(text).toContain('refresh_succeeded');
    [token, 'R1', 'R2', localStorage.getItem('taxzilla_jwt_token')].forEach((secret) => expect(text).not.toContain(`"${secret}"`));
  });
});

describe('several tabs', () => {
  it('reading an expired token does not remove it from shared storage', async () => {
    seed(-60);
    const { authStore } = await load();
    expect(authStore.getToken()).toBeNull();
    expect(localStorage.getItem('taxzilla_jwt_token')).toBeTruthy();
    expect(authStore.isAuthenticated()).toBe(true);
  });

  it('tab B uses the tokens tab A renewed', async () => {
    seed(-60);
    const A = await load();
    const B = await load();
    expect(B.authStore.getRefreshToken()).toBe('R1');
    const sent = network({ refresh: oneTimeServer() });
    const a = await A.refreshAccessToken();
    expect(await B.refreshAccessToken()).toBe(a);
    expect(sent).toHaveLength(1);
  });

  it('two tabs renewing at the same moment send the refresh token once (browser lock)', async () => {
    let queue = Promise.resolve();
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (_, cb) => (queue = queue.then(cb)) } });
    seed(-60);
    const A = await load();
    const B = await load();
    const sent = network({ refresh: oneTimeServer() });
    const [a, b] = await Promise.all([A.refreshAccessToken(), B.refreshAccessToken()]);
    expect(a).toBe(b);
    expect(sent).toHaveLength(1);
  });

  it('a tab signed in to another account keeps its own tokens', async () => {
    const own = seed(-60, { store: [sessionStorage], refresh: 'OWN' });
    seed(600, { store: [localStorage], refresh: 'OTHER', userId: 'u2' });
    const { authStore, refreshAccessToken } = await load();
    expect(authStore.getToken()).toBeNull();
    expect(authStore.getRefreshToken()).toBe('OWN');
    const sent = network({ refresh: () => res(500) });
    await refreshAccessToken();
    expect(sent[0].token).toBe('OWN');
    expect(sessionStorage.getItem('taxzilla_jwt_token')).toBe(own);
  });
});
