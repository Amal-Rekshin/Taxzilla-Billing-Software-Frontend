/**
 * documentDataService.js
 * Maps salesStorage records to document-specific display objects for GST Model Documents.
 * Handles HSN tax summaries, amount-in-words, CGST/SGST vs IGST detection,
 * customizable column configurations and 13 dynamic theme color options with
 * PostgreSQL persistence & localStorage fallback.
 */

import { businessProfileService } from './businessProfile';
import settingsStorage, { getActiveFirmId } from './settingsStorage';
import { moneySettings } from './money';
import { classifySupply, resolveCompanyState, describeUnknownSupply } from './gstStates';

// ─── Amount in Words (Indian Numbering) ─────────────────────────────────────
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitWords(n) {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
}

function threeDigitWords(n) {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return (h ? ONES[h] + ' Hundred' + (rem ? ' ' : '') : '') + (rem ? twoDigitWords(rem) : '');
}

export function amountInWords(paiseValue) {
  const totalPaise = Math.round(Number(paiseValue) || 0);
  let rs = Math.floor(Math.abs(totalPaise) / 100);
  const ps = Math.abs(totalPaise) % 100;
  let out = '';

  const cr = Math.floor(rs / 10000000); rs %= 10000000;
  const lk = Math.floor(rs / 100000); rs %= 100000;
  const th = Math.floor(rs / 1000); rs %= 1000;

  if (cr) out += twoDigitWords(cr) + ' Crore ';
  if (lk) out += twoDigitWords(lk) + ' Lakh ';
  if (th) out += twoDigitWords(th) + ' Thousand ';
  if (rs) out += threeDigitWords(rs) + ' ';

  out = (out || 'Zero ') + 'Rupees';
  if (ps) out += ' and ' + twoDigitWords(ps) + ' Paise';
  return out + ' only';
}

// ─── Formatting Helpers ─────────────────────────────────────────────────────
export function formatCurrency(value, precision = 2) {
  const num = Number(value) || 0;
  const { symbol } = moneySettings();
  return `${symbol} ` + num.toLocaleString('en-IN', { minimumFractionDigits: precision, maximumFractionDigits: precision });
}

export function formatNumber(value, precision = 2) {
  const num = Number(value) || 0;
  return num.toLocaleString('en-IN', { minimumFractionDigits: precision, maximumFractionDigits: precision });
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  const str = String(dateStr).trim();
  if (/^\d{2}[/-]\d{2}[/-]\d{4}$/.test(str)) return str.replace(/\//g, '-');
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [y, m, d] = str.substring(0, 10).split('-');
    return `${d}-${m}-${y}`;
  }
  return str;
}

// ─── Company Profile ────────────────────────────────────────────────────────
export function getCompanyInfo() {
  const profile = businessProfileService.getProfile();
  const settings = settingsStorage.getSettings();

  return {
    name: settings.companyName || profile.businessName || '',
    address: settings.addressText || profile.businessAddress || '',
    gstin: settings.gstinText || profile.gstin || '',
    phone: settings.phoneText || profile.phoneNumber || '',
    email: settings.emailText || profile.email || '',
    state: profile.stateName || profile.state || '',
    // GSTIN first, then the saved state; '' when neither is known (never a guessed default state).
    stateCode: resolveCompanyState({
      gstin: settings.gstinText || profile.gstin,
      stateCode: profile.stateCode,
      state: profile.stateName || profile.state,
    }).code,
    bankName: profile.bankName || '',
    bankAccountNo: profile.bankAccountNo || '',
    bankIfsc: profile.bankIfsc || '',
    upiId: profile.upiId || '',
    logoImage: profile.logoImage || null,
    signatureImage: profile.signatureImage || null,
  };
}

// ─── GST Type Detection ─────────────────────────────────────────────────────
/**
 * Full classification of a record against a company:
 * { type: 'INTRA' | 'INTER' | 'UNKNOWN', companyStateCode, supplyStateCode, reason }.
 *
 * Supply state: "(NN)" in the place of supply, a bare 2-digit code, a state name, then the first
 * two digits of the buyer's GSTIN. Company state: its GSTIN first, then the saved state.
 * A state that cannot be resolved gives 'UNKNOWN', never a guessed INTRA.
 */
export function classifyRecordSupply(record, company) {
  return classifySupply({
    company,
    placeOfSupply: record?.stateOfSupply || record?.placeOfSupply || record?.placeOfSupplyStateCode,
    partyState: record?.partyState,
    partyStateCode: record?.partyStateCode,
    partyGstin: record?.partyGstin || record?.buyerGstin || record?.gstin,
  });
}

export function resolveGstType(record, company) {
  return classifyRecordSupply(record, company).type;
}

/**
 * GST type of a document, with the saved totals taking precedence over the state check: when the server
 * stored IGST the document is INTER, when it stored CGST + SGST it is INTRA. Only a document without a
 * stored split (an unsaved preview, or a nil-tax one) is classified from its states.
 */
export function resolveDocumentGstType(record, company) {
  const supply = classifyRecordSupply(record, company);
  let gstType = supply.type;
  const storedCgst = toNum(record?.cgstTotal);
  const storedSgst = toNum(record?.sgstTotal);
  const storedIgst = toNum(record?.igstTotal);
  const hasStoredSplit = storedCgst !== undefined || storedSgst !== undefined || storedIgst !== undefined;
  if (hasStoredSplit) {
    if ((storedIgst || 0) > 0) gstType = 'INTER';
    else if ((storedCgst || 0) + (storedSgst || 0) > 0) gstType = 'INTRA';
  }
  return { gstType, supply, hasStoredSplit, storedCgst, storedSgst, storedIgst };
}

