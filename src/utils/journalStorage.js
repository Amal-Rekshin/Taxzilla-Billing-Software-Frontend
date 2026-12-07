/**
 * journalStorage.js
 * Centralized Double-Entry Journal Voucher storage and ledger synchronization for Taxzilla.
 * Scoped per active firm; stored on the server since V7 (see syncFromServer), with reactive custom events.
 * Fully supports Batch, Batch Line, Voucher Type, Accounting Company, Seq, Account Number,
 * Description, and Debit/Credit columns as shown in standard enterprise journal vouchers.
 */

import api, { authStore } from '../services/api.js';
import { formatDateDisplay, formatDateInput } from './dateUtils.js';
import accountsStorage from './accountsStorage.js';
import partiesStorage from './partiesStorage.js';

export const JOURNAL_UPDATED_EVENT = 'taxzilla_journal_entries_updated';

function getActiveFirmId() {
  try {
    if (typeof window !== 'undefined') {
      const bizId =
        authStore?.getBusinessId?.() ||
        window.sessionStorage?.getItem('taxzilla_active_firm_id') ||
        window.localStorage?.getItem('taxzilla_active_firm_id') ||
        'default_firm';
      return String(bizId);
    }
  } catch {
    // Ignore error
  }
  return 'default_firm';
}

function getStorageKey(firmId) {
  const fId = firmId || getActiveFirmId();
  return `taxzilla_journal_vouchers_${fId}`;
}

export const ACCOUNT_NUMBERS_MAP = {
  'INTEREST RECEIVABLE': '1280-000',
  'FIRST NATIONAL - CD': '8050-010',
  'MUNICIPAL BONDS': '8050-020',
  'OTHER INVESTMENTS': '8050-010',
  'Cash': '1010-000',
  'Petty Cash': '1020-000',
  'Bank Account': '1030-000',
  'Undeposited Cheques': '1040-000',
  'Sundry Debtors': '1200-000',
  'Machinery & Equipment': '1510-000',
  'Furniture & Fixtures': '1520-000',
  'Office Computer & Electronics': '1530-000',
  'Sundry Creditors': '2010-000',
  'Owner Equity / Capital': '3010-000',
  'Drawings Account': '3020-000',
  'Retained Earnings': '3030-000',
  'Bank Loan / Overdraft': '2050-000',
  'Sales Account': '4010-000',
  'Services Revenue': '4020-000',
  'Discount Received': '4030-000',
  'Other Income': '4040-000',
  'Purchase Account': '5010-000',
  'Freight Inward': '5020-000',
  'Packaging Charges': '5030-000',
  'Input GST': '2210-000',
  'Input CGST': '2220-000',
  'Input SGST': '2230-000',
  'Input IGST': '2240-000',
  'Output GST': '2250-000',
  'Output CGST': '2260-000',
  'Output SGST': '2270-000',
  'Output IGST': '2280-000',
  'TDS Receivable': '1310-000',
  'TDS Payable': '2310-000',
  'TCS Receivable': '1320-000',
  'Rent Expense': '6010-000',
  'Salary Expense': '6020-000',
  'Electricity Charges': '6030-000',
  'Telephone & Internet': '6040-000',
  'Office Stationery': '6050-000',
  'Depreciation on Machinery': '6060-000',
  'Repairs & Maintenance': '6070-000',
  'Discount Allowed': '6080-000',
  'Bank Charges': '6090-000',
};

/**
 * Ids of the demo vouchers this file used to seed into every firm's browser storage (JV-1101, JV-001..003).
 * They are sample data, not the firm's records, so they are never moved to the server.
 */
export const LEGACY_SAMPLE_VOUCHER_IDS = new Set(['jv_sample_1101', 'jv_seed_1', 'jv_seed_2', 'jv_seed_3']);

