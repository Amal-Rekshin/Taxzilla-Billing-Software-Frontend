/**
 * gstValidation.js
 * GSTIN, HSN and invoice item-row validation shared by the company profile, party form,
 * item master and invoice forms.
 */

import { isKnownStateCode } from './gstStates';
import { parseCalendarDate } from './dueDate';

// ─── GSTIN ──────────────────────────────────────────────────────────────────
export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const GSTIN_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** The check character for the first 14 characters of a GSTIN (GST Council mod-36 algorithm). */
export function gstinChecksumChar(first14) {
  const s = String(first14 ?? '').toUpperCase();
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const idx = GSTIN_CHARSET.indexOf(s[i]);
    if (idx < 0) return '';
    const product = idx * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARSET[(36 - (sum % 36)) % 36];
}

/**
 * Full GSTIN check: 15-character pattern, a state code that exists in the GST table, and the
 * checksum digit. Blank input is valid unless `required` (unregistered buyers have no GSTIN).
 * Returns { valid, error, stateCode }.
 */
export function validateGstin(value, { required = false } = {}) {
  const gstin = String(value ?? '').trim().toUpperCase();
  if (!gstin) {
    return required
      ? { valid: false, error: 'GSTIN is required.', stateCode: '' }
      : { valid: true, error: null, stateCode: '' };
  }
  if (gstin.length !== 15) {
    return { valid: false, error: `GSTIN must be exactly 15 characters (currently ${gstin.length}).`, stateCode: '' };
  }
  if (!GSTIN_PATTERN.test(gstin)) {
    return { valid: false, error: 'Invalid GSTIN format. Expected e.g. 29AABCU9603R1ZJ.', stateCode: '' };
  }
  const stateCode = gstin.slice(0, 2);
  if (!isKnownStateCode(stateCode)) {
    return { valid: false, error: `GSTIN state code ${stateCode} is not a valid GST state code.`, stateCode: '' };
  }
  if (gstinChecksumChar(gstin.slice(0, 14)) !== gstin[14]) {
    return { valid: false, error: 'GSTIN check digit is wrong. Please re-check the number.', stateCode };
  }
  return { valid: true, error: null, stateCode };
}

export const isValidGstinStrict = (value) => validateGstin(value).valid;

// ─── HSN / SAC ──────────────────────────────────────────────────────────────
/**
 * HSN codes are 4, 6 or 8 digits (SAC codes are 6 digits). Blank is fine.
 * This is advisory: callers show `warning` but do not block saving.
 * Returns { valid, warning }.
 */
export function checkHsn(value) {
  const hsn = String(value ?? '').trim();
  if (!hsn) return { valid: true, warning: null };
  if (!/^\d+$/.test(hsn)) {
    return { valid: false, warning: 'HSN/SAC should contain digits only.' };
  }
  if (![4, 6, 8].includes(hsn.length)) {
    return { valid: false, warning: 'HSN should be 4, 6 or 8 digits (SAC is 6 digits).' };
  }
  return { valid: true, warning: null };
}

// ─── Item rows ──────────────────────────────────────────────────────────────
/**
 * Parses a manufacturing / expiry date typed in any of the formats the forms use:
 * YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, MM/YYYY, YYYY-MM. Month-only values stand for the whole
 * month: pass `end: true` to get the last day (used for expiry), else the first day.
 * Returns a UTC timestamp, or null when blank / not a date.
 */
export function parseItemDate(value, { end = false } = {}) {
  const s = String(value ?? '').trim();
  if (!s || s === '-') return null;
  const full = parseCalendarDate(s);
  if (full) return Date.UTC(full.y, full.m - 1, full.d);
  let y;
  let m;
  let match = s.match(/^(\d{1,2})[/-](\d{4})$/);
  if (match) {
    m = Number(match[1]);
    y = Number(match[2]);
  } else if ((match = s.match(/^(\d{4})-(\d{1,2})$/))) {
    y = Number(match[1]);
    m = Number(match[2]);
  } else {
    return null;
  }
  if (m < 1 || m > 12) return null;
  return end ? Date.UTC(y, m, 0) : Date.UTC(y, m - 1, 1);
}

