/**
 * settingsStorage.js
 * Firm-scoped application settings for Taxzilla Billing.
 *
 * Source of truth: the backend (`/api/firm-settings`, table `firm_settings`), one document per
 * (firm, namespace). Every user of a firm sees the same firm settings; personal preferences
 * (screen zoom) are stored per user + firm (`user_preferences`).
 *
 * localStorage is only a per-firm cache (`taxzilla_settings_<firmId>`) so that the synchronous
 * read API used across the app keeps working instantly; writes are applied to the cache
 * immediately and queued to the server (debounced). Sync status is broadcast on
 * `taxzilla_settings_sync` so the Settings screen can show saving / saved / error.
 *
 * Namespaces:
 *  - app               General, Transaction, Taxes & GST, Message, Party, Item, Reminders,
 *                      Accounting, Multi-Currency and the legacy print keys read by renderers
 *  - print             { global, overrides } for the 14-section print configuration
 *  - thermal           Thermal printer settings
 *  - pos               POS-only preferences (godown, payment modes, primary action…)
 *  - service_reminders Paused/active state of individual service reminders
 */

import { applyAppZoom } from './zoomUtils';
import { api, authStore } from '../services/api';

const SETTINGS_EVENT = 'taxzilla_settings_updated';
const SYNC_EVENT = 'taxzilla_settings_sync';
const HYDRATED_EVENT = 'taxzilla_settings_hydrated';
/** Sentinel used when no firm is resolved. Never persisted, never used as a fallback for other firms. */
const NO_FIRM_ID = 'TAZSP';
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const SYNC_DEBOUNCE_MS = 400;

/** Keys that are personal preferences (stored per user + firm), not firm settings. */
const USER_PREF_KEYS = new Set(['zoomLevel']);

/** Values that older builds wrote as hardcoded defaults; they must never be printed as a firm's identity. */
const LEGACY_PLACEHOLDERS = {
  companyName: ['Taxzilla Accounts & Billing'],
  activeFirm: ['Taxzilla Accounts & Billing'],
  prefixFirm: ['Taxzilla Accounts & Billing'],
  addressText: ['Plot No. 1, Shop No. 8, Koramangala, Banglore, 560034'],
  emailText: ['info@taxzilla.in'],
  phoneText: ['+91 8270407040'],
  gstinText: ['29AAAAA0000A1Z5'],
};

/** Keys that must never be stored in readable settings (the passcode lives hashed on the server). */
const FORBIDDEN_KEYS = ['passcodePin', 'passcodeHash'];

// Helper to determine active firm / account ID (cache key)
export function getActiveFirmId() {
  try {
    if (typeof window !== 'undefined') {
      const sessionFirmId = window.sessionStorage?.getItem('taxzilla_active_firm_id');
      if (sessionFirmId) return String(sessionFirmId);

      const localFirmId = window.localStorage?.getItem('taxzilla_active_firm_id');
      if (localFirmId) return String(localFirmId);

      const sessionBizId = window.sessionStorage?.getItem('taxzilla_active_business_id');
      if (sessionBizId) return String(sessionBizId);

      if (authStore?.getBusinessId) {
        const apiBizId = authStore.getBusinessId();
        if (apiBizId) return String(apiBizId);
      }

      const raw = window.localStorage?.getItem('taxzilla_active_firm');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.id || parsed.firmId)) return String(parsed.id || parsed.firmId);
      }

      if (authStore?.getUser) {
        const user = authStore.getUser();
        if (user) {
          if (user.activeFirmId) return String(user.activeFirmId);
          if (user.firmId) return String(user.firmId);
          const firstFirm = user.firms?.[0] || user.firmIds?.[0];
          const firstId = typeof firstFirm === 'object' ? firstFirm?.id : firstFirm;
          if (firstId) return String(firstId);
        }
      }
    }
  } catch {}
  return NO_FIRM_ID;
}

export function getActiveAccountName() {
  try {
    if (typeof window !== 'undefined') {
      const rawFirm = window.localStorage?.getItem('taxzilla_active_firm');
      if (rawFirm) {
        const parsed = JSON.parse(rawFirm);
        if (parsed && (parsed.name || parsed.firmName || parsed.businessName)) {
          return String(parsed.name || parsed.firmName || parsed.businessName);
        }
      }
      const rawProfile = window.localStorage?.getItem('taxzilla_business_profile');
      if (rawProfile) {
        const parsed = JSON.parse(rawProfile);
        if (parsed?.businessName) return String(parsed.businessName);
      }
      if (authStore?.getUser) {
        const user = authStore.getUser();
        if (user?.businessName) return String(user.businessName);
        if (user?.firmName) return String(user.firmName);
        if (user?.name) return String(user.name);
      }
    }
  } catch {}
  return 'Taxzilla Accounts';
}

