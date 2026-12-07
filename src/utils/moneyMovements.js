import { formatDateDisplay } from './dateUtils';

/**
 * How money reached each document. The server records money received or paid with a document as a Payment too, so
 * adding a document's paid amount to the payments would count it twice.
 */
const num = (v) => Number(v || 0) || 0;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const day = (d) => {
  const raw = String(d?.rawDate || d?.date || '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? formatDateDisplay(raw.slice(0, 10)) : raw.slice(0, 10);
};
const paidOf = (doc) => num(doc?.paidAmount ?? doc?.received);

export const isCancelledDoc = (doc) => /^cancel/i.test(String(doc?.status || ''));

/**
 * @returns {{unexplained: (doc) => number, sameDay: (doc) => number, leftover: (payment) => number}}
 *   unexplained: money on the document that no payment accounts for (a row saved without a payment record)
 *   sameDay:     money paid on the document's own date (its payments of that day, plus the unexplained part)
 *   leftover:    the part of a payment that is not already counted in some document's sameDay
 */
export function linkPayments(docs, payments) {
  const byId = new Map((docs || []).filter((d) => d?.id).map((d) => [String(d.id), d]));
  const settled = new Map();
  const same = new Map();
  const rest = new Map();
  (payments || []).forEach((p) => {
    let remaining = num(p.total ?? p.amount);
    Object.entries(p.allocations || {}).forEach(([docId, amount]) => {
      const doc = byId.get(String(docId));
      if (!doc) return;
      settled.set(String(docId), num(settled.get(String(docId))) + num(amount));
      if (day(doc) !== day(p)) return;
      const used = Math.min(remaining, num(amount));
      same.set(String(docId), num(same.get(String(docId))) + used);
      remaining -= used;
    });
    rest.set(p, round2(remaining));
  });
  const unexplained = (doc) => round2(Math.max(0, paidOf(doc) - num(settled.get(String(doc?.id)))));
  return {
    unexplained,
    sameDay: (doc) => round2(num(same.get(String(doc?.id))) + unexplained(doc)),
    leftover: (payment) => num(rest.get(payment)),
  };
}
