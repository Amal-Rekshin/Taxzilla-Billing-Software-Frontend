/**
 * Document data for printing.
 *
 * Reads a saved record (or an unsaved form) and returns what the document says: numbers, dates, parties, lines, totals.
 * Amounts are the stored ones; only a line or total that has no stored value (an unsaved preview) is worked out. Nothing
 * is ever invented: a missing value is left out of the document.
 */
import partiesStorage from '../utils/partiesStorage';
import settingsStorage, { DEFAULT_SETTINGS } from '../utils/settingsStorage';
import { businessProfileService } from '../utils/businessProfile';
import { computeHsnSummary, mapItemRows, resolveDocumentGstType, splitTax } from '../utils/documentDataService';
import { isCancelledInvoice } from '../utils/invoiceActionGuards';
import { describeUnknownSupply, getGstStateName, resolveStateCode } from '../utils/gstStates';
import { resolveInvoiceUpiQr } from '../utils/invoiceUpiQr';
import { formatAmountInWords } from '../utils/numberToWords';
import { documentKeyOf, documentTypeOf, resolveDocumentKey } from './documentTypes';
import { fileBaseOf, firstNumber, firstText, formatDate, numberOf } from './documentFormat';

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function findParty(record, name) {
  try {
    const parties = partiesStorage.getParties?.() || [];
    const wanted = name.trim().toLowerCase();
    return (
      (record.partyId && parties.find((p) => String(p?.id) === String(record.partyId))) ||
      (wanted && parties.find((p) => String(p?.name || '').trim().toLowerCase() === wanted)) ||
      null
    );
  } catch {
    return null;
  }
}

/** The lines of a record as they were saved; job work has raw materials and charges instead of items. */
function rawLines(record) {
  const lists = [record.items, record.rows, record.tableRows].filter(Array.isArray);
  const lines = lists.find((l) => l.length > 0) || [];
  if (lines.length || !Array.isArray(record.rawMaterials)) return lines;
  return [
    ...record.rawMaterials.map((m) => ({
      ...m, name: m.name || m.item, qty: m.qty, unit: m.unit, price: m.price,
      amount: firstNumber(m.amount) ?? round2((numberOf(m.qty) || 0) * (numberOf(m.price) || 0)),
    })),
    ...(Array.isArray(record.additionalCosts) ? record.additionalCosts : []).map((c) => ({
      name: c.name || 'Processing charge', qty: 1, price: c.amount, amount: numberOf(c.amount) || 0,
    })),
  ];
}

const cleanCell = (v) => (v === '-' || v === 'ALL' ? '' : v || '');

function buildLines(record, gstType) {
  const out = [];
  rawLines(record).forEach((raw) => {
    // One line at a time: the shared mapper keeps stored taxable / tax / total values as they are.
    const m = mapItemRows({ ...record, items: undefined, tableRows: undefined, rows: [{ ...raw, quantity: numberOf(raw.quantity ?? raw.qty) ?? 1, qty: numberOf(raw.qty ?? raw.quantity) ?? 1 }] }, gstType)[0];
    if (!m || !m.name) return;
    const extra = (() => {
      try {
        return raw.extraDataJson ? JSON.parse(raw.extraDataJson) || {} : {};
      } catch {
        return {};
      }
    })();
    out.push({
      ...m,
      sno: out.length + 1,
      category: cleanCell(m.category),
      serial: cleanCell(m.serial), batch: cleanCell(m.batch), model: cleanCell(m.model),
      mfg: cleanCell(m.mfg), exp: cleanCell(m.exp), size: cleanCell(m.size),
      description: m.description === m.name ? '' : cleanCell(m.description),
      unit: firstText(raw.unit, raw.uom) === 'NONE' ? '' : firstText(raw.unit, raw.uom),
      // MRP is printed only when the line has one; it is not the price.
      mrp: firstNumber(raw.mrp, raw.originalPrice) || null,
      freeQty: numberOf(raw.freeQty) || 0,
      count: numberOf(raw.count) || 0,
      discountPercent: firstNumber(raw.discountPercent) || 0,
      mrpDiscount: firstNumber(raw.discOnMrp, extra.discOnMrp) || 0,
    });
  });
  return out;
}