export const STANDARD_CHART_OF_ACCOUNTS = [
  // Investment & Receivable Accounts
  'INTEREST RECEIVABLE',
  'FIRST NATIONAL - CD',
  'MUNICIPAL BONDS',
  'OTHER INVESTMENTS',
  // Current Assets & Banking
  'Cash',
  'Petty Cash',
  'Bank Account',
  'Undeposited Cheques',
  'Sundry Debtors',
  // Fixed Assets
  'Machinery & Equipment',
  'Furniture & Fixtures',
  'Office Computer & Electronics',
  // Liabilities & Capital
  'Sundry Creditors',
  'Owner Equity / Capital',
  'Drawings Account',
  'Retained Earnings',
  'Bank Loan / Overdraft',
  // Revenue & Sales
  'Sales Account',
  'Services Revenue',
  'Discount Received',
  'Other Income',
  // Purchases & Direct Costs
  'Purchase Account',
  'Freight Inward',
  'Packaging Charges',
  // Duties & Taxes
  'Input GST',
  'Input CGST',
  'Input SGST',
  'Input IGST',
  'Output GST',
  'Output CGST',
  'Output SGST',
  'Output IGST',
  'TDS Receivable',
  'TDS Payable',
  'TCS Receivable',
  // Operating Expenses
  'Rent Expense',
  'Salary Expense',
  'Electricity Charges',
  'Telephone & Internet',
  'Office Stationery',
  'Depreciation on Machinery',
  'Repairs & Maintenance',
  'Discount Allowed',
  'Bank Charges',
];

export function normalizeJournalEntry(entry, index = 0) {
  if (!entry) return null;
  const rawRows = Array.isArray(entry.rows) ? entry.rows : [];
  const rows = rawRows.map((r, rIdx) => {
    const id = r.id || rIdx + 1;
    const seq = r.seq || String(rIdx + 1).padStart(2, '0');
    const account = r.account || r.description || 'Cash';
    const description = r.description || r.account || '';
    const accountNumber =
      r.accountNumber || ACCOUNT_NUMBERS_MAP[account] || '';
    let type = r.type || 'Debit';
    let debitAmount = r.debitAmount;
    let creditAmount = r.creditAmount;
    let amount = r.amount;

    if (debitAmount !== undefined && debitAmount !== '' && Number(debitAmount) > 0) {
      type = 'Debit';
      amount = Number(debitAmount);
      creditAmount = 0;
    } else if (creditAmount !== undefined && creditAmount !== '' && Number(creditAmount) > 0) {
      type = 'Credit';
      amount = Number(creditAmount);
      debitAmount = 0;
    } else if (amount !== undefined && amount !== '') {
      const numAmt = Number(amount) || 0;
      if (type === 'Debit') {
        debitAmount = numAmt;
        creditAmount = 0;
      } else {
        creditAmount = numAmt;
        debitAmount = 0;
      }
    } else {
      debitAmount = 0;
      creditAmount = 0;
      amount = 0;
    }

    return {
      id,
      seq,
      accountNumber,
      account,
      description,
      type,
      debitAmount: Number(debitAmount) || 0,
      creditAmount: Number(creditAmount) || 0,
      amount: Number(amount) || 0,
    };
  });

  const totalDebit = rows
    .filter((r) => r.type === 'Debit')
    .reduce((sum, r) => sum + (Number(r.debitAmount) || Number(r.amount) || 0), 0);

  return {
    id: entry.id || `jv_${Date.now()}_${index}`,
    voucherNo: entry.voucherNo || `JV-${String(index + 1).padStart(3, '0')}`,
    batch: entry.batch || (entry.voucherNo ? entry.voucherNo.replace(/\D/g, '') || '1101' : '1101'),
    batchLine: entry.batchLine || '1',
    description: entry.description || entry.narration || '',
    entryDate: entry.entryDate || entry.effectiveDate || '31/01/2026',
    effectiveDate: entry.effectiveDate || entry.entryDate || '31/01/2026',
    type: entry.type || entry.voucherType || 'A',
    referenceNo: entry.referenceNo || '',
    accountingCompany: entry.accountingCompany || '10 - CORPORATE',
    rows,
    narration: entry.narration || entry.description || '',
    totalAmount: Number(entry.totalAmount || totalDebit || 0),
    status: entry.status || 'Balanced',
    createdAt: entry.createdAt || new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Server-backed storage (V7). The firm's vouchers live in the database; this module keeps an in-memory copy for
// synchronous rendering and sends every change to the API. Vouchers a browser still holds in localStorage (from
// before V7) are uploaded once per firm, then removed locally; anything that could not be uploaded stays for a retry.

let cache = { firmId: null, entries: [], loaded: false };
let syncInFlight = null;
let migrationIssues = [];

function emit(firmId) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(JOURNAL_UPDATED_EVENT, { detail: { entries: [...cache.entries], firmId } }));
}

