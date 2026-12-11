/**
 * Central Menu Catalog definition for Taxzilla Billing.
 * Serves as the single source of truth for frontend navigation and backend permission seeding.
 * Key format: page ID (e.g. 'sale') or page ID + '.' + sub-item ID (e.g. 'sale.sale-invoices').
 */

export const MENU_CATALOG = [
  {
    key: 'home',
    parentKey: null,
    label: 'Home',
    route: '/home',
    sortOrder: 10,
  },
  {
    key: 'parties',
    parentKey: null,
    label: 'Parties',
    route: '/parties',
    sortOrder: 20,
    children: [
      { key: 'parties.party-details', parentKey: 'parties', label: 'Party Details', route: '/party-details', sortOrder: 21 },
      { key: 'parties.loyalty-points', parentKey: 'parties', label: 'Loyalty Points', route: '/loyalty-points', sortOrder: 22 },
      { key: 'parties.whatsapp-connect', parentKey: 'parties', label: 'Whatsapp Connect', route: '/whatsapp-connect', sortOrder: 23 },
      { key: 'parties.taxzilla-network', parentKey: 'parties', label: 'Taxzilla Network', route: '/taxzilla-network', sortOrder: 24 },
    ],
  },
  {
    key: 'items',
    parentKey: null,
    label: 'Items',
    route: '/items',
    sortOrder: 30,
    children: [
      { key: 'items.item-details', parentKey: 'items', label: 'Item Details', route: '/items', sortOrder: 31 },
      { key: 'items.godown-management', parentKey: 'items', label: 'Godown Management', route: '/godown-management', sortOrder: 32 },
    ],
  },
  {
    key: 'sale',
    parentKey: null,
    label: 'Sale',
    route: '/sale',
    sortOrder: 40,
    children: [
      { key: 'sale.sale-invoices', parentKey: 'sale', label: 'Sale Invoices', route: '/sale-invoices', sortOrder: 41 },
      { key: 'sale.create-sale', parentKey: 'sale', label: 'Create Sale', route: '/create-sale', sortOrder: 42 },
      { key: 'sale.estimate-quotation', parentKey: 'sale', label: 'Estimate/ Quotation', route: '/estimate-quotation', sortOrder: 43 },
      { key: 'sale.proforma-invoice', parentKey: 'sale', label: 'Proforma Invoice', route: '/proforma-invoice', sortOrder: 44 },
      { key: 'sale.payment-in', parentKey: 'sale', label: 'Payment-In', route: '/payment-in', sortOrder: 45 },
      { key: 'sale.sale-order', parentKey: 'sale', label: 'Sale Order', route: '/sale-order', sortOrder: 46 },
      { key: 'sale.delivery-challan', parentKey: 'sale', label: 'Delivery Challan', route: '/delivery-challan', sortOrder: 47 },
      { key: 'sale.sale-return', parentKey: 'sale', label: 'Sale Return/ Credit Note', route: '/sale-return', sortOrder: 48 },
      { key: 'sale.taxzilla-pos', parentKey: 'sale', label: 'Taxzilla POS', route: '/taxzilla-pos', sortOrder: 49 },
      { key: 'sale.job-work-out', parentKey: 'sale', label: 'Job Work Out (Challan)', route: '/job-work-out', sortOrder: 50 },
      { key: 'sale.sales-graph', parentKey: 'sale', label: 'Sales Graph', route: '/sales-graph', sortOrder: 51 },
      // { key: 'sale.gst-model-documents', parentKey: 'sale', label: 'GST Model Documents', route: '/gst-model-documents', sortOrder: 52 },
    ],
  },
  {
    key: 'purchase',
    parentKey: null,
    label: 'Purchase & Expense',
    route: '/purchase',
    sortOrder: 60,
    children: [
      { key: 'purchase.purchase-bills', parentKey: 'purchase', label: 'Purchase Bills', route: '/purchase-bills', sortOrder: 61 },
      { key: 'purchase.payment-out', parentKey: 'purchase', label: 'Payment-Out', route: '/payment-out', sortOrder: 62 },
      { key: 'purchase.expenses', parentKey: 'purchase', label: 'Expenses', route: '/expenses', sortOrder: 63 },
      { key: 'purchase.purchase-order', parentKey: 'purchase', label: 'Purchase Order', route: '/purchase-order', sortOrder: 64 },
      { key: 'purchase.purchase-return', parentKey: 'purchase', label: 'Purchase Return/ Dr. Note', route: '/purchase-return', sortOrder: 65 },
    ],
  },
  {
    key: 'cashBank',
    parentKey: null,
    label: 'Cash & Bank',
    route: '/cash-bank',
    sortOrder: 70,
    children: [
      { key: 'cashBank.bank-accounts', parentKey: 'cashBank', label: 'Bank Accounts', route: '/bank-accounts', sortOrder: 71 },
      { key: 'cashBank.cash-in-hand', parentKey: 'cashBank', label: 'Cash In Hand', route: '/cash-in-hand', sortOrder: 72 },
      { key: 'cashBank.cheques', parentKey: 'cashBank', label: 'Cheques', route: '/cheques', sortOrder: 73 },
      { key: 'cashBank.loan-accounts', parentKey: 'cashBank', label: 'Loan Accounts', route: '/loan-accounts', sortOrder: 74 },
    ],
  },
  {
    key: 'accounting',
    parentKey: null,
    label: 'Accounting',
    route: '/accounting',
    sortOrder: 80,
    children: [
      { key: 'accounting.journal-entries', parentKey: 'accounting', label: 'Journal Entries', route: '/journal-entries', sortOrder: 81 },
      { key: 'accounting.chart-of-accounts', parentKey: 'accounting', label: 'Chart of Accounts', route: '/chart-of-accounts', sortOrder: 82 },
      { key: 'accounting.account-statements', parentKey: 'accounting', label: 'Account Statements', route: '/account-statements', sortOrder: 83 },
      { key: 'accounting.other-income', parentKey: 'accounting', label: 'Other Income', route: '/chart-of-accounts', sortOrder: 84 },
    ],
  },
  {
    key: 'reports',
    parentKey: null,
    label: 'Reports',
    route: '/reports',
    sortOrder: 90,
    children: [
      { key: 'reports.report-sale', parentKey: 'reports', label: 'Transaction Reports', route: '/reports/sale', sortOrder: 91 },
      { key: 'reports.report-party-statement', parentKey: 'reports', label: 'Party Reports', route: '/reports/party-statement', sortOrder: 92 },
      { key: 'reports.report-gstr-1', parentKey: 'reports', label: 'GST Reports', route: '/reports/gstr-1', sortOrder: 93 },
      { key: 'reports.report-stock-summary', parentKey: 'reports', label: 'Item / Stock Reports', route: '/reports/stock-summary', sortOrder: 94 },
      { key: 'reports.report-bank-statement', parentKey: 'reports', label: 'Business Status', route: '/reports/bank-statement', sortOrder: 95 },
      { key: 'reports.report-gst-report', parentKey: 'reports', label: 'Taxes', route: '/reports/gst-report', sortOrder: 96 },
      { key: 'reports.report-expense', parentKey: 'reports', label: 'Expense Reports', route: '/reports/expense', sortOrder: 97 },
      { key: 'reports.report-sale-orders', parentKey: 'reports', label: 'Sale Order Reports', route: '/reports/sale-orders', sortOrder: 98 },
      { key: 'reports.report-loan-statement', parentKey: 'reports', label: 'Loan Accounts', route: '/reports/loan-statement', sortOrder: 99 },
    ],
  },
  {
    key: 'sync',
    parentKey: null,
    label: 'Sync, Share & Backup',
    route: '/sync',
    sortOrder: 100,
    children: [
      { key: 'sync.sync-share', parentKey: 'sync', label: 'Sync & Share', route: '/sync-share', sortOrder: 101 },
      { key: 'sync.auto-backup', parentKey: 'sync', label: 'Auto Backup', route: '/auto-backup', sortOrder: 102 },
      { key: 'sync.backup-computer', parentKey: 'sync', label: 'Backup To Computer', route: '/backup-computer', sortOrder: 103 },
      { key: 'sync.backup-drive', parentKey: 'sync', label: 'Backup To Drive', route: '/backup-drive', sortOrder: 104 },
      { key: 'sync.restore-backup', parentKey: 'sync', label: 'Restore Backup', route: '/restore-backup', sortOrder: 105 },
    ],
  },
  {
    key: 'utilities',
    parentKey: null,
    label: 'Utilities',
    route: '/utilities',
    sortOrder: 110,
    children: [
      { key: 'utilities.import-items', parentKey: 'utilities', label: 'Import Items', route: '/import-items', sortOrder: 111 },
      { key: 'utilities.setup-business', parentKey: 'utilities', label: 'Set Up My Business', route: '/setup-business', sortOrder: 112 },
      { key: 'utilities.accountant-access', parentKey: 'utilities', label: 'Accountant Access', route: '/accountant-access', sortOrder: 113 },
      { key: 'utilities.barcode-generator', parentKey: 'utilities', label: 'Barcode Generator', route: '/barcode-generator', sortOrder: 114 },
      { key: 'utilities.update-items-bulk', parentKey: 'utilities', label: 'Update Items In Bulk', route: '/update-items-bulk', sortOrder: 115 },
      { key: 'utilities.import-parties', parentKey: 'utilities', label: 'Import Parties', route: '/import-parties', sortOrder: 116 },
      { key: 'utilities.track-salesmen', parentKey: 'utilities', label: 'Track Your Salesmen', route: '/track-salesmen', sortOrder: 117 },
      { key: 'utilities.exports-tally', parentKey: 'utilities', label: 'Exports To Tally', route: '/exports-tally', sortOrder: 118 },
      { key: 'utilities.export-items', parentKey: 'utilities', label: 'Export Items', route: '/export-items', sortOrder: 119 },
      { key: 'utilities.verify-data', parentKey: 'utilities', label: 'Verify My Data', route: '/verify-data', sortOrder: 120 },
      { key: 'utilities.recycle-bin', parentKey: 'utilities', label: 'Recycle Bin', route: '/recycle-bin', sortOrder: 121 },
      { key: 'utilities.close-financial-year', parentKey: 'utilities', label: 'Close Financial Year', route: '/close-financial-year', sortOrder: 122 },
    ],
  },
  {
    key: 'super-admin-config',
    parentKey: null,
    label: 'Super Admin Configuration',
    route: '/super-admin/dashboard',
    sortOrder: 125,
    children: [
      { key: 'super-admin-config.sa-admins', parentKey: 'super-admin-config', label: 'Organization & Admins', route: '/super-admin/admins', sortOrder: 126 },
      { key: 'super-admin-config.sa-users', parentKey: 'super-admin-config', label: 'My Users', route: '/super-admin/users', sortOrder: 127 },
      { key: 'super-admin-config.sa-support', parentKey: 'super-admin-config', label: 'Helpdesk Tickets', route: '/super-admin/support', sortOrder: 128 },
      { key: 'super-admin-config.sa-plans', parentKey: 'super-admin-config', label: 'Plans & Pricing', route: '/super-admin/plans', sortOrder: 129 },
      { key: 'super-admin-config.sa-analytics', parentKey: 'super-admin-config', label: 'Analytics', route: '/super-admin/analytics', sortOrder: 132 },
      { key: 'super-admin-config.sa-audit-logs', parentKey: 'super-admin-config', label: 'Audit Trail', route: '/super-admin/audit-logs', sortOrder: 133 },
      { key: 'super-admin-config.sa-communications', parentKey: 'super-admin-config', label: 'Communications', route: '/super-admin/communications', sortOrder: 135 },
      { key: 'super-admin-config.sa-help', parentKey: 'super-admin-config', label: 'Runbooks & Docs', route: '/super-admin/help', sortOrder: 136 },
      { key: 'super-admin-config.sa-account', parentKey: 'super-admin-config', label: 'My Account', route: '/super-admin/account', sortOrder: 137 },
    ],
  },
  {
    key: 'admin-console',
    parentKey: null,
    label: 'Admin Console',
    route: '/admin-console',
    sortOrder: 138,
  },
  {
    key: 'admin-reports',
    parentKey: null,
    label: 'Organization Reports',
    route: '/admin-console/reports',
    sortOrder: 139,
  },
  {
    key: 'issue-reports',
    parentKey: null,
    label: 'Issue Reports',
    route: '/issue-reports',
    sortOrder: 140,
  },
  {
    key: 'plans',
    parentKey: null,
    label: 'Plans & Pricing',
    route: '/plans',
    sortOrder: 141,
  },
  {
    key: 'settings',
    parentKey: null,
    label: 'Settings',
    route: '/settings',
    sortOrder: 142,
  },
];