function companyFrom(config, profile) {
  return {
    name: firstText(config.companyName, profile.businessName, profile.name),
    address: firstText(config.addressText, profile.businessAddress, profile.address),
    gstin: firstText(config.gstinText, profile.gstin),
    pan: firstText(config.panText, profile.pan),
    phone: firstText(config.phoneText, profile.phoneNumber, profile.phone),
    email: firstText(config.emailText, profile.email, profile.emailId),
    website: firstText(config.websiteText),
    logo: config.logoImage || profile.logoImage || '',
  };
}

/** "Maharashtra (27)" from a name, a code or both. */
function stateLabel(record) {
  const text = firstText(record.stateOfSupply, record.placeOfSupply, record.placeOfSupplyStateCode);
  const code = resolveStateCode(text) || resolveStateCode(record.placeOfSupplyStateCode);
  if (!code) return text;
  return `${getGstStateName(code) || text} (${code})`;
}

const COPY_LABELS = ['Original for Recipient', 'Duplicate for Transporter', 'Triplicate for Supplier'];

/**
 * @param {object} record  a saved record or an unsaved form
 * @param {string} type    the screen's type name
 * @param {object} config  the resolved print configuration of that type (resolveEffectivePrintConfig)
 */
export function buildDocumentModel(record = {}, type = 'sale', config = {}) {
  const key = resolveDocumentKey(type, record);
  const def = documentTypeOf(key);
  if (def.kind === 'ledger') return buildLedgerModel(record, key, config);

  // A shared document shows only what its own firm shared; nothing of the signed-in firm may be added to it.
  const shared = record.__sharedFirm || null;
  const profile = shared ? {} : businessProfileService.getProfile() || {};
  const settings = shared ? {} : settingsStorage.getSettings() || {};
  const company = shared ? { ...companyFrom({}, {}), name: firstText(shared.name), gstin: firstText(shared.gstin) } : companyFrom(config, profile);
  const partyName = firstText(record.partyName, record.party, record.customerName, record.billingName, record.vendorName);
  const party = shared ? null : findParty(record, partyName);

  const companyTax = { gstin: company.gstin, stateCode: profile.stateCode, state: profile.stateName || profile.state };
  const taxRecord = {
    ...record,
    partyGstin: firstText(record.partyGstin, record.buyerGstin, record.gstin, party?.gstin),
    partyState: firstText(record.partyState, party?.state),
    partyStateCode: firstText(record.partyStateCode, party?.stateCode),
  };
  const { gstType, supply, hasStoredSplit, storedCgst, storedSgst, storedIgst } = resolveDocumentGstType(taxRecord, companyTax);

  const lines = def.kind === 'voucher' ? [] : buildLines(record, gstType);
  const hsn = def.hsn && lines.some((l) => l.taxAmount > 0 || l.taxPercent > 0) ? computeHsnSummary(lines, gstType) : null;
  const lineTax = round2(lines.reduce((s, l) => s + l.taxAmount, 0));
  const lineTaxable = round2(lines.reduce((s, l) => s + l.taxableAmount, 0));
  const lineTotal = round2(lines.reduce((s, l) => s + l.amount, 0));

  const cess = firstNumber(record.cessAmount, record.cessTotal) || 0;
  const tax = hasStoredSplit
    ? round2((storedCgst || 0) + (storedSgst || 0) + (storedIgst || 0))
    : firstNumber(record.totalTax, record.overallTaxAmount, record.taxTotal, record.taxAmount) || lineTax;
  const split = hasStoredSplit
    ? { cgst: storedCgst || 0, sgst: storedSgst || 0, igst: storedIgst || 0 }
    : lines.some((l) => l.cgstAmount || l.igstAmount) && Math.abs(tax - lineTax) < 0.02
      ? {
          cgst: round2(lines.reduce((s, l) => s + l.cgstAmount, 0)),
          sgst: round2(lines.reduce((s, l) => s + l.sgstAmount, 0)),
          igst: round2(lines.reduce((s, l) => s + l.igstAmount, 0)),
        }
      : splitTax(tax, gstType);
  const taxable = firstNumber(record.taxableTotal, record.taxableAmount) || lineTaxable;
  const discount = firstNumber(record.discountTotal, record.overallDiscountAmount, record.discountAmount, record.discount)
    ?? round2(lines.reduce((s, l) => s + l.discountAmount, 0));
  const roundOff = firstNumber(record.roundOff, record.roundOffAmount) || 0;
  const storedTotal = firstNumber(record.total, record.grandTotal, record.totalAmount, record.totalCost, record.grandTotalCost, record.amount, record.receivedAmount, record.paidAmount);
  const total = storedTotal !== null && (storedTotal !== 0 || lineTotal === 0)
    ? storedTotal
    : round2((lineTotal || taxable + tax) + cess + roundOff);
  const received = firstNumber(record.received, record.receivedAmount, record.paidAmount, record.paid, record.advance)
    ?? (String(record.status || '').toLowerCase() === 'paid' ? total : 0);
  const balance = firstNumber(record.balance) ?? Math.max(0, round2(total - received));

  const billing = firstText(record.billingAddress, record.address, record.partyAddress, party?.billingAddress, party?.address);
  const shipping = firstText(record.shippingAddress, party?.shippingAddress);
  const partyExtra = [1, 2, 3, 4]
    .filter((i) => settings[`partyField_${i}_print`])
    .map((i) => {
      const alias = { 1: [record.contactPerson, party?.contactPerson], 2: [record.pan, record.panNumber, party?.pan], 3: [record.area, record.region], 4: [record.registrationDate] }[i];
      return [settings[`partyField_${i}_name`], firstText(record[`additionalField${i}_value`], ...alias, party?.[`additionalField${i}_value`])];
    })
    .filter(([label, value]) => label && value)
    .map(([label, value]) => `${label}: ${value}`);

  const supplyText = stateLabel(record);
  const parties = [{
    label: def.partyLabel || 'Party',
    name: partyName,
    address: billing,
    lines: [
      taxRecord.partyGstin ? `GSTIN: ${taxRecord.partyGstin}` : '',
      firstText(record.phone, record.phoneNo, record.contactNo, party?.phone) ? `Phone: ${firstText(record.phone, record.phoneNo, record.contactNo, party?.phone)}` : '',
      ...partyExtra,
    ].filter(Boolean),
  }];
  const showShipping = def.kind !== 'voucher' && config.billingShippingLayout !== 'billing-only' && settings.printShippingAddress !== false && def.side === 'sale';
  const shipName = firstText(record.shippingName, record.shipToName);
  if (showShipping && (shipping || shipName)) {
    parties.push({ label: 'Ship To', name: shipName || partyName, address: shipping, lines: supplyText ? [`Place of supply: ${supplyText}`] : [] });
  } else if (supplyText && def.kind !== 'voucher') {
    parties[0].lines.push(`Place of supply: ${supplyText}`);
  }

  const docNo = firstText(
    ...(def.kind === 'voucher' ? [record.receiptNo] : []), record.docNo, record.jobNo, record.invoiceNo, record.invoiceNum, record.billNo, record.billNumber,
    record.estimateNumber, record.estimateNo, record.proformaNo, record.challanNo, record.orderNo, record.poNo, record.returnNo, record.expenseNo,
    record.receiptNo, record.refNo, record.number,
  );
  const date = formatDate(firstText(record.date, record.invoiceDate, record.billDate, record.rawDate), config);
  const due = formatDate(firstText(record.dueDate, record.deliveryDate, record.returnDate), config);
  const meta = [
    [def.numberLabel || 'Number', docNo],
    ['Date', date],
    ...(def.kind === 'voucher'
      ? [['Payment Mode', firstText(record.paymentMode, record.paymentType)], ['Reference', cleanCell(firstText(record.referenceNo, record.transactionRef, record.chequeRefNo))], ['Account', firstText(record.accountName)]]
      : [
          ['Time', firstText(record.time, record.invoiceTime)],
          [def.dueLabel || 'Due Date', due],
          ['Terms', firstText(record.paymentTerms)],
          ['PO No.', key === 'purchase_order' ? '' : firstText(record.poNo)],
          ['PO Date', formatDate(record.poDate, config)],
          ['Against Invoice', firstText(record.againstInvoice, record.refInvoice, record.returnInvoiceNo, record.originalInvoiceNo)],
          ['Reason', firstText(record.reason, record.returnReason)],
          ['E-Way Bill', firstText(record.ewayBillNo, record.eWayBillNumber)],
          ['Vehicle No.', firstText(record.vehicleNo, record.vehicleNumber)],
          ['Transport', firstText(record.transportDetails, record.transportName)],
          ['Category', key === 'expense' ? firstText(record.categoryName, record.category) : ''],
          ['Reverse Charge', record.reverseCharge === true ? 'Yes' : ''],
          ['IRN', firstText(record.irn)],
        ]),
  ].filter(([, v]) => v);

  const money = def.kind === 'items';
  const totals = [];
  const add = (id, label, value, opts = {}) => totals.push({ id, label, value, ...opts });
  if (def.kind === 'voucher') {
    const settled = firstNumber(record.totalSettled);
    add('total', def.amountLabel, total, { strong: true });
    if (discount > 0) add('discount', 'Settlement Discount', discount);
    if (settled !== null && discount > 0) add('settled', 'Total Settled', settled);
  } else if (money) {
    if (lines.length && taxable > 0) add('taxable', 'Taxable Amount', taxable);
    if (discount > 0) add('discount', 'Total Discount', discount);
    if (split.cgst > 0) add('cgst', 'CGST', split.cgst);
    if (split.sgst > 0) add('sgst', 'SGST', split.sgst);
    if (split.igst > 0) add('igst', 'IGST', split.igst);
    // The tax is known but its split is not (state of supply missing): print it as one figure, never guess the split.
    if (tax > 0 && !split.cgst && !split.sgst && !split.igst) add('gst', 'GST', tax);
    if (cess > 0) add('cess', 'Cess', cess);
    const tcs = firstNumber(record.tcsAmount) || 0;
    if (tcs > 0) add('tcs', 'TCS', tcs);
    if (roundOff) add('roundOff', 'Round Off', roundOff);
    add('total', 'Grand Total', total, { strong: true });
    if (def.received && received > 0) add('received', def.receivedLabel || 'Received Amount', received);
    if (def.received) add('balance', 'Balance Due', balance, { strong: balance > 0 });
  }

  const qrPayee = company.name;
  let qr = null;
  if (def.qr && !shared) {
    if (record.paymentQrDataUrl) {
      qr = { image: record.paymentQrDataUrl, amount: firstNumber(record.paymentQrAmount) ?? balance, upiId: '' };
    } else {
      const offline = resolveInvoiceUpiQr({ amountDue: balance > 0 ? balance : 0, docNo, payeeName: qrPayee, documentUpiId: record.upiId || config.upiId, profileUpiId: profile.upiId });
      if (offline.qrDataUrl) qr = { image: offline.qrDataUrl, amount: offline.amount, upiId: offline.upiId };
    }
  }

  const bankPairs = [
    ['Bank', firstText(config.bankName, profile.bankName)],
    ['A/C Holder', firstText(config.accountHolder)],
    ['A/C No.', firstText(config.accountNo, profile.bankAccountNo)],
    ['IFSC', firstText(config.ifsc, profile.bankIfsc)],
    ['Branch', firstText(config.branch, profile.bankBranch)],
    ['UPI ID', firstText(config.upiId, profile.upiId)],
  ].filter(([, v]) => v);

  const customTitle = transactionName(settings, type) || transactionName(settings, key);
  const cancelled = isCancelledInvoice(record);

  return {
    key,
    kind: def.kind,
    // A cancelled document says so on every copy.
    title: `${titleOf(config, key, firstText(record.docTitle, record.documentTitle, customTitle))}${cancelled ? ' - Cancelled' : ''}`,
    subtitle: def.subtitle || '',
    copyLabels: def.copies ? COPY_LABELS : null,
    docNo,
    date,
    dueDate: due,
    fileBase: fileBaseOf(`${docNo || titleOf(config, key)}`),
    company,
    partyName,
    partyPhone: firstText(record.phone, record.phoneNo, record.contactNo, party?.phone),
    meta,
    parties: partyName || billing ? parties : [],
    lines,
    totalQty: lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0),
    totalFreeQty: lines.reduce((s, l) => s + (Number(l.freeQty) || 0), 0),
    gstType,
    gstWarning: def.kind === 'items' && gstType === 'UNKNOWN' && tax > 0 ? describeUnknownSupply(supply) : '',
    hsn,
    totals,
    total,
    received,
    balance,
    partyBalance: firstNumber(record.currentBalance, party?.currentBalance, party?.balance),
    saved: discount,
    words: def.kind === 'goods' ? '' : formatAmountInWords(total, config.numberingWords === 'Western' || config.numberingWords === 'English' ? 'English' : 'Indian'),
    allocations: def.kind === 'voucher' ? allocationsOf(record) : [],
    paymentMode: firstText(record.paymentMode, record.paymentType),
    bank: def.bank ? bankPairs : [],
    paymentInstructions: def.bank ? firstText(config.paymentInstructions) : '',
    qr,
    notes: firstText(record.notes, record.description === partyName ? '' : record.description),
    terms: def.terms ? firstText(record.terms, config.termsText, settings.termsAndConditionsText) : firstText(record.terms),
    signatureImage: config.signatureImage || profile.signatureImage || '',
    receiver: Boolean(def.receiver) || Boolean(settings.printReceivedBy),
    watermark: cancelled ? 'CANCELLED' : firstText(record.__sample ? 'SAMPLE' : ''),
    sections: null,
  };
}