/** The warning to show next to a document whose GST type cannot be determined, else ''. */
export function getGstTypeWarning(record, company) {
  return describeUnknownSupply(classifyRecordSupply(record, company));
}

// ─── Reference Model Sample Records ─────────────────────────────────────────
export const MODEL_SAMPLE_ITEMS = [
  {
    category: 'Pharmacy',
    name: 'Paracetamol 500 mg tablets',
    code: 'PH-001',
    hsn: '3004',
    description: 'Strip of 15 tablets',
    serial: '-',
    batch: 'PCM-2611A',
    model: '-',
    mfg: '10/2026',
    exp: '09/2028',
    size: '15s',
    unit: 'Strip',
    mrp: 35.0,
    price: 25.0,
    taxPercent: 5,
    quantity: 100,
    discountAmount: 875.0,
    taxableAmount: 2500.0,
    taxAmount: 125.0,
    amount: 2625.0,
  },
  {
    category: 'Devices',
    name: 'Digital BP monitor',
    code: 'DV-014',
    hsn: '9018',
    description: 'Upper-arm, with cuff',
    serial: 'BP220-884213',
    batch: 'BT-0926',
    model: 'BP-220',
    mfg: '09/2026',
    exp: '-',
    size: 'Adult',
    unit: 'Pcs',
    mrp: 2832.0,
    price: 1800.0,
    taxPercent: 18,
    quantity: 2,
    discountAmount: 1416.0,
    taxableAmount: 3600.0,
    taxAmount: 648.0,
    amount: 4248.0,
  },
  {
    category: 'Hygiene',
    name: 'Hand sanitizer gel',
    code: 'HY-207',
    hsn: '3808',
    description: '70% alcohol gel',
    serial: '-',
    batch: 'SN-4410',
    model: 'HS-500',
    mfg: '10/2026',
    exp: '10/2028',
    size: '500 ml',
    unit: 'Btl',
    mrp: 147.5,
    price: 100.0,
    taxPercent: 18,
    quantity: 24,
    discountAmount: 708.0,
    taxableAmount: 2400.0,
    taxAmount: 432.0,
    amount: 2832.0,
  },
];

