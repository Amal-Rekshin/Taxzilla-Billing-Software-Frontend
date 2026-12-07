/**
 * printConfigurationResolver.js
 * Centralized Global Print Configuration & Dynamic Document Customization System.
 * 
 * Implements a Two-Level Configuration Architecture:
 * - Level 1: Global Print Defaults across all 14 structured categories.
 * - Level 2: Document-Specific Overrides for any printable document type
 *   (Sales, Purchases, Statements, Reports, and Inventory).
 * 
 * Provides deep resolution:
 *   effectiveConfig = deepMerge(globalPrintConfig, docTypeOverrides)
 */

import api from '../services/api';
import { businessProfileService } from './businessProfile';
import { ALL_CUSTOMIZABLE_COLUMNS, getDefaultColumnsForDocType } from './documentDataService';
import settingsStorage, { getActiveFirmId } from './settingsStorage';

// ─── Complete Catalog of All Printable Documents ────────────────────────────
export const ALL_PRINTABLE_DOCUMENTS = [
  // Sales Module
  { key: 'sale', label: 'Sales Invoice', category: 'Sales', codePrefix: 'INV', defaultDocTitle: 'Tax Invoice' },
  { key: 'est', label: 'Estimate / Quotation', category: 'Sales', codePrefix: 'EST', defaultDocTitle: 'Estimate / Quotation' },
  { key: 'pro', label: 'Proforma Invoice', category: 'Sales', codePrefix: 'PI', defaultDocTitle: 'Proforma Invoice' },
  { key: 'pay', label: 'Payment-in Receipt', category: 'Sales', codePrefix: 'REC', defaultDocTitle: 'Payment Receipt' },
  { key: 'ord', label: 'Sales Order', category: 'Sales', codePrefix: 'SO', defaultDocTitle: 'Sale Order' },
  { key: 'dc', label: 'Delivery Challan', category: 'Sales', codePrefix: 'DC', defaultDocTitle: 'Delivery Challan' },
  { key: 'cn', label: 'Credit Note (Sale Return)', category: 'Sales', codePrefix: 'CN', defaultDocTitle: 'Credit Note' },
  { key: 'job_work', label: 'Job Work Out', category: 'Sales', codePrefix: 'JW', defaultDocTitle: 'Job Work Out Challan' },

  // Purchase Module
  { key: 'purchase_bill', label: 'Purchase Invoice / Bill', category: 'Purchase', codePrefix: 'PB', defaultDocTitle: 'Purchase Bill' },
  { key: 'purchase_order', label: 'Purchase Order', category: 'Purchase', codePrefix: 'PO', defaultDocTitle: 'Purchase Order' },
  { key: 'purchase_return', label: 'Purchase Return', category: 'Purchase', codePrefix: 'PR', defaultDocTitle: 'Purchase Return' },
  { key: 'debit_note', label: 'Debit Note', category: 'Purchase', codePrefix: 'DN', defaultDocTitle: 'Debit Note' },
  { key: 'payment_out', label: 'Payment-out Receipt', category: 'Purchase', codePrefix: 'PAY', defaultDocTitle: 'Payment Voucher' },

  { key: 'expense', label: 'Expense Voucher', category: 'Purchase', codePrefix: 'EXP', defaultDocTitle: 'Expense Voucher' },

  // Accounting vouchers
  { key: 'journal_voucher', label: 'Journal Voucher', category: 'Accounting', codePrefix: 'JV', defaultDocTitle: 'Journal Voucher' },
  { key: 'contra_voucher', label: 'Contra Voucher', category: 'Accounting', codePrefix: 'CV', defaultDocTitle: 'Contra Voucher' },

  // Other Modules
  { key: 'stock_transfer', label: 'Stock Transfer', category: 'Inventory', codePrefix: 'ST', defaultDocTitle: 'Stock Transfer Challan' },
  { key: 'stock_adjustment', label: 'Stock Adjustment', category: 'Inventory', codePrefix: 'SA', defaultDocTitle: 'Stock Adjustment Sheet' },
  { key: 'stock_movement', label: 'Stock Issue / Receipt / Movement', category: 'Inventory', codePrefix: 'SM', defaultDocTitle: 'Stock Movement' },
  { key: 'sales_report', label: 'Sales Report', category: 'Reports', codePrefix: 'RPT', defaultDocTitle: 'Sales Report' },
  { key: 'purchase_report', label: 'Purchase Report', category: 'Reports', codePrefix: 'RPT', defaultDocTitle: 'Purchase Report' },
  { key: 'gst_report', label: 'GST Report', category: 'Reports', codePrefix: 'RPT', defaultDocTitle: 'GST Report' },
  { key: 'ledger_report', label: 'Ledger Report', category: 'Reports', codePrefix: 'RPT', defaultDocTitle: 'Ledger Report' },
  { key: 'inventory_report', label: 'Inventory Report', category: 'Reports', codePrefix: 'RPT', defaultDocTitle: 'Inventory Stock Report' },
  { key: 'customer_statement', label: 'Customer Statement', category: 'Statements', codePrefix: 'STM', defaultDocTitle: 'Customer Ledger Statement' },
  { key: 'supplier_statement', label: 'Supplier Statement', category: 'Statements', codePrefix: 'STM', defaultDocTitle: 'Supplier Ledger Statement' },
  { key: 'account_statement', label: 'Account Statement', category: 'Statements', codePrefix: 'STM', defaultDocTitle: 'Account Statement' },
  { key: 'financial_report', label: 'Financial Report', category: 'Reports', codePrefix: 'FIN', defaultDocTitle: 'Profit & Loss Statement' },
];