/** A voucher from the API in the shape the journal screens use. */
export function mapBackendJournalEntry(e) {
  if (!e) return null;
  const rows = (e.lines || []).map((l, i) => {
    const debit = Number(l.debitAmount || 0);
    const credit = Number(l.creditAmount || 0);
    return {
      id: l.id || i + 1,
      seq: l.seq || String(i + 1).padStart(2, '0'),
      accountNumber: l.accountNumber || '',
      account: l.account || '',
      description: l.description || l.account || '',
      type: debit > 0 ? 'Debit' : 'Credit',
      debitAmount: debit,
      creditAmount: credit,
      amount: debit || credit,
    };
  });
  return {
    id: e.id,
    voucherNo: e.voucherNo || '',
    batch: e.batch || '',
    batchLine: e.batchLine || '',
    description: e.description || '',
    entryDate: e.entryDate ? formatDateDisplay(e.entryDate) : '',
    effectiveDate: e.effectiveDate ? formatDateDisplay(e.effectiveDate) : '',
    type: e.voucherType || '',
    referenceNo: e.referenceNo || '',
    accountingCompany: e.accountingCompany || '',
    rows,
    narration: e.narration || '',
    totalAmount: Number(e.totalAmount || 0),
    status: e.status || 'Balanced',
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  };
}

/** Screen voucher -> API request (every line, with exactly one of debit / credit). */
function toRequest(entry, clientRef) {
  const rows = Array.isArray(entry.rows) ? entry.rows : [];
  return {
    voucherNo: entry.voucherNo,
    batch: entry.batch || null,
    batchLine: entry.batchLine || null,
    voucherType: entry.type || entry.voucherType || null,
    description: entry.description || null,
    entryDate: formatDateInput(entry.entryDate || entry.effectiveDate) || null,
    effectiveDate: formatDateInput(entry.effectiveDate || entry.entryDate) || null,
    referenceNo: entry.referenceNo || null,
    accountingCompany: entry.accountingCompany || null,
    narration: entry.narration || null,
    clientRef: clientRef || undefined,
    lines: rows.map((r) => {
      const isDebit = r.type ? r.type === 'Debit' : Number(r.debitAmount) > 0;
      const amount = Number(isDebit ? (r.debitAmount || r.amount) : (r.creditAmount || r.amount)) || 0;
      return {
        seq: r.seq ? String(r.seq) : undefined,
        accountNumber: r.accountNumber || null,
        account: r.account || r.description || '',
        description: r.description || null,
        debitAmount: isDebit ? amount : 0,
        creditAmount: isDebit ? 0 : amount,
      };
    }),
  };
}

/** Moves this browser's pre-V7 vouchers of the firm to the server (once; safe to repeat thanks to clientRef). */
async function migrateLegacyEntries(firmId) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const key = getStorageKey(firmId);
  let legacy;
  try {
    legacy = JSON.parse(window.localStorage.getItem(key) || 'null');
  } catch {
    legacy = null;
  }
  if (!Array.isArray(legacy) || legacy.length === 0) {
    try { window.localStorage.removeItem(key); } catch { /* ignore */ }
    return;
  }
  const own = legacy.filter((e) => e && !LEGACY_SAMPLE_VOUCHER_IDS.has(String(e.id)));
  const failed = [];
  for (let i = 0; i < own.length; i++) {
    const entry = normalizeJournalEntry(own[i], i);
    try {
      await api.journal.create(toRequest(entry, String(own[i].id || `legacy_${i}`)));
    } catch (err) {
      failed.push(own[i]);
      migrationIssues.push(`${entry.voucherNo}: ${err?.message || 'not uploaded'}`);
    }
  }
  try {
    if (failed.length > 0) window.localStorage.setItem(key, JSON.stringify(failed));
    else window.localStorage.removeItem(key);
  } catch { /* ignore */ }
}