const DEFAULT_TAX_RATES = [
  { id: 1, name: 'IGST@0%', rate: '0', category: 'GST' },
  { id: 2, name: 'SGST@0%', rate: '0', category: 'GST' },
  { id: 3, name: 'CGST@0%', rate: '0', category: 'GST' },
  { id: 4, name: 'IGST@0.25%', rate: '0.25', category: 'GST' },
  { id: 5, name: 'SGST@0.125%', rate: '0.125', category: 'GST' },
  { id: 6, name: 'CGST@0.125%', rate: '0.125', category: 'GST' },
  { id: 7, name: 'IGST@3%', rate: '3', category: 'GST' },
  { id: 8, name: 'SGST@1.5%', rate: '1.5', category: 'GST' },
  { id: 9, name: 'CGST@1.5%', rate: '1.5', category: 'GST' },
  { id: 10, name: 'IGST@5%', rate: '5', category: 'GST' },
  { id: 11, name: 'SGST@2.5%', rate: '2.5', category: 'GST' },
  { id: 12, name: 'CGST@2.5%', rate: '2.5', category: 'GST' },
  { id: 13, name: 'IGST@12%', rate: '12', category: 'GST' },
  { id: 14, name: 'SGST@6%', rate: '6', category: 'GST' },
  { id: 15, name: 'CGST@6%', rate: '6', category: 'GST' },
  { id: 16, name: 'IGST@18%', rate: '18', category: 'GST' },
  { id: 17, name: 'SGST@9%', rate: '9', category: 'GST' },
  { id: 18, name: 'CGST@9%', rate: '9', category: 'GST' },
  { id: 19, name: 'IGST@28%', rate: '28', category: 'GST' },
  { id: 20, name: 'SGST@14%', rate: '14', category: 'GST' },
  { id: 21, name: 'CGST@14%', rate: '14', category: 'GST' },
];

const DEFAULT_TAX_GROUPS = [
  { id: 1, name: 'GST@0%', sub1: 'SGST@0%', sub2: 'CGST@0%' },
  { id: 2, name: 'GST@0.25%', sub1: 'SGST@0.125%', sub2: 'CGST@0.125%' },
  { id: 3, name: 'GST@3%', sub1: 'SGST@1.5%', sub2: 'CGST@1.5%' },
  { id: 4, name: 'GST@5%', sub1: 'SGST@2.5%', sub2: 'CGST@2.5%' },
  { id: 5, name: 'GST@12%', sub1: 'SGST@6%', sub2: 'CGST@6%' },
  { id: 6, name: 'GST@18%', sub1: 'SGST@9%', sub2: 'CGST@9%' },
  { id: 7, name: 'GST@28%', sub1: 'SGST@14%', sub2: 'CGST@14%' }, 
  { id: 8, name: 'GST@40%', sub1: 'SGST@20%', sub2: 'CGST@20%' },
];