export const PRINT_SETTINGS_SECTIONS = [
  { id: 'general', label: '1. General Print Settings', short: 'General' },
  { id: 'page_setup', label: '2. Page Setup', short: 'Page Setup' },
  { id: 'layout', label: '3. Document Layout', short: 'Layout' },
  { id: 'columns', label: '4. Column Customization', short: 'Columns' },
  { id: 'theme', label: '5. Color & Theme', short: 'Colors & Theme' },
  { id: 'header_footer', label: '6. Header & Footer', short: 'Header / Footer' },
  { id: 'typography', label: '7. Typography', short: 'Typography' },
  { id: 'table', label: '8. Table Settings', short: 'Table' },
  { id: 'tax_totals', label: '9. Tax & Totals Display', short: 'Tax & Totals' },
  { id: 'bank_payment', label: '10. Bank & Payment Details', short: 'Bank & Payment' },
  { id: 'signature', label: '11. Signature Settings', short: 'Signature' },
  { id: 'behavior', label: '12. Print Behavior', short: 'Print Behavior' },
];

// ─── Master Default Global Print Settings ───────────────────────────────────
export const DEFAULT_GLOBAL_PRINT_CONFIG = {
  // 1. General Print Settings
  format: 'pdf',
  paperSize: 'A4',
  customWidth: 210,
  customHeight: 297,
  orientation: 'Portrait',
  language: 'English',
  currency: '₹ INR',
  dateFormat: 'DD-MM-YYYY',
  numberFormat: 'Indian',
  decimalPrecision: 2,
  defaultFont: 'Inter, sans-serif',
  defaultFontSize: 'Medium',
  lineSpacing: 'Normal',

  // 2. Page Setup
  topMargin: 10,
  bottomMargin: 10,
  leftMargin: 10,
  rightMargin: 10,
  headerSpacing: 5,
  footerSpacing: 5,
  showPageNumber: true,
  showTotalPages: true,
  repeatTableHeaders: true,

  // 3. Document Layout
  documentWidth: '100%',
  contentAlignment: 'left',
  headerPosition: 'top',
  logoPosition: 'left',
  companyInfoPosition: 'left',
  customerInfoPosition: 'left',
  billingShippingLayout: 'side-by-side',
  titleAlignment: 'right',
  sectionSpacing: 12,
  tableSpacing: 12,
  footerPosition: 'bottom',

  // 4. Column Customization
  columns: ALL_CUSTOMIZABLE_COLUMNS,

  // 5. Color & Theme Customization (13 colors)
  theme: {
    primary: '#753C8D',
    secondary: '#85C041',
    headerBg: '#FAF5FF',
    headerText: '#581C87',
    tableHeaderBg: '#F3E8FF',
    tableHeaderText: '#6B21A8',
    tableBorder: '#E9D5FF',
    sectionBg: '#FAF5FF',
    sectionHeading: '#7E22CE',
    grandTotalBg: '#F3E8FF',
    grandTotalText: '#581C87',
    footerText: '#6B21A8',
    accent: '#85C041',
  },

  // 6. Header & Footer
  printCompanyLogo: true,
  printCompanyName: true,
  companyName: '',
  printAddress: true,
  addressText: '',
  printGstin: true,
  gstinText: '',
  printPan: true,
  panText: '',
  printPhone: true,
  phoneText: '',
  printEmail: true,
  emailText: '',
  websiteText: '',
  printHeader: true,
  printFooter: true,
  footerText: '',
  termsText: 'Goods once sold will not be taken back. Interest @ 18% p.a. on overdue bills.',
  printTerms: true,
  printOriginalDuplicate: true,
  documentTitle: '',
  documentSubtitle: '',

  // 7. Typography
  fontFamily: 'Inter, sans-serif',
  titleFontSize: 18,
  sectionTitleFontSize: 12,
  bodyFontSize: 10,
  tableFontSize: 9,
  footerFontSize: 8,
  fontWeight: 'normal',
  lineHeight: '1.4',

  // 8. Table Settings
  tableBorders: 'all',
  borderThickness: 1,
  alternateRowBg: false,
  minRowsItemTable: 0,
  cellPadding: 'standard',
  textWrapping: true,
  numericAlignment: 'right',
  expandTable: true,

  // 9. Tax & Totals Display
  showTaxable: true,
  showCgst: true,
  showSgst: true,
  showIgst: true,
  showCess: false,
  showDiscount: true,
  showRoundOff: true,
  showGrandTotal: true,
  showReceived: true,
  showBalance: true,
  showAmountInWords: true,
  numberingWords: 'Indian',
  showHsnSummary: true,
  amountWithDecimal: true,

  // 10. Bank & Payment Details
  showBankDetails: true,
  bankName: '',
  accountHolder: '',
  accountNo: '',
  ifsc: '',
  branch: '',
  upiId: '',
  showQrCode: true,
  paymentInstructions: 'Please pay via NEFT/RTGS or scan UPI QR code.',

  // 11. Signature Settings
  showAuthorizedSignature: true,
  signatureLabel: 'Authorised Signatory',
  signatureImage: null,
  showReceiverSignature: false,
  receiverSignatureLabel: 'Receiver Signature',
  signatureAlignment: 'right',

  // 12. Print Behavior
  defaultAction: 'print',
  thermalPaperCut: true,
  autoOpenDialog: true,
  extraSpacePdf: 0,
  printCopies: 1,

  // 13. Document Templates
  activeTemplate: 'tally',
};

