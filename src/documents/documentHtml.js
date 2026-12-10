/**
 * The one design of every A4-type document: its style sheet and its blocks, drawn from the document data
 * (documentModel.js) and the print configuration. Preview, print and PDF all use this output; nothing else in the
 * application draws a document.
 *
 * All text is escaped here. Styles are limited to `.tzd`, so the page also looks the same inside the application.
 */
import { safeColor, safeImage, escapeHtml as esc, escapeLines, formatDate, formatMoney, formatNumber, formatPercent, formatQuantity } from './documentFormat';
import { fontSetup, pageSetup } from './pageSetup';
import inter400 from './fonts/inter-400.ttf?url';
import inter700 from './fonts/inter-700.ttf?url';
import roboto400 from './fonts/roboto-400.ttf?url';
import roboto700 from './fonts/roboto-700.ttf?url';

export const FONT_URLS = { TZInter: [inter400, inter700], TZRoboto: [roboto400, roboto700] };

const face = (family, weight, url) =>
  `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;font-display:block;src:url('${url}') format('truetype');}`;
export const FONT_FACES = [
  face('TZ Inter', 400, inter400), face('TZ Inter', 700, inter700),
  face('TZ Roboto', 400, roboto400), face('TZ Roboto', 700, roboto700),
].join('');

/** Look of the layout templates of Settings → Print → Templates. Colours always come from the Colors & Theme section. */
const TEMPLATE_STYLE = {
  tally: 'card', gst1: 'card', gst2: 'card', compact_gst: 'card',
  modern: 'banner', stylish: 'banner', corporate: 'banner', dark_slate: 'banner', vibrant_header: 'banner',
  minimal: 'lines', classic_bill: 'lines',
  landscape1: 'boxed', landscape2: 'boxed', emerald: 'boxed', simple_boxed: 'boxed',
};
export const templateStyle = (config) => TEMPLATE_STYLE[config?.activeTemplate] || 'card';

const px = (v, min, max, fallback) => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(min, n));
};

function themeOf(config) {
  const t = config.theme || {};
  return {
    primary: safeColor(t.primary, '#753C8D'),
    headerBg: safeColor(t.headerBg, '#FAF5FF'),
    headerText: safeColor(t.headerText, '#581C87'),
    tableHeaderBg: safeColor(t.tableHeaderBg, '#F3E8FF'),
    tableHeaderText: safeColor(t.tableHeaderText, '#6B21A8'),
    tableBorder: safeColor(t.tableBorder, '#E9D5FF'),
    sectionBg: safeColor(t.sectionBg, '#FAF5FF'),
    sectionHeading: safeColor(t.sectionHeading, '#7E22CE'),
    grandTotalBg: safeColor(t.grandTotalBg, '#F3E8FF'),
    grandTotalText: safeColor(t.grandTotalText, '#581C87'),
    footerText: safeColor(t.footerText, '#6B21A8'),
    accent: safeColor(t.accent, '#85C041'),
    secondary: safeColor(t.secondary, '#85C041'),
  };
}

const CELL_PADDING = { compact: '2px 4px', standard: '4px 5px', spacious: '7px 7px' };
const BORDER = (mode, width, color) => ({
  cell: mode === 'none' || mode === 'outline' ? 'border:0' : mode === 'horizontal' ? `border:0;border-bottom:${width}px solid ${color}` : `border:${width}px solid ${color}`,
  table: mode === 'none' || mode === 'horizontal' ? 'border:0' : `border:${width}px solid ${color}`,
});

