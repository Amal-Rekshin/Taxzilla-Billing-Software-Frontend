/**
 * Mandatory customer / party on documents and payments.
 *
 * Rules (the server enforces the same; this only stops a bad save early and explains it):
 *  - Only an explicitly selected party, or a name the user typed that is an existing party of this firm, counts.
 *  - Nothing is ever filled in automatically: no "Cash Sale", "Walk-in Customer", "Customer" or first-in-list default.
 *  - Empty, null, undefined and placeholder values are "not selected".
 *  - A typed name that is not a party of this firm is "not valid" (create it with Add Party), except where a form
 *    explicitly creates the typed party as part of saving (allowNewName: sale invoice, POS).
 *
 * Errors are shown with the app's existing toast (NotificationContext listens to `taxzilla:toast` and de-duplicates
 * identical messages), the party field gets focus, and the form stays open with everything else kept.
 */
import partiesStorage from './partiesStorage';

export const PARTY_MESSAGES = {
  customerMissing: 'Please select a customer before continuing.',
  partyMissing: 'Please select a party before continuing.',
  customerInvalid: 'Please select a valid customer.',
  partyInvalid: 'Please select a valid party.',
};

const MESSAGE_SET = new Set(Object.values(PARTY_MESSAGES));

/** Values that only look like a name: treated as "nothing selected". */
const PLACEHOLDERS = new Set([
  '', '-', 'null', 'undefined', 'n/a', 'na', 'none',
  'customer', 'party', 'supplier', 'select', 'select party', 'select customer', 'select supplier',
  'search party', 'search customer', 'enter party name', 'enter customer name',
  'cash sale', 'cash purchase', 'cash', 'walk-in', 'walk-in customer', 'walkin customer', 'walk in customer',
  'unknown', 'unknown customer', 'unknown party', 'default party', 'cash customer',
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidPartyId(id) {
  return typeof id === 'string' && UUID_RE.test(id.trim());
}

export function cleanPartyName(name) {
  if (name === null || name === undefined) return '';
  const s = String(name).trim();
  return PLACEHOLDERS.has(s.toLowerCase()) ? '' : s;
}

/** Sales documents name the party a customer; purchases, payments and ledgers say party. */
export function partyKindFor(docType) {
  const t = String(docType || '').toUpperCase().replace(/[\s-]+/g, '_');
  if (/^(SALE|ESTIMATE|PROFORMA|DELIVERY_CHALLAN|CREDIT_NOTE|POS|QUOTATION)/.test(t)) return 'customer';
  return 'party';
}

function messages(kind) {
  return kind === 'customer'
    ? { missing: PARTY_MESSAGES.customerMissing, invalid: PARTY_MESSAGES.customerInvalid }
    : { missing: PARTY_MESSAGES.partyMissing, invalid: PARTY_MESSAGES.partyInvalid };
}

function findPartyByName(name, parties) {
  const n = name.toLowerCase();
  return (parties || []).find((p) => p && p.name && String(p.name).trim().toLowerCase() === n && !p.deletedAt && !p.isDeleted) || null;
}

function findPartyById(id, parties) {
  return (parties || []).find((p) => p && String(p.id) === String(id)) || null;
}

/**
 * Checks the party of a form before saving.
 * @returns {{ ok: true, partyId: string|null, partyName: string, isNew: boolean } | { ok: false, code: string, message: string }}
 */
export function validatePartySelection({ partyId, partyName, kind = 'customer', allowNewName = false, parties } = {}) {
  const msg = messages(kind);
  const list = parties || partiesStorage.getParties?.() || [];
  const name = cleanPartyName(partyName);
  const id = partyId === null || partyId === undefined ? '' : String(partyId).trim();

  if (id) {
    if (!isValidPartyId(id)) return { ok: false, code: 'PARTY_INVALID', message: msg.invalid };
    const known = findPartyById(id, list);
    if (list.length > 0 && !known) return { ok: false, code: 'PARTY_INVALID', message: msg.invalid };
    if (known && (known.deletedAt || known.isDeleted)) return { ok: false, code: 'PARTY_INVALID', message: msg.invalid };
    return { ok: true, partyId: id, partyName: known?.name || name, isNew: false };
  }
  if (!name) return { ok: false, code: 'PARTY_REQUIRED', message: msg.missing };
  const match = findPartyByName(name, list);
  if (match && isValidPartyId(String(match.id))) return { ok: true, partyId: String(match.id), partyName: match.name, isNew: false };
  if (allowNewName) return { ok: true, partyId: null, partyName: name, isNew: true };
  return { ok: false, code: 'PARTY_INVALID', message: msg.invalid };
}

/** Raised by the shared save mapping when a document would be sent without a party. */
export class PartySelectionError extends Error {
  constructor(message, code = 'PARTY_REQUIRED') {
    super(message);
    this.name = 'PartySelectionError';
    this.code = code;
  }
}

/** True for party errors from this module or from the server (same messages), so forms show a toast, not an alert. */
export function isPartySelectionError(err) {
  if (!err) return false;
  if (err instanceof PartySelectionError || err.name === 'PartySelectionError') return true;
  const message = String(err.message || '').replace(/^[A-Z][A-Z_]+:\s*/, '').trim();
  return MESSAGE_SET.has(message) || err.code === 'PARTY_REQUIRED' || err.code === 'PARTY_INVALID';
}

export function partyErrorMessage(err) {
  const message = String(err?.message || '').replace(/^[A-Z][A-Z_]+:\s*/, '').trim();
  return MESSAGE_SET.has(message) ? message : PARTY_MESSAGES.partyMissing;
}

/**
 * Shows the error toast and focuses the party field (any element marked data-party-field inside `scope`, else the
 * first one on the page). Never closes or resets the form.
 */
export function notifyPartyError(message, scope) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('taxzilla:toast', { detail: { message, type: 'error', title: 'Party required' } }));
  }
  if (typeof document === 'undefined') return;
  const root = scope && typeof scope.querySelector === 'function' ? scope : document;
  const field = root.querySelector('[data-party-field]') || document.querySelector('[data-party-field]');
  if (field) {
    try {
      field.focus({ preventScroll: false });
      field.setAttribute('aria-invalid', 'true');
      const clear = () => {
        field.removeAttribute('aria-invalid');
        field.removeEventListener('input', clear);
      };
      field.addEventListener('input', clear);
    } catch {
      /* element not focusable */
    }
  }
}

/** Validates and, on failure, shows the toast + focus. Returns the validation result. */
export function requireParty(options, scope) {
  const result = validatePartySelection(options);
  if (!result.ok) notifyPartyError(result.message, scope);
  return result;
}
