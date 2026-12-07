/**
 * Which offline UPI QR an invoice prints when it has no Razorpay payment QR (that one always wins and is handled by the
 * callers). Shared by the print pipelines so they agree:
 *
 *   1. The firm's default bank account, when "Print Offline UPI QR Code on Invoices" is on:
 *      - its uploaded QR image when the account is set to UPLOADED (a static QR: the customer types the amount), or
 *      - a QR generated from its UPI ID for the amount due.
 *   2. Otherwise the UPI ID typed for the document / print settings, then the firm profile's, generated for the amount due.
 *   3. Otherwise nothing (the template shows its placeholder).
 *
 * Synchronous: an uploaded image is used only once it is cached (accountsStorage.ensureInvoiceUpiQrImage(), which the
 * print entry points await); until then the account's UPI ID is used instead.
 */
import accountsStorage from './accountsStorage';
import { generateQRCodeDataUrl } from './qrCodeGenerator';
import { buildUpiLink, normalizeUpiId, validateUpiId } from './upiQr';

const EMPTY = Object.freeze({ source: null, upiId: '', upiLink: '', qrDataUrl: '', amount: null });

function generated(source, upiId, payeeName, amountDue, docNo) {
  const id = normalizeUpiId(upiId);
  if (!id || validateUpiId(id)) return null;
  const amount = Number(amountDue) > 0 ? Math.round(Number(amountDue) * 100) / 100 : null;
  const upiLink = buildUpiLink({ upiId: id, payeeName, amount, note: docNo ? `Invoice ${docNo}` : '' });
  if (!upiLink) return null;
  let qrDataUrl = '';
  try {
    qrDataUrl = generateQRCodeDataUrl(upiLink, { size: 140, margin: 2 });
  } catch (err) {
    console.warn('UPI QR generation failed:', err);
    return null;
  }
  return { source, upiId: id, upiLink, qrDataUrl, amount };
}

/**
 * @param {object} p
 * @param {number} p.amountDue     what the customer still owes; <= 0 gives an open-amount QR
 * @param {string} [p.docNo]       invoice number, used as the UPI note
 * @param {string} [p.payeeName]   fallback payee name (the firm's name)
 * @param {string} [p.documentUpiId] UPI ID given on the document / print settings
 * @param {string} [p.profileUpiId]  the firm profile's UPI ID
 * @returns {{ source: 'BANK_UPLOADED'|'BANK_GENERATED'|'DOCUMENT'|'PROFILE'|null, upiId: string, upiLink: string,
 *            qrDataUrl: string, amount: number|null }}
 */
export function resolveInvoiceUpiQr({ amountDue = 0, docNo = '', payeeName = '', documentUpiId = '', profileUpiId = '' } = {}) {
  let account = null;
  try {
    account = accountsStorage.getInvoiceUpiAccount();
  } catch {
    account = null;
  }

  if (account) {
    const payee = account.upiPayeeName || payeeName;
    if (account.upiQrSource === 'UPLOADED' && account.upiQrImageId) {
      const image = accountsStorage.getCachedUpiQrImage(account.upiQrImageId);
      if (image) {
        return { source: 'BANK_UPLOADED', upiId: account.upiId || '', upiLink: '', qrDataUrl: image, amount: null };
      }
    }
    const fromAccount = generated('BANK_GENERATED', account.upiId, payee, amountDue, docNo);
    if (fromAccount) return fromAccount;
  }

  return (
    generated('DOCUMENT', documentUpiId, payeeName, amountDue, docNo) ||
    generated('PROFILE', profileUpiId, payeeName, amountDue, docNo) ||
    EMPTY
  );
}

/** "Scan to Pay ₹1,234.00" for a fixed amount, "Scan to Pay" for an open-amount or uploaded QR. */
export function upiQrCaption(amount, formatAmount = (n) => Number(n).toFixed(2)) {
  return amount != null && Number(amount) > 0 ? `Scan to Pay ₹${formatAmount(amount)}` : 'Scan to Pay';
}