export function documentCss(config = {}) {
  const t = themeOf(config);
  const page = pageSetup(config);
  const font = fontSetup(config);
  const body = px(config.bodyFontSize, 6, 20, 10);
  const table = px(config.tableFontSize, 5, 18, 9);
  const title = px(config.titleFontSize, 10, 40, 18);
  const section = px(config.sectionTitleFontSize, 6, 20, 12);
  const gap = px(config.sectionSpacing, 0, 60, 12);
  const width = px(config.borderThickness, 0, 4, 1);
  const line = px(config.lineHeight, 1, 2.5, 1.4);
  const style = templateStyle(config);
  const radius = style === 'card' || style === 'banner' ? 4 : 0;
  const mode = ['all', 'horizontal', 'outline', 'none'].includes(config.tableBorders) ? config.tableBorders : 'all';
  const b = BORDER(mode, width, t.tableBorder);
  const boxBorder = style === 'lines' ? `border:0;border-bottom:${Math.max(1, width)}px solid ${t.tableBorder}` : `border:${Math.max(1, width)}px solid ${t.tableBorder}`;
  const headBg = style === 'banner' ? t.primary : style === 'lines' ? 'transparent' : t.headerBg;
  const headText = style === 'banner' ? '#ffffff' : t.headerText;
  return `${FONT_FACES}
.tzd,.tzd *{box-sizing:border-box;margin:0;padding:0;border:0 solid transparent;font-family:inherit;font-size:inherit;font-weight:inherit;font-style:inherit;line-height:inherit;color:inherit;letter-spacing:normal;text-transform:none;text-decoration:none;text-align:inherit;text-indent:0;white-space:inherit;vertical-align:baseline;background:none;box-shadow:none;max-width:none;min-width:0;float:none;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.tzd{position:relative;display:block;width:${page.width}mm;background:#fff;color:#0f172a;font-family:${font.css};font-size:${body}px;font-weight:400;line-height:${line};font-kerning:none;font-variant-ligatures:none;font-feature-settings:'calt' 0,'liga' 0,'kern' 0;text-align:left;white-space:normal;text-size-adjust:none;-webkit-text-size-adjust:none;overflow:hidden}
.tzd style{display:none}
.tzd b{font-weight:700}
.tzd p{display:block}
.tzd img{display:block;object-fit:contain}
.tzd table{display:table;border-collapse:collapse;border-spacing:0;width:100%}
.tzd thead{display:table-header-group}.tzd tbody{display:table-row-group}.tzd tr{display:table-row}.tzd th,.tzd td{display:table-cell;vertical-align:top}
.tzd .pg{position:relative;height:${page.height}mm;overflow:hidden}
.tzd .in{padding:${page.top}mm ${page.right}mm 0 ${page.left}mm}
.tzd .blk{padding-bottom:${gap}px}.tzd .blk:has(>[data-keep]){padding-bottom:0}
.tzd .muted{color:#475569}
.tzd .lbl{font-size:${Math.max(6, body - 2)}px;font-weight:700;text-transform:uppercase;color:#64748b}
.tzd .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:${style === 'lines' ? '0 0 8px' : '10px 12px'};border-radius:${radius}px;background:${headBg};color:${headText};${style === 'banner' ? 'border:0' : boxBorder}}
.tzd .hd.right{flex-direction:row-reverse}.tzd .hd.center{flex-direction:column;align-items:center;text-align:center}
.tzd .hd .co{display:flex;gap:10px;align-items:flex-start}.tzd .hd.center .co{flex-direction:column;align-items:center}
.tzd .hd .logo{height:${px(config.logoHeight, 16, 160, 44)}px;width:auto;max-width:180px}
.tzd .cname{font-size:${title}px;font-weight:700;line-height:1.2;color:${style === 'banner' ? '#ffffff' : t.primary}}
.tzd .cinfo{font-size:${body}px;color:${style === 'banner' ? '#ffffff' : '#475569'}}
.tzd .tt{flex:0 0 auto;max-width:48%}.tzd .tt.right{text-align:right}.tzd .tt.center{text-align:center}.tzd .tt.left{text-align:left}
.tzd .badge{display:inline-block;padding:3px 10px;border-radius:${radius}px;font-size:${section}px;font-weight:700;text-transform:uppercase;background:${style === 'banner' ? '#ffffff' : t.primary};color:${style === 'banner' ? t.primary : '#ffffff'}}
.tzd .tsub{margin-top:3px;font-size:${Math.max(6, body - 1)}px;text-transform:uppercase;color:${style === 'banner' ? '#ffffff' : '#64748b'}}
.tzd .meta{display:flex;flex-wrap:wrap;gap:6px 14px;padding:7px 10px;border-radius:${radius}px;${boxBorder}}
.tzd .meta>div{flex:1 1 21%;min-width:21%;overflow-wrap:anywhere}
.tzd .meta .v{font-weight:700}
.tzd .pt{display:flex;gap:16px;padding:8px 10px;border-radius:${radius}px;background:${style === 'lines' ? 'transparent' : t.sectionBg};${boxBorder}}
.tzd .pt.stacked{flex-direction:column;gap:8px}.tzd .pt>div{flex:1 1 0;overflow-wrap:anywhere}
.tzd .pt .lbl,.tzd .sec-t{color:${t.sectionHeading}}
.tzd .sec-t{font-size:${section}px;font-weight:700;padding-bottom:4px}
.tzd .pt .nm{font-weight:700;font-size:${body + 1}px}
.tzd .it{font-size:${table}px;${b.table}}.tzd .it.auto{width:auto}
.tzd .it th{padding:${CELL_PADDING[config.cellPadding] || CELL_PADDING.standard};${b.cell};background:${t.tableHeaderBg};color:${t.tableHeaderText};font-weight:700;vertical-align:bottom}
.tzd .it td{padding:${CELL_PADDING[config.cellPadding] || CELL_PADDING.standard};${b.cell};color:#1e293b}
.tzd .it .n{white-space:nowrap}.tzd .it .t{overflow-wrap:break-word}${config.textWrapping === false ? '.tzd .it .t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' : ''}
.tzd .it.tight th,.tzd .it.tight td{padding:2px 2px}
.tzd .it.break th{white-space:normal}.tzd .it.break .t{white-space:normal;overflow-wrap:anywhere}
.tzd .it.break-all th,.tzd .it.break-all td{white-space:normal;overflow-wrap:anywhere}
.tzd .it .s{display:block;font-size:${Math.max(5, table - 1)}px;color:#64748b}
.tzd .it tr.alt td{background:#f8fafc}
.tzd .it tr.sum td{font-weight:700;background:${t.sectionBg}}
.tzd .it td.b{font-weight:700}
.tzd .cols{display:flex;gap:12px;align-items:flex-start}.tzd .cols>.l{flex:7 1 0}.tzd .cols>.r{flex:5 1 0}
.tzd .box{padding:6px 8px;border-radius:${radius}px;${boxBorder}}
.tzd .box+.box{margin-top:8px}
.tzd .hsn{font-size:${Math.max(6, table)}px}.tzd .hsn th{padding:2px 3px;font-weight:700;color:#475569;border-bottom:1px solid ${t.tableBorder}}.tzd .hsn td{padding:2px 3px;white-space:nowrap}.tzd .hsn tr.sum td{font-weight:700;border-top:1px solid ${t.tableBorder}}
.tzd .row{display:flex;justify-content:space-between;gap:10px;padding:1px 0}.tzd .row>span:last-child{white-space:nowrap}
.tzd .row.gt{margin:4px 0;padding:5px 8px;border-radius:${radius}px;background:${t.grandTotalBg};color:${t.grandTotalText};font-weight:700;font-size:${body + 2}px}
.tzd .row.due{font-weight:700}
.tzd .warn{color:#b45309;font-size:${Math.max(6, body - 1)}px}
.tzd .words{font-weight:700}
.tzd .qr{text-align:center;flex:0 0 auto}.tzd .qr img{width:92px;height:auto;max-height:130px;margin:0 auto}
.tzd .qr .cap{font-size:${Math.max(6, body - 1)}px;font-weight:700;padding-top:3px}.tzd .qr .upi{font-size:${Math.max(6, body - 2)}px;color:#475569;overflow-wrap:anywhere;max-width:130px}
.tzd .sig{display:flex;gap:16px;align-items:flex-end;padding-top:8px}
.tzd .sig>div{min-width:140px;text-align:center}.tzd .sig .sp{height:38px;display:flex;align-items:center;justify-content:center}.tzd .sig .sp img{max-height:38px;max-width:150px}
.tzd .sig .ln{border-top:1px solid #94a3b8;padding-top:3px;font-weight:700}
.tzd .ft{position:absolute;left:${page.left}mm;right:${page.right}mm;bottom:${page.bottom}mm;font-size:${px(config.footerFontSize, 5, 16, 8)}px;color:${t.footerText};text-align:center}
.tzd .ft .pn{color:#64748b}
.tzd .wm{position:absolute;left:0;right:0;top:45%;text-align:center;font-size:64px;font-weight:700;color:#e2e8f0;line-height:1}
.tzd .flt{display:flex;flex-wrap:wrap;gap:2px 16px;color:#334155}
.tzd .cards{display:flex;flex-wrap:wrap;gap:6px}.tzd .cards>div{min-width:100px;padding:5px 9px;border-radius:${radius}px;${boxBorder}}
.tzd .cards .v{font-weight:700;font-size:${body + 1}px}
.tzd .fig svg{display:block;width:100%;height:auto}
`;
}

