/**
 * The one place every Preview, Print, PDF, Download, Share and Bulk Print button goes through.
 *
 * 1. the saved document is loaded by its id, so it is complete and current;
 * 2. the firm's print configuration is resolved;
 * 3. data + configuration are laid out into pages (documentLayout.js);
 * 4. those pages are shown, printed or written into a PDF.
 *
 * Nothing here changes a record: it only reads and draws.
 */
import { resolveDocumentLoad, applyLoadedDocument } from '../hooks/useFullDocument';
import accountsStorage from '../utils/accountsStorage';
import { getDocumentOverride, hydratePrintBundle, resolveEffectivePrintConfig, standardPrintConfig } from '../utils/printConfigurationResolver';
import salesStorage, {
  fetchFullDocument, mapBackendExpenseToFrontend, mapBackendJobWorkToFrontend, mapBackendPaymentInToFrontend, mapBackendPaymentOutToFrontend,
} from '../utils/salesStorage';
import api, { isSharedPortalMode } from '../services/api';
import settingsStorage, { getActiveFirmId, isServerFirmId } from '../utils/settingsStorage';
import { fileBaseOf } from './documentFormat';
import { createDocumentFrame, joinLayouts, layoutBody, layoutCss, layoutDocument, printCss, quickLayout, waitForAssets, writeFrame } from './documentLayout';
import { buildDocumentModel, buildReportModel, COPY_LABELS } from './documentModel';
import { buildPdf } from './documentPdf';
import { documentKeyOf, documentTypeOf, reportDocumentKey, resolveDocumentKey } from './documentTypes';
import { layoutThermal, quickThermalLayout } from './thermalLayout';
import { getThermalSettings } from './thermalSettings';

/* ───────────────────────────── Settings and data ───────────────────────────── */

const REFRESH_AFTER_MS = 60000;
const REFRESH_WAIT_MS = 1000;
const QR_WAIT_MS = 1200;
const refreshedAt = new Map();
let settingsRevision = 0;

if (typeof window !== 'undefined') {
  const bumpRevision = () => {
    settingsRevision += 1;
  };
  ['taxzilla_print_config_changed', 'taxzilla_settings_ns_updated', 'taxzilla_settings_updated', 'taxzilla_active_firm_changed']
    .forEach((ev) => window.addEventListener(ev, bumpRevision));
}

/** Reads the firm's settings and resolved print bundle from the server, without blocking when cached settings are already ready. */
async function freshSettings() {
  const firmId = getActiveFirmId();
  if (!isServerFirmId(firmId) || isSharedPortalMode()) return;
  const state = settingsStorage.getHydrationState(firmId);
  if (state === 'local' || state === 'forbidden') return;
  if (state === 'ready') {
    if (Date.now() - (refreshedAt.get(firmId) || 0) >= REFRESH_AFTER_MS) {
      refreshedAt.set(firmId, Date.now());
      Promise.resolve(settingsStorage.hydrate(firmId, { force: true })).catch(() => null);
    }
    Promise.resolve(hydratePrintBundle({ roleScope: 'USER', firmId })).catch(() => null);
    return;
  }
  refreshedAt.set(firmId, Date.now());
  await Promise.race([
    Promise.all([
      Promise.resolve(settingsStorage.hydrate(firmId, { force: false })).catch(() => null),
      Promise.resolve(hydratePrintBundle({ roleScope: 'USER', firmId })).catch(() => null),
    ]),
    new Promise((resolve) => setTimeout(resolve, REFRESH_WAIT_MS)),
  ]);
}

/** A document is only ever drawn with its own firm's settings. */
export function assertActiveFirm(record) {
  // A shared document (Accountant & CA portal) is drawn with no firm's settings at all.
  if (record?.__sharedFirm) return;
  const owner = String(record?.businessId || record?.firmId || '');
  const active = String(getActiveFirmId() || '');
  if (owner && isServerFirmId(owner) && isServerFirmId(active) && owner !== active) {
    throw new Error('This document belongs to another firm. Switch to that firm to preview or print it.');
  }
}

/**
 * Adds the invoice's active payment QR (if it has one, and only while it asks for the current balance), so the QR is on
 * the document wherever it is opened. A document never fails because of it.
 */
