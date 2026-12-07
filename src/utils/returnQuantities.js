// Sold / already-returned / still-returnable quantities for "Convert To Return" (sale invoice -> credit note).
// Linking is by the ORIGINAL INVOICE ID stored on the credit note (convertedFromId on the backend).

const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const r3 = (v) => Math.round(v * 1000) / 1000;

// Keyed by item name: the credit-note form's row sanitiser drops itemId, so the name is the only key both sides share.
const lineKey = (it) => {
  const name = String(it?.item || it?.name || '').trim().toLowerCase();
  return name ? `name:${name}` : `id:${String(it?.itemId || '').trim()}`;
};

const lineQty = (it) => num(it?.qty ?? it?.quantity);

export const isReturnOf = (ret, invoice) =>
  Boolean(invoice?.id) &&
  String(ret?.originalInvoiceId || ret?.convertedFromId || '') === String(invoice.id) &&
  String(ret?.status || '').toLowerCase() !== 'cancelled';

/** Map of line key -> { sold, returned, available } for an invoice, given all sale returns. */
export function getReturnableQuantities(invoice, allReturns = []) {
  const map = new Map();
  (invoice?.items || invoice?.rows || []).forEach((it) => {
    const key = lineKey(it);
    const cur = map.get(key) || { sold: 0, returned: 0, available: 0, name: it.item || it.name || '' };
    cur.sold = r3(cur.sold + lineQty(it));
    map.set(key, cur);
  });
  (allReturns || []).filter((r) => isReturnOf(r, invoice)).forEach((r) => {
    (r.items || r.rows || []).forEach((it) => {
      const key = lineKey(it);
      const cur = map.get(key);
      if (cur) cur.returned = r3(cur.returned + lineQty(it));
    });
  });
  map.forEach((v) => { v.available = Math.max(0, r3(v.sold - v.returned)); });
  return map;
}

/** Credit-note rows pre-filled from the invoice with the quantity still returnable (amounts scaled linearly). */
export function buildReturnPrefillRows(invoice, allReturns = []) {
  const qtyMap = getReturnableQuantities(invoice, allReturns);
  const used = new Map();
  const rows = [];
  (invoice?.items || invoice?.rows || []).forEach((it) => {
    const key = lineKey(it);
    const info = qtyMap.get(key);
    if (!info) return;
    const soldQty = lineQty(it);
    const left = (info.available - (used.get(key) || 0));
    const qty = Math.min(soldQty, Math.max(0, left));
    if (qty <= 0) return;
    used.set(key, (used.get(key) || 0) + qty);
    const ratio = soldQty > 0 ? qty / soldQty : 1;
    const scale = (v) => (v === '' || v === undefined || v === null ? v : String(Math.round(num(v) * ratio * 100) / 100));
    rows.push({
      ...it,
      qty: String(qty),
      discountAmount: scale(it.discountAmount),
      taxAmount: scale(it.taxAmount),
      amount: scale(it.amount),
    });
  });
  return rows;
}

/** Errors for credit-note rows that would return more than sold minus already returned. */
export function validateReturnQuantities(rows, invoice, allReturns = []) {
  const qtyMap = getReturnableQuantities(invoice, allReturns);
  const asked = new Map();
  (rows || []).forEach((r) => {
    if (!String(r.item || r.name || '').trim()) return;
    const key = lineKey(r);
    asked.set(key, r3((asked.get(key) || 0) + lineQty(r)));
  });
  const errors = [];
  asked.forEach((qty, key) => {
    const info = qtyMap.get(key);
    if (!info) {
      errors.push(`"${key.replace(/^name:/, '')}" was not sold on this invoice.`);
    } else if (qty > info.available) {
      errors.push(`${info.name || key}: returning ${qty}, but only ${info.available} can still be returned (sold ${info.sold}, already returned ${info.returned}).`);
    }
  });
  return errors;
}