/* ───────────────────────────── Item columns ───────────────────────────── */

const money = (v, config) => esc(formatMoney(v, config));
const sub = (text) => (text ? `<span class="s">${esc(text)}</span>` : '');
const join = (parts, sep) => parts.filter(Boolean).join(sep);

/** Cell of each column key of Settings → Print → Columns. `n` = never wraps. */
const COLUMN_CELL = {
  item_index: { n: true, html: (r) => esc(r.sno) },
  category_item_code: { html: (r) => `<b>${esc(r.name)}</b>${sub(join([r.category, r.code], ' · '))}` },
  category: { html: (r) => esc(r.category) },
  item_name: { html: (r) => `<b>${esc(r.name)}</b>` },
  item_code: { html: (r) => esc(r.code) },
  hsn_sac: { html: (r) => esc(r.hsn) },
  desc_model_size: { html: (r) => `${escapeLines(r.description)}${sub(join([r.model && `Model ${r.model}`, r.size], ' · '))}` },
  description: { html: (r) => escapeLines(r.description) },
  model_size: { html: (r) => esc(join([r.model, r.size], ' · ')) },
  serial_batch: { html: (r) => esc(join([r.serial, r.batch], ' / ')) },
  mfg_exp: { html: (r) => esc(join([r.mfg, r.exp], ' / ')) },
  mrp_disc: { n: true, html: (r, c) => (r.mrp ? `${money(r.mrp, c)}${r.mrpDiscount > 0 ? sub(`Disc. ${formatNumber(r.mrpDiscount, c)}`) : ''}` : '') },
  mrp: { n: true, html: (r, c) => (r.mrp ? money(r.mrp, c) : '') },
  discount_pct: { n: true, html: (r) => (r.discountPercent > 0 ? esc(formatPercent(r.discountPercent)) : '') },
  qty_unit: { n: true, html: (r, c) => `<b>${esc(qtyText(r, c))}</b>${r.unit ? ` ${esc(r.unit)}` : ''}` },
  quantity: { n: true, html: (r, c) => esc(qtyText(r, c)) },
  unit: { n: true, html: (r) => esc(r.unit) },
  price_tax: { n: true, html: (r, c) => `<b>${money(r.price, c)}</b>${r.taxPercent > 0 ? sub(`${formatMoney(r.priceWithTax, c)} with tax`) : ''}` },
  unit_price: { n: true, html: (r, c) => money(r.price, c) },
  taxable_amount: { n: true, html: (r, c) => money(r.taxableAmount, c) },
  discount_amount: { n: true, html: (r, c) => (r.discountAmount > 0 ? `${money(r.discountAmount, c)}${r.discountPercent > 0 ? sub(formatPercent(r.discountPercent)) : ''}` : '') },
  tax_rate_amount: { n: true, html: (r, c) => `${money(r.taxAmount, c)}${sub(formatPercent(r.taxPercent))}` },
  cgst_pct: { n: true, html: (r) => (r.cgstAmount > 0 ? esc(formatPercent(r.taxPercent / 2)) : '') },
  cgst_amount: { n: true, html: (r, c) => (r.cgstAmount > 0 ? money(r.cgstAmount, c) : '') },
  sgst_pct: { n: true, html: (r) => (r.sgstAmount > 0 ? esc(formatPercent(r.taxPercent / 2)) : '') },
  sgst_amount: { n: true, html: (r, c) => (r.sgstAmount > 0 ? money(r.sgstAmount, c) : '') },
  igst_pct: { n: true, html: (r) => (r.igstAmount > 0 ? esc(formatPercent(r.taxPercent)) : '') },
  igst_amount: { n: true, html: (r, c) => (r.igstAmount > 0 ? money(r.igstAmount, c) : '') },
  total_amount: { n: true, html: (r, c) => `<b>${money(r.amount, c)}</b>` },
};
const qtyText = (r, c) => (r.freeQty > 0 ? `${formatQuantity(r.quantity, c)} + ${formatQuantity(r.freeQty, c)}` : formatQuantity(r.quantity, c));

