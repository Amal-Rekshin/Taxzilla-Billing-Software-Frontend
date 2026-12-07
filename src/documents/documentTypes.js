/**
 * Every document the application can print, and how the type names used around the application map onto it.
 *
 * The document type decides the CONTENT (title, labels, whether money is shown, voucher or item list); the print
 * configuration of Settings → Print decides the PRESENTATION. The keys are the ones of ALL_PRINTABLE_DOCUMENTS
 * (utils/printConfigurationResolver.js), so each type has its own override there.
 */

/** Type names used by screens, the API and older records → configuration key. */
const ALIASES = {
  // Sales
  sale: 'sale', invoice: 'sale', sale_invoice: 'sale', sales_invoice: 'sale', tax_invoice: 'sale', pos: 'sale', pos_invoice: 'sale', gst_invoice: 'sale',
  est: 'est', estimate: 'est', quotation: 'est',
  pro: 'pro', proforma: 'pro', proforma_invoice: 'pro',
  pay: 'pay', payment_in: 'pay', payment_receipt: 'pay', receipt_voucher: 'pay',
  ord: 'ord', sale_order: 'ord', sales_order: 'ord',
  dc: 'dc', challan: 'dc', delivery_challan: 'dc',
  cn: 'cn', credit_note: 'cn', sale_return: 'cn', return: 'cn',
  jobwork: 'job_work', job_work: 'job_work', job_work_out: 'job_work',
  // Purchase
  purchase: 'purchase_bill', purchase_bill: 'purchase_bill', bill: 'purchase_bill', purchase_invoice: 'purchase_bill',
  purchase_order: 'purchase_order',
  purchase_return: 'purchase_return',
  debit_note: 'debit_note',
  payment_out: 'payment_out', payment_voucher: 'payment_out',
  expense: 'expense', expenses: 'expense',
  // Accounting
  journal: 'journal_voucher', journal_voucher: 'journal_voucher', journal_entry: 'journal_voucher',
  contra: 'contra_voucher', contra_voucher: 'contra_voucher',
  // Inventory
  stock_transfer: 'stock_transfer', stock_adjustment: 'stock_adjustment', stock_movement: 'stock_movement',
  stock_issue: 'stock_movement', stock_receipt: 'stock_movement',
  // Reports and statements
  report: 'financial_report', financial_report: 'financial_report', inventory_report: 'inventory_report',
  sales_report: 'sales_report', purchase_report: 'purchase_report', gst_report: 'gst_report', ledger_report: 'ledger_report',
  customer_statement: 'customer_statement', supplier_statement: 'supplier_statement', account_statement: 'account_statement',
};

const normalizeName = (v) => String(v || '').trim().toLowerCase().replace(/[\s/-]+/g, '_').replace(/[()]/g, '');

/** The configuration key of a document type name ('payment-in', 'SALE_INVOICE', 'sale' …), or null. */
export function documentKeyOf(type) {
  const name = normalizeName(type);
  return ALIASES[name] || null;
}

/** The configuration key of a record: the screen's own type first, then the record's stored type. */
export function resolveDocumentKey(type, record = null) {
  const asked = documentKeyOf(type);
  // The same purchase return is opened as "debit note" by some screens and "purchase return" by others: its stored type
  // decides, so it prints the same everywhere.
  if (asked === 'debit_note' || asked === 'purchase_return') {
    const stored = documentKeyOf(record?.rawType) || documentKeyOf(record?.backendType);
    return stored === 'debit_note' || stored === 'purchase_return' ? stored : asked;
  }
  return (
    asked ||
    documentKeyOf(record?.rawType) ||
    documentKeyOf(record?.backendType) ||
    documentKeyOf(record?.transaction) ||
    documentKeyOf(record?.type) ||
    'sale'
  );
}

/**
 * kind:   items   – item table with tax and totals
 *         goods   – item table without money
 *         voucher – one amount with its details (payments)
 *         ledger  – debit / credit lines
 *         report  – free tables
 * side:   sale | purchase | none (who the other party is)
 */
