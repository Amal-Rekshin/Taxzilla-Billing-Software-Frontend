import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../services/api';
import {
  assertActiveFirm, createDocumentPdf, loadDocument, openDocumentPreview, printDocument, printDocuments, quickPages, resolveDocument,
} from '../documents/documentService';
import businessProfileService from '../utils/businessProfile';
import { getPrintDocument, resolveEffectivePrintConfig, saveDocumentOverride, savePrintDocument } from '../utils/printConfigurationResolver';
import salesStorage from '../utils/salesStorage';
import settingsStorage, * as settings from '../utils/settingsStorage';

const FIRM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FIRM_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ID = '11111111-1111-4111-8111-111111111111';

const invoice = (over = {}) => ({
  docNo: 'INV-1', date: '2026-12-01', partyName: 'Acme', total: 118, linesLoaded: true,
  items: [{ name: 'Pen', qty: 1, price: 100, taxPercent: 18, amount: 118 }], ...over,
});
const html = (record, type = 'sale', options = {}) => quickPages(record, type, { printer: 'regular', ...options }).layout.pages.join('');
const printed = () => document.getElementById('taxzilla-print-frame')?.contentDocument;

beforeEach(() => {
  localStorage.clear();
  settingsStorage.resetSettings();
  vi.spyOn(window, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  document.getElementById('taxzilla-print-frame')?.remove();
  delete window.__TAXZILLA_OPEN_PREVIEW__;
  vi.restoreAllMocks();
});

describe('one configuration for every action', () => {
  const save = async (change) => {
    const doc = getPrintDocument();
    await savePrintDocument({ ...doc, global: { ...doc.global, ...change } });
  };

  it('a saved change is in the next preview, print and PDF of every document type', async () => {
    await save({ footerText: 'Saved footer', defaultAction: 'print' });
    for (const type of ['sale', 'est', 'pro', 'ord', 'dc', 'cn', 'purchase', 'purchase-order', 'purchase-return', 'pay', 'payment-out', 'expense', 'jobwork', 'journal', 'contra']) {
      expect(html(invoice(), type), type).toContain('Saved footer');
    }
    await printDocument(invoice(), 'sale');
    expect(printed().body.textContent).toContain('Saved footer');
  });

  it('an unsaved change is only in the designer preview that passes it', () => {
    const doc = getPrintDocument();
    const draft = { ...doc, global: { ...doc.global, footerText: 'Draft footer' } };
    expect(html(invoice(), 'sale', { draft })).toContain('Draft footer');
    expect(html(invoice())).not.toContain('Draft footer');
  });

  it('the settings of one document type do not change another', async () => {
    await saveDocumentOverride('est', { footerText: 'Only estimates' });
    expect(html(invoice(), 'est')).toContain('Only estimates');
    expect(html(invoice(), 'sale')).not.toContain('Only estimates');
  });

  it('the same document looks the same whatever name the screen uses for its type', () => {
    const same = ['sale', 'SALE_INVOICE', 'sale-invoice', 'invoice', 'pos'].map((t) => html(invoice(), t));
    expect(new Set(same).size).toBe(1);
  });

  it('a delivery challan never shows money', () => {
    const out = html(invoice(), 'dc');
    expect(out).toContain('Pen');
    expect(out).not.toContain('₹');
  });
});

describe('print', () => {
  it('prints the number of copies set, each with its own label', async () => {
    const doc = getPrintDocument();
    await savePrintDocument({ ...doc, global: { ...doc.global, printCopies: 3 } });
    await printDocument(invoice(), 'sale');
    ['Original for Recipient', 'Duplicate for Transporter', 'Triplicate for Supplier'].forEach((l) => expect(printed().body.textContent).toContain(l));
  });

  it('after saving it previews instead when the print dialog is not opened automatically', async () => {
    const doc = getPrintDocument();
    await savePrintDocument({ ...doc, global: { ...doc.global, autoOpenDialog: false } });
    window.__TAXZILLA_OPEN_PREVIEW__ = vi.fn();
    await printDocument(invoice(), 'sale', { afterSave: true });
    expect(window.__TAXZILLA_OPEN_PREVIEW__).toHaveBeenCalledTimes(1);
    expect(printed()).toBeUndefined();
    await printDocument(invoice(), 'sale');
    expect(printed().body.textContent).toContain('INV-1');
  });

  it('several documents are one job; if one cannot be loaded nothing is printed', async () => {
    const ok = await printDocuments([invoice(), { record: invoice({ docNo: 'EST-2' }), type: 'est' }]);
    expect(ok).toMatchObject({ ok: true, count: 2 });
    expect(printed().body.textContent).toContain('EST-2');
    document.getElementById('taxzilla-print-frame').remove();
    vi.spyOn(api.sales, 'getInvoice').mockRejectedValue(new Error('Not found'));
    const failed = await printDocuments([invoice(), { id: ID, rawType: 'SALE_INVOICE', docNo: 'INV-3' }]);
    expect(failed.ok).toBe(false);
    expect(printed()).toBeUndefined();
  });

  it('a list row is loaded by its id first, so it is never printed without its items', async () => {
    const get = vi.spyOn(api.sales, 'getInvoice').mockResolvedValue({ id: ID, type: 'SALE_INVOICE', number: 'INV-7', partyName: 'Acme', total: 50, lines: [{ id: 'l', itemName: 'Loaded item', quantity: 1, rate: 50, lineTotal: 50 }] });
    const full = await loadDocument({ id: ID, rawType: 'SALE_INVOICE', docNo: 'INV-7' }, 'sale');
    expect(get).toHaveBeenCalledWith(ID);
    expect(html(full)).toContain('Loaded item');
  });

  it('a receipt names the invoices it settled', async () => {
    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([{ id: ID, docNo: 'INV-55', date: '2026-11-01' }]);
    const loaded = await loadDocument({ receiptNo: 'R-1', partyName: 'Acme', total: 40, received: 40, allocations: { [ID]: 40 } }, 'pay');
    expect(html(loaded, 'pay')).toContain('INV-55');
  });

  it('the thermal receipt has its own settings and never changes the A4 document', () => {
    const before = html(invoice());
    settingsStorage.setNamespace('thermal', { pageSize: '3_INCH' });
    const receipt = quickPages(invoice(), 'sale', { printer: 'thermal' }).layout;
    expect(receipt.thermal).toBe(true);
    expect(receipt.width).toBeLessThan(100);
    expect(html(invoice())).toBe(before);
  });

  it('the PDF is named after the document', async () => {
    const { fileName, blob } = await createDocumentPdf(invoice(), 'sale');
    expect(fileName).toBe('INV-1.pdf');
    expect((await blob.text()).slice(0, 5)).toBe('%PDF-');
  });
});

describe('firms are kept apart', () => {
  it('the settings of one firm are never used for another', async () => {
    settingsStorage.setNamespace('print', { global: { footerText: 'FIRM A ONLY' }, overrides: { sale: { documentTitle: 'A title' } } }, FIRM_A);
    expect(resolveEffectivePrintConfig('sale', FIRM_A).footerText).toBe('FIRM A ONLY');
    const b = resolveEffectivePrintConfig('sale', FIRM_B);
    expect(b.footerText).not.toBe('FIRM A ONLY');
    expect(b.titleOverride).toBe('');
  });

  it("another firm's configuration is never completed with the signed-in firm's profile", () => {
    vi.spyOn(businessProfileService, 'getProfile').mockReturnValue({ businessName: 'Active Firm', gstin: '33AAACT2727Q1Z3', bankAccountNo: '99999' });
    const other = resolveEffectivePrintConfig('sale', FIRM_B);
    expect(JSON.stringify(other)).not.toMatch(/Active Firm|33AAACT2727Q1Z3|99999/);
  });

  it("a document of another firm is refused", async () => {
    sessionStorage.setItem('taxzilla_active_firm_id', FIRM_A);
    expect(settings.getActiveFirmId()).toBe(FIRM_A);
    expect(() => assertActiveFirm({ businessId: FIRM_B })).toThrow(/another firm/);
    expect(() => assertActiveFirm({ businessId: FIRM_A })).not.toThrow();
    expect((await printDocument(invoice({ businessId: FIRM_B }), 'sale')).ok).toBe(false);
    await expect(createDocumentPdf(invoice({ businessId: FIRM_B }), 'sale')).rejects.toThrow(/another firm/);
    expect(printed()).toBeUndefined();
    sessionStorage.removeItem('taxzilla_active_firm_id');
  });

  it("a shared document shows its own firm's name and nothing of the signed-in firm", () => {
    vi.spyOn(businessProfileService, 'getProfile').mockReturnValue({ businessName: 'Active Firm', gstin: '33AAACT2727Q1Z3', bankAccountNo: '99999', logoImage: 'data:image/png;base64,AAAA' });
    const { model, config } = resolveDocument(invoice({ __sharedFirm: { name: 'Shared Firm', gstin: '' } }), 'sale');
    expect(model.company.name).toBe('Shared Firm');
    expect(JSON.stringify({ model, config: { ...config, columns: [] } })).not.toMatch(/Active Firm|33AAACT2727Q1Z3|99999|AAAA/);
  });

  it('document text cannot become markup', () => {
    const out = html(invoice({ partyName: '<img src=x onerror=alert(1)>', notes: '<script>alert(1)</script>' }));
    expect(out).not.toMatch(/<script|<img src=x/);
    expect(out).toContain('&lt;img src=x');
  });

  it('opens the application preview', () => {
    window.__TAXZILLA_OPEN_PREVIEW__ = vi.fn();
    openDocumentPreview(invoice(), 'sale');
    expect(window.__TAXZILLA_OPEN_PREVIEW__).toHaveBeenCalledWith(expect.objectContaining({ docNo: 'INV-1' }), 'sale');
  });
});
