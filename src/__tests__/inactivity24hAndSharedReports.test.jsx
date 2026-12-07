import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { env } from '../config/env';
import {
  DEFAULT_IDLE_TIMEOUT_MINUTES,
  DEFAULT_IDLE_TIMEOUT_MS,
  LAST_ACTIVITY_KEY,
  CROSS_TAB_LOGOUT_EVENT_KEY,
  TIMEOUT_MINUTES_KEY,
  clampTimeoutMinutes,
  clearLastActivity,
  consumeSignedOutReason,
  formatIdleExpirationMessage,
  isIdleExpired,
  isIdleExpiredNow,
  markUserActivity,
  readLastActivity,
  recordSignedOutReason,
} from '../utils/idleSession';
import { useIdleTimeout } from '../hooks/useIdleTimeout';
import api, { apiRequest, authStore, refreshAccessToken, resetRefreshCooldown } from '../services/api';
import { axiosClient } from '../services/axiosClient';
import { resolveSharedReportsApiBase, sharedReportsApi, takeTokenFromUrl } from '../features/sharedReports/sharedReportsApi';

function createValidJwt(expOffsetSeconds = 900) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({
    sub: 'user-1',
    role: 'ROLE_ADMIN',
    exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
  }));
  return `${header}.${payload}.sig`;
}

describe('24-Hour Inactivity Timeout & Cross-Tab Session Security', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    authStore.clear();
    resetRefreshCooldown();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    if (root) {
      act(() => root.unmount());
      root = null;
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
      container = null;
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('defaults idle timeout to 24 hours (1440 minutes / 86,400,000 ms) and enforces exact thresholds', () => {
    expect(DEFAULT_IDLE_TIMEOUT_MINUTES).toBe(1440);
    expect(DEFAULT_IDLE_TIMEOUT_MS).toBe(86_400_000);
    expect(clampTimeoutMinutes(undefined)).toBe(1440);

    const now = Date.UTC(2026, 11, 2, 12, 0, 0);
    expect(isIdleExpired(now, now - 30 * 60_000)).toBe(false);
    expect(isIdleExpired(now, now - 60 * 60_000)).toBe(false);
    expect(isIdleExpired(now, now - 12 * 60 * 60_000)).toBe(false);
    expect(isIdleExpired(now, now - 23 * 60 * 60_000)).toBe(false);
    expect(isIdleExpired(now, now - 24 * 60 * 60_000)).toBe(true);
    expect(formatIdleExpirationMessage(1440)).toContain('24 hours of inactivity');
  });

  it('does not reset last user activity timestamp on background API polling and blocks expired requests', async () => {
    const token = createValidJwt(900);
    authStore.setToken(token);
    authStore.setUser({ id: 'user-1', role: 'ADMIN' });

    const twoHoursAgo = Date.now() - 2 * 60 * 60_000;
    markUserActivity(twoHoursAgo);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ id: 'user-1', role: 'ADMIN' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.auth.getMe();
    expect(readLastActivity()).toBe(twoHoursAgo);
    expect(isIdleExpiredNow()).toBe(false);

    const expiredAt = Date.now() - DEFAULT_IDLE_TIMEOUT_MS - 5_000;
    markUserActivity(expiredAt);
    expect(isIdleExpiredNow()).toBe(true);

    fetchMock.mockClear();
    await expect(apiRequest('/invoices')).rejects.toThrow(/24 hours of inactivity/i);
    expect(fetchMock).not.toHaveBeenCalled();

    authStore.setToken(token);
    markUserActivity(expiredAt);
    const refreshed = await refreshAccessToken();
    expect(refreshed).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    // Logout must still be allowed even after idle expiration so server-side refresh tokens can be revoked
    await apiRequest('/auth/logout', { method: 'POST', body: {} });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    markUserActivity(expiredAt);
    await expect(axiosClient.get('/invoices')).rejects.toThrow(/24 hours of inactivity/i);
  });

  it('synchronizes activity across tabs and triggers logout with notification when another tab expires or logs out', async () => {
    vi.spyOn(api.public, 'getPlatformStatus').mockResolvedValue({ sessionTimeoutMinutes: 1440 });

    const onTimeout = vi.fn();
    function Harness() {
      useIdleTimeout({ enabled: true, onTimeout });
      return null;
    }

    await act(async () => {
      root = createRoot(container);
      root.render(<Harness />);
    });

    const reason = 'Your session expired after 24 hours of inactivity. Please sign in again.';
    recordSignedOutReason(reason);

    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', {
        key: CROSS_TAB_LOGOUT_EVENT_KEY,
        newValue: String(Date.now()),
        storageArea: localStorage,
      }));
    });

    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(consumeSignedOutReason()).toBe(reason);
    expect(localStorage.getItem(TIMEOUT_MINUTES_KEY)).toBe('1440');

    clearLastActivity();
    expect(readLastActivity()).toBe(0);
    expect(localStorage.getItem(LAST_ACTIVITY_KEY)).toBeNull();
  });
});

describe('Shared Reports Hosted Portal API & Token Handling', () => {
  const originalLocation = window.location;

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('uses relative paths on localhost and falls back to configured shared-reports API URL on hosted origin', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: new URL('http://localhost:5173/shared/reports'),
    });
    expect(resolveSharedReportsApiBase()).toBe('');

    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: new URL('https://app.example.test/shared/reports'),
    });
    expect(env.sharedReportsApiBaseUrl).not.toBe('');
    expect(resolveSharedReportsApiBase()).toBe(env.sharedReportsApiBaseUrl.replace(/\/+$/, ''));
  });

  it('extracts share token from either hash (#t=...) or query (?t=...) and strips it from URL', () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState').mockImplementation(() => {});
    const token = 'AbCdEfGhIjKlMnOpQrStUvWxYz123456';

    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: new URL(`https://taxzilla-billing-software.vercel.app/shared/reports?t=${token}&view=all`),
    });
    expect(takeTokenFromUrl()).toBe(token);
    expect(replaceSpy).toHaveBeenCalledWith(null, '', '/shared/reports?view=all');

    replaceSpy.mockClear();
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: new URL(`https://taxzilla-billing-software.vercel.app/shared/reports#t=${token}`),
    });
    expect(takeTokenFromUrl()).toBe(token);
    expect(replaceSpy).toHaveBeenCalledWith(null, '', '/shared/reports');
  });

  it('distinguishes non-JSON 403 HTTP errors from real network failures in sharedReportsApi', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => 'Invalid CORS request',
    }));

    await expect(sharedReportsApi.access('AbCdEfGhIjKlMnOpQrStUvWxYz123456'))
      .rejects.toMatchObject({ status: 403, code: 'HTTP_403' });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(sharedReportsApi.access('AbCdEfGhIjKlMnOpQrStUvWxYz123456'))
      .rejects.toMatchObject({ code: 'NETWORK' });
  });
});
