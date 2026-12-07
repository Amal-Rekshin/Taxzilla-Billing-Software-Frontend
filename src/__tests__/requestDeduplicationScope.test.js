import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, authStore } from '../services/api';

// Concurrent identical reads share one request, but never across firms, accounts or a write in between.
describe('request sharing', () => {
  let calls;
  let firm;
  let token;

  const jsonResponse = (body) => ({
    ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => body, text: async () => JSON.stringify(body), clone() { return this; },
  });

  beforeEach(() => {
    calls = [];
    firm = 'firm-a';
    token = `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, sub: 'u1' }))}.s`;
    vi.spyOn(authStore, 'getBusinessId').mockImplementation(() => firm);
    vi.spyOn(authStore, 'getToken').mockImplementation(() => token);
    vi.stubGlobal('fetch', vi.fn((url, options) => {
      calls.push({ url: String(url), method: options?.method || 'GET' });
      return Promise.resolve(jsonResponse({ n: calls.length }));
    }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('identical concurrent reads use one request', async () => {
    const [a, b] = await Promise.all([apiRequest('/api/public/x'), apiRequest('/api/public/x')]);
    expect(calls).toHaveLength(1);
    expect(a).toEqual(b);
  });

  it('a read for another firm is never shared', async () => {
    const first = apiRequest('/api/public/x');
    firm = 'firm-b';
    await Promise.all([first, apiRequest('/api/public/x')]);
    expect(calls).toHaveLength(2);
  });

  it('a read for another sign-in is never shared', async () => {
    const first = apiRequest('/api/public/x');
    token = `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, sub: 'u2' }))}.s`;
    await Promise.all([first, apiRequest('/api/public/x')]);
    expect(calls).toHaveLength(2);
  });

  it('a read made after a write does not reuse one that started before it', async () => {
    const before = apiRequest('/api/public/x');
    const write = apiRequest('/api/public/x', { method: 'POST', body: '{}' });
    const after = apiRequest('/api/public/x');
    await Promise.all([before, write, after]);
    expect(calls.filter((c) => c.method === 'GET')).toHaveLength(2);
  });
});
