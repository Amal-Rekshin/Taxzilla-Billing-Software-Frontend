/**
 * Reports catalog — the single source of truth for every report page in the Reports workspace.
 *
 * Each report has its own route (/reports/:id), title, description and page component. The page component owns
 * its filters, API calls, columns and calculations; the workspace only supplies the shared page chrome.
 *
 * Categories carry the menu key that owners/admins toggle in sidebar access control (config/menuCatalog.js);
 * the workspace hides a category, and blocks its report URLs, when the account lacks that key. Every key here
 * lives under "reports", so `hasMenuAccess` also requires the per-firm `reports.view` permission.
 */
import { Activity, Boxes, ClipboardList, Landmark, Percent, Receipt, ReceiptText, Scale, Users } from 'lucide-react';

const legacy = (file) => () => import(`../../components/views/reports/${file}.jsx`);

export const REPORT_CATEGORIES = [
  {
    key: 'transaction',
    label: 'Transaction Reports',
    menuKey: 'reports.report-sale',
    icon: ReceiptText,
    description: 'Sales, purchases, cash flow and financial statements for a period.',
    reports: [
      {
        id: 'sale',
        label: 'Sale Invoices',
        title: 'Sale Invoices',
        description: 'Every sale invoice in the period with amounts received, balance due and payment status.',
        keywords: ['sales', 'invoice', 'receivable'],
        load: () => import('./reports/SaleInvoicesReport.jsx'),
        rebuilt: true,
      },
      { id: 'purchase', label: 'Purchase Bills', title: 'Purchase Bills', description: 'Purchase bills in the period with amounts paid and balance payable.', keywords: ['bills', 'payable'], load: legacy('PurchaseBillsReportView') },
      { id: 'day-book', label: 'Day Book', title: 'Day Book', description: 'All transactions of a day in the order they were recorded, with money in and out.', keywords: ['daily'], load: legacy('DayBookReportView') },
      { id: 'all-transactions', label: 'All Transactions', title: 'All Transactions', description: 'Sales, purchases, payments and expenses together in one list.', keywords: ['ledger'], load: legacy('AllTransactionsReportView') },
      { id: 'profit-and-loss', label: 'Profit & Loss', title: 'Profit & Loss Statement', description: 'Income, cost of goods and expenses for the period, ending in net profit or loss.', keywords: ['p&l', 'pnl', 'income statement'], load: legacy('ProfitAndLossReportView') },
      { id: 'bill-wise-profit', label: 'Bill Wise Profit', title: 'Bill Wise Profit', description: 'Profit earned on each sale invoice: sale value against the cost of the items sold.', keywords: ['margin'], load: legacy('BillWiseProfitReportView') },
      { id: 'sale-aging', label: 'Sale Aging', title: 'Sale Aging', description: 'Unpaid invoice balances grouped by how long they have been due.', keywords: ['ageing', 'overdue', 'receivable'], load: legacy('SaleAgingReportView') },
      { id: 'cash-flow', label: 'Cash Flow', title: 'Cash Flow Statement', description: 'Money received and paid out in the period, with the opening and closing cash position.', keywords: ['cash'], load: legacy('CashFlowReportView') },
      { id: 'trial-balance', label: 'Trial Balance', title: 'Trial Balance', description: 'Debit and credit balances of every ledger account as on a date.', keywords: ['ledger', 'debit', 'credit'], load: legacy('TrialBalanceReportView') },
      { id: 'balance-sheet', label: 'Balance Sheet', title: 'Balance Sheet', description: 'Assets, liabilities and capital of the business as on a date.', keywords: ['assets', 'liabilities'], load: legacy('BalanceSheetReportView') },
    ],
  },
  {
    key: 'party',
    label: 'Party Reports',
    menuKey: 'reports.report-party-statement',
    icon: Users,
    description: 'Balances, statements and profit for each customer and supplier.',
    reports: [
      { id: 'party-statement', label: 'Party Statement', title: 'Party Statement', description: 'Ledger of one party: every transaction with a running balance.', keywords: ['ledger', 'customer', 'supplier'], load: legacy('PartyStatementReportView') },
      { id: 'party-wise-profit-loss', label: 'Party-wise Profit & Loss', title: 'Party-wise Profit & Loss', description: 'Sales, cost and profit earned from each party.', keywords: ['margin', 'customer'], load: legacy('PartyWiseProfitLossReportView') },
      { id: 'all-parties', label: 'All Parties', title: 'All Parties', description: 'Every party with contact details and the amount receivable or payable.', keywords: ['outstanding', 'customers', 'suppliers'], load: legacy('AllPartiesReportView') },
      { id: 'party-report-by-item', label: 'Party Report by Item', title: 'Party Report by Item', description: 'Quantities and amounts each party bought or sold of a chosen item.', keywords: ['item'], load: legacy('PartyReportByItemReportView') },
      { id: 'sale-purchase-by-party', label: 'Sale Purchase by Party', title: 'Sale / Purchase by Party', description: 'Total sales and purchases with each party in the period.', keywords: ['customer', 'supplier'], load: legacy('SalePurchaseByPartyReportView') },
      { id: 'sale-purchase-by-party-group', label: 'Sale Purchase by Party Group', title: 'Sale / Purchase by Party Group', description: 'Total sales and purchases for each party group in the period.', keywords: ['group'], load: legacy('SalePurchaseByPartyGroupReportView') },
    ],
  },
  {
    key: 'gst',
    label: 'GST Reports',
    menuKey: 'reports.report-gstr-1',
    icon: Percent,
    description: 'GST returns and tax summaries to review before filing.',
    reports: [
      { id: 'gstr-1', label: 'GSTR-1', title: 'GSTR-1 · Outward Supplies', description: 'B2B, B2C, credit/debit notes and HSN summary of outward supplies for the return period.', keywords: ['gst', 'return', 'outward', 'b2b', 'b2c'], load: legacy('Gstr1ReportView') },
      { id: 'gstr-2', label: 'GSTR-2', title: 'GSTR-2 · Inward Supplies', description: 'Purchases and input tax credit for the return period.', keywords: ['gst', 'return', 'inward', 'itc'], load: legacy('Gstr2ReportView') },
      { id: 'gstr-3b', label: 'GSTR-3B', title: 'GSTR-3B · Monthly Summary', description: 'Summary of outward tax liability and eligible input tax credit for the month.', keywords: ['gst', 'return', 'summary'], load: legacy('Gstr3BReportView') },
      { id: 'gstr-9', label: 'GSTR-9', title: 'GSTR-9 · Annual Return', description: 'Financial-year totals of outward and inward supplies and tax paid.', keywords: ['gst', 'annual'], load: legacy('Gstr9ReportView') },
      { id: 'sale-summary-by-hsn', label: 'Sale Summary by HSN', title: 'Sale Summary by HSN', description: 'Quantity, taxable value and tax of sales grouped by HSN code.', keywords: ['hsn', 'gst'], load: legacy('SaleSummaryByHsnReportView') },
      { id: 'sac-report', label: 'SAC Report', title: 'SAC Report', description: 'Taxable value and tax of services sold, grouped by SAC code.', keywords: ['services', 'gst'], load: legacy('SacReportView') },
    ],
  },
  {
    key: 'stock',
    label: 'Item / Stock Reports',
    menuKey: 'reports.report-stock-summary',
    icon: Boxes,
    description: 'Stock levels, item movements and item-wise profit.',
    reports: [
      { id: 'stock-summary', label: 'Stock Summary', title: 'Stock Summary', description: 'Quantity in stock and stock value of every item.', keywords: ['inventory', 'items'], load: legacy('StockSummaryReportView') },
      { id: 'item-serial-report', label: 'Item Serial Report', title: 'Item Serial Report', description: 'Serial numbers of items and the transactions they appear on.', keywords: ['serial', 'imei'], load: legacy('ItemSerialReportView') },
      { id: 'item-batch-report', label: 'Item Batch Report', title: 'Item Batch Report', description: 'Stock by batch with manufacturing and expiry dates.', keywords: ['batch', 'expiry'], load: legacy('ItemBatchReportView') },
      { id: 'item-report-by-party', label: 'Item Report by Party', title: 'Item Report by Party', description: 'Items bought or sold with a chosen party, with quantities and amounts.', keywords: ['party'], load: legacy('ItemReportByPartyReportView') },
      { id: 'item-wise-profit-and-loss', label: 'Item-wise Profit & Loss', title: 'Item-wise Profit & Loss', description: 'Sales, cost and profit of each item in the period.', keywords: ['margin'], load: legacy('ItemWiseProfitLossReportView') },
      { id: 'item-category-wise-profit-and-loss', label: 'Item Category-wise Profit & Loss', title: 'Item Category-wise Profit & Loss', description: 'Sales, cost and profit of each item category.', keywords: ['category', 'margin'], load: legacy('ItemCategoryWiseProfitLossReportView') },
      { id: 'low-stock-summary', label: 'Low Stock Summary', title: 'Low Stock Summary', description: 'Items at or below their minimum stock level.', keywords: ['reorder'], load: legacy('LowStockSummaryReportView') },
      { id: 'stock-detail', label: 'Stock Detail', title: 'Stock Detail', description: 'Opening, in, out and closing quantity of each item in the period.', keywords: ['movement'], load: legacy('StockDetailReportView') },
      { id: 'item-detail', label: 'Item Detail', title: 'Item Detail', description: 'Day-wise movement of a single item.', keywords: ['item'], load: legacy('ItemDetailReportView') },
      { id: 'sale-purchase-report-by-item-category', label: 'Sale / Purchase by Item Category', title: 'Sale / Purchase by Item Category', description: 'Quantities and amounts sold and purchased for each item category.', keywords: ['category'], load: legacy('SalePurchaseReportByItemCategoryReportView') },
      { id: 'stock-summary-report-by-item-category', label: 'Stock Summary by Item Category', title: 'Stock Summary by Item Category', description: 'Stock quantity and value for each item category.', keywords: ['category', 'inventory'], load: legacy('StockSummaryReportByItemCategoryReportView') },
      { id: 'item-wise-discount', label: 'Item-wise Discount', title: 'Item-wise Discount', description: 'Discounts given and received on each item.', keywords: ['discount'], load: legacy('ItemWiseDiscountReportView') },
      { id: 'manufacturing-report', label: 'Manufacturing Report', title: 'Manufacturing Report', description: 'Finished goods produced and the raw material used.', keywords: ['production', 'bom'], load: legacy('ManufacturingReportView') },
      { id: 'consumption-report', label: 'Consumption Report', title: 'Consumption Report', description: 'Raw material consumed in manufacturing and job work.', keywords: ['raw material', 'job work'], load: legacy('ConsumptionReportView') },
      { id: 'stock-transfer-report', label: 'Stock Transfer Report', title: 'Stock Transfer Report', description: 'Stock moved between godowns.', keywords: ['godown', 'warehouse'], load: legacy('StockTransferReportView') },
    ],
  },
  {
    key: 'business',
    label: 'Business Status',
    menuKey: 'reports.report-bank-statement',
    icon: Activity,
    description: 'Bank balances and discounts across the business.',
    reports: [
      { id: 'bank-statement', label: 'Bank Statement', title: 'Bank Statement', description: 'Deposits, withdrawals and running balance of a bank account.', keywords: ['bank'], load: legacy('BankStatementReportView') },
      { id: 'discount-report', label: 'Discount Report', title: 'Discount Report', description: 'Discounts allowed on sales and received on purchases, by party.', keywords: ['discount'], load: legacy('DiscountReportView') },
    ],
  },
  {
    key: 'taxes',
    label: 'Taxes',
    menuKey: 'reports.report-gst-report',
    icon: Scale,
    description: 'Tax summaries and TDS / TCS ledgers.',
    reports: [
      { id: 'gst-report', label: 'GST Report', title: 'GST Report', description: 'Tax collected on sales and paid on purchases, party by party.', keywords: ['gst', 'tax'], load: legacy('GstReportView') },
      { id: 'gst-rate-report', label: 'GST Rate Report', title: 'GST Rate Report', description: 'Taxable value and tax grouped by GST rate.', keywords: ['gst', 'rate', 'slab'], load: legacy('GstRateReportView') },
      { id: 'form-27eq', label: 'Form No. 27EQ', title: 'Form No. 27EQ', description: 'Quarterly statement of tax collected at source (TCS).', keywords: ['tcs'], load: legacy('Form27EQReportView') },
      { id: 'tcs-receivable', label: 'TCS Receivable', title: 'TCS Receivable', description: 'Tax collected at source by suppliers on your purchases.', keywords: ['tcs'], load: legacy('TcsReceivableReportView') },
      { id: 'tds-payable', label: 'TDS Payable', title: 'TDS Payable', description: 'Tax deducted at source on your payments, to be deposited.', keywords: ['tds'], load: legacy('TdsPayableReportView') },
      { id: 'tds-receivable', label: 'TDS Receivable', title: 'TDS Receivable', description: 'Tax deducted at source by customers on payments to you.', keywords: ['tds'], load: legacy('TdsReceivableReportView') },
    ],
  },
  {
    key: 'expense',
    label: 'Expense Reports',
    menuKey: 'reports.report-expense',
    icon: Receipt,
    description: 'Expenses by entry, category and item.',
    reports: [
      { id: 'expense', label: 'Expenses', title: 'Expenses', description: 'Every expense entry in the period with amount and payment status.', keywords: ['spend'], load: legacy('ExpenseReportView') },
      { id: 'expense-category-report', label: 'Expense Category Report', title: 'Expense by Category', description: 'Expense totals for each expense category.', keywords: ['category'], load: legacy('ExpenseCategoryReportView') },
      { id: 'expense-item-report', label: 'Expense Item Report', title: 'Expense by Item', description: 'Quantity and amount spent on each expense item.', keywords: ['item'], load: legacy('ExpenseItemReportView') },
    ],
  },
  {
    key: 'sale-order',
    label: 'Sale Order Reports',
    menuKey: 'reports.report-sale-orders',
    icon: ClipboardList,
    description: 'Open and completed sale orders and their items.',
    reports: [
      { id: 'sale-orders', label: 'Sale Orders', title: 'Sale Orders', description: 'Sale orders in the period with their status and value.', keywords: ['orders'], load: legacy('SaleOrdersReportView') },
      { id: 'sale-order-item', label: 'Sale Order Items', title: 'Sale Order Items', description: 'Items on sale orders with ordered quantities and amounts.', keywords: ['orders', 'items'], load: legacy('SaleOrderItemReportView') },
    ],
  },
  {
    key: 'loan',
    label: 'Loan Accounts',
    menuKey: 'reports.report-loan-statement',
    icon: Landmark,
    description: 'Loan balances, repayments and interest.',
    reports: [
      { id: 'loan-statement', label: 'Loan Statement', title: 'Loan Statement', description: 'Disbursement, repayments, reversals and running balance of a loan account, from the general ledger.', keywords: ['loan', 'emi'], load: legacy('LoanStatementReportView') },
    ],
  },
];

/** Every report with a reference to its category. */
export const ALL_REPORTS = REPORT_CATEGORIES.flatMap((category) =>
  category.reports.map((report) => ({ ...report, categoryKey: category.key }))
);

const REPORTS_BY_ID = new Map(ALL_REPORTS.map((r) => [r.id, r]));
const CATEGORIES_BY_KEY = new Map(REPORT_CATEGORIES.map((c) => [c.key, c]));

export function getReport(id) {
  return (id && REPORTS_BY_ID.get(id)) || null;
}

export function getCategory(key) {
  return (key && CATEGORIES_BY_KEY.get(key)) || null;
}

export function reportPath(id) {
  return `/reports/${id}`;
}

/** Case-insensitive match on label, title, description, keywords and the category name. */
export function reportMatches(report, category, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const haystack = [report.label, report.title, report.description, category?.label, ...(report.keywords || [])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return q.split(/\s+/).every((term) => haystack.includes(term));
}

/** Categories (in catalog order) whose reports match the query; categories with no match are dropped. */
export function filterCatalog(categories, query) {
  return categories
    .map((category) => ({ ...category, reports: category.reports.filter((r) => reportMatches(r, category, query)) }))
    .filter((category) => category.reports.length > 0);
}