export const DEFAULT_SETTINGS = {
  // --- GENERAL ---
  enablePasscode: false,
  currency: '₹',
  decimalPlaces: 2,
  gstinNumber: true,
  stopSaleNegativeStock: false,
  // Optional: on save, lines with the same item, batch, price, tax and discount are merged into one.
  mergeIdenticalLines: false,
  blockNewItemsTxn: false,
  blockNewPartiesTxn: false,

  // More Transactions
  estimateQuotation: true,
  proformaInvoice: true,
  salePurchaseOrder: true,
  otherIncome: false,
  deliveryChallan: true,
  goodsReturnDeliveryChallan: true,
  printAmountDeliveryChallan: false,

  // Multi-Firm & Godowns
  multiFirmEnabled: true,
  activeFirm: '',
  godownManagement: true,

  // Backup & Audit
  autoBackup: true,
  lastBackup: '',
  auditTrail: true,
  zoomLevel: '100%',

  // --- TRANSACTION ---
  invoiceBillNo: true,
  addTimeOnTxn: true,
  printTimeOnInvoices: false,
  cashSaleByDefault: false,
  billingNameParties: false,
  customersPoDetails: false,
  ewayBillNo: false,
  quickEntry: false,
  doNotShowInvoicePreview: false,
  repeatInvoices: false,
  enablePasscodeTxnEdit: false,
  discountDuringPayments: false,
  linkPaymentsInvoices: true,
  dueDatesPaymentTerms: false,
  paymentTermsList: ['Due on Receipt', 'Net 7', 'Net 15', 'Net 30', 'Net 45', 'Net 60'],
  defaultPaymentTerm: 'Due on Receipt',
  showProfitSaleInvoice: false,
  wholesalePrice: true,
  showWholesalePriceToggle: true,
  termsAndConditions: true,
  termsAndConditionsText: '1. Goods once sold will not be taken back or exchanged.\n2. All disputes are subject to local jurisdiction only.\n3. Interest @ 18% p.a. will be charged if payment is not made within the due date.',
  additionalFields: [
    { id: 1, name: 'Delivery Note', enabled: false, print: false },
    { id: 2, name: 'Dispatch Doc No.', enabled: false, print: false },
    { id: 3, name: 'Dispatched through', enabled: false, print: false },
    { id: 4, name: 'Destination', enabled: false, print: false },
  ],
  transportationDetails: {
    enabled: false,
    transporterName: '',
    lrNo: '',
    vehicleNo: '',
    dateOfSupply: '',
  },
  additionalCharges: [
    { id: 1, name: 'Shipping / Freight', defaultAmount: 0, taxPercent: 18, enabled: false },
    { id: 2, name: 'Packaging Charges', defaultAmount: 0, taxPercent: 18, enabled: false },
    { id: 3, name: 'Insurance Charges', defaultAmount: 0, taxPercent: 18, enabled: false },
  ],
  taxOnRatePriceUnit: true,
  inclusiveExclusiveTaxRate: true,
  displayPurchasePriceItems: true,
  showLast5SalePrice: false,
  showLast5PurchasePrice: false,
  freeItemQuantity: false,
  countText: false,
  countCustomText: 'Count',
  prefixFirm: '',
  // Closes the number gap after a draft sale invoice is deleted. Off: every other number stays as it is.
  autoRenumberAfterDraftDeletion: false,
  prefixes: {
    sale: 'INV',
    creditNote: 'CN',
    saleOrder: 'SO',
    purchaseOrder: 'PO',
    estimate: 'EST',
    proformaInvoice: 'PI',
    deliveryChallan: 'DC',
    paymentIn: 'RCPT',
  },
  transactionWiseTax: true,
  transactionWiseDiscount: true,
  roundOffTotal: true,
  roundNearest: 'Nearest',
  roundTo: '1',
  billingType: 'Full Sale',

  // --- PRINT CONFIG ---
  printerType: 'REGULAR',
  selectedTemplate: 'tally',
  themeColor: '#753C8D',
  makeRegularDefault: true,
  printRepeatHeader: true,
  companyName: '',
  printCompanyLogo: true,
  logoImage: null,
  printAddress: true,
  addressText: '',
  printEmail: true,
  emailText: '',
  printPhone: true,
  phoneText: '',
  printGstin: true,
  gstinText: '',
  paperSize: 'A4',
  orientation: 'Portrait',
  companyTextSize: 'V. small',
  invoiceTextSize: 'E. Large',
  printOriginalDuplicate: false,
  extraSpacePdf: 0,
  expandTable: true,
  minRowsItemTable: 0,
  totalItemQuantity: true,
  amountWithDecimal: true,
  receivedAmount: true,
  balanceAmount: true,
  currentBalanceParty: false,
  taxDetails: true,
  youSaved: true,
  printAmountGrouping: true,
  amountInWords: 'Indian',
  printDescription: true,
  printTerms: true,
  printReceivedBy: true,
  printDeliveredBy: true,
  printSignatureText: true,
  signatureText: 'Authorized Signatory',
  signatureImage: null,
  transactionNames: {
    sale: 'Sale Invoice',
    estimate: 'Estimate/Quotation',
    challan: 'Delivery Challan',
    creditNote: 'Credit Note',
    purchaseOrder: 'Purchase Order',
    proforma: 'Proforma Invoice',
  },
  paymentMode: true,
  printAcknowledgement: false,

  // --- TAXES & GST ---
  enableGst: true,
  enableHsnSac: true,
  additionalCess: false,
  reverseCharge: false,
  enablePlaceOfSupply: true,
  compositeScheme: false,
  compositionScheme: false,
  enableTcs: false,
  tcsEnabled: false,
  enableTds: false,
  tdsEnabled: false,
  eInvoicingEnabled: false,
  taxRatesEnabled: ['0%', '5%', '12%', '18%', '28%'],
  defaultGstRate: '18%',
  taxRatesList: DEFAULT_TAX_RATES,
  taxGroupsList: DEFAULT_TAX_GROUPS,

  // --- TRANSACTION MESSAGE ---
  messageType: 'email', // 'email' | 'whatsapp' (Settings ▸ Transaction Message; legacy 'taxzilla' = SMS gateway, read as 'whatsapp')
  smsCredits: 100,
  sendMsgToParty: true,
  sendTxnUpdateMsg: false,
  sendMsgCopyToSelf: false,
  autoShareInvoicesTaxzilla: false,
  partyCurrentBalInMsg: false,
  webInvoiceLinkInMsg: true,
  sendPaymentLinkInMsg: true,
  autoMsg_Sales: true,
  autoMsg_Purchase: false,
  'autoMsg_Sales Return': true,
  'autoMsg_Purchase Return': true,
  'autoMsg_Payment In': true,
  'autoMsg_Payment Out': true,
  'autoMsg_Sale Order': true,
  'autoMsg_Purchase Order': true,
  autoMsg_Estimate: true,
  'autoMsg_Proforma Invoice': true,
  'autoMsg_Delivery Challan': true,
  'autoMsg_Cancelled Invoice': true,
  txnMsgHeader: 'Greetings from {firm_name}',
  txnMsgFooter: 'Thank you for doing business with us.',
  txnMsgTemplates: {},

  // --- PARTY ---
  partyGrouping: true,
  shippingAddress: true,
  printShippingAddress: true,
  managePartyStatus: true,
  enablePaymentReminder: true,
  paymentReminderDays: 3,
  partyReminderTemplate: 'Dear {party_name}, a payment of {amount} to {firm_name} is due. Kindly clear it at the earliest.',
  partyField_1: false,
  partyField_1_name: 'Contact Person',
  partyField_1_print: false,
  partyField_2: false,
  partyField_2_name: 'PAN Number',
  partyField_2_print: false,
  partyField_3: false,
  partyField_3_name: 'Area / Region',
  partyField_3_print: false,
  partyField_4: false,
  partyField_4_name: 'Registration Date',
  partyField_4_print: false,
  enableLoyaltyPoint: true,
  loyaltyPointsPer100: 1,

  // --- ITEM ---
  enableItem: true,
  itemType: 'Product/Service',
  barcodeScan: true,
  directBarcodeScan: true,
  stockMaintenance: true,
  manufacturing: false,
  showLowStockDialog: true,
  itemsUnit: true,
  defaultUnit: 'Pcs',
  itemWiseTax: true,
  itemWiseDiscount: true,
  updateSalePriceFromTxn: true,
  itemQtyDecimals: 2,
  wholesalePrice: true,
  mrpPrice: true,
  mrpLabel: 'MRP',
  calcSalePriceMrpDisc: false,
  useMrpBatchTracking: true,
  calcTaxBasedOnMrp: false,
  serialNoImei: true,
  serialLabel: 'Serial No.',
  batchNo: true,
  batchLabel: 'Batch No.',
  expDate: true,
  expLabel: 'Exp. Date',
  mfgDate: true,
  mfgLabel: 'Mfg. Date',
  itemCustomField_1: 'Color',
  itemCustomField_2: 'Brand',
  modelNo: true,
  sizeField: true,

  // --- SERVICE REMINDERS ---
  enableServiceReminders: true,
  reminderIntervalDays: 90,
  reminderAdvanceDays: 7,
  reminderChannel: 'whatsapp', // 'whatsapp' | 'sms' | 'email'
  reminderTemplate: 'Dear {party_name}, your service for {item_name} is due on {due_date}. Please contact Taxzilla at {phone}.',

  // --- ACCOUNTING ---
  enableAccountingModule: true,
  allowJournalEntries: true,
  chartOfAccountsEnabled: true,
  accountingBasis: 'Accrual', // 'Accrual' | 'Cash'
  financialYearStart: '01/04', // 1st April
  autoPostToLedger: true,
  roundOffLedger: 'Round Off Expense / Income',
  lockAccountingPeriod: false,
  periodLockDate: '',

  // --- MULTI CURRENCY ---
  multiCurrencyEnabled: true,
  liveExchangeRate: false,
  currencies: [
    { id: 1, name: 'Indian Rupee', symbol: '₹', exchangeRate: '1.0', setDate: '01/04/2026', isBase: true },
    { id: 2, name: 'US Dollar', symbol: '$', exchangeRate: '86.40', setDate: '01/10/2026', isBase: false },
    { id: 3, name: 'Euro', symbol: '€', exchangeRate: '93.20', setDate: '01/10/2026', isBase: false },
    { id: 4, name: 'British Pound', symbol: '£', exchangeRate: '109.80', setDate: '01/10/2026', isBase: false },
    { id: 5, name: 'UAE Dirham', symbol: 'AED', exchangeRate: '23.50', setDate: '15/10/2026', isBase: false },
  ],
};


