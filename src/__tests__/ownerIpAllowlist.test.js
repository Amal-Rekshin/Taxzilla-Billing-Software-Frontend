import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import api, { authStore } from '../services/api';
import { getUserFriendlyErrorMessage } from '../utils/userFriendlyMessages';

describe('Owner IP allowlist enforcement in frontend', () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    authStore.clear(false, 'TEST_RESET');
    vi.restoreAllMocks();
  });

  it('surfaces backend IP_NOT_ALLOWED detail cleanly instead of generic 403 copy', () => {
    const msg = getUserFriendlyErrorMessage({
      status: 403,
      data: {
        code: 'IP_NOT_ALLOWED',
        message: 'Access denied from your IP address (203.0.113.99). Your IP is not in the allowed IP list.',
      },
    });
    expect(msg).toContain('Access denied from your IP address');
    expect(msg).toContain('203.0.113.99');
  });

  it('clears Owner auth session immediately when /auth/me returns 403 IP_NOT_ALLOWED', async () => {
    authStore.setToken('owner-jwt-' + Math.random());
    authStore.setUser({ id: '1', email: 'owner@taxzilla.in', accountType: 'OWNER' });

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      headers: { get: () => 'application/json' },
      json: async () => ({
        code: 'IP_NOT_ALLOWED',
        message: 'Owner access blocked for path /auth/me from IP 203.0.113.99. Not in owner allowlist.',
      }),
    });

    await expect(api.auth.getMe()).rejects.toMatchObject({
      status: 403,
      code: 'IP_NOT_ALLOWED',
    });
    expect(authStore.getToken()).toBeNull();
  });
});