export const MODEL_SAMPLE_DOCUMENTS = {
  sale: {
    id: 'sample-sale-1',
    docNo: 'INV-2026-0147',
    date: '20-11-2026',
    dueDate: '04-12-2026',
    paymentTerms: 'Net 14 days',
    partyName: 'Annai Health Care Pvt Ltd',
    billingAddress: '45, Lake View Road, Pune, Maharashtra 411004\nGSTIN 27AAACA5678K1Z2',
    shippingAddress: 'Annai Health Care, Warehouse 2\nPlot 9, Industrial Estate, Pune 411019',
    stateOfSupply: 'Maharashtra (27)',
    partyPhone: '98450 11223',
    items: MODEL_SAMPLE_ITEMS,
    taxableTotal: 8500.0,
    totalTax: 1205.0,
    totalDiscount: 2999.0,
    roundOff: 0.0,
    total: 9705.0,
    received: 0.0,
    balance: 9705.0,
    notes: 'Goods once sold will not be taken back. Interest at 18% p.a. on overdue bills.',
  },
  est: {
    id: 'sample-est-1',
    docNo: 'EST-2026-0042',
    date: '20-11-2026',
    dueDate: '30-11-2026',
    paymentTerms: 'Valid for 10 days',
    partyName: 'Annai Health Care Pvt Ltd',
    billingAddress: '45, Lake View Road, Pune, Maharashtra 411004',
    shippingAddress: 'Annai Health Care, Warehouse 2\nPlot 9, Industrial Estate, Pune 411019',
    stateOfSupply: 'Maharashtra (27)',
    partyPhone: '98450 11223',
    items: MODEL_SAMPLE_ITEMS,
    taxableTotal: 8500.0,
    totalTax: 1205.0,
    totalDiscount: 2999.0,
    roundOff: 0.0,
    total: 9705.0,
    received: 0.0,
    balance: 9705.0,
    notes: 'This quotation is subject to inventory availability upon confirmation.',
  },
  pro: {
    id: 'sample-pro-1',
    docNo: 'PI-2026-0031',
    date: '20-11-2026',
    dueDate: '27-11-2026',
    paymentTerms: '100% advance against PI',
    partyName: 'Annai Health Care Pvt Ltd',
    billingAddress: '45, Lake View Road, Pune, Maharashtra 411004',
    shippingAddress: 'Annai Health Care, Warehouse 2\nPlot 9, Industrial Estate, Pune 411019',
    stateOfSupply: 'Maharashtra (27)',
    partyPhone: '98450 11223',
    items: MODEL_SAMPLE_ITEMS,
    taxableTotal: 8500.0,
    totalTax: 1205.0,
    totalDiscount: 2999.0,
    roundOff: 0.0,
    total: 9705.0,
    received: 0.0,
    balance: 9705.0,
    notes: 'Proforma Invoice. Goods will be dispatched upon receipt of advance payment.',
  },
  pay: {
    id: 'sample-pay-1',
    docNo: 'REC-2026-0089',
    date: '20-11-2026',
    paymentMode: 'UPI',
    referenceNo: 'UPI/6123 4455 7788',
    againstInvoice: 'INV-2026-0147',
    againstInvoiceDate: '20-11-2026',
    partyName: 'Annai Health Care Pvt Ltd',
    billingAddress: '45, Lake View Road, Pune, Maharashtra 411004',
    shippingAddress: '',
    stateOfSupply: 'Maharashtra (27)',
    partyPhone: '98450 11223',
    taxableTotal: 8500.0,
    totalTax: 1205.0,
    total: 9705.0,
    received: 9705.0,
    balance: 0.0,
    notes: 'Received with thanks via UPI. Payment credited to bank account.',
  },
  ord: {
    id: 'sample-ord-1',
    docNo: 'SO-2026-0056',
    date: '20-11-2026',
    dueDate: '25-11-2026',
    paymentTerms: '30 days from dispatch',
    poNo: 'PO-AHC-8821',
    partyName: 'Annai Health Care Pvt Ltd',
    billingAddress: '45, Lake View Road, Pune, Maharashtra 411004',
    shippingAddress: 'Annai Health Care, Warehouse 2\nPlot 9, Industrial Estate, Pune 411019',
    stateOfSupply: 'Maharashtra (27)',
    partyPhone: '98450 11223',
    items: MODEL_SAMPLE_ITEMS,
    taxableTotal: 8500.0,
    totalTax: 1205.0,
    totalDiscount: 2999.0,
    roundOff: 0.0,
    total: 9705.0,
    received: 0.0,
    balance: 9705.0,
    notes: 'Confirmed Sale Order awaiting dispatch.',
  },
  dc: {
    id: 'sample-dc-1',
    docNo: 'DC-2026-0019',
    date: '20-11-2026',
    vehicleNo: 'MH-12-AB-4455',
    poNo: 'SO-2026-0056',
    partyName: 'Annai Health Care Pvt Ltd',
    billingAddress: '45, Lake View Road, Pune, Maharashtra 411004',
    shippingAddress: 'Annai Health Care, Warehouse 2\nPlot 9, Industrial Estate, Pune 411019',
    stateOfSupply: 'Maharashtra (27)',
    partyPhone: '98450 11223',
    items: MODEL_SAMPLE_ITEMS,
    taxableTotal: 8500.0,
    totalTax: 1205.0,
    totalDiscount: 2999.0,
    roundOff: 0.0,
    total: 9705.0,
    received: 0.0,
    balance: 9705.0,
    notes: 'Delivery Challan. Goods supplied, tax invoice to follow.',
  },
  cn: {
    id: 'sample-cn-1',
    docNo: 'CN-2026-0012',
    date: '20-11-2026',
    againstInvoice: 'INV-2026-0147',
    reason: 'Damaged outer packaging returned',
    partyName: 'Annai Health Care Pvt Ltd',
    billingAddress: '45, Lake View Road, Pune, Maharashtra 411004',
    shippingAddress: '',
    stateOfSupply: 'Maharashtra (27)',
    partyPhone: '98450 11223',
    items: [MODEL_SAMPLE_ITEMS[0]],
    taxableTotal: 2500.0,
    totalTax: 125.0,
    totalDiscount: 875.0,
    roundOff: 0.0,
    total: 2625.0,
    received: 0.0,
    balance: 2625.0,
    notes: 'Credit Note issued against Invoice INV-2026-0147. Amount credited to customer ledger.',
  },
};