async function withPaymentQr(record, type) {
  if (!record || record.paymentQrDataUrl || record.__qrChecked || record.__sharedFirm || isSharedPortalMode()) return record;
  if (resolveDocumentKey(type, record) !== 'sale' || !isServerFirmId(record.id) || /^(cancelled|canceled|void|paid)$/i.test(String(record.status || ''))) {
    return { ...record, __qrChecked: true };
  }
  try {
    const qrPromise = (async () => {
      const view = await api.paymentGateway.invoiceQr.get(record.id);
      const qr = view?.qr;
      if (!qr || qr.status !== 'ACTIVE' || qr.stale || !qr.imageAvailable) return { ...record, __qrChecked: true };
      const blob = await api.paymentGateway.invoiceQr.image(record.id);
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      return { ...record, paymentQrDataUrl: dataUrl, paymentQrAmount: qr.amount, __qrChecked: true };
    })();
    return await Promise.race([
      qrPromise,
      new Promise((resolve) => setTimeout(() => resolve(record), QR_WAIT_MS)),
    ]);
  } catch {
    return { ...record, __qrChecked: true };
  }
}

/** Payments, expenses and job work are read by their id as well, unless a form shows them. */
const VOUCHER_SOURCES = {
  pay: { list: () => salesStorage.getPaymentsIn(), get: (id) => api.payments.get(id), map: mapBackendPaymentInToFrontend },
  payment_out: { list: () => salesStorage.getAllPaymentsOut(), get: (id) => api.payments.get(id), map: mapBackendPaymentOutToFrontend },
  expense: { list: () => salesStorage.getAllExpenses(), get: (id) => api.expenses.get(id), map: mapBackendExpenseToFrontend },
  job_work: { list: () => salesStorage.getJobWorkOuts(), get: (id) => api.jobWorkOut.get(id), map: mapBackendJobWorkToFrontend },
};

async function completeVoucher(record, type) {
  const source = VOUCHER_SOURCES[resolveDocumentKey(type, record)];
  if (!source || !record || record.linesLoaded || !isServerFirmId(record.id)) return null;
  const known = (source.list?.() || []).find((r) => String(r?.id) === String(record.id)) || source.map(await source.get(record.id));
  if (!known) throw new Error('The document could not be found.');
  return { ...record, ...known, docTitle: record.docTitle || known.docTitle, linesLoaded: true };
}

/**
 * A payment stores the ids of the documents it settled. Their numbers come from the firm's lists, then from the server;
 * one that cannot be read is left out, and the document is still drawn.
 */
async function withSettledDocuments(record, type) {
  const key = resolveDocumentKey(type, record);
  const ids = record?.allocations && !Array.isArray(record.allocations) ? Object.keys(record.allocations) : [];
  if (!['pay', 'payment_out'].includes(key) || !ids.length || record.allocationDetails || record.__sharedFirm) return record;
  const lists = key === 'pay' ? [salesStorage.getSaleInvoices?.(), salesStorage.getPurchaseReturns?.()] : [salesStorage.getPurchaseBills?.(), salesStorage.getSaleReturns?.()];
  const known = new Map(lists.flatMap((l) => l || []).map((d) => [String(d?.id), d]));
  const found = await Promise.all(ids.map(async (id) => {
    const doc = known.get(String(id)) || (isServerFirmId(id) && !isSharedPortalMode()
      ? await fetchFullDocument(key === 'pay' ? 'SALE_INVOICE' : 'PURCHASE_BILL', id).catch(() => null) : null);
    return doc ? { transactionId: id, docNo: doc.docNo || doc.invoiceNo || doc.billNumber || doc.billNo || doc.returnNo, date: doc.date } : null;
  }));
  return { ...record, allocationDetails: found.filter(Boolean) };
}

const hasLines = (r) => ['items', 'rows', 'tableRows'].some((k) => Array.isArray(r?.[k]) && r[k].length > 0);

/** The delivery challan of an invoice or bill: the same goods, naming that document. A challan stays itself. */
export function challanOf(record, overrides = {}) {
  if (documentKeyOf(record?.canonicalType) === 'dc' || resolveDocumentKey(null, record) === 'dc') return record;
  const numbers = ['docNo', 'invoiceNo', 'invoiceNum', 'billNo', 'billNumber', 'refNo', 'number', 'orderNo'];
  return { ...record, ...Object.fromEntries(numbers.map((n) => [n, ''])), againstInvoice: record?.docNo || record?.billNumber || record?.billNo || '', linesLoaded: true, ...overrides };
}

/**
 * The document with its line items. A list or report row has none, so the saved document is read by its id and every
 * field comes from it: the document is the same wherever it was opened. A form keeps what it shows.
 * Rejects when the document cannot be loaded, so one without its items is never printed.
 */
