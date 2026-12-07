const DAY_MS = 86_400_000;

/**
 * Resolves a date-only string ('YYYY-MM-DD' -> end of local day 23:59:59.999),
 * ISO datetime string, numeric epoch ms, or Date into an epoch millisecond timestamp.
 */
export function parseExpiryTargetMs(target, fallbackDays = null) {
  if (target !== null && target !== undefined && target !== '') {
    if (target instanceof Date) {
      return Number.isNaN(target.getTime()) ? null : target.getTime();
    }
    const raw = String(target).trim();
    const dateOnlyMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]) - 1;
      const day = Number(dateOnlyMatch[3]);
      return new Date(year, month, day, 23, 59, 59, 999).getTime();
    }
    const numeric = typeof target === 'number' || /^\d+$/.test(raw) ? Number(raw) : NaN;
    const d = Number.isFinite(numeric) ? new Date(numeric) : new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      return d.getTime();
    }
  }
  if (fallbackDays === 0) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
  }
  return null;
}

/** True when remaining validity is less than 1 full day and not yet expired. */
export function isSubDayExpiry(target, daysRemaining = null, nowMs = Date.now()) {
  const targetMs = parseExpiryTargetMs(target, daysRemaining);
  if (targetMs !== null) {
    const diff = targetMs - nowMs;
    return diff > 0 && diff < DAY_MS;
  }
  return daysRemaining === 0;
}

/**
 * Formats remaining milliseconds into hours (when >= 1h), minutes, seconds:
 * e.g. "07h 45m 12s" or "45m 12s".
 */
export function formatSubDayCountdown(remainingMs) {
  const safe = Math.max(0, Math.floor(Number(remainingMs) || 0));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return `${hh}h ${mm}m ${ss}s`;
  }
  return `${mm}m ${ss}s`;
}