const SUM_OF = {
  taxable_amount: 'taxableAmount', discount_amount: 'discountAmount', tax_rate_amount: 'taxAmount',
  cgst_amount: 'cgstAmount', sgst_amount: 'sgstAmount', igst_amount: 'igstAmount', total_amount: 'amount',
};
/** Columns that show money: a document without money (a delivery challan) never prints them. */
const MONEY_COLUMNS = new Set(['mrp_disc', 'mrp', 'discount_pct', 'price_tax', 'unit_price', 'taxable_amount', 'discount_amount', 'tax_rate_amount', 'cgst_pct', 'cgst_amount', 'sgst_pct', 'sgst_amount', 'igst_pct', 'igst_amount', 'total_amount']);

const OPTIONAL_COLUMNS = {
  hsn_sac: (r) => r.hsn,
  desc_model_size: (r) => r.description || r.model || r.size,
  serial_batch: (r) => r.serial || r.batch,
  mfg_exp: (r) => r.mfg || r.exp,
  mrp_disc: (r) => r.mrp,
  discount_amount: (r) => r.discountAmount > 0,
  tax_rate_amount: (r) => r.taxAmount > 0 || r.taxPercent > 0,
};

const ALIGN = (a) => (['left', 'center', 'right'].includes(a) ? a : 'left');