/** The name the firm gave a transaction (Settings → Transactions); the untouched standard names do not count. */
const TRANSACTION_NAME_KEYS = { est: 'estimate', pro: 'proforma', dc: 'challan', cn: 'creditNote', purchase_order: 'purchaseOrder' };
function transactionName(settings, type) {
  const name = TRANSACTION_NAME_KEYS[type] || type;
  const given = firstText(settings.transactionNames?.[name]);
  return given && given !== DEFAULT_SETTINGS.transactionNames?.[name] ? given : '';
}

/** The title: the document's own override, the name the firm gave the transaction, then the standard one. */
function titleOf(config, key, custom = '') {
  const override = firstText(config.titleOverride);
  return override || custom || documentTypeOf(key).title;
}

function allocationsOf(record) {
  const names = new Map();
  try {
    (record.allocationDetails || []).forEach((a) => names.set(String(a.transactionId || a.id), a));
  } catch { /* none */ }
  const entries = Array.isArray(record.allocations)
    ? record.allocations.map((a) => [firstText(a.docNo, a.invoiceNo, a.transactionNumber, a.number), firstNumber(a.amount, a.allocatedAmount), a.date])
    : Object.entries(record.allocations || {}).map(([id, amount]) => [firstText(names.get(id)?.docNo, names.get(id)?.number), numberOf(amount), names.get(id)?.date]);
  if (!entries.length && firstText(record.againstInvoice)) entries.push([firstText(record.againstInvoice), firstNumber(record.total, record.amount), record.againstInvoiceDate]);
  return entries.filter(([no, amount]) => no && amount).map(([no, amount, date]) => ({ no, amount, date: date || '' }));
}

