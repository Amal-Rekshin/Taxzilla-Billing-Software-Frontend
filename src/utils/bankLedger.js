const num = (v) => Number(v || 0) || 0;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
// Saved payments carry paymentMode / paymentType (the mapped names), not `mode`.
const modeOf = (p) => String(p.mode || p.paymentMode || p.paymentType || '').trim().toLowerCase();

function sortKey(d) {
  const iso = String(d || '').match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const m = String(d || '').match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}

/**
 * Money in and out of one bank account (`account`), or of all of them (`account` null). The running balance ends at the
 * balance saved on the account.
 */
export function buildBankStatement({ accounts, account, paymentsIn, paymentsOut, expenses, entries }) {
  const bankIds = new Set((accounts || []).map((a) => String(a.id)));
  const belongs = (accountId, isCash) => {
    const id = accountId ? String(accountId) : '';
    if (account) return id === String(account.id);
    return id ? bankIds.has(id) : !isCash; // not linked to an account: shown under "All", unless it was cash
  };
  const rows = [];
  const add = (id, date, description, type, refNo, credit, debit) => rows.push({
    id, date, description, type, refNo: String(refNo || '-'), credit: num(credit), debit: num(debit), status: 'Cleared',
  });
  const isCash = (p) => ['', 'cash'].includes(modeOf(p));
  // A cheque reaches the bank only once Cleared (until then: Cheques Pending; bounced: reversed), as the balance and ledger.
  const inBank = (p) => p.chequeInBank !== false;
  (paymentsIn || []).filter((p) => inBank(p) && belongs(p.accountId, isCash(p))).forEach((p) =>
    add(`in-${p.id}`, p.date, `Payment from ${p.partyName || p.party || 'Customer'}`, 'Payment In', p.receiptNo || p.reference, p.total ?? p.amount, 0));
  (paymentsOut || []).filter((p) => inBank(p) && belongs(p.accountId, isCash(p))).forEach((p) =>
    add(`out-${p.id}`, p.date, `Payment to ${p.partyName || p.party || 'Supplier'}`, 'Payment Out', p.receiptNo || p.reference, 0, p.total ?? p.amount));
  (expenses || []).filter((e) => inBank(e) && belongs(e.accountId || e.bankAccountId, isCash(e))).forEach((e) =>
    add(`exp-${e.id}`, e.date, `Expense: ${e.categoryName || e.category || 'General'}`, 'Expense', e.expenseNo, 0, e.total ?? e.amount));
  // Deposits, withdrawals and transfers (their `debit` is money in).
  (entries || []).filter((t) => t.type !== 'Opening Balance' && belongs(t.accountId, false)).forEach((t) =>
    add(`entry-${t.id}`, t.displayDate || t.date, t.name || t.type, t.type, t.refNo, t.debit, t.credit));

  const ordered = rows.map((r, i) => ({ r, i, k: sortKey(r.date) })).sort((a, b) => a.k.localeCompare(b.k) || a.i - b.i).map((x) => x.r);
  const closing = account ? num(account.balance) : (accounts || []).reduce((s, a) => s + num(a.balance), 0);
  let balance = round2(closing - ordered.reduce((s, r) => s + r.credit - r.debit, 0));
  return ordered.map((r) => {
    balance = round2(balance + r.credit - r.debit);
    return { ...r, balance };
  });
}
