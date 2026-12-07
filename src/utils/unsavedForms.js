import { authStore } from '../services/api';

/**
 * Unsaved work of the document forms (invoice, purchase, POS, expense...), in one place.
 *
 * 1. Scope: drafts belong to one signed-in user in one firm. When either really changes, every draft is dropped and
 *    `epoch` goes up, which restarts the open forms (see components/common/withDraftScope.jsx).
 * 2. Unsaved check: a form counts as unsaved when the user touched the page and a tab now differs from what the form
 *    showed before that. It is worked out only when asked for (leave, refresh, firm switch, sign out).
 */

// ---------------------------------------------------------------- scope
const scopeListeners = new Set();
let epoch = 0;
let scope = { user: '', firm: '' };

function readScope() {
  try {
    const user = authStore.getUser?.();
    return {
      user: user ? String(user.id || user.email || 'signed-in') : '',
      firm: user ? String(authStore.getBusinessId?.() || '') : '',
    };
  } catch {
    return scope;
  }
}

const notifyScope = () => scopeListeners.forEach((l) => l(epoch));

/** Drops every draft if the user or firm is no longer the one they belong to. `later`: called while rendering. */
export function syncDraftScope({ later = false } = {}) {
  const next = readScope();
  const userChanged = Boolean(scope.user) && next.user !== scope.user;
  // An empty firm only means "not loaded yet"; it is not a switch.
  const firmChanged = Boolean(scope.firm) && Boolean(next.firm) && next.firm !== scope.firm;
  scope = { user: next.user, firm: next.firm || (userChanged ? '' : scope.firm) };
  if (!userChanged && !firmChanged) return;
  epoch += 1;
  newForms.clear();
  openForms.forEach((f) => { f.released = true; });
  clearers.forEach((clear) => clear());
  if (later) queueMicrotask(notifyScope);
  else notifyScope();
}

const clearers = new Set();
/** Registers a function that empties draft storage when the user or firm changes. */
export const onDraftScopeReset = (clear) => clearers.add(clear);

export const draftScope = {
  subscribe(listener) {
    scopeListeners.add(listener);
    return () => scopeListeners.delete(listener);
  },
  getEpoch: () => epoch,
};

// ---------------------------------------------------------------- what a tab contains
// Filled in by the form itself, not by the user.
const AUTOMATIC = new Set(['id', 'selectedRowIndex', 'autoNumber']);
const AUTOMATIC_TAB = new Set([
  'name', 'title', 'tabNumber', 'refNo', 'invoiceNo', 'invoiceDocNo', 'challanNo', 'challanDocNo', 'challanPrefix',
  'orderNo', 'docNo', 'billNumber', 'expenseNo', 'poNo',
]);
const isAutomatic = (key, top) => AUTOMATIC.has(key) || /time$/i.test(key) || /^show[A-Z]/.test(key) || (top && AUTOMATIC_TAB.has(key));
const isEmptyValue = (v) =>
  v === undefined || v === null || v === '' || v === false || (!Number.isNaN(Number(v)) && typeof v !== 'object' && Number(v) === 0);
const isEmptyRow = (r) =>
  r && typeof r === 'object' &&
  !['item', 'itemName', 'itemCode', 'description', 'fileName', 'name', 'url', 'data'].some((k) => r[k]) &&
  !['amount', 'total', 'pricePerUnit', 'priceUnit'].some((k) => Number(r[k]));

function normalize(value, top = false) {
  if (typeof value === 'string') return value.length > 300 ? `${value.length}:${value.slice(0, 60)}${value.slice(-60)}` : value;
  if (Array.isArray(value)) {
    const list = value.filter((v) => !isEmptyValue(v) && !isEmptyRow(v)).map((v) => normalize(v));
    return list.length ? list : undefined;
  }
  if (typeof value === 'object' && value) {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      if (isAutomatic(key, top) || isEmptyValue(value[key])) continue;
      const v = normalize(value[key]);
      if (v !== undefined) out[key] = v;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return typeof value === 'function' ? undefined : value;
}

export function tabSignature(tab) {
  try {
    return JSON.stringify(normalize(tab, true)) || '';
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------- forms
const newForms = new Map(); // key -> form (new documents; survives unmount so Back finds its starting point again)
const openForms = new Set();

/** `keepsDraft`: the draft is still there when the user comes back to the page, so leaving the page loses nothing. */
export function createForm({ key, editing, keepsDraft, clearDraft }) {
  const known = editing ? null : newForms.get(key);
  if (known) {
    known.released = false;
    return known;
  }
  const form = { key, editing, keepsDraft: keepsDraft && !editing, clearDraft, tabs: [], extra: false, baseline: null, released: false };
  if (!editing) newForms.set(key, form);
  return form;
}

export function openForm(form) {
  openForms.add(form);
  return () => openForms.delete(form);
}

/** First touch by the user: from here on, differences are the user's own. */
export function touchForm(form) {
  form.released = false;
  if (!form.baseline) form.baseline = new Set(form.tabs.map(tabSignature));
}

export function isUnsaved(form) {
  if (form.released || !form.baseline) return false;
  return Boolean(form.extra) || form.tabs.some((t) => !form.baseline.has(tabSignature(t)));
}

export function markSaved(form) {
  form.released = true;
  if (newForms.get(form.key) === form) newForms.delete(form.key);
}

export function discardForm(form) {
  markSaved(form);
  if (!form.editing) form.clearDraft?.();
}

/** Forms whose work would be lost by leaving the page inside the app. */
export const formsLostOnLeave = () => [...openForms].filter((f) => !f.keepsDraft && isUnsaved(f));

/** Forms whose work would be lost by a refresh, firm switch or sign out. */
export const unsavedForms = () =>
  [...new Set([...openForms, ...[...newForms.values()].filter((f) => f.keepsDraft)])].filter(isUnsaved);

// ---------------------------------------------------------------- the question
let pending = null;
const askListeners = new Set();
const notifyAsk = () => askListeners.forEach((l) => l());

export const unsavedQuestion = {
  subscribe(listener) {
    askListeners.add(listener);
    return () => askListeners.delete(listener);
  },
  get: () => pending,
  answer(ok) {
    const question = pending;
    pending = null;
    notifyAsk();
    question?.resolve(ok);
  },
};

const TEXT = {
  leave: 'If you leave this page now, what you entered will be lost.',
  firm: 'If you switch firms now, what you entered will be lost.',
  logout: 'If you sign out now, what you entered will be lost.',
};

/** Resolves true when the user chooses to lose the work. */
export function askToDiscard(reason = 'leave') {
  const text = TEXT[reason] || TEXT.leave;
  if (askListeners.size === 0) return Promise.resolve(window.confirm(`You have unsaved changes. ${text}`));
  pending?.resolve(false);
  return new Promise((resolve) => {
    pending = { text, reason, resolve };
    notifyAsk();
  });
}

/** Asks only when there is something to lose. */
export async function confirmLosingWork(reason) {
  return unsavedForms().length === 0 || askToDiscard(reason);
}

if (typeof window !== 'undefined') {
  scope = readScope();
  ['taxzilla_active_firm_changed', 'taxzilla_user_session_switched', 'taxzilla_auth_changed', 'taxzilla:session_ended'].forEach((evt) =>
    window.addEventListener(evt, () => syncDraftScope())
  );
}