// ─── Storage Keys ───────────────────────────────────────────────────────────

// Deep merge helper
export function deepMerge(target, source) {
  if (!source || typeof source !== 'object') return target;
  const output = Array.isArray(target) ? [...target] : { ...target };
  Object.keys(source).forEach((key) => {
    if (source[key] !== undefined && source[key] !== null) {
      if (
        typeof source[key] === 'object' &&
        !Array.isArray(source[key]) &&
        typeof output[key] === 'object' &&
        !Array.isArray(output[key])
      ) {
        output[key] = deepMerge(output[key], source[key]);
      } else {
        output[key] = source[key];
      }
    }
  });
  return output;
}

// ─── Storage: firm-scoped `print` namespace ({ global, overrides }) ──────────
// Stored on the server per firm via settingsStorage; nothing is shared between accounts.
// `businessId` is accepted for backward compatibility; 'default' / empty means the active firm.
function resolveFirm(businessId) {
  return !businessId || businessId === 'default' ? getActiveFirmId() : businessId;
}

function readPrintDoc(businessId) {
  const doc = settingsStorage.getNamespace('print', null, resolveFirm(businessId));
  return doc && typeof doc === 'object' ? doc : {};
}

function writePrintDoc(next, businessId) {
  settingsStorage.setNamespace('print', next, resolveFirm(businessId));
}

