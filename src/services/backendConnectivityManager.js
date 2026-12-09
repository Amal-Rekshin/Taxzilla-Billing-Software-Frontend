/**
 * Centralized Backend Connectivity Manager
 * 
 * Monitors Spring Boot backend availability on localhost:8080 (or configured VITE_API_BASE_URL).
 * - Implements CONNECTED, CONNECTING, DISCONNECTED, RECONNECTING state machine.
 * - Exponential backoff: 1s, 2s, 4s, 8s, 15s max.
 * - Single-flight deduplicated health probes.
 * - Broadcasts reconnection events to restore queries and application state.
 */

import { env } from '../config/env';

export const CONNECTIVITY_STATUS = Object.freeze({
  CONNECTED: 'CONNECTED',
  CONNECTING: 'CONNECTING',
  DISCONNECTED: 'DISCONNECTED',
  RECONNECTING: 'RECONNECTING',
});

const BACKOFF_SCHEDULE_MS = [1000, 2000, 4000, 8000, 15000];
const MAX_BACKOFF_MS = 15000;
const HEALTH_TIMEOUT_MS = 3500;
const HEARTBEAT_INTERVAL_MS = 60000; // 60s background heartbeat when connected

class BackendConnectivityManager {
  constructor() {
    this.status = CONNECTIVITY_STATUS.CONNECTING;
    this.failureCount = 0;
    this.lastConnectedAt = null;
    this.lastCheckedAt = null;
    this.nextRetryCountdown = 0;
    this.nextRetryTimestamp = 0;
    this.lastError = null;

    this.inFlightProbe = null;
    this.scheduledTimerId = null;
    this.countdownIntervalId = null;
    this.heartbeatTimerId = null;

    this.listeners = new Set();
    this.initialized = false;
  }

