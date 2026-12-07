/**
 * UPI ID validation and NPCI "upi://pay" deep links. Mirrors the backend's UpiPaymentLink so the form rejects what the
 * server would reject, and invoice prints build the same link the UPI QR tab shows.
 */

/** Handle (2-256 of letters, digits, dot, hyphen, underscore) @ PSP handle (2-64 letters). Same as the backend. */
export const UPI_ID_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
export const MAX_UPI_ID_LENGTH = 100;
export const MAX_UPI_PAYEE_NAME_LENGTH = 100;
export const MAX_UPI_NOTE_LENGTH = 50;
export const UPI_QR_SOURCE = Object.freeze({ GENERATED: 'GENERATED', UPLOADED: 'UPLOADED' });

export const INVALID_UPI_ID_MESSAGE =
  "Enter a valid UPI ID such as yourname@okhdfcbank (letters, digits, '.', '-' or '_', then @ and the bank handle)";

/** Trimmed, lower-case UPI ID, or '' when blank. Does not validate. */
export function normalizeUpiId(value) {
  return String(value ?? '').trim().toLowerCase();
}

/** '' when the value is blank (UPI ID is optional) or valid; otherwise the error message to show. */
export function validateUpiId(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';
  if (v.length > MAX_UPI_ID_LENGTH || !UPI_ID_REGEX.test(v)) return INVALID_UPI_ID_MESSAGE;
  return '';
}

/** '' when the payee name is acceptable; otherwise the error message. */
export function validateUpiPayeeName(value) {
  const v = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (v.length > MAX_UPI_PAYEE_NAME_LENGTH) return `UPI payee name must be at most ${MAX_UPI_PAYEE_NAME_LENGTH} characters`;
  return '';
}

/**
 * Validates an optional fixed amount typed by the user. Returns { amount: number|null, error: string }.
 * Blank is an open-amount QR (amount null).
 */
export function parseUpiAmount(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return { amount: null, error: '' };
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return { amount: null, error: 'Enter an amount with at most 2 decimal places' };
  const amount = Number(raw);
  if (!(amount > 0)) return { amount: null, error: 'Amount must be greater than zero' };
  if (amount > 999999999999.99) return { amount: null, error: 'Amount is too large' };
  return { amount, error: '' };
}

/** RFC 3986 query-value encoding: like encodeURIComponent, plus !'()* encoded, and '@' kept (as the backend does). */
export function encodeUpiValue(value) {
  return encodeURIComponent(String(value))
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%40/g, '@');
}

/**
 * upi://pay?pa={upiId}&pn={payeeName}&cu=INR[&am={amount}][&tn={note}], or '' when the UPI ID is missing/invalid.
 * Amounts <= 0 are left out (open-amount QR); a note is cut to 50 characters.
 */
export function buildUpiLink({ upiId, payeeName, amount = null, note = '' }) {
  const pa = normalizeUpiId(upiId);
  if (!pa || validateUpiId(pa)) return '';
  const pn = String(payeeName ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_UPI_PAYEE_NAME_LENGTH) || pa;
  let link = `upi://pay?pa=${encodeUpiValue(pa)}&pn=${encodeUpiValue(pn)}&cu=INR`;
  const am = Math.round((Number(amount) || 0) * 100) / 100;
  if (am > 0) link += `&am=${am.toFixed(2)}`;
  const tn = String(note ?? '').trim().slice(0, MAX_UPI_NOTE_LENGTH).trim();
  if (tn) link += `&tn=${encodeUpiValue(tn)}`;
  return link;
}

/** Download file name for a bank account's QR: "{bankName}-upi-qr.png", with unsafe characters replaced. */
export function upiQrFileName(bankName) {
  const base = String(bankName || 'bank')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base || 'bank'}-upi-qr.png`;
}
