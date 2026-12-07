/**
 * Thermal receipts. They use the same document data as A4 documents but their own settings (Settings → Print → Thermal
 * Printer), so changing one never changes the other.
 */
import { escapeHtml as esc, escapeLines, formatNumber, formatQuantity, safeImage } from './documentFormat';
import { FONT_FACES } from './documentHtml';
import { createDocumentFrame, waitForAssets, writeFrame } from './documentLayout';
import { MM_TO_PX } from './pageSetup';

/** Paper width in mm. A custom width is given in characters per line. */
export const thermalWidth = (s) =>
  ({ '2_INCH': 58, '3_INCH': 80, '4_INCH': 104 }[s?.pageSize] || Math.min(120, Math.max(40, (Number(s?.customChars) || 48) * 1.6)));

/** Formatting of receipts follows the thermal settings, not the A4 ones. */
const numbers = (s) => ({ amountWithDecimal: s.amountWithDecimal !== false, decimalPrecision: 2, numberFormat: s.printAmountGrouping === false ? 'plain' : 'Indian' });
const amount = (v, s) => (s.printAmountGrouping === false ? (Number(v) || 0).toFixed(s.amountWithDecimal !== false ? 2 : 0) : formatNumber(v, numbers(s)));

export function thermalCss(s) {
  const size = s.textSize === 'Regular' ? 11 : 9.5;
  const width = thermalWidth(s);
  return `${FONT_FACES}
.tzd,.tzd *{box-sizing:border-box;margin:0;padding:0;border:0 solid transparent;font-family:inherit;font-size:inherit;font-weight:inherit;line-height:inherit;color:inherit;letter-spacing:normal;text-transform:none;white-space:inherit;background:none;box-shadow:none}
.tzd{position:relative;display:block;width:${width}mm;background:#fff;color:#000;font-family:'TZ Inter',sans-serif;font-size:${size}px;line-height:1.3;font-kerning:none;font-variant-ligatures:none;font-feature-settings:'calt' 0,'liga' 0,'kern' 0;text-align:left;white-space:normal;overflow:hidden}
.tzd .pg{position:relative;overflow:hidden}
.tzd .rc{padding:2mm 2.5mm}
.tzd .c{text-align:center}.tzd img{display:block;margin:0 auto;object-fit:contain}
.tzd .logo{max-width:60%;max-height:56px;width:auto;height:auto;padding-bottom:3px}
.tzd .nm{font-size:${size + 3}px;font-weight:${s.useBoldStyling === false ? 400 : 700}}
.tzd .b{font-weight:${s.useBoldStyling === false ? 400 : 700}}
.tzd .sm{font-size:${size - 1}px}
.tzd .hr{border-top:1px ${s.selectedTheme === 'theme4' ? 'solid' : 'dashed'} #000;margin:4px 0}
.tzd .row{display:flex;justify-content:space-between;gap:6px}.tzd .row>span:first-child{overflow-wrap:anywhere}.tzd .row>span:last-child{white-space:nowrap;text-align:right}
.tzd .it{padding:2px 0}.tzd .ind{padding-left:${s.showSNo !== false ? 10 : 0}px}
.tzd .gt{font-size:${size + (s.selectedTheme === 'theme3' ? 5 : 2)}px;font-weight:700;border-top:1px dashed #000;border-bottom:1px dashed #000;padding:2px 0;margin:2px 0}
.tzd .qr img{width:${Math.min(34, width * 0.5)}mm;height:auto}`;
}

const row = (l, r, cls = '') => `<div class="row ${cls}"><span>${esc(l)}</span><span>${esc(r)}</span></div>`;