/** Legacy print keys kept in the firm's app settings because the invoice renderers read them. */
const LEGACY_SYNC_KEYS = {
  paperSize: 'paperSize',
  orientation: 'orientation',
  companyName: 'companyName',
  phoneText: 'phoneText',
  gstinText: 'gstinText',
  addressText: 'addressText',
  emailText: 'emailText',
  extraSpacePdf: 'extraSpacePdf',
  minRowsItemTable: 'minRowsItemTable',
  amountWithDecimal: 'amountWithDecimal',
  signatureLabel: 'signatureText',
  activeTemplate: 'selectedTemplate',
  printCompanyName: 'printCompanyName',
  printAddress: 'printAddress',
  printGstin: 'printGstin',
  printPhone: 'printPhone',
  printEmail: 'printEmail',
  printTerms: 'printTerms',
  printOriginalDuplicate: 'printOriginalDuplicate',
  expandTable: 'expandTable',
  showReceived: 'receivedAmount',
  showBalance: 'balanceAmount',
  showAmountInWords: 'showAmountInWords',
};

// ─── Global Print Configuration Accessors ───────────────────────────────────
export function getGlobalPrintConfig(businessId = 'default') {
  const firmId = resolveFirm(businessId);
  const stored = readPrintDoc(firmId).global;
  if (stored && typeof stored === 'object') {
    return deepMerge(DEFAULT_GLOBAL_PRINT_CONFIG, stored);
  }

  // Not customised yet for this firm: start from the firm's own legacy print keys.
  const legacy = settingsStorage.getSettings(firmId);
  return deepMerge(DEFAULT_GLOBAL_PRINT_CONFIG, {
    currency: legacy.currency || DEFAULT_GLOBAL_PRINT_CONFIG.currency,
    paperSize: legacy.paperSize || DEFAULT_GLOBAL_PRINT_CONFIG.paperSize,
    orientation: legacy.orientation || DEFAULT_GLOBAL_PRINT_CONFIG.orientation,
    companyName: legacy.companyName || '',
    phoneText: legacy.phoneText || '',
    gstinText: legacy.gstinText || '',
    addressText: legacy.addressText || '',
    emailText: legacy.emailText || '',
    extraSpacePdf: legacy.extraSpacePdf != null ? legacy.extraSpacePdf : 0,
    minRowsItemTable: legacy.minRowsItemTable != null ? legacy.minRowsItemTable : 0,
    amountWithDecimal: legacy.amountWithDecimal != null ? legacy.amountWithDecimal : true,
    signatureLabel: legacy.signatureText || 'Authorised Signatory',
    activeTemplate: legacy.selectedTemplate || 'tally',
    theme: legacy.themeColor ? { ...DEFAULT_GLOBAL_PRINT_CONFIG.theme, primary: legacy.themeColor } : DEFAULT_GLOBAL_PRINT_CONFIG.theme,
  });
}