/** A GST column that cannot apply to the document (IGST on a local sale, CGST / SGST on an inter-state one) is never printed. */
const appliesTo = (key, model) => {
  if (!model?.lines?.length) return true;
  if (key.startsWith('igst_')) return model.gstType === 'INTER' || model.lines.some((r) => r.igstAmount > 0);
  if (key.startsWith('cgst_') || key.startsWith('sgst_')) return model.gstType === 'INTRA' || model.lines.some((r) => r.cgstAmount > 0 || r.sgstAmount > 0);
  return true;
};

/** Visible columns in their configured order. */
export function visibleColumns(config, model) {
  return (config.columns || [])
    .filter((c) => c && c.visible !== false && COLUMN_CELL[c.key])
    .filter((c) => !(model?.kind === 'goods' && MONEY_COLUMNS.has(c.key)))
    .filter((c) => appliesTo(c.key, model))
    // The standard column set leaves out optional columns no line uses; a set the firm chose is printed as chosen.
    .filter((c) => !(config.autoColumns && OPTIONAL_COLUMNS[c.key] && model?.lines?.length && !model.lines.some(OPTIONAL_COLUMNS[c.key])));
}

function itemTable(model, config) {
  const cols = visibleColumns(config, model);
  if (cols.length === 0) return '';
  const share = cols.reduce((s, c) => s + (parseFloat(c.width) || 8), 0) || 1;
  const numeric = config.numericAlignment;
  const alignOf = (c) => (ALIGN(c.align) === 'right' && ['left', 'center', 'right'].includes(numeric) ? numeric : ALIGN(c.align));
  const head = cols.map((c) => `<th class="${COLUMN_CELL[c.key].n ? 'n' : 't'}" style="width:${((parseFloat(c.width) || 8) / share * 100).toFixed(2)}%;text-align:${alignOf(c)}">${esc(c.label)}</th>`).join('');
  const rows = model.lines.map((r, i) =>
    `<tr${config.alternateRowBg && i % 2 === 1 ? ' class="alt"' : ''}>${cols.map((c) => `<td class="${COLUMN_CELL[c.key].n ? 'n' : 't'}" style="text-align:${alignOf(c)}">${COLUMN_CELL[c.key].html(r, config)}</td>`).join('')}</tr>`);
  const minimum = Math.min(60, Math.max(0, Number(config.minRowsItemTable) || 0));
  for (let i = model.lines.length; i < minimum; i += 1) rows.push(`<tr data-empty="1">${cols.map(() => '<td>&nbsp;</td>').join('')}</tr>`);
  let total = '';
  if (model.lines.length > 0) {
    const cells = cols.map((c, i) => {
      if (c.key === 'qty_unit' || c.key === 'quantity') return `<td class="n" style="text-align:${alignOf(c)}">${esc(qtyText({ quantity: model.totalQty, freeQty: model.totalFreeQty }, config))}</td>`;
      if (SUM_OF[c.key] && model.kind !== 'goods') return `<td class="n" style="text-align:${alignOf(c)}">${money(model.lines.reduce((s, r) => s + (Number(r[SUM_OF[c.key]]) || 0), 0), config)}</td>`;
      return i === Math.min(1, cols.length - 1) ? '<td>Total</td>' : '<td></td>';
    });
    total = `<tr class="sum">${cells.join('')}</tr>`;
  }
  return `<table class="it${config.expandTable === false ? ' auto' : ''}" data-split="1"><thead><tr>${head}</tr></thead><tbody>${rows.join('')}${total}</tbody></table>`;
}

/* ───────────────────────────── Blocks ───────────────────────────── */

function header(model, config, copyLabel) {
  const co = model.company;
  const logo = config.printCompanyLogo !== false ? safeImage(co.logo) : '';
  const info = [];
  if (config.printAddress !== false && co.address) info.push(`<p class="cinfo">${escapeLines(co.address)}</p>`);
  const ids = [
    config.printGstin !== false && co.gstin ? `GSTIN: <b>${esc(co.gstin)}</b>` : '',
    config.printPan !== false && co.pan ? `PAN: <b>${esc(co.pan)}</b>` : '',
    config.printPhone !== false && co.phone ? `Ph: ${esc(co.phone)}` : '',
    config.printEmail !== false && co.email ? `Email: ${esc(co.email)}` : '',
    co.website ? esc(co.website) : '',
  ].filter(Boolean);
  if (ids.length) info.push(`<p class="cinfo">${ids.join(' &nbsp; ')}</p>`);
  const pos = ['left', 'center', 'right'].includes(config.logoPosition) ? config.logoPosition : 'left';
  const align = ['left', 'center', 'right'].includes(config.titleAlignment) ? config.titleAlignment : 'right';
  const subtitle = copyLabel || config.documentSubtitle || model.subtitle;
  return `<div class="hd ${pos}"><div class="co">${logo ? `<img class="logo" src="${esc(logo)}" alt="">` : ''}<div>${config.printCompanyName !== false && co.name ? `<h1 class="cname">${esc(co.name)}</h1>` : ''}${info.join('')}</div></div><div class="tt ${align}"><span class="badge">${esc(model.title)}</span>${subtitle ? `<p class="tsub">${esc(subtitle)}</p>` : ''}</div></div>`;
}

