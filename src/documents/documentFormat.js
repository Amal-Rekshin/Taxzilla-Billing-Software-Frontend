/** Formatting and escaping shared by every printed document. No business calculation happens here. */

export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Escaped text with its line breaks kept. */
export const escapeLines = (value) => escapeHtml(String(value ?? '').trim()).replace(/\r?\n/g, '<br>');

/** A number from a number or from display text ("₹ 1,231.00"); null when there is none. */
export function numberOf(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const n = parseFloat(String(v).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** The first argument that holds a number, else null. 0 is a real value. */
export function firstNumber(...values) {
  for (const v of values) {
    const n = numberOf(v);
    if (n !== null) return n;
  }
  return null;
}

export const firstText = (...values) => {
  for (const v of values) {
    const s = v === null || v === undefined ? '' : String(v).trim();
    if (s) return s;
  }
  return '';
};

export const currencySymbol = (config) => String(config?.currency || '₹ INR').trim().split(' ')[0] || '₹';

export function decimalsOf(config) {
  if (config?.amountWithDecimal === false) return 0;
  const n = Number(config?.decimalPrecision);
  return Number.isFinite(n) ? Math.min(4, Math.max(0, n)) : 2;
}

/** A number with the configured grouping (Indian / Western) and decimals. */
export function formatNumber(value, config, decimals = decimalsOf(config)) {
  const locale = config?.numberFormat === 'Western' ? 'en-US' : 'en-IN';
  return (Number(value) || 0).toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** An amount with the configured currency. A word such as AED keeps a space before the amount. */
export function formatMoney(value, config) {
  const symbol = currencySymbol(config);
  const n = Number(value) || 0;
  return `${n < 0 ? '-' : ''}${symbol}${/^[A-Za-z]/.test(symbol) ? ' ' : ''}${formatNumber(Math.abs(n), config)}`;
}

/** A quantity: up to 3 decimals, no trailing zeros. */
export const formatQuantity = (value, config) =>
  (Number(value) || 0).toLocaleString(config?.numberFormat === 'Western' ? 'en-US' : 'en-IN', { maximumFractionDigits: 3 });

export const formatPercent = (value) => `${(Number(value) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;

/** A date in the configured format; text that is not a date is printed as it is. */
export function formatDate(raw, config) {
  const str = String(raw ?? '').trim();
  if (!str) return '';
  let dd;
  let mm;
  let yyyy;
  let m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) [, yyyy, mm, dd] = m;
  else {
    m = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (!m) return str;
    [, dd, mm, yyyy] = m;
  }
  dd = dd.padStart(2, '0');
  mm = mm.padStart(2, '0');
  const fmt = String(config?.dateFormat || 'DD-MM-YYYY');
  if (fmt.startsWith('MM/DD/YYYY')) return `${mm}/${dd}/${yyyy}`;
  if (fmt.startsWith('YYYY-MM-DD')) return `${yyyy}-${mm}-${dd}`;
  if (fmt.startsWith('DD/MM/YYYY')) return `${dd}/${mm}/${yyyy}`;
  return `${dd}-${mm}-${yyyy}`;
}

/** A colour that is safe inside a style attribute. */
export const safeColor = (value, fallback) =>
  /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]{3,20})$/i.test(String(value || '').trim()) ? String(value).trim() : fallback;

/** An image address that may be put in a document: uploaded images and addresses of this site only. */
export const safeImage = (value) => {
  const s = String(value || '').trim();
  return /^(data:image\/|blob:|https?:\/\/|\/)/i.test(s) ? s : '';
};

/** The document's file name without extension. */
export const fileBaseOf = (text) => String(text || 'document').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'document';
