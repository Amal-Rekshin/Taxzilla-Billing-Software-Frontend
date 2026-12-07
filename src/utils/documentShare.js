// Sharing a saved document with its party by Email or WhatsApp (Settings ▸ Transaction Message).
// The server picks the recipient from the party record (never from the row or a cache), builds the message, creates a
// secure expiring PDF link and, for e-mail, queues it in Taxzilla's email outbox. This module maps list document types
// to the share API, reads its error codes, and opens WhatsApp without being caught by pop-up blockers.

import api from '../services/api';

/** Share API type for a list docType or a backend type; null when the type cannot be shared. */
const SHARE_TYPES = {
  sale: 'sale-invoice', invoice: 'sale-invoice', 'sale-invoice': 'sale-invoice', sale_invoice: 'sale-invoice', pos: 'sale-invoice',
  estimate: 'estimate', quotation: 'estimate',
  proforma: 'proforma', 'proforma-invoice': 'proforma', proforma_invoice: 'proforma',
  'sale-order': 'sale-order', sale_order: 'sale-order', order: 'sale-order',
  challan: 'delivery-challan', 'delivery-challan': 'delivery-challan', delivery_challan: 'delivery-challan',
  'sale-return': 'credit-note', sale_return: 'credit-note', 'credit-note': 'credit-note', credit_note: 'credit-note',
  purchase: 'purchase-bill', bill: 'purchase-bill', 'purchase-bill': 'purchase-bill', purchase_bill: 'purchase-bill',
  'purchase-order': 'purchase-order', purchase_order: 'purchase-order',
  'purchase-return': 'debit-note', purchase_return: 'debit-note', 'debit-note': 'debit-note', debit_note: 'debit-note',
  'payment-in': 'payment-in', payment_in: 'payment-in', 'payment-receipt': 'payment-in',
  'payment-out': 'payment-out', payment_out: 'payment-out',
};

export function shareTypeFor(docType, row) {
  const candidates = [row?.backendType, row?.rawType, docType];
  for (const c of candidates) {
    if (!c) continue;
    const key = String(c).trim().toLowerCase();
    if (SHARE_TYPES[key]) return SHARE_TYPES[key];
  }
  return null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isSavedDocumentId = (id) => UUID_RE.test(String(id || ''));

/** Preferred channel from firm settings: 'email' or 'whatsapp' (the retired SMS gateway value opened WhatsApp). */
export function normalizeMessageChannel(value) {
  const v = String(value || '').trim().toLowerCase();
  if (v === 'whatsapp' || v === 'taxzilla') return 'whatsapp';
  return 'email';
}

/**
 * { code, message } of a failed share call. The server answers "CODE: explanation" (e.g. PARTY_EMAIL_MISSING); the raw
 * body is used so the explanation reaches the user unchanged.
 */
export function shareError(err) {
  const raw = String(err?.data?.message || err?.data?.error || err?.message || 'The document could not be shared.');
  const m = raw.match(/^([A-Z][A-Z_]+):\s*([\s\S]*)$/);
  if (m) return { code: m[1], message: m[2], status: err?.status };
  if (err?.status === 403) return { code: 'FORBIDDEN', message: 'You do not have permission to share this document.', status: 403 };
  if (err?.status === 404) return { code: 'NOT_FOUND', message: 'This document could not be found in the current firm.', status: 404 };
  return { code: 'ERROR', message: raw, status: err?.status };
}

/** Errors the user fixes by editing the party: the field to edit, or null. */
export function contactFieldFor(code) {
  if (code === 'PARTY_EMAIL_MISSING' || code === 'PARTY_EMAIL_INVALID') return 'email';
  if (code === 'PARTY_PHONE_MISSING' || code === 'PARTY_PHONE_INVALID') return 'phone';
  return null;
}

/** Wording for a share's status; WhatsApp is never described as delivered. */
export function describeShareStatus(event) {
  const to = event?.recipient ? ` to ${event.recipient}` : '';
  switch (event?.status) {
    case 'PENDING': return { tone: 'info', text: `Email queued${to}. Sending…` };
    case 'SENT': return { tone: 'success', text: `Email sent${to}.` };
    case 'FAILED': return { tone: 'error', text: event.errorMessage || `The email${to} could not be delivered.` };
    case 'SKIPPED': return { tone: 'warning', text: event.errorMessage || 'Email for this document type is turned off by your administrator.' };
    case 'PREPARED': return { tone: 'info', text: `WhatsApp message prepared${to}.` };
    case 'WINDOW_OPENED': return { tone: 'success', text: `WhatsApp opened${to}. Send the message there; Taxzilla cannot confirm delivery.` };
    case 'POPUP_BLOCKED': return { tone: 'warning', text: 'Your browser blocked the WhatsApp window. Use “Open WhatsApp” below.' };
    default: return { tone: 'info', text: event?.status || '' };
  }
}

export async function loadShareContext(type, id) {
  return api.documentShare.context(type, id);
}

export async function sendShareEmail(type, id) {
  return api.documentShare.email(type, id);
}

/** Polls the e-mail status a few times until the outbox reports SENT / FAILED / SKIPPED. */
export async function followEmailStatus(type, id, eventId, { attempts = 4, delayMs = 2000, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let last = null;
  for (let i = 0; i < attempts; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await wait(delayMs);
    // eslint-disable-next-line no-await-in-loop
    const events = await api.documentShare.events(type, id);
    last = (Array.isArray(events) ? events : []).find((e) => e.id === eventId) || last;
    if (last && last.status !== 'PENDING') return last;
  }
  return last;
}

/**
 * WhatsApp share. A blank window is opened synchronously (inside the click) so the browser does not treat the later
 * navigation as an unsolicited pop-up; it is pointed at wa.me once the server has prepared the message, closed on
 * failure, and the outcome (OPENED / BLOCKED) is recorded. Returns { result, blocked }.
 */
export async function shareOnWhatsapp(type, id, { open = (...a) => window.open(...a) } = {}) {
  let win = null;
  try {
    win = open('', '_blank');
    if (win) win.opener = null;
  } catch {
    win = null;
  }
  let result;
  try {
    result = await api.documentShare.whatsapp(type, id);
  } catch (err) {
    try { win?.close(); } catch { /* already closed */ }
    throw err;
  }
  let blocked = !win;
  if (win) {
    try {
      win.location.href = result.whatsappUrl;
    } catch {
      blocked = true;
    }
  }
  try {
    const event = await api.documentShare.outcome(type, id, result.event.id, blocked ? 'BLOCKED' : 'OPENED');
    result = { ...result, event };
  } catch {
    /* the share itself worked; only its outcome record failed */
  }
  return { result, blocked };
}
