/**
 * The document shown by the print designer: the latest document of the active firm, or a clearly marked sample when
 * the firm has none of that type yet.
 */
import { documentTypeOf } from '../../../../documents/documentTypes';
import { tableDocument } from '../../../../documents/documentService';
import { MODEL_SAMPLE_DOCUMENTS } from '../../../../utils/documentDataService';
import journalStorage from '../../../../utils/journalStorage';
import salesStorage from '../../../../utils/salesStorage';
import { getActiveFirmId } from '../../../../utils/settingsStorage';

const SOURCES = {
  sale: () => salesStorage.getSaleInvoices(),
  est: () => salesStorage.getEstimates(),
  pro: () => salesStorage.getProformas(),
  pay: () => salesStorage.getPaymentsIn(),
  ord: () => salesStorage.getSaleOrders(),
  dc: () => salesStorage.getDeliveryChallans(),
  cn: () => salesStorage.getSaleReturns(),
  job_work: () => salesStorage.getJobWorkOuts(),
  purchase_bill: () => salesStorage.getPurchaseBills(),
  purchase_order: () => salesStorage.getPurchaseOrders(),
  purchase_return: () => salesStorage.getPurchaseReturns(),
  payment_out: () => salesStorage.getPaymentsOut(),
  expense: () => salesStorage.getExpenses(),
  journal_voucher: () => journalStorage.getJournalEntries(),
};

/** The firm's latest document of a type, else null. */
export function latestRecord(docType) {
  try {
    const firm = String(getActiveFirmId() ?? '');
    const rows = SOURCES[docType]?.() || [];
    return rows.find((r) => !(r.businessId || r.firmId) || String(r.businessId || r.firmId) === firm) || null;
  } catch {
    return null;
  }
}

const SAMPLE_VOUCHER = {
  voucherNo: 'JV-0001', entryDate: '20-11-2026', referenceNo: 'REF-12', narration: 'Sample entry.', totalAmount: 5000,
  rows: [
    { account: 'Rent', accountNumber: '5001', debitAmount: 5000 },
    { account: 'Bank', accountNumber: '1002', creditAmount: 5000 },
  ],
};

/** A sample of the type, marked so that it is drawn with a SAMPLE watermark. */
export function sampleRecord(docType) {
  const kind = documentTypeOf(docType).kind;
  const base = kind === 'ledger' ? SAMPLE_VOUCHER : MODEL_SAMPLE_DOCUMENTS[docType] || (kind === 'voucher' ? MODEL_SAMPLE_DOCUMENTS.pay : MODEL_SAMPLE_DOCUMENTS.sale);
  return { ...base, __sample: true, linesLoaded: true };
}

export function sampleReport(docType, title) {
  const right = (text) => ({ text, align: 'right' });
  return {
    ...tableDocument({
      title,
      documentKey: docType,
      filters: [['Period', '01-11-2026 – 30-11-2026']],
      summary: [{ label: 'Total In', value: '₹ 12,500.00' }, { label: 'Total Out', value: '₹ 4,200.00' }],
      columns: ['Date', 'Reference', 'Particulars', { label: 'In (₹)', align: 'right' }, { label: 'Out (₹)', align: 'right' }, { label: 'Balance (₹)', align: 'right' }],
      rows: [
        ['02-11-2026', 'INV-0147', 'Sample entry one', right('9,705.00'), right('—'), right('9,705.00')],
        ['11-11-2026', 'EXP-0021', 'Sample entry two', right('—'), right('4,200.00'), right('5,505.00')],
        ['24-11-2026', 'INV-0151', 'Sample entry three', right('2,795.00'), right('—'), right('8,300.00')],
      ],
      footRows: [['Total', '', '', right('12,500.00'), right('4,200.00'), right('8,300.00')]],
    }),
    watermark: 'SAMPLE',
  };
}