export const DOCUMENT_TYPES = {
  sale: { kind: 'items', side: 'sale', title: 'Tax Invoice', numberLabel: 'Invoice No.', partyLabel: 'Bill To', dateLabel: 'Date', dueLabel: 'Due Date', copies: true, bank: true, qr: true, terms: true, received: true, hsn: true },
  est: { kind: 'items', side: 'sale', title: 'Estimate / Quotation', numberLabel: 'Estimate No.', partyLabel: 'Quotation For', dueLabel: 'Valid Until', bank: true, terms: true, hsn: true, subtitle: 'Not a tax invoice' },
  pro: { kind: 'items', side: 'sale', title: 'Proforma Invoice', numberLabel: 'Proforma No.', partyLabel: 'Bill To', dueLabel: 'Valid Until', bank: true, qr: true, terms: true, hsn: true, subtitle: 'Not a tax invoice' },
  ord: { kind: 'items', side: 'sale', title: 'Sale Order', numberLabel: 'Order No.', partyLabel: 'Customer', dueLabel: 'Delivery By', bank: true, terms: true, received: true, receivedLabel: 'Advance Received', hsn: true },
  dc: { kind: 'goods', side: 'sale', title: 'Delivery Challan', numberLabel: 'Challan No.', partyLabel: 'Deliver To', dueLabel: 'Due Date', copies: true, terms: true, receiver: true },
  cn: { kind: 'items', side: 'sale', title: 'Credit Note', numberLabel: 'Credit Note No.', partyLabel: 'Credit To', copies: true, hsn: true },
  job_work: { kind: 'items', side: 'purchase', title: 'Job Work Out Challan', numberLabel: 'Job No.', partyLabel: 'Job Worker', dueLabel: 'Return By', receiver: true },
  purchase_bill: { kind: 'items', side: 'purchase', title: 'Purchase Bill', numberLabel: 'Bill No.', partyLabel: 'Supplier', dueLabel: 'Due Date', received: true, receivedLabel: 'Paid Amount', hsn: true },
  purchase_order: { kind: 'items', side: 'purchase', title: 'Purchase Order', numberLabel: 'Order No.', partyLabel: 'Supplier', dueLabel: 'Delivery By', received: true, receivedLabel: 'Advance Paid', hsn: true },
  purchase_return: { kind: 'items', side: 'purchase', title: 'Debit Note (Purchase Return)', numberLabel: 'Debit Note No.', partyLabel: 'Supplier', copies: true, hsn: true },
  debit_note: { kind: 'items', side: 'purchase', title: 'Debit Note', numberLabel: 'Debit Note No.', partyLabel: 'Debit To', copies: true, hsn: true },
  expense: { kind: 'items', side: 'purchase', title: 'Expense Voucher', numberLabel: 'Expense No.', partyLabel: 'Paid To', received: true, receivedLabel: 'Paid Amount', hsn: true },
  pay: { kind: 'voucher', side: 'sale', title: 'Payment Receipt', numberLabel: 'Receipt No.', partyLabel: 'Received From', amountLabel: 'Amount Received' },
  payment_out: { kind: 'voucher', side: 'purchase', title: 'Payment Voucher', numberLabel: 'Voucher No.', partyLabel: 'Paid To', amountLabel: 'Amount Paid' },
  journal_voucher: { kind: 'ledger', side: 'none', title: 'Journal Voucher', numberLabel: 'Voucher No.' },
  contra_voucher: { kind: 'ledger', side: 'none', title: 'Contra Voucher', numberLabel: 'Voucher No.' },
  stock_transfer: { kind: 'report', side: 'none', title: 'Stock Transfer Challan' },
  stock_adjustment: { kind: 'report', side: 'none', title: 'Stock Adjustment Sheet' },
  stock_movement: { kind: 'report', side: 'none', title: 'Stock Movement' },
  inventory_report: { kind: 'report', side: 'none', title: 'Inventory Stock Report' },
  sales_report: { kind: 'report', side: 'none', title: 'Sales Report' },
  purchase_report: { kind: 'report', side: 'none', title: 'Purchase Report' },
  gst_report: { kind: 'report', side: 'none', title: 'GST Report' },
  ledger_report: { kind: 'report', side: 'none', title: 'Ledger Report' },
  financial_report: { kind: 'report', side: 'none', title: 'Profit & Loss Statement' },
  customer_statement: { kind: 'report', side: 'none', title: 'Customer Ledger Statement' },
  supplier_statement: { kind: 'report', side: 'none', title: 'Supplier Ledger Statement' },
  account_statement: { kind: 'report', side: 'none', title: 'Account Statement' },
};

export const documentTypeOf = (key) => DOCUMENT_TYPES[key] || DOCUMENT_TYPES.sale;

/** The configuration key a report prints with, from its category / title. */
export function reportDocumentKey(report = {}) {
  const explicit = documentKeyOf(report.documentKey);
  if (explicit) return explicit;
  const text = `${report.key || ''} ${report.category || ''} ${report.title || ''}`.toLowerCase();
  if (/party statement|party ledger|customer statement/.test(text)) return 'customer_statement';
  if (/bank statement|account statement|cash ?flow|loan statement/.test(text)) return 'account_statement';
  if (/gst|\bhsn\b|\bsac\b|\btcs\b|\btds\b|form.?27/.test(text)) return 'gst_report';
  if (/stock transfer/.test(text)) return 'stock_transfer';
  if (/stock|inventory|item|manufactur|consumption|batch|serial/.test(text)) return 'inventory_report';
  if (/purchase|expense/.test(text)) return 'purchase_report';
  if (/ledger|day ?book|all part|trial balance/.test(text)) return 'ledger_report';
  if (/sale/.test(text)) return 'sales_report';
  return 'financial_report';
}