export const journalStorage = {
  EVENT_NAME: JOURNAL_UPDATED_EVENT,

  /** The active firm's vouchers from the last sync; starts a sync when this firm has not been loaded yet. */
  getJournalEntries(firmId) {
    const fId = String(firmId || getActiveFirmId());
    if (cache.firmId !== fId || !cache.loaded) {
      if (cache.firmId !== fId) cache = { firmId: fId, entries: [], loaded: false };
      this.syncFromServer().catch(() => {});
    }
    return [...cache.entries];
  },

  /** Loads the active firm's vouchers from the server (after moving any pre-V7 browser vouchers there). */
  async syncFromServer() {
    if (!authStore?.isAuthenticated?.() || !authStore?.hasBusiness?.()) return [...cache.entries];
    const fId = String(getActiveFirmId());
    if (syncInFlight && syncInFlight.firmId === fId) return syncInFlight.promise;
    const promise = (async () => {
      migrationIssues = [];
      await migrateLegacyEntries(fId);
      const list = await api.journal.list();
      if (String(getActiveFirmId()) !== fId) return [...cache.entries];
      cache = { firmId: fId, entries: (Array.isArray(list) ? list : []).map(mapBackendJournalEntry), loaded: true };
      emit(fId);
      return [...cache.entries];
    })().finally(() => {
      if (syncInFlight && syncInFlight.firmId === fId) syncInFlight = null;
    });
    syncInFlight = { firmId: fId, promise };
    return promise;
  },

  /** Vouchers of this browser that could not be moved to the server in the last sync (voucher number: reason). */
  getMigrationIssues() {
    return [...migrationIssues];
  },

  async addJournalEntry(entryData) {
    const saved = mapBackendJournalEntry(await api.journal.create(toRequest(entryData)));
    cache.entries = [saved, ...cache.entries.filter((e) => String(e.id) !== String(saved.id))];
    emit(cache.firmId);
    return saved;
  },

  /** Saves an edit on the server first; the in-memory copy changes only when the server accepted it. */
  async updateJournalEntry(id, updatedFields) {
    const existing = cache.entries.find((e) => String(e.id) === String(id)) || {};
    const saved = mapBackendJournalEntry(await api.journal.update(id, toRequest({ ...existing, ...updatedFields })));
    cache.entries = cache.entries.map((e) => (String(e.id) === String(id) ? saved : e));
    emit(cache.firmId);
    return saved;
  },

  async deleteJournalEntry(id) {
    await api.journal.delete(id);
    cache.entries = cache.entries.filter((e) => String(e.id) !== String(id));
    emit(cache.firmId);
    return true;
  },

  getNextVoucherNo(existingList) {
    const list = existingList || cache.entries;
    let maxNum = 0;
    list.forEach((e) => {
      if (e.voucherNo) {
        const match = String(e.voucherNo).match(/(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) maxNum = num;
        }
      }
    });
    const next = maxNum + 1;
    return `JV-${String(next).padStart(3, '0')}`;
  },

  getAllAvailableAccounts() {
    const accountsSet = new Set(STANDARD_CHART_OF_ACCOUNTS);

    // Add Live Bank and Cash accounts
    try {
      const liveAccounts = accountsStorage?.getAccounts?.() || [];
      liveAccounts.forEach((acc) => {
        if (acc.name) accountsSet.add(acc.name.trim());
      });
    } catch {}

    // Add Live Parties (Customers & Suppliers)
    try {
      const parties = partiesStorage?.getParties?.() || [];
      parties.forEach((p) => {
        if (p.name) accountsSet.add(p.name.trim());
      });
    } catch {}

    return Array.from(accountsSet);
  },
};

if (typeof window !== 'undefined') {
  window.addEventListener('taxzilla_active_firm_changed', () => {
    cache = { firmId: null, entries: [], loaded: false };
  });
}

export default journalStorage;
