/**
 * salesStorage.js
 * Centralized Sales, Purchases, Payments, and Expenses storage service for Taxzilla.
 * Connected directly to Spring Boot backend REST API (/sales, /purchases, /payments, /expenses).
 * Maintains a synchronized in-memory reactive cache with no localStorage or sessionStorage dependencies.
 */

import { onDraftScopeReset } from './unsavedForms';
import itemsStorage from './itemsStorage.js';
import partiesStorage from './partiesStorage.js';
import { readDocumentExtras, writeDocumentExtras } from './documentExtras.js';
import { resolveStateCode, getGstStateName } from './gstStates.js';
import { computeDueDate } from './dueDate.js';
import api, { authStore, newIdempotencyKey } from '../services/api.js';
import settingsStorage from './settingsStorage.js';
import { parseDate, formatDateDisplay, formatDateInput, isDateInRange } from './dateUtils.js';
import { ensureUniqueTabNumbers } from './tabUtils.js';
import { extractAccountIdFromPaymentMode, paymentModeLabel, toPaymentModeCode } from './paymentModes.js';
import { cleanPartyName, PARTY_MESSAGES, PartySelectionError } from './partyValidation.js';
import { fetchAllPages } from './paginationUtils.js';
import { warnUnlessExpected } from './logger';

const fetchPagedContent = (fetchPage, params = {}) =>
  fetchAllPages(fetchPage, params).then((content) => ({ content }));

// Expense form fields kept in the expense notes JSON (the expenses table has no columns for them).
const EXPENSE_NOTE_FIELDS = [
  'time', 'partyGstin', 'stateOfSupply', 'isGstEnabled', 'reverseCharge', 'itcEligibility',
  'refBillNo', 'refBillDate', 'poNo', 'poDate', 'paymentTerms', 'dueDate', 'chequeRefNo',
  'discountAmount', 'amountPaid', 'balance', 'terms',
];

// Payment discounts: a structured field since V5 (payments.discount_amount). Before that they were stored as a
// "[Discount: ₹x]" suffix of the notes; V5 moved existing values, the fallback covers responses from an older server.
const DISCOUNT_NOTE_RE = /\s*\[Discount: ₹([\d.]+)\]\s*$/;

export function readPaymentDiscount(p) {
  const rawNotes = p?.notes || '';
  const match = rawNotes.match(DISCOUNT_NOTE_RE);
  const notes = match ? rawNotes.replace(DISCOUNT_NOTE_RE, '') : rawNotes;
  if (p && p.discountAmount !== undefined && p.discountAmount !== null) {
    return { discount: Number(p.discountAmount) || 0, notes };
  }
  return { discount: match ? Number(match[1]) || 0 : 0, notes };
}

function mapBackendPaymentAllocations(allocations) {
  if (!Array.isArray(allocations)) return {};
  return allocations.reduce((acc, a) => {
    if (a?.transactionId) acc[a.transactionId] = Number(a.amount || 0);
    return acc;
  }, {});
}

export function parseOffsetAndExtras(offsetOrExtras = 0, maybeExtras = []) {
  let offset = 0;
  let extraItems = [];
  if (Array.isArray(offsetOrExtras)) {
    extraItems = offsetOrExtras;
    offset = typeof maybeExtras === 'number' ? maybeExtras : 0;
  } else {
    offset = typeof offsetOrExtras === 'number' ? offsetOrExtras : 0;
    if (Array.isArray(maybeExtras)) {
      extraItems = maybeExtras;
    }
  }
  return { offset, extraItems };
}

export function resolveRawNumber(items = [], fieldNames = [], offset = 0) {
  let maxNum = 0;
  if (Array.isArray(items) && items.length > 0) {
    for (const itm of items) {
      if (!itm) continue;
      for (const f of fieldNames) {
        const raw = String(itm[f] || '').trim();
        if (!raw) continue;
        const match = raw.match(/(\d+)(?:\s*)$/);
        if (match) {
          const val = parseInt(match[1], 10);
          if (!isNaN(val) && val > maxNum) {
            maxNum = val;
          }
        }
      }
    }
  }
  return String(maxNum + 1 + offset);
}

export function resolvePrefixAndNumber(voucherKey, fallbackPrefix, items = [], fieldNames = [], defaultPad = 4, offset = 0) {
  let configuredPrefix = fallbackPrefix;
  try {
    const prefixes = settingsStorage.getSetting('prefixes', {});
    if (prefixes && prefixes[voucherKey] !== undefined) {
      configuredPrefix = prefixes[voucherKey];
    }
  } catch {}

  let maxNum = 0;
  let padLength = defaultPad;
  let detectedPrefix = null;

  if (Array.isArray(items) && items.length > 0) {
    for (const itm of items) {
      if (!itm) continue;
      for (const f of fieldNames) {
        const raw = String(itm[f] || '').trim();
        if (!raw) continue;
        const match = raw.match(/^(.*?)(\d+)$/);
        if (match) {
          const numStr = match[2];
          const val = parseInt(numStr, 10);
          if (!isNaN(val) && val > maxNum) {
            maxNum = val;
            if (numStr.length >= padLength) padLength = numStr.length;
            if (match[1]) {
              const cleanPrefix = match[1].replace(/^(?:Estimate|Quotation|Proforma|Sale|Purchase|Order|Challan|Credit|Debit|Payment|Expense|Bill)\s*#/i, '').replace(/^#\s*/, '');
              if (cleanPrefix) detectedPrefix = cleanPrefix;
            }
          }
        }
      }
    }
  }

  if (configuredPrefix === fallbackPrefix && detectedPrefix) {
    configuredPrefix = detectedPrefix;
  }

  const nextVal = maxNum + 1 + offset;
  const numFormatted = String(nextVal).padStart(padLength, '0');

  if (!configuredPrefix || configuredPrefix === 'None') {
    return numFormatted;
  }
  if (configuredPrefix.endsWith('-') || configuredPrefix.endsWith('/') || configuredPrefix.endsWith(' ')) {
    return `${configuredPrefix}${numFormatted}`;
  }
  return `${configuredPrefix}-${numFormatted}`;
}

export function renumberSubsequentItems(items, deletedItem, fieldNames = ['docNo', 'invoiceNo', 'invoiceNum', 'refNo', 'number', 'billNo', 'returnNo', 'receiptNo']) {
  if (!deletedItem || !Array.isArray(items) || items.length === 0) return items;

  let deletedRaw = '';
  for (const f of fieldNames) {
    if (deletedItem[f]) {
      deletedRaw = String(deletedItem[f]).trim();
      break;
    }
  }
  if (!deletedRaw) return items;

  const match = deletedRaw.match(/^(.*?)(0*(\d+))$/);
  if (!match) return items;

  const deletedPrefix = match[1];
  const deletedSeq = parseInt(match[2], 10);
  if (isNaN(deletedSeq)) return items;

  return items.map((itm) => {
    let raw = '';
    for (const f of fieldNames) {
      if (itm[f]) {
        raw = String(itm[f]).trim();
        break;
      }
    }
    if (!raw) return itm;

    const itmMatch = raw.match(/^(.*?)(0*(\d+))$/);
    if (!itmMatch) return itm;

    const itmPrefix = itmMatch[1];
    const itmDigits = itmMatch[2];
    const itmSeq = parseInt(itmDigits, 10);

    if (itmPrefix.toLowerCase() === deletedPrefix.toLowerCase() && itmSeq > deletedSeq) {
      const newSeq = itmSeq - 1;
      const padLength = itmDigits.length;
      const newDigits = String(newSeq).padStart(padLength, '0');
      const newNumber = `${itmPrefix}${newDigits}`;

      const updated = { ...itm };
      for (const f of fieldNames) {
        if (updated[f]) {
          updated[f] = newNumber;
        }
      }
      return updated;
    }
    return itm;
  });
}

export function safeGetStorage(key, fallback = []) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const item = window.localStorage.getItem(key);
      if (item) return JSON.parse(item);
    }
  } catch  {}
  return fallback;
}

export function safeSetStorage(key, val) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (val === null || val === undefined) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, JSON.stringify(val));
      }
    }
  } catch  {}
}

const isUUID = (val) =>
  typeof val === 'string' &&
  /^[0-9a-fA-F-]{36}$/.test(val.trim());

// Clean up any legacy localStorage cache keys to prevent localStorage pollution
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    const keysToRemove = [
      'taxzilla_sales_invoices_cache',
      'taxzilla_sales_challans_cache',
      'taxzilla_sales_estimates_cache',
      'taxzilla_sales_proformas_cache',
      'taxzilla_sales_orders_cache',
      'taxzilla_sales_returns_cache',
      'taxzilla_parties_cache',
      'taxzilla_job_work_outs_data',
    ];
    keysToRemove.forEach((k) => {
      window.localStorage.removeItem(k);
      window.sessionStorage.removeItem(k);
    });
  } catch  {}
}

export const DEFAULT_JOB_WORK_OUT = [
  // {
  //   id: 1,
  //   jobNo: 'JOB-001',
  //   partyName: 'Apex Traders',
  //   billingName: 'Apex Traders Pvt Ltd',
  //   phoneNo: '+91 91234 56789',
  //   invoiceDate: '2026-10-13',
  //   deliveryDate: '2026-10-20',
  //   finishedGood: 'Custom Printed Cotton Shirts',
  //   finishedQty: 50,
  //   finishedUnit: 'PIECES',
  //   godown: 'Main Godown',
  //   rawMaterials: [
  //     { id: 101, name: 'Cotton Fabric (Grey)', qty: '120', unit: 'METERS', price: '85' },
  //     { id: 102, name: 'Polyester Thread Rolls', qty: '10', unit: 'NUMBERS', price: '45' },
  //     { id: 103, name: 'Buttons Pack (100 pcs)', qty: '5', unit: 'PACKS', price: '120' }
  //   ],
  //   additionalCosts: [
  //     { id: 201, name: 'Dyeing & Chemical Treatment', amount: '1200' },
  //     { id: 202, name: 'Stitching & Tailoring Labour', amount: '2500' }
  //   ],
  //   totalRawMaterialCost: 11450.00,
  //   totalAdditionalCost: 3700.00,
  //   grandTotalCost: 15150.00,
  //   totalCost: 15150.00,
  //   total: 15150.00,
  //   status: 'In Progress',
  //   createdAt: '13/10/2026',
  //   updatedAt: '13/10/2026',
  // },
  // {
  //   id: 2,
  //   jobNo: 'JOB-002',
  //   partyName: 'Reliance Retail',
  //   billingName: 'Reliance Retail Ltd',
  //   phoneNo: '+91 98223 34455',
  //   invoiceDate: '2026-10-18',
  //   deliveryDate: '2026-10-25',
  //   finishedGood: 'Denim Jeans (Standard Fit)',
  //   finishedQty: 100,
  //   finishedUnit: 'PIECES',
  //   godown: 'Main Godown',
  //   rawMaterials: [
  //     { id: 201, name: 'Denim Raw Fabric', qty: '200', unit: 'METERS', price: '120' },
  //     { id: 202, name: 'Metal Zippers (Brass)', qty: '100', unit: 'NUMBERS', price: '18' },
  //     { id: 203, name: 'Rivets & Brand Tags', qty: '100', unit: 'NUMBERS', price: '12' }
  //   ],
  //   additionalCosts: [
  //     { id: 301, name: 'Stone Wash & Finishing', amount: '3500' },
  //     { id: 302, name: 'Assembly & Stitching', amount: '4500' }
  //   ],
  //   totalRawMaterialCost: 27000.00,
  //   totalAdditionalCost: 8000.00,
  //   grandTotalCost: 35000.00,
  //   totalCost: 35000.00,
  //   total: 35000.00,
  //   status: 'Completed',
  //   createdAt: '18/10/2026',
  //   updatedAt: '18/10/2026',
  // }
];

export const JOB_WORK_OUT_STORAGE_KEY = 'taxzilla_job_work_outs_data';

// In-memory reactive state collections - zero browser storage persistence (persisted to PostgreSQL backend)
let inMemoryInvoices = [];
let inMemoryEstimates = [];
let inMemoryProformas = [];
let inMemoryPaymentsIn = [];
let inMemorySaleOrders = [];
let inMemoryDeliveryChallans = [];
let inMemorySaleReturns = [];
let inMemoryJobWorkOut = [];
let inMemoryPurchaseOrders = [];
let inMemoryPurchaseBills = [];
let inMemoryPurchaseReturns = [];
let inMemoryPaymentsOut = [];
let inMemoryExpenses = [];

/** The expense's backend `notes` when it is plain text (older records); '' when it is the saved form JSON. */
function plainExpenseNote(notes) {
  const text = typeof notes === 'string' ? notes.trim() : '';
  return text && !text.startsWith('{') && !text.startsWith('[') ? text : '';
}
let inMemoryPosSales = [];

// In-memory transient draft tabs and metadata
let inMemoryDraftTabs = {
  saleInvoice: [],
  pos: [],
  expense: [],
  purchase: [],
  purchaseOrder: [],
  creditNote: [],
  debitNote: [],
  saleOrder: [],
  estimate: [],
  deliveryChallan: [],
  proforma: [],
};
let inMemoryHistory = {};
let inMemoryEInvoice = {};
let activeEditPurchaseOrder = null;

/**
 * Filters transaction records by user role:
 * - Super Admin: Can view all records created by everyone.
 * - Admin: Can view records created by Admins and Normal Users within their permitted firm and branches, but Super Admin-created records are silently hidden (no 404 error).
 * - Normal User: Can view records created by Normal Users within permitted firm and branches, but Super Admin-created and Admin-created records are silently hidden (no 404 error).
 */
export function filterEntriesForCurrentUser(list) {
  if (!Array.isArray(list)) return [];
  const currentUser = authStore.getUser ? authStore.getUser() : null;
  if (!currentUser) return list;

  const accountType = (currentUser.accountType || currentUser.role || 'USER')
    .toString()
    .toUpperCase()
    .replace(/^ROLE_/, '');

  // 1. Super Admin: Can view all records created by everyone
  if (accountType === 'SUPER_ADMIN' || accountType === 'OWNER' || accountType === 'DEVELOPER') {
    return list;
  }

  // 2. Admin: Can view records created by Admins and Normal Users (Super Admin records are silently hidden)
  if (accountType === 'ADMIN') {
    return list.filter((item) => {
      if (!item) return false;
      const creatorRole = (item.creatorAccountType || '').toUpperCase();
      if (creatorRole === 'SUPER_ADMIN' || creatorRole === 'OWNER' || creatorRole === 'DEVELOPER') {
        return false;
      }
      return true;
    });
  }

  // 3. Normal User: Can view records created by Normal Users (Super Admin and Admin records are silently hidden)
  return list.filter((item) => {
    if (!item) return false;
    if (item.type === 'Opening Stock' || item.isOpeningStock === true) {
      return true;
    }
    const creatorRole = (item.creatorAccountType || '').toUpperCase();
    if (creatorRole === 'SUPER_ADMIN' || creatorRole === 'ADMIN' || creatorRole === 'OWNER' || creatorRole === 'DEVELOPER') {
      return false;
    }
    return true;
  });
}

/**
 * Stamps a record with the current authenticated user's ID, name, email, and creator account type
 */
export function tagRecordWithCurrentUser(record) {
  if (!record || typeof record !== 'object') return record;
  const currentUser = authStore.getUser ? authStore.getUser() : null;
  const currentId = currentUser?.id ? String(currentUser.id) : null;
  const currentEmail = currentUser?.email || null;
  const currentName = currentUser?.name || 'User';
  const currentRole = (currentUser?.accountType || currentUser?.role || 'USER')
    .toString()
    .toUpperCase()
    .replace(/^ROLE_/, '');

  return {
    ...record,
    userId: record.userId || currentId,
    createdBy: record.createdBy || currentId || currentEmail || currentName,
    userEmail: record.userEmail || currentEmail,
    creatorAccountType: record.creatorAccountType || currentRole,
  };
}

/**
 * Extracts a normalized document reference number across all voucher schemas.
 */
export function getDocumentNumber(item) {
  if (!item || typeof item !== 'object') return '';
  const num =
    item.refNo ||
    item.estimateNo ||
    item.estimateNumber ||
    item.invoiceNo ||
    item.invoiceNum ||
    item.docNo ||
    item.billNo ||
    item.billNumber ||
    item.orderNo ||
    item.orderNumber ||
    item.saleOrderNo ||
    item.challanNo ||
    item.deliveryChallanNo ||
    item.returnNo ||
    item.creditNoteNo ||
    item.proformaNo ||
    item.proformaInvoiceNo ||
    item.purchaseBillNo ||
    item.poNo ||
    item.purchaseOrderNo ||
    item.paymentNo ||
    item.receiptNo ||
    item.voucherNo ||
    item.jobNo ||
    '';
  return String(num).trim();
}

const isBackendUUID = (val) => typeof val === 'string' && /^[0-9a-fA-F-]{36}$/.test(val);

/**
 * Deduplicates an array of vouchers so identical documents (by document number or ID)
 * are cleanly merged into a single authoritative record without duplication.
 */
export function deduplicateRecords(list) {
  if (!Array.isArray(list)) return [];
  const map = new Map();

  for (const item of list) {
    if (!item) continue;
    const docNo = getDocumentNumber(item).toLowerCase();
    const idKey = item.id ? String(item.id).trim() : null;

    const key = docNo ? `doc:${docNo}` : (idKey ? `id:${idKey}` : null);
    if (!key) {
      continue;
    }

    if (!map.has(key)) {
      map.set(key, item);
    } else {
      const existing = map.get(key);
      if (!isBackendUUID(existing.id) && isBackendUUID(item.id)) {
        map.set(key, { ...existing, ...item });
      } else {
        map.set(key, { ...item, ...existing });
      }
    }
  }

  const seenIds = new Set();
  const deduped = [];
  for (const item of map.values()) {
    const id = item.id ? String(item.id).trim() : null;
    if (id && seenIds.has(id)) {
      continue;
    }
    if (id) seenIds.add(id);
    deduped.push(item);
  }

  return deduped;
}

// Clean numeric values safely
export function cleanNumber(val, defaultVal = 0) {
  if (val === null || val === undefined || String(val).trim() === '') return defaultVal;
  if (typeof val === 'number') return isNaN(val) ? defaultVal : val;
  const str = String(val).replace(/[^0-9.-]+/g, '');
  const parsed = parseFloat(str);
  return isNaN(parsed) ? defaultVal : parsed;
}

export function cleanNumberStr(val, defaultVal = '') {
  if (val === null || val === undefined) return defaultVal;
  if (typeof val === 'number') return isNaN(val) ? defaultVal : String(val);
  const str = String(val).replace(/[^0-9.-]+/g, '').trim();
  return str === '' ? defaultVal : str;
}

export const isMockDraftRow = (r) => {
  if (!r) return false;
  // If the row has real transaction pricing or has been filled by user, it is not a mock row
  const price = cleanNumber(r.pricePerUnit || r.rate || r.price || 0, 0);
  const amount = cleanNumber(r.amount || r.total || r.lineTotal || 0, 0);
  if (price > 0 || amount > 0) return false;
  if (r.id && typeof r.id === 'string' && /^[0-9a-fA-F-]{36}/.test(r.id)) return false;
  if (r.isMock === false) return false;

  const item = String(r.item || r.name || '').trim();
  const desc = String(r.description || '').trim();
  const serial = String(r.serialNo || '').trim();
  const batch = String(r.batchNo || '').trim();
  const model = String(r.modelNo || '').trim();

  if (
    item === 'General Item' ||
    item === 'Purchased materials' ||
    item === 'Purchased material' ||
    item === 'Standard Goods' ||
    item === 'BATH AND BODY WORKS TWILIGHT WOODS BODY MIST 236ML' ||
    item === 'Service Quotation' ||
    item === 'Proforma Order' ||
    item === 'Sale Order Items' ||
    item.endsWith(' - Supplies') ||
    item.endsWith(' - Item Order') ||
    item.endsWith(' - Sale Order')
  ) {
    return true;
  }
  if (desc === 'Purchased material' || desc === 'Purchased materials' || desc === 'Standard Goods') {
    return true;
  }
  if (serial === 'SN-01' && (batch === 'BATCH-01' || batch === 'BATCH-C') && model === 'MDL-A') {
    return true;
  }
  return false;
};

export const sanitizeDraftRow = (r, idx = 1, seenIds = null) => {
  let rowId = (r && r.id !== undefined && r.id !== null && r.id !== '') ? r.id : idx;
  if (seenIds) {
    if (seenIds.has(String(rowId))) {
      rowId = `${rowId}-${idx}`;
    }
    seenIds.add(String(rowId));
  }
  if (!r || isMockDraftRow(r)) {
    return {
      id: rowId,
      category: 'ALL',
      itemCategory: 'ALL',
      item: '',
      itemCode: '',
      hsn: '',
      hsnSac: '',
      qty: 1,
      freeQty: 0,
      unit: 'NOS',
      pricePerUnit: '',
      rate: 0,
      taxType: 'Tax Excl.',
      taxRate: 0,
      taxAmount: 0,
      amount: 0,
      discountPercent: 0,
      discountAmount: 0,
      count: '',
      batchNo: '',
      modelNo: '',
      expDate: '',
      mfgDate: '',
      mrp: '',
      size: '',
      serialNo: '',
    };
  }
  const cleanPrice = cleanNumberStr(r.pricePerUnit || r.rate || r.price || '');
  const cleanAmount = cleanNumberStr(r.amount || r.total || '');
  const cleanQty = Number(cleanNumberStr(r.qty, '1')) || 1;
  const cleanMrp = cleanNumberStr(r.mrp || '');
  const cleanTax = cleanNumberStr(r.taxPercent || r.taxRate || r.tax || '0');
  const cleanDiscPct = cleanNumberStr(r.discountPercent || '');
  const cleanDiscAmount = cleanNumberStr(r.discountAmount || '');
  return {
    ...r,
    id: rowId,
    qty: cleanQty,
    freeQty: Number(cleanNumberStr(r.freeQty || '0')) || 0,
    pricePerUnit: cleanPrice,
    rate: Number(cleanPrice) || 0,
    amount: cleanAmount || String(cleanQty * (Number(cleanPrice) || 0)),
    mrp: cleanMrp,
    taxPercent: cleanTax,
    taxRate: Number(cleanTax) || 0,
    discountPercent: cleanDiscPct,
    discountAmount: cleanDiscAmount,
    count: r.count !== undefined && r.count !== null ? String(r.count) : '',
    totalPieces: ((parseFloat(r.count) || 1) * cleanQty),
    batchNo: r.batchNo || '',
    modelNo: r.modelNo || '',
    expDate: r.expDate || '',
    mfgDate: r.mfgDate || '',
    size: r.size || '',
    serialNo: r.serialNo || '',
  };
};

export const sanitizeDraftRows = (rows) => {
  if (!Array.isArray(rows)) return [];
  const seenIds = new Set();
  return rows.map((r, idx) => sanitizeDraftRow(r, idx + 1, seenIds));
};

export const sanitizeDraftTabs = (tabs) => {
  if (!Array.isArray(tabs)) return [];
  return tabs.map((tab) => ({
    ...tab,
    rows: sanitizeDraftRows(tab.rows),
  }));
};