export async function loadDocument(record, type = null) {
  assertActiveFirm(record);
  const upiJob = Promise.resolve(accountsStorage.ensureInvoiceUpiQrImage?.()).catch(() => {});
  const complete = await completeVoucher(record, type);
  if (complete) {
    await upiJob;
    return withSettledDocuments(complete, type);
  }
  const target = resolveDocumentLoad(record, type);
  // Lines that are already here stay: a form prints what it shows.
  if (!target || hasLines(record)) {
    const [, qrRecord] = await Promise.all([upiJob, withPaymentQr(record, type)]);
    return withSettledDocuments(qrRecord, type);
  }
  const [, fetched] = await Promise.all([upiJob, fetchFullDocument(target.type, target.id)]);
  return withPaymentQr(applyLoadedDocument(record, fetched, target.mode), type);
}

/** Data and configuration of a document that is already loaded. `draft` is only used by the settings designer. */
export function resolveDocument(record, type = 'sale', { draft = null, config: given = null } = {}) {
  assertActiveFirm(record);
  const key = resolveDocumentKey(type, record);
  const config = given || (record?.__sharedFirm ? standardPrintConfig(key) : resolveEffectivePrintConfig(key, 'default', draft));
  return { key, config, model: buildDocumentModel(record, type, config) };
}

export const isThermalDefault = () => settingsStorage.getSetting('printerType', 'REGULAR') === 'THERMAL';
const canBeThermal = (key) => documentTypeOf(key).kind !== 'report';
const wantsThermal = (key, printer, record = null) => canBeThermal(key) && !record?.__sharedFirm && (printer ? printer === 'thermal' : isThermalDefault());

const layoutCache = new WeakMap();

/** The pages of a loaded document. Reuses cached layout when record and print settings have not changed. */
export async function layoutLoaded(record, type, { printer, copyLabel, draft, config, thermal } = {}) {
  const doc = resolveDocument(record, type, { draft, config });
  const isThermal = wantsThermal(doc.key, printer, record);
  const canCache = record && typeof record === 'object' && !draft && !config && !thermal;
  const cacheKey = canCache ? `${doc.key}|${isThermal ? 'thermal' : 'regular'}|${copyLabel || ''}|${getActiveFirmId()}|${settingsRevision}` : '';
  if (canCache) {
    const hit = layoutCache.get(record)?.get(cacheKey);
    if (hit) return { ...doc, layout: hit };
  }
  const layout = isThermal
    ? await layoutThermal(doc.model, thermal || getThermalSettings())
    : await layoutDocument(doc.model, doc.config, { copyLabel });
  if (canCache) {
    let map = layoutCache.get(record);
    if (!map) {
      map = new Map();
      layoutCache.set(record, map);
    }
    map.set(cacheKey, layout);
  }
  return { ...doc, layout };
}

/** Same, without page breaks: for the first paint of a preview. */
export function quickPages(record, type, { printer, draft, config, thermal, showCopies = false } = {}) {
  const doc = resolveDocument(record, type, { draft, config });
  if (wantsThermal(doc.key, printer, record)) return { ...doc, layout: quickThermalLayout(doc.model, thermal || getThermalSettings()) };
  const first = quickLayout(doc.model, doc.config);
  if (!showCopies) return { ...doc, layout: first };
  const copies = Math.min(10, Math.max(1, Number(doc.config.printCopies) || 1));
  if (copies <= 1) return { ...doc, layout: first };
  const labelled = doc.config.printOriginalDuplicate !== false && doc.model.copyLabels;
  const list = [first];
  for (let i = 1; i < copies; i += 1) {
    const copyLabel = i < COPY_LABELS.length ? COPY_LABELS[i] : `Copy ${i + 1}`;
    list.push(labelled ? quickLayout(doc.model, doc.config, { copyLabel }) : first);
  }
  return { ...doc, layout: joinLayouts(list) };
}

async function prepare(record, type, options = {}) {
  await freshSettings();
  const loaded = await loadDocument(record, type);
  return { record: loaded, ...(await (options.singleCopy ? layoutLoaded(loaded, type, options) : layoutCopies(loaded, type, options))) };
}

function report(err, action) {
  const message = `${action}: ${err?.message || 'unknown error'}.`.replace(/\.\.$/, '.');
  if (typeof window !== 'undefined' && typeof window.alert === 'function') window.alert(message);
  return { ok: false, error: message };
}

/* ───────────────────────────── Print ───────────────────────────── */

