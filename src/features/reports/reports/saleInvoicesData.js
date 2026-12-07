/**
 * Data and calculations of the Sale Invoices report (kept free of React so they can be unit tested).
 *
 * Source: GET /sales/invoices — firm-isolated by the active-firm header and hierarchy-scoped on the server
 * (Admin: own + their Users' invoices; User: own). Period and party are sent to the server; status, payment type
 * and "created by" are applied here to the server's rows because status is derived (Overdue is not stored).
 *
 * Rules shared with the Sale Invoices screen (utils/invoiceActionGuards.js):
 *   status        deriveInvoiceStatus — Cancelled > Paid > Overdue > Partial > Unpaid
 *   payment type  displayPaymentType  — "Cash" with nothing received is shown as Credit
 *   totals        cancelled invoices are listed but excluded from sales / received / balance
 */
import api from '../../../services/api';
import { parseDate } from '../../../utils/dateUtils';
import {
  compareInvoicesNewestFirst,
  deriveInvoiceStatus,
  displayPaymentType,
  isCancelledInvoice,
} from '../../../utils/invoiceActionGuards';
import { mapBackendTransactionToFrontend } from '../../../utils/salesStorage';

export const STATUS_OPTIONS = ['Paid', 'Partial', 'Unpaid', 'Overdue', 'Cancelled'];

const PAGE_SIZE = 500;
const MAX_PAGES = 40; // 20,000 invoices per report run

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Query for the server: only the filters it supports, never empty values. */
export function buildInvoiceQuery({ from, to, partyId }, page) {
  const q = { page: String(page), size: String(PAGE_SIZE), sort: 'date,desc' };
  if (from) q.fromDate = from;
  if (to) q.toDate = to;
  if (partyId) q.partyId = partyId;
  return q;
}

/**
 * Every invoice matching the server-side filters, following pages until the last one.
 * Returns { invoices, truncated } — truncated when the safety cap stopped paging.
 */
export async function fetchSaleInvoices(filters, { listInvoices = (q) => api.sales.listInvoices(q) } = {}) {
  const raw = [];
  let page = 0;
  let truncated = false;
  for (;;) {
    const res = await listInvoices(buildInvoiceQuery(filters, page));
    const content = Array.isArray(res) ? res : res?.content || [];
    raw.push(...content);
    const last = Array.isArray(res) || content.length === 0 || res?.last !== false;
    if (last) break;
    page += 1;
    if (page >= MAX_PAGES) {
      truncated = true;
      break;
    }
  }
  const invoices = raw.map(mapBackendTransactionToFrontend).filter(Boolean);
  return { invoices, truncated };
}

/** One report row per invoice. No value is invented: missing fields stay empty. */
export function toReportRow(inv, now = new Date()) {
  return {
    id: inv.id,
    date: inv.rawDate ? inv.date : '',
    rawDate: inv.rawDate || '',
    invoiceNo: inv.invoiceNo || inv.docNo || '',
    partyName: inv.partyName || inv.party || '',
    partyId: inv.partyId || null,
    paymentType: displayPaymentType(inv),
    total: num(inv.total),
    received: num(inv.received ?? inv.paidAmount),
    balance: num(inv.balance),
    // Without a due date the invoice is due on its date (same rule as the Sale Invoices screen).
    dueDate: inv.rawDate ? inv.dueDate || '' : '',
    status: deriveInvoiceStatus(inv, parseDate, now),
    cancelled: isCancelledInvoice(inv),
    createdBy: inv.createdBy || null,
  };
}

/** Client-side filters on top of the server result. */
export function applyClientFilters(rows, { status = 'all', paymentType = 'all', userId = 'all' }) {
  return rows.filter(
    (r) =>
      (status === 'all' || r.status === status) &&
      (paymentType === 'all' || r.paymentType === paymentType) &&
      (userId === 'all' || String(r.createdBy || '') === userId)
  );
}

/** Newest first: invoice date, then invoice number (same order as the Sale Invoices screen). */
export function sortNewestFirst(rows) {
  return [...rows].sort((a, b) =>
    compareInvoicesNewestFirst({ rawDate: a.rawDate, docNo: a.invoiceNo }, { rawDate: b.rawDate, docNo: b.invoiceNo }, parseDate)
  );
}

/** Report figures. Cancelled invoices are counted separately and excluded from every amount. */
export function summarize(rows) {
  const counted = rows.filter((r) => !r.cancelled);
  const round2 = (v) => Math.round(v * 100) / 100;
  const sum = (list, key) => round2(list.reduce((s, r) => s + r[key], 0));
  const overdue = counted.filter((r) => r.status === 'Overdue');
  return {
    invoiceCount: counted.length,
    cancelledCount: rows.length - counted.length,
    total: sum(counted, 'total'),
    received: sum(counted, 'received'),
    balance: sum(counted, 'balance'),
    overdueBalance: sum(overdue, 'balance'),
    overdueCount: overdue.length,
  };
}