// Map backend TransactionResponse to frontend view object
function linePriceIncludesTax(line, tx) {
  if (line.priceIncludesTax !== undefined && line.priceIncludesTax !== null) return Boolean(line.priceIncludesTax);
  return /^(with tax|inclusive|included)$/i.test(String(tx.priceTaxType || '').trim());
}

/**
 * Maps a long list in slices and yields to the browser between them, so syncing a busy firm (13k+ documents) never
 * blocks the main thread for more than a few milliseconds at a time. Same result as list.map(fn).
 */
const MAP_CHUNK = 400;
const SUPERSEDED = Object.freeze({ superseded: true });
const yieldToMain = () => (typeof globalThis.scheduler?.yield === 'function'
  ? globalThis.scheduler.yield()
  : new Promise((resolve) => setTimeout(resolve, 0)));
export async function mapInChunks(list, fn, chunk = MAP_CHUNK) {
  if (!Array.isArray(list)) return [];
  if (list.length <= chunk) return list.map((x) => fn(x));
  const out = new Array(list.length);
  for (let i = 0; i < list.length; i += chunk) {
    const end = Math.min(list.length, i + chunk);
    for (let j = i; j < end; j += 1) out[j] = fn(list[j]);
    if (end < list.length) await yieldToMain();
  }
  return out;
}

// Product lookups for category resolution, built once per products array (the list is replaced, never mutated,
// on every items sync). A linear find per line cost 13k invoices x 5k items on a busy firm (~0.8 s main thread).
let productIndexFor = null;
let productIndex = null;
function productLookup(allProducts) {
  if (productIndexFor !== allProducts) {
    const byId = new Map();
    const byName = new Map();
    for (const p of allProducts) {
      if (!p) continue;
      if (p.id != null && !byId.has(p.id)) byId.set(p.id, p);
      const key = p.name ? String(p.name).trim().toLowerCase() : '';
      if (key && !byName.has(key)) byName.set(key, p);
    }
    productIndexFor = allProducts;
    productIndex = { byId, byName };
  }
  return productIndex;
}

