/**
 * Platform setting Security ▸ Session timeout (minutes), defaulting to 1440 minutes (24 hours).
 *
 * Background token refreshes and polling never reset the timer — only meaningful user input in any
 * browser tab resets `LAST_ACTIVITY_KEY`. When idle time reaches the configured timeout (24 hours by
 * default), all tabs clear auth state, revoke the session, and redirect to the login page with an
 * expiration notice.
 */
import { useEffect } from 'react';
import api from '../services/api';
import {
  broadcastCrossTabLogout,
  clearLastActivity,
  clampTimeoutMinutes,
  CROSS_TAB_LOGOUT_EVENT_KEY,
  DEFAULT_IDLE_TIMEOUT_MINUTES,
  formatIdleExpirationMessage,
  getConfiguredTimeoutMinutes,
  isIdleExpired,
  LAST_ACTIVITY_KEY,
  readLastActivity,
  recordSignedOutReason,
  setConfiguredTimeoutMinutes,
  SIGNED_OUT_REASON_KEY,
  writeLastActivity,
} from '../utils/idleSession';

export {
  LAST_ACTIVITY_KEY,
  SIGNED_OUT_REASON_KEY,
  DEFAULT_IDLE_TIMEOUT_MINUTES,
  clampTimeoutMinutes,
  clearLastActivity,
  isIdleExpired,
};

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'click', 'scroll'];
const WRITE_THROTTLE_MS = 15_000;
const CHECK_EVERY_MS = 30_000;

/**
 * Signs the user out after the platform's idle timeout (default 24 hours).
 * Inactive while `enabled` is false (nobody signed in).
 */
export function useIdleTimeout({ enabled, onTimeout }) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;
    let timeoutMinutes = getConfiguredTimeoutMinutes() || DEFAULT_IDLE_TIMEOUT_MINUTES;
    let cancelled = false;
    let triggered = false;
    let lastWrite = 0;

    // Keep an existing timestamp across reloads (a reload after sleeping must not forgive idle time);
    // a fresh login starts a new timestamp.
    if (!readLastActivity()) {
      writeLastActivity(Date.now());
    }

    const triggerTimeout = (reason) => {
      if (cancelled || triggered) return;
      triggered = true;
      const message = reason || formatIdleExpirationMessage(timeoutMinutes);
      recordSignedOutReason(message);
      broadcastCrossTabLogout(message);
      onTimeout?.({ reason: message, isIdleTimeout: true });
    };

    const onActivity = () => {
      if (triggered) return;
      const now = Date.now();
      // If already expired before this delayed interaction, expire immediately instead of forgiving idle time.
      if (isIdleExpired(now, readLastActivity(), timeoutMinutes)) {
        triggerTimeout();
        return;
      }
      if (now - lastWrite < WRITE_THROTTLE_MS) return;
      lastWrite = now;
      writeLastActivity(now);
    };
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));

    const check = () => {
      if (isIdleExpired(Date.now(), readLastActivity(), timeoutMinutes)) {
        triggerTimeout();
      }
    };

    const handleStorage = (e) => {
      if (cancelled || triggered) return;
      if (e?.key === CROSS_TAB_LOGOUT_EVENT_KEY) {
        triggered = true;
        onTimeout?.({ fromCrossTab: true });
      } else if (e?.key === LAST_ACTIVITY_KEY && e.newValue) {
        const ts = Number(e.newValue);
        if (Number.isFinite(ts) && ts > lastWrite) {
          lastWrite = ts;
        }
      }
    };

    const timer = window.setInterval(check, CHECK_EVERY_MS);
    api.public
      ?.getPlatformStatus?.()
      .then((s) => {
        if (!cancelled && s?.sessionTimeoutMinutes) {
          timeoutMinutes = setConfiguredTimeoutMinutes(s.sessionTimeoutMinutes);
        }
      })
      .catch(() => {}) // keep configured/24h default
      .finally(() => {
        if (!cancelled) check();
      });

    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    window.addEventListener('storage', handleStorage);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('storage', handleStorage);
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
    };
  }, [enabled, onTimeout]);
}

export default useIdleTimeout;
