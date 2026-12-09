/**
 * Taxzilla Accounts Storage
 * Manages Cash, Bank, and Loan accounts with reactive events, persistent storage,
 * and Spring Boot backend synchronization.
 */
import { api, authStore } from '../services/api';
import { getBootstrapSyncPromise, waitForBootstrapSync } from '../services/bootstrapSyncCoordinator';
import { formatDateDisplay, formatDateInput } from './dateUtils';
import { normalizeUpiId } from './upiQr';

const EVENT_NAME = 'taxzilla_bank_accounts_updated';

// Bank account form fields with no backend column of their own; stored in accounts.extra_data_json.
// The UPI ID has its own column since V12 (accounts.upi_id); a backend without it still gets it in the JSON.
const ACCOUNT_EXTRA_FIELDS = ['branch', 'asOfDate', 'isDefault', 'printBankDetails', 'printOfflineUPI', 'acceptPaymentsOnline'];
const isUuidId = (v) => /^[0-9a-fA-F-]{36}$/.test(String(v || ''));

function parseAccountExtras(json) {
  if (!json || typeof json !== 'string') return {};
  try {
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function buildAccountExtraDataJson(account, base = '') {
  const extras = { ...parseAccountExtras(base) };
  ACCOUNT_EXTRA_FIELDS.forEach((k) => {
    if (account[k] !== undefined) extras[k] = account[k];
  });
  if (account.upiColumns === false) {
    // Backend without the V12 columns: the UPI ID still lives in the JSON.
    if (account.upiId !== undefined) extras.upiId = account.upiId;
  } else {
    delete extras.upiId;
  }
  return Object.keys(extras).length > 0 ? JSON.stringify(extras) : '';
}

/** One backend account (API response or bootstrap entity) as the Cash & Bank screens use it. */
export function mapBackendAccount(acc) {
  const extras = parseAccountExtras(acc.extraDataJson);
  // A V12 backend always sends upiQrSource; without it the UPI ID is still read from (and written to) the JSON.
  const upiColumns = acc.upiQrSource !== undefined;
  return {
    branch: extras.branch || '',
    upiId: upiColumns ? (acc.upiId || '') : (extras.upiId || ''),
    upiPayeeName: acc.upiPayeeName || '',
    upiQrSource: acc.upiQrSource || 'GENERATED',
    upiQrImageId: acc.upiQrImageId || null,
    upiColumns,
    asOfDate: extras.asOfDate || '',
    printBankDetails: extras.printBankDetails ?? true,
    printOfflineUPI: extras.printOfflineUPI ?? true,
    acceptPaymentsOnline: extras.acceptPaymentsOnline ?? false,
    id: acc.id,
    name: acc.name,
    acNo: acc.accountNumber || 'N/A',
    ifsc: acc.ifsc || 'N/A',
    bank: acc.type === 'BANK' ? (acc.bankName || acc.name) : 'Cash Account',
    bankName: acc.bankName || '',
    type: acc.type,
    balance: Number(acc.currentBalance ?? acc.openingBalance ?? 0),
    openingBalance: Number(acc.openingBalance ?? 0),
    isDefault: Boolean(extras.isDefault ?? acc.isDefault),
    extraDataJson: acc.extraDataJson || '',
  };
}
const LOAN_EVENT_NAME = 'taxzilla_loan_accounts_updated';

// ---- Loan accounts (server-side since V6) ------------------------------------------------------------------
const parseRate = (v) => {
  const n = parseFloat(String(v ?? '').replace('%', ''));
  return Number.isFinite(n) ? n : null;
};

/** A loan from the API as the Loan Accounts screen uses it. */
export function mapBackendLoan(l) {
  if (!l) return null;
  return {
    id: l.id,
    name: l.name || '',
    bank: l.lender || '',
    lender: l.lender || '',
    acNo: l.accountNumber || '',
    loanAmount: Number(l.sanctionedAmount || 0),
    balance: Number(l.outstandingBalance || 0),
    interestRate: l.interestRate !== null && l.interestRate !== undefined ? `${Number(l.interestRate)}%` : '',
    tenorMonths: l.tenorMonths ?? '',
    emiAmount: Number(l.emiAmount || 0),
    disbursedDate: l.disbursedDate ? formatDateDisplay(l.disbursedDate) : '',
    status: l.status || 'ACTIVE',
    notes: l.notes || '',
    repayments: (l.repayments || []).map((r) => ({
      id: r.id,
      amount: Number(r.amount || 0),
      date: formatDateDisplay(r.repaymentDate),
      refNo: r.referenceNo || '—',
      notes: r.notes || '',
      balanceAfter: Number(r.balanceAfter || 0),
      paidFromAccountId: r.paidFromAccountId || null,
      paidFromAccountName: r.paidFromAccountName || '',
      reversedAt: r.reversedAt || null,
      reversalReason: r.reversalReason || '',
    })),
    createdAt: l.createdAt,
    updatedAt: l.updatedAt,
  };
}

/** Loan form / screen fields -> API request. */
function loanToRequest(d) {
  const acNo = d.acNo ?? d.accountNumber;
  const sanctioned = Number(d.loanAmount ?? d.sanctionedAmount);
  const balance = d.balance ?? d.outstandingBalance;
  return {
    name: d.name || d.loanName,
    lender: d.bank || d.lender || null,
    accountNumber: acNo && acNo !== 'N/A' ? String(acNo) : null,
    sanctionedAmount: Number.isFinite(sanctioned) ? sanctioned : null,
    outstandingBalance: balance !== undefined && balance !== null && balance !== '' ? Number(balance) : null,
    interestRate: parseRate(d.interestRate),
    tenorMonths: d.tenorMonths !== undefined && d.tenorMonths !== '' ? parseInt(d.tenorMonths, 10) || null : null,
    emiAmount: d.emiAmount !== undefined && d.emiAmount !== '' ? Number(d.emiAmount) || 0 : null,
    disbursedDate: d.disbursedDate ? formatDateInput(d.disbursedDate) || null : null,
    notes: d.notes ?? null,
  };
}


// Clean up legacy mock data stored in localStorage if present
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    const keysToRemove = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k.startsWith('taxzilla_bank_accounts_data') ||
          k.startsWith('taxzilla_bank_transactions_data') ||
          k.startsWith('taxzilla_loan_accounts_data'))
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch (e) {
    // ignore storage access errors
  }
}