export function mapBackendTransactionToFrontend(tx) {
  if (!tx) return null;
  const total = Number(tx.total || 0);
  const paidAmount = Number(tx.paidAmount || 0);
  const balance = Number(tx.balance || 0);
  let cleanNumberStr = tx.number ? String(tx.number).trim() : '';
  const prefixStr = tx.prefix ? String(tx.prefix).trim() : '';
  let fullNo = cleanNumberStr;
  if (!fullNo) {
    fullNo = prefixStr;
  } else if (prefixStr && !fullNo.startsWith(prefixStr)) {
    fullNo = `${prefixStr}${fullNo}`;
  }
  // Strip duplicate repeated prefixes (e.g. INV-INV-0001 -> INV-0001)
  fullNo = fullNo.replace(/^(INV-)+/i, 'INV-')
                 .replace(/^(BILL-)+/i, 'BILL-')
                 .replace(/^(CN-)+/i, 'CN-')
                 .replace(/^(DC-)+/i, 'DC-')
                 .replace(/^(PO-)+/i, 'PO-')
                 .replace(/^(EST-)+/i, 'EST-')
                 .replace(/^(INV-)+POS-/i, 'POS-');

  const seenLineIds = new Set();
  const items = (tx.lines || []).map((l, idx) => {
    let lineId = l.id ? String(l.id) : (l.lineId ? String(l.lineId) : `line-${tx.id || 'tx'}-${idx + 1}`);
    if (seenLineIds.has(lineId)) {
      lineId = `${lineId}-${idx + 1}`;
    }
    seenLineIds.add(lineId);

    return {
      id: lineId,
      lineId: l.id || l.lineId || null,
      itemId: l.itemId,
      category: l.category || 'ALL',
      itemCategory: l.category || 'ALL',
      itemCode: l.itemCode || '',
      item: l.itemName || l.description || 'Item',
      name: l.itemName || l.description || 'Item',
      description: l.description || '',
      hsn: l.hsnSac || '',
      hsnSac: l.hsnSac || '',
      qty: Number(l.quantity || 1),
      freeQty: Number(l.freeQty || 0),
      count: l.count !== undefined && l.count !== null ? String(l.count) : '',
      batchNo: l.batchNo || '',
      modelNo: l.modelNo || '',
      expDate: l.expDate || '',
      mfgDate: l.mfgDate || '',
      mrp: l.mrp !== undefined && l.mrp !== null ? String(l.mrp) : '',
      discOnMrp: l.discOnMrp !== undefined && l.discOnMrp !== null ? String(l.discOnMrp) : '',
      size: l.size || '',
      serialNo: l.serialNo || '',
      unit: l.unit || 'NOS',
      pricePerUnit: `₹ ${Number(l.rate || 0).toFixed(2)}`,
      rate: Number(l.rate || 0),
      price: Number(l.rate || 0),
      discountPercent: Number(l.discountPercent || 0),
      discountAmount: Number(l.discountAmount || 0),
      taxRate: Number(l.taxRate || 0),
      taxPercent: Number(l.taxRate || 0),
      tax: Number(l.taxRate || 0),
      taxAmount: Number((l.cgst || 0) + (l.sgst || 0) + (l.igst || 0)),
      cgst: Number(l.cgst || 0),
      sgst: Number(l.sgst || 0),
      igst: Number(l.igst || 0),
      taxableAmount: Number(l.taxableAmount || 0),
      amount: Number(l.lineTotal || 0),
      total: Number(l.lineTotal || 0),
      extraDataJson: l.extraDataJson || '',
      cess: Number(l.cessAmount || 0),
      cessAmount: Number(l.cessAmount || 0),
      // The price type is stored on the document (priceTaxType); the API's lines carry no flag of their own.
      priceIncludesTax: linePriceIncludesTax(l, tx),
      taxIncluded: linePriceIncludesTax(l, tx),
    };
  });

  const formattedDate = tx.date ? (String(tx.date).includes('-') ? formatDateDisplay(tx.date) : String(tx.date)) : formatDateDisplay(new Date());
  const formattedDueDate = tx.dueDate ? (String(tx.dueDate).includes('-') ? formatDateDisplay(tx.dueDate) : String(tx.dueDate)) : formattedDate;

  let resolvedCategory = tx.categoryName || tx.category || '';
  if (!resolvedCategory && Array.isArray(tx.lines) && tx.lines.length > 0) {
    const allProducts = itemsStorage.getProducts ? itemsStorage.getProducts() : [];
    const lookup = productLookup(Array.isArray(allProducts) ? allProducts : []);
    for (const l of tx.lines) {
      if (l.category || l.categoryName || l.itemCategory) {
        resolvedCategory = l.category || l.categoryName || l.itemCategory;
        break;
      }
      if (l.itemId || l.itemName) {
        // Same match as before (first product by id, else first by trimmed lower-case name), via the index.
        const matched = (l.itemId && lookup.byId.get(l.itemId))
          || (l.itemName && lookup.byName.get(String(l.itemName).trim().toLowerCase()))
          || null;
        if (matched?.category && matched.category !== 'ALL' && matched.category !== 'not_in_any') {
          resolvedCategory = matched.category;
          break;
        }
      }
    }
  }
  if (!resolvedCategory) {
    const upperType = String(tx.type || '').toUpperCase();
    if (upperType === 'PURCHASE_BILL') resolvedCategory = 'General Purchase';
    else if (upperType === 'PURCHASE_ORDER') resolvedCategory = 'Purchase Order';
    else if (upperType === 'PURCHASE_RETURN') resolvedCategory = 'Purchase Return';
    else if (upperType === 'SALE_RETURN') resolvedCategory = 'Sale Return';
    else if (upperType === 'EXPENSE') resolvedCategory = 'General Expense';
    else if (upperType === 'PAYMENT_OUT') resolvedCategory = 'Vendor Payment';
    else if (upperType === 'PAYMENT_IN') resolvedCategory = 'Customer Payment';
    else resolvedCategory = 'General';
  }

  const humanType = formatBackendTransactionType(tx.type);

  return {
    id: tx.id,
    invoiceNo: fullNo,
    invoiceNum: tx.number ? String(tx.number) : fullNo,
    docNo: fullNo,
    billNo: fullNo,
    orderNo: fullNo,
    estimateNo: fullNo,
    challanNo: fullNo,
    refNo: fullNo,
    eWayBillNumber: tx.eWayBillNumber || '',
    ewayBillNo: tx.eWayBillNumber || '',
    categoryName: resolvedCategory,
    category: resolvedCategory,
    transaction: humanType,
    type: humanType,
    rawType: tx.type,
    date: formattedDate,
    rawDate: tx.date,
    dueDate: formattedDueDate,
    party: tx.partyName || 'Cash Sale',
    partyName: tx.partyName || 'Cash Sale',
    customerName: tx.partyName || 'Cash Sale',
    partyId: tx.partyId,
    convertedFromId: tx.convertedFromId || null,
    // A credit / debit note's original invoice. (On an invoice or bill the link is the quotation, order or challan it was
    // made from; that is not an "original invoice", and a copy of the invoice must not carry it.)
    originalInvoiceId: /RETURN|CREDIT_NOTE|DEBIT_NOTE/.test(String(tx.type || '')) ? (tx.convertedFromId || null) : null,
    // Server-computed row actions (sale invoices) and the optimistic-lock version sent back on update.
    allowedActions: tx.allowedActions || null,
    version: tx.version ?? null,
    subtotal: Number(tx.subtotal || 0),
    discountTotal: Number(tx.discountTotal || 0),
    taxableTotal: Number(tx.taxableTotal || 0),
    totalTax: Number((tx.cgstTotal || 0) + (tx.sgstTotal || 0) + (tx.igstTotal || 0) + (tx.cessAmount || 0)),
    // The server's own CGST / SGST / IGST split: print reads these, it does not recompute them.
    cgstTotal: Number(tx.cgstTotal || 0),
    sgstTotal: Number(tx.sgstTotal || 0),
    igstTotal: Number(tx.igstTotal || 0),
    cessAmount: Number(tx.cessAmount || 0),
    // Short names of the same stored totals, read by the GST reports.
    igst: Number(tx.igstTotal || 0),
    cgst: Number(tx.cgstTotal || 0),
    sgst: Number(tx.sgstTotal || 0),
    cess: Number(tx.cessAmount || 0),
    // Money already received against an order (orders store it as the paid amount).
    ...(tx.type === 'SALE_ORDER' || tx.type === 'PURCHASE_ORDER' ? { advance: paidAmount } : {}),
    createdAt: tx.createdAt || null,
    updatedAt: tx.updatedAt || null,
    placeOfSupplyStateCode: resolveStateCode(tx.placeOfSupplyStateCode),
    stateOfSupply: getGstStateName(resolveStateCode(tx.placeOfSupplyStateCode)),
    roundOff: Number(tx.roundOff || 0),
    roundOffAmount: Number(tx.roundOff || 0),
    isRoundOff: Boolean(tx.roundOff && Number(tx.roundOff) !== 0),
    applyRoundOff: Boolean(tx.roundOff && Number(tx.roundOff) !== 0),
    total: total,
    grandTotal: total,
    received: paidAmount,
    paidAmount: paidAmount,
    receivedPaid: paidAmount,
    paid: paidAmount,
    balance: balance,
    status: tx.status === 'CONVERTED'
      ? 'Converted'
      : (tx.status === 'PAID'
        ? (total > 0 && paidAmount >= total ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Unpaid'))
        : (tx.status === 'PARTIAL'
          ? 'Partial'
          : (tx.status === 'CANCELLED'
            ? 'Cancelled'
            : (tx.type === 'PURCHASE_ORDER' || tx.type === 'SALE_ORDER'
              ? 'Open'
              : (tx.type === 'DELIVERY_CHALLAN' ? 'Delivered' : 'Unpaid'))))),
    paymentType: paymentModeLabel(tx.paymentMode, paidAmount > 0 ? 'Cash' : 'Credit'),
    paymentMode: paymentModeLabel(tx.paymentMode, paidAmount > 0 ? 'Cash' : 'Credit'),
    time: tx.invoiceTime || '',
    invoiceTime: tx.invoiceTime || '',
    // A purchase order's PO number IS its document number; the stored po_no can be an earlier number preview.
    poNo: tx.type === 'PURCHASE_ORDER' ? fullNo : (tx.poNo || ''),
    poDate: tx.poDate ? (String(tx.poDate).includes('-') ? formatDateDisplay(tx.poDate) : String(tx.poDate)) : '',
    godown: tx.godown || 'Main Godown',
    billingAddress: tx.billingAddress || '',
    shippingAddress: tx.shippingAddress || '',
    phone: tx.phone || '',
    phoneNo: tx.phone || '',
    paymentTerms: tx.paymentTerms || '',
    priceTaxType: tx.priceTaxType || 'Without Tax',
    isWholesale: Boolean(tx.isWholesale),
    customFieldsJson: tx.customFieldsJson || '',
    ...readDocumentExtras(tx.customFieldsJson),
    userId: tx.createdBy || tx.userId || null,
    createdBy: tx.createdBy || tx.userId || null,
    businessId: tx.businessId || null,
    businessName: tx.businessName || null,
    firmName: tx.businessName || null,
    notes: tx.notes || '',
    terms: tx.terms || '',
    items: items,
    tableRows: items,
    rows: items,
  };
}

export function formatBackendTransactionType(type) {
  if (!type) return 'Purchase Bill';
  switch (String(type).toUpperCase()) {
    case 'PURCHASE_BILL':
      return 'Purchase Bill';
    case 'PURCHASE_ORDER':
      return 'Purchase Order';
    case 'PURCHASE_RETURN':
      return 'Purchase Return';
    case 'SALE_INVOICE':
      return 'Sale Invoice';
    case 'SALE_ORDER':
      return 'Sale Order';
    case 'DELIVERY_CHALLAN':
      return 'Delivery Challan';
    case 'SALE_RETURN':
      return 'Sale Return';
    case 'ESTIMATE':
      return 'Estimate';
    case 'PROFORMA':
    case 'PROFORMA_INVOICE':
      return 'Proforma Invoice';
    case 'EXPENSE':
      return 'Expense';
    case 'PAYMENT_IN':
      return 'Payment In';
    case 'PAYMENT_OUT':
      return 'Payment Out';
    default:
      return type;
  }
}

// Map frontend voucher form to backend CreateTransactionRequest
const isUuidString = (v) => typeof v === 'string' && /^[0-9a-fA-F-]{36}$/.test(v.trim());

const BLANK_STATE_LABELS = new Set(['', 'select', 'state', '-']);

function resolveSupplyForRequest(voucher) {
  const raw = String(voucher.stateOfSupply || voucher.placeOfSupply || voucher.placeOfSupplyStateCode || '').trim();
  if (BLANK_STATE_LABELS.has(raw.toLowerCase())) return undefined;
  return resolveStateCode(raw) || raw;
}

/** 'party' for purchase-side documents, 'customer' for sales-side ones (wording of the party error only). */
function voucherPartyKind(voucher) {
  const t = `${voucher?.type || ''} ${voucher?.transaction || ''} ${voucher?.docType || ''}`.toLowerCase();
  if (/purchase|debit note|supplier/.test(t)) return 'party';
  if (voucher?.billNo && !voucher?.invoiceNo) return 'party';
  return 'customer';
}

/**
 * Backend payload of a document. Never invents a party: the party must be an explicit selection (partyId) or the
 * exact name of an existing party of this firm; otherwise a PartySelectionError is thrown and nothing is sent.
 * @param {string} [partyKind] 'customer' | 'party' — only chooses the wording of that error.
 */
// ---------------------------------------------------------------------------------------------------------------
// Full document by ID. List endpoints return documents WITHOUT line items (performance), so every screen that edits,
// converts, duplicates or prints a document must load it by its ID first. The detail endpoints apply the same tenant
// (X-Business-Id) and hierarchy checks as the lists.

const FULL_DOCUMENT_SOURCES = {
  SALE_INVOICE: { get: (id) => api.sales.getInvoice(id), list: () => inMemoryInvoices, set: (l) => { inMemoryInvoices = l; } },
  ESTIMATE: { get: (id) => api.sales.getEstimate(id), list: () => inMemoryEstimates, set: (l) => { inMemoryEstimates = l; } },
  PROFORMA: { get: (id) => api.sales.getProforma(id), list: () => inMemoryProformas, set: (l) => { inMemoryProformas = l; } },
  SALE_ORDER: { get: (id) => api.sales.getOrder(id), list: () => inMemorySaleOrders, set: (l) => { inMemorySaleOrders = l; } },
  DELIVERY_CHALLAN: { get: (id) => api.sales.getChallan(id), list: () => inMemoryDeliveryChallans, set: (l) => { inMemoryDeliveryChallans = l; } },
  SALE_RETURN: { get: (id) => api.sales.getReturn(id), list: () => inMemorySaleReturns, set: (l) => { inMemorySaleReturns = l; } },
  PURCHASE_BILL: { get: (id) => api.purchases.getBill(id), list: () => inMemoryPurchaseBills, set: (l) => { inMemoryPurchaseBills = l; } },
  PURCHASE_ORDER: { get: (id) => api.purchases.getOrder(id), list: () => inMemoryPurchaseOrders, set: (l) => { inMemoryPurchaseOrders = l; } },
  PURCHASE_RETURN: { get: (id) => api.purchases.getReturn(id), list: () => inMemoryPurchaseReturns, set: (l) => { inMemoryPurchaseReturns = l; } },
};

const DOCUMENT_TYPE_ALIASES = {
  invoice: 'SALE_INVOICE', sale: 'SALE_INVOICE', 'sale-invoice': 'SALE_INVOICE', 'sale invoice': 'SALE_INVOICE', pos: 'SALE_INVOICE',
  estimate: 'ESTIMATE', quotation: 'ESTIMATE', 'estimate/quotation': 'ESTIMATE',
  proforma: 'PROFORMA', 'proforma-invoice': 'PROFORMA', 'proforma invoice': 'PROFORMA',
  order: 'SALE_ORDER', 'sale-order': 'SALE_ORDER', 'sale order': 'SALE_ORDER',
  challan: 'DELIVERY_CHALLAN', 'delivery-challan': 'DELIVERY_CHALLAN', 'delivery challan': 'DELIVERY_CHALLAN',
  'credit-note': 'SALE_RETURN', 'credit note': 'SALE_RETURN', 'sale-return': 'SALE_RETURN', 'sale return': 'SALE_RETURN',
  bill: 'PURCHASE_BILL', purchase: 'PURCHASE_BILL', 'purchase-bill': 'PURCHASE_BILL', 'purchase bill': 'PURCHASE_BILL',
  'purchase-order': 'PURCHASE_ORDER', 'purchase order': 'PURCHASE_ORDER',
  'debit-note': 'PURCHASE_RETURN', 'debit note': 'PURCHASE_RETURN', 'purchase-return': 'PURCHASE_RETURN', 'purchase return': 'PURCHASE_RETURN',
};

/** Backend document type (SALE_INVOICE, ESTIMATE, …) for a backend type, a route/kind alias or a row; null if unknown. */
export function resolveDocumentType(typeOrRow) {
  if (!typeOrRow) return null;
  if (typeof typeOrRow === 'object') {
    return resolveDocumentType(typeOrRow.rawType) || resolveDocumentType(typeOrRow.backendType);
  }
  const raw = String(typeOrRow).trim();
  if (FULL_DOCUMENT_SOURCES[raw.toUpperCase()]) return raw.toUpperCase();
  return DOCUMENT_TYPE_ALIASES[raw.toLowerCase()] || null;
}

/** True when the record is a saved backend document whose lines have not been loaded yet. */
export function needsFullDocument(record) {
  return Boolean(record && isUuidString(String(record.id || '')) && !record.linesLoaded);
}

const fullDocumentRequests = new Map();

/**
 * Loads one document with all its fields and line items by ID, maps it like the list rows, refreshes the cached row
 * (so later readers see the lines) and returns it. Concurrent calls for the same document share one request.
 * Rejects when the type is unknown, the ID is not a saved document or the server refuses (e.g. another firm's record).
 */
export function fetchFullDocument(type, id) {
  const backendType = resolveDocumentType(type);
  const source = backendType ? FULL_DOCUMENT_SOURCES[backendType] : null;
  if (!source) return Promise.reject(new Error(`Unsupported document type: ${type}`));
  const docId = String(id || '').trim();
  if (!isUuidString(docId)) return Promise.reject(new Error('This document has not been saved to the server yet.'));

  const key = `${backendType}:${docId}`;
  if (fullDocumentRequests.has(key)) return fullDocumentRequests.get(key);

  const request = (async () => {
    const raw = await source.get(docId);
    const mapped = mapBackendTransactionToFrontend(raw);
    if (!mapped || !mapped.id) throw new Error('The document could not be found.');
    mapped.linesLoaded = true;
    const list = source.list() || [];
    const idx = list.findIndex((r) => r && String(r.id) === docId);
    if (idx >= 0) {
      const next = [...list];
      next[idx] = { ...list[idx], ...mapped };
      source.set(next);
    }
    return mapped;
  })().finally(() => fullDocumentRequests.delete(key));

  fullDocumentRequests.set(key, request);
  return request;
}

export function mapFrontendVoucherToBackend(voucher, partyKind) {
  const rawItems = Array.isArray(voucher.rows) && voucher.rows.length > 0
    ? voucher.rows
    : (Array.isArray(voucher.items) && voucher.items.length > 0
        ? voucher.items
        : (Array.isArray(voucher.tableRows) ? voucher.tableRows : []));

  const allProds = itemsStorage.getProducts() || [];
  const lines = rawItems
    .filter(r => r && (r.item || r.name || r.itemName || r.description || r.itemId || cleanNumber(r.amount || r.pricePerUnit || r.rate) > 0))
    .map((r) => {
      const qty = cleanNumber(r.qty || r.quantity || 1, 1);
      const rate = cleanNumber(r.pricePerUnit || r.rate || r.price || r.amount || 0, 0);
      const disc = cleanNumber(r.discountPercent || r.discount || 0, 0);
      const taxRate = cleanNumber(r.taxPercent || r.taxRate || r.tax || 0, 0);
      const priceIncludesTax = Boolean(r.taxIncluded || r.priceIncludesTax || voucher.priceTaxType === 'With Tax' || voucher.priceTaxType === 'Inclusive');

      let resolvedItemId = r.itemId && typeof r.itemId === 'string' && /^[0-9a-fA-F-]{36}$/.test(r.itemId)
        ? r.itemId
        : (typeof r.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(r.id) ? r.id : null);

      const rowName = (r.item || r.name || r.itemName || r.description || 'General Item').trim();
      if (!resolvedItemId && rowName) {
        const rowCode = (r.itemCode || r.code || '').trim().toLowerCase();
        const matched = allProds.find(p => p && (
          (p.name && p.name.trim().toLowerCase() === rowName.toLowerCase()) ||
          (rowCode && p.code && p.code.trim().toLowerCase() === rowCode)
        ));
        if (matched?.id && typeof matched.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(matched.id)) {
          resolvedItemId = matched.id;
        }
      }

      return {
        itemId: resolvedItemId,
        itemName: rowName,
        description: (r.description || rowName).trim(),
        category: r.category || r.itemCategory || 'ALL',
        itemCode: r.itemCode || r.code || '',
        hsnSac: r.hsn || r.hsnSac || '',
        serialNo: r.serialNo || '',
        batchNo: r.batchNo || '',
        modelNo: r.modelNo || '',
        expDate: r.expDate || '',
        mfgDate: r.mfgDate || '',
        size: r.size || '',
        count: r.count !== undefined && r.count !== null ? String(r.count) : '',
        mrp: cleanNumber(r.mrp),
        discOnMrp: cleanNumber(r.discOnMrp),
        freeQty: cleanNumber(r.freeQty || 0),
        unit: r.unit || 'NOS',
        quantity: qty > 0 ? qty : 1,
        rate: rate >= 0 ? rate : 0,
        discountPercent: disc >= 0 ? disc : 0,
        discountAmount: cleanNumber(r.discountAmount || 0),
        taxRate: taxRate >= 0 ? taxRate : 0,
        taxAmount: cleanNumber(r.taxAmount || 0),
        cessRate: cleanNumber(r.cessRate || 0),
        cessAmount: cleanNumber(r.cessAmount || 0),
        exempt: Boolean(r.exempt || r.isExempt),
        priceIncludesTax: priceIncludesTax,
        extraDataJson: typeof r.extraDataJson === 'string' ? r.extraDataJson : (r.amount ? JSON.stringify({ amount: r.amount }) : ''),
      };
    });

  const finalLines = lines.length > 0 ? lines : [{
    itemName: 'General Item',
    quantity: 1,
    rate: Math.max(0, cleanNumber(voucher.total || voucher.grandTotal || 0, 0)),
    discountPercent: 0,
    taxRate: 0,
    priceIncludesTax: false,
  }];

  if (finalLines.length === 1 && finalLines[0].itemName === 'General Item' && (voucher.total || voucher.grandTotal)) {
    finalLines[0].rate = Math.max(0, cleanNumber(voucher.total || voucher.grandTotal, 0));
  }

  const parseToIsoDate = (d) => {
    if (!d) return new Date().toISOString().split('T')[0];
    const parsed = parseDate(d);
    if (parsed && !isNaN(parsed.getTime())) {
      const yyyy = parsed.getFullYear();
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      const dd = String(parsed.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }
    return new Date().toISOString().split('T')[0];
  };

  const isoDate = parseToIsoDate(voucher.date);
  // A missing due date follows the payment term ("Net 14 days" = date + 14), not the invoice date.
  const isoDueDate = voucher.dueDate
    ? parseToIsoDate(voucher.dueDate)
    : (computeDueDate(isoDate, voucher.paymentTerms) || isoDate);

  let partyId = voucher.partyId && typeof voucher.partyId === 'string' && /^[0-9a-fA-F-]{36}$/.test(voucher.partyId.trim())
    ? voucher.partyId.trim()
    : null;

  // Only an explicit selection or the exact name of an existing party; no "Cash Sale"/"Customer" default.
  const partyNameStr = cleanPartyName(voucher.party || voucher.partyName || voucher.customerName || voucher.billingName || '');
  if (!partyId && partyNameStr) {
    const allParties = partiesStorage.getParties() || [];
    const matched = allParties.find(p => p && p.name && p.name.trim().toLowerCase() === partyNameStr.toLowerCase());
    if (matched?.id && typeof matched.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(matched.id)) {
      partyId = matched.id;
    }
  }
  if (!partyId) {
    const kind = partyKind || voucherPartyKind(voucher);
    const message = partyNameStr
      ? (kind === 'customer' ? PARTY_MESSAGES.customerInvalid : PARTY_MESSAGES.partyInvalid)
      : (kind === 'customer' ? PARTY_MESSAGES.customerMissing : PARTY_MESSAGES.partyMissing);
    throw new PartySelectionError(message, partyNameStr ? 'PARTY_INVALID' : 'PARTY_REQUIRED');
  }

  // Accept every spelling of "money received/paid" so a Cash sale/purchase can never silently lose its payment,
  // while preserving explicit 0 when Credit is chosen.
  const receivedNum = cleanNumber(
    voucher.received ?? voucher.paidAmount ?? voucher.receivedAmount ?? voucher.receivedPaid ?? voucher.advance ?? 0,
    0
  );
  // Labels like "Bank Transfer" / "Net Banking" / "UPI / QR" must map to backend codes, not silently fall back to CASH.
  const rawMode = toPaymentModeCode(voucher.paymentMode || voucher.paymentType) || (receivedNum > 0 ? 'CASH' : 'CREDIT');
  const validMode = ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CHEQUE', 'CREDIT', 'NET_BANKING'].includes(rawMode)
    ? rawMode
    : (voucher.saleType === 'Credit' || receivedNum === 0 ? 'CREDIT' : 'CASH');
  // Money actually received is never "CREDIT"; the backend settles it in cash unless another mode is chosen.
  const receivedMode = validMode === 'CREDIT' ? 'CASH' : validMode;
  const rawAccountId =
    voucher.accountId ||
    voucher.bankAccountId ||
    extractAccountIdFromPaymentMode(voucher.paymentMode || voucher.paymentType);
  const resolvedAccountId = isUuidString(rawAccountId) ? rawAccountId : undefined;
  const chequeRef = String(voucher.chequeRefNo || voucher.referenceNo || '').trim();

  const docNumber = voucher.docNo || voucher.invoiceNo || voucher.invoiceNum || voucher.number || '';
  const isoPoDate = voucher.poDate ? parseToIsoDate(voucher.poDate) : null;

  return {
    number: docNumber,
    // true: the number is the on-screen preview and the server may issue the next free one instead.
    autoNumber: voucher.autoNumber === true,
    // Idempotent create (server V33): the same reference returns the document already saved.
    clientRef: typeof voucher.clientRef === 'string' && voucher.clientRef ? voucher.clientRef.slice(0, 64) : undefined,
    partyId,
    partyName: partyNameStr,
    date: isoDate,
    dueDate: isoDueDate,
    // Resolved with the shared GST table. Left out when nothing was chosen so the server derives it from the
    // party (GSTIN, then saved state) and rejects the document if it cannot; an unrecognised value is sent
    // as typed so the server can name it in its error. There is no default state.
    placeOfSupplyStateCode: resolveSupplyForRequest(voucher),
    invoiceTime: voucher.time || voucher.invoiceTime || '',
    poNo: voucher.poNo || '',
    poDate: isoPoDate,
    godown: voucher.godown || 'Main Godown',
    billingAddress: voucher.billingAddress || voucher.address || '',
    shippingAddress: voucher.shippingAddress || '',
    phone: voucher.phone || voucher.phoneNo || '',
    paymentMode: validMode,
    paymentTerms: voucher.paymentTerms || '',
    priceTaxType: voucher.priceTaxType || 'Without Tax',
    isWholesale: Boolean(voucher.isWholesale),
    customFieldsJson: writeDocumentExtras(voucher),
    eWayBillNumber: voucher.ewayBillNo || voucher.eWayBillNumber || '',
    discountAmount: cleanNumber(voucher.discountAmount || voucher.overallDiscountAmount || 0, 0),
    discountPercent: cleanNumber(voucher.discountPercent || voucher.overallDiscountPercent || 0, 0),
    additionalCharges: cleanNumber(voucher.additionalCharges || 0, 0),
    shippingCharge: cleanNumber(voucher.shippingCharge || 0, 0),
    packagingCharge: cleanNumber(voucher.packagingCharge || 0, 0),
    otherCharge: cleanNumber(voucher.otherCharge || 0, 0),
    lines: finalLines,
    // Backend column converted_from_id: a credit note's original invoice, or the quotation / order / challan / proforma
    // an invoice or bill is being made from (the server then marks that document converted, once).
    convertedFromId: isUuidString(voucher.originalInvoiceId) ? voucher.originalInvoiceId
      : (isUuidString(voucher.conversionSourceId) ? voucher.conversionSourceId : undefined),
    receivedNow: receivedNum > 0 ? {
      amount: receivedNum,
      mode: receivedMode,
      ...(resolvedAccountId ? { accountId: resolvedAccountId } : {}),
      ...(chequeRef ? { reference: chequeRef } : {}),
    } : null,
    applyRoundOff: Boolean(voucher.roundOff || voucher.isRoundOff || voucher.applyRoundOff),
    notes: voucher.notes || voucher.description || '',
    terms: voucher.terms || '',
    // Update only: the server refuses the save (409 STALE_VERSION) if someone else saved in between.
    version: voucher.version ?? undefined,
  };
}

// List-row mappers shared by the backend syncs and the firm-filtered lists (utils/firmScopedLists).
/** Part of a payment not yet settled against any document. */
function unallocatedAmount(amount, allocations) {
  const used = (Array.isArray(allocations) ? allocations : []).reduce((sum, a) => sum + Number(a?.amount || 0), 0);
  return Math.max(0, Math.round((Number(amount || 0) - used) * 100) / 100);
}

export function mapBackendPaymentInToFrontend(p) {
  const rawRef = p.reference || '';
  let recNo = '';
  let refNo = '';
  if (rawRef.includes(' | ')) {
    const parts = rawRef.split(' | ');
    recNo = parts[0] || (p.id ? `PAY-${String(p.id).slice(0, 6)}` : 'PAY-001');
    refNo = parts[1] || '';
  } else {
    recNo = rawRef || (p.id ? `PAY-${String(p.id).slice(0, 6)}` : 'PAY-001');
    refNo = '';
  }
  const modeLabel = paymentModeLabel(p.mode, 'Cash');
  const amount = Number(p.amount || 0);
  // Settlement discount: the discountAmount field (V5); older rows may still carry "[Discount: ₹x]" in the notes.
  const { discount: inDiscount, notes: inNotes } = readPaymentDiscount(p);
  let timeStr = '';
  if (p.createdAt) {
    try {
      timeStr = new Date(p.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {}
  }
  return {
    id: p.id,
    businessId: p.businessId || null,
    date: formatDateDisplay(p.date),
    time: timeStr,
    partyName: p.partyName,
    party: p.partyName,
    partyId: p.partyId,
    accountId: p.accountId || null,
    // False for a cheque not yet cleared (or bounced): it has not reached the bank (server: payments.cheque_in_bank).
    chequeInBank: p.chequeInBank !== false,
    accountName: p.accountName || '',
    amount,
    total: amount,
    received: amount,
    receivedAmount: amount,
    unusedAmount: unallocatedAmount(amount, p.allocations),
    receiptNo: recNo,
    referenceNo: refNo,
    paymentType: modeLabel,
    paymentMode: modeLabel,
    paymentSplits: [{ id: 1, type: modeLabel, amount: String(amount) }],
    allocations: mapBackendPaymentAllocations(p.allocations),
    description: inNotes,
    notes: inNotes,
    discountAmount: inDiscount,
    discount: inDiscount,
    totalSettled: amount + inDiscount,
    status: 'Received',
  };
}

export function mapBackendPaymentOutToFrontend(p) {
  const rawRef = p.reference || '';
  const recNo = rawRef.includes(' | ')
    ? rawRef.split(' | ')[0]
    : (rawRef.startsWith('OUT-') ? rawRef : (rawRef ? `OUT-${rawRef}` : `OUT-${String(p.id).slice(0, 4)}`));
  const refNo = rawRef.includes(' | ')
    ? rawRef.split(' | ')[1]
    : (rawRef.startsWith('OUT-') ? '-' : (rawRef || '-'));

  let displayDate = p.date || '';
  if (displayDate && String(displayDate).includes('-') && displayDate.split('-')[0].length === 4) {
    const [y, m, d] = displayDate.split('-');
    displayDate = `${d}/${m}/${y}`;
  }

  const pType = paymentModeLabel(p.mode, 'Bank Transfer');
  const amount = Number(p.amount || 0);
  const { discount, notes: cleanNotes } = readPaymentDiscount(p);

  return {
    id: p.id,
    businessId: p.businessId || null,
    date: displayDate,
    time: '',
    receiptNo: recNo,
    partyName: p.partyName || 'Vendor',
    party: p.partyName || 'Vendor',
    partyId: p.partyId,
    accountId: p.accountId || null,
    // False for a cheque not yet cleared (or bounced): it has not reached the bank (server: payments.cheque_in_bank).
    chequeInBank: p.chequeInBank !== false,
    accountName: p.accountName || '',
    paymentType: pType,
    paymentMode: pType,
    referenceNo: refNo,
    categoryName: 'Vendor Payment',
    type: 'Payment-Out',
    // Backend amount = paid - discount (see CreatePaymentOutModal); restore the entered paid amount.
    total: amount,
    receivedPaid: amount,
    paidAmount: amount + discount,
    balance: 0.0,
    status: 'Paid',
    discountAmount: discount,
    allocations: mapBackendPaymentAllocations(p.allocations),
    unusedAmount: unallocatedAmount(amount, p.allocations),
    description: cleanNotes,
    notes: cleanNotes,
  };
}

export function mapBackendExpenseToFrontend(e) {
  let parsedNotes = {};
  if (e.notes && typeof e.notes === 'string') {
    try {
      if (e.notes.startsWith('{') && e.notes.endsWith('}')) {
        parsedNotes = JSON.parse(e.notes);
      }
    } catch  {}
  }
  const totalAmt = Number(e.amount || 0);
  const taxAmt = Number(e.taxAmount || 0);
  return {
    id: e.id,
    businessId: e.businessId || null,
    date: formatDateDisplay(e.date),
    rawDate: e.date,
    expenseNo: parsedNotes.expenseNo || `EXP-${String(e.id).slice(0, 6)}`,
    docNo: parsedNotes.expenseNo || `EXP-${String(e.id).slice(0, 6)}`,
    billNo: parsedNotes.expenseNo || `EXP-${String(e.id).slice(0, 6)}`,
    billNumber: parsedNotes.expenseNo || `EXP-${String(e.id).slice(0, 6)}`,
    expenseCategory: e.categoryName || parsedNotes.categoryName || 'General',
    categoryName: e.categoryName || parsedNotes.categoryName || 'General',
    category: e.categoryName || parsedNotes.categoryName || 'General',
    partyName: parsedNotes.partyName || 'Cash',
    party: parsedNotes.partyName || 'Cash',
    phoneNo: parsedNotes.phoneNo || '',
    amount: totalAmt,
    taxAmount: taxAmt,
    subtotal: parsedNotes.subtotal || Math.max(0, totalAmt - taxAmt),
    total: totalAmt,
    paidThrough: e.accountName || 'Cash in Hand',
    paymentType: parsedNotes.paymentType || 'Cash',
    status: parsedNotes.status || 'Paid',
    // `notes` holds the expense form as JSON: show only the description typed by the user, never the JSON.
    notes: parsedNotes.description || plainExpenseNote(e.notes),
    description: parsedNotes.description || plainExpenseNote(e.notes),
    items: Array.isArray(parsedNotes.items) ? parsedNotes.items : [],
    rows: Array.isArray(parsedNotes.items) ? parsedNotes.items : [],
    ...Object.fromEntries(EXPENSE_NOTE_FIELDS.filter((k) => parsedNotes[k] !== undefined).map((k) => [k, parsedNotes[k]])),
    isGst: Boolean(parsedNotes.isGstEnabled ?? parsedNotes.isGst),
    // The eligibility the expense was posted with (server), and the tax split GSTR-3B and the expense report use.
    itcEligibility: e.itcEligible === false ? 'Ineligible' : 'Eligible',
    itcEligible: e.itcEligible !== false,
    taxCgst: Number(e.taxCgst || 0),
    taxSgst: Number(e.taxSgst || 0),
    taxIgst: Number(e.taxIgst || 0),
    itcCgst: Number(e.itcCgst || 0),
    itcSgst: Number(e.itcSgst || 0),
    itcIgst: Number(e.itcIgst || 0),
    chequeInBank: e.chequeInBank !== false,
    accountId: e.accountId || null,
    bankAccountId: e.accountId || '',
  };
}

export function mapBackendJobWorkToFrontend(j) {
  return {
    ...j,
    businessId: j.businessId || null,
    totalCost: Number(j.totalCost ?? j.grandTotalCost ?? j.total ?? 0),
    grandTotalCost: Number(j.grandTotalCost ?? j.totalCost ?? j.total ?? 0),
    total: Number(j.total ?? j.grandTotalCost ?? j.totalCost ?? 0),
  };
}

let lastSalesSyncTime = 0;
let lastPaymentsAndExpensesSyncTime = 0;
let lastJobWorkOutSyncTime = 0;
let jobWorkOutSyncInFlight = null;
let lastSyncError = null;

export function invalidateSalesCache() {
  lastSalesSyncTime = 0;
  lastPaymentsAndExpensesSyncTime = 0;
  lastJobWorkOutSyncTime = 0;
}

function emitSalesUpdate(key, data) {
  if (key !== 'all' && key !== 'payments') {
    lastSalesSyncTime = 0;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('taxzilla_sales_data_updated', { detail: { key, data } })
    );
  }
}

function moveItemToRecycleBin(item, txnType) {
  if (!item || typeof window === 'undefined') return;
  try {
    const raw = sessionStorage.getItem('taxzilla_recycle_bin');
    const bin = raw ? JSON.parse(raw) : [];
    const amt = item.totalCost || item.grandTotalCost || item.total || item.totalAmount || item.amount || item.receivedPaid || 0;
    const numAmt = typeof amt === 'number' ? amt : parseFloat(String(amt).replace(/[^\d.]/g, '')) || 0;
    const entry = {
      id: item.id || Date.now(),
      date: item.date || item.invoiceDate || new Date().toLocaleDateString('en-IN'),
      refNo: item.jobNo || item.refNo || item.docNo || item.number || item.billNumber || item.billNo || item.estimateNo || item.orderNo || item.challanNo || item.returnNo || item.receiptNo || `REF-${item.id}`,
      partyName: item.party || item.partyName || 'N/A',
      txnType: txnType,
      paymentType: item.paymentType || item.paymentMode || 'Credit',
      amount: `₹ ${numAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      numericAmount: numAmt,
      firm: item.firm || item.businessName || item.firmName || 'Main Branch',
      deletedOn: new Date().toLocaleDateString('en-IN'),
      deletedAtIso: new Date().toISOString(),
      originalData: item,
    };
    const filteredBin = Array.isArray(bin) ? bin.filter((x) => String(x.id) !== String(entry.id)) : [];
    sessionStorage.setItem('taxzilla_recycle_bin', JSON.stringify([entry, ...filteredBin]));
  } catch  {}
}


// ─── New documents: server-issued numbers ────────────────────────────────────

/** Backend document type for each in-memory collection that the create screens save into. */
export const NEW_DOCUMENT_TYPES = {
  invoices: 'SALE_INVOICE',
  estimates: 'ESTIMATE',
  proformas: 'PROFORMA',
  saleOrders: 'SALE_ORDER',
  deliveryChallans: 'DELIVERY_CHALLAN',
  saleReturns: 'SALE_RETURN',
  purchaseBills: 'PURCHASE_BILL',
  purchaseOrders: 'PURCHASE_ORDER',
  purchaseReturns: 'PURCHASE_RETURN',
};

export const DOCUMENT_NUMBER_ASSIGNED_EVENT = 'taxzilla_document_number_assigned';

const newDocumentStores = {
  invoices: { get: () => inMemoryInvoices, set: (l) => { inMemoryInvoices = l; }, create: (p) => api.sales.createInvoice(p), label: 'Sale Invoice' },
  estimates: { get: () => inMemoryEstimates, set: (l) => { inMemoryEstimates = l; }, create: (p) => api.sales.createEstimate(p), label: 'Estimate' },
  proformas: { get: () => inMemoryProformas, set: (l) => { inMemoryProformas = l; }, create: (p) => api.sales.createProforma(p), label: 'Proforma Invoice' },
  saleOrders: { get: () => inMemorySaleOrders, set: (l) => { inMemorySaleOrders = l; }, create: (p) => api.sales.createOrder(p), label: 'Sale Order' },
  deliveryChallans: { get: () => inMemoryDeliveryChallans, set: (l) => { inMemoryDeliveryChallans = l; }, create: (p) => api.sales.createChallan(p), label: 'Delivery Challan' },
  saleReturns: { get: () => inMemorySaleReturns, set: (l) => { inMemorySaleReturns = l; }, create: (p) => api.sales.createReturn(p), label: 'Credit Note' },
  purchaseBills: { get: () => inMemoryPurchaseBills, set: (l) => { inMemoryPurchaseBills = l; }, create: (p) => api.purchases.createBill(p), label: 'Purchase Bill' },
  purchaseOrders: { get: () => inMemoryPurchaseOrders, set: (l) => { inMemoryPurchaseOrders = l; }, create: (p) => api.purchases.createOrder(p), label: 'Purchase Order' },
  purchaseReturns: { get: () => inMemoryPurchaseReturns, set: (l) => { inMemoryPurchaseReturns = l; }, create: (p) => api.purchases.createReturn(p), label: 'Debit Note' },
};

/**
 * Saves a document created on a "New" screen. The server is the source of truth: nothing is shown in the
 * lists until it confirms, the number it issued replaces the previewed one, and any refusal (for example a
 * typed number that another document already uses) is thrown to the screen instead of being kept locally.
 * A new document is never matched against existing documents by number, so it can never overwrite one.
 */
async function createNewDocument(kind, record) {
  const store = newDocumentStores[kind];
  const firmAtStart = authStore.getBusinessId?.();
  if (!firmAtStart) throw new Error('Select a firm before saving.');

  const requestedNumber = getDocumentNumber(record);
  const payload = mapFrontendVoucherToBackend(tagRecordWithCurrentUser(record), /^purchase/i.test(kind) ? 'party' : 'customer');
  const res = await store.create(payload);
  if (!res?.id) throw new Error(`The ${store.label.toLowerCase()} was not confirmed by the server. Please try again.`);
  if (String(authStore.getBusinessId?.() || '') !== String(firmAtStart)) return store.get();

  const mapped = mapBackendTransactionToFrontend(res);
  let finalRecord = mapped;
  finalRecord.origDocNo = getDocumentNumber(finalRecord);

  store.set([finalRecord, ...store.get().filter((x) => String(x.id) !== String(res.id))]);
  emitSalesUpdate(kind, store.get());

  // Let the screen (and the user) know the final number when it differs from the preview.
  const assignedNumber = getDocumentNumber(finalRecord) || res.number;
  try {
    record.id = res.id;
    if (assignedNumber) {
      record.docNo = assignedNumber;
      record.assignedNumber = assignedNumber;
    }
  } catch {}
  if (assignedNumber && requestedNumber && assignedNumber.toLowerCase() !== requestedNumber.toLowerCase() && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DOCUMENT_NUMBER_ASSIGNED_EVENT, {
      detail: { kind, label: store.label, requestedNumber, assignedNumber, id: res.id },
    }));
  }
  return store.get();
}

/** Message for a failed save, without the server's machine code (e.g. "DUPLICATE_DOCUMENT_NUMBER: …"). */
export function describeSaveError(err) {
  const raw = String(err?.message || err || '').trim();
  if (!raw) return 'The document could not be saved. Please try again.';
  return raw.replace(/^[A-Z][A-Z_]+:\s*/, '');
}

/**
 * Next number of a document type for the active firm, from the server (nothing is reserved).
 * Resolves to null when it cannot be fetched; the screen then keeps its local suggestion.
 */
export async function fetchNumberPreview(docType, offset = 0) {
  const firmAtStart = authStore.getBusinessId?.();
  if (!firmAtStart || !docType) return null;
  try {
    const res = await api.documents.getNextNumber({ type: docType, offset });
    if (String(authStore.getBusinessId?.() || '') !== String(firmAtStart)) return null;
    return res?.nextNumber ? String(res.nextNumber) : null;
  } catch {
    return null;
  }
}

let salesSyncInFlight = null;
let paymentsAndExpensesSyncInFlight = null;
let activeSalesSyncToken = 0;
let activePaymentsSyncToken = 0;

function clearAllInMemorySalesCollections() {
  inMemoryInvoices = [];
  inMemoryEstimates = [];
  inMemoryProformas = [];
  inMemoryPaymentsIn = [];
  inMemorySaleOrders = [];
  inMemoryDeliveryChallans = [];
  inMemorySaleReturns = [];
  inMemoryJobWorkOut = [];
  inMemoryPurchaseOrders = [];
  inMemoryPurchaseBills = [];
  inMemoryPurchaseReturns = [];
  inMemoryPaymentsOut = [];
  inMemoryExpenses = [];
  inMemoryPosSales = [];
  activeEditPurchaseOrder = null;
  activeEditPurchaseMemory = null;
}

function clearAllDraftTabs() {
  Object.keys(inMemoryDraftTabs).forEach((key) => { inMemoryDraftTabs[key] = []; });
  activeEditPurchaseOrder = null;
  activeEditPurchaseMemory = null;
}
// Drafts belong to one user in one firm.
onDraftScopeReset(clearAllDraftTabs);

export const salesStorage = {
  EVENT_NAME: 'taxzilla_sales_data_updated',

  KEYS: {
    INVOICES: 'invoices',
    ESTIMATES: 'estimates',
    PROFORMAS: 'proformas',
    PAYMENTS_IN: 'paymentsIn',
    SALE_ORDERS: 'saleOrders',
    DELIVERY_CHALLANS: 'deliveryChallans',
    SALE_RETURNS: 'saleReturns',
    JOB_WORK_OUT: 'jobWorkOut',
    PURCHASE_BILLS: 'purchaseBills',
    PURCHASE_ORDERS: 'purchaseOrders',
    PURCHASE_RETURNS: 'purchaseReturns',
    PAYMENTS_OUT: 'paymentsOut',
    EXPENSES: 'expenses',
  },

  /**
   * Fast hydration from single-request /api/bootstrap payload.
   * Completely bypasses 10+ sequential roundtrips.
   */
  hydrateFromBootstrap(transactions = []) {
    if (!Array.isArray(transactions) || transactions.length === 0) return;
    const inv = [];
    const est = [];
    const ord = [];
    const cha = [];
    const ret = [];
    const pro = [];
    const bil = [];
    const pord = [];
    const pret = [];

    for (const tx of transactions) {
      if (!tx) continue;
      const mapped = mapBackendTransactionToFrontend(tx);
      if (!mapped) continue;
      const type = String(tx.type || '').toUpperCase();
      if (type === 'SALE_INVOICE') inv.push(mapped);
      else if (type === 'ESTIMATE') est.push(mapped);
      else if (type === 'SALE_ORDER') ord.push(mapped);
      else if (type === 'DELIVERY_CHALLAN') cha.push(mapped);
      else if (type === 'SALE_RETURN') ret.push(mapped);
      else if (type === 'PROFORMA') pro.push(mapped);
      else if (type === 'PURCHASE_BILL') bil.push(mapped);
      else if (type === 'PURCHASE_ORDER') pord.push(mapped);
      else if (type === 'PURCHASE_RETURN') pret.push(mapped);
    }

    if (inv.length) inMemoryInvoices = deduplicateRecords(inv);
    if (est.length) inMemoryEstimates = deduplicateRecords(est);
    if (ord.length) inMemorySaleOrders = deduplicateRecords(ord);
    if (cha.length) inMemoryDeliveryChallans = deduplicateRecords(cha);
    if (ret.length) inMemorySaleReturns = deduplicateRecords(ret);
    if (pro.length) inMemoryProformas = deduplicateRecords(pro);
    if (bil.length) inMemoryPurchaseBills = deduplicateRecords(bil);
    if (pord.length) inMemoryPurchaseOrders = deduplicateRecords(pord);
    if (pret.length) inMemoryPurchaseReturns = deduplicateRecords(pret);

    // Not a full sync: /api/bootstrap carries only the latest N transactions of ALL types together, so rarer lists
    // (purchase returns, orders, ...) are partial or missing. Marking them fresh made every list page opened in the
    // next 15 s skip its own backend load and show the sample. The sample paints at once; the first list page that
    // opens loads the complete lists.

    emitSalesUpdate('all', {
      invoices: inMemoryInvoices,
      estimates: inMemoryEstimates,
      bills: inMemoryPurchaseBills,
      expenses: inMemoryExpenses,
      jobWorkOut: inMemoryJobWorkOut,
      saleOrders: inMemorySaleOrders,
      deliveryChallans: inMemoryDeliveryChallans,
      saleReturns: inMemorySaleReturns,
      proformas: inMemoryProformas,
      paymentsIn: inMemoryPaymentsIn,
      paymentsOut: inMemoryPaymentsOut,
      purchaseOrders: inMemoryPurchaseOrders,
      purchaseReturns: inMemoryPurchaseReturns,
    });
  },

  /**
   * Syncs all transactions, purchases, expenses, and payments from the backend API into reactive memory.
   * Concurrently fires all 12 requests in parallel for maximum network throughput.
   */
  async syncFromBackend(force = false) {
    if (!force && Date.now() - lastSalesSyncTime < 15000 && lastSalesSyncTime > 0) {
      return;
    }
    if (salesSyncInFlight) return salesSyncInFlight;

    const firmAtStart = authStore?.getBusinessId?.();
    const mySyncToken = ++activeSalesSyncToken;
    const isStaleSync = () =>
      mySyncToken !== activeSalesSyncToken ||
      String(authStore?.getBusinessId?.() || '') !== String(firmAtStart || '');

    salesSyncInFlight = (async () => {
      // Chunked mapping yields to the browser; a firm switch meanwhile abandons this sync without a warning.
      const mapFresh = async (list, fn) => { const out = await mapInChunks(list, fn); if (isStaleSync()) throw SUPERSEDED; return out; };
      if (authStore.shouldSkipFirmSync?.()) {
        return;
      }
      const token = authStore?.getToken?.();
      const user = authStore?.getUser?.();
      const activeBiz = authStore?.getBusinessId?.();
      if (token && (!activeBiz || (user && Array.isArray(user.firmIds) && user.firmIds.length === 0 && String(activeBiz).toUpperCase() !== 'ALL'))) {
        return;
      }
      try {
        // Chunk requests to avoid exhausting Hikari connection pool limits
        const [invResult, estResult, orderResult, challanResult] = await Promise.allSettled([
          fetchPagedContent((q) => api.sales.listInvoices(q)),
          fetchPagedContent((q) => api.sales.listEstimates(q)),
          fetchPagedContent((q) => api.sales.listOrders(q)),
          fetchPagedContent((q) => api.sales.listChallans(q)),
        ]);
        if (isStaleSync()) return;

        const [retResult, profResult, billResult, poResult, purRetResult] = await Promise.allSettled([
          fetchPagedContent((q) => api.sales.listReturns(q)),
          fetchPagedContent((q) => api.sales.listProformas(q)),
          fetchPagedContent((q) => api.purchases.listBills(q)),
          fetchPagedContent((q) => api.purchases.listOrders(q)),
          fetchPagedContent((q) => api.purchases.listReturns(q)),
        ]);
        if (isStaleSync()) return;

        const [payInResult, payOutResult, expResult, jwResult] = await Promise.allSettled([
          fetchPagedContent((q) => api.payments.list(q), { direction: 'IN' }),
          fetchPagedContent((q) => api.payments.list(q), { direction: 'OUT' }),
          fetchPagedContent((q) => api.expenses.list(q)),
          fetchPagedContent((q) => api.jobWorkOut.list(q)),
        ]);
        if (isStaleSync()) return;

        const allResults = [
          invResult, estResult, orderResult, challanResult,
          retResult, profResult, billResult, poResult, purRetResult,
          payInResult, payOutResult, expResult, jwResult,
        ];
        const anyFulfilled = allResults.some((r) => r.status === 'fulfilled');
        const firstRejected = allResults.find((r) => r.status === 'rejected');
        if (!anyFulfilled && firstRejected) {
          lastSyncError = firstRejected.reason?.message || 'Unable to sync records from server.';
          lastSalesSyncTime = 0;
          return;
        }
        lastSyncError = null;

        // 1. Invoices
        if (invResult.status === 'fulfilled') {
          const invRes = invResult.value;
          const invList = invRes?.content || (Array.isArray(invRes) ? invRes : []);
          if (Array.isArray(invList)) {
            const backendMapped = (await mapFresh(invList, mapBackendTransactionToFrontend));
            // Only preserve local pending invoices that do not have a backend id yet
            const localPending = inMemoryInvoices.filter((m) => 
              m && m.tempId && !m.id && !backendMapped.some((b) => b.tempId === m.tempId)
            );
            inMemoryInvoices = deduplicateRecords([...backendMapped, ...localPending]);
          }
        } else {
          console.warn('[salesStorage] Failed to sync invoices:', invResult.reason?.message || invResult.reason);
        }

        // 2. Estimates
        if (estResult.status === 'fulfilled') {
          const estRes = estResult.value;
          const estList = estRes?.content || (Array.isArray(estRes) ? estRes : []);
          inMemoryEstimates = deduplicateRecords((await mapFresh(estList, mapBackendTransactionToFrontend)));
        } else {
          console.warn('[salesStorage] Failed to sync estimates:', estResult.reason?.message || estResult.reason);
        }

        // 3. Sale Orders
        if (orderResult.status === 'fulfilled') {
          const orderRes = orderResult.value;
          const orderList = orderRes?.content || (Array.isArray(orderRes) ? orderRes : []);
          inMemorySaleOrders = deduplicateRecords((await mapFresh(orderList, mapBackendTransactionToFrontend)));
        } else {
          console.warn('[salesStorage] Failed to sync sale orders:', orderResult.reason?.message || orderResult.reason);
        }

        // 4. Delivery Challans
        if (challanResult.status === 'fulfilled') {
          const challanRes = challanResult.value;
          const challanList = challanRes?.content || (Array.isArray(challanRes) ? challanRes : []);
          if (Array.isArray(challanList)) {
            const backendMapped = (await mapFresh(challanList, mapBackendTransactionToFrontend));
            const localPending = inMemoryDeliveryChallans.filter(
              (m) => m && m.id && (!isUUID(m.id) || String(m.id).startsWith('dc-') || m.tempId) && !backendMapped.some((b) => b.id === m.id)
            );
            inMemoryDeliveryChallans = deduplicateRecords([...backendMapped, ...localPending]);
          }
        } else {
          console.warn('[salesStorage] Failed to sync delivery challans:', challanResult.reason?.message || challanResult.reason);
        }

        // 5. Sale Returns
        if (retResult.status === 'fulfilled') {
          const retRes = retResult.value;
          const retList = retRes?.content || (Array.isArray(retRes) ? retRes : []);
          inMemorySaleReturns = deduplicateRecords((await mapFresh(retList, mapBackendTransactionToFrontend)));
        } else {
          console.warn('[salesStorage] Failed to sync sale returns:', retResult.reason?.message || retResult.reason);
        }

        // 6. Proformas
        if (profResult.status === 'fulfilled') {
          const profRes = profResult.value;
          const profList = profRes?.content || (Array.isArray(profRes) ? profRes : []);
          inMemoryProformas = deduplicateRecords((await mapFresh(profList, mapBackendTransactionToFrontend)));
        } else {
          console.warn('[salesStorage] Failed to sync proformas:', profResult.reason?.message || profResult.reason);
        }

        // 7. Purchase Bills
        if (billResult.status === 'fulfilled') {
          const billRes = billResult.value;
          const billList = billRes?.content || (Array.isArray(billRes) ? billRes : []);
          inMemoryPurchaseBills = deduplicateRecords((await mapFresh(billList, mapBackendTransactionToFrontend)));
        } else {
          console.warn('[salesStorage] Failed to sync purchase bills:', billResult.reason?.message || billResult.reason);
        }

        // 8. Purchase Orders
        if (poResult.status === 'fulfilled') {
          const poRes = poResult.value;
          const poList = poRes?.content || (Array.isArray(poRes) ? poRes : []);
          inMemoryPurchaseOrders = deduplicateRecords((await mapFresh(poList, mapBackendTransactionToFrontend)));
        } else {
          console.warn('[salesStorage] Failed to sync purchase orders:', poResult.reason?.message || poResult.reason);
        }

        // 8b. Purchase Returns (Debit Notes)
        if (purRetResult.status === 'fulfilled') {
          const purRetRes = purRetResult.value;
          const purRetList = purRetRes?.content || (Array.isArray(purRetRes) ? purRetRes : []);
          inMemoryPurchaseReturns = deduplicateRecords((await mapFresh(purRetList, mapBackendTransactionToFrontend)));
        } else {
          console.warn('[salesStorage] Failed to sync purchase returns:', purRetResult.reason?.message || purRetResult.reason);
        }

        // 9. Payments In
        if (payInResult.status === 'fulfilled') {
          const payInRes = payInResult.value;
          const payInList = payInRes?.content || (Array.isArray(payInRes) ? payInRes : []);
          if (Array.isArray(payInList)) {
            const mapped = (await mapFresh(payInList, mapBackendPaymentInToFrontend));
            const seen = new Set();
            inMemoryPaymentsIn = mapped.filter((p, idx) => {
              const key = p.id ? `id:${p.id}` : `idx:${idx}`;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          }
        } else {
          console.warn('[salesStorage] Failed to sync payments in:', payInResult.reason?.message || payInResult.reason);
        }

        // 10. Payments Out
        if (payOutResult.status === 'fulfilled') {
          const payOutRes = payOutResult.value;
          const payOutList = payOutRes?.content || (Array.isArray(payOutRes) ? payOutRes : []);
          if (Array.isArray(payOutList)) {
            const mapped = (await mapFresh(payOutList, mapBackendPaymentOutToFrontend));

            const localPending = inMemoryPaymentsOut.filter(
              (m) => m && m.id && (!String(m.id).includes('-') || typeof m.id === 'number') && !mapped.some((b) => b.receiptNo === m.receiptNo)
            );

            const combined = [...mapped, ...localPending];
            const seen = new Set();
            inMemoryPaymentsOut = combined.filter((p) => {
              const key = p.receiptNo ? `receipt:${String(p.receiptNo).trim().toLowerCase()}` : `id:${p.id}`;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          }
        } else {
          console.warn('[salesStorage] Failed to sync payments out:', payOutResult.reason?.message || payOutResult.reason);
        }

        // 11. Expenses
        if (expResult.status === 'fulfilled') {
          const expRes = expResult.value;
          const expList = expRes?.content || (Array.isArray(expRes) ? expRes : []);
          inMemoryExpenses = (await mapFresh(expList, mapBackendExpenseToFrontend));
        } else {
          console.warn('[salesStorage] Failed to sync expenses:', expResult.reason?.message || expResult.reason);
        }

        // 12. Job Work Out (Challans)
        if (jwResult.status === 'fulfilled') {
          const jwRes = jwResult.value;
          const jwList = jwRes?.content || (Array.isArray(jwRes) ? jwRes : []);
          if (Array.isArray(jwList)) {
            inMemoryJobWorkOut = (await mapFresh(jwList, mapBackendJobWorkToFrontend));
            lastJobWorkOutSyncTime = Date.now();
          }
        } else {
          warnUnlessExpected('[salesStorage] Failed to sync job work outs from database:', jwResult.reason?.message || jwResult.reason);
        }

        lastSalesSyncTime = Date.now();

        // Emitting a SINGLE consolidated update event when all collections have synced
        emitSalesUpdate('all', {
          invoices: inMemoryInvoices,
          estimates: inMemoryEstimates,
          bills: inMemoryPurchaseBills,
          expenses: inMemoryExpenses,
          jobWorkOut: inMemoryJobWorkOut,
          saleOrders: inMemorySaleOrders,
          deliveryChallans: inMemoryDeliveryChallans,
          saleReturns: inMemorySaleReturns,
          proformas: inMemoryProformas,
          paymentsIn: inMemoryPaymentsIn,
          paymentsOut: inMemoryPaymentsOut,
        });
      } catch (err) {
        if (!isStaleSync()) {
          lastSyncError = err?.message || 'Unable to sync records from server.';
          lastSalesSyncTime = 0;
        }
        if (err === SUPERSEDED) return;
        console.warn('[salesStorage] Failed to sync sales from backend:', err?.message || err);
      } finally {
        if (!isStaleSync()) {
          salesSyncInFlight = null;
        }
      }
    })();

    return salesSyncInFlight;
  },

  isSyncing: () => Boolean(salesSyncInFlight),
  getLastSyncError: () => lastSyncError,
  fetchFullDocument,
  needsFullDocument,
  resolveDocumentType,

  async syncJobWorkOuts(force = false) {
    if (!force && Date.now() - lastJobWorkOutSyncTime < 15000 && lastJobWorkOutSyncTime > 0) {
      return inMemoryJobWorkOut;
    }
    if (jobWorkOutSyncInFlight) return jobWorkOutSyncInFlight;

    const firmAtStart = authStore?.getBusinessId?.();
    const mySyncToken = activePaymentsSyncToken;
    const isStaleJwSync = () =>
      mySyncToken !== activePaymentsSyncToken ||
      String(authStore?.getBusinessId?.() || '') !== String(firmAtStart || '');

    jobWorkOutSyncInFlight = (async () => {
      // Chunked mapping yields to the browser; a firm switch meanwhile abandons this sync without a warning.
      const mapFresh = async (list, fn) => { const out = await mapInChunks(list, fn); if (isStaleJwSync()) throw SUPERSEDED; return out; };
      if (authStore.shouldSkipFirmSync?.()) return inMemoryJobWorkOut;
      try {
        const jwRes = await fetchPagedContent((q) => api.jobWorkOut.list(q));
        if (isStaleJwSync()) return inMemoryJobWorkOut;
        const jwList = jwRes?.content || (Array.isArray(jwRes) ? jwRes : []);
        if (Array.isArray(jwList)) {
          inMemoryJobWorkOut = (await mapFresh(jwList, mapBackendJobWorkToFrontend));
          lastJobWorkOutSyncTime = Date.now();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('taxzilla_sales_data_updated', {
                detail: { key: 'jobWorkOut', data: inMemoryJobWorkOut },
              })
            );
          }
        }
      } catch (err) {
        if (err === SUPERSEDED) return;
        warnUnlessExpected('[salesStorage] Failed to sync job work outs:', err?.message || err);
      } finally {
        if (!isStaleJwSync()) {
          jobWorkOutSyncInFlight = null;
        }
      }
      return inMemoryJobWorkOut;
    })();

    return jobWorkOutSyncInFlight;
  },

  /**
   * Syncs only Payments (In/Out), Expenses, and Job Work Out.
   * Used after bootstrap so we don't refetch the 8 transaction types that bootstrap already populated.
   */
  async syncPaymentsAndExpenses(force = false) {
    if (!force && Date.now() - lastPaymentsAndExpensesSyncTime < 15000 && lastPaymentsAndExpensesSyncTime > 0) {
      return;
    }
    if (paymentsAndExpensesSyncInFlight) return paymentsAndExpensesSyncInFlight;

    const firmAtStart = authStore?.getBusinessId?.();
    const myPayToken = ++activePaymentsSyncToken;
    const isStalePaySync = () =>
      myPayToken !== activePaymentsSyncToken ||
      String(authStore?.getBusinessId?.() || '') !== String(firmAtStart || '');

    paymentsAndExpensesSyncInFlight = (async () => {
      // Chunked mapping yields to the browser; a firm switch meanwhile abandons this sync without a warning.
      const mapFresh = async (list, fn) => { const out = await mapInChunks(list, fn); if (isStalePaySync()) throw SUPERSEDED; return out; };
      if (authStore.shouldSkipFirmSync?.()) return;
      const token = authStore?.getToken?.();
      const user = authStore?.getUser?.();
      const activeBiz = authStore?.getBusinessId?.();
      if (token && (!activeBiz || (user && Array.isArray(user.firmIds) && user.firmIds.length === 0 && String(activeBiz).toUpperCase() !== 'ALL'))) {
        return;
      }
      try {
        const [payInResult, payOutResult] = await Promise.allSettled([
          fetchPagedContent((q) => api.payments.list(q), { direction: 'IN' }),
          fetchPagedContent((q) => api.payments.list(q), { direction: 'OUT' }),
        ]);
        if (isStalePaySync()) return;

        const jwAlreadyFresh = !force && Date.now() - lastJobWorkOutSyncTime < 15000 && lastJobWorkOutSyncTime > 0;
        const jwPromise = jwAlreadyFresh
          ? Promise.resolve(inMemoryJobWorkOut)
          : !force && jobWorkOutSyncInFlight
            ? jobWorkOutSyncInFlight
            : fetchPagedContent((q) => api.jobWorkOut.list(q));

        const [expResult, jwResult] = await Promise.allSettled([
          fetchPagedContent((q) => api.expenses.list(q)),
          jwPromise,
        ]);
        if (isStalePaySync()) return;

        const allPayResults = [payInResult, payOutResult, expResult, jwResult];
        const anyPayFulfilled = allPayResults.some((r) => r.status === 'fulfilled');
        const firstPayRejected = allPayResults.find((r) => r.status === 'rejected');
        if (!anyPayFulfilled && firstPayRejected) {
          lastPaymentsAndExpensesSyncTime = 0;
          return;
        }

        if (payInResult.status === 'fulfilled') {
          const payInRes = payInResult.value;
          const payInList = payInRes?.content || (Array.isArray(payInRes) ? payInRes : []);
          if (Array.isArray(payInList)) {
            const mapped = (await mapFresh(payInList, mapBackendPaymentInToFrontend));
            const seen = new Set();
            inMemoryPaymentsIn = mapped.filter((p, idx) => {
              const key = p.id ? `id:${p.id}` : `idx:${idx}`;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          }
        }

        if (payOutResult.status === 'fulfilled') {
          const payOutRes = payOutResult.value;
          const payOutList = payOutRes?.content || (Array.isArray(payOutRes) ? payOutRes : []);
          if (Array.isArray(payOutList)) {
            const mapped = (await mapFresh(payOutList, mapBackendPaymentOutToFrontend));

            const localPending = inMemoryPaymentsOut.filter(
              (m) => m && m.id && (!String(m.id).includes('-') || typeof m.id === 'number') && !mapped.some((b) => b.receiptNo === m.receiptNo)
            );

            const combined = [...mapped, ...localPending];
            const seen = new Set();
            inMemoryPaymentsOut = combined.filter((p) => {
              const key = p.receiptNo ? `receipt:${String(p.receiptNo).trim().toLowerCase()}` : `id:${p.id}`;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          }
        }

        if (expResult.status === 'fulfilled') {
          const expRes = expResult.value;
          const expList = expRes?.content || (Array.isArray(expRes) ? expRes : []);
          inMemoryExpenses = (await mapFresh(expList, mapBackendExpenseToFrontend));
        }

        if (!jwAlreadyFresh && jwResult.status === 'fulfilled') {
          const jwRes = jwResult.value;
          const jwList = jwRes?.content || (Array.isArray(jwRes) ? jwRes : []);
          if (Array.isArray(jwList) && jwList !== inMemoryJobWorkOut) {
            inMemoryJobWorkOut = (await mapFresh(jwList, mapBackendJobWorkToFrontend));
            lastJobWorkOutSyncTime = Date.now();
          }
        }

        lastPaymentsAndExpensesSyncTime = Date.now();

        emitSalesUpdate('payments', {
          paymentsIn: inMemoryPaymentsIn,
          paymentsOut: inMemoryPaymentsOut,
          expenses: inMemoryExpenses,
          jobWorkOut: inMemoryJobWorkOut,
        });
      } catch (err) {
        if (!isStalePaySync()) {
          lastPaymentsAndExpensesSyncTime = 0;
        }
        if (err === SUPERSEDED) return;
        console.warn('[salesStorage] Failed to sync payments & expenses:', err?.message || err);
      } finally {
        if (!isStalePaySync()) {
          paymentsAndExpensesSyncInFlight = null;
        }
      }
    })();

    return paymentsAndExpensesSyncInFlight;
  },

  // 1. Sale Invoices
  getSaleInvoices: () => deduplicateRecords(filterEntriesForCurrentUser(inMemoryInvoices)),
  getAllSaleInvoices: () => deduplicateRecords(inMemoryInvoices),
  getNextSaleInvoiceNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('sale', 'INV', [...(inMemoryInvoices || []), ...extraItems], ['docNo', 'invoiceNo', 'invoiceNum'], 4, offset);
  },
  getNextSaleInvoiceRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryInvoices || []), ...extraItems], ['docNo', 'invoiceNo', 'invoiceNum'], offset);
  },
  saveSaleInvoice: async (invoice) => {
    if (!invoice) return inMemoryInvoices;
    if (invoice.isNewDocument) return createNewDocument('invoices', invoice);
    invoice = tagRecordWithCurrentUser(invoice);
    const targetId = invoice.originalRecordId || invoice.id;
    const origDoc = invoice.origDocNo || invoice.originalDocNo || invoice.docNo || invoice.invoiceNo;

    const idx = inMemoryInvoices.findIndex((x) => 
      (targetId && x.id && String(x.id) === String(targetId)) ||
      (targetId && x.tempId && String(x.tempId) === String(targetId)) ||
      (targetId && x.originalRecordId && String(x.originalRecordId) === String(targetId)) ||
      (invoice.id && x.id && String(x.id) === String(invoice.id)) ||
      (invoice.id && x.tempId && String(x.tempId) === String(invoice.id)) ||
      (origDoc && x.origDocNo && String(x.origDocNo).toLowerCase() === String(origDoc).toLowerCase()) ||
      (origDoc && x.docNo && String(x.docNo).toLowerCase() === String(origDoc).toLowerCase()) ||
      (origDoc && x.invoiceNo && String(x.invoiceNo).toLowerCase() === String(origDoc).toLowerCase()) ||
      (origDoc && x.invoiceNum && String(x.invoiceNum).toLowerCase() === String(origDoc).toLowerCase()) ||
      (invoice.docNo && x.docNo && String(x.docNo).toLowerCase() === String(invoice.docNo).toLowerCase()) ||
      (invoice.invoiceNo && x.invoiceNo && String(x.invoiceNo).toLowerCase() === String(invoice.invoiceNo).toLowerCase())
    );

    let updatedInvoice;
    if (idx >= 0) {
      const existing = inMemoryInvoices[idx];
      updatedInvoice = {
        ...existing,
        ...invoice,
        id: existing.id || invoice.id,
        tempId: existing.tempId || invoice.tempId || existing.id,
        origDocNo: existing.origDocNo || invoice.origDocNo || existing.docNo || invoice.docNo,
      };
      inMemoryInvoices[idx] = updatedInvoice;
      emitSalesUpdate('invoices', inMemoryInvoices);

      const backendId = (updatedInvoice.id && typeof updatedInvoice.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(updatedInvoice.id))
        ? updatedInvoice.id
        : (existing.id && typeof existing.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(existing.id) ? existing.id : null);

      if (backendId) {
        // A saved invoice is updated on the server or not at all. On a refusal (409: cancelled, e-invoiced, total
        // below paid, stale version, …) or any failure, the optimistic change is undone and the error goes to the
        // caller, which shows it. It must never fall through to creating a second invoice.
        let res;
        try {
          res = await api.sales.updateInvoice(backendId, mapFrontendVoucherToBackend(updatedInvoice));
          if (!res?.id) throw new Error('The server did not confirm the update');
        } catch (e) {
          const undoIdx = inMemoryInvoices.indexOf(updatedInvoice);
          if (undoIdx >= 0) inMemoryInvoices[undoIdx] = existing;
          emitSalesUpdate('invoices', inMemoryInvoices);
          throw e;
        }
        const mapped = mapBackendTransactionToFrontend(res);
        mapped.tempId = updatedInvoice.tempId || targetId;
        mapped.origDocNo = updatedInvoice.origDocNo || updatedInvoice.docNo;
        const curIdx = inMemoryInvoices.findIndex((x) => x.id === mapped.id || (mapped.tempId && x.tempId === mapped.tempId));
        // The row shows what the server saved (total, balance, status, round-off, allowed actions, version).
        if (curIdx >= 0) inMemoryInvoices[curIdx] = { ...inMemoryInvoices[curIdx], ...mapped };
        emitSalesUpdate('invoices', inMemoryInvoices);
        return inMemoryInvoices;
      }

      // Local-only invoice (never reached the server): create it there now.
      {
        try {
          const payload = mapFrontendVoucherToBackend(updatedInvoice);
          const created = await api.sales.createInvoice(payload);
          if (created?.id) {
            const mapped = mapBackendTransactionToFrontend(created);
            mapped.tempId = updatedInvoice.tempId || targetId;
            mapped.origDocNo = updatedInvoice.origDocNo || updatedInvoice.docNo;
            updatedInvoice.id = created.id;
            invoice.id = created.id;
            const curIdx = inMemoryInvoices.findIndex((x) => x.id === mapped.id || (mapped.tempId && x.tempId === mapped.tempId) || (x.docNo && x.docNo === mapped.docNo));
            const targetEntry = {
              ...inMemoryInvoices[curIdx >= 0 ? curIdx : idx],
              ...mapped,
              id: created.id,
              status: updatedInvoice.status || mapped.status,
              party: updatedInvoice.party || mapped.party,
              partyName: updatedInvoice.partyName || updatedInvoice.party || mapped.partyName,
              total: (updatedInvoice.total !== undefined && !isNaN(Number(updatedInvoice.total))) ? Number(updatedInvoice.total) : mapped.total,
              grandTotal: (updatedInvoice.total !== undefined && !isNaN(Number(updatedInvoice.total))) ? Number(updatedInvoice.total) : mapped.total,
              balance: (updatedInvoice.balance !== undefined && !isNaN(Number(updatedInvoice.balance))) ? Number(updatedInvoice.balance) : mapped.balance,
              isRoundOff: Boolean(updatedInvoice.isRoundOff ?? mapped.isRoundOff),
              applyRoundOff: Boolean(updatedInvoice.applyRoundOff || updatedInvoice.isRoundOff || mapped.applyRoundOff),
            };
            if (curIdx >= 0) {
              inMemoryInvoices[curIdx] = targetEntry;
            } else {
              inMemoryInvoices[idx] = targetEntry;
            }
            emitSalesUpdate('invoices', inMemoryInvoices);
          }
        } catch (err) {
          console.warn('[salesStorage] Fallback createInvoice notice:', err?.message || err);
        }
      }
      return inMemoryInvoices;
    }

    const tempId = invoice.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `inv-${Date.now()}`);
    const initTotal = (invoice.total !== undefined && !isNaN(Number(invoice.total))) ? Number(invoice.total) : 0;
    const initBal = (invoice.balance !== undefined && !isNaN(Number(invoice.balance))) ? Number(invoice.balance) : initTotal;
    updatedInvoice = {
      ...invoice,
      id: tempId,
      tempId,
      // Item 10: one save reference per new document, kept across retries, so the server never saves it twice.
      clientRef: invoice.clientRef || newIdempotencyKey(),
      total: initTotal,
      grandTotal: initTotal,
      balance: initBal,
      origDocNo: invoice.docNo,
    };
    inMemoryInvoices = [updatedInvoice, ...inMemoryInvoices];
    emitSalesUpdate('invoices', inMemoryInvoices);

    // Persist to Spring Boot backend if an active firm/business is selected
    if (authStore.getBusinessId?.()) {
      try {
        const payload = mapFrontendVoucherToBackend(updatedInvoice);
        const created = await api.sales.createInvoice(payload);
        if (created?.id) {
          const mapped = mapBackendTransactionToFrontend(created);
          mapped.tempId = tempId;
          mapped.origDocNo = updatedInvoice.origDocNo || updatedInvoice.docNo;
          try {
            invoice.id = created.id;
            if (mapped.docNo) invoice.docNo = mapped.docNo;
          } catch {}
          const findIdx = inMemoryInvoices.findIndex((x) => x.id === tempId || x.id === created.id || x.tempId === tempId);
          const keepTotal = (updatedInvoice.total !== undefined && !isNaN(Number(updatedInvoice.total)))
            ? Number(updatedInvoice.total)
            : mapped.total;
          const keepBal = (updatedInvoice.balance !== undefined && !isNaN(Number(updatedInvoice.balance)))
            ? Number(updatedInvoice.balance)
            : mapped.balance;
          const finalObj = {
            ...mapped,
            status: updatedInvoice.status || mapped.status,
            total: keepTotal,
            grandTotal: keepTotal,
            balance: keepBal,
            roundOff: updatedInvoice.roundOffAmount !== undefined ? Number(updatedInvoice.roundOffAmount) : mapped.roundOff,
            roundOffAmount: updatedInvoice.roundOffAmount !== undefined ? Number(updatedInvoice.roundOffAmount) : mapped.roundOff,
            isRoundOff: Boolean(updatedInvoice.isRoundOff ?? mapped.isRoundOff),
            applyRoundOff: Boolean(updatedInvoice.applyRoundOff || updatedInvoice.isRoundOff || mapped.applyRoundOff),
          };
          if (findIdx >= 0) {
            inMemoryInvoices[findIdx] = finalObj;
          } else {
            inMemoryInvoices = [finalObj, ...inMemoryInvoices];
          }
          emitSalesUpdate('invoices', inMemoryInvoices);
        }
      } catch (e) {
        console.warn('[salesStorage] Backend sale invoice create notice:', e?.message || e);
      }
    }

    return inMemoryInvoices;
  },

  cancelSaleInvoice: (id) => {
    inMemoryInvoices = inMemoryInvoices.map((inv) =>
      String(inv.id) === String(id) ? { ...inv, status: 'Cancelled', balance: 0 } : inv
    );
    emitSalesUpdate('invoices', inMemoryInvoices);
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.sales.cancelInvoice(id).catch((e) => {
        console.warn('[salesStorage] Cancel invoice backend notice:', e?.message || e);
      });
    }
    return inMemoryInvoices;
  },

  deleteSaleInvoice: (id) => {
    const target = inMemoryInvoices.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Sale');
    inMemoryInvoices = inMemoryInvoices.filter((x) => String(x.id) !== String(id));
    const isServerBacked = Boolean(id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id));
    // The server decides the numbers of saved invoices; invoices only in this browser follow the firm's setting.
    if (target && !isServerBacked && settingsStorage.getSetting('autoRenumberAfterDraftDeletion', false) === true) {
      inMemoryInvoices = renumberSubsequentItems(inMemoryInvoices, target, ['docNo', 'invoiceNo', 'invoiceNum']);
    }
    emitSalesUpdate('invoices', inMemoryInvoices);
    if (isServerBacked) {
      api.sales.deleteInvoice(id).catch((e) => {
        console.warn('[salesStorage] Delete invoice backend notice:', e?.message || e);
      });
    }
    return inMemoryInvoices;
  },
  /**
   * Backend-confirmed cancel: the local row only changes AFTER the server accepted the
   * cancellation (which reverses stock and party balance). Returns { ok, error }.
   */
  cancelSaleInvoiceConfirmed: async (id) => {
    const target = inMemoryInvoices.find((x) => String(x.id) === String(id));
    if (!target) return { ok: false, error: 'Invoice not found' };
    if (target.status === 'Cancelled') return { ok: true, alreadyCancelled: true };
    const isServerBacked = Boolean(id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id));
    if (isServerBacked) {
      try {
        await api.sales.cancelInvoice(id);
      } catch (e) {
        return { ok: false, error: e?.message || 'Backend rejected the cancellation' };
      }
      // Show what the server now holds (status, balance, allowed actions) instead of guessing locally.
      inMemoryInvoices = inMemoryInvoices.map((inv) => (String(inv.id) === String(id) ? { ...inv, status: 'Cancelled' } : inv));
      emitSalesUpdate('invoices', inMemoryInvoices);
      try { await salesStorage.syncFromBackend(true); } catch { /* status already updated */ }
      return { ok: true };
    }
    inMemoryInvoices = inMemoryInvoices.map((inv) =>
      String(inv.id) === String(id) ? { ...inv, status: 'Cancelled' } : inv
    );
    emitSalesUpdate('invoices', inMemoryInvoices);
    return { ok: true };
  },

  /**
   * Backend-confirmed delete: the row is removed (and moved to the recycle bin) only after the
   * server accepted it. For server-backed invoices the list is then re-synced so any server-side
   * renumbering is reflected instead of being guessed locally. Returns { ok, error }.
   */
  deleteSaleInvoiceConfirmed: async (id) => {
    const target = inMemoryInvoices.find((x) => String(x.id) === String(id));
    if (!target) return { ok: false, error: 'Invoice not found' };
    const isServerBacked = Boolean(id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id));
    if (isServerBacked) {
      try {
        await api.sales.deleteInvoice(id);
      } catch (e) {
        return { ok: false, error: e?.message || 'Backend rejected the deletion' };
      }
    }
    moveItemToRecycleBin(target, 'Sale');
    inMemoryInvoices = inMemoryInvoices.filter((x) => String(x.id) !== String(id));
    if (!isServerBacked && settingsStorage.getSetting('autoRenumberAfterDraftDeletion', false) === true) {
      inMemoryInvoices = renumberSubsequentItems(inMemoryInvoices, target, ['docNo', 'invoiceNo', 'invoiceNum']);
    }
    emitSalesUpdate('invoices', inMemoryInvoices);
    if (isServerBacked) {
      try { await salesStorage.syncFromBackend(true); } catch { /* list already updated locally */ }
    }
    return { ok: true };
  },

  setSaleInvoices: (invoices) => {
    inMemoryInvoices = invoices;
    emitSalesUpdate('invoices', inMemoryInvoices);
    return invoices;
  },
  saveSaleInvoices: (invoices) => {
    inMemoryInvoices = Array.isArray(invoices) ? deduplicateRecords(invoices) : [];
    emitSalesUpdate('invoices', inMemoryInvoices);
    return inMemoryInvoices;
  },

  // 2. Estimates
  getEstimates: () => deduplicateRecords(filterEntriesForCurrentUser(inMemoryEstimates)),
  getAllEstimates: () => deduplicateRecords(inMemoryEstimates),
  saveEstimate: async (est) => {
    if (!est) return inMemoryEstimates;
    if (est.isNewDocument) return createNewDocument('estimates', est);
    est = tagRecordWithCurrentUser(est);
    const targetId = est.id ? String(est.id).trim() : null;
    const targetDocNo = getDocumentNumber(est).toLowerCase();
    const idx = inMemoryEstimates.findIndex((x) => 
      (x.id && targetId && String(x.id).trim() === targetId) ||
      (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo)
    );
    let updated;
    if (idx >= 0) {
      updated = { ...inMemoryEstimates[idx], ...est };
      inMemoryEstimates[idx] = updated;
      inMemoryEstimates = deduplicateRecords(inMemoryEstimates);
      emitSalesUpdate('estimates', inMemoryEstimates);
      let savedToBackend = false;
      if (updated.id && typeof updated.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(updated.id)) {
        try {
          const res = await api.sales.updateEstimate(updated.id, mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            savedToBackend = true;
            const mapped = mapBackendTransactionToFrontend(res);
            const curIdx = inMemoryEstimates.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemoryEstimates[curIdx] = mapped;
            inMemoryEstimates = deduplicateRecords(inMemoryEstimates);
            emitSalesUpdate('estimates', inMemoryEstimates);
          }
        } catch (e) {
          console.warn('[salesStorage] Failed to update estimate in backend:', e?.message || e);
        }
      }
      if (!savedToBackend) {
        try {
          const res = await api.sales.createEstimate(mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            const mapped = mapBackendTransactionToFrontend(res);
            updated.id = res.id;
            est.id = res.id;
            const curIdx = inMemoryEstimates.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemoryEstimates[curIdx] = mapped;
            else inMemoryEstimates[idx] = mapped;
            inMemoryEstimates = deduplicateRecords(inMemoryEstimates);
            emitSalesUpdate('estimates', inMemoryEstimates);
          }
        } catch (err) {
          console.warn('[salesStorage] Fallback create estimate notice:', err?.message || err);
        }
      }
      return inMemoryEstimates;
    }

    const tempId = est.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `est-${Date.now()}`);
    updated = { ...est, id: tempId };
    inMemoryEstimates = deduplicateRecords([updated, ...inMemoryEstimates]);
    emitSalesUpdate('estimates', inMemoryEstimates);

    try {
      const res = await api.sales.createEstimate(mapFrontendVoucherToBackend(updated));
      if (res?.id) {
        const mapped = mapBackendTransactionToFrontend(res);
        const curIdx = inMemoryEstimates.findIndex((x) => x.id === tempId || x.id === res.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
        if (curIdx >= 0) inMemoryEstimates[curIdx] = mapped;
        else inMemoryEstimates = [mapped, ...inMemoryEstimates];
        inMemoryEstimates = deduplicateRecords(inMemoryEstimates);
        emitSalesUpdate('estimates', inMemoryEstimates);
      }
    } catch (e) {
      console.warn('[salesStorage] Failed to create estimate in backend:', e?.message || e);
    }
    return inMemoryEstimates;
  },
  deleteEstimate: (id) => {
    const target = inMemoryEstimates.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Estimate');
    inMemoryEstimates = inMemoryEstimates.filter((x) => String(x.id) !== String(id));
    if (target) {
      inMemoryEstimates = renumberSubsequentItems(inMemoryEstimates, target, ['refNo', 'estimateNumber', 'docNo']);
    }
    emitSalesUpdate('estimates', inMemoryEstimates);
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.sales.deleteEstimate(id).catch((e) => {
        console.warn('[salesStorage] Delete estimate backend notice:', e?.message || e);
      });
    }
    return inMemoryEstimates;
  },
  setEstimates: (estimates) => {
    inMemoryEstimates = estimates;
    emitSalesUpdate('estimates', inMemoryEstimates);
    return estimates;
  },
  markEstimateConverted: async (id) => {
    inMemoryEstimates = inMemoryEstimates.map((e) => (String(e.id) === String(id) ? { ...e, status: 'Converted' } : e));
    emitSalesUpdate('estimates', inMemoryEstimates);
    // The server marked it converted when the invoice / bill was saved with it as conversionSourceId. (Calling the
    // convert endpoint here made a second invoice / bill from the same document.)
    return inMemoryEstimates;
  },
  getNextEstimateNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('estimate', 'EST', [...(inMemoryEstimates || []), ...extraItems], ['refNo', 'estimateNumber', 'docNo'], 3, offset);
  },
  getNextEstimateRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryEstimates || []), ...extraItems], ['refNo', 'estimateNumber', 'docNo'], offset);
  },

  // 3. Proformas
  getProformas: () => deduplicateRecords(filterEntriesForCurrentUser(inMemoryProformas)),
  getAllProformas: () => deduplicateRecords(inMemoryProformas),
  saveProforma: async (prof) => {
    if (!prof) return inMemoryProformas;
    if (prof.isNewDocument) return createNewDocument('proformas', prof);
    prof = tagRecordWithCurrentUser(prof);
    const targetId = prof.id ? String(prof.id).trim() : null;
    const targetDocNo = getDocumentNumber(prof).toLowerCase();
    const idx = inMemoryProformas.findIndex((x) => 
      (targetId && x.id && String(x.id).trim() === targetId) ||
      (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo)
    );
    let updated;
    if (idx >= 0) {
      updated = { ...inMemoryProformas[idx], ...prof };
      inMemoryProformas[idx] = updated;
      inMemoryProformas = deduplicateRecords(inMemoryProformas);
      emitSalesUpdate('proformas', inMemoryProformas);
      let savedToBackend = false;
      if (updated.id && typeof updated.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(updated.id)) {
        try {
          const res = await api.sales.updateProforma(updated.id, mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            savedToBackend = true;
            const mapped = mapBackendTransactionToFrontend(res);
            const curIdx = inMemoryProformas.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemoryProformas[curIdx] = mapped;
            inMemoryProformas = deduplicateRecords(inMemoryProformas);
            emitSalesUpdate('proformas', inMemoryProformas);
          }
        } catch (e) {
          console.warn('[salesStorage] Failed to update proforma in backend:', e?.message || e);
        }
      }
      if (!savedToBackend) {
        try {
          const res = await api.sales.createProforma(mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            const mapped = mapBackendTransactionToFrontend(res);
            updated.id = res.id;
            prof.id = res.id;
            const curIdx = inMemoryProformas.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemoryProformas[curIdx] = mapped;
            else inMemoryProformas[idx] = mapped;
            inMemoryProformas = deduplicateRecords(inMemoryProformas);
            emitSalesUpdate('proformas', inMemoryProformas);
          }
        } catch (err) {
          console.warn('[salesStorage] Fallback create proforma notice:', err?.message || err);
        }
      }
      return inMemoryProformas;
    }

    const tempId = prof.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `prof-${Date.now()}`);
    updated = { ...prof, id: tempId };
    inMemoryProformas = deduplicateRecords([updated, ...inMemoryProformas]);
    emitSalesUpdate('proformas', inMemoryProformas);

    try {
      const res = await api.sales.createProforma(mapFrontendVoucherToBackend(updated));
      if (res?.id) {
        const mapped = mapBackendTransactionToFrontend(res);
        const curIdx = inMemoryProformas.findIndex((x) => x.id === tempId || x.id === res.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
        if (curIdx >= 0) inMemoryProformas[curIdx] = mapped;
        else inMemoryProformas = [mapped, ...inMemoryProformas];
        inMemoryProformas = deduplicateRecords(inMemoryProformas);
        emitSalesUpdate('proformas', inMemoryProformas);
      }
    } catch (e) {
      console.warn('[salesStorage] Failed to create proforma in backend:', e?.message || e);
    }
    return inMemoryProformas;
  },
  deleteProforma: (id) => {
    const target = inMemoryProformas.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Proforma');
    inMemoryProformas = inMemoryProformas.filter((x) => String(x.id) !== String(id));
    emitSalesUpdate('proformas', inMemoryProformas);
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.sales.deleteProforma(id).catch((e) => {
        console.warn('[salesStorage] Delete proforma backend notice:', e?.message || e);
      });
    }
    return inMemoryProformas;
  },
  setProformas: (proformas) => {
    inMemoryProformas = proformas;
    emitSalesUpdate('proformas', inMemoryProformas);
    return proformas;
  },
  markProformaConverted: (id) => {
    inMemoryProformas = inMemoryProformas.map((p) => (String(p.id) === String(id) ? { ...p, status: 'Converted' } : p));
    emitSalesUpdate('proformas', inMemoryProformas);
    return inMemoryProformas;
  },
  getNextProformaNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('proformaInvoice', 'PI', [...(inMemoryProformas || []), ...extraItems], ['proformaNo', 'docNo', 'refNo', 'invoiceNumber'], 3, offset);
  },
  getNextProformaRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryProformas || []), ...extraItems], ['proformaNo', 'docNo', 'refNo', 'invoiceNumber'], offset);
  },

  // 4. Payments In
  getPaymentsIn: () => {
    if (!Array.isArray(inMemoryPaymentsIn)) return [];
    const scoped = filterEntriesForCurrentUser(inMemoryPaymentsIn);
    const seenIds = new Set();
    return scoped.filter((p) => {
      if (!p) return false;
      const idKey = String(p.id || p.tempId || '');
      if (idKey && seenIds.has(idKey)) return false;
      if (idKey) seenIds.add(idKey);
      return true;
    });
  },
  getNextPaymentInNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('paymentIn', 'RCPT', [...(inMemoryPaymentsIn || []), ...extraItems], ['receiptNo', 'docNo', 'refNo'], 3, offset);
  },
  getNextPaymentInRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryPaymentsIn || []), ...extraItems], ['receiptNo', 'docNo', 'refNo'], offset);
  },
  savePaymentIn: (pay) => {
    const taggedPay = tagRecordWithCurrentUser(pay);
    const newPay = { ...taggedPay, id: taggedPay.id || crypto.randomUUID?.() || Date.now() };
    const normReceipt = newPay.receiptNo ? String(newPay.receiptNo).trim().toLowerCase() : '';
    const existingIdx = inMemoryPaymentsIn.findIndex(
      (p) =>
        (p.id && newPay.id && String(p.id) === String(newPay.id)) ||
        (newPay.tempId && p.id && String(p.id) === String(newPay.tempId)) ||
        (normReceipt && p.receiptNo && String(p.receiptNo).trim().toLowerCase() === normReceipt)
    );
    if (existingIdx >= 0) {
      inMemoryPaymentsIn = inMemoryPaymentsIn.map((p, idx) => (idx === existingIdx ? { ...p, ...newPay } : p));
    } else {
      inMemoryPaymentsIn = [newPay, ...inMemoryPaymentsIn];
    }
    // Clean up duplicates by id or receiptNo
    const seenReceipts = new Set();
    const seenIds = new Set();
    inMemoryPaymentsIn = inMemoryPaymentsIn.filter((p) => {
      const idKey = String(p.id);
      const receiptKey = p.receiptNo ? String(p.receiptNo).trim().toLowerCase() : '';
      if (seenIds.has(idKey)) return false;
      if (receiptKey && seenReceipts.has(receiptKey)) return false;
      seenIds.add(idKey);
      if (receiptKey) seenReceipts.add(receiptKey);
      return true;
    });
    emitSalesUpdate('paymentsIn', inMemoryPaymentsIn);
    return inMemoryPaymentsIn;
  },
  deletePaymentIn: (id) => {
    const target = inMemoryPaymentsIn.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Payment In');
    inMemoryPaymentsIn = inMemoryPaymentsIn.filter((p) => String(p.id) !== String(id));
    if (target) {
      inMemoryPaymentsIn = renumberSubsequentItems(inMemoryPaymentsIn, target, ['receiptNo', 'docNo', 'refNo']);
    }
    emitSalesUpdate('paymentsIn', inMemoryPaymentsIn);
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.payments.delete(id).catch((e) => {
        console.warn('[salesStorage] Delete payment in backend notice:', e?.message || e);
      });
    }
    return inMemoryPaymentsIn;
  },
  setPaymentsIn: (pays) => {
    inMemoryPaymentsIn = Array.isArray(pays) ? pays : [];
    emitSalesUpdate('paymentsIn', inMemoryPaymentsIn);
    return inMemoryPaymentsIn;
  },

  // 5. Sale Orders
  getSaleOrders: () => deduplicateRecords(filterEntriesForCurrentUser(inMemorySaleOrders)),
  getAllSaleOrders: () => deduplicateRecords(inMemorySaleOrders),
  getNextSaleOrderNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('saleOrder', 'SO', [...(inMemorySaleOrders || []), ...extraItems], ['orderNo', 'docNo', 'number', 'orderDocNo'], 3, offset);
  },
  getNextSaleOrderRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemorySaleOrders || []), ...extraItems], ['orderNo', 'docNo', 'number', 'orderDocNo'], offset);
  },
  saveSaleOrder: async (order) => {
    if (order.isNewDocument) return createNewDocument('saleOrders', order);
    order = tagRecordWithCurrentUser(order);
    const targetId = order.id ? String(order.id).trim() : null;
    const targetDocNo = getDocumentNumber(order).toLowerCase();
    const idx = inMemorySaleOrders.findIndex((x) => 
      (targetId && x.id && String(x.id).trim() === targetId) ||
      (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo)
    );
    let updated;
    if (idx >= 0) {
      updated = { ...inMemorySaleOrders[idx], ...order };
      inMemorySaleOrders[idx] = updated;
      inMemorySaleOrders = deduplicateRecords(inMemorySaleOrders);
      emitSalesUpdate('saleOrders', inMemorySaleOrders);
      let savedToBackend = false;
      if (updated.id && typeof updated.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(updated.id)) {
        try {
          const res = await api.sales.updateOrder(updated.id, mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            savedToBackend = true;
            const mapped = mapBackendTransactionToFrontend(res);
            const curIdx = inMemorySaleOrders.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemorySaleOrders[curIdx] = mapped;
            inMemorySaleOrders = deduplicateRecords(inMemorySaleOrders);
            emitSalesUpdate('saleOrders', inMemorySaleOrders);
          }
        } catch (e) {
          console.warn('[salesStorage] Failed to update order in backend:', e?.message || e);
        }
      }
      if (!savedToBackend) {
        try {
          const res = await api.sales.createOrder(mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            const mapped = mapBackendTransactionToFrontend(res);
            updated.id = res.id;
            order.id = res.id;
            const curIdx = inMemorySaleOrders.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemorySaleOrders[curIdx] = mapped;
            else inMemorySaleOrders[idx] = mapped;
            inMemorySaleOrders = deduplicateRecords(inMemorySaleOrders);
            emitSalesUpdate('saleOrders', inMemorySaleOrders);
          }
        } catch (err) {
          console.warn('[salesStorage] Fallback create sale order notice:', err?.message || err);
        }
      }
      return inMemorySaleOrders;
    }

    const tempId = order.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `so-${Date.now()}`);
    updated = { ...order, id: tempId };
    inMemorySaleOrders = deduplicateRecords([updated, ...inMemorySaleOrders]);
    emitSalesUpdate('saleOrders', inMemorySaleOrders);

    try {
      const res = await api.sales.createOrder(mapFrontendVoucherToBackend(updated));
      if (res?.id) {
        const mapped = mapBackendTransactionToFrontend(res);
        const curIdx = inMemorySaleOrders.findIndex((x) => x.id === tempId || x.id === res.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
        if (curIdx >= 0) inMemorySaleOrders[curIdx] = mapped;
        else inMemorySaleOrders = [mapped, ...inMemorySaleOrders];
        inMemorySaleOrders = deduplicateRecords(inMemorySaleOrders);
        emitSalesUpdate('saleOrders', inMemorySaleOrders);
      }
    } catch (e) {
      console.warn('[salesStorage] Failed to create order in backend:', e?.message || e);
    }
    return inMemorySaleOrders;
  },
  deleteSaleOrder: (id) => {
    const target = inMemorySaleOrders.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Sale Order');
    inMemorySaleOrders = inMemorySaleOrders.filter((x) => String(x.id) !== String(id));
    if (target) {
      inMemorySaleOrders = renumberSubsequentItems(inMemorySaleOrders, target, ['orderNo', 'docNo', 'number', 'orderDocNo']);
    }
    emitSalesUpdate('saleOrders', inMemorySaleOrders);
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.sales.deleteOrder(id).catch((e) => {
        console.warn('[salesStorage] Delete sale order backend notice:', e?.message || e);
      });
    }
    return inMemorySaleOrders;
  },
  setSaleOrders: (orders) => {
    inMemorySaleOrders = orders;
    emitSalesUpdate('saleOrders', inMemorySaleOrders);
    return orders;
  },
  markSaleOrderConverted: async (id) => {
    inMemorySaleOrders = inMemorySaleOrders.map((o) => (String(o.id) === String(id) ? { ...o, status: 'Converted' } : o));
    emitSalesUpdate('saleOrders', inMemorySaleOrders);
    // The server marked it converted when the invoice / bill was saved with it as conversionSourceId. (Calling the
    // convert endpoint here made a second invoice / bill from the same document.)
    return inMemorySaleOrders;
  },

  // 6. Delivery Challans
  getDeliveryChallans: () => deduplicateRecords(filterEntriesForCurrentUser(inMemoryDeliveryChallans)),
  getAllDeliveryChallans: () => deduplicateRecords(inMemoryDeliveryChallans),
  getNextDeliveryChallanNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('deliveryChallan', 'DC', [...(inMemoryDeliveryChallans || []), ...extraItems], ['challanNo', 'docNo', 'number', 'challanDocNo'], 4, offset);
  },
  getNextDeliveryChallanRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryDeliveryChallans || []), ...extraItems], ['challanNo', 'docNo', 'number', 'challanDocNo'], offset);
  },
  saveDeliveryChallan: async (dc) => {
    if (dc.isNewDocument) return createNewDocument('deliveryChallans', dc);
    dc = tagRecordWithCurrentUser(dc);
    const targetDocNo = getDocumentNumber(dc).toLowerCase();
    const targetId =
      (isUUID(dc.originalRecordId) ? dc.originalRecordId : null) ||
      (isUUID(dc.id) ? dc.id : null) ||
      (dc.originalRecordId && inMemoryDeliveryChallans.some((x) => String(x.id) === String(dc.originalRecordId)) ? dc.originalRecordId : null) ||
      (dc.id && inMemoryDeliveryChallans.some((x) => String(x.id) === String(dc.id)) ? dc.id : null) ||
      (targetDocNo && inMemoryDeliveryChallans.some((x) => getDocumentNumber(x).toLowerCase() === targetDocNo) ? inMemoryDeliveryChallans.find((x) => getDocumentNumber(x).toLowerCase() === targetDocNo)?.id : null);

    const isEdit = Boolean(targetId);

    let updated;
    if (isEdit) {
      const idx = inMemoryDeliveryChallans.findIndex((x) => String(x.id) === String(targetId));
      const existing = idx >= 0 ? inMemoryDeliveryChallans[idx] : {};
      updated = { ...existing, ...dc, id: targetId };
      if (idx >= 0) inMemoryDeliveryChallans[idx] = updated;
      else inMemoryDeliveryChallans = [updated, ...inMemoryDeliveryChallans];

      inMemoryDeliveryChallans = deduplicateRecords(inMemoryDeliveryChallans);
      emitSalesUpdate('deliveryChallans', inMemoryDeliveryChallans);

      let savedToBackend = false;
      if (isUUID(targetId)) {
        try {
          const res = await api.sales.updateChallan(targetId, mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            savedToBackend = true;
            const mapped = mapBackendTransactionToFrontend(res);
            const curIdx = inMemoryDeliveryChallans.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemoryDeliveryChallans[curIdx] = mapped;
            inMemoryDeliveryChallans = deduplicateRecords(inMemoryDeliveryChallans);
            emitSalesUpdate('deliveryChallans', inMemoryDeliveryChallans);
            return mapped;
          }
        } catch (e) {
          console.warn('[salesStorage] Failed to update delivery challan in backend:', e?.message || e);
        }
      }
      if (!savedToBackend) {
        try {
          const res = await api.sales.createChallan(mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            const mapped = mapBackendTransactionToFrontend(res);
            updated.id = res.id;
            dc.id = res.id;
            const curIdx = inMemoryDeliveryChallans.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemoryDeliveryChallans[curIdx] = mapped;
            else inMemoryDeliveryChallans = [mapped, ...inMemoryDeliveryChallans];
            inMemoryDeliveryChallans = deduplicateRecords(inMemoryDeliveryChallans);
            emitSalesUpdate('deliveryChallans', inMemoryDeliveryChallans);
            return mapped;
          }
        } catch (err) {
          console.warn('[salesStorage] Fallback create challan notice:', err?.message || err);
        }
      }
      return updated;
    }

    // New Delivery Challan Creation
    const tempId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `dc-${Date.now()}`;
    updated = { ...dc, id: tempId };
    inMemoryDeliveryChallans = deduplicateRecords([updated, ...inMemoryDeliveryChallans]);
    emitSalesUpdate('deliveryChallans', inMemoryDeliveryChallans);

    try {
      const res = await api.sales.createChallan(mapFrontendVoucherToBackend(updated));
      if (res?.id) {
        const mapped = mapBackendTransactionToFrontend(res);
        const curIdx = inMemoryDeliveryChallans.findIndex((x) => x.id === tempId || x.id === res.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
        if (curIdx >= 0) inMemoryDeliveryChallans[curIdx] = mapped;
        else inMemoryDeliveryChallans = [mapped, ...inMemoryDeliveryChallans];
        inMemoryDeliveryChallans = deduplicateRecords(inMemoryDeliveryChallans);
        emitSalesUpdate('deliveryChallans', inMemoryDeliveryChallans);
        return mapped;
      }
    } catch (e) {
      console.warn('[salesStorage] Failed to create delivery challan in backend:', e?.message || e);
    }
    return updated;
  },
  deleteDeliveryChallan: async (id) => {
    const target = inMemoryDeliveryChallans.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Delivery Challan');
    inMemoryDeliveryChallans = inMemoryDeliveryChallans.filter((x) => String(x.id) !== String(id));
    if (target) {
      inMemoryDeliveryChallans = renumberSubsequentItems(inMemoryDeliveryChallans, target, ['challanNo', 'docNo', 'number']);
    }
    emitSalesUpdate('deliveryChallans', inMemoryDeliveryChallans);
    if (id && isUUID(id)) {
      try {
        await api.sales.deleteChallan(id);
      } catch (e) {
        console.warn('[salesStorage] Delete challan backend notice:', e?.message || e);
      }
    }
    return inMemoryDeliveryChallans;
  },
  setDeliveryChallans: (challans) => {
    inMemoryDeliveryChallans = Array.isArray(challans) ? challans : [];
    emitSalesUpdate('deliveryChallans', inMemoryDeliveryChallans);
    return inMemoryDeliveryChallans;
  },
  markDeliveryChallanConverted: async (id) => {
    inMemoryDeliveryChallans = inMemoryDeliveryChallans.map((c) => (String(c.id) === String(id) ? { ...c, status: 'Converted' } : c));
    emitSalesUpdate('deliveryChallans', inMemoryDeliveryChallans);
    // The server marked it converted when the invoice / bill was saved with it as conversionSourceId. (Calling the
    // convert endpoint here made a second invoice / bill from the same document.)
    return inMemoryDeliveryChallans;
  },

  // 7. Sale Returns
  getSaleReturns: () => deduplicateRecords(filterEntriesForCurrentUser(inMemorySaleReturns)),
  getAllSaleReturns: () => deduplicateRecords(inMemorySaleReturns),
  getNextSaleReturnNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('creditNote', 'CN', [...(inMemorySaleReturns || []), ...extraItems], ['returnNo', 'refNo', 'docNo', 'creditNoteNo'], 3, offset);
  },
  getNextCreditNoteNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('creditNote', 'CN', [...(inMemorySaleReturns || []), ...extraItems], ['returnNo', 'refNo', 'docNo', 'creditNoteNo'], 3, offset);
  },
  getNextCreditNoteRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemorySaleReturns || []), ...extraItems], ['returnNo', 'refNo', 'docNo', 'creditNoteNo'], offset);
  },
  getNextSaleReturnRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemorySaleReturns || []), ...extraItems], ['returnNo', 'refNo', 'docNo', 'creditNoteNo'], offset);
  },
  saveSaleReturn: async (ret) => {
    if (ret.isNewDocument) return createNewDocument('saleReturns', ret);
    ret = tagRecordWithCurrentUser(ret);
    const targetId = ret.id ? String(ret.id).trim() : null;
    const targetDocNo = getDocumentNumber(ret).toLowerCase();
    const idx = inMemorySaleReturns.findIndex((x) => 
      (targetId && x.id && String(x.id).trim() === targetId) ||
      (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo)
    );
    let updated;
    if (idx >= 0) {
      updated = { ...inMemorySaleReturns[idx], ...ret };
      inMemorySaleReturns[idx] = updated;
      inMemorySaleReturns = deduplicateRecords(inMemorySaleReturns);
      emitSalesUpdate('saleReturns', inMemorySaleReturns);
      let savedToBackend = false;
      if (updated.id && typeof updated.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(updated.id)) {
        try {
          const res = await api.sales.updateReturn(updated.id, mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            savedToBackend = true;
            const mapped = mapBackendTransactionToFrontend(res);
            const curIdx = inMemorySaleReturns.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemorySaleReturns[curIdx] = mapped;
            inMemorySaleReturns = deduplicateRecords(inMemorySaleReturns);
            emitSalesUpdate('saleReturns', inMemorySaleReturns);
          }
        } catch (e) {
          console.warn('[salesStorage] Failed to update return in backend:', e?.message || e);
        }
      }
      if (!savedToBackend) {
        try {
          const res = await api.sales.createReturn(mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            const mapped = mapBackendTransactionToFrontend(res);
            updated.id = res.id;
            ret.id = res.id;
            const curIdx = inMemorySaleReturns.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemorySaleReturns[curIdx] = mapped;
            else inMemorySaleReturns[idx] = mapped;
            inMemorySaleReturns = deduplicateRecords(inMemorySaleReturns);
            emitSalesUpdate('saleReturns', inMemorySaleReturns);
          }
        } catch (err) {
          console.warn('[salesStorage] Fallback create sale return notice:', err?.message || err);
        }
      }
      return inMemorySaleReturns;
    }

    const tempId = ret.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sr-${Date.now()}`);
    updated = { ...ret, id: tempId };
    inMemorySaleReturns = deduplicateRecords([updated, ...inMemorySaleReturns]);
    emitSalesUpdate('saleReturns', inMemorySaleReturns);

    try {
      const res = await api.sales.createReturn(mapFrontendVoucherToBackend(updated));
      if (res?.id) {
        const mapped = mapBackendTransactionToFrontend(res);
        const curIdx = inMemorySaleReturns.findIndex((x) => x.id === tempId || x.id === res.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
        if (curIdx >= 0) inMemorySaleReturns[curIdx] = mapped;
        else inMemorySaleReturns = [mapped, ...inMemorySaleReturns];
        inMemorySaleReturns = deduplicateRecords(inMemorySaleReturns);
        emitSalesUpdate('saleReturns', inMemorySaleReturns);
      }
    } catch (e) {
      console.warn('[salesStorage] Failed to create return in backend:', e?.message || e);
    }
    return inMemorySaleReturns;
  },
  deleteSaleReturn: (id) => {
    const target = inMemorySaleReturns.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Sale Return');
    inMemorySaleReturns = inMemorySaleReturns.filter((x) => String(x.id) !== String(id));
    if (target) {
      inMemorySaleReturns = renumberSubsequentItems(inMemorySaleReturns, target, ['returnNo', 'refNo', 'docNo', 'creditNoteNo']);
    }
    emitSalesUpdate('saleReturns', inMemorySaleReturns);
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.sales.deleteReturn(id).catch((e) => {
        console.warn('[salesStorage] Delete return backend notice:', e?.message || e);
      });
    }
    return inMemorySaleReturns;
  },
  setSaleReturns: (rets) => {
    inMemorySaleReturns = rets;
    emitSalesUpdate('saleReturns', inMemorySaleReturns);
    return rets;
  },

  // 8. Job Work Out (Database Persisted - Zero Browser Storage)
  getJobWorkOuts: () => inMemoryJobWorkOut,
  getJobWorkOut: () => inMemoryJobWorkOut,
  getNextJobWorkOutNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('jobWorkOut', 'JOB', [...(inMemoryJobWorkOut || []), ...extraItems], ['jobNo', 'docNo', 'number', 'id'], 3, offset);
  },
  getNextJobWorkOutRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryJobWorkOut || []), ...extraItems], ['jobNo', 'docNo', 'number', 'id'], offset);
  },

  fetchJobWorkOuts: async () => {
    try {
      const list = await fetchAllPages((q) => api.jobWorkOut.list(q));
      if (Array.isArray(list)) {
        inMemoryJobWorkOut = list.map((j) => ({
          ...j,
          totalCost: Number(j.totalCost ?? j.grandTotalCost ?? j.total ?? 0),
          grandTotalCost: Number(j.grandTotalCost ?? j.totalCost ?? j.total ?? 0),
          total: Number(j.total ?? j.grandTotalCost ?? j.totalCost ?? 0),
        }));
        emitSalesUpdate('jobWorkOut', inMemoryJobWorkOut);
      }
      return inMemoryJobWorkOut;
    } catch (e) {
      console.warn('[salesStorage] Failed to fetch job work outs from database:', e?.message || e);
      return inMemoryJobWorkOut;
    }
  },

  saveJobWorkOut: (jw) => {
    if (!jw) return inMemoryJobWorkOut;
    const isExistingUuid = jw.id && typeof jw.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(jw.id);
    const totalCost = Number(jw.totalCost ?? jw.grandTotalCost ?? jw.total ?? 0);

    const payload = {
      jobNo: jw.jobNo,
      partyId: jw.partyId,
      partyName: (jw.partyName || '').trim() || 'Cash Party',
      billingName: jw.billingName,
      phoneNo: jw.phoneNo,
      godown: jw.godown || 'Main Godown',
      invoiceDate: jw.invoiceDate,
      deliveryDate: jw.deliveryDate,
      finishedGood: jw.finishedGood,
      finishedQty: jw.finishedQty,
      finishedUnit: jw.finishedUnit,
      rawMaterials: jw.rawMaterials || [],
      additionalCosts: jw.additionalCosts || [],
      totalRawMaterialCost: Number(jw.totalRawMaterialCost || 0),
      totalAdditionalCost: Number(jw.totalAdditionalCost || 0),
      totalCost,
      grandTotalCost: totalCost,
      total: totalCost,
      status: jw.status || 'In Progress',
      description: jw.description,
      imageName: jw.imageName,
      docName: jw.docName,
    };

    // Optimistically update in-memory state
    const optimisticId = jw.id || (Math.max(0, ...inMemoryJobWorkOut.map((x) => Number(x.id) || 0)) + 1);
    const optimisticItem = {
      ...payload,
      id: optimisticId,
      jobNo: jw.jobNo || `JOB-${String(optimisticId).padStart(3, '0')}`,
      createdAt: jw.createdAt || new Date().toLocaleDateString('en-GB'),
      updatedAt: new Date().toLocaleDateString('en-GB'),
    };

    const existingIdx = inMemoryJobWorkOut.findIndex((x) => String(x.id) === String(jw.id));
    if (existingIdx >= 0) {
      inMemoryJobWorkOut = inMemoryJobWorkOut.map((x, idx) => (idx === existingIdx ? { ...x, ...optimisticItem } : x));
    } else {
      inMemoryJobWorkOut = [optimisticItem, ...inMemoryJobWorkOut];
    }
    emitSalesUpdate('jobWorkOut', inMemoryJobWorkOut);

    // Persist to PostgreSQL database via Spring Boot backend API asynchronously
    const syncToDb = async () => {
      try {
        let savedDbRecord;
        if (isExistingUuid) {
          savedDbRecord = await api.jobWorkOut.update(jw.id, payload);
        } else {
          savedDbRecord = await api.jobWorkOut.create(payload);
        }

        if (savedDbRecord && savedDbRecord.id) {
          const normalized = {
            ...savedDbRecord,
            totalCost: Number(savedDbRecord.totalCost ?? savedDbRecord.grandTotalCost ?? savedDbRecord.total ?? 0),
            grandTotalCost: Number(savedDbRecord.grandTotalCost ?? savedDbRecord.totalCost ?? savedDbRecord.total ?? 0),
            total: Number(savedDbRecord.total ?? savedDbRecord.grandTotalCost ?? savedDbRecord.totalCost ?? 0),
          };
          inMemoryJobWorkOut = inMemoryJobWorkOut.map((x) =>
            (String(x.id) === String(optimisticId) || String(x.id) === String(savedDbRecord.id)) ? normalized : x
          );
          emitSalesUpdate('jobWorkOut', inMemoryJobWorkOut);
        }
      } catch (err) {
        console.warn('[salesStorage] Failed to save job work out to database:', err?.message || err);
      }
    };
    syncToDb();

    return inMemoryJobWorkOut;
  },

  deleteJobWorkOut: (id) => {
    const target = inMemoryJobWorkOut.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Job Work Out');
    inMemoryJobWorkOut = inMemoryJobWorkOut.filter((x) => String(x.id) !== String(id));
    emitSalesUpdate('jobWorkOut', inMemoryJobWorkOut);

    // Delete from PostgreSQL database via Spring Boot backend
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.jobWorkOut.delete(id).catch((e) => {
        console.warn('[salesStorage] Delete job work out from database notice:', e?.message || e);
      });
    }
    return inMemoryJobWorkOut;
  },

  restoreJobWorkOut: async (id) => {
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      try {
        const restored = await api.jobWorkOut.restore(id);
        if (restored) {
          inMemoryJobWorkOut = [restored, ...inMemoryJobWorkOut.filter((x) => String(x.id) !== String(id))];
          emitSalesUpdate('jobWorkOut', inMemoryJobWorkOut);
        }
      } catch (e) {
        console.warn('[salesStorage] Restore job work out notice:', e?.message || e);
      }
    }
    return inMemoryJobWorkOut;
  },

  setJobWorkOut: (jws) => {
    inMemoryJobWorkOut = Array.isArray(jws) ? jws : [];
    emitSalesUpdate('jobWorkOut', inMemoryJobWorkOut);
    return inMemoryJobWorkOut;
  },
  setJobWorkOuts: (jws) => {
    inMemoryJobWorkOut = Array.isArray(jws) ? jws : [];
    emitSalesUpdate('jobWorkOut', inMemoryJobWorkOut);
    return inMemoryJobWorkOut;
  },

  // 9. Purchase Bills
  getPurchaseBills: () => deduplicateRecords(filterEntriesForCurrentUser(inMemoryPurchaseBills)),
  getAllPurchaseBills: () => deduplicateRecords(inMemoryPurchaseBills),
  getNextPurchaseBillNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('purchaseBill', 'PUR', [...(inMemoryPurchaseBills || []), ...extraItems], ['billNumber', 'billNo', 'docNo'], 4, offset);
  },
  getNextPurchaseBillRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryPurchaseBills || []), ...extraItems], ['billNumber', 'billNo', 'docNo'], offset);
  },
  savePurchaseBill: async (bill) => {
    if (!bill) return inMemoryPurchaseBills;
    if (bill.isNewDocument) return createNewDocument('purchaseBills', bill);
    bill = tagRecordWithCurrentUser(bill);
    const targetId = bill.id ? String(bill.id).trim() : null;
    const targetDocNo = getDocumentNumber(bill).toLowerCase();
    const idx = inMemoryPurchaseBills.findIndex((x) => 
      (targetId && x.id && String(x.id).trim() === targetId) ||
      (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo)
    );

    let updatedBill;
    if (idx >= 0) {
      updatedBill = { ...inMemoryPurchaseBills[idx], ...bill };
      inMemoryPurchaseBills[idx] = updatedBill;
      inMemoryPurchaseBills = deduplicateRecords(inMemoryPurchaseBills);
      emitSalesUpdate('purchaseBills', inMemoryPurchaseBills);
      let savedToBackend = false;
      if (targetId && typeof targetId === 'string' && /^[0-9a-fA-F-]{36}$/.test(targetId)) {
        try {
          const res = await api.purchases.updateBill(targetId, mapFrontendVoucherToBackend(updatedBill));
          if (res?.id) {
            savedToBackend = true;
            const mapped = mapBackendTransactionToFrontend(res);
            const curIdx = inMemoryPurchaseBills.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemoryPurchaseBills[curIdx] = mapped;
            inMemoryPurchaseBills = deduplicateRecords(inMemoryPurchaseBills);
            emitSalesUpdate('purchaseBills', inMemoryPurchaseBills);
          }
        } catch (e) {
          console.warn('[salesStorage] Failed to update purchase bill in backend:', e?.message || e);
        }
      }
      if (!savedToBackend) {
        try {
          const created = await api.purchases.createBill(mapFrontendVoucherToBackend(updatedBill));
          if (created?.id) {
            const mapped = mapBackendTransactionToFrontend(created);
            updatedBill.id = created.id;
            bill.id = created.id;
            const curIdx = inMemoryPurchaseBills.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemoryPurchaseBills[curIdx] = mapped;
            else inMemoryPurchaseBills[idx] = mapped;
            inMemoryPurchaseBills = deduplicateRecords(inMemoryPurchaseBills);
            emitSalesUpdate('purchaseBills', inMemoryPurchaseBills);
          }
        } catch (err) {
          console.warn('[salesStorage] Fallback create purchase bill notice:', err?.message || err);
        }
      }
      return inMemoryPurchaseBills;
    }

    const tempId = bill.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pb-${Date.now()}`);
    updatedBill = { ...bill, id: tempId, clientRef: bill.clientRef || newIdempotencyKey() };
    inMemoryPurchaseBills = deduplicateRecords([updatedBill, ...inMemoryPurchaseBills]);
    emitSalesUpdate('purchaseBills', inMemoryPurchaseBills);

    try {
      const created = await api.purchases.createBill(mapFrontendVoucherToBackend(updatedBill));
      if (created?.id) {
        const mapped = mapBackendTransactionToFrontend(created);
        const curIdx = inMemoryPurchaseBills.findIndex((x) => x.id === tempId || x.id === created.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
        if (curIdx >= 0) inMemoryPurchaseBills[curIdx] = mapped;
        else inMemoryPurchaseBills = [mapped, ...inMemoryPurchaseBills];
        inMemoryPurchaseBills = deduplicateRecords(inMemoryPurchaseBills);
        emitSalesUpdate('purchaseBills', inMemoryPurchaseBills);
      }
    } catch (e) {
      console.warn('[salesStorage] Failed to create purchase bill in backend:', e?.message || e);
    }

    return inMemoryPurchaseBills;
  },
  cancelPurchaseBill: (id) => {
    inMemoryPurchaseBills = inMemoryPurchaseBills.map((b) =>
      String(b.id) === String(id) ? { ...b, status: 'Cancelled', balance: 0 } : b
    );
    emitSalesUpdate('purchaseBills', inMemoryPurchaseBills);
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.purchases.cancelBill(id).catch((e) => {
        console.warn('[salesStorage] Cancel bill backend notice:', e?.message || e);
      });
    }
    return inMemoryPurchaseBills;
  },

  deletePurchaseBill: (id) => {
    const target = inMemoryPurchaseBills.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Purchase');
    inMemoryPurchaseBills = inMemoryPurchaseBills.filter((x) => String(x.id) !== String(id));
    if (target) {
      inMemoryPurchaseBills = renumberSubsequentItems(inMemoryPurchaseBills, target, ['billNo', 'docNo', 'refNo']);
    }
    emitSalesUpdate('purchaseBills', inMemoryPurchaseBills);
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.purchases.deleteBill(id).catch((e) => {
        console.warn('[salesStorage] Delete purchase bill backend notice:', e?.message || e);
      });
    }
    return inMemoryPurchaseBills;
  },
  setPurchaseBills: (bills) => {
    inMemoryPurchaseBills = bills;
    emitSalesUpdate('purchaseBills', inMemoryPurchaseBills);
    return bills;
  },
  savePurchaseBills: (bills) => {
    inMemoryPurchaseBills = Array.isArray(bills) ? bills : [];
    emitSalesUpdate('purchaseBills', inMemoryPurchaseBills);
    return inMemoryPurchaseBills;
  },

  // 10. Purchase Orders
  getPurchaseOrders: () => deduplicateRecords(filterEntriesForCurrentUser(inMemoryPurchaseOrders)),
  getAllPurchaseOrders: () => deduplicateRecords(inMemoryPurchaseOrders),
  getActiveEditPurchaseOrder: () => activeEditPurchaseOrder,
  setActiveEditPurchaseOrder: (po) => {
    activeEditPurchaseOrder = po;
  },
  clearActiveEditPurchaseOrder: () => {
    activeEditPurchaseOrder = null;
  },
  getPurchaseOrderDraftTabs: () => inMemoryDraftTabs.purchaseOrder || [],
  savePurchaseOrderDraftTabs: (tabs) => {
    inMemoryDraftTabs.purchaseOrder = tabs;
  },
  clearPurchaseOrderDraftTabs: () => {
    inMemoryDraftTabs.purchaseOrder = [];
  },
  getNextPurchaseOrderNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('purchaseOrder', 'PO', [...(inMemoryPurchaseOrders || []), ...extraItems], ['poNo', 'orderNo', 'docNo', 'number'], 4, offset);
  },
  getNextPurchaseOrderRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryPurchaseOrders || []), ...extraItems], ['poNo', 'orderNo', 'docNo', 'number'], offset);
  },
  savePurchaseOrder: async (po) => {
    po = tagRecordWithCurrentUser(po);
    const targetId = po.id ? String(po.id).trim() : null;
    const poNum = po.poNo || po.orderNo || po.docNo || salesStorage.getNextPurchaseOrderNumber();
    const normalizedPo = {
      ...po,
      poNo: poNum,
      orderNo: poNum,
      docNo: poNum,
      partyName: po.partyName || po.party || '',
      party: po.partyName || po.party || '',
      categoryName: po.categoryName || po.category || 'Purchase Order',
      category: po.categoryName || po.category || 'Purchase Order',
      type: 'Purchase Order',
      transaction: 'Purchase Order',
      status: po.status || 'Open',
    };
    if (po.isNewDocument) return createNewDocument('purchaseOrders', normalizedPo);

    const targetDocNo = getDocumentNumber(normalizedPo).toLowerCase();
    const idx = inMemoryPurchaseOrders.findIndex((x) => 
      (targetId && x.id && String(x.id).trim() === targetId) ||
      (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo)
    );
    let updated;
    if (idx >= 0) {
      updated = { ...inMemoryPurchaseOrders[idx], ...normalizedPo };
      inMemoryPurchaseOrders[idx] = updated;
      inMemoryPurchaseOrders = deduplicateRecords(inMemoryPurchaseOrders);
      emitSalesUpdate('purchaseOrders', inMemoryPurchaseOrders);
      let savedToBackend = false;
      if (targetId && typeof targetId === 'string' && /^[0-9a-fA-F-]{36}$/.test(targetId)) {
        try {
          const res = await api.purchases.updateOrder(targetId, mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            savedToBackend = true;
            const mapped = mapBackendTransactionToFrontend(res);
            const curIdx = inMemoryPurchaseOrders.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemoryPurchaseOrders[curIdx] = mapped;
            inMemoryPurchaseOrders = deduplicateRecords(inMemoryPurchaseOrders);
            emitSalesUpdate('purchaseOrders', inMemoryPurchaseOrders);
          }
        } catch (e) {
          console.warn('[salesStorage] Failed to update purchase order in backend:', e?.message || e);
        }
      }
      if (!savedToBackend) {
        try {
          const res = await api.purchases.createOrder(mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            const mapped = mapBackendTransactionToFrontend(res);
            updated.id = res.id;
            po.id = res.id;
            const curIdx = inMemoryPurchaseOrders.findIndex((x) => x.id === mapped.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
            if (curIdx >= 0) inMemoryPurchaseOrders[curIdx] = mapped;
            else inMemoryPurchaseOrders[idx] = mapped;
            inMemoryPurchaseOrders = deduplicateRecords(inMemoryPurchaseOrders);
            emitSalesUpdate('purchaseOrders', inMemoryPurchaseOrders);
          }
        } catch (err) {
          console.warn('[salesStorage] Fallback create purchase order notice:', err?.message || err);
        }
      }
      return inMemoryPurchaseOrders;
    }

    const tempId = po.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `po-${Date.now()}`);
    updated = { ...normalizedPo, id: tempId };
    inMemoryPurchaseOrders = deduplicateRecords([updated, ...inMemoryPurchaseOrders]);
    emitSalesUpdate('purchaseOrders', inMemoryPurchaseOrders);

    try {
      const res = await api.purchases.createOrder(mapFrontendVoucherToBackend(updated));
      if (res?.id) {
        const mapped = mapBackendTransactionToFrontend(res);
        const curIdx = inMemoryPurchaseOrders.findIndex((x) => x.id === tempId || x.id === res.id || (targetDocNo && getDocumentNumber(x).toLowerCase() === targetDocNo));
        if (curIdx >= 0) inMemoryPurchaseOrders[curIdx] = mapped;
        else inMemoryPurchaseOrders = [mapped, ...inMemoryPurchaseOrders];
        inMemoryPurchaseOrders = deduplicateRecords(inMemoryPurchaseOrders);
        emitSalesUpdate('purchaseOrders', inMemoryPurchaseOrders);
      }
    } catch (e) {
      console.warn('[salesStorage] Failed to create purchase order in backend:', e?.message || e);
    }
    return inMemoryPurchaseOrders;
  },
  deletePurchaseOrder: (id) => {
    const target = inMemoryPurchaseOrders.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Purchase Order');
    inMemoryPurchaseOrders = inMemoryPurchaseOrders.filter((x) => String(x.id) !== String(id));
    emitSalesUpdate('purchaseOrders', inMemoryPurchaseOrders);
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.purchases.deleteOrder(id).catch((e) => {
        console.warn('[salesStorage] Delete purchase order backend notice:', e?.message || e);
      });
    }
    return inMemoryPurchaseOrders;
  },
  // 10b. Purchase Returns
  getPurchaseReturns: () => deduplicateRecords(filterEntriesForCurrentUser(inMemoryPurchaseReturns || [])),
  getAllPurchaseReturns: () => deduplicateRecords(inMemoryPurchaseReturns || []),
  getNextPurchaseReturnNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('debitNote', 'PR', [...(inMemoryPurchaseReturns || []), ...extraItems], ['returnNo', 'refNo', 'docNo', 'debitNoteNo'], 4, offset);
  },
  getNextDebitNoteNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('debitNote', 'DN', [...(inMemoryPurchaseReturns || []), ...extraItems], ['returnNo', 'refNo', 'docNo', 'debitNoteNo'], 4, offset);
  },
  getNextPurchaseReturnRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryPurchaseReturns || []), ...extraItems], ['returnNo', 'refNo', 'docNo', 'debitNoteNo'], offset);
  },
  getNextDebitNoteRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryPurchaseReturns || []), ...extraItems], ['returnNo', 'refNo', 'docNo', 'debitNoteNo'], offset);
  },
  savePurchaseReturn: async (pr) => {
    if (!pr) return inMemoryPurchaseReturns;
    if (pr.isNewDocument) return createNewDocument('purchaseReturns', pr);
    pr = tagRecordWithCurrentUser(pr);
    const targetId = pr.id;
    const idx = inMemoryPurchaseReturns.findIndex((x) => 
      (x.id && targetId && String(x.id) === String(targetId)) ||
      (x.returnNo && pr.returnNo && x.returnNo === pr.returnNo)
    );
    let updated;
    if (idx >= 0) {
      updated = { ...inMemoryPurchaseReturns[idx], ...pr };
      inMemoryPurchaseReturns[idx] = updated;
      emitSalesUpdate('purchaseReturns', inMemoryPurchaseReturns);
      let savedToBackend = false;
      if (targetId && typeof targetId === 'string' && /^[0-9a-fA-F-]{36}$/.test(targetId)) {
        try {
          const res = await api.purchases.updateReturn(targetId, mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            savedToBackend = true;
            const mapped = mapBackendTransactionToFrontend(res);
            const curIdx = inMemoryPurchaseReturns.findIndex((x) => x.id === mapped.id);
            if (curIdx >= 0) inMemoryPurchaseReturns[curIdx] = mapped;
            emitSalesUpdate('purchaseReturns', inMemoryPurchaseReturns);
          }
        } catch (e) {
          console.warn('[salesStorage] Failed to update purchase return in backend:', e?.message || e);
        }
      }
      if (!savedToBackend) {
        try {
          const res = await api.purchases.createReturn(mapFrontendVoucherToBackend(updated));
          if (res?.id) {
            const mapped = mapBackendTransactionToFrontend(res);
            updated.id = res.id;
            pr.id = res.id;
            const curIdx = inMemoryPurchaseReturns.findIndex((x) => x.id === mapped.id || (x.returnNo && x.returnNo === mapped.returnNo));
            if (curIdx >= 0) inMemoryPurchaseReturns[curIdx] = mapped;
            else inMemoryPurchaseReturns[idx] = mapped;
            emitSalesUpdate('purchaseReturns', inMemoryPurchaseReturns);
          }
        } catch (err) {
          console.warn('[salesStorage] Fallback create purchase return notice:', err?.message || err);
        }
      }
      return inMemoryPurchaseReturns;
    }

    const tempId = pr.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pr-${Date.now()}`);
    updated = { ...pr, id: tempId };
    inMemoryPurchaseReturns = [updated, ...inMemoryPurchaseReturns];
    emitSalesUpdate('purchaseReturns', inMemoryPurchaseReturns);

    try {
      const res = await api.purchases.createReturn(mapFrontendVoucherToBackend(updated));
      if (res?.id) {
        const mapped = mapBackendTransactionToFrontend(res);
        const curIdx = inMemoryPurchaseReturns.findIndex((x) => x.id === tempId || x.id === res.id);
        if (curIdx >= 0) inMemoryPurchaseReturns[curIdx] = mapped;
        else inMemoryPurchaseReturns = [mapped, ...inMemoryPurchaseReturns];
        emitSalesUpdate('purchaseReturns', inMemoryPurchaseReturns);
      }
    } catch (e) {
      console.warn('[salesStorage] Failed to create purchase return in backend:', e?.message || e);
    }
    return inMemoryPurchaseReturns;
  },
  deletePurchaseReturn: (id) => {
    const target = inMemoryPurchaseReturns.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Purchase Return');
    inMemoryPurchaseReturns = inMemoryPurchaseReturns.filter((x) => String(x.id) !== String(id));
    if (target) {
      inMemoryPurchaseReturns = renumberSubsequentItems(inMemoryPurchaseReturns, target, ['returnNo', 'refNo', 'docNo', 'debitNoteNo']);
    }
    emitSalesUpdate('purchaseReturns', inMemoryPurchaseReturns);
    if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
      api.purchases.deleteReturn(id).catch((e) => {
        console.warn('[salesStorage] Delete purchase return backend notice:', e?.message || e);
      });
    }
    return inMemoryPurchaseReturns;
  },
  setPurchaseReturns: (returns) => {
    inMemoryPurchaseReturns = Array.isArray(returns) ? returns : [];
    emitSalesUpdate('purchaseReturns', inMemoryPurchaseReturns);
    return inMemoryPurchaseReturns;
  },
  setPurchaseOrders: (orders) => {
    inMemoryPurchaseOrders = orders;
    emitSalesUpdate('purchaseOrders', inMemoryPurchaseOrders);
    return orders;
  },
  markPurchaseOrderConverted: async (id) => {
    inMemoryPurchaseOrders = inMemoryPurchaseOrders.map((p) => (String(p.id) === String(id) ? { ...p, status: 'Converted' } : p));
    emitSalesUpdate('purchaseOrders', inMemoryPurchaseOrders);
    // The server marked it converted when the invoice / bill was saved with it as conversionSourceId. (Calling the
    // convert endpoint here made a second invoice / bill from the same document.)
    return inMemoryPurchaseOrders;
  },

  // 11. Payments Out
  getPaymentsOut: () => deduplicateRecords(filterEntriesForCurrentUser(inMemoryPaymentsOut)),
  getAllPaymentsOut: () => deduplicateRecords(inMemoryPaymentsOut),
  getNextPaymentOutNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('paymentOut', 'OUT', [...(inMemoryPaymentsOut || []), ...extraItems], ['receiptNo', 'docNo', 'refNo'], 3, offset);
  },
  getNextPaymentOutRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryPaymentsOut || []), ...extraItems], ['receiptNo', 'docNo', 'refNo'], offset);
  },
  savePaymentOut: (pay) => {
    pay = tagRecordWithCurrentUser(pay);
    const newPay = { ...pay, id: pay.id || crypto.randomUUID?.() || Date.now() };
    const normReceipt = newPay.receiptNo ? String(newPay.receiptNo).trim().toLowerCase() : '';
    const existingIdx = inMemoryPaymentsOut.findIndex(
      (p) =>
        (p.id && newPay.id && String(p.id) === String(newPay.id)) ||
        (normReceipt && p.receiptNo && String(p.receiptNo).trim().toLowerCase() === normReceipt)
    );
    if (existingIdx >= 0) {
      inMemoryPaymentsOut = inMemoryPaymentsOut.map((p, idx) => (idx === existingIdx ? { ...p, ...newPay } : p));
    } else {
      inMemoryPaymentsOut = [newPay, ...inMemoryPaymentsOut];
    }
    const seenReceipts = new Set();
    const seenIds = new Set();
    inMemoryPaymentsOut = inMemoryPaymentsOut.filter((p) => {
      const idKey = String(p.id);
      const receiptKey = p.receiptNo ? String(p.receiptNo).trim().toLowerCase() : '';
      if (seenIds.has(idKey)) return false;
      if (receiptKey && seenReceipts.has(receiptKey)) return false;
      seenIds.add(idKey);
      if (receiptKey) seenReceipts.add(receiptKey);
      return true;
    });
    emitSalesUpdate('paymentsOut', inMemoryPaymentsOut);
    return inMemoryPaymentsOut;
  },
  deletePaymentOut: (id) => {
    const target = inMemoryPaymentsOut.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Payment Out');
    inMemoryPaymentsOut = inMemoryPaymentsOut.filter((p) => String(p.id) !== String(id));
    if (target) {
      inMemoryPaymentsOut = renumberSubsequentItems(inMemoryPaymentsOut, target, ['receiptNo', 'docNo', 'refNo']);
    }
    emitSalesUpdate('paymentsOut', inMemoryPaymentsOut);
    if (id && typeof id === 'string' && id.includes('-')) {
      api.payments.delete(id).catch((e) => {
        console.warn('[salesStorage] Delete payment out backend notice:', e?.message || e);
      });
    }
    return inMemoryPaymentsOut;
  },
  setPaymentsOut: (pays) => {
    inMemoryPaymentsOut = pays;
    emitSalesUpdate('paymentsOut', inMemoryPaymentsOut);
    return pays;
  },

  // 12. Expenses
  getExpenses: () => deduplicateRecords(filterEntriesForCurrentUser(inMemoryExpenses)),
  getAllExpenses: () => deduplicateRecords(inMemoryExpenses),
  getNextExpenseNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolvePrefixAndNumber('expense', 'EXP', [...(inMemoryExpenses || []), ...extraItems], ['expenseNo', 'docNo', 'billNumber', 'billNo'], 4, offset);
  },
  getNextExpenseRawNumber: (offsetOrExtras = 0, maybeExtras = []) => {
    const { offset, extraItems } = parseOffsetAndExtras(offsetOrExtras, maybeExtras);
    return resolveRawNumber([...(inMemoryExpenses || []), ...extraItems], ['expenseNo', 'docNo', 'billNumber', 'billNo'], offset);
  },
  saveExpense: async (exp) => {
    const input = exp; // the caller's record: receives the server id (needed e.g. to upload attachments after a create)
    exp = tagRecordWithCurrentUser(exp);
    const targetId = exp.id ? String(exp.id).trim() : null;
    const isUuid = targetId && /^[0-9a-fA-F-]{36}$/.test(targetId);

    const idx = inMemoryExpenses.findIndex((x) => x.id && targetId && String(x.id) === targetId);
    const previous = idx >= 0 ? inMemoryExpenses[idx] : null;
    let updated;
    if (idx >= 0) {
      updated = { ...inMemoryExpenses[idx], ...exp };
      inMemoryExpenses[idx] = updated;
    } else {
      updated = { ...exp, id: exp.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `exp_${Date.now()}`) };
      inMemoryExpenses = [updated, ...inMemoryExpenses];
    }
    emitSalesUpdate('expenses', inMemoryExpenses);

    // Sync to backend database
    try {
      const payload = {
        categoryName: updated.categoryName || updated.category || updated.expenseCategory || 'General',
        accountId: updated.bankAccountId && /^[0-9a-fA-F-]{36}$/.test(String(updated.bankAccountId)) ? updated.bankAccountId : null,
        date: updated.date ? formatDateInput(updated.date) : formatDateInput(new Date()),
        amount: Number(updated.total ?? updated.amount ?? 0),
        taxAmount: Number(updated.taxAmount ?? 0),
        supplyType: updated.gstSupplyType === 'INTRA' || updated.gstSupplyType === 'INTER' ? updated.gstSupplyType : undefined,
        // Input tax credit: 'Ineligible' = blocked under section 17(5) (the tax stays in the expense cost). Absent: the category's default.
        itcEligible: updated.itcEligibility === 'Ineligible' ? false : updated.itcEligibility === 'Eligible' ? true : undefined,
        notes: JSON.stringify({
          expenseNo: updated.expenseNo || updated.docNo,
          categoryName: updated.categoryName || updated.category,
          partyName: updated.partyName || updated.party,
          phoneNo: updated.phoneNo,
          description: updated.description || updated.notes,
          subtotal: updated.subtotal,
          items: updated.items || updated.rows || [],
          paymentType: updated.paymentType,
          status: updated.status,
          // Every other field of the expense form (no columns of their own), so an edit shows them again.
          ...Object.fromEntries(EXPENSE_NOTE_FIELDS.filter((k) => updated[k] !== undefined).map((k) => [k, updated[k]])),
        }),
      };

      if (isUuid) {
        const res = await api.expenses.update(targetId, payload);
        if (res?.id) {
          updated.id = res.id;
          emitSalesUpdate('expenses', inMemoryExpenses);
        }
      } else {
        const res = await api.expenses.create(payload);
        if (res?.id) {
          updated.id = res.id;
          exp.id = res.id;
          if (input && typeof input === 'object') input.id = res.id;
          emitSalesUpdate('expenses', inMemoryExpenses);
        }
      }
    } catch (err) {
      if (isUuid) {
        // An edit of a saved expense that the server refused: keep the saved version and tell the caller.
        const revertIdx = inMemoryExpenses.findIndex((x) => x.id && String(x.id) === targetId);
        if (revertIdx >= 0 && previous) inMemoryExpenses[revertIdx] = previous;
        emitSalesUpdate('expenses', inMemoryExpenses);
        throw err;
      }
      console.warn('[salesStorage] Async expense save to backend notice:', err?.message || err);
    }

    return inMemoryExpenses;
  },
  deleteExpense: (id) => {
    const target = inMemoryExpenses.find((x) => String(x.id) === String(id));
    if (target) moveItemToRecycleBin(target, 'Expense');
    inMemoryExpenses = inMemoryExpenses.filter((e) => String(e.id) !== String(id));
    emitSalesUpdate('expenses', inMemoryExpenses);
    if (id && typeof id === 'string' && id.includes('-')) {
      api.expenses.delete(id).catch((e) => {
        console.warn('[salesStorage] Delete expense backend notice:', e?.message || e);
      });
    }
    return inMemoryExpenses;
  },
  setExpenses: (exps) => {
    inMemoryExpenses = exps;
    emitSalesUpdate('expenses', inMemoryExpenses);
    return exps;
  },

  // 13. Draft Tabs (in-memory)
  getSaleInvoiceDraftTabs: () => ensureUniqueTabNumbers(inMemoryDraftTabs.saleInvoice || [], 'Sale #'),
  saveSaleInvoiceDraftTabs: (tabs) => {
    const cleaned = ensureUniqueTabNumbers(tabs, 'Sale #');
    inMemoryDraftTabs.saleInvoice = cleaned;
    return cleaned;
  },
  clearSaleInvoiceDraftTabs: () => {
    inMemoryDraftTabs.saleInvoice = [];
  },

  getPosDraftTabs: () => ensureUniqueTabNumbers(inMemoryDraftTabs.pos || [], '#'),
  savePosDraftTabs: (tabs) => {
    const cleaned = ensureUniqueTabNumbers(tabs, '#');
    inMemoryDraftTabs.pos = cleaned;
    return cleaned;
  },
  clearPosDraftTabs: () => {
    inMemoryDraftTabs.pos = [];
  },

  getPosSales: () => filterEntriesForCurrentUser(inMemoryPosSales),
  getAllPosSales: () => inMemoryPosSales,
  getNextPosBillNumber: (offset = 0) => {
    let maxNum = 0;
    const all = [
      ...inMemoryPosSales,
      ...(inMemoryInvoices || []).filter((i) => i.isPos || String(i.docNo || i.invoiceNo || '').startsWith('POS-'))
    ];
    if (all.length > 0) {
      for (const item of all) {
        const raw = String(item.billNo || item.docNo || item.invoiceNo || '').trim();
        const match = raw.match(/(\d+)$/);
        if (match) {
          const val = parseInt(match[1], 10);
          if (!isNaN(val) && val > maxNum) maxNum = val;
        }
      }
    }
    const nextVal = maxNum + 1 + offset;
    return `POS-${String(nextVal).padStart(4, '0')}`;
  },
  savePosSale: async (posRecord) => {
    if (!posRecord) return inMemoryPosSales;
    const callerRecord = posRecord;
    posRecord = tagRecordWithCurrentUser(posRecord);
    const id = posRecord.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pos-${Date.now()}`);
    const record = { ...posRecord, id, isPos: true };
    const idx = inMemoryPosSales.findIndex(
      (x) => String(x.id) === String(id) || (x.billNo && record.billNo && x.billNo === record.billNo)
    );
    if (idx >= 0) {
      inMemoryPosSales[idx] = record;
    } else {
      inMemoryPosSales = [record, ...inMemoryPosSales];
    }
    emitSalesUpdate('posSales', inMemoryPosSales);

    // Also record as a Sale Invoice so it integrates everywhere (Sale Invoices, Sales Graph, Day Book, Cash in Hand)
    try {
      const isCreditPos = toPaymentModeCode(record.paymentMode) === 'CREDIT';
      const posTotal = Number(record.totalAmount || record.total || 0);
      const posReceived = isCreditPos
        ? 0
        : Math.min(posTotal, Number(record.amountReceived ?? posTotal));
      const posBalance = Math.max(0, posTotal - posReceived);
      const posStatus = posBalance === 0 ? 'Paid' : posReceived > 0 ? 'Partial' : 'Unpaid';
      const posAccountId = record.accountId || extractAccountIdFromPaymentMode(record.paymentMode) || null;
      const invRecord = {
        id: record.id,
        tempId: record.id,
        docNo: record.billNo,
        invoiceNo: record.billNo,
        transaction: 'Sale',
        type: 'sale',
        date: record.billDate,
        time: record.billTime,
        // The POS screen requires a customer; no "Walk-in Customer" default (the save is rejected without one).
        partyId: record.partyId || null,
        party: record.customerName || '',
        partyName: record.customerName || '',
        billingName: record.customerName || '',
        paymentType: record.paymentMode || 'Cash',
        paymentMode: record.paymentMode || 'Cash',
        accountId: posAccountId,
        // POS bills are settled at the counter unless Credit is chosen: the invoice carries the money received (capped at the
        // bill total; the rest is change) so the backend records the payment with the invoice.
        received: posReceived,
        paidAmount: posReceived,
        status: posStatus,
        total: posTotal,
        grandTotal: posTotal,
        amount: posTotal,
        receivedAmount: isCreditPos ? 0 : (record.amountReceived !== undefined ? record.amountReceived : posTotal),
        balance: posBalance,
        items: (record.items || []).map((it, i) => ({
          id: it.id || i + 1,
          name: it.itemName || it.name,
          item: it.itemName || it.name,
          itemCode: it.itemCode || it.code,
          code: it.itemCode || it.code,
          qty: Number(it.qty) || 1,
          unit: it.unit || 'NOS',
          price: Number(it.priceWithoutTax || it.price || 0),
          pricePerUnit: Number(it.priceWithoutTax || it.price || 0),
          priceWithoutTax: Number(it.priceWithoutTax || it.price || 0),
          discount: Number(it.discount || 0),
          discountAmount: Number(it.discount || 0),
          taxApplied: Number(it.taxApplied || 0),
          taxPercent: Number(it.taxPercent || 0),
          total: Number(it.total || 0),
          amount: Number(it.total || 0),
          mrp: Number(it.mrp || 0),
          freeQty: Number(it.freeQty || 0),
        })),
        isPos: true,
      };
      if (idx >= 0) {
        await salesStorage.saveSaleInvoice(invRecord);
      } else {
        // A new POS bill is always a new invoice: it keeps its POS number, and if another terminal saved that
        // number first, the next POS number is taken instead of overwriting the other bill.
        invRecord.isNewDocument = true;
        invRecord.autoNumber = false;
        for (let attempt = 0; ; attempt += 1) {
          try {
            await salesStorage.saveSaleInvoice(invRecord);
            break;
          } catch (err) {
            const duplicate = err?.status === 409 && /DUPLICATE_DOCUMENT_NUMBER/.test(String(err?.message || ''));
            if (!duplicate || attempt >= 4) throw err;
            const m = String(invRecord.docNo).match(/^(.*?)(\d+)$/);
            const next = m ? `${m[1]}${String(Number(m[2]) + 1).padStart(m[2].length, '0')}` : salesStorage.getNextPosBillNumber(attempt + 1);
            invRecord.docNo = next;
            invRecord.invoiceNo = next;
          }
        }
        if (invRecord.docNo !== record.billNo) {
          callerRecord.billNo = invRecord.docNo;
          callerRecord.docNo = invRecord.docNo;
          inMemoryPosSales = inMemoryPosSales.map((x) => (String(x.id) === String(id)
            ? { ...x, billNo: invRecord.docNo, docNo: invRecord.docNo }
            : x));
          emitSalesUpdate('posSales', inMemoryPosSales);
        }
      }
    } catch (e) {
      console.warn('[salesStorage] savePosSale saveSaleInvoice notice:', e);
    }

    return inMemoryPosSales;
  },
  deletePosSale: (id) => {
    inMemoryPosSales = inMemoryPosSales.filter((x) => String(x.id) !== String(id));
    emitSalesUpdate('posSales', inMemoryPosSales);
    return inMemoryPosSales;
  },

  getExpenseDraftTabs: () => ensureUniqueTabNumbers(inMemoryDraftTabs.expense || [], 'Expense #'),
  saveExpenseDraftTabs: (tabs) => {
    const cleaned = ensureUniqueTabNumbers(tabs, 'Expense #');
    inMemoryDraftTabs.expense = cleaned;
    return cleaned;
  },
  clearExpenseDraftTabs: () => {
    inMemoryDraftTabs.expense = [];
  },

  getEstimateDraftTabs: () => ensureUniqueTabNumbers(inMemoryDraftTabs.estimate || [], 'Estimate #'),
  saveEstimateDraftTabs: (tabs) => {
    const cleaned = ensureUniqueTabNumbers(tabs, 'Estimate #');
    inMemoryDraftTabs.estimate = cleaned;
    return cleaned;
  },
  clearEstimateDraftTabs: () => {
    inMemoryDraftTabs.estimate = [];
  },

  getPurchaseDraftTabs: () => ensureUniqueTabNumbers(inMemoryDraftTabs.purchase || [], 'Purchase #'),
  savePurchaseDraftTabs: (tabs) => {
    const cleaned = ensureUniqueTabNumbers(tabs, 'Purchase #');
    inMemoryDraftTabs.purchase = cleaned;
    return cleaned;
  },
  clearPurchaseDraftTabs: () => {
    inMemoryDraftTabs.purchase = [];
  },

  getCreditNoteDraftTabs: () => ensureUniqueTabNumbers(inMemoryDraftTabs.creditNote || [], 'Credit Note #'),
  saveCreditNoteDraftTabs: (tabs) => {
    const cleaned = ensureUniqueTabNumbers(tabs, 'Credit Note #');
    inMemoryDraftTabs.creditNote = cleaned;
    return cleaned;
  },
  clearCreditNoteDraftTabs: () => {
    inMemoryDraftTabs.creditNote = [];
  },

  getDebitNoteDraftTabs: () => ensureUniqueTabNumbers(inMemoryDraftTabs.debitNote || [], 'Debit Note #'),
  saveDebitNoteDraftTabs: (tabs) => {
    const cleaned = ensureUniqueTabNumbers(tabs, 'Debit Note #');
    inMemoryDraftTabs.debitNote = cleaned;
    return cleaned;
  },
  clearDebitNoteDraftTabs: () => {
    inMemoryDraftTabs.debitNote = [];
  },

  getSaleOrderDraftTabs: () => ensureUniqueTabNumbers(inMemoryDraftTabs.saleOrder || [], 'Sale Order #'),
  saveSaleOrderDraftTabs: (tabs) => {
    const cleaned = ensureUniqueTabNumbers(tabs, 'Sale Order #');
    inMemoryDraftTabs.saleOrder = cleaned;
    return cleaned;
  },
  clearSaleOrderDraftTabs: () => {
    inMemoryDraftTabs.saleOrder = [];
  },

  getDeliveryChallanDraftTabs: () => ensureUniqueTabNumbers(inMemoryDraftTabs.deliveryChallan || [], 'Delivery Challan #'),
  saveDeliveryChallanDraftTabs: (tabs) => {
    const cleaned = ensureUniqueTabNumbers(tabs, 'Delivery Challan #');
    inMemoryDraftTabs.deliveryChallan = cleaned;
    return cleaned;
  },
  clearDeliveryChallanDraftTabs: () => {
    inMemoryDraftTabs.deliveryChallan = [];
  },

  getProformaDraftTabs: () => ensureUniqueTabNumbers(inMemoryDraftTabs.proforma || [], 'Proforma #'),
  saveProformaDraftTabs: (tabs) => {
    const cleaned = ensureUniqueTabNumbers(tabs, 'Proforma #');
    inMemoryDraftTabs.proforma = cleaned;
    return cleaned;
  },
  clearProformaDraftTabs: () => {
    inMemoryDraftTabs.proforma = [];
  },

  // 14. Audit History & e-Invoice (in-memory)
  getHistory: (docId) => inMemoryHistory[docId] || null,
  addHistory: (docId, event) => {
    const existing = inMemoryHistory[docId] || [];
    const newEntry = {
      id: Date.now(),
      timestamp: new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
      user: 'Admin',
      ...event,
    };
    inMemoryHistory[docId] = [newEntry, ...existing];
    return inMemoryHistory[docId];
  },

  getEInvoice: (docId) => inMemoryEInvoice[docId] || null,
  saveEInvoice: (docId, einvoiceData) => {
    inMemoryEInvoice[docId] = einvoiceData;
  },

  // 15. Item Wise & Category Wise Sales Summaries
  getItemWiseSalesSummary: () => {
    const invoices = inMemoryInvoices;
    const itemMap = {};

    invoices.forEach((inv) => {
      (inv.items || []).forEach((it) => {
        const key = it.name || it.item || 'Item';
        if (!itemMap[key]) {
          itemMap[key] = {
            id: it.id || key,
            item: key,
            qty: 0,
            amount: 0,
          };
        }
        itemMap[key].qty += Number(it.qty || 1);
        itemMap[key].amount += Number(it.amount || it.total || 0);
      });
    });

    return Object.values(itemMap);
  },

  getCategoryWiseSalesSummary: () => {
    const invoices = inMemoryInvoices;
    const categoryMap = {};

    invoices.forEach((inv) => {
      (inv.items || []).forEach((it) => {
        const cat = it.category || 'General';
        if (!categoryMap[cat]) {
          categoryMap[cat] = {
            id: cat,
            category: cat,
            qty: 0,
            amount: 0,
          };
        }
        categoryMap[cat].qty += Number(it.qty || 1);
        categoryMap[cat].amount += Number(it.amount || it.total || 0);
      });
    });

    return Object.values(categoryMap);
  },

  getExpenseCategoriesSummary: (fromDate, toDate) => {
    const expenses = inMemoryExpenses || [];
    const categoryMap = {};

    expenses.forEach((exp, idx) => {
      const expDate = exp.date || exp.expenseDate || exp.createdAt;
      if (fromDate && toDate && !isDateInRange(expDate, fromDate, toDate)) {
        return;
      }
      const cat = exp.categoryName || exp.expenseCategory || exp.category || 'General Expense';
      const catType = exp.categoryType || (cat.toLowerCase().includes('freight') || cat.toLowerCase().includes('raw') ? 'Direct Expense' : 'Indirect Expense');
      if (!categoryMap[cat]) {
        categoryMap[cat] = {
          id: exp.id || idx + 1,
          category: cat,
          categoryType: catType,
          amount: 0,
        };
      }
      categoryMap[cat].amount += Number(exp.amount ?? exp.total ?? 0);
    });

    return Object.values(categoryMap);
  },

  // Active edit state for purchase navigation without sessionStorage
  setActiveEditPurchase: (data) => {
    activeEditPurchaseMemory = data ? { ...data } : null;
  },
  getActiveEditPurchase: () => activeEditPurchaseMemory,
  clearActiveEditPurchase: () => {
    activeEditPurchaseMemory = null;
  },
};

let activeEditPurchaseMemory = null;

if (typeof window !== 'undefined') {
  const handleUserSessionChange = () => {
    if (!authStore.getToken?.()) {
      activeSalesSyncToken += 1;
      activePaymentsSyncToken += 1;
      salesSyncInFlight = null;
      paymentsAndExpensesSyncInFlight = null;
      lastSalesSyncTime = 0;
      lastPaymentsAndExpensesSyncTime = 0;
      lastSyncError = null;
      clearAllInMemorySalesCollections();
    }
    emitSalesUpdate('all', {
      invoices: inMemoryInvoices,
      estimates: inMemoryEstimates,
      bills: inMemoryPurchaseBills,
      expenses: inMemoryExpenses,
      jobWorkOut: inMemoryJobWorkOut,
      saleOrders: inMemorySaleOrders,
      deliveryChallans: inMemoryDeliveryChallans,
      saleReturns: inMemorySaleReturns,
      proformas: inMemoryProformas,
      paymentsIn: inMemoryPaymentsIn,
      paymentsOut: inMemoryPaymentsOut,
      purchaseOrders: inMemoryPurchaseOrders,
      purchaseReturns: inMemoryPurchaseReturns,
    });
  };
  window.addEventListener('taxzilla_user_session_switched', handleUserSessionChange);
  window.addEventListener('taxzilla_auth_changed', handleUserSessionChange);
  window.addEventListener('taxzilla_authority_updated', handleUserSessionChange);

  window.addEventListener('taxzilla_active_firm_changed', () => {
    activeSalesSyncToken += 1;
    activePaymentsSyncToken += 1;
    salesSyncInFlight = null;
    paymentsAndExpensesSyncInFlight = null;
    jobWorkOutSyncInFlight = null;
    lastSalesSyncTime = 0;
    lastPaymentsAndExpensesSyncTime = 0;
    lastJobWorkOutSyncTime = 0;
    lastSyncError = null;
    clearAllInMemorySalesCollections();
    emitSalesUpdate('all', {
      invoices: inMemoryInvoices,
      estimates: inMemoryEstimates,
      bills: inMemoryPurchaseBills,
      expenses: inMemoryExpenses,
      jobWorkOut: inMemoryJobWorkOut,
      saleOrders: inMemorySaleOrders,
      deliveryChallans: inMemoryDeliveryChallans,
      saleReturns: inMemorySaleReturns,
      proformas: inMemoryProformas,
      paymentsIn: inMemoryPaymentsIn,
      paymentsOut: inMemoryPaymentsOut,
      purchaseOrders: inMemoryPurchaseOrders,
      purchaseReturns: inMemoryPurchaseReturns,
    });
    salesStorage.syncFromBackend().catch(() => {});
  });
}

export default salesStorage;
