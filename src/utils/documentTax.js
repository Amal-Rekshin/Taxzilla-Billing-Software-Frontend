/**
 * GST amounts of a sale or purchase document, for reports.
 *
 * The server stores the taxable value and the CGST / SGST / IGST / cess split on every document and line. Reports read
 * those; they never decide interstate or a tax rate themselves. The fallbacks only serve rows saved without a split.
 */
const num = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = parseFloat(String(v ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const has = (v) => v !== undefined && v !== null && v !== '';

const linesOf = (doc) => [doc?.items, doc?.rows, doc?.lines].find((l) => Array.isArray(l) && l.length > 0) || [];

/** Splits tax that has no stored CGST/SGST/IGST: half and half, unless the document says it is interstate. */
function splitTax(doc, tax) {
  return doc?.isInterState ? { igst: tax, cgst: 0, sgst: 0 } : { igst: 0, cgst: tax / 2, sgst: tax / 2 };
}

/** @returns {{taxable:number, igst:number, cgst:number, sgst:number, cess:number, tax:number, total:number}} tax excludes cess */
export function documentTax(doc) {
  const total = num(doc?.total ?? doc?.grandTotal);
  let igst = num(doc?.igstTotal ?? doc?.igst);
  let cgst = num(doc?.cgstTotal ?? doc?.cgst);
  let sgst = num(doc?.sgstTotal ?? doc?.sgst);
  const cess = num(doc?.cessAmount ?? doc?.cess);

  if (igst + cgst + sgst === 0) {
    const lines = linesOf(doc);
    igst = lines.reduce((s, l) => s + num(l.igst), 0);
    cgst = lines.reduce((s, l) => s + num(l.cgst), 0);
    sgst = lines.reduce((s, l) => s + num(l.sgst), 0);
  }
  if (igst + cgst + sgst === 0) {
    const unsplit = Math.max(0, num(doc?.totalTax ?? doc?.tax) - cess);
    if (unsplit > 0) ({ igst, cgst, sgst } = splitTax(doc, unsplit));
  }

  const tax = igst + cgst + sgst;
  let taxable;
  if (has(doc?.taxableTotal)) taxable = num(doc.taxableTotal);
  else if (has(doc?.subtotal)) taxable = Math.max(0, num(doc.subtotal) - num(doc.discountTotal));
  else taxable = Math.max(0, total - tax - cess);

  return { taxable, igst, cgst, sgst, cess, tax, total };
}

/**
 * The document's taxable value and tax, per GST rate. Uses the lines; a row without lines gives one group at the rate
 * its own totals imply (18% of 100 → 18).
 */
export function taxByRate(doc) {
  const totals = documentTax(doc);
  const groups = new Map();
  const add = (rate, part) => {
    const g = groups.get(rate) || { rate, taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 };
    ['taxable', 'igst', 'cgst', 'sgst', 'cess'].forEach((k) => {
      g[k] = round2(g[k] + num(part[k]));
    });
    groups.set(rate, g);
  };

  linesOf(doc).forEach((l) => {
    const rate = num(l.taxRate ?? l.taxPercent ?? l.gstRate);
    const taxable = has(l.taxableAmount) ? num(l.taxableAmount) : num(l.qty ?? l.quantity) * num(l.rate ?? l.price) - num(l.discountAmount);
    const split = num(l.igst) + num(l.cgst) + num(l.sgst) > 0 ? l : splitTax(doc, has(l.taxAmount) ? num(l.taxAmount) : (taxable * rate) / 100);
    add(rate, { taxable, igst: split.igst, cgst: split.cgst, sgst: split.sgst, cess: l.cess ?? l.cessAmount });
  });

  if (groups.size === 0) {
    const stated = num(doc?.taxRate);
    const implied = totals.taxable > 0 ? Math.round((totals.tax / totals.taxable) * 1000) / 10 : 0;
    add(stated > 0 ? stated : implied, totals);
  }
  return Array.from(groups.values());
}

/** "18%" or "5%, 18%" for a document with several rates. */
export function rateLabel(doc) {
  return taxByRate(doc)
    .map((g) => g.rate)
    .sort((a, b) => a - b)
    .map((r) => `${r}%`)
    .join(', ');
}

/** Discount given on a document (all lines plus the bill discount), as stored. */
export function documentDiscount(doc) {
  return num(doc?.discountTotal ?? doc?.totalDiscount ?? doc?.discount);
}