/** The voucher's own type ("General"); a document key ("journal") is not printed. */
const ledgerType = (type) => (documentKeyOf(type) ? '' : type);

/** Journal and contra vouchers: debit / credit lines. */
function buildLedgerModel(record, key, config) {
  const def = documentTypeOf(key);
  const profile = businessProfileService.getProfile() || {};
  const amountOf = (r, side) => firstNumber(r[`${side}Amount`], r[side]) ?? (String(r.type || '').toLowerCase() === side ? numberOf(r.amount) : null) ?? 0;
  const rows = (record.rows || record.lines || record.entries || []).map((r) => ({
    account: firstText(r.account, r.accountName, r.ledger, r.description),
    number: firstText(r.accountNumber),
    note: firstText(r.description) === firstText(r.account, r.accountName) ? '' : firstText(r.description, r.narration),
    debit: amountOf(r, 'debit'),
    credit: amountOf(r, 'credit'),
  })).filter((r) => r.account || r.debit || r.credit);
  const debit = round2(rows.reduce((s, r) => s + r.debit, 0));
  const credit = round2(rows.reduce((s, r) => s + r.credit, 0));
  const total = firstNumber(record.totalAmount, record.total) || debit;
  const docNo = firstText(record.voucherNo, record.docNo, record.refNo, record.number);
  const date = formatDate(firstText(record.entryDate, record.date), config);
  return {
    key,
    kind: 'ledger',
    title: titleOf(config, key),
    subtitle: '',
    copyLabels: null,
    docNo,
    date,
    fileBase: fileBaseOf(docNo || def.title),
    company: companyFrom(config, profile),
    partyName: '',
    meta: [
      [def.numberLabel, docNo],
      ['Date', date],
      ['Effective Date', formatDate(record.effectiveDate, config) === date ? '' : formatDate(record.effectiveDate, config)],
      ['Reference', firstText(record.referenceNo, record.reference)],
      ['Batch', [firstText(record.batch), firstText(record.batchLine)].filter(Boolean).join(' / ')],
      ['Type', firstText(record.voucherType, ledgerType(record.type))],
      ['Company', firstText(record.accountingCompany)],
      ['Description', firstText(record.narration, record.notes) ? firstText(record.description) : ''],
    ].filter(([, v]) => v),
    parties: [],
    lines: [],
    ledger: { rows, debit, credit, hasNumbers: rows.some((r) => r.number) },
    totals: [{ id: 'total', label: 'Total Amount', value: total, strong: true }],
    total,
    words: formatAmountInWords(total, 'Indian'),
    allocations: [],
    bank: [],
    qr: null,
    notes: firstText(record.narration, record.notes, record.description),
    terms: '',
    signatureImage: config.signatureImage || profile.signatureImage || '',
    receiver: false,
    watermark: '',
    sections: null,
  };
}