const PRINT_FRAME_ID = 'taxzilla-print-frame';

/** Opens the browser's print dialog for laid-out pages. Resolves when the dialog was opened. */
export async function printLayout(layout) {
  document.getElementById(PRINT_FRAME_ID)?.remove();
  const frame = createDocumentFrame(Math.max(...(layout.parts || [layout]).map((p) => p.width)));
  frame.id = PRINT_FRAME_ID;
  const win = frame.contentWindow;
  try {
    const doc = writeFrame(frame, { css: `${layoutCss(layout)}${printCss(layout)}`, body: layoutBody(layout), title: layout.title });
    await waitForAssets(doc);
    let timer = null;
    const cleanup = () => {
      clearTimeout(timer);
      // A moment longer, so the browser can finish sending the pages.
      setTimeout(() => frame.remove(), 1500);
    };
    win.addEventListener?.('afterprint', cleanup, { once: true });
    win.focus();
    win.print();
    timer = setTimeout(cleanup, 120000);
  } catch (err) {
    frame.remove();
    throw err;
  }
}

/** The copies to print, each with its own label (Original, Duplicate, Triplicate). */
export async function layoutCopies(record, type, options = {}) {
  const first = await layoutLoaded(record, type, options);
  if (first.layout.thermal) {
    const copies = Math.min(10, Math.max(1, Number(options.copies ?? getThermalSettings().numberOfCopies) || 1));
    return { ...first, layout: joinLayouts(Array.from({ length: copies }, () => first.layout)) };
  }
  const copies = Math.min(10, Math.max(1, Number(options.copies ?? first.config.printCopies) || 1));
  const labelled = first.config.printOriginalDuplicate !== false && first.model.copyLabels;
  const list = [first.layout];
  for (let i = 1; i < copies; i += 1) {
    const copyLabel = i < COPY_LABELS.length ? COPY_LABELS[i] : `Copy ${i + 1}`;
    list.push(labelled ? await layoutDocument(first.model, first.config, { copyLabel }) : first.layout);
  }
  return { ...first, layout: joinLayouts(list) };
}

/**
 * Prints a document.
 * @param {object} options  copies; printer 'regular' | 'thermal'; afterSave (an automatic print after saving);
 *                          direct (print now, whatever the default action is)
 */
export async function printDocument(record, type = 'sale', options = {}) {
  try {
    await freshSettings();
    const key = resolveDocumentKey(type, record);
    const config = record?.__sharedFirm ? standardPrintConfig(key) : resolveEffectivePrintConfig(key);
    if (options.afterSave && config.autoOpenDialog === false) return openDocumentPreview(record, type);
    if (!options.direct && config.defaultAction === 'download' && !wantsThermal(key, options.printer, record)) return downloadDocumentPdf(record, type);
    const loaded = await loadDocument(record, type);
    const job = await layoutCopies(loaded, type, options);
    await printLayout(job.layout);
    return { ok: true };
  } catch (err) {
    return report(err, 'The document could not be printed');
  }
}

/** Prints several documents as one job. `entries`: records, or { record, type }. */
export async function printDocuments(entries, type = 'sale', options = {}) {
  try {
    await freshSettings();
    const layouts = [];
    for (const entry of entries || []) {
      const record = entry?.record || entry;
      const entryType = entry?.record ? entry.type || type : type;
      const loaded = await loadDocument(record, entryType);
      layouts.push((await layoutCopies(loaded, entryType, options)).layout);
    }
    const flat = layouts.flatMap((l) => l.parts || [l]);
    if (!flat.length) return { ok: false, error: 'Nothing selected.' };
    await printLayout(joinLayouts(flat));
    return { ok: true, count: layouts.length };
  } catch (err) {
    return report(err, 'The documents could not be printed. Nothing was printed');
  }
}

/* ───────────────────────────── Preview ───────────────────────────── */

/** Opens the document preview of the application (context/PreviewContext.jsx). */
export function openDocumentPreview(record, type = 'sale') {
  if (typeof window !== 'undefined' && typeof window.__TAXZILLA_OPEN_PREVIEW__ === 'function') {
    window.__TAXZILLA_OPEN_PREVIEW__(record, type);
    return { ok: true, preview: true };
  }
  return printDocument(record, type, { direct: true });
}

/* ───────────────────────────── PDF ───────────────────────────── */