// Alias pairs kept in sync for backward compatibility with older consumers.
const ALIAS_PAIRS = [
  ['compositeScheme', 'compositionScheme'],
  ['enableTcs', 'tcsEnabled'],
  ['enableTds', 'tdsEnabled'],
  ['enableLoyaltyPoint', 'enableLoyaltyPoints'],
  ['remindDueDays', 'paymentReminderDays'],
  ['customField_1', 'itemCustomField_1'],
  ['customField_2', 'itemCustomField_2'],
  ['itemUnits', 'itemsUnit'],
  ['serviceRemindersEnabled', 'enableServiceReminders'],
  ['serviceIntervalDays', 'reminderIntervalDays'],
  ['serviceAdvanceDays', 'reminderAdvanceDays'],
  ['serviceReminderChannel', 'reminderChannel'],
  ['serviceReminderTemplate', 'reminderTemplate'],
  ['taxOnRatePriceUnit', 'inclusiveExclusiveTaxRate'],
  ...[1, 2, 3, 4].flatMap((i) => [
    [`field${i}_enabled`, `partyField_${i}`],
    [`field${i}_name`, `partyField_${i}_name`],
    [`field${i}_print`, `partyField_${i}_print`],
  ]),
];
const ALIAS_OF = new Map();
ALIAS_PAIRS.forEach(([a, b]) => {
  ALIAS_OF.set(a, b);
  ALIAS_OF.set(b, a);
});

// ─── Low-level storage helpers ───────────────────────────────────────────────

const memoryNoFirm = { app: {}, ns: {}, prefs: {} };
const hydrationState = {};
const hydrationPromises = {};
const passcodeSetByFirm = {};
const pending = new Map();
let flushTimer = null;
let flushing = false;
let retryTimer = null;
let syncStatus = { status: 'idle', message: '', firmId: null };

const appKey = (firmId) => `taxzilla_settings_${firmId}`;
const nsKey = (firmId, ns) => `taxzilla_fs_${ns}_${firmId}`;
const syncedKey = (firmId) => `taxzilla_settings_synced_${firmId}`;
const prefsKey = (firmId) => {
  let uid = 'anon';
  try {
    uid = authStore?.getUser?.()?.id || 'anon';
  } catch {}
  return `taxzilla_prefs_${uid}_${firmId}`;
};

export function isServerFirmId(firmId) {
  return UUID_RE.test(String(firmId || ''));
}

function canSync(firmId) {
  try {
    if (!isServerFirmId(firmId) || !authStore?.getToken?.()) return false;
    const user = authStore?.getUser?.();
    const accountType = user?.accountType || authStore?.getAccountType?.();
    const isPlatformGovernance = accountType === 'OWNER' || accountType === 'DEVELOPER' || user?.role === 'ROLE_OWNER' || user?.role === 'ROLE_DEVELOPER';
    if (isPlatformGovernance) {
      const hasViewAs = Boolean(
        (typeof window !== 'undefined' && window.sessionStorage?.getItem('taxzilla_view_as_token')) ||
        authStore?.isViewAs?.()
      );
      if (!hasViewAs) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('Failed writing settings cache', e);
  }
}

function stripInternal(obj) {
  const out = {};
  Object.keys(obj || {}).forEach((k) => {
    if (!k.startsWith('__') && !FORBIDDEN_KEYS.includes(k) && !USER_PREF_KEYS.has(k)) out[k] = obj[k];
  });
  return out;
}

/** Removes forbidden keys and legacy hardcoded identity placeholders from a settings object. */
function scrub(raw) {
  const out = stripInternal(raw);
  Object.entries(LEGACY_PLACEHOLDERS).forEach(([k, values]) => {
    if (values.includes(out[k])) out[k] = '';
  });
  return out;
}

function sameValue(a, b) {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/** Raw stored firm settings (no defaults merged). Legacy caches are scrubbed once. */
function readApp(firmId) {
  if (firmId === NO_FIRM_ID) return memoryNoFirm.app;
  const raw = readJson(appKey(firmId));
  if (!raw) return {};
  if (!raw.__v2) {
    const clean = { ...scrub(raw), __v2: true };
    // Older builds stored the full merged object including defaults; keep only real overrides.
    Object.keys(clean).forEach((k) => {
      if (k !== '__v2' && sameValue(clean[k], DEFAULT_SETTINGS[k])) delete clean[k];
    });
    writeJson(appKey(firmId), clean);
    return clean;
  }
  return raw;
}

function writeApp(firmId, raw) {
  if (firmId === NO_FIRM_ID) {
    memoryNoFirm.app = raw;
    return;
  }
  writeJson(appKey(firmId), { ...raw, __v2: true });
}

function readPrefs(firmId) {
  if (firmId === NO_FIRM_ID) return memoryNoFirm.prefs;
  return readJson(prefsKey(firmId)) || {};
}

function emit(name, detail) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  }
}