const titleOnly = (model, config, copyLabel) => {
  const subtitle = copyLabel || config.documentSubtitle || model.subtitle;
  return `<div class="tt ${ALIGN(config.titleAlignment || 'right')}" style="max-width:100%"><span class="badge">${esc(model.title)}</span>${subtitle ? `<p class="tsub">${esc(subtitle)}</p>` : ''}</div>`;
};

const metaBlock = (model) => (model.meta.length
  ? `<div class="meta">${model.meta.map(([l, v]) => `<div><p class="lbl">${esc(l)}</p><p class="v">${esc(v)}</p></div>`).join('')}</div>` : '');

const partyBlock = (model, config) => (model.parties.length
  ? `<div class="pt${config.billingShippingLayout === 'stacked' ? ' stacked' : ''}">${model.parties.map((p) =>
      `<div><p class="lbl">${esc(p.label)}</p>${p.name ? `<p class="nm">${esc(p.name)}</p>` : ''}${p.address ? `<p class="muted">${escapeLines(p.address)}</p>` : ''}${p.lines.map(partyLineHtml).join('')}</div>`).join('')}</div>` : '');

const TOTAL_SWITCH = { taxable: 'showTaxable', discount: 'showDiscount', cgst: 'showCgst', sgst: 'showSgst', igst: 'showIgst', roundOff: 'showRoundOff', total: 'showGrandTotal', received: 'showReceived', balance: 'showBalance' };
const SUPPLY_PREFIX = 'Place of supply: ';
/** A party line; the place of supply carries a test hook on its value (the printed text is unchanged). */
function partyLineHtml(l) {
  if (typeof l === 'string' && l.startsWith(SUPPLY_PREFIX)) {
    return `<p class="muted">${esc(SUPPLY_PREFIX)}<span data-testid="place-of-supply">${esc(l.slice(SUPPLY_PREFIX.length))}</span></p>`;
  }
  return `<p class="muted">${esc(l)}</p>`;
}

/** Totals the configuration shows. CGST and SGST share one switch in Settings → Print. */
export function visibleTotals(model, config) {
  return model.totals.filter((t) => {
    if (t.id === 'sgst') return config.showCgst !== false && config.showSgst !== false;
    if (t.id === 'total' && model.kind !== 'items') return true;
    return config[TOTAL_SWITCH[t.id]] !== false;
  });
}

function hsnBlock(model, config) {
  if (config.showHsnSummary === false || !model.hsn?.rows?.length) return '';
  const inter = model.gstType === 'INTER';
  const known = model.gstType !== 'UNKNOWN' || model.hsn.totals.cgst + model.hsn.totals.sgst + model.hsn.totals.igst > 0;
  const th = (l, right = true) => `<th style="text-align:${right ? 'right' : 'left'}">${l}</th>`;
  const td = (v) => `<td style="text-align:right">${v}</td>`;
  const rowHtml = (r, label, cls = '') => `<tr${cls}><td>${esc(label)}</td>${td(money(r.taxable, config))}${!known ? '' : inter ? td(money(r.igst, config)) : td(money(r.cgst, config)) + td(money(r.sgst, config))}${known ? td(money(r.cgst + r.sgst + r.igst, config)) : ''}</tr>`;
  return `<div class="box"><p class="lbl">Tax summary by HSN</p><table class="hsn"><thead><tr>${th('HSN / SAC', false)}${th('Taxable')}${!known ? '' : inter ? th('IGST') : th('CGST') + th('SGST')}${known ? th('Total Tax') : ''}</tr></thead><tbody>${model.hsn.rows.map((r) => rowHtml(r, r.hsn === 'N/A' ? '-' : r.hsn)).join('')}${rowHtml(model.hsn.totals, 'Total', ' class="sum"')}</tbody></table></div>`;
}

function summaryBlock(model, config) {
  const totals = visibleTotals(model, config);
  const rows = totals.map((t) =>
    `<div class="row${t.id === 'total' ? ' gt' : t.strong ? ' due' : ''}" data-total="${t.id}" data-testid="summary-${t.id}"><span>${esc(t.label)}</span><span>${t.id === 'discount' && model.kind === 'items' ? '- ' : ''}${money(t.value, config)}</span></div>`).join('');
  const left = [
    hsnBlock(model, config),
    model.gstWarning ? `<p class="warn" data-testid="gst-warning">${esc(model.gstWarning)}</p>` : '',
    config.showAmountInWords !== false && model.words ? `<div class="box"><p class="lbl">Amount in words</p><p class="words">${esc(model.words)}</p></div>` : '',
  ].join('');
  if (!rows && !left) return '';
  if (!rows) return left;
  return `<div class="cols"><div class="l">${left}</div><div class="r"><div class="box">${rows}</div></div></div>`;
}

