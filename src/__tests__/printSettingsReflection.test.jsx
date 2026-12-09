import { beforeEach, describe, expect, it } from 'vitest';
import { printCss } from '../documents/documentLayout';
import { quickPages, resolveDocument } from '../documents/documentService';
import { formatAmountInWords } from '../utils/numberToWords';
import { getPrintDocument, savePrintDocument } from '../utils/printConfigurationResolver';
import settingsStorage from '../utils/settingsStorage';

describe('Every saved print setting reaches the document', () => {
  beforeEach(() => {
    localStorage.clear();
    settingsStorage.resetSettings();
  });

  const invoice = {
    invoiceNo: 'INV-2026-001', date: '2026-11-10', partyName: 'Alpha Tech Enterprises', partyAddress: '123 MG Road, Bangalore', partyGstin: '29ABCDE1234F1Z5',
    items: [{ id: 1, name: 'Item A', hsn: '8471', quantity: 2, price: 1000, taxPercent: '18%', discountPercent: 0, amount: 2360 }],
    subtotal: 2000, total: 2360, received: 1000, balance: 1360, notes: 'Handle with care',
  };
  const save = async (settings, override = null) => {
    const doc = getPrintDocument();
    await savePrintDocument({ global: { ...doc.global, ...settings }, overrides: override ? { ...doc.overrides, sale: override } : doc.overrides });
  };
  const layout = (type = 'sale') => quickPages(invoice, type, { printer: 'regular' }).layout;
  const html = (type) => layout(type).pages.join('');

  it('1. paper size and orientation set the page of the print job', async () => {
    expect([layout().width, layout().height]).toEqual([210, 297]);
    expect(printCss(layout())).toContain('210mm 297mm');
    await save({ paperSize: 'A5', orientation: 'Landscape' });
    expect([layout().width, layout().height]).toEqual([210, 148]);
    await save({ paperSize: 'Custom', customWidth: 180, customHeight: 250 });
    expect([layout().width, layout().height]).toEqual([180, 250]);
    expect(printCss(layout())).toContain('180mm 250mm');
  });

  it('2. margins, extra space on top and fonts', async () => {
    await save({ topMargin: 12, leftMargin: 7, extraSpacePdf: 25, fontFamily: 'Roboto, sans-serif', bodyFontSize: 13 });
    expect(layout().css).toContain('37mm');
    expect(layout().css).toContain('7mm');
    expect(layout().css).toContain("'TZ Roboto'");
    expect(layout().css).toContain('13px');
  });

  it('3. minimum item rows fill the table', async () => {
    await save({ minRowsItemTable: 5 });
    expect(html().match(/data-empty="1"/g)).toHaveLength(4);
  });

  it('4. decimals and number format', async () => {
    expect(html()).toContain('₹2,360.00');
    await save({ amountWithDecimal: false });
    expect(html()).toContain('₹2,360<');
    expect(html()).not.toContain('2,360.00');
  });

  it('5. amount in words supports Indian and Western numbering', () => {
    expect(formatAmountInWords(1500000, 'Indian')).toContain('Fifteen Lakh');
    expect(formatAmountInWords(1500000, 'Western')).toContain('One Million Five Hundred Thousand');
  });

  it('6. terms, signatures and footer can be shown, named and hidden', async () => {
    expect(html()).not.toContain('Receiver Signature');
    await save({ printTerms: true, termsText: 'Pay in 7 days', showReceiverSignature: true, receiverSignatureLabel: 'Received By', signatureLabel: 'Chief Executive Signatory', footerText: 'Thank you' });
    const full = html();
    ['Terms &amp; Conditions', 'Pay in 7 days', 'Received By', 'Chief Executive Signatory', 'Thank you', 'Page 1 of 1', 'Handle with care'].forEach((t) => expect(full).toContain(t));
    await save({ printTerms: false, showReceiverSignature: false, showAuthorizedSignature: false, printFooter: false, showPageNumber: false, showTotalPages: false });
    const hidden = html('est');
    ['Terms &amp; Conditions', 'Pay in 7 days', 'Received By', 'Chief Executive Signatory', 'Thank you', 'Page 1'].forEach((t) => expect(hidden).not.toContain(t));
    expect(html('dc')).not.toContain('Receiver Signature');
  });

  it('7. the transaction name of Settings → Transactions is the title; a title typed for the document wins', async () => {
    settingsStorage.updateSettings({ transactionNames: { ...settingsStorage.getSetting('transactionNames'), sale: 'Custom Commercial Tax Invoice' } });
    expect(html()).toContain('Custom Commercial Tax Invoice');
    await save({}, { documentTitle: 'My Own Title' });
    expect(html()).toContain('My Own Title');
    expect(html('est')).not.toContain('My Own Title');
  });

  it('8. header fields and totals can be hidden one by one', async () => {
    await save({ companyName: 'Custom Taxzilla Firm Corp', phoneText: '9876500000', gstinText: '33AAACT2727Q1Z3' });
    const shown = html();
    ['Custom Taxzilla Firm Corp', '9876500000', '33AAACT2727Q1Z3', 'Original for Recipient', 'Received', 'Balance Due'].forEach((t) => expect(shown).toContain(t));
    await save({ printCompanyName: false, printPhone: false, printGstin: false, printOriginalDuplicate: false, showReceived: false, showBalance: false, showAuthorizedSignature: false, showAmountInWords: false, showHsnSummary: false });
    const hidden = html();
    ['Custom Taxzilla Firm Corp', '9876500000', '33AAACT2727Q1Z3', 'Original for Recipient', 'data-total="received"', 'data-total="balance"', 'Amount in words', 'Tax summary'].forEach((t) => expect(hidden).not.toContain(t));
    expect(hidden).toContain('data-total="total"');
  });

  it('9. columns: order, label, width and visibility are the ones saved for that document only', async () => {
    const columns = [
      { key: 'total_amount', label: 'Line value', visible: true, width: '30%', align: 'right' },
      { key: 'item_name', label: 'Goods', visible: true, width: '70%', align: 'left' },
      { key: 'hsn_sac', label: 'HSN code', visible: false, width: '10%', align: 'left' },
    ];
    await save({}, { columns });
    const heads = [...html().matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]).slice(0, 2);
    expect(heads).toEqual(['Line value', 'Goods']);
    expect(html()).toContain('width:30.00%');
    expect(html()).not.toContain('HSN code');
    expect(html('est')).not.toContain('Line value');
  });

  it('10. thermal settings never change the A4 document', () => {
    const before = html();
    settingsStorage.setNamespace('thermal', { pageSize: '58mm', textSize: 'large', customHeader: 'ROLL ONLY' });
    expect(html()).toBe(before);
  });

  it('11. presentation never touches the record', async () => {
    const frozen = JSON.stringify(invoice);
    await save({ decimalPrecision: 0, showDiscount: false });
    const { model } = resolveDocument(invoice, 'sale');
    expect(JSON.stringify(invoice)).toBe(frozen);
    expect(model.total).toBe(2360);
  });

  it('12. settings that are not valid are refused with a clear message', async () => {
    await expect(save({ topMargin: 900 })).rejects.toThrow(/Top margin/);
    await expect(save({ paperSize: 'B9' })).rejects.toThrow(/paper size/i);
  });
});