function setSync(status, message = '', firmId = null) {
  syncStatus = { status, message, firmId, at: Date.now() };
  emit(SYNC_EVENT, syncStatus);
}

function errorMessage(err) {
  return err?.message || 'Could not save settings to the server';
}

// ─── Server sync queue ───────────────────────────────────────────────────────

function queue(firmId, ns, mode, data) {
  if (!canSync(firmId)) return;
  const k = `${firmId}|${ns}`;
  const prev = pending.get(k);
  if (mode === 'patch' && prev && prev.mode === 'patch') {
    prev.data = { ...prev.data, ...data };
  } else {
    pending.set(k, { firmId, ns, mode, data });
  }
  setSync('saving', '', firmId);
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, SYNC_DEBOUNCE_MS);
}

async function sendEntry(e) {
  if (e.ns.startsWith('pref:')) return api.firmSettings.patchPreferences(e.ns.slice(5), e.data, e.firmId);
  if (e.mode === 'reset') return api.firmSettings.reset(e.ns, e.firmId);
  if (e.mode === 'patch') return api.firmSettings.patch(e.ns, stripInternal(e.data), e.firmId);
  return api.firmSettings.replace(e.ns, e.data, e.firmId);
}

async function flush() {
  flushTimer = null;
  if (flushing) {
    flushTimer = setTimeout(flush, SYNC_DEBOUNCE_MS);
    return;
  }
  flushing = true;
  let lastError = null;
  let rejectedFirm = null;
  try {
    const entries = [...pending.entries()];
    for (const [k, e] of entries) {
      if (pending.get(k) !== e) continue;
      pending.delete(k);
      try {
        await sendEntry(e);
      } catch (err) {
        lastError = err;
        const status = Number(err?.status || 0);
        const retries = (e.retries || 0) + 1;
        const retryable = (!status || status >= 500 || status === 401 || status === 408 || status === 429) && retries <= 5;
        if (retryable) {
          e.retries = retries;
          const newer = pending.get(k);
          if (!newer) pending.set(k, e);
          else if (e.mode === 'patch' && newer.mode === 'patch') newer.data = { ...e.data, ...newer.data };
        } else {
          // Rejected by validation / permissions: drop it and reload the server copy so the UI is truthful.
          rejectedFirm = e.firmId;
        }
      }
    }
  } finally {
    flushing = false;
  }

  if (lastError) {
    setSync('error', errorMessage(lastError), rejectedFirm);
    if (rejectedFirm) hydrate(rejectedFirm, { force: true }).catch(() => {});
    if (pending.size > 0 && !retryTimer) {
      retryTimer = setTimeout(() => {
        retryTimer = null;
        flush();
      }, 5000);
    }
  } else if (pending.size === 0) {
    setSync('saved');
  } else {
    flushTimer = setTimeout(flush, SYNC_DEBOUNCE_MS);
  }
}

// ─── Hydration from the server ───────────────────────────────────────────────

/**
 * Loads all settings of a firm from the server into the cache. The first time a firm is seen
 * on the server, settings previously kept only in this browser's cache for that same firm are
 * migrated up (scrubbed of placeholders and the plaintext passcode).
 */