/** Splits "SN1, SN2\nSN3" into trimmed, non-empty serial numbers. */
export function splitSerials(serialText) {
  return String(serialText ?? '')
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const rowLabel = (row, index) => {
  const name = row?.item || row?.name || row?.itemName || '';
  return `Row ${index + 1}${name ? ` (${name})` : ''}`;
};

/**
 * Checks the item rows of one document.
 *   errors (block saving):
 *     - mfg date after the invoice date
 *     - expiry not after mfg
 *     - the same serial number twice in the document
 *     - serial-tracked row (`serialTracked` / `trackSerial`) whose serial count differs from its quantity
 *   warnings (shown, saving allowed):
 *     - a row that lists serial numbers but not as many as its quantity
 * Returns { errors: string[], warnings: string[], rowErrors: { [rowIndex]: string[] } }.
 */
export function validateItemRows(rows, invoiceDate) {
  const errors = [];
  const warnings = [];
  const rowErrors = {};
  const addError = (index, message) => {
    errors.push(message);
    (rowErrors[index] = rowErrors[index] || []).push(message);
  };

  const inv = parseCalendarDate(invoiceDate);
  const invoiceTs = inv ? Date.UTC(inv.y, inv.m - 1, inv.d) : null;
  const seenSerials = new Map();

  (rows || []).forEach((row, index) => {
    const name = row?.item || row?.name || row?.itemName || '';
    if (!name && !row?.itemId) return;
    const label = rowLabel(row, index);

    const mfg = parseItemDate(row.mfgDate, { end: false });
    const exp = parseItemDate(row.expDate, { end: true });
    if (mfg !== null && invoiceTs !== null && mfg > invoiceTs) {
      addError(index, `${label}: manufacturing date is after the invoice date.`);
    }
    if (mfg !== null && exp !== null && exp <= mfg) {
      addError(index, `${label}: expiry date must be after the manufacturing date.`);
    }

    const serials = splitSerials(row.serialNo);
    serials.forEach((serial) => {
      const key = serial.toLowerCase();
      if (seenSerials.has(key)) {
        const first = seenSerials.get(key);
        addError(index, `${label}: serial number "${serial}" is already used in ${first === index ? 'this row' : `row ${first + 1}`}.`);
      } else {
        seenSerials.set(key, index);
      }
    });

    const qty = Number(row.qty ?? row.quantity ?? 0);
    const tracked = Boolean(row.serialTracked || row.trackSerial);
    if (Number.isFinite(qty) && qty > 0 && (tracked || serials.length > 0) && serials.length !== Math.round(qty)) {
      const message = `${label}: ${serials.length} serial number(s) entered for quantity ${qty}.`;
      if (tracked) addError(index, message);
      else warnings.push(message);
    }
  });

  return { errors, warnings, rowErrors };
}

/**
 * Merges rows that are the same item and batch (same item, batch, serial-less, price, tax and
 * discount) into one line by summing quantities. Used behind the "merge identical lines" setting.
 */
export function mergeIdenticalRows(rows) {
  const out = [];
  const index = new Map();
  (rows || []).forEach((row) => {
    const name = String(row?.item || row?.name || row?.itemName || '').trim().toLowerCase();
    const mergeable = name && !String(row.serialNo || '').trim();
    if (!mergeable) {
      out.push(row);
      return;
    }
    const key = [
      row.itemId || name,
      String(row.batchNo || '').trim().toLowerCase(),
      String(row.mfgDate || ''),
      String(row.expDate || ''),
      Number(row.pricePerUnit ?? row.rate ?? 0),
      Number(row.taxPercent ?? row.taxRate ?? 0),
      Number(row.discountPercent ?? 0),
      Boolean(row.priceIncludesTax ?? row.taxIncluded),
    ].join('|');
    if (index.has(key)) {
      const target = out[index.get(key)];
      const qty = Number(target.qty ?? target.quantity ?? 0) + Number(row.qty ?? row.quantity ?? 0);
      const free = Number(target.freeQty ?? 0) + Number(row.freeQty ?? 0);
      out[index.get(key)] = { ...target, qty, ...(target.quantity !== undefined ? { quantity: qty } : {}), freeQty: free };
    } else {
      index.set(key, out.length);
      out.push(row);
    }
  });
  return out;
}