function bankBlock(model, config) {
  const bank = config.showBankDetails !== false && model.bank.length
    ? `<p class="lbl">Bank details</p>${model.bank.map(([l, v]) => `<p>${esc(l)}: <b>${esc(v)}</b></p>`).join('')}${model.paymentInstructions ? `<p class="muted">${esc(model.paymentInstructions)}</p>` : ''}` : '';
  const qrImage = config.showQrCode !== false && model.qr ? safeImage(model.qr.image) : '';
  const qr = qrImage
    ? `<div class="qr"><img src="${esc(qrImage)}" alt="Payment QR"><p class="cap">${model.qr.amount > 0 ? `Scan to pay ${money(model.qr.amount, config)}` : 'Scan to pay'}</p>${model.qr.upiId ? `<p class="upi">${esc(model.qr.upiId)}</p>` : ''}</div>` : '';
  if (!bank && !qr) return '';
  return `<div class="box"><div class="cols"><div class="l">${bank}</div>${qr}</div></div>`;
}

function signatureBlock(model, config) {
  const parts = [];
  if (config.showReceiverSignature === true || (config.showReceiverSignature !== false && model.receiver)) {
    parts.push(`<div><div class="sp"></div><p class="ln">${esc(config.receiverSignatureLabel || 'Receiver Signature')}</p></div>`);
  }
  if (config.showAuthorizedSignature !== false) {
    const image = safeImage(model.signatureImage);
    parts.push(`<div>${model.company.name ? `<p class="muted">For ${esc(model.company.name)}</p>` : ''}<div class="sp">${image ? `<img src="${esc(image)}" alt="">` : ''}</div><p class="ln">${esc(config.signatureLabel || 'Authorised Signatory')}</p></div>`);
  }
  if (!parts.length) return '';
  const align = config.signatureAlignment;
  const justify = parts.length > 1 || align === 'both' ? 'space-between' : align === 'left' ? 'flex-start' : align === 'center' ? 'center' : 'flex-end';
  return `<div class="sig" style="justify-content:${justify}">${parts.join('')}</div>`;
}

const textBlock = (label, text, id) => (text
  ? `<div data-flow="1"><p class="lbl">${esc(label)}</p>${String(text).trim().split(/\r?\n/).map((l) => `<p class="muted"${id ? ` data-text="${id}"` : ''}>${esc(l) || '&nbsp;'}</p>`).join('')}</div>` : '');

function ledgerTable(model, config) {
  const l = model.ledger;
  const head = `<th class="n" style="width:6%">#</th>${l.hasNumbers ? '<th style="width:18%">Account No.</th>' : ''}<th>Account</th><th class="n" style="width:18%;text-align:right">Debit</th><th class="n" style="width:18%;text-align:right">Credit</th>`;
  const rows = l.rows.map((r, i) => `<tr${config.alternateRowBg && i % 2 === 1 ? ' class="alt"' : ''}><td class="n">${i + 1}</td>${l.hasNumbers ? `<td>${esc(r.number)}</td>` : ''}<td class="t"><b>${esc(r.account)}</b>${sub(r.note)}</td><td class="n" style="text-align:right">${r.debit ? money(r.debit, config) : ''}</td><td class="n" style="text-align:right">${r.credit ? money(r.credit, config) : ''}</td></tr>`).join('');
  return `<table class="it" data-split="1"><thead><tr>${head}</tr></thead><tbody>${rows}<tr class="sum"><td></td>${l.hasNumbers ? '<td></td>' : ''}<td>Total</td><td class="n" style="text-align:right">${money(l.debit, config)}</td><td class="n" style="text-align:right">${money(l.credit, config)}</td></tr></tbody></table>`;
}

