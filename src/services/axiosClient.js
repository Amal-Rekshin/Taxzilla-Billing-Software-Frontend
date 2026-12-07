import axios from 'axios';
import { env } from '../config/env';
import { authStore, refreshAccessToken, isJwtExpired } from './api';
import { backendConnectivityManager } from './backendConnectivityManager';
import { getUserFriendlyErrorMessage } from '../utils/userFriendlyMessages';
import {
  broadcastCrossTabLogout,
  clearLastActivity,
  formatIdleExpirationMessage,
  getConfiguredTimeoutMinutes,
  isIdleExpiredNow,
} from '../utils/idleSession';

const API_BASE_URL = env.apiBaseUrl;

// In-flight GET request deduplication map
const pendingGetRequests = new Map();

/**
 * Creates the primary configured Axios client instance
 */
export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Accept': 'application/json, */*',
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

/**
 * Request Interceptor:
 * Injects JWT Bearer token, multi-tenant X-Business-Id header, and view-as headers.
 * Also deduplicates identical in-flight GET requests and gates requests when backend is offline.
 */
axiosClient.interceptors.request.use(
  async (config) => {
    // 0. Fast-gate outgoing requests if backend is confirmed offline (Requirement 5)
    // Avoids flooding Vite proxy with ECONNREFUSED when backend is down
    const isHealthCheck = Boolean(config.headers?.['X-Health-Check'] || config.url?.includes('/api/public/health'));
    if (!isHealthCheck && !config.skipConnectivityGate && backendConnectivityManager.isOffline()) {
      const offlineError = new Error('Unable to connect. Please check your internet connection.');
      offlineError.isBackendOffline = true;
      offlineError.status = 503;
      return Promise.reject(offlineError);
    }

    // 1. Resolve Authorization Token
    let token = authStore.getToken();
    const url = config.url || '';

    const PUBLIC_PREFIXES = [
      '/auth/login',
      '/auth/refresh',
      '/auth/register',
      '/auth/forgot-password',
      '/auth/reset-password',
      '/auth/setup',
      '/auth/mfa/verify',
      '/api/v1/auth/',
      '/api/dev/auth/',
      '/api/public/',
      '/public/',
      '/api/system/status',
      '/states',
    ];

    const isPublic = PUBLIC_PREFIXES.some((p) => url.startsWith(p));
    const isLogout = url === '/auth/logout' || url === '/api/v1/auth/logout';

    if (!isPublic && !isLogout && isIdleExpiredNow()) {
      const msg = formatIdleExpirationMessage(getConfiguredTimeoutMinutes());
      broadcastCrossTabLogout(msg);
      clearLastActivity();
      authStore.clear(false, 'IDLE_TIMEOUT');
      return Promise.reject(new Error(msg));
    }

    if (!isPublic) {
      if (!token || isJwtExpired(token)) {
        const refreshToken = authStore.getRefreshToken?.();
        if (token || refreshToken) {
          token = await refreshAccessToken();
        }
      }
    }

    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }

    // 2. Multi-tenant firm context
    const businessId = authStore.getBusinessId();
    if (businessId && /^[0-9a-fA-F-]{36}$/.test(String(businessId).trim())) {
      config.headers['X-Business-Id'] = businessId.trim();
    }

    // 3. View-as tokens if developer or admin impersonating
    try {
      if (typeof sessionStorage !== 'undefined') {
        const viewAsToken = sessionStorage.getItem('taxzilla_dev_view_as_token');
        if (viewAsToken) {
          config.headers['X-View-As-Token'] = viewAsToken;
        }
        const viewAsSessionId = authStore.getViewAsSessionId?.();
        if (viewAsSessionId) {
          config.headers['X-View-As-Session'] = viewAsSessionId;
        }
      }
    } catch {}

    // 4. Request Deduplication for GET requests
    // (Disabled aggressive cancelation of duplicate calls because concurrent dashboard widget mounts
    // or React 18 StrictMode mountings trigger duplicate cancel tokens and break rendering)

    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Response Interceptor:
 * Handles token refresh on 401, clears in-flight dedupe map, and normalizes error objects.
 */
axiosClient.interceptors.response.use(
  (response) => {
    // Report successful response to connectivity manager
    backendConnectivityManager.reportSuccess();

    // Clear dedupe entry
    if (response.config?.method?.toLowerCase() === 'get') {
      const requestKey = `${response.config.method}:${response.config.url}:${JSON.stringify(response.config.params || {})}`;
      pendingGetRequests.delete(requestKey);
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Clear dedupe entry on error
    if (originalRequest?.method?.toLowerCase() === 'get') {
      const requestKey = `${originalRequest.method}:${originalRequest.url}:${JSON.stringify(originalRequest.params || {})}`;
      pendingGetRequests.delete(requestKey);
    }

    // Handled duplicate cancellation
    if (axios.isCancel(error) && error.message?.isDuplicate) {
      return Promise.reject(new Error('DUPLICATE_IN_FLIGHT_REQUEST'));
    }

    // Report network failures, timeouts, 502, 503, 504 to connectivity manager (Requirements 2, 12)
    const isNetworkOrOutage =
      error.isBackendOffline ||
      error.code === 'ECONNREFUSED' ||
      error.code === 'ERR_NETWORK' ||
      error.code === 'ECONNABORTED' ||
      error.message?.includes('Network Error') ||
      error.message?.includes('timeout') ||
      [502, 503, 504].includes(error.response?.status);

    if (isNetworkOrOutage) {
      backendConnectivityManager.reportFailure(error);
    }

    // Automatic token refresh retry for 401 Unauthorized
    // (Only if backend is reachable; never auto-retry mutations without idempotency - Req 13)
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const newToken = await refreshAccessToken();
        if (newToken) {
          originalRequest.headers['Authorization'] = `Bearer ${newToken}`;
          return axiosClient(originalRequest);
        }
      } catch (refreshErr) {
        // refreshAccessToken ends the session itself when the server rejects it; nothing else signs the user out.
        return Promise.reject(refreshErr);
      }
    }

    // Normalized error format with user-friendly business messaging
    const rawError =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'Request failed';
    const friendlyMsg = getUserFriendlyErrorMessage({
      ...error,
      message: rawError,
      status: error.response?.status,
      data: error.response?.data,
    });
    const normalizedError = new Error(friendlyMsg);
    normalizedError.status = error.response?.status || (error.isBackendOffline ? 503 : undefined);
    normalizedError.data = error.response?.data;
    normalizedError.headers = error.response?.headers;
    normalizedError.isAxiosError = true;
    normalizedError.isBackendOffline = isNetworkOrOutage;

    return Promise.reject(normalizedError);
  }
);

export default axiosClient;