/**
 * Returns a flat array of all menu keys.
 */
export function getAllMenuKeys() {
  const keys = [];
  for (const item of MENU_CATALOG) {
    keys.push(item.key);
    if (item.children) {
      for (const sub of item.children) {
        keys.push(sub.key);
      }
    }
  }
  return keys;
}

/**
 * Returns a flat array of all menu entries with key, parentKey, label, route, sortOrder.
 */
export function getFlatMenuCatalog() {
  const list = [];
  for (const item of MENU_CATALOG) {
    list.push({
      key: item.key,
      parentKey: item.parentKey,
      label: item.label,
      route: item.route,
      sortOrder: item.sortOrder,
    });
    if (item.children) {
      for (const sub of item.children) {
        list.push({
          key: sub.key,
          parentKey: sub.parentKey,
          label: sub.label,
          route: sub.route,
          sortOrder: sub.sortOrder,
        });
      }
    }
  }
  return list;
}

/**
 * Fast lookup map for resolving any route, short subkey, or alias to { fullKey, parentKey }.
 */
export const MENU_KEY_MAP = (() => {
  const map = new Map();
  for (const item of MENU_CATALOG) {
    map.set(item.key, { fullKey: item.key, parentKey: null });
    if (item.route) {
      map.set(item.route.replace(/^\//, ''), { fullKey: item.key, parentKey: null });
    }
    if (item.children) {
      for (const child of item.children) {
        map.set(child.key, { fullKey: child.key, parentKey: item.key });
        const shortKey = child.key.includes('.') ? child.key.split('.')[1] : child.key;
        map.set(shortKey, { fullKey: child.key, parentKey: item.key });
        if (child.route) {
          map.set(child.route.replace(/^\//, ''), { fullKey: child.key, parentKey: item.key });
        }
      }
    }
  }
  // Special aliases
  map.set('items', { fullKey: 'items.item-details', parentKey: 'items' });
  map.set('item-details', { fullKey: 'items.item-details', parentKey: 'items' });
  map.set('create-sale', { fullKey: 'sale.create-sale', parentKey: 'sale' });
  map.set('sale-invoices', { fullKey: 'sale.sale-invoices', parentKey: 'sale' });
  map.set('create-estimate', { fullKey: 'sale.estimate-quotation', parentKey: 'sale' });
  map.set('create-proforma', { fullKey: 'sale.proforma-invoice', parentKey: 'sale' });
  map.set('create-sale-order', { fullKey: 'sale.sale-order', parentKey: 'sale' });
  map.set('create-delivery-challan', { fullKey: 'sale.delivery-challan', parentKey: 'sale' });
  map.set('create-credit-note', { fullKey: 'sale.sale-return', parentKey: 'sale' });
  map.set('credit-notes', { fullKey: 'sale.sale-return', parentKey: 'sale' });
  map.set('create-purchase', { fullKey: 'purchase.purchase-bills', parentKey: 'purchase' });
  map.set('purchase-bills', { fullKey: 'purchase.purchase-bills', parentKey: 'purchase' });
  map.set('create-purchase-order', { fullKey: 'purchase.purchase-order', parentKey: 'purchase' });
  map.set('create-payment-out', { fullKey: 'purchase.payment-out', parentKey: 'purchase' });
  map.set('create-expense', { fullKey: 'purchase.expenses', parentKey: 'purchase' });
  map.set('create-debit-note', { fullKey: 'purchase.purchase-return', parentKey: 'purchase' });
  map.set('debit-notes', { fullKey: 'purchase.purchase-return', parentKey: 'purchase' });
  map.set('other-income', { fullKey: 'accounting.other-income', parentKey: 'accounting' });
  map.set('super-admin', { fullKey: 'super-admin-config', parentKey: null });
  map.set('adminPanel', { fullKey: 'admin-console', parentKey: null });
  map.set('admin', { fullKey: 'admin-console', parentKey: null });
  return map;
})();
