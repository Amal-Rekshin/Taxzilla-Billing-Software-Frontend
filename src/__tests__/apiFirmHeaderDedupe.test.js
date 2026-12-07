// @vitest-environment jsdom
// Concurrent GETs to the same URL share one request, but never across firms: a request with an explicit firm header
// (Firm filter: "All Firms" or another firm) must not receive the active firm's response, or the other way round.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, authStore } from '../services/api';

const FIRM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('apiRequest GET de-duplication and X-Business-Id', () => {
  let fetchMock;

  beforeEach(() => {
    const b64 = (o) => btoa(JSON.stringify(o)).replace(/=/g, '');
    const token = `${b64({ alg: 'none' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
    vi.spyOn(authStore, 'getToken').mockReturnValue(token);
    vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM_A);
    fetchMock = vi.fn(async (_url, init) => new Response(JSON.stringify({ firm: init?.headers?.['X-Business-Id'] || null }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends one request per firm for the same URL, each answered with its own firm', async () => {
    const [active, all, again] = await Promise.all([
      apiRequest('/sales/invoices?size=500'),
      apiRequest('/sales/invoices?size=500', { headers: { 'X-Business-Id': 'ALL' } }),
      apiRequest('/sales/invoices?size=500'),
    ]);
    const firmsSent = fetchMock.mock.calls.map(([, init]) => init?.headers?.['X-Business-Id']);
    expect(firmsSent.sort()).toEqual([FIRM_A, 'ALL'].sort());
    expect(active.firm).toBe(FIRM_A);
    expect(again.firm).toBe(FIRM_A);
    expect(all.firm).toBe('ALL');
  });
});