/** The receipt of one document. */
export function thermalHtml(model, s) {
  const compact = s.selectedTheme === 'theme2';
  const hr = '<div class="hr"></div>';
  const out = [];
  const co = model.company;
  const logo = s.printCompanyLogo !== false ? safeImage(s.companyLogoUrl || co.logo) : '';
  const name = s.companyName || co.name;
  out.push(`<div class="c">${logo ? `<img class="logo" src="${esc(logo)}" alt="">` : ''}${s.printCompanyName !== false && name ? `<div class="nm">${esc(name)}</div>` : ''}${s.printAddress !== false && (s.address || co.address) ? `<div class="sm">${escapeLines(s.address || co.address)}</div>` : ''}${s.printPhone !== false && (s.phone || co.phone) ? `<div class="sm">Ph: ${esc(s.phone || co.phone)}</div>` : ''}${s.printEmail !== false && (s.email || co.email) ? `<div class="sm">${esc(s.email || co.email)}</div>` : ''}${s.printGstin !== false && (s.gstin || co.gstin) ? `<div class="sm">GSTIN: ${esc(s.gstin || co.gstin)}</div>` : ''}</div>`);
  out.push(hr, `<div class="c b">${esc(model.key === 'sale' && s.transactionName ? s.transactionName : model.title)}</div>`);
  if (model.watermark) out.push(`<div class="c b">${esc(model.watermark)}</div>`);
  model.meta.filter(([l]) => compact ? /no\.|date$/i.test(l) : true).forEach(([l, v]) => out.push(row(`${l}:`, v, 'sm')));
  if (model.partyName) out.push(`<div class="sm">${esc(model.parties[0]?.label || 'Party')}: <span class="b">${esc(model.partyName)}</span></div>`);
  if (!compact) (model.parties[0]?.lines || []).forEach((l) => out.push(`<div class="sm">${esc(l)}</div>`));
  if (model.lines.length) {
    out.push(hr);
    model.lines.forEach((r) => {
      const qty = `${formatQuantity(r.quantity)}${r.freeQty > 0 ? ` + ${formatQuantity(r.freeQty)}` : ''}${s.showUom !== false && r.unit ? ` ${r.unit}` : ''}`;
      const details = [
        s.showHsnSac !== false && r.hsn ? `HSN: ${r.hsn}` : '',
        s.showMrp !== false && r.mrp ? `MRP: ${amount(r.mrp, s)}` : '',
        s.showBatchNo !== false && r.batch ? `Batch: ${r.batch}` : '',
        s.showExpDate !== false && r.exp ? `Exp: ${r.exp}` : '',
        s.showMfgDate !== false && r.mfg ? `Mfg: ${r.mfg}` : '',
        s.showSize !== false && r.size ? `Size: ${r.size}` : '',
        s.showModelNo !== false && r.model ? `Model: ${r.model}` : '',
        s.showSerialNo !== false && r.serial ? `S/N: ${r.serial}` : '',
      ].filter(Boolean);
      const goods = model.kind === 'goods';
      out.push(`<div class="it"><div class="b">${s.showSNo !== false ? `${r.sno}. ` : ''}${esc(r.name)}</div><div class="ind">${goods ? `<div>${esc(qty)}</div>` : row(`${qty} x ${amount(r.price, s)}`, amount(r.amount, s))}${compact ? '' : `${s.showDescription !== false && r.description ? `<div class="sm">${esc(r.description)}</div>` : ''}${details.length ? `<div class="sm">${esc(details.join(', '))}</div>` : ''}${!goods && r.discountAmount > 0 ? row('Discount', `-${amount(r.discountAmount, s)}`, 'sm') : ''}${!goods && s.showTaxDetails !== false && r.taxAmount > 0 ? row(`Tax (${r.taxPercent}%)`, amount(r.taxAmount, s), 'sm') : ''}`}</div></div>`);
    });
  }
  (model.ledger?.rows || []).forEach((r) => out.push(row(r.account, r.debit ? `${amount(r.debit, s)} Dr` : `${amount(r.credit, s)} Cr`)));
  out.push(hr);
  if (s.showTotalQuantity !== false && model.lines.length) out.push(row('Total Qty:', `${formatQuantity(model.totalQty)}${model.totalFreeQty ? ` + ${formatQuantity(model.totalFreeQty)}` : ''}`));
  model.totals.forEach((t) => {
    if (['cgst', 'sgst', 'igst', 'gst', 'cess', 'taxable'].includes(t.id) && s.showTaxDetails === false) return;
    if (t.id === 'received' && s.showReceivedAmount === false) return;
    if (t.id === 'balance' && s.showBalanceAmount === false) return;
    out.push(row(`${t.id === 'total' ? t.label.toUpperCase() : t.label}:`, `${t.id === 'discount' ? '-' : ''}${t.id === 'total' ? '₹ ' : ''}${amount(t.value, s)}`, t.id === 'total' ? 'gt' : ''));
  });
  if (s.showCurrentPartyBalance && model.partyBalance !== null && model.partyBalance !== undefined) out.push(row('Party Balance:', amount(model.partyBalance, s), 'sm'));
  if (s.showYouSaved !== false && model.kind === 'items' && model.saved > 0) out.push(`<div class="c b">You saved ₹ ${esc(amount(model.saved, s))}</div>`);
  if (s.amountInWords !== 'None' && model.words) out.push(`<div class="c sm">${esc(model.words)}</div>`);
  if (model.qr && safeImage(model.qr.image)) out.push(`<div class="c qr"><img src="${esc(safeImage(model.qr.image))}" alt="Payment QR"><div class="sm">Scan to pay${model.qr.amount > 0 ? ` ₹ ${esc(amount(model.qr.amount, s))}` : ''}</div></div>`);
  const foot = [
    s.printDescription !== false && s.descriptionText ? `<div>${escapeLines(s.descriptionText)}</div>` : '',
    s.printTerms !== false && (model.terms || s.termsText) && model.kind !== 'voucher' && model.kind !== 'ledger' ? `<div class="sm">${escapeLines(s.termsText || model.terms)}</div>` : '',
  ].filter(Boolean);
  if (foot.length) out.push(hr, `<div class="c">${foot.join('')}</div>`);
  const extra = Math.min(20, Math.max(0, Number(s.extraLinesAtEnd) || 0));
  return `<div class="rc">${out.join('')}${extra ? `<div style="height:${extra * 12}px"></div>` : ''}</div>`;
}

const asLayout = (model, s, height) => ({ css: thermalCss(s), pages: [thermalHtml(model, s)], width: thermalWidth(s), height, title: [model.title, model.docNo].filter(Boolean).join(' - '), config: { thermal: true }, thermal: true });

export const quickThermalLayout = (model, s) => ({ ...asLayout(model, s, 200), quick: true });

/** The receipt as one page exactly as long as its content. */
export async function layoutThermal(model, s) {
  const frame = createDocumentFrame(thermalWidth(s));
  try {
    const doc = writeFrame(frame, { css: thermalCss(s), body: `<div class="tzd"><div class="pg">${thermalHtml(model, s)}</div></div>` });
    await waitForAssets(doc);
    const height = doc.querySelector('.pg')?.getBoundingClientRect().height || 0;
    return height ? asLayout(model, s, Math.ceil(height / MM_TO_PX) + 2) : quickThermalLayout(model, s);
  } finally {
    frame.remove();
  }
}
