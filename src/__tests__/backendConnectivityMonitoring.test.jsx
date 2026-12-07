import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  backendConnectivityManager,
  CONNECTIVITY_STATUS,
} from '../services/backendConnectivityManager';
import {
  BackendConnectivityProvider,
  useBackendConnectivity,
} from '../context/BackendConnectivityContext';
import BackendConnectionIndicator from '../components/common/BackendConnectionIndicator';
import { axiosClient } from '../services/axiosClient';
import api, { authStore } from '../services/api';

describe('Backend Connectivity Monitoring System', () => {
  let container;
  let root;

  beforeEach(() => {
    backendConnectivityManager.destroy();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root.unmount();
      });
      root = null;
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
      container = null;
    }
    backendConnectivityManager.destroy();
    vi.restoreAllMocks();
  });

  it('1. Initializes and supports CONNECTED, CONNECTING, DISCONNECTED, RECONNECTING state flow', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'UP' }),
    });

    expect(backendConnectivityManager.getStatus()).toBe(CONNECTIVITY_STATUS.CONNECTING);

    const probePromise = backendConnectivityManager.checkHealthNow({ force: true });
    expect(backendConnectivityManager.getStatus()).toBe(CONNECTIVITY_STATUS.RECONNECTING);

    await probePromise;
    expect(backendConnectivityManager.getStatus()).toBe(CONNECTIVITY_STATUS.CONNECTED);
    expect(backendConnectivityManager.isOffline()).toBe(false);
  });

  it('2. Implements exponential backoff: 1s, 2s, 4s, 8s, 15s on repeated failures', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:8080'));

    // Failure 1: delay should be 1s
    await backendConnectivityManager.checkHealthNow({ force: true });
    expect(backendConnectivityManager.getStatus()).toBe(CONNECTIVITY_STATUS.DISCONNECTED);
    expect(backendConnectivityManager.failureCount).toBe(1);
    expect(backendConnectivityManager.nextRetryCountdown).toBe(1);

    // Failure 2: delay should be 2s
    await backendConnectivityManager.checkHealthNow({ force: true });
    expect(backendConnectivityManager.failureCount).toBe(2);
    expect(backendConnectivityManager.nextRetryCountdown).toBe(2);

    // Failure 3: delay should be 4s
    await backendConnectivityManager.checkHealthNow({ force: true });
    expect(backendConnectivityManager.failureCount).toBe(3);
    expect(backendConnectivityManager.nextRetryCountdown).toBe(4);

    // Failure 4: delay should be 8s
    await backendConnectivityManager.checkHealthNow({ force: true });
    expect(backendConnectivityManager.failureCount).toBe(4);
    expect(backendConnectivityManager.nextRetryCountdown).toBe(8);

    // Failure 5: max 15s
    await backendConnectivityManager.checkHealthNow({ force: true });
    expect(backendConnectivityManager.failureCount).toBe(5);
    expect(backendConnectivityManager.nextRetryCountdown).toBe(15);
  });

  it('3. Prevents duplicate concurrent health checks (single in-flight probe)', async () => {
    let resolveProbe;
    global.fetch = vi.fn().mockImplementation(() => {
      return new Promise((resolve) => {
        resolveProbe = resolve;
      });
    });

    const probe1 = backendConnectivityManager.checkHealthNow({ force: true });
    const probe2 = backendConnectivityManager.checkHealthNow({ force: true });

    // Returns the exact same in-flight promise reference
    expect(probe1).toBe(probe2);
    expect(global.fetch).toHaveBeenCalledTimes(1);

    resolveProbe({ ok: true, status: 200, json: async () => ({ status: 'UP' }) });
    await probe1;
  });

  it('4. Fast-gates outgoing API requests without network dispatch when backend is confirmed offline', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Network Error'));
    await backendConnectivityManager.checkHealthNow({ force: true });
    expect(backendConnectivityManager.isOffline()).toBe(true);

    const originalFetchCount = global.fetch.mock.calls.length;

    // Outgoing normal API request should be rejected immediately before fetch is called
    // We set a valid token so auth check passes directly to connectivity gate
    authStore.setToken('mock.valid.token');
    await expect(api.users.list()).rejects.toThrow('Unable to connect. Please check your internet connection.');
    expect(global.fetch.mock.calls.length).toBe(originalFetchCount);

    // Axios client should also reject immediately when offline
    await expect(axiosClient.get('/api/dashboard/summary')).rejects.toThrow('Unable to connect. Please check your internet connection.');
  });

  it('5. Dispatches taxzilla:backend_reconnected event when backend comes back online', async () => {
    const reconnectedListener = vi.fn();
    window.addEventListener('taxzilla:backend_reconnected', reconnectedListener);

    // First make it offline
    global.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    await backendConnectivityManager.checkHealthNow({ force: true });
    expect(backendConnectivityManager.isOffline()).toBe(true);

    // Now backend comes back up
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'UP' }),
    });

    await backendConnectivityManager.checkHealthNow({ force: true });
    expect(backendConnectivityManager.getStatus()).toBe(CONNECTIVITY_STATUS.CONNECTED);
    expect(reconnectedListener).toHaveBeenCalledTimes(1);

    window.removeEventListener('taxzilla:backend_reconnected', reconnectedListener);
  });

  it('6. Preserves auth tokens and user session during temporary backend outage', async () => {
    authStore.setToken('test_valid_access_token');
    authStore.setRefreshToken('test_refresh_token');
    authStore.setUser({ id: 'u1', email: 'user@taxzilla.in' });

    // Simulate backend outage on request
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    try {
      await api.apiRequest('/api/users/profile', { skipConnectivityGate: true });
    } catch {}

    // Tokens must NOT be wiped out
    expect(authStore.getToken()).toBe('test_valid_access_token');
    expect(authStore.getRefreshToken()).toBe('test_refresh_token');
    expect(authStore.getUser()?.email).toBe('user@taxzilla.in');
  });

  it('7. Renders BackendConnectionIndicator non-blocking UI with retry button and countdown', async () => {
    // Offline setup
    global.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    await backendConnectivityManager.checkHealthNow({ force: true });

    root = createRoot(container);
    await act(async () => {
      root.render(
        <BackendConnectivityProvider>
          <BackendConnectionIndicator />
        </BackendConnectivityProvider>
      );
    });

    const banner = container.querySelector('[data-testid="backend-connection-warning"]');
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain('Unable to Connect to Server');
    expect(banner.textContent).toContain('Retry Now');

    // Clicking retry now invokes checkHealthNow
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'UP' }),
    });

    const retryBtn = container.querySelector('button');
    expect(retryBtn).not.toBeNull();

    await act(async () => {
      retryBtn.click();
    });

    // Successfully reconnected banner should show
    const restored = container.querySelector('[data-testid="backend-connection-restored"]');
    expect(restored).not.toBeNull();
    expect(restored.textContent).toContain('Connection restored');

    // Dismiss button hides it immediately
    const dismissBtn = restored.querySelector('button[title="Dismiss"]');
    expect(dismissBtn).not.toBeNull();
    await act(async () => {
      dismissBtn.click();
    });
    expect(container.querySelector('[data-testid="backend-connection-restored"]')).toBeNull();
  });
});