/**
 * Reports and statements: free tables. `report` is the report document of features/reports/actions/reportDocument.js:
 * { title, description, company, filters, summary, sections, watermark, generatedAt, fileBase }.
 */
export function buildReportModel(report = {}, config = {}) {
  const profile = businessProfileService.getProfile() || {};
  const own = companyFrom(config, profile);
  // A shared report names the firm it belongs to; that firm's own data is all it may show.
  const given = report.company || {};
  const foreign = report.foreignFirm === true;
  const company = foreign
    ? { name: firstText(given.name), gstin: firstText(given.gstin), address: '', phone: '', email: '', pan: '', website: '', logo: '' }
    : { ...own, name: firstText(config.companyName, given.name, own.name), gstin: firstText(config.gstinText, given.gstin, own.gstin) };
  const generated = (report.generatedAt || new Date()).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return {
    key: config.documentType || 'financial_report',
    kind: 'report',
    title: firstText(report.title) || 'Report',
    subtitle: `Generated ${generated}`,
    copyLabels: null,
    docNo: '',
    date: '',
    fileBase: report.fileBase || fileBaseOf(report.title || 'Report'),
    company,
    partyName: '',
    meta: [],
    parties: [],
    lines: [],
    totals: [],
    words: '',
    allocations: [],
    bank: [],
    qr: null,
    notes: '',
    terms: '',
    signatureImage: '',
    receiver: false,
    watermark: firstText(report.watermark),
    description: firstText(report.description),
    filters: (report.filters || []).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== ''),
    summary: report.summary || [],
    sections: report.sections || [],
    figureHtml: report.figureSvg || '',
  };
}

export { COPY_LABELS };