  init() {
    if (this.initialized) return;
    this.initialized = true;

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.checkHealthNow({ force: true });
      });

      const checkIfStale = () => {
        // If disconnected or stale, check immediately on window focus
        if (this.isOffline() || Date.now() - (this.lastCheckedAt?.getTime() || 0) > HEARTBEAT_INTERVAL_MS) {
          this.checkHealthNow({ force: true });
        }
      };
      window.addEventListener('focus', checkIfStale);
      // Probes pause while the tab is hidden, so a tab shown again without a focus event must check too.
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkIfStale();
      });
    }

    // Initial check
    this.checkHealthNow({ initial: true });
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    // Provide current state immediately to new subscriber
    try {
      listener(this.getState());
    } catch {}

    return () => {
      this.listeners.delete(listener);
    };
  }

  notify() {
    const state = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(state);
      } catch (err) {
        console.error('[BackendConnectivityManager] Listener error:', err);
      }
    }
  }

  getState() {
    return {
      status: this.status,
      isConnected: this.status === CONNECTIVITY_STATUS.CONNECTED,
      isConnecting: this.status === CONNECTIVITY_STATUS.CONNECTING,
      isDisconnected: this.status === CONNECTIVITY_STATUS.DISCONNECTED,
      isReconnecting: this.status === CONNECTIVITY_STATUS.RECONNECTING,
      isOffline: this.isOffline(),
      failureCount: this.failureCount,
      lastConnectedAt: this.lastConnectedAt,
      lastCheckedAt: this.lastCheckedAt,
      nextRetryCountdown: this.nextRetryCountdown,
      lastError: this.lastError,
    };
  }

  isOffline() {
    return this.status === CONNECTIVITY_STATUS.DISCONNECTED || this.status === CONNECTIVITY_STATUS.RECONNECTING;
  }

  getStatus() {
    return this.status;
  }

  getApiBaseUrl() {
    return env.apiBaseUrl;
  }

  /**
   * Run a lightweight health probe to verify Spring Boot availability.
   * Uses lightweight /api/public/health or /actuator/health/liveness with an AbortController.
   */
  checkHealthNow({ force = false, initial = false } = {}) {
    // If a check is already in-flight, reuse it (Prevent duplicate concurrent health checks - Req 6)
    if (this.inFlightProbe) {
      return this.inFlightProbe;
    }

    const previousStatus = this.status;
    if (previousStatus === CONNECTIVITY_STATUS.CONNECTED) {
      this.status = CONNECTIVITY_STATUS.CONNECTED;
    } else if (initial && !force && previousStatus === CONNECTIVITY_STATUS.CONNECTING) {
      // Keep initial startup probe in CONNECTING state so healthy boot doesn't flash "Connection restored".
      this.status = CONNECTIVITY_STATUS.CONNECTING;
    } else {
      this.status = CONNECTIVITY_STATUS.RECONNECTING;
    }
    this.notify();

    this.clearScheduledTimers();

    this.inFlightProbe = (async () => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS) : null;

      const baseUrl = this.getApiBaseUrl();
      // Primary probe: lightweight public health summary
      const probeUrl = `${baseUrl}/api/public/health?_t=${Date.now()}`;

      try {
        const response = await fetch(probeUrl, {
          method: 'GET',
          headers: {
            Accept: 'application/json, */*',
            'X-Health-Check': 'true',
          },
          signal: controller?.signal,
          cache: 'no-store',
        });

        if (timeoutId) clearTimeout(timeoutId);

        // Consider 2xx response as UP (or any successful response from Spring Boot)
        if (response.ok || (response.status >= 200 && response.status < 400)) {
          this.handleSuccess(previousStatus);
          return true;
        }

        // 502, 503, 504 are backend outages
        const error = new Error(`Health check returned HTTP ${response.status}`);
        error.status = response.status;
        this.handleFailure(error, previousStatus);
        return false;
      } catch (err) {
        if (timeoutId) clearTimeout(timeoutId);
        const isAbort = err?.name === 'AbortError';
        const failureErr = isAbort ? new Error('Health check request timed out') : err;
        this.handleFailure(failureErr, previousStatus);
        return false;
      } finally {
        this.inFlightProbe = null;
      }
    })();

    return this.inFlightProbe;
  }

  handleSuccess(previousStatus) {
    const wasOffline = previousStatus === CONNECTIVITY_STATUS.DISCONNECTED || previousStatus === CONNECTIVITY_STATUS.RECONNECTING;
    this.status = CONNECTIVITY_STATUS.CONNECTED;
    this.failureCount = 0;
    this.lastConnectedAt = new Date();
    this.lastCheckedAt = new Date();
    this.lastError = null;
    this.nextRetryCountdown = 0;
    this.nextRetryTimestamp = 0;

    this.clearScheduledTimers();

    // Schedule next routine background heartbeat
    this.scheduleHeartbeat();

    this.notify();

    // If we reconnected from a prior offline state, notify application components
    if (wasOffline && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('taxzilla:backend_reconnected', {
          detail: {
            timestamp: Date.now(),
            lastConnectedAt: this.lastConnectedAt,
          },
        })
      );
    }
  }

  /** Next routine probe. A hidden tab skips probes; the focus / visibility handlers probe as soon as it is used again. */
  scheduleHeartbeat() {
    this.heartbeatTimerId = setTimeout(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.scheduleHeartbeat();
        return;
      }
      this.checkHealthNow();
    }, HEARTBEAT_INTERVAL_MS);
  }

  handleFailure(error, previousStatus) {
    this.failureCount += 1;
    this.lastCheckedAt = new Date();
    this.lastError = error;
    this.status = CONNECTIVITY_STATUS.DISCONNECTED;

    this.clearScheduledTimers();

    // Calculate exponential backoff: 1s, 2s, 4s, 8s, 15s max (Req 4)
    const backoffIndex = Math.min(this.failureCount - 1, BACKOFF_SCHEDULE_MS.length - 1);
    const delayMs = BACKOFF_SCHEDULE_MS[Math.max(0, backoffIndex)] || MAX_BACKOFF_MS;

    this.nextRetryTimestamp = Date.now() + delayMs;
    this.nextRetryCountdown = Math.ceil(delayMs / 1000);

    this.notify();

    if (previousStatus === CONNECTIVITY_STATUS.CONNECTED && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('taxzilla:backend_disconnected', {
          detail: {
            error,
            failureCount: this.failureCount,
            nextRetryInMs: delayMs,
          },
        })
      );
    }

    // Start 1-second countdown ticker for UI
    this.countdownIntervalId = setInterval(() => {
      const remainingMs = Math.max(0, this.nextRetryTimestamp - Date.now());
      this.nextRetryCountdown = Math.ceil(remainingMs / 1000);
      this.notify();

      if (remainingMs <= 0) {
        clearInterval(this.countdownIntervalId);
        this.countdownIntervalId = null;
      }
    }, 1000);

    // Schedule next probe
    this.scheduledTimerId = setTimeout(() => {
      if (this.countdownIntervalId) {
        clearInterval(this.countdownIntervalId);
        this.countdownIntervalId = null;
      }
      this.checkHealthNow();
    }, delayMs);
  }

  /**
   * Called by Axios or Fetch interceptors when an API request fails with network error / 502 / 503 / 504 / timeout.
   */
  reportFailure(error) {
    // If already checking or disconnected, avoid redundant checks
    if (this.inFlightProbe) return;

    const isNetworkError =
      error?.code === 'ECONNREFUSED' ||
      error?.code === 'ERR_NETWORK' ||
      error?.message?.includes('Network Error') ||
      error?.message?.includes('Failed to fetch') ||
      error?.message?.includes('NetworkError') ||
      error?.name === 'TypeError' ||
      [502, 503, 504].includes(error?.status || error?.response?.status);

    if (isNetworkError) {
      // Immediate probe to confirm offline status if currently considered connected
      if (this.status === CONNECTIVITY_STATUS.CONNECTED) {
        this.checkHealthNow();
      }
    }
  }

  /**
   * Called by interceptors when an actual API response succeeds.
   */
  reportSuccess() {
    if (this.status !== CONNECTIVITY_STATUS.CONNECTED) {
      this.handleSuccess(this.status);
    }
  }

  clearScheduledTimers() {
    if (this.scheduledTimerId) {
      clearTimeout(this.scheduledTimerId);
      this.scheduledTimerId = null;
    }
    if (this.countdownIntervalId) {
      clearInterval(this.countdownIntervalId);
      this.countdownIntervalId = null;
    }
    if (this.heartbeatTimerId) {
      clearTimeout(this.heartbeatTimerId);
      this.heartbeatTimerId = null;
    }
  }

  destroy() {
    this.clearScheduledTimers();
    this.listeners.clear();
    this.initialized = false;
  }
}

export const backendConnectivityManager = new BackendConnectivityManager();