export async function saveGlobalPrintConfig(config, businessId = 'default') {
  const firmId = resolveFirm(businessId);
  const merged = deepMerge(getGlobalPrintConfig(firmId), config);
  const doc = readPrintDoc(firmId);
  writePrintDoc({ ...doc, global: merged }, firmId);

  // Mirror the keys the invoice renderers read into the SAME firm's app settings.
  const legacy = {};
  Object.entries(LEGACY_SYNC_KEYS).forEach(([from, to]) => {
    if (merged[from] !== undefined) legacy[to] = merged[from];
  });
  legacy.themeColor = merged.theme?.primary || '#753C8D';
  settingsStorage.updateSettings(legacy, firmId);

  try {
    localStorage.setItem('taxzilla_template_configured', 'true');
  } catch {}

  window.dispatchEvent(new CustomEvent('taxzilla_print_config_changed', { detail: { docType: 'global', config: merged } }));
  window.dispatchEvent(new CustomEvent('taxzilla_template_updated', { detail: { docType: 'global', config: merged } }));
  return merged;
}

// ─── Document Overrides ─────────────────────────────────────────────────────
export function hasDocumentOverride(docType, businessId = 'default') {
  if (!docType || docType === 'global') return false;
  const overrides = readPrintDoc(businessId).overrides || {};
  return !!overrides[docType] && Object.keys(overrides[docType]).length > 0;
}

export function getDocumentOverride(docType, businessId = 'default') {
  if (!docType || docType === 'global') return null;
  const overrides = readPrintDoc(businessId).overrides || {};
  return overrides[docType] || null;
}

export async function saveDocumentOverride(docType, overrideConfig, businessId = 'default') {
  if (!docType || docType === 'global') return;
  const firmId = resolveFirm(businessId);
  const doc = readPrintDoc(firmId);
  const existing = (doc.overrides || {})[docType] || {};
  const merged = deepMerge(existing, overrideConfig);
  writePrintDoc({ ...doc, overrides: { ...(doc.overrides || {}), [docType]: merged } }, firmId);
  window.dispatchEvent(new CustomEvent('taxzilla_print_config_changed', { detail: { docType, config: merged } }));
  return merged;
}

export async function resetDocumentOverride(docType, businessId = 'default') {
  if (!docType || docType === 'global') return;
  const firmId = resolveFirm(businessId);
  const doc = readPrintDoc(firmId);
  const overrides = { ...(doc.overrides || {}) };
  delete overrides[docType];
  writePrintDoc({ ...doc, overrides }, firmId);
  window.dispatchEvent(new CustomEvent('taxzilla_print_config_changed', { detail: { docType, reset: true } }));
}

/** Clears every document override for the firm; the global print configuration is kept. */
export async function resetAllOverrides(businessId = 'default') {
  const firmId = resolveFirm(businessId);
  const doc = readPrintDoc(firmId);
  writePrintDoc({ ...doc, overrides: {} }, firmId);
  window.dispatchEvent(new CustomEvent('taxzilla_print_config_changed', { detail: { resetAll: true } }));
}

// ─── Centralized Configuration Resolver ─────────────────────────────────────

const DEFAULT_COLUMNS_JSON = JSON.stringify(ALL_CUSTOMIZABLE_COLUMNS);
/** The global columns count only when the firm changed them; otherwise each document type keeps its own column set. */
const isCustomisedColumns = (columns, docType = null) => {
  if (!Array.isArray(columns) || columns.length === 0) return false;
  const json = JSON.stringify(columns);
  return json !== DEFAULT_COLUMNS_JSON && !(docType && json === JSON.stringify(getDefaultColumnsForDocType(docType)));
};

/**
 * The print configuration of a document type: the firm's global settings, then that document type's own settings.
 *
 * `draft` ({ global, overrides }) resolves settings that are not saved yet; only the designer preview passes it.
 */
