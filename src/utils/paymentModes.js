// Single source of truth for payment modes on the frontend.
// The backend stores canonical codes (CASH, UPI, CARD, BANK_TRANSFER, NET_BANKING, CHEQUE, CREDIT);
// forms and tables use human labels ("Bank Transfer", "UPI / QR", "Net Banking").
// Keep the alias list in sync with taxzilla-backend PaymentModes.java.

const ALIASES = {
  CASH: 'CASH',
  CASH_DEPOSIT: 'CASH',
  CREDIT: 'CREDIT',
  UPI: 'UPI',
  UPI_QR: 'UPI',
  UPI_ONLINE: 'UPI',
  UPI_DIRECT: 'UPI',
  UPI_TRANSFER: 'UPI',
  QR: 'UPI',
  CARD: 'CARD',
  CREDIT_CARD: 'CARD',
  DEBIT_CARD: 'CARD',
  CREDIT_DEBIT_CARD: 'CARD',
  BANK: 'BANK_TRANSFER',
  BANK_TRANSFER: 'BANK_TRANSFER',
  NEFT: 'BANK_TRANSFER',
  RTGS: 'BANK_TRANSFER',
  IMPS: 'BANK_TRANSFER',
  NEFT_RTGS: 'BANK_TRANSFER',
  NEFT_IMPS: 'BANK_TRANSFER',
  BANK_TRANSFER_NEFT_RTGS: 'BANK_TRANSFER',
  BANK_TRANSFER_NEFT_IMPS: 'BANK_TRANSFER',
  NET_BANKING: 'NET_BANKING',
  NETBANKING: 'NET_BANKING',
  ONLINE: 'NET_BANKING',
  CHEQUE: 'CHEQUE',
  CHECK: 'CHEQUE',
  DD: 'CHEQUE',
  DEMAND_DRAFT: 'CHEQUE',
};

const LABELS = {
  CASH: 'Cash',
  CREDIT: 'Credit',
  UPI: 'UPI',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank Transfer',
  NET_BANKING: 'Net Banking',
  CHEQUE: 'Cheque',
};

export const BANK_ACC_PREFIX = 'BANK_ACC:';

export function isBankAccountMode(value) {
  return typeof value === 'string' && value.startsWith(BANK_ACC_PREFIX);
}

export function encodeBankAccountMode(accountId) {
  return accountId ? `${BANK_ACC_PREFIX}${accountId}` : 'Bank Transfer';
}

export function extractAccountIdFromPaymentMode(value) {
  if (!isBankAccountMode(value)) return null;
  const id = value.slice(BANK_ACC_PREFIX.length).trim();
  return id || null;
}

export function formatBankAccountLabel(acc) {
  if (!acc) return 'Bank Account';
  const name = acc.bank || acc.name || 'Bank Account';
  const acNo = acc.acNo && acc.acNo !== 'N/A' ? ` (${String(acc.acNo).slice(-4)})` : '';
  return `${name}${acNo}`;
}

/** Label or code -> canonical backend code. Unknown values become a sanitized upper-case code; blank -> null. */
export function toPaymentModeCode(value) {
  if (value === null || value === undefined) return null;
  if (isBankAccountMode(value)) return 'BANK_TRANSFER';
  const key = String(value).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!key) return null;
  return ALIASES[key] || key;
}

/** Code for an actual money movement: CREDIT/blank are not payments, so they fall back to CASH. */
export function toPaymentCode(value) {
  const code = toPaymentModeCode(value);
  return !code || code === 'CREDIT' ? 'CASH' : code;
}

/** Code or label -> display label used by the dropdowns ("Bank Transfer", "Net Banking", ...). */
export function paymentModeLabel(value, fallback = 'Cash', accounts = null) {
  if (isBankAccountMode(value)) {
    const accId = extractAccountIdFromPaymentMode(value);
    if (Array.isArray(accounts) && accId) {
      const matched = accounts.find((a) => String(a?.id) === String(accId));
      if (matched) return formatBankAccountLabel(matched);
    }
    return 'Bank Transfer';
  }
  const code = toPaymentModeCode(value);
  if (!code) return fallback;
  if (LABELS[code]) return LABELS[code];
  return code.split('_').map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ');
}

/** Everything except cash settles through a bank account. */
export function settlesThroughBank(value) {
  if (isBankAccountMode(value)) return true;
  const code = toPaymentModeCode(value);
  return Boolean(code) && code !== 'CASH' && code !== 'CREDIT';
}

const isUuid = (id) => /^[0-9a-fA-F-]{36}$/.test(String(id || ''));

/** Picks the backend account for a payment mode: exact BANK_ACC:<uuid> if specified, else BANK for non-cash modes, CASH for cash, then any synced account. */
export function pickAccountForMode(accounts, mode) {
  const list = Array.isArray(accounts) ? accounts.filter((a) => a && isUuid(a.id)) : [];
  const explicitId = extractAccountIdFromPaymentMode(mode);
  if (explicitId) {
    const exact = list.find((a) => String(a.id) === String(explicitId));
    if (exact) return exact;
  }
  const preferred = settlesThroughBank(mode) ? 'BANK' : 'CASH';
  const fallback = preferred === 'BANK' ? 'CASH' : 'BANK';
  const byType = (t) => list.find((a) => String(a.type || '').toUpperCase() === t);
  return byType(preferred) || byType(fallback) || list[0] || null;
}
