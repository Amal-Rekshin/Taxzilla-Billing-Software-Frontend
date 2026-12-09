// Sale Invoice list "Actions" menu: renders the server's per-row `allowedActions`.
// The rules themselves live in one place, the backend's InvoiceActionPolicy (it also refuses a disallowed call
// with 409 + reason code). Nothing here decides whether an action is allowed.

import { getUserFriendlyErrorMessage } from './userFriendlyMessages';

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const round2 = (v) => Math.round(num(v) * 100) / 100;

export const isCancelledInvoice = (row) => String(row?.status || '').toLowerCase() === 'cancelled';

/** Menu label of each server action key. SHARE is the row's Share icon; PRINT drives the Print icon too. */
export const ACTION_LABELS = Object.freeze({
  EDIT: 'View/Edit',
  GENERATE_EINVOICE: 'Generate e-Invoice',
  RECEIVE_PAYMENT: 'Receive Payment',
  CONVERT_TO_RETURN: 'Convert To Return',
  PREVIEW_CHALLAN: 'Preview Delivery Challan',
  CANCEL: 'Cancel Invoice',
  DELETE: 'Delete',
  DUPLICATE: 'Duplicate',
  OPEN_PDF: 'Open PDF',
  PREVIEW: 'Preview',
  PRINT: 'Print',
  VIEW_HISTORY: 'View History',
  SHARE: 'Share',
});

const ENABLED = { state: 'ENABLED' };
const NOT_ON_SERVER = { state: 'HIDDEN', code: 'NOT_SAVED', reason: 'This invoice is not saved on the server yet' };

/**
 * State of one action for a row: { state: ENABLED | DISABLED | HIDDEN | VIEW_ONLY, code?, reason? }.
 * A row without `allowedActions` exists only in this browser (not saved yet): only the actions that need no
 * server record are offered (edit the draft, duplicate, preview, print).
 */
export function actionState(row, key) {
  const fromServer = row?.allowedActions?.[key];
  if (fromServer) return fromServer;
  if (row?.allowedActions) return NOT_ON_SERVER;
  return ['EDIT', 'DUPLICATE', 'PREVIEW', 'PRINT'].includes(key) ? ENABLED : NOT_ON_SERVER;
}

/** Reason the action cannot run now, or null when it can (VIEW_ONLY edit counts as runnable: it opens read-only). */
export function actionBlockReason(row, key) {
  const s = actionState(row, key);
  if (s.state === 'ENABLED' || s.state === 'VIEW_ONLY') return null;
  return s.reason || 'This action is not available for this invoice';
}

/** What the menu shows for a row: labels to leave out, and disabled labels with their tooltip reason. */
export function rowMenu(row) {
  const hidden = [];
  const disabled = {};
  for (const [key, label] of Object.entries(ACTION_LABELS)) {
    const s = actionState(row, key);
    if (s.state === 'HIDDEN') hidden.push(label);
    else if (s.state === 'DISABLED') disabled[label] = s.reason || 'Not available';
  }
  return { hidden, disabled };
}

/** Server messages for refused actions start with their reason code ("PAYMENTS_ALLOCATED: …"); show user-friendly business text. */
export const readableError = (err) => {
  const raw = String(err?.message || err || 'Server error').replace(/^[A-Z][A-Z_]+:\s*/, '');
  return getUserFriendlyErrorMessage(raw);
};

/**
 * Sorts rows newest first (same order as compareInvoicesNewestFirst) without re-parsing dates inside the comparator:
 * each row's date and number sequence are read once, so 13k rows cost 13k parses instead of ~400k.
 */
export function sortInvoicesNewestFirst(rows, parseDate) {
  const seqOf = (r) => {
    const m = String(r?.docNo || r?.invoiceNo || r?.invoiceNum || '').match(/(\d+)\s*$/);
    return m ? parseInt(m[1], 10) : 0;
  };
  const keyed = (Array.isArray(rows) ? rows : []).map((row, i) => ({
    row,
    i,
    t: parseDate(row?.rawDate || row?.date)?.getTime() ?? 0,
    seq: seqOf(row),
  }));
  keyed.sort((a, b) => (b.t - a.t) || (b.seq - a.seq) || (a.i - b.i));
  return keyed.map((k) => k.row);
}

/** Newest first: invoice date desc, then invoice-number sequence desc. */
export function compareInvoicesNewestFirst(a, b, parseDate) {
  const da = parseDate(a?.rawDate || a?.date)?.getTime() ?? 0;
  const db = parseDate(b?.rawDate || b?.date)?.getTime() ?? 0;
  if (da !== db) return db - da;
  const seq = (r) => {
    const m = String(r?.docNo || r?.invoiceNo || r?.invoiceNum || '').match(/(\d+)\s*$/);
    return m ? parseInt(m[1], 10) : 0;
  };
  return seq(b) - seq(a);
}

/**
 * Status is derived, never trusted blindly: Cancelled > Paid (nothing due) > Overdue (due date passed)
 * > Partial (something received) > Unpaid. A draft stays a draft. Never returns an empty value.
 * @param {(raw: any) => Date|null} parseDate parser for the display/ISO due date
 */
export function deriveInvoiceStatus(row, parseDate, now = new Date()) {
  const raw = String(row?.status || '').trim().toLowerCase();
  if (raw === 'cancelled' || raw === 'canceled') return 'Cancelled';
  if (raw === 'draft') return 'Draft';
  if (raw === 'converted') return 'Converted';
  const total = num(row?.total);
  const received = num(row?.received ?? row?.paidAmount);
  const balance = row?.balance !== undefined && row?.balance !== null ? num(row.balance) : Math.max(0, total - received);
  if (balance <= 0 && (total > 0 || received > 0)) return 'Paid';
  if (balance > 0) {
    const due = parseDate?.(row?.dueDate || row?.rawDueDate);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (due && due.getTime() < startOfToday) return 'Overdue';
    if (received > 0) return 'Partial';
  }
  return 'Unpaid';
}

/** "Cash" on an invoice where nothing was received is really a credit sale. */
export function displayPaymentType(row) {
  const raw = row?.paymentType || row?.paymentMode || '';
  const received = num(row?.received ?? row?.paidAmount);
  if (!raw) return received > 0 ? 'Cash' : 'Credit';
  if (/^cash$/i.test(raw) && received <= 0 && num(row?.balance) > 0 && !isCancelledInvoice(row)) return 'Credit';
  return raw;
}