export function resolveEffectivePrintConfig(docType = 'sale', businessId = 'default', draft = null) {
  const firmId = resolveFirm(businessId);
  const globalConfig = draft?.global || getGlobalPrintConfig(firmId);
  const docMeta = ALL_PRINTABLE_DOCUMENTS.find((d) => d.key === docType) || { key: docType, label: docType, defaultDocTitle: 'Tax Invoice' };

  const overrides = draft ? (draft.overrides || {})[docType] : getDocumentOverride(docType, firmId);
  const hasDocOverrides = !!overrides && Object.keys(overrides).length > 0;

  const ownColumns = hasDocOverrides && isCustomisedColumns(overrides.columns, docType);
  const effectiveColumns = hasDocOverrides && Array.isArray(overrides.columns) && overrides.columns.length > 0
    ? overrides.columns
    : isCustomisedColumns(globalConfig.columns)
      ? globalConfig.columns
      : getDefaultColumnsForDocType(docType);

  let effective = { ...globalConfig, documentTitle: docMeta.defaultDocTitle };
  if (hasDocOverrides) effective = deepMerge(effective, overrides);
  effective = {
    ...effective,
    documentType: docType,
    documentLabel: docMeta.label,
    documentCategory: docMeta.category || 'Sales',
    columns: effectiveColumns,
    // Nobody chose these columns: the ones a document has no data for are left out of it.
    autoColumns: !ownColumns && !isCustomisedColumns(globalConfig.columns),
    isOverridden: hasDocOverrides,
    // The title typed for this document type. Without one the document's own standard title is printed.
    titleOverride: hasDocOverrides && overrides.documentTitle && overrides.documentTitle !== docMeta.defaultDocTitle ? overrides.documentTitle : '',
  };

  // The business profile in memory is the active firm's: another firm's configuration is never completed from it.
  if (firmId === getActiveFirmId()) {
    const profile = businessProfileService.getProfile() || {};
    const fill = (key, value) => { if (!effective[key]) effective[key] = value || ''; };
    fill('companyName', profile.businessName);
    fill('addressText', profile.businessAddress);
    fill('gstinText', profile.gstin);
    fill('phoneText', profile.phoneNumber);
    fill('emailText', profile.email);
    fill('bankName', profile.bankName);
    fill('accountNo', profile.bankAccountNo);
    fill('ifsc', profile.bankIfsc);
    fill('branch', profile.bankBranch);
    fill('upiId', profile.upiId);
    if (!effective.signatureImage && profile.signatureImage) effective.signatureImage = profile.signatureImage;
  }
  return effective;
}

/** Standard settings of a document type that belong to no firm: for a document of a firm whose settings this account may not use. */
export const standardPrintConfig = (docType) =>
  resolveEffectivePrintConfig(docType, '__no_firm__', { global: { ...DEFAULT_GLOBAL_PRINT_CONFIG, termsText: '', paymentInstructions: '' }, overrides: {} });

// ─── Validation and explicit save ───────────────────────────────────────────

const NUMBER_RULES = {
  topMargin: ['Top margin', 0, 100], bottomMargin: ['Bottom margin', 0, 100], leftMargin: ['Left margin', 0, 100], rightMargin: ['Right margin', 0, 100],
  customWidth: ['Paper width', 50, 600], customHeight: ['Paper height', 50, 900], extraSpacePdf: ['Extra space on top', 0, 100],
  decimalPrecision: ['Decimal places', 0, 4], sectionSpacing: ['Section spacing', 0, 60], minRowsItemTable: ['Minimum item rows', 0, 60],
  titleFontSize: ['Title size', 10, 40], sectionTitleFontSize: ['Section title size', 6, 20], bodyFontSize: ['Body size', 6, 20],
  tableFontSize: ['Table size', 5, 18], footerFontSize: ['Footer size', 5, 16], lineHeight: ['Line height', 1, 2.5],
  borderThickness: ['Border thickness', 0, 4], printCopies: ['Copies', 1, 10],
};