// In-memory reactive state (no hardcoded accounts or localStorage persistence)
let accountsCache = [];
let transactionsCache = [];
let loanAccountsCache = [];
let lastAccountsSyncTime = 0;
let hasBootstrappedAccounts = false;

export function invalidateAccountsCache() {
  lastAccountsSyncTime = 0;
  hasBootstrappedAccounts = false;
}

function initAccountsCache() {
  if (!Array.isArray(accountsCache)) {
    accountsCache = [];
  }
  return accountsCache;
}

function initTransactionsCache() {
  if (!Array.isArray(transactionsCache)) {
    transactionsCache = [];
  }
  return transactionsCache;
}

function initLoanAccountsCache() {
  if (!Array.isArray(loanAccountsCache)) {
    loanAccountsCache = [];
  }
  return loanAccountsCache;
}

function broadcastUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(EVENT_NAME, {
        detail: { accounts: [...(accountsCache || [])] },
      })
    );
  }
}

function broadcastLoanUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(LOAN_EVENT_NAME, {
        detail: { loans: [...(loanAccountsCache || [])] },
      })
    );
  }
}

let accountsSyncInFlight = null;

// Uploaded UPI QR images as data URLs, by image id (immutable: a new upload gets a new id).
const upiQrImageCache = new Map();
const upiQrImageInFlight = new Map();

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Could not read the QR image'));
    reader.readAsDataURL(blob);
  });
}

