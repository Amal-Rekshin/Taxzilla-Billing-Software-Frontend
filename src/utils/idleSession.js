/**
 * Shared 24-hour inactivity tracking and cross-tab session synchronization utilities.
 * Stored timestamps reflect real user input (never background API polling).
 */

export const LAST_ACTIVITY_KEY = 'taxzilla_last_activity_at';
export const SIGNED_OUT_REASON_KEY = 'taxzilla_signed_out_reason';
export const CROSS_TAB_LOGOUT_EVENT_KEY = 'taxzilla_auth_logout_at';
export const CROSS_TAB_LOGOUT_REASON_KEY = 'taxzilla_cross_tab_logout_reason';
export const TIMEOUT_MINUTES_KEY = 'taxzilla_session_timeout_minutes';

export const DEFAULT_IDLE_TIMEOUT_MINUTES = 1440; // 24 hours
export const DEFAULT_IDLE_TIMEOUT_MS = DEFAULT_IDLE_TIMEOUT_MINUTES * 60_000; // 86,400,000 ms

export function clampTimeoutMinutes(value) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return DEFAULT_IDLE_TIMEOUT_MINUTES;
  return Math.min(1440, Math.max(5, n));
}

export function getConfiguredTimeoutMinutes() {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_IDLE_TIMEOUT_MINUTES;
    const raw = localStorage.getItem(TIMEOUT_MINUTES_KEY);
    if (!raw) return DEFAULT_IDLE_TIMEOUT_MINUTES;
    return clampTimeoutMinutes(raw);
  } catch {
    return DEFAULT_IDLE_TIMEOUT_MINUTES;
  }
}

export function setConfiguredTimeoutMinutes(minutes) {
  const clamped = clampTimeoutMinutes(minutes);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TIMEOUT_MINUTES_KEY, String(clamped));
    }
  } catch {}
  return clamped;
}

export function readLastActivity() {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const v = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

export function writeLastActivity(timestamp = Date.now()) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(timestamp));
    }
  } catch {}
}

export function clearLastActivity() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(LAST_ACTIVITY_KEY);
    }
  } catch {}
}

/** Records a fresh meaningful user interaction timestamp (e.g. on login or UI input). */
export function markUserActivity(now = Date.now()) {
  writeLastActivity(now);
}

/** True when the last user activity (across any tab) has reached or exceeded the configured idle timeout. */
export function isIdleExpired(now, lastActivity, timeoutMinutes = DEFAULT_IDLE_TIMEOUT_MINUTES) {
  return lastActivity > 0 && now - lastActivity >= clampTimeoutMinutes(timeoutMinutes) * 60_000;
}

/** Checks whether the active browser session has reached the configured idle timeout (defaults to 24h). */
export function isIdleExpiredNow(now = Date.now()) {
  return isIdleExpired(now, readLastActivity(), getConfiguredTimeoutMinutes());
}

export function formatIdleExpirationMessage(timeoutMinutes = DEFAULT_IDLE_TIMEOUT_MINUTES) {
  const mins = clampTimeoutMinutes(timeoutMinutes);
  if (mins === 1440) {
    return 'Your session expired after 24 hours of inactivity. Please sign in again.';
  }
  if (mins >= 60 && mins % 60 === 0) {
    const hrs = mins / 60;
    return `Your session expired after ${hrs} hour${hrs === 1 ? '' : 's'} of inactivity. Please sign in again.`;
  }
  return `You were signed out after ${mins} minutes without activity. Please sign in again.`;
}

export function recordSignedOutReason(reason) {
  if (!reason) return;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(SIGNED_OUT_REASON_KEY, reason);
    }
  } catch {}
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CROSS_TAB_LOGOUT_REASON_KEY, reason);
    }
  } catch {}
}

export function consumeSignedOutReason() {
  let reason = '';
  try {
    if (typeof sessionStorage !== 'undefined') {
      reason = sessionStorage.getItem(SIGNED_OUT_REASON_KEY) || '';
      sessionStorage.removeItem(SIGNED_OUT_REASON_KEY);
    }
  } catch {}
  try {
    if (typeof localStorage !== 'undefined') {
      const crossTab = localStorage.getItem(CROSS_TAB_LOGOUT_REASON_KEY) || '';
      localStorage.removeItem(CROSS_TAB_LOGOUT_REASON_KEY);
      if (!reason && crossTab) reason = crossTab;
    }
  } catch {}
  return reason;
}

export function broadcastCrossTabLogout(reason = '') {
  if (reason) {
    recordSignedOutReason(reason);
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CROSS_TAB_LOGOUT_EVENT_KEY, String(Date.now()));
    }
  } catch {}
}