/** Problems of a print configuration as plain sentences; empty when it can be saved. */
export function validatePrintConfig(config = {}) {
  const errors = [];
  Object.entries(NUMBER_RULES).forEach(([key, [label, min, max]]) => {
    const v = config[key];
    if (v === undefined || v === null || v === '') return;
    const n = Number(v);
    if (!Number.isFinite(n) || n < min || n > max) errors.push(`${label} must be between ${min} and ${max}.`);
  });
  if (config.paperSize && !['A4', 'A5', 'Letter', 'Legal', 'Custom'].includes(config.paperSize)) errors.push('Choose a paper size from the list.');
  if (Array.isArray(config.columns) && config.columns.length && !config.columns.some((c) => c.visible !== false)) errors.push('At least one item column must be visible.');
  // A palette also carries its id and name; only its colours are checked.
  Object.keys(DEFAULT_GLOBAL_PRINT_CONFIG.theme).forEach((key) => {
    const value = config.theme?.[key];
    if (value && !/^#[0-9a-f]{3,8}$/i.test(String(value).trim())) errors.push(`The colour "${key}" is not valid.`);
  });
  return errors;
}

/** The firm's print settings as they are edited: { global, overrides }. */
export function getPrintDocument(businessId = 'default') {
  const firmId = resolveFirm(businessId);
  return { global: getGlobalPrintConfig(firmId), overrides: readPrintDoc(firmId).overrides || {} };
}

/**
 * Saves the edited print settings and waits for the server. Throws with a plain message when they are not valid or the
 * server does not accept them.
 */
export async function savePrintDocument({ global, overrides }, businessId = 'default') {
  const firmId = resolveFirm(businessId);
  const errors = [
    ...validatePrintConfig(global),
    ...Object.entries(overrides || {}).flatMap(([key, value]) => {
      const label = ALL_PRINTABLE_DOCUMENTS.find((d) => d.key === key)?.label || key;
      return validatePrintConfig(value).map((e) => `${label}: ${e}`);
    }),
  ];
  if (errors.length) throw new Error(errors.join(' '));
  if (firmId !== getActiveFirmId()) throw new Error('The active firm changed. Nothing was saved.');
  writePrintDoc({ ...readPrintDoc(firmId), overrides: overrides || {} }, firmId);
  const saved = await saveGlobalPrintConfig(global, firmId);
  await settingsStorage.flushNow();
  for (let i = 0; i < 40 && settingsStorage.getSyncStatus()?.status === 'saving'; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const sync = settingsStorage.getSyncStatus();
  if (sync?.status === 'error') throw new Error(sync.message || 'The server did not accept the print settings.');
  return saved;
}

/**
 * Computes exact pending changes between the saved print configuration and the current local draft.
 */
export function computePrintDraftDiff(savedState, draftState) {
  const savedGlobal = savedState?.regular?.global || savedState?.global || {};
  const draftGlobal = draftState?.regular?.global || draftState?.global || {};
  const savedOverrides = savedState?.regular?.overrides || savedState?.overrides || {};
  const draftOverrides = draftState?.regular?.overrides || draftState?.overrides || {};
  const savedThermal = savedState?.thermal || {};
  const draftThermal = draftState?.thermal || {};

  const globalChanged = JSON.stringify(savedGlobal) !== JSON.stringify(draftGlobal);
  const thermalChanged = JSON.stringify(savedThermal) !== JSON.stringify(draftThermal);

  const changedOverrides = [];
  const resetOverrides = [];
  const allOverrideKeys = new Set([...Object.keys(savedOverrides), ...Object.keys(draftOverrides)]);

  allOverrideKeys.forEach((docKey) => {
    const inSaved = savedOverrides[docKey];
    const inDraft = draftOverrides[docKey];
    if (inSaved && !inDraft) {
      resetOverrides.push(docKey);
    } else if (inDraft && JSON.stringify(inSaved) !== JSON.stringify(inDraft)) {
      changedOverrides.push(docKey);
    }
  });

  const resetAllOverrides = Object.keys(savedOverrides).length > 0 && Object.keys(draftOverrides).length === 0;
  const pendingCount =
    (globalChanged ? 1 : 0) +
    (thermalChanged ? 1 : 0) +
    changedOverrides.length +
    (resetAllOverrides ? (resetOverrides.length > 0 ? 1 : 0) : resetOverrides.length);

  return {
    globalChanged,
    thermalChanged,
    changedOverrides,
    resetOverrides,
    resetAllOverrides,
    pendingCount,
    isDirty: pendingCount > 0,
  };
}

/**
 * Validates and persists ONLY changed print configuration sections in a single bulk request.
 * Local cache is updated only after backend persistence succeeds.
 */
export async function savePrintConfigurationBulk(savedState, draftState, businessId = 'default') {
  const firmId = resolveFirm(businessId);
  if (firmId !== getActiveFirmId()) {
    throw new Error('The active firm changed. Nothing was saved.');
  }

  const regularDraft = draftState?.regular || draftState;
  const errors = [
    ...validatePrintConfig(regularDraft.global),
    ...Object.entries(regularDraft.overrides || {}).flatMap(([key, value]) => {
      const label = ALL_PRINTABLE_DOCUMENTS.find((d) => d.key === key)?.label || key;
      return validatePrintConfig(value).map((e) => `${label}: ${e}`);
    }),
  ];
  if (errors.length) {
    throw new Error(errors.join(' '));
  }

  const diff = computePrintDraftDiff(savedState, draftState);
  if (!diff.isDirty) {
    return { skipped: true, diff };
  }

  const bulkPayload = {};
  if (diff.globalChanged) {
    bulkPayload.global = {
      documentType: 'global',
      configJson: JSON.stringify(regularDraft.global),
      isFirmDefault: true,
    };
  }
  if (diff.thermalChanged && draftState?.thermal) {
    bulkPayload.thermal = {
      documentType: 'thermal',
      configJson: JSON.stringify(draftState.thermal),
      isFirmDefault: true,
    };
  }
  if (diff.changedOverrides.length > 0) {
    bulkPayload.overrides = {};
    diff.changedOverrides.forEach((docKey) => {
      bulkPayload.overrides[docKey] = {
        documentType: docKey,
        configJson: JSON.stringify(regularDraft.overrides[docKey]),
        isFirmDefault: true,
      };
    });
  }
  if (diff.resetAllOverrides) {
    bulkPayload.resetAllOverrides = true;
  } else if (diff.resetOverrides.length > 0) {
    bulkPayload.resetOverrides = diff.resetOverrides;
  }

  let serverRes = null;
  if (api?.printSettings?.saveBulk) {
    serverRes = await api.printSettings.saveBulk(bulkPayload);
  }

  // Update local settingsStorage cache ONLY after backend succeeds
  if (diff.globalChanged || diff.changedOverrides.length > 0 || diff.resetOverrides.length > 0 || diff.resetAllOverrides) {
    writePrintDoc({ global: regularDraft.global, overrides: regularDraft.overrides || {} }, firmId);
  }
  if (diff.thermalChanged && draftState?.thermal) {
    settingsStorage.setNamespace('thermal', draftState.thermal, firmId);
    settingsStorage.updateSetting('printerType', draftState.thermal.makeThermalDefault ? 'THERMAL' : 'REGULAR');
  }

  return { serverRes, diff };
}

export default {
  ALL_PRINTABLE_DOCUMENTS,
  PRINT_SETTINGS_SECTIONS,
  DEFAULT_GLOBAL_PRINT_CONFIG,
  getGlobalPrintConfig,
  saveGlobalPrintConfig,
  hasDocumentOverride,
  getDocumentOverride,
  saveDocumentOverride,
  resetDocumentOverride,
  resetAllOverrides,
  resolveEffectivePrintConfig,
  validatePrintConfig,
  getPrintDocument,
  savePrintDocument,
  computePrintDraftDiff,
  savePrintConfigurationBulk,
};
