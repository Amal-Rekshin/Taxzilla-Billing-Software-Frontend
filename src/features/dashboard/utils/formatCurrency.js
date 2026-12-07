import { formatMoney, moneySettings } from '../../../utils/money';

/**
 * Formats monetary amounts with Indian grouping (e.g. ₹1,23,456.00), using the firm's currency symbol and
 * decimal places (Settings ▸ General).
 */
export function formatCurrency(amount) {
  if (amount === null || amount === undefined || isNaN(Number(amount))) {
    return formatMoney(0);
  }
  const num = typeof amount === 'number' ? amount : parseFloat(String(amount));
  return formatMoney(num);
}

/**
 * Formats large amounts compactly for KPI cards on mobile / compact displays (e.g. ₹2.45L, ₹1.20Cr).
 */
export function formatCompactCurrency(amount) {
  const { symbol: cur } = moneySettings();
  if (amount === null || amount === undefined || isNaN(Number(amount))) {
    return `${cur}0`;
  }
  const num = Math.abs(typeof amount === 'number' ? amount : parseFloat(String(amount)));
  const sign = Number(amount) < 0 ? '-' : '';

  if (num >= 10000000) {
    return `${sign}${cur}${(num / 10000000).toFixed(2)}Cr`;
  }
  if (num >= 100000) {
    return `${sign}${cur}${(num / 100000).toFixed(2)}L`;
  }
  if (num >= 1000) {
    return `${sign}${cur}${(num / 1000).toFixed(1)}k`;
  }
  return `${sign}${cur}${num.toFixed(2)}`;
}