// ─── Number helpers ─────────────────────────────────────────────────────────
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Number, or undefined when the value is missing / blank / not numeric (0 is a real value). */
export const toNum = (v) => {
  if (v === null || v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

const isInclusiveLabel = (label) => /^(with tax|inclusive|tax inclusive|incl)/i.test(String(label || '').trim());

/** Splits a line's tax into CGST + SGST (intra) or IGST (inter). CGST + SGST always equals the tax. */
export function splitTax(taxAmount, gstType) {
  if (gstType === 'INTER') return { cgst: 0, sgst: 0, igst: round2(taxAmount) };
  if (gstType === 'INTRA') {
    const cgst = round2(taxAmount / 2);
    return { cgst, sgst: round2(taxAmount - cgst), igst: 0 };
  }
  return { cgst: 0, sgst: 0, igst: 0 };
}

// ─── Map Record Items to Display Rows ───────────────────────────────────────
/**
 * Maps a saved record's lines to display rows.
 *
 * Money values come from the stored (backend) taxable / tax / total whenever they are present, so a
 * printed document always agrees with the saved one. Only when a line has no stored values (an
 * unsaved preview) are they computed, honouring whether the entered price already includes tax:
 *   inclusive:  taxable = qty × price ÷ (1 + tax%)      shown price with tax = price
 *   exclusive:  taxable = qty × price                    shown price with tax = price × (1 + tax%)
 */
export function mapItemRows(record, gstType = 'INTRA') {
  const rows = record.rows || record.items || record.tableRows || [];
  if (rows.length === 0) return [];

  const docInclusive = record.priceIncludesTax !== undefined
    ? Boolean(record.priceIncludesTax)
    : isInclusiveLabel(record.priceTaxType);

  // Prices arrive as numbers (saved lines) or as the form's display text ("231", "₹ 231.00").
  const moneyOf = (v) => {
    const n = parseFloat(String(v ?? '').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  };
  const priceOf = (r) => moneyOf(r.sellingPrice) || moneyOf(r.price) || moneyOf(r.rate) || moneyOf(r.pricePerUnit);
  const nameOf = (r) => String(r.name || r.itemName || r.item || '').trim();

  return rows.filter(r => {
    const name = nameOf(r);
    const qty = Number(r.quantity || r.qty || 0);
    const price = priceOf(r);
    return name && (qty > 0 || price > 0);
  }).map((r, idx) => {
    const qty = Number(r.quantity || r.qty || 1);
    const price = priceOf(r);
    const mrp = Number(r.mrp || r.originalPrice || price);
    const taxPercent = Number(r.taxPercent || r.taxRate || r.tax || 0);
    const discountAmount = Number(r.discountAmount || r.discount || 0);
    const inclusive = r.priceIncludesTax !== undefined && r.priceIncludesTax !== null
      ? Boolean(r.priceIncludesTax)
      : (r.taxIncluded !== undefined ? Boolean(r.taxIncluded) : docInclusive);
    const factor = 1 + taxPercent / 100;

    // Computed values (only used when the line carries no stored ones).
    const gross = qty * price;
    const computedTaxable = round2(inclusive ? (gross - discountAmount) / factor : gross - discountAmount);
    const computedTax = round2(computedTaxable * taxPercent / 100);

    const storedTaxable = toNum(r.taxableAmount);
    const taxableAmount = storedTaxable !== undefined && (storedTaxable !== 0 || computedTaxable === 0)
      ? storedTaxable
      : computedTaxable;

    const storedCgst = toNum(r.cgst);
    const storedSgst = toNum(r.sgst);
    const storedIgst = toNum(r.igst);
    const storedSplitSum = (storedCgst || 0) + (storedSgst || 0) + (storedIgst || 0);
    const storedTax = toNum(r.taxAmount);
    const taxAmount = storedTax !== undefined && storedTax > 0
      ? storedTax
      : (storedSplitSum > 0 ? round2(storedSplitSum) : computedTax);

    // Use the stored CGST / SGST / IGST when they add up to the tax; otherwise split by supply type.
    const splitIsStored = storedSplitSum > 0 && Math.abs(storedSplitSum - taxAmount) < 0.015;
    const split = splitIsStored
      ? { cgst: storedCgst || 0, sgst: storedSgst || 0, igst: storedIgst || 0 }
      : splitTax(taxAmount, gstType);

    const storedAmount = toNum(r.amount ?? r.total ?? r.lineTotal);
    const amount = storedAmount !== undefined && storedAmount > 0 ? storedAmount : round2(taxableAmount + taxAmount);

    return {
      sno: idx + 1,
      id: r.id,
      cessAmount: Number(r.cessAmount || 0),
      category: r.category || r.itemCategory || '',
      name: nameOf(r),
      code: r.itemCode || r.code || '',
      hsn: r.hsn || r.hsnSac || r.hsnCode || '',
      description: r.description || r.desc || '',
      serial: r.serialNo || r.serial || '-',
      batch: r.batchNo || r.batch || '-',
      model: r.model || '-',
      mfg: r.mfgDate || r.mfg || '-',
      exp: r.expDate || r.exp || '-',
      size: r.size || r.variant || '-',
      unit: r.unit || r.uom || 'Pcs',
      mrp,
      quantity: qty,
      price,
      taxPercent,
      discountAmount,
      discountPercent: mrp > 0 ? ((mrp - price) / mrp * 100) : 0,
      taxableAmount,
      taxAmount,
      cgstAmount: split.cgst,
      sgstAmount: split.sgst,
      igstAmount: split.igst,
      amount,
      priceIncludesTax: inclusive,
      // An inclusive price already carries the tax; an exclusive one gets it added.
      priceWithTax: inclusive ? price : round2(price * factor),
    };
  });
}

// ─── HSN Summary ────────────────────────────────────────────────────────────
export function computeHsnSummary(itemRows, gstType) {
  const hsnMap = {};

  itemRows.forEach(row => {
    const hsn = row.hsn || 'N/A';
    if (!hsnMap[hsn]) {
      hsnMap[hsn] = { hsn, taxable: 0, rate: row.taxPercent, cgst: 0, sgst: 0, igst: 0 };
    }
    hsnMap[hsn].taxable += row.taxableAmount;
    const hasSplit = row.cgstAmount !== undefined || row.sgstAmount !== undefined || row.igstAmount !== undefined;
    const split = hasSplit
      ? { cgst: row.cgstAmount || 0, sgst: row.sgstAmount || 0, igst: row.igstAmount || 0 }
      : splitTax(row.taxAmount, gstType);
    hsnMap[hsn].cgst += split.cgst;
    hsnMap[hsn].sgst += split.sgst;
    hsnMap[hsn].igst += split.igst;
  });

  const rows = Object.values(hsnMap);
  const totals = rows.reduce((acc, r) => ({
    taxable: acc.taxable + r.taxable,
    cgst: acc.cgst + r.cgst,
    sgst: acc.sgst + r.sgst,
    igst: acc.igst + r.igst,
  }), { taxable: 0, cgst: 0, sgst: 0, igst: 0 });

  return { rows, totals };
}

// ─── Map a Transaction Record to Document Display Data ──────────────────────
export function mapRecordToDocument(record, docType, company) {
  if (!record) return null;

  const { gstType, supply, hasStoredSplit, storedCgst, storedSgst, storedIgst } = resolveDocumentGstType(record, company);

  const itemRows = mapItemRows(record, gstType);
  const hsnSummary = computeHsnSummary(itemRows, gstType);

  const totalQty = itemRows.reduce((s, r) => s + r.quantity, 0);
  const rowsTax = itemRows.reduce((s, r) => s + r.taxAmount, 0);
  const taxableTotal = Number(record.taxableTotal || hsnSummary.totals.taxable || 0);
  const totalTax = hasStoredSplit
    ? (storedCgst || 0) + (storedSgst || 0) + (storedIgst || 0)
    : Number(record.totalTax || rowsTax || 0);
  const totalDiscount = Number(record.discountTotal || itemRows.reduce((s, r) => s + r.discountAmount, 0));
  const roundOff = Number(record.roundOff || record.roundOffAmount || 0);
  const grandTotal = Number(record.total || record.grandTotal || (taxableTotal + totalTax + roundOff));
  const received = Number(record.received || record.paidAmount || record.paid || 0);
  const balance = grandTotal - received;

  const split = hasStoredSplit
    ? { cgst: storedCgst || 0, sgst: storedSgst || 0, igst: storedIgst || 0 }
    : splitTax(totalTax, gstType);

  const partyName = record.partyName || record.party || record.customerName || '';
  const billingAddress = record.billingAddress || record.address || '';
  const shippingAddress = record.shippingAddress || '';
  const stateOfSupply = record.stateOfSupply || record.placeOfSupply || '';

  const gstTypeLabel = gstType === 'INTER'
    ? 'Inter-state supply: IGST'
    : gstType === 'INTRA'
      ? 'Intra-state supply: CGST + SGST'
      : 'GST type not determined: state of supply missing';

  return {
    docType,
    gstType,
    gstWarning: gstType === 'UNKNOWN' && totalTax > 0 ? describeUnknownSupply(supply) : '',
    docNo: record.docNo || record.invoiceNo || record.invoiceNum || record.estimateNo || record.orderNo || record.challanNo || record.refNo || '',
    date: formatDate(record.date || record.rawDate),
    dueDate: formatDate(record.dueDate),
    paymentTerms: record.paymentTerms || '',
    time: record.time || record.invoiceTime || '',
    poNo: record.poNo || '',
    poDate: formatDate(record.poDate),

    partyName,
    billingAddress,
    shippingAddress,
    partyPhone: record.phone || record.phoneNo || '',

    stateOfSupply,
    gstTypeLabel,

    itemRows,
    totalQty,

    taxableTotal,
    cgstTotal: split.cgst,
    sgstTotal: split.sgst,
    igstTotal: split.igst,
    totalTax,
    totalDiscount,
    roundOff,
    grandTotal,
    received,
    balance,

    hsnSummary,
    amountWords: amountInWords(Math.round(grandTotal * 100)),

    notes: record.notes || '',
    terms: record.terms || '',
    paymentMode: record.paymentMode || record.paymentType || '',

    vehicleNo: record.vehicleNo || '',
    transportDetails: record.transportDetails || '',
    ewayBillNo: record.ewayBillNo || '',

    againstInvoice: record.againstInvoice || record.refInvoice || '',
    againstInvoiceDate: formatDate(record.againstInvoiceDate || record.refInvoiceDate || ''),
    reason: record.reason || record.returnReason || '',

    _raw: record,
  };
}

// ─── 24 Complete Customizable Columns Catalog ───────────────────────────────
export const ALL_CUSTOMIZABLE_COLUMNS = [
  { key: 'item_index', label: '#', align: 'left', width: '3%', visible: true, format: 'number', precision: 0 },
  { key: 'category_item_code', label: 'Category / item / code', align: 'left', width: '22%', visible: true, format: 'text' },
  { key: 'category', label: 'Category', align: 'left', width: '10%', visible: false, format: 'text' },
  { key: 'item_name', label: 'Item Name', align: 'left', width: '18%', visible: false, format: 'text' },
  { key: 'item_code', label: 'Item Code', align: 'left', width: '8%', visible: false, format: 'text' },
  { key: 'hsn_sac', label: 'HSN', align: 'left', width: '6%', visible: true, format: 'text' },
  { key: 'desc_model_size', label: 'Description / model / size', align: 'left', width: '16%', visible: true, format: 'text' },
  { key: 'description', label: 'Description', align: 'left', width: '14%', visible: false, format: 'text' },
  { key: 'model_size', label: 'Model / Size', align: 'left', width: '8%', visible: false, format: 'text' },
  { key: 'serial_batch', label: 'Serial / batch no.', align: 'left', width: '12%', visible: true, format: 'text' },
  { key: 'mfg_exp', label: 'Mfg / exp date', align: 'left', width: '10%', visible: true, format: 'text' },
  { key: 'mrp_disc', label: 'MRP / disc. on MRP', align: 'right', width: '10%', visible: true, format: 'currency', precision: 2 },
  { key: 'mrp', label: 'MRP', align: 'right', width: '8%', visible: false, format: 'currency', precision: 2 },
  { key: 'discount_pct', label: 'Discount %', align: 'right', width: '7%', visible: false, format: 'percent', precision: 2 },
  { key: 'qty_unit', label: 'Qty / unit', align: 'right', width: '7%', visible: true, format: 'number', precision: 0 },
  { key: 'quantity', label: 'Quantity', align: 'right', width: '6%', visible: false, format: 'number', precision: 0 },
  { key: 'unit', label: 'Unit', align: 'center', width: '5%', visible: false, format: 'text' },
  { key: 'price_tax', label: 'Price per unit / with tax', align: 'right', width: '12%', visible: true, format: 'currency', precision: 2 },
  { key: 'unit_price', label: 'Price Per Unit', align: 'right', width: '9%', visible: false, format: 'currency', precision: 2 },
  { key: 'taxable_amount', label: 'Taxable Amount', align: 'right', width: '10%', visible: false, format: 'currency', precision: 2 },
  { key: 'discount_amount', label: 'Discount amount', align: 'right', width: '9%', visible: true, format: 'currency', precision: 2 },
  { key: 'tax_rate_amount', label: 'Tax % / tax amount', align: 'right', width: '10%', visible: true, format: 'currency', precision: 2 },
  { key: 'cgst_pct', label: 'CGST %', align: 'right', width: '6%', visible: false, format: 'percent', precision: 2 },
  { key: 'cgst_amount', label: 'CGST Amount', align: 'right', width: '8%', visible: false, format: 'currency', precision: 2 },
  { key: 'sgst_pct', label: 'SGST %', align: 'right', width: '6%', visible: false, format: 'percent', precision: 2 },
  { key: 'sgst_amount', label: 'SGST Amount', align: 'right', width: '8%', visible: false, format: 'currency', precision: 2 },
  { key: 'igst_pct', label: 'IGST %', align: 'right', width: '6%', visible: false, format: 'percent', precision: 2 },
  { key: 'igst_amount', label: 'IGST Amount', align: 'right', width: '8%', visible: false, format: 'currency', precision: 2 },
  { key: 'total_amount', label: 'Amount', align: 'right', width: '10%', visible: true, format: 'currency', precision: 2 },
];

// ─── Default Columns Per Document Type ──────────────────────────────────────
export function getDefaultColumnsForDocType(docType) {
  const base = JSON.parse(JSON.stringify(ALL_CUSTOMIZABLE_COLUMNS));
  switch (docType) {
    case 'sale':
      return base.map(c => ({
        ...c,
        visible: ['item_index', 'category_item_code', 'hsn_sac', 'desc_model_size', 'serial_batch', 'mfg_exp', 'mrp_disc', 'qty_unit', 'price_tax', 'discount_amount', 'tax_rate_amount', 'total_amount'].includes(c.key),
      }));
    case 'est':
      return base.map(c => ({
        ...c,
        visible: ['item_index', 'category_item_code', 'hsn_sac', 'desc_model_size', 'qty_unit', 'price_tax', 'discount_amount', 'tax_rate_amount', 'total_amount'].includes(c.key),
      }));
    case 'pro':
      return base.map(c => ({
        ...c,
        visible: ['item_index', 'category_item_code', 'hsn_sac', 'desc_model_size', 'qty_unit', 'price_tax', 'discount_amount', 'tax_rate_amount', 'total_amount'].includes(c.key),
      }));
    case 'ord':
      return base.map(c => ({
        ...c,
        visible: ['item_index', 'category_item_code', 'hsn_sac', 'desc_model_size', 'qty_unit', 'price_tax', 'discount_amount', 'tax_rate_amount', 'total_amount'].includes(c.key),
      }));
    case 'dc':
      return base.map(c => ({
        ...c,
        visible: ['item_index', 'category_item_code', 'hsn_sac', 'desc_model_size', 'serial_batch', 'mfg_exp', 'qty_unit'].includes(c.key),
      }));
    case 'cn':
      return base.map(c => ({
        ...c,
        visible: ['item_index', 'category_item_code', 'hsn_sac', 'desc_model_size', 'qty_unit', 'price_tax', 'tax_rate_amount', 'total_amount'].includes(c.key),
      }));
    default:
      return base;
  }
}

// ─── 13 Dynamic Theme Color Definitions & Presets ───────────────────────────
export const COLOR_FIELDS = [
  { key: 'primary', label: 'Primary Color', description: 'Main document theme color' },
  { key: 'secondary', label: 'Secondary Color', description: 'Supporting theme and banner color' },
  { key: 'headerBg', label: 'Header Background Color', description: 'Company/document header background' },
  { key: 'headerText', label: 'Header Text Color', description: 'Company name and header titles' },
  { key: 'tableHeaderBg', label: 'Table Header Background Color', description: 'Product table header background' },
  { key: 'tableHeaderText', label: 'Table Header Text Color', description: 'Product table heading text' },
  { key: 'tableBorder', label: 'Table Border Color', description: 'Table borders, grid lines and separators' },
  { key: 'sectionBg', label: 'Section Background Color', description: 'Customer & shipping box background' },
  { key: 'sectionHeading', label: 'Section Heading Color', description: 'Section title text color' },
  { key: 'grandTotalBg', label: 'Total / Grand Total Background Color', description: 'Total amount highlight background' },
  { key: 'grandTotalText', label: 'Total / Grand Total Text Color', description: 'Total amount text color' },
  { key: 'footerText', label: 'Footer Text Color', description: 'Footer & notes information text' },
  { key: 'accent', label: 'Accent Color', description: 'Highlights, tags, labels and important values' },
];

export const PREDEFINED_PALETTES = {
  default: {
    id: 'default',
    name: 'Model Document Neutral',
    primary: '#111111',
    secondary: '#e6f4ea',
    headerBg: '#ffffff',
    headerText: '#111111',
    tableHeaderBg: '#f1efe8',
    tableHeaderText: '#444444',
    tableBorder: '#cccccc',
    sectionBg: '#ffffff',
    sectionHeading: '#555555',
    grandTotalBg: '#ffffff',
    grandTotalText: '#111111',
    footerText: '#555555',
    accent: '#753C8D',
  },
  purple: {
    id: 'purple',
    name: 'Taxzilla Purple',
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
  blue: {
    id: 'blue',
    name: 'Professional Blue',
    primary: '#2563EB',
    secondary: '#DBEAFE',
    headerBg: '#EFF6FF',
    headerText: '#1E40AF',
    tableHeaderBg: '#DBEAFE',
    tableHeaderText: '#1E3A8A',
    tableBorder: '#BFDBFE',
    sectionBg: '#F8FAFC',
    sectionHeading: '#1D4ED8',
    grandTotalBg: '#DBEAFE',
    grandTotalText: '#1E3A8A',
    footerText: '#475569',
    accent: '#2563EB',
  },
  green: {
    id: 'green',
    name: 'Corporate Green',
    primary: '#15803D',
    secondary: '#DCFCE7',
    headerBg: '#F0FDF4',
    headerText: '#166534',
    tableHeaderBg: '#DCFCE7',
    tableHeaderText: '#14532D',
    tableBorder: '#BBF7D0',
    sectionBg: '#F0FDF4',
    sectionHeading: '#15803D',
    grandTotalBg: '#DCFCE7',
    grandTotalText: '#14532D',
    footerText: '#475569',
    accent: '#16A34A',
  },
  black: {
    id: 'black',
    name: 'Elegant Black',
    primary: '#18181B',
    secondary: '#E4E4E7',
    headerBg: '#F4F4F5',
    headerText: '#09090B',
    tableHeaderBg: '#E4E4E7',
    tableHeaderText: '#18181B',
    tableBorder: '#D4D4D8',
    sectionBg: '#FAFAFA',
    sectionHeading: '#27272A',
    grandTotalBg: '#E4E4E7',
    grandTotalText: '#09090B',
    footerText: '#52525B',
    accent: '#09090B',
  },
  red: {
    id: 'red',
    name: 'Classic Red',
    primary: '#B91C1C',
    secondary: '#FEE2E2',
    headerBg: '#FEF2F2',
    headerText: '#991B1B',
    tableHeaderBg: '#FEE2E2',
    tableHeaderText: '#7F1D1D',
    tableBorder: '#FECACA',
    sectionBg: '#FEF2F2',
    sectionHeading: '#B91C1C',
    grandTotalBg: '#FEE2E2',
    grandTotalText: '#7F1D1D',
    footerText: '#475569',
    accent: '#DC2626',
  },
  grey: {
    id: 'grey',
    name: 'Minimal Grey',
    primary: '#525252',
    secondary: '#F5F5F5',
    headerBg: '#FAFAFA',
    headerText: '#262626',
    tableHeaderBg: '#F5F5F5',
    tableHeaderText: '#404040',
    tableBorder: '#E5E5E5',
    sectionBg: '#FAFAFA',
    sectionHeading: '#525252',
    grandTotalBg: '#F5F5F5',
    grandTotalText: '#171717',
    footerText: '#737373',
    accent: '#525252',
  },
};

export function getDefaultThemeForDocType(docType) {
  return JSON.parse(JSON.stringify(PREDEFINED_PALETTES.default));
}

// ─── Custom Theme Presets Persistence ───────────────────────────────────────
const THEME_PRESETS_KEY = 'taxzilla_doc_theme_presets_';
/** Presets belong to one firm: without a firm given, the active one. */
const presetKey = (businessId) => `${THEME_PRESETS_KEY}${businessId || getActiveFirmId() || 'default'}`;

export function getSavedThemePresets(businessId) {
  try {
    const raw = localStorage.getItem(presetKey(businessId));
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return [];
}

export function saveCustomThemePreset(preset, businessId) {
  const list = getSavedThemePresets(businessId);
  const filtered = list.filter(p => p.id !== preset.id);
  filtered.push(preset);
  localStorage.setItem(presetKey(businessId), JSON.stringify(filtered));
  return filtered;
}

export function deleteCustomThemePreset(presetId, businessId) {
  const list = getSavedThemePresets(businessId);
  const filtered = list.filter(p => p.id !== presetId);
  localStorage.setItem(presetKey(businessId), JSON.stringify(filtered));
  return filtered;
}

// ─── Document Type Configurations ───────────────────────────────────────────
export const DOC_TYPE_CONFIG = {
  sale: {
    key: 'sale',
    tab: 'Sale invoice',
    title: 'Tax invoice',
    sub: 'Original for recipient',
    partyLabel: 'Bill to',
    sign: 'Authorised signatory',
    showReceived: true,
    showBalance: true,
    showBank: true,
    getMetaFields: (doc) => [
      ['Invoice no.', doc.docNo],
      ['Date', doc.date],
      ['Due date', doc.dueDate || doc.date],
      ['Terms', doc.paymentTerms || '-'],
    ],
    getExtraRows: (doc) => [
      ['Received', doc.received],
      ['Balance due', doc.balance],
    ],
  },
  est: {
    key: 'est',
    tab: 'Estimate / quotation',
    title: 'Estimate / quotation',
    sub: 'Not a tax invoice',
    partyLabel: 'Quotation for',
    sign: 'Authorised signatory',
    showReceived: false,
    showBalance: false,
    showBank: false,
    getMetaFields: (doc) => [
      ['Estimate no.', doc.docNo],
      ['Date', doc.date],
      ['Valid until', doc.dueDate || '-'],
      ['Prepared by', 'Sales desk'],
    ],
    getExtraRows: () => [],
  },
  pro: {
    key: 'pro',
    tab: 'Proforma invoice',
    title: 'Proforma invoice',
    sub: 'Not a tax invoice',
    partyLabel: 'Bill to',
    sign: 'Authorised signatory',
    showReceived: false,
    showBalance: false,
    showBank: true,
    getMetaFields: (doc) => [
      ['Proforma no.', doc.docNo],
      ['Date', doc.date],
      ['Valid until', doc.dueDate || '-'],
      ['Payment', doc.paymentTerms || '-'],
    ],
    getExtraRows: (doc) => [['Advance payable', doc.grandTotal]],
  },
  pay: {
    key: 'pay',
    tab: 'Payment-in',
    title: 'Payment receipt',
    sub: 'Payment-in',
    partyLabel: 'Received from',
    sign: 'Authorised signatory',
    isPayment: true,
    showReceived: false,
    showBalance: false,
    showBank: false,
    getMetaFields: (doc) => [
      ['Receipt no.', doc.docNo],
      ['Date', doc.date],
      ['Mode', doc.paymentMode || '-'],
      ['Reference', doc._raw?.referenceNo || doc._raw?.transactionRef || '-'],
    ],
    getExtraRows: () => [],
  },
  ord: {
    key: 'ord',
    tab: 'Sale order',
    title: 'Sale order',
    sub: 'Confirmed, awaiting dispatch',
    partyLabel: 'Customer',
    sign: 'Authorised signatory',
    showReceived: false,
    showBalance: false,
    showBank: false,
    getMetaFields: (doc) => [
      ['Order no.', doc.docNo],
      ['Date', doc.date],
      ['Delivery by', doc.dueDate || '-'],
      ['Customer PO', doc.poNo || '-'],
    ],
    getExtraRows: (doc) => doc.received > 0
      ? [['Advance received', doc.received], ['Balance on delivery', doc.balance]]
      : [],
  },
  dc: {
    key: 'dc',
    tab: 'Delivery challan',
    title: 'Delivery challan',
    sub: 'Goods supplied, invoice to follow',
    partyLabel: 'Deliver to',
    sign: 'Receiver signature',
    showReceived: false,
    showBalance: false,
    showBank: false,
    getMetaFields: (doc) => [
      ['Challan no.', doc.docNo],
      ['Date', doc.date],
      ['Vehicle no.', doc.vehicleNo || '-'],
      ['Against order', doc.poNo || doc.againstInvoice || '-'],
    ],
    getExtraRows: () => [],
  },
  cn: {
    key: 'cn',
    tab: 'Credit note',
    title: 'Credit note',
    sub: 'Sale return',
    partyLabel: 'Credit to',
    sign: 'Authorised signatory',
    showReceived: false,
    showBalance: false,
    showBank: false,
    getMetaFields: (doc) => [
      ['Credit note no.', doc.docNo],
      ['Date', doc.date],
      ['Against invoice', doc.againstInvoice || '-'],
      ['Reason', doc.reason || '-'],
    ],
    getExtraRows: (doc) => [['Credited to account', doc.grandTotal]],
  },
};

// ─── Storage Data Accessors with Fallback Model Documents ──────────────────
export function getRecordsForDocType(docType, salesStorage) {
  let stored = [];
  try {
    switch (docType) {
      case 'sale': stored = salesStorage.getSaleInvoices() || []; break;
      case 'est': stored = salesStorage.getEstimates() || []; break;
      case 'pro': stored = salesStorage.getProformas() || []; break;
      case 'pay': stored = salesStorage.getPaymentsIn() || []; break;
      case 'ord': stored = salesStorage.getSaleOrders() || []; break;
      case 'dc': stored = salesStorage.getDeliveryChallans() || []; break;
      case 'cn': stored = salesStorage.getSaleReturns() || []; break;
      default: stored = [];
    }
  } catch (e) {
    stored = [];
  }

  // If real records exist, return real records!
  if (stored && stored.length > 0) {
    return stored;
  }

  // When no records exist in storage yet, fallback to the reference model document!
  const fallback = MODEL_SAMPLE_DOCUMENTS[docType];
  // Marked, so it is drawn with a SAMPLE watermark and never mistaken for a document of the firm.
  return fallback ? [{ ...fallback, __sample: true, linesLoaded: true }] : [];
}

export default {
  amountInWords,
  formatCurrency,
  formatNumber,
  formatDate,
  getCompanyInfo,
  resolveGstType,
  computeHsnSummary,
  mapRecordToDocument,
  ALL_CUSTOMIZABLE_COLUMNS,
  getDefaultColumnsForDocType,
  COLOR_FIELDS,
  PREDEFINED_PALETTES,
  getDefaultThemeForDocType,
  getSavedThemePresets,
  saveCustomThemePreset,
  deleteCustomThemePreset,
  DOC_TYPE_CONFIG,
  getRecordsForDocType,
};
