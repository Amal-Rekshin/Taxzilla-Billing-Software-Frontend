import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import api, { authStore } from '../services/api';

// /auth/me is polled by AuthContext (every 60 s) and by App.jsx's access check. api.auth.getMe shares one
// request between concurrent callers, and reuses a recent response only for callers that ask for it.

function meResponse(email) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    json: async () => ({ user: { email, allowedPages: ['/home'] }, menuKeys: [] }),
    text: async () => JSON.stringify({ user: { email } }),
  };
}

describe('api.auth.getMe de-duplication', () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    authStore.setToken('token-A-' + Math.random());
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('concurrent callers share a single request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(meResponse('a@test.in'));
    globalThis.fetch = fetchMock;

    const [r1, r2, r3] = await Promise.all([api.auth.getMe(), api.auth.getMe(), api.auth.getMe()]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(r1).toEqual(r2);
    expect(r2).toEqual(r3);
  });

  it('a plain call always fetches; maxAgeMs reuses a recent response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(meResponse('a@test.in'));
    globalThis.fetch = fetchMock;

    await api.auth.getMe();
    await api.auth.getMe();
    expect(fetchMock).toHaveBeenCalledTimes(2); // AuthContext's refresh is never served from cache

    const cached = await api.auth.getMe({ maxAgeMs: 60_000 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(cached.user.email).toBe('a@test.in');
  });

  it('never reuses a response across a token change (sign-out, account switch, refresh)', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(meResponse('a@test.in'))
      .mockResolvedValueOnce(meResponse('b@test.in'));
    globalThis.fetch = fetchMock;

    await api.auth.getMe();
    authStore.setToken('token-B-' + Math.random());
    const res = await api.auth.getMe({ maxAgeMs: 60_000 });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.user.email).toBe('b@test.in');
  });
});