export function hydrate(firmId = getActiveFirmId(), { force = false } = {}) {
  if (!canSync(firmId)) {
    hydrationState[firmId] = 'local';
    return Promise.resolve(false);
  }
  if (hydrationPromises[firmId] && !force) return hydrationPromises[firmId];

  hydrationState[firmId] = 'loading';
  emit(HYDRATED_EVENT, { firmId, state: 'loading' });

  const p = (async () => {
    try {
      const res = await api.firmSettings.getAll(firmId);
      const serverNs = res?.namespaces || {};
      const versions = res?.versions || {};

      // app namespace
      if ((versions.app === undefined || versions.app === null) && readJson(syncedKey(firmId))) {
        // This browser already synced the firm once, so the server copy is authoritative: an empty server
        // document means the settings were reset (possibly by another user), not that the cache is newer.
        if (!pending.has(`${firmId}|app`)) writeApp(firmId, {});
      } else if (versions.app === undefined || versions.app === null) {
        // First sync of this firm in this browser: settings older builds kept only here are migrated up once.
        const legacyRaw = readJson(appKey(firmId)) || {};
        const local = readApp(firmId);
        const toUpload = stripInternal(local);
        if (Object.keys(toUpload).length > 0) {
          await api.firmSettings.replace('app', toUpload, firmId);
        }
        if (legacyRaw.enablePasscode && /^\d{4}$/.test(String(legacyRaw.passcodePin || '')) && !res?.passcodeSet) {
          await api.firmSettings.setPasscode(String(legacyRaw.passcodePin), firmId);
          res.passcodeSet = true;
        }
      } else {
        const pendingApp = pending.get(`${firmId}|app`);
        const merged = { ...(serverNs.app || {}), ...(pendingApp?.mode === 'patch' ? pendingApp.data : {}) };
        writeApp(firmId, merged);
      }

      // other namespaces: server wins; a namespace never saved on the server keeps defaults
      ['print', 'thermal', 'pos', 'service_reminders'].forEach((ns) => {
        if (pending.has(`${firmId}|${ns}`)) return;
        writeJson(nsKey(firmId, ns), serverNs[ns] !== undefined ? serverNs[ns] : null);
      });

      // personal preferences
      const ui = res?.userPreferences?.ui;
      if (ui && typeof ui === 'object') writeJson(prefsKey(firmId), ui);

      passcodeSetByFirm[firmId] = !!res?.passcodeSet;
      writeJson(syncedKey(firmId), true);
      hydrationState[firmId] = 'ready';

      if (firmId === getActiveFirmId()) {
        const prefs = readPrefs(firmId);
        if (prefs.zoomLevel) applyAppZoom(prefs.zoomLevel);
        settingsStorage.broadcast(settingsStorage.getSettings(firmId), firmId);
        emit('taxzilla_settings_ns_updated', { firmId, ns: '*' });
      }
      emit(HYDRATED_EVENT, { firmId, state: 'ready' });
      return true;
    } catch (err) {
      hydrationState[firmId] = 'error';
      if (err?.status === 403 || err?.response?.status === 403 || err?.status === 401 || err?.response?.status === 401) {
        hydrationState[firmId] = 'forbidden';
        return false;
      }
      emit(HYDRATED_EVENT, { firmId, state: 'error', message: errorMessage(err) });
      throw err;
    } finally {
      delete hydrationPromises[firmId];
    }
  })();
  hydrationPromises[firmId] = p;
  return p;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export const settingsStorage = {
  /** All settings for a firm: defaults ⊕ stored firm settings ⊕ personal preferences. */
  getSettings(firmId = getActiveFirmId()) {
    const raw = readApp(firmId);
    const prefs = readPrefs(firmId);
    const out = { ...DEFAULT_SETTINGS, ...raw };
    delete out.__v2;
    USER_PREF_KEYS.forEach((k) => {
      if (prefs[k] !== undefined) out[k] = prefs[k];
    });
    return out;
  },

  getSetting(key, fallback = null, firmId = getActiveFirmId()) {
    const all = this.getSettings(firmId);
    if (all[key] !== undefined) return all[key];
    const alias = ALIAS_OF.get(key);
    if (alias && all[alias] !== undefined) return all[alias];
    return fallback;
  },

  updateSetting(key, val, firmId = getActiveFirmId()) {
    return this.updateSettings({ [key]: val }, firmId);
  },

  /** Applies only the keys whose value actually changes; aliases are kept in sync. */
  updateSettings(partialSettings, firmId = getActiveFirmId()) {
    const current = this.getSettings(firmId);
    const changes = {};
    const prefChanges = {};
    Object.entries(partialSettings || {}).forEach(([key, val]) => {
      if (key.startsWith('__') || FORBIDDEN_KEYS.includes(key) || key === '_firmId') return;
      if (USER_PREF_KEYS.has(key)) {
        if (!sameValue(current[key], val)) prefChanges[key] = val;
        return;
      }
      if (sameValue(current[key], val)) return;
      changes[key] = val;
      const alias = ALIAS_OF.get(key);
      if (alias) changes[alias] = val;
    });

    // Keep Multi-Currency `isBase` synchronized when `currency` is updated directly (e.g. General Settings -> Business Currency)
    if (changes.currency !== undefined && changes.currencies === undefined) {
      const currs = Array.isArray(current.currencies) && current.currencies.length > 0
        ? current.currencies
        : DEFAULT_SETTINGS.currencies;
      const matched = currs.find((c) => c.symbol === changes.currency);
      if (matched && !matched.isBase) {
        changes.currencies = currs.map((c) => ({
          ...c,
          isBase: String(c.id) === String(matched.id),
          exchangeRate: String(c.id) === String(matched.id) ? '1.0' : c.exchangeRate,
        }));
      }
    }

    Object.entries(prefChanges).forEach(([k, v]) => this.setUserPref(k, v, firmId));

    if (Object.keys(changes).length === 0) return this.getSettings(firmId);

    writeApp(firmId, { ...readApp(firmId), ...changes });
    queue(firmId, 'app', 'patch', changes);

    if (changes.repeatInvoices !== undefined) {
      emit('taxzilla_repeat_invoices_changed', !!changes.repeatInvoices);
    }

    const updated = this.getSettings(firmId);
    this.broadcast(updated, firmId);
    return updated;
  },

  /** Resets the firm's general settings (app namespace) to defaults on the server and locally. */
  resetSettings(firmId = getActiveFirmId()) {
    writeApp(firmId, {});
    pending.delete(`${firmId}|app`);
    queue(firmId, 'app', 'reset', null);
    const fresh = this.getSettings(firmId);
    this.broadcast(fresh, firmId);
    return fresh;
  },

  // ── Namespaced documents (print, thermal, pos, service_reminders) ──

  getNamespace(ns, fallback = null, firmId = getActiveFirmId()) {
    if (firmId === NO_FIRM_ID) return memoryNoFirm.ns[ns] ?? fallback;
    const v = readJson(nsKey(firmId, ns));
    return v === null || v === undefined ? fallback : v;
  },

  setNamespace(ns, value, firmId = getActiveFirmId()) {
    if (firmId === NO_FIRM_ID) memoryNoFirm.ns[ns] = value;
    else writeJson(nsKey(firmId, ns), value);
    queue(firmId, ns, 'replace', value);
    emit('taxzilla_settings_ns_updated', { firmId, ns, value });
    return value;
  },

  resetNamespace(ns, firmId = getActiveFirmId()) {
    if (firmId === NO_FIRM_ID) delete memoryNoFirm.ns[ns];
    else writeJson(nsKey(firmId, ns), null);
    pending.delete(`${firmId}|${ns}`);
    queue(firmId, ns, 'reset', null);
    emit('taxzilla_settings_ns_updated', { firmId, ns, value: null });
  },

  // ── Personal preferences (per user + firm) ──

  getUserPref(key, fallback = null, firmId = getActiveFirmId()) {
    const prefs = readPrefs(firmId);
    return prefs[key] !== undefined ? prefs[key] : fallback;
  },

  setUserPref(key, val, firmId = getActiveFirmId()) {
    const next = { ...readPrefs(firmId), [key]: val };
    if (firmId === NO_FIRM_ID) memoryNoFirm.prefs = next;
    else writeJson(prefsKey(firmId), next);
    queue(firmId, 'pref:ui', 'patch', { [key]: val });
    if (key === 'zoomLevel') applyAppZoom(val);
    this.broadcast(this.getSettings(firmId), firmId);
  },

  // ── Settings passcode (hashed on the server; never stored in the browser) ──

  isPasscodeSet(firmId = getActiveFirmId()) {
    return !!passcodeSetByFirm[firmId];
  },

  async setPasscode(pin, firmId = getActiveFirmId()) {
    if (!/^\d{4}$/.test(String(pin || ''))) throw new Error('Passcode must be exactly 4 digits');
    if (!canSync(firmId)) throw new Error('Select a firm and sign in to set a passcode');
    await api.firmSettings.setPasscode(String(pin), firmId);
    passcodeSetByFirm[firmId] = true;
    this.markPasscodeUnlocked(firmId);
  },

  async clearPasscode(firmId = getActiveFirmId()) {
    if (canSync(firmId)) await api.firmSettings.clearPasscode(firmId);
    passcodeSetByFirm[firmId] = false;
  },

  async verifyPasscode(pin, firmId = getActiveFirmId()) {
    if (!/^\d{4}$/.test(String(pin || '')) || !canSync(firmId)) return false;
    const res = await api.firmSettings.verifyPasscode(String(pin), firmId);
    return !!res?.valid;
  },

  isPasscodeUnlocked(firmId = getActiveFirmId()) {
    try {
      return sessionStorage.getItem(`taxzilla_passcode_verified_${firmId}`) === 'true';
    } catch {
      return false;
    }
  },

  markPasscodeUnlocked(firmId = getActiveFirmId()) {
    try {
      sessionStorage.setItem(`taxzilla_passcode_verified_${firmId}`, 'true');
    } catch {}
  },

  // ── Sync / hydration state ──

  hydrate(firmId = getActiveFirmId(), opts) {
    return hydrate(firmId, opts);
  },

  getHydrationState(firmId = getActiveFirmId()) {
    if (!canSync(firmId)) return 'local';
    return hydrationState[firmId] || 'idle';
  },

  getSyncStatus() {
    return syncStatus;
  },

  /** Retry any failed saves now. */
  retrySync() {
    if (flushTimer) clearTimeout(flushTimer);
    return flush();
  },

  /** Wait until queued saves are sent (used before navigation-sensitive actions and in tests). */
  async flushNow() {
    if (flushTimer) clearTimeout(flushTimer);
    await flush();
  },

  onSyncStatus(callback) {
    if (typeof window === 'undefined') return () => {};
    const handler = (e) => callback(e.detail);
    window.addEventListener(SYNC_EVENT, handler);
    return () => window.removeEventListener(SYNC_EVENT, handler);
  },

  onHydration(callback) {
    if (typeof window === 'undefined') return () => {};
    const handler = (e) => callback(e.detail);
    window.addEventListener(HYDRATED_EVENT, handler);
    return () => window.removeEventListener(HYDRATED_EVENT, handler);
  },

  /** Snapshot of only the active firm's settings (used by Backup / Download snapshot). */
  exportFirmSnapshot(firmId = getActiveFirmId()) {
    const namespaces = {};
    ['print', 'thermal', 'pos', 'service_reminders'].forEach((ns) => {
      const v = this.getNamespace(ns, null, firmId);
      if (v !== null) namespaces[ns] = v;
    });
    return {
      firmId,
      firmName: getActiveAccountName(),
      exportedAt: new Date().toISOString(),
      settings: stripInternal(readApp(firmId)),
      namespaces,
      preferences: readPrefs(firmId),
    };
  },

  // ── Multi-Currency helpers ──

  getCurrencies(firmId = getActiveFirmId()) {
    const settings = this.getSettings(firmId);
    return Array.isArray(settings.currencies) && settings.currencies.length > 0
      ? settings.currencies
      : DEFAULT_SETTINGS.currencies;
  },

  getBaseCurrency(firmId = getActiveFirmId()) {
    const currs = this.getCurrencies(firmId);
    return currs.find((c) => c.isBase) || currs[0] || { id: 1, name: 'Indian Rupee', symbol: '₹', exchangeRate: '1.0', isBase: true };
  },

  setBaseCurrency(id, firmId = getActiveFirmId()) {
    const currs = this.getCurrencies(firmId);
    const updatedCurrs = currs.map((c) => ({
      ...c,
      isBase: String(c.id) === String(id),
      exchangeRate: String(c.id) === String(id) ? '1.0' : c.exchangeRate,
    }));
    const base = updatedCurrs.find((c) => c.isBase);
    return this.updateSettings({ currencies: updatedCurrs, ...(base ? { currency: base.symbol } : {}) }, firmId);
  },

  addCurrency(newCurr, firmId = getActiveFirmId()) {
    const currs = this.getCurrencies(firmId);
    const entry = { id: Date.now(), ...newCurr };
    const updatedCurrs = [...currs, entry];
    return this.updateSettings(
      { currencies: updatedCurrs, ...(entry.isBase ? { currency: entry.symbol } : {}) },
      firmId
    );
  },

  deleteCurrency(id, firmId = getActiveFirmId()) {
    const currs = this.getCurrencies(firmId);
    const target = currs.find((c) => String(c.id) === String(id));
    if (target?.isBase) return this.getSettings(firmId);
    const updatedCurrs = currs.filter((c) => String(c.id) !== String(id));
    return this.updateSetting('currencies', updatedCurrs, firmId);
  },

  updateCurrencyRate(id, rate, firmId = getActiveFirmId()) {
    const currs = this.getCurrencies(firmId);
    const updatedCurrs = currs.map((c) =>
      String(c.id) === String(id) ? { ...c, exchangeRate: String(rate), setDate: new Date().toLocaleDateString('en-GB') } : c
    );
    return this.updateSetting('currencies', updatedCurrs, firmId);
  },

  // ── Transaction Prefixes helpers ──

  getPrefix(voucherKey, fallback = 'INV', firmId = getActiveFirmId()) {
    const prefixes = this.getSetting('prefixes', DEFAULT_SETTINGS.prefixes, firmId);
    return prefixes && prefixes[voucherKey] !== undefined ? prefixes[voucherKey] : fallback;
  },

  updatePrefix(voucherKey, prefixVal, firmId = getActiveFirmId()) {
    const currentPrefixes = this.getSetting('prefixes', DEFAULT_SETTINGS.prefixes, firmId) || {};
    const updatedPrefixes = { ...currentPrefixes, [voucherKey]: prefixVal };
    return this.updateSetting('prefixes', updatedPrefixes, firmId);
  },

  broadcast(settings, firmId = getActiveFirmId()) {
    emit(SETTINGS_EVENT, { ...settings, _firmId: firmId });
  },

  subscribe(callback) {
    if (typeof window === 'undefined') return () => {};
    const handler = (e) => {
      // Ignore updates for a firm that is no longer active (e.g. a late hydration).
      if (e.detail?._firmId && e.detail._firmId !== getActiveFirmId()) return;
      callback(e.detail);
    };
    window.addEventListener(SETTINGS_EVENT, handler);
    return () => window.removeEventListener(SETTINGS_EVENT, handler);
  },
};

// Load the active firm's settings on start-up and whenever the account, session or firm changes.
if (typeof window !== 'undefined') {
  const handleAccountOrFirmSwitch = (e) => {
    const nextFirmId = e?.detail?.firmId || getActiveFirmId();
    const fresh = settingsStorage.getSettings(nextFirmId);
    const zoom = settingsStorage.getUserPref('zoomLevel', null, nextFirmId);
    applyAppZoom(zoom || '100%');
    settingsStorage.broadcast(fresh, nextFirmId);
    hydrate(nextFirmId).catch(() => {});
  };

  window.addEventListener('taxzilla_active_firm_changed', handleAccountOrFirmSwitch);
  window.addEventListener('taxzilla_user_session_switched', handleAccountOrFirmSwitch);
  window.addEventListener('taxzilla_auth_changed', handleAccountOrFirmSwitch);

  // Security clean-up: drop keys that older builds shared between all accounts on this browser.
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (
        k === `taxzilla_settings_${NO_FIRM_ID}` ||
        k === 'taxzilla_service_reminders_status' ||
        k === 'taxzilla_pos_settings' ||
        (k && (k.startsWith('taxzilla_global_print_config_default') ||
          k.startsWith('taxzilla_print_override_default_') ||
          k.startsWith('taxzilla_print_overrides_registry_default')))
      ) {
        localStorage.removeItem(k);
      }
    }
    sessionStorage.removeItem('taxzilla_thermal_print_settings');
    sessionStorage.removeItem('taxzilla_passcode_verified');
    sessionStorage.removeItem('sale_invoice_settings');
  } catch {}

  setTimeout(() => {
    hydrate(getActiveFirmId()).catch(() => {});
  }, 0);

  // Changes made by other users or in other browsers: reload from the server when this tab regains focus
  // (at most once a minute; the documents can carry logo images, so no constant polling).
  const REFRESH_ON_FOCUS_MS = 60_000;
  let lastFocusRefresh = Date.now();
  const refreshIfStale = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (Date.now() - lastFocusRefresh < REFRESH_ON_FOCUS_MS) return;
    if (pending.size > 0 || flushing) return; // never let a reload race this tab's own unsaved changes
    lastFocusRefresh = Date.now();
    hydrate(getActiveFirmId(), { force: true }).catch(() => {});
  };
  window.addEventListener('focus', refreshIfStale);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', refreshIfStale);

  // Changes saved in another tab of this browser: its cache write arrives here as a storage event.
  window.addEventListener('storage', (e) => {
    const firmId = getActiveFirmId();
    if (!e.key || firmId === NO_FIRM_ID) return;
    if (e.key === appKey(firmId) || e.key === prefsKey(firmId)) {
      settingsStorage.broadcast(settingsStorage.getSettings(firmId), firmId);
    } else if (e.key.startsWith('taxzilla_fs_') && e.key.endsWith(`_${firmId}`)) {
      const ns = e.key.slice('taxzilla_fs_'.length, -(firmId.length + 1));
      emit('taxzilla_settings_ns_updated', { firmId, ns, value: readJson(e.key) });
    }
  });
}

export default settingsStorage;