export function saveBlob(blob, fileName) {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

const asFile = (blob, name) => (typeof File === 'function' ? new File([blob], name, { type: 'application/pdf' }) : Object.assign(blob, { name }));

async function pdfFile(layout, base) {
  const pdf = await buildPdf(layout);
  const fileName = `${fileBaseOf(base)}.pdf`;
  const blob = pdf.output('blob');
  return { blob, fileName, file: asFile(blob, fileName), pages: pdf.getNumberOfPages() };
}

/** The PDF of a document: { file, fileName, blob }. PDF files use the A4 design unless a receipt is asked for. */
export async function createDocumentPdf(record, type = 'sale', options = {}) {
  const job = await prepare(record, type, { printer: 'regular', ...options });
  return pdfFile(job.layout, job.model.fileBase);
}

export async function downloadDocumentPdf(record, type = 'sale', options = {}) {
  try {
    const out = await createDocumentPdf(record, type, options);
    saveBlob(out.blob, out.fileName);
    return { ok: true, ...out };
  } catch (err) {
    return report(err, 'The PDF could not be created');
  }
}

/** Opens the PDF in a new tab. The tab is opened first, while the click still allows it. */
export async function openDocumentPdf(record, type = 'sale', options = {}) {
  const tab = typeof window !== 'undefined' ? window.open('', '_blank') : null;
  try {
    const out = await createDocumentPdf(record, type, options);
    if (tab && !tab.closed) {
      const url = URL.createObjectURL(out.blob);
      tab.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 300000);
    } else saveBlob(out.blob, out.fileName);
    return { ok: true, ...out };
  } catch (err) {
    tab?.close?.();
    return report(err, 'The PDF could not be created');
  }
}

/* ───────────────────────────── Reports and lists ───────────────────────────── */

const LANDSCAPE_FROM_COLUMNS = 8;

/** Tables with many columns need the width. */
export const isWideReport = (doc) => (doc?.sections || []).some((s) => (s.columns || []).length >= LANDSCAPE_FROM_COLUMNS);

/** Data and configuration of a report (report document of features/reports/actions/reportDocument.js). */
export function resolveReport(doc, { orientation, draft = null, config: given = null } = {}) {
  const key = reportDocumentKey(doc);
  let config = given || (doc.foreignFirm ? standardPrintConfig(key) : resolveEffectivePrintConfig(key, 'default', draft));
  // A wide table is printed in landscape unless this report type has its own page setting.
  const chosen = orientation || (doc.foreignFirm ? '' : (draft ? draft.overrides?.[key] : getDocumentOverride(key))?.orientation) || (isWideReport(doc) ? 'Landscape' : config.orientation);
  config = { ...config, orientation: chosen };
  return { key, config, model: buildReportModel(doc, config) };
}

export async function layoutReport(doc, options = {}) {
  await freshSettings();
  const job = resolveReport(doc, options);
  return { ...job, layout: await layoutDocument(job.model, job.config) };
}

/** Same, without page breaks: for the first paint of a preview. */
export function quickReport(doc, options = {}) {
  const job = resolveReport(doc, options);
  return quickLayout(job.model, job.config);
}

/** Prints a report. Rejects when it cannot be prepared. */
export async function printReport(doc, options = {}) {
  const { layout } = await layoutReport(doc, options);
  await printLayout({ ...layout, title: doc.fileBase || layout.title });
}

export async function createReportPdf(doc, options = {}) {
  const { layout, model } = await layoutReport(doc, options);
  return pdfFile(layout, model.fileBase);
}

export async function downloadReportPdf(doc, options = {}) {
  const out = await createReportPdf(doc, options);
  saveBlob(out.blob, out.fileName);
  return out;
}

/** A plain table as a report document: columns [{ label, align }], rows of cell texts. */
export function tableDocument({ title, columns, rows, footRows = [], filters = [], summary = [], description = '', documentKey, heading = '', emptyMessage, sections, figureSvg }) {
  const cells = (row) => row.map((c) => (c !== null && typeof c === 'object' ? c : { text: String(c ?? '') }));
  const section = (s) => ({ heading: s.heading || '', columns: s.columns.map((c) => (typeof c === 'string' ? { label: c } : c)), rows: (s.rows || []).map(cells), footRows: (s.footRows || []).map(cells), emptyMessage: s.emptyMessage });
  return {
    title, description, documentKey, filters, summary, figureSvg,
    generatedAt: new Date(),
    fileBase: `${fileBaseOf(title)}-${new Date().toISOString().slice(0, 10)}`,
    sections: (sections || [{ heading, columns, rows, footRows, emptyMessage }]).map(section),
  };
}
