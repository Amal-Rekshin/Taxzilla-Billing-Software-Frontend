/**
 * dueDate.js
 * computeDueDate(date, terms): the due date implied by a payment term.
 *
 *   computeDueDate('2026-11-24', 'Net 14 days') -> '2026-12-08'
 *   computeDueDate('2026-11-24', '30 Days')     -> '2026-12-24'
 *   computeDueDate('2026-11-24', 'Due on Receipt') -> '2026-11-24'
 *
 * Calendar arithmetic is done in UTC so daylight-saving changes and the viewer's time zone can
 * never shift the result by a day. Returns '' when the date or the terms cannot be understood,
 * so callers keep whatever due date the user already has instead of overwriting it.
 */

const pad = (n) => String(n).padStart(2, '0');

/** Parses 'YYYY-MM-DD', 'DD-MM-YYYY', 'DD/MM/YYYY' or a Date into { y, m, d } (m is 1-12), else null. */
export function parseCalendarDate(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return { y: value.getFullYear(), m: value.getMonth() + 1, d: value.getDate() };
  }
  const s = String(value ?? '').trim();
  let y;
  let m;
  let d;
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    [, y, m, d] = match;
  } else if ((match = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/))) {
    [, d, m, y] = match;
  } else {
    return null;
  }
  y = Number(y);
  m = Number(m);
  d = Number(d);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return { y, m, d };
}

/** Number of days a payment term allows, or null when the term is not understood. */
export function parseTermDays(terms) {
  const text = String(terms ?? '').trim();
  if (!text) return null;
  if (/receipt|immediate|advance|\bcod\b|\bcash\b|due now/i.test(text)) return 0;
  const match = text.match(/(\d{1,4})/);
  return match ? Number(match[1]) : null;
}

/** Due date as 'YYYY-MM-DD' for an invoice date and payment term; '' when either is unusable. */
export function computeDueDate(date, terms) {
  const base = parseCalendarDate(date);
  const days = parseTermDays(terms);
  if (!base || days === null) return '';
  const due = new Date(Date.UTC(base.y, base.m - 1, base.d + days));
  return `${due.getUTCFullYear()}-${pad(due.getUTCMonth() + 1)}-${pad(due.getUTCDate())}`;
}
