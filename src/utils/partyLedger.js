import { isCancelledDoc, linkPayments } from './moneyMovements';

const num = (v) => Number(v || 0) || 0;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const lower = (v) => String(v || '').trim().toLowerCase();

function sortKey(row) {
  const raw = String(row.rawDate || '');
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const m = String(row.date || '').match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}

/**
 * Transactions of all parties (or of one, when `partyName` is given). Debit = the party owes more, credit = it owes
 * less. Money is counted once: through the payment rows, or on the document itself when it has no payment record.
 * The running balance ends at the party's saved balance.
 */
export function buildPartyLedger({ sales, saleReturns, purchases, purchaseReturns, paymentsIn, paymentsOut, expenses, parties, partyName = '' }) {
  const live = (list) => (list || []).filter((d) => !isCancelledDoc(d));
  const docs = { sales: live(sales), saleReturns: live(saleReturns), purchases: live(purchases), purchaseReturns: live(purchaseReturns) };
  const links = linkPayments(Object.values(docs).flat(), [...(paymentsIn || []), ...(paymentsOut || [])]);

  const base = (doc, type, refNo, fallbackName) => ({
    id: doc.id,
    partyId: doc.partyId || null,
    partyName: doc.partyName || doc.party || fallbackName,
    date: doc.date || '',
    rawDate: doc.rawDate || doc.date || '',
    type,
    rawType: doc.rawType,
    refNo: String(refNo || '-'),
    paymentType: doc.paymentType || doc.paymentMode || 'Cash',
    receivableBalance: 0,
    payableBalance: 0,
    moneyIn: 0,
    moneyOut: 0,
  });
  // `sign` +1: the document raises what the party owes us (sale, purchase return); -1: it lowers it.
  const document = (type, sign, fallbackName) => (doc) => {
    const total = num(doc.total ?? doc.grandTotal);
    const paid = num(doc.paidAmount ?? doc.received);
    const bal = num(doc.balance ?? total - paid);
    const direct = links.unexplained(doc);
    return {
      ...base(doc, type, doc.billNo || doc.invoiceNo || doc.docNo, fallbackName),
      paymentStatus: bal <= 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid',
      total,
      receivedPaid: paid,
      txnBalance: bal,
      receivableBalance: sign > 0 ? bal : 0,
      payableBalance: sign > 0 ? 0 : bal,
      debit: sign > 0 ? total : direct,
      credit: sign > 0 ? direct : total,
      moneyIn: sign > 0 ? direct : 0,
      moneyOut: sign > 0 ? 0 : direct,
    };
  };
  const payment = (type, incoming) => (p) => {
    const amount = num(p.total ?? p.amount);
    const settles = round2(amount + num(p.discountAmount));
    return {
      ...base(p, type, p.receiptNo, '-'),
      paymentStatus: 'Paid',
      total: amount,
      receivedPaid: amount,
      txnBalance: num(p.unusedAmount),
      debit: incoming ? 0 : settles,
      credit: incoming ? settles : 0,
      moneyIn: incoming ? amount : 0,
      moneyOut: incoming ? 0 : amount,
    };
  };

  const known = new Set((parties || []).map((p) => lower(p.name)));
  const rows = [
    ...docs.sales.map(document('Sale', 1, 'Cash Sale')),
    ...docs.saleReturns.map(document('Sale Return', -1, 'Cash Sale')),
    ...docs.purchases.map(document('Purchase', -1, 'Cash Purchase')),
    ...docs.purchaseReturns.map(document('Purchase Return', 1, 'Cash Purchase')),
    ...(paymentsIn || []).map(payment('Payment In', true)),
    ...(paymentsOut || []).map(payment('Payment Out', false)),
    // An expense is paid at once, so it never changes what a party owes.
    ...(expenses || []).filter((e) => known.has(lower(e.partyName || e.party))).map((e) => {
      const amount = num(e.total ?? e.amount);
      return { ...base(e, 'Expense', e.expenseNo, '-'), paymentStatus: e.status || 'Paid', total: amount, receivedPaid: amount, txnBalance: 0, debit: amount, credit: amount, moneyOut: amount };
    }),
  ].filter((r) => !partyName || lower(r.partyName) === lower(partyName));

  const ordered = rows.map((r, i) => ({ r, i, k: sortKey(r) })).sort((a, b) => a.k.localeCompare(b.k) || a.i - b.i).map((x) => x.r);
  const closing = (parties || [])
    .filter((p) => !partyName || lower(p.name) === lower(partyName))
    .reduce((sum, p) => sum + num(p.currentBalance ?? p.balance), 0);
  let running = round2(closing - ordered.reduce((sum, r) => sum + r.debit - r.credit, 0));
  return ordered.map((r) => {
    running = round2(running + r.debit - r.credit);
    return { ...r, runningBalance: Math.abs(running), runningBalanceType: running >= 0 ? 'Dr' : 'Cr' };
  });
}