export const accountsStorage = {
  EVENT_NAME,
  LOAN_EVENT_NAME,

  getAccounts() {
    initAccountsCache();
    return [...accountsCache];
  },

  getBankAccounts() {
    initAccountsCache();
    return accountsCache.filter((a) => a.type === 'BANK' || !a.type || a.bank !== 'Cash Account');
  },

  getCashAccounts() {
    initAccountsCache();
    return accountsCache.filter((a) => a.type === 'CASH' || a.name?.toLowerCase().includes('cash'));
  },

  getAccountById(id) {
    initAccountsCache();
    return accountsCache.find((a) => String(a.id) === String(id)) || null;
  },

  /**
   * Fast hydration from single-request /api/bootstrap payload.
   */
  hydrateFromBootstrap(backendAccounts = []) {
    if (!Array.isArray(backendAccounts)) return;
    initAccountsCache();
    accountsCache = backendAccounts.map(mapBackendAccount);
    lastAccountsSyncTime = Date.now();
    hasBootstrappedAccounts = true;
    broadcastUpdate();
  },

  async syncFromBackend() {
    initAccountsCache();
    if (getBootstrapSyncPromise()) {
      await waitForBootstrapSync();
    }
    if (Date.now() - lastAccountsSyncTime < 10000 && (hasBootstrappedAccounts || accountsCache.length > 0)) {
      return [...accountsCache];
    }
    if (!authStore.isAuthenticated?.() || !authStore.hasBusiness()) return [...accountsCache];
    if (authStore?.shouldSkipFirmSync?.()) {
      return [...accountsCache];
    }
    if (accountsSyncInFlight) return accountsSyncInFlight;

    const firmAtStart = authStore?.getBusinessId?.();
    accountsSyncInFlight = (async () => {
      try {
        const u = authStore.getUser();
        if (u && Array.isArray(u.firmIds) && u.firmIds.length === 0 && !authStore.getBusinessId?.()) {
          accountsCache = [];
          broadcastUpdate();
          return [];
        }
      } catch {}

      try {
        const backendAccounts = await api.accounts.list();
        // The active firm changed while loading: never show the previous firm's accounts.
        if (String(authStore?.getBusinessId?.() || '') !== String(firmAtStart || '')) return [...(accountsCache || [])];
        if (Array.isArray(backendAccounts)) {
          accountsCache = backendAccounts.map(mapBackendAccount);
          lastAccountsSyncTime = Date.now();
          broadcastUpdate();
          accountsStorage.ensureInvoiceUpiQrImage().catch(() => {});
        }
      } catch (err) {
        if (err?.status !== 403 && err?.status !== 400) {
          console.warn('Accounts backend sync notice:', err?.message || err);
        }
      } finally {
        if (!(String(authStore?.getBusinessId?.() || '') !== String(firmAtStart || ''))) accountsSyncInFlight = null;
      }
      return [...(accountsCache || [])];
    })();

    return accountsSyncInFlight;
  },

  saveAccounts(accounts) {
    if (Array.isArray(accounts)) {
      accountsCache = [...accounts];
      lastAccountsSyncTime = 0;
      broadcastUpdate();
    }
    return accountsCache;
  },

  async addAccount(accountData) {
    initAccountsCache();
    const localAccount = {
      id: accountData.id || `acc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: accountData.name || accountData.accountName || 'New Bank Account',
      acNo: accountData.acNo || accountData.accountNumber || 'N/A',
      ifsc: accountData.ifsc || accountData.ifscCode || 'N/A',
      bank: accountData.bank || accountData.bankName || 'Bank Account',
      branch: accountData.branch || 'Main Branch',
      upiId: normalizeUpiId(accountData.upiId),
      upiPayeeName: String(accountData.upiPayeeName || '').trim(),
      upiQrSource: 'GENERATED',
      upiQrImageId: null,
      type: accountData.type || 'BANK',
      balance: Number(accountData.balance || accountData.openingBalance || 0),
      openingBalance: Number(accountData.openingBalance || accountData.balance || 0),
      asOfDate: accountData.asOfDate || new Date().toISOString().split('T')[0],
      isDefault: Boolean(accountData.isDefault || accountsCache.length === 0),
      printBankDetails: Boolean(accountData.printBankDetails ?? true),
      printOfflineUPI: Boolean(accountData.printOfflineUPI ?? true),
      acceptPaymentsOnline: Boolean(accountData.acceptPaymentsOnline ?? false),
    };

    if (localAccount.isDefault) {
      accountsCache = accountsCache.map((a) => ({ ...a, isDefault: false }));
    }

    accountsCache = [localAccount, ...accountsCache];
    lastAccountsSyncTime = 0;
    broadcastUpdate();

    // Record initial opening balance transaction if > 0
    if (localAccount.openingBalance > 0) {
      this.addTransaction({
        accountId: localAccount.id,
        accountName: localAccount.name,
        date: new Date().toISOString().split('T')[0],
        displayDate: new Date().toLocaleDateString('en-GB'),
        type: 'Opening Balance',
        refNo: 'OPN-001',
        name: 'Opening Balance',
        category: 'Initial Deposit',
        paymentMode: 'Direct',
        debit: localAccount.openingBalance,
        credit: 0,
        balance: localAccount.openingBalance,
        notes: 'Initial account opening balance',
      });
    }

    if (authStore.hasBusiness()) {
      try {
        const created = await api.accounts.create({
          name: localAccount.name,
          type: localAccount.type,
          accountNumber: localAccount.acNo !== 'N/A' ? localAccount.acNo : null,
          ifsc: localAccount.ifsc !== 'N/A' ? localAccount.ifsc : null,
          bankName: localAccount.type === 'BANK' ? localAccount.bank : null,
          openingBalance: localAccount.balance,
          upiId: localAccount.upiId || null,
          upiPayeeName: localAccount.upiPayeeName || null,
          // Kept in the JSON too until the response shows the backend has the UPI columns.
          extraDataJson: buildAccountExtraDataJson({ ...localAccount, upiColumns: false }),
        });
        if (created?.id) {
          const tempId = localAccount.id;
          Object.assign(localAccount, mapBackendAccount(created), {
            // Display-only fields the response maps differently for a brand-new account.
            branch: localAccount.branch,
            asOfDate: localAccount.asOfDate,
          });
          accountsCache = accountsCache.map((a) => (String(a.id) === String(tempId) ? localAccount : a));
          if (localAccount.upiColumns) {
            // Drop the legacy JSON copy of the UPI ID now that the column holds it.
            const cleaned = buildAccountExtraDataJson(localAccount, created.extraDataJson);
            if (cleaned !== (created.extraDataJson || '')) {
              api.accounts.update(created.id, { extraDataJson: cleaned }).catch(() => {});
              localAccount.extraDataJson = cleaned;
            }
          }
          broadcastUpdate();
        }
      } catch (err) {
        // A validation error (e.g. an invalid UPI ID) is the user's to fix: undo the local add and report it.
        if (err?.status === 400 || err?.status === 422) {
          accountsCache = accountsCache.filter((a) => String(a.id) !== String(localAccount.id));
          broadcastUpdate();
          throw err;
        }
        console.warn('Failed to persist account to backend:', err?.message || err);
      }
    }

    return localAccount;
  },

  /**
   * Edits an account. Saved accounts are updated on the server first (PUT /accounts/{id}); the cache changes only
   * when it accepted the edit, and a failure reaches the caller.
   */
  async updateAccount(id, updatedFields) {
    initAccountsCache();
    const idx = accountsCache.findIndex((a) => String(a.id) === String(id));
    if (idx < 0) return null;
    const current = accountsCache[idx];
    const merged = { ...current, ...updatedFields };

    let next = merged;
    if (isUuidId(id) && authStore.hasBusiness()) {
      const payload = {
        name: merged.name,
        accountNumber: merged.acNo && merged.acNo !== 'N/A' ? merged.acNo : '',
        ifsc: merged.ifsc && merged.ifsc !== 'N/A' ? merged.ifsc : '',
        bankName: merged.type === 'BANK' ? (merged.bank || '') : undefined,
        extraDataJson: buildAccountExtraDataJson(merged, current.extraDataJson),
      };
      // UPI: an empty string clears the saved value; leaving the field out keeps it.
      if (updatedFields.upiId !== undefined) payload.upiId = normalizeUpiId(updatedFields.upiId);
      if (updatedFields.upiPayeeName !== undefined) payload.upiPayeeName = String(updatedFields.upiPayeeName || '').trim();
      if (updatedFields.upiQrSource !== undefined) payload.upiQrSource = updatedFields.upiQrSource;
      if (updatedFields.openingBalance !== undefined && updatedFields.openingBalance !== '') {
        payload.openingBalance = Number(updatedFields.openingBalance) || 0;
      }
      const saved = await api.accounts.update(id, payload);
      next = saved?.id ? { ...merged, ...mapBackendAccount(saved) } : merged;
    }

    if (next.isDefault) {
      accountsCache = accountsCache.map((a) => ({ ...a, isDefault: false }));
    }
    const currentIdx = accountsCache.findIndex((a) => String(a.id) === String(id));
    if (currentIdx >= 0) accountsCache[currentIdx] = next;

    lastAccountsSyncTime = 0;
    broadcastUpdate();
    return next;
  },

  /** Replaces the cached account with a backend response (after a UPI QR image change). */
  _applyBackendAccount(saved) {
    if (!saved?.id) return null;
    const idx = accountsCache.findIndex((a) => String(a.id) === String(saved.id));
    if (idx < 0) return null;
    const next = { ...accountsCache[idx], ...mapBackendAccount(saved) };
    accountsCache[idx] = next;
    lastAccountsSyncTime = 0;
    broadcastUpdate();
    return next;
  },

  /** Uploads (or replaces) the bank account's own QR image; the account then shows and prints it. */
  async uploadUpiQrImage(id, file) {
    const saved = await api.accounts.uploadUpiQrImage(id, file);
    return this._applyBackendAccount(saved);
  },

  /** Removes the uploaded QR image; the account goes back to the QR generated from its UPI ID. */
  async removeUpiQrImage(id) {
    const saved = await api.accounts.deleteUpiQrImage(id);
    return this._applyBackendAccount(saved);
  },

  /** Chooses which QR the account shows and prints: 'GENERATED' or 'UPLOADED'. */
  async setUpiQrSource(id, source) {
    return this.updateAccount(id, { upiQrSource: source });
  },

  /** The uploaded QR image as a data URL, or null. Cached per image id (a new upload gets a new id). */
  async loadUpiQrImageDataUrl(account) {
    const imageId = account?.upiQrImageId;
    if (!imageId || !isUuidId(account.id)) return null;
    if (upiQrImageCache.has(imageId)) return upiQrImageCache.get(imageId);
    if (!upiQrImageInFlight.has(imageId)) {
      upiQrImageInFlight.set(imageId, (async () => {
        try {
          const blob = await api.accounts.getUpiQrImage(account.id);
          const dataUrl = await blobToDataUrl(blob);
          upiQrImageCache.set(imageId, dataUrl);
          return dataUrl;
        } catch (err) {
          console.warn('UPI QR image load notice:', err?.message || err);
          return null;
        } finally {
          upiQrImageInFlight.delete(imageId);
        }
      })());
    }
    return upiQrImageInFlight.get(imageId);
  },

  /** The cached data URL of an uploaded QR image (synchronous; null until loaded). */
  getCachedUpiQrImage(imageId) {
    return (imageId && upiQrImageCache.get(imageId)) || null;
  },

  /**
   * The bank account whose UPI QR invoices print: the default bank account, when "Print Offline UPI QR Code on
   * Invoices" is on and it has a UPI ID or an uploaded QR. Otherwise null.
   */
  getInvoiceUpiAccount() {
    initAccountsCache();
    const acc = accountsCache.find((a) => a.isDefault && a.type === 'BANK');
    if (!acc || acc.printOfflineUPI === false) return null;
    const hasUploaded = acc.upiQrSource === 'UPLOADED' && acc.upiQrImageId;
    if (!acc.upiId && !hasUploaded) return null;
    return acc;
  },

  /** Loads the invoice account's uploaded QR image so synchronous print code finds it cached. */
  async ensureInvoiceUpiQrImage() {
    const acc = this.getInvoiceUpiAccount();
    if (acc?.upiQrSource === 'UPLOADED' && acc.upiQrImageId) {
      await this.loadUpiQrImageDataUrl(acc);
    }
  },

  deleteAccount(id) {
    initAccountsCache();
    const target = accountsCache.find((a) => String(a.id) === String(id));
    if (!target) return false;

    accountsCache = accountsCache.filter((a) => String(a.id) !== String(id));
    // If the deleted account was default and others remain, set first as default
    if (target.isDefault && accountsCache.length > 0) {
      accountsCache[0].isDefault = true;
    }

    lastAccountsSyncTime = 0;
    broadcastUpdate();
    return true;
  },

  async setDefaultAccount(id) {
    initAccountsCache();
    const previousDefaults = accountsCache.filter((a) => a.isDefault && String(a.id) !== String(id));
    accountsCache = accountsCache.map((a) => ({
      ...a,
      isDefault: String(a.id) === String(id),
    }));
    broadcastUpdate();
    // Persist the flag (stored with the account's display preferences) on the server.
    const toSave = [...previousDefaults.map((a) => ({ ...a, isDefault: false })), accountsCache.find((a) => String(a.id) === String(id))]
      .filter((a) => a && isUuidId(a.id));
    if (authStore.hasBusiness()) {
      await Promise.all(toSave.map((a) => api.accounts.update(a.id, { extraDataJson: buildAccountExtraDataJson(a, a.extraDataJson) })));
    }
    return true;
  },

  // --- BANK TRANSACTIONS ---
  getTransactions(accountId = null) {
    initTransactionsCache();
    if (!accountId) return [...transactionsCache];
    return transactionsCache.filter((t) => String(t.accountId) === String(accountId));
  },

  addTransaction(txn) {
    initTransactionsCache();
    const newTxn = {
      id: txn.id || `btxn-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      accountId: txn.accountId,
      accountName: txn.accountName || 'Bank Account',
      date: txn.date || new Date().toISOString().split('T')[0],
      displayDate: txn.displayDate || new Date().toLocaleDateString('en-GB'),
      type: txn.type || 'Deposit',
      refNo: txn.refNo || `TXN-${Date.now().toString().slice(-4)}`,
      name: txn.name || txn.particulars || 'Bank Transaction',
      category: txn.category || 'General',
      paymentMode: txn.paymentMode || 'Net Banking',
      debit: Number(txn.debit || 0),
      credit: Number(txn.credit || 0),
      balance: Number(txn.balance || 0),
      notes: txn.notes || '',
    };

    transactionsCache = [newTxn, ...transactionsCache];
    broadcastUpdate();
    return newTxn;
  },

  deleteTransaction(txnId) {
    initTransactionsCache();
    transactionsCache = transactionsCache.filter((t) => String(t.id) !== String(txnId));
    broadcastUpdate();
    return true;
  },

  depositMoney({ accountId, amount, date, refNo, paymentMode = 'Cash', narration = '' }) {
    initAccountsCache();
    const parsedAmount = Math.abs(parseFloat(amount) || 0);
    if (parsedAmount <= 0) throw new Error('Deposit amount must be greater than zero.');

    const target = accountsCache.find((a) => String(a.id) === String(accountId));
    if (!target) throw new Error('Bank account not found.');

    const newBalance = Number((target.balance + parsedAmount).toFixed(2));
    target.balance = newBalance;

    const displayDate = date
      ? (date.includes('-') ? date.split('-').reverse().join('/') : date)
      : new Date().toLocaleDateString('en-GB');

    this.addTransaction({
      accountId: target.id,
      accountName: target.name,
      date: date || new Date().toISOString().split('T')[0],
      displayDate,
      type: 'Deposit',
      refNo: refNo || `DEP-${Date.now().toString().slice(-4)}`,
      name: narration || 'Deposit to Bank Account',
      category: 'Bank Deposit',
      paymentMode,
      debit: parsedAmount,
      credit: 0,
      balance: newBalance,
      notes: narration,
    });

    broadcastUpdate();
    return { account: target, balance: newBalance };
  },

  withdrawMoney({ accountId, amount, date, refNo, paymentMode = 'Cash / ATM', narration = '' }) {
    initAccountsCache();
    const parsedAmount = Math.abs(parseFloat(amount) || 0);
    if (parsedAmount <= 0) throw new Error('Withdrawal amount must be greater than zero.');

    const target = accountsCache.find((a) => String(a.id) === String(accountId));
    if (!target) throw new Error('Bank account not found.');

    const newBalance = Number((target.balance - parsedAmount).toFixed(2));
    target.balance = newBalance;

    const displayDate = date
      ? (date.includes('-') ? date.split('-').reverse().join('/') : date)
      : new Date().toLocaleDateString('en-GB');

    this.addTransaction({
      accountId: target.id,
      accountName: target.name,
      date: date || new Date().toISOString().split('T')[0],
      displayDate,
      type: 'Withdrawal',
      refNo: refNo || `WTH-${Date.now().toString().slice(-4)}`,
      name: narration || 'Cash Withdrawal from Bank',
      category: 'Bank Withdrawal',
      paymentMode,
      debit: 0,
      credit: parsedAmount,
      balance: newBalance,
      notes: narration,
    });

    broadcastUpdate();
    return { account: target, balance: newBalance };
  },

  transferMoney({ fromAccountId, toAccountId, amount, date, refNo, paymentMode = 'IMPS', narration = '' }) {
    initAccountsCache();
    const parsedAmount = Math.abs(parseFloat(amount) || 0);
    if (parsedAmount <= 0) throw new Error('Transfer amount must be greater than zero.');
    if (String(fromAccountId) === String(toAccountId)) {
      throw new Error('Source and destination accounts must be different.');
    }

    const source = accountsCache.find((a) => String(a.id) === String(fromAccountId));
    const dest = accountsCache.find((a) => String(a.id) === String(toAccountId));

    if (!source) throw new Error('Source bank account not found.');
    if (!dest) throw new Error('Destination bank account not found.');

    const sourceNewBal = Number((source.balance - parsedAmount).toFixed(2));
    const destNewBal = Number((dest.balance + parsedAmount).toFixed(2));

    source.balance = sourceNewBal;
    dest.balance = destNewBal;

    const transferRef = refNo || `TRF-${Date.now().toString().slice(-4)}`;
    const displayDate = date
      ? (date.includes('-') ? date.split('-').reverse().join('/') : date)
      : new Date().toLocaleDateString('en-GB');

    // Debit source account
    this.addTransaction({
      accountId: source.id,
      accountName: source.name,
      date: date || new Date().toISOString().split('T')[0],
      displayDate,
      type: 'Transfer Out',
      refNo: transferRef,
      name: `Transfer to ${dest.name}`,
      category: 'Contra / Bank Transfer',
      paymentMode,
      debit: 0,
      credit: parsedAmount,
      balance: sourceNewBal,
      notes: narration || `Transferred to ${dest.name} (${dest.acNo})`,
    });

    // Credit destination account
    this.addTransaction({
      accountId: dest.id,
      accountName: dest.name,
      date: date || new Date().toISOString().split('T')[0],
      displayDate,
      type: 'Transfer In',
      refNo: transferRef,
      name: `Transfer from ${source.name}`,
      category: 'Contra / Bank Transfer',
      paymentMode,
      debit: parsedAmount,
      credit: 0,
      balance: destNewBal,
      notes: narration || `Transferred from ${source.name} (${source.acNo})`,
    });

    broadcastUpdate();
    return { source, dest, amount: parsedAmount };
  },

  // --- CASH IN HAND ---
  async getCashInHand() {
    if (!authStore.isAuthenticated?.() || !authStore.hasBusiness?.()) {
      return { cashBalance: 0, entries: [], primaryCashAccountId: null, primaryCashAccountName: 'Cash in Hand' };
    }
    const res = await api.accounts.getCashInHand();
    return {
      primaryCashAccountId: res?.primaryCashAccountId || null,
      primaryCashAccountName: res?.primaryCashAccountName || 'Cash in Hand',
      cashBalance: Number(res?.cashBalance || 0),
      entries: Array.isArray(res?.entries) ? res.entries : [],
    };
  },

  async adjustCash({ adjustmentType, amount, date = '', description = '' }) {
    const parsedAmount = Math.abs(parseFloat(amount) || 0);
    if (parsedAmount <= 0) throw new Error('Adjustment amount must be greater than zero.');
    const res = await api.accounts.adjustCash({
      adjustmentType: String(adjustmentType || 'ADD').toUpperCase(),
      amount: parsedAmount,
      date: formatDateInput(date || new Date()) || undefined,
      description: description || undefined,
    });
    lastAccountsSyncTime = 0;
    this.syncFromBackend().catch(() => {});
    return {
      primaryCashAccountId: res?.primaryCashAccountId || null,
      primaryCashAccountName: res?.primaryCashAccountName || 'Cash in Hand',
      cashBalance: Number(res?.cashBalance || 0),
      entries: Array.isArray(res?.entries) ? res.entries : [],
    };
  },

  // --- CHEQUES ---
  async listCheques() {
    if (!authStore.isAuthenticated?.() || !authStore.hasBusiness?.()) {
      return [];
    }
    const list = await api.accounts.listCheques();
    return Array.isArray(list) ? list : [];
  },

  async depositCheque(id, { sourceType = 'PAYMENT', bankAccountId, depositDate = '' }) {
    if (!bankAccountId) throw new Error('Please choose a bank account.');
    const updated = await api.accounts.depositCheque(id, {
      sourceType,
      bankAccountId,
      depositDate: formatDateInput(depositDate || new Date()) || undefined,
    });
    lastAccountsSyncTime = 0;
    this.syncFromBackend().catch(() => {});
    return updated;
  },

  async updateChequeStatus(id, { sourceType = 'PAYMENT', status }) {
    return api.accounts.updateChequeStatus(id, { sourceType, status });
  },

  async deleteCheque(id, sourceType = 'PAYMENT') {
    await api.accounts.deleteCheque(id, sourceType);
    lastAccountsSyncTime = 0;
    this.syncFromBackend().catch(() => {});
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('taxzilla_sales_data_updated'));
    }
    return true;
  },

  // --- LOAN ACCOUNTS ---
  /** Loan accounts of the active firm from the last sync (see syncLoanAccounts); synchronous for rendering. */
  getLoanAccounts() {
    initLoanAccountsCache();
    return [...loanAccountsCache];
  },

  /** Loads the firm's loans from the server (V6); the in-memory list only mirrors it. */
  async syncLoanAccounts() {
    if (!authStore.isAuthenticated?.() || !authStore.hasBusiness?.()) return [...(loanAccountsCache || [])];
    const firmAtStart = authStore?.getBusinessId?.();
    const list = await api.loans.list();
    if (String(authStore?.getBusinessId?.() || '') !== String(firmAtStart || '')) return [...(loanAccountsCache || [])];
    loanAccountsCache = (Array.isArray(list) ? list : []).map(mapBackendLoan);
    broadcastLoanUpdate();
    return [...loanAccountsCache];
  },

  async addLoanAccount(loanData) {
    const created = mapBackendLoan(await api.loans.create(loanToRequest(loanData)));
    initLoanAccountsCache();
    loanAccountsCache = [created, ...loanAccountsCache.filter((l) => String(l.id) !== String(created.id))];
    broadcastLoanUpdate();
    return created;
  },

  /** Saves an edit on the server first; the cache changes only when the server accepted it. */
  async updateLoanAccount(id, updatedFields) {
    initLoanAccountsCache();
    const current = loanAccountsCache.find((l) => String(l.id) === String(id));
    if (!current) throw new Error('Loan account not found.');
    const saved = mapBackendLoan(await api.loans.update(id, loanToRequest({ ...current, ...updatedFields })));
    loanAccountsCache = loanAccountsCache.map((l) => (String(l.id) === String(id) ? saved : l));
    broadcastLoanUpdate();
    return saved;
  },

  async deleteLoanAccount(id) {
    await api.loans.delete(id);
    initLoanAccountsCache();
    loanAccountsCache = loanAccountsCache.filter((l) => String(l.id) !== String(id));
    broadcastLoanUpdate();
    return true;
  },

  /**
   * Records a repayment paid from a cash / bank account (required): the server posts Dr Loan / Cr that account and
   * lowers both balances in one transaction.
   */
  async recordLoanRepayment(loanId, { amount, interestAmount = 0, date = '', refNo = '', notes = '', paidFromAccountId = null }) {
    const parsedAmount = Math.abs(parseFloat(amount) || 0);
    if (parsedAmount <= 0) throw new Error('Repayment amount must be greater than zero.');
    if (!paidFromAccountId) throw new Error('Choose the cash or bank account the repayment is paid from.');
    const parsedInterest = Math.abs(parseFloat(interestAmount) || 0);
    if (parsedInterest > parsedAmount) throw new Error('Interest cannot be more than the repayment amount.');
    const saved = mapBackendLoan(await api.loans.addRepayment(loanId, {
      paidFromAccountId,
      amount: parsedAmount,
      ...(parsedInterest > 0 ? { interestAmount: parsedInterest } : {}),
      repaymentDate: formatDateInput(date || new Date()) || undefined,
      referenceNo: refNo && refNo !== '—' ? refNo : undefined,
      notes: notes || 'Loan Repayment',
    }));
    initLoanAccountsCache();
    loanAccountsCache = loanAccountsCache.map((l) => (String(l.id) === String(loanId) ? saved : l));
    broadcastLoanUpdate();
    // The paid-from account's balance went down on the server.
    lastAccountsSyncTime = 0;
    accountsStorage.syncFromBackend().catch(() => {});
    return { loan: saved, amount: parsedAmount, balance: saved.balance };
  },

  /** Reverses a repayment on the server (account gets the money back, loan balance goes up). */
  async reverseLoanRepayment(loanId, repaymentId, reason = '') {
    const saved = mapBackendLoan(await api.loans.reverseRepayment(loanId, repaymentId, reason || undefined));
    initLoanAccountsCache();
    loanAccountsCache = loanAccountsCache.map((l) => (String(l.id) === String(loanId) ? saved : l));
    broadcastLoanUpdate();
    // Bank / cash balances changed on the server.
    lastAccountsSyncTime = 0;
    accountsStorage.syncFromBackend().catch(() => {});
    return saved;
  },
};

if (typeof window !== 'undefined') {
  window.addEventListener('taxzilla_active_firm_changed', () => {
    accountsSyncInFlight = null;
    lastAccountsSyncTime = 0;
    hasBootstrappedAccounts = false;
    accountsCache = null;
    transactionsCache = null;
    loanAccountsCache = null;
    initAccountsCache();
    initTransactionsCache();
    initLoanAccountsCache();
    broadcastUpdate();
    broadcastLoanUpdate();
    accountsStorage.syncFromBackend().catch(() => {});
    accountsStorage.syncLoanAccounts().catch(() => {});
  });
}

export default accountsStorage;