function reportBlocks(model) {
  const out = [];
  if (model.description) out.push(`<p class="muted">${esc(model.description)}</p>`);
  if (model.filters?.length) out.push(`<div class="flt">${model.filters.map(([k, v]) => `<span><b>${esc(k)}:</b> ${esc(v)}</span>`).join('')}</div>`);
  if (model.summary?.length) out.push(`<div class="cards">${model.summary.map((s) => `<div><p class="lbl">${esc(s.label)}</p><p class="v">${esc(s.value)}</p></div>`).join('')}</div>`);
  if (model.figureHtml) out.push(`<div class="fig">${model.figureHtml}</div>`);
  if (!model.sections?.length) out.push('<p class="muted">This report has no table data for the selected filters.</p>');
  (model.sections || []).forEach((section) => {
    const cols = section.columns || [];
    if (section.heading) out.push(`<p class="sec-t" data-keep="1">${esc(section.heading)}</p>`);
    const cell = (c, i, bold) => {
      const text = String(c.text ?? '');
      // Numbers and dates stay on one line; words may wrap.
      const n = text.length <= 24 && /^[-+(₹$€£\d][\d\s,./:%₹$€£()+-]*(dr|cr)?\.?$/i.test(text.trim());
      return `<td${c.colSpan > 1 ? ` colspan="${c.colSpan}"` : ''} class="${n ? 'n' : 't'}${bold || c.bold ? ' b' : ''}" style="text-align:${ALIGN(c.align || cols[i]?.align)}">${esc(text)}</td>`;
    };
    const head = cols.map((c) => `<th style="text-align:${ALIGN(c.align)}">${esc(c.label)}</th>`).join('');
    const rows = (section.rows || []).map((r) => `<tr>${r.map((c, i) => cell(c, i)).join('')}</tr>`).join('');
    const empty = section.rows?.length ? '' : `<tr><td class="t" colspan="${Math.max(1, cols.length)}" style="text-align:center">${esc(section.emptyMessage || 'No records for the selected filters.')}</td></tr>`;
    const foot = (section.footRows || []).map((r) => `<tr class="sum">${r.map((c, i) => cell(c, i, true)).join('')}</tr>`).join('');
    out.push(`<table class="it" data-split="1"><thead><tr>${head}</tr></thead><tbody>${rows}${empty}${foot}</tbody></table>`);
  });
  return out;
}

/** The blocks of one document, in order. Each is kept together on a page except tables and long texts. */
export function documentBlocks(model, config, { copyLabel = '' } = {}) {
  const label = copyLabel || (config.printOriginalDuplicate !== false && model.copyLabels ? model.copyLabels[0] : '');
  const out = [config.printHeader !== false ? header(model, config, label) : titleOnly(model, config, label)];
  if (model.kind === 'report') {
    out.push(...reportBlocks(model));
    return out.filter(Boolean);
  }
  out.push(metaBlock(model), partyBlock(model, config));
  if (model.kind === 'ledger') out.push(ledgerTable(model, config));
  else if (model.kind === 'voucher') {
    if (model.allocations.length) {
      out.push('<p class="sec-t" data-keep="1">Settled against</p>', `<table class="it" data-split="1"><thead><tr><th>Document No.</th><th>Date</th><th style="text-align:right">Amount</th></tr></thead><tbody>${model.allocations.map((a) => `<tr><td class="t">${esc(a.no)}</td><td class="n">${esc(formatDate(a.date, config))}</td><td class="n" style="text-align:right">${money(a.amount, config)}</td></tr>`).join('')}</tbody></table>`);
    }
  } else if (model.lines.length || Number(config.minRowsItemTable) > 0) out.push(itemTable(model, config));
  if (model.kind !== 'goods') out.push(summaryBlock(model, config));
  out.push(bankBlock(model, config));
  out.push(textBlock(model.kind === 'ledger' ? 'Narration' : 'Notes', model.notes, 'notes'));
  if (config.printTerms !== false) out.push(textBlock('Terms & Conditions', model.terms, 'terms'));
  out.push(signatureBlock(model, config));
  return out.filter(Boolean);
}

/** The footer of one page. */
export function footerHtml(config, pageNo, pageCount, model = {}) {
  const parts = [];
  if (config.printFooter !== false && config.footerText) parts.push(`<p>${escapeLines(config.footerText)}</p>`);
  const number = config.showPageNumber !== false;
  const total = config.showTotalPages !== false;
  const label = number && total ? `Page ${pageNo} of ${pageCount}` : number ? `Page ${pageNo}` : total ? `${pageCount} page${pageCount === 1 ? '' : 's'}` : '';
  if (label) parts.push(`<p class="pn">${esc([model.kind === 'report' ? model.title : '', label].filter(Boolean).join(' · '))}</p>`);
  return parts.length ? `<div class="ft">${parts.join('')}</div>` : '';
}

/** A page: its blocks, footer and watermark. */
export const pageHtml = (blocksHtml, footer, watermark) =>
  `${watermark ? `<div class="wm">${esc(watermark)}</div>` : ''}<div class="in">${blocksHtml}</div>${footer}`;
export const blockHtml = (html) => `<div class="blk">${html}</div>`;
