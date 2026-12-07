/**
 * Money display driven by the firm's settings:
 *  - Settings ▸ General ▸ Currency (symbol; Multi-Currency ▸ base currency sets it too)
 *  - Settings ▸ General ▸ Decimal places for amounts (0–4)
 * Amounts use Indian digit grouping (1,23,456.00), as on the firm's printed documents.
 */
import settingsStorage from './settingsStorage';

export function moneySettings(settings = settingsStorage.getSettings()) {
  const raw = Number.parseInt(settings?.decimalPlaces ?? 2, 10);
  const decimals = Number.isFinite(raw) ? Math.min(4, Math.max(0, raw)) : 2;
  const symbol = typeof settings?.currency === 'string' && settings.currency.trim() ? settings.currency.trim() : '₹';
  return { decimals, symbol };
}

/** Number with the firm's decimal places and Indian grouping, without a symbol: "1,23,456.00". */
export function formatAmount(amount, opts = {}) {
  const { decimals } = { ...moneySettings(opts.settings), ...(opts.decimals !== undefined ? { decimals: opts.decimals } : {}) };
  const n = Number(amount);
  const value = Number.isFinite(n) ? n : 0;
  return value.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Amount with the firm's currency symbol: "₹1,23,456.00" (or "$1,23,456.000" with 3 decimals and $). */
export function formatMoney(amount, opts = {}) {
  const { symbol } = moneySettings(opts.settings);
  const n = Number(amount);
  const value = Number.isFinite(n) ? n : 0;
  const body = formatAmount(Math.abs(value), opts);
  const sep = opts.space ? ' ' : '';
  return `${value < 0 ? '-' : ''}${symbol}${sep}${body}`;
}
