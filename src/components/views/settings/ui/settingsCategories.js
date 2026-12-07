import {
  ArrowRightLeft,
  BellRing,
  BookOpen,
  Coins,
  MessageSquareText,
  Package as PackageIcon,
  Percent,
  Printer,
  SlidersHorizontal,
  Users as UsersIcon,
} from 'lucide-react';

/**
 * Every Settings category, in sidebar order. `id` values are the existing tab ids (other screens open a category
 * by writing one to sessionStorage 'taxzilla_active_settings_tab' or dispatching 'taxzilla_set_settings_tab').
 * `keywords` feed Settings search: they name the settings inside each category so a search for a setting finds
 * the category, and the matching setting is then scrolled to and highlighted.
 */
export const SETTINGS_CATEGORIES = [
  {
    id: 'GENERAL',
    label: 'General',
    icon: SlidersHorizontal,
    description: 'Security, currency, decimals and the features enabled for this firm.',
    keywords: ['passcode', 'pin', 'currency', 'decimal', 'gstin', 'negative stock', 'merge identical', 'block new', 'estimate', 'quotation', 'proforma', 'delivery challan', 'sale order', 'purchase order', 'other income', 'fixed assets', 'multi firm', 'firm', 'godown', 'stock transfer', 'backup', 'audit trail', 'zoom', 'scale', 'application'],
  },
  {
    id: 'TRANSACTION',
    label: 'Transaction',
    icon: ArrowRightLeft,
    description: 'Numbering, prefixes and the fields shown on sale and purchase documents.',
    keywords: ['invoice', 'bill no', 'prefix', 'cash sale', 'billing name', 'eway', 'e-way', 'quick entry', 'preview', 'repeat', 'discount', 'payment terms', 'due date', 'profit', 'terms', 'tax on rate', 'round off', 'free item', 'po details', 'transportation', 'additional charges', 'header', 'items table', 'taxes, discount'],
  },
  {
    id: 'PRINT',
    label: 'Print',
    icon: Printer,
    description: 'Invoice templates, themes, colours and what appears on printed documents.',
    keywords: ['print', 'template', 'theme', 'color', 'colour', 'thermal', 'regular', 'header', 'company name', 'logo', 'address', 'signature', 'paper size', 'a4', 'a5', 'portrait', 'landscape', 'footer', 'bank details', 'terms and conditions', 'copies'],
  },
  {
    id: 'TAXES_GST',
    label: 'Taxes & GST',
    icon: Percent,
    description: 'GST, HSN/SAC, cess, TDS/TCS and tax rate groups.',
    keywords: ['gst', 'tax', 'hsn', 'sac', 'cess', 'reverse charge', 'composition', 'tcs', 'tds', 'rate', 'group', 'einvoice', 'e-invoice', 'place of supply', 'tax rates'],
  },
  {
    id: 'TRANSACTION_MESSAGE',
    label: 'Transaction Message',
    icon: MessageSquareText,
    description: 'Messages and reminders sent to parties when you save documents.',
    keywords: ['message', 'sms', 'whatsapp', 'email', 'auto share', 'payment link', 'notification', 'reminder', 'template', 'party balance', 'copy to self'],
  },
  {
    id: 'PARTY',
    label: 'Party',
    icon: UsersIcon,
    description: 'Party grouping, shipping addresses, loyalty points and custom fields.',
    keywords: ['party', 'customer', 'vendor', 'shipping', 'grouping', 'loyalty', 'points', 'additional fields', 'payment reminder', 'credit limit'],
  },
  {
    id: 'ITEM',
    label: 'Item',
    icon: PackageIcon,
    description: 'Item types, units, batches, serial numbers and custom fields.',
    keywords: ['item', 'product', 'service', 'barcode', 'mrp', 'batch', 'serial', 'imei', 'exp', 'mfg', 'unit', 'low stock', 'discount', 'category', 'wholesale', 'stock maintenance', 'description'],
  },
  {
    id: 'SERVICE_REMINDERS',
    label: 'Service Reminders',
    icon: BellRing,
    description: 'Warranty, AMC and maintenance reminders for items you sell.',
    keywords: ['service', 'reminder', 'warranty', 'amc', 'maintenance', 'due', 'alert', 'interval'],
  },
  {
    id: 'ACCOUNTING',
    label: 'Accounting',
    icon: BookOpen,
    description: 'Chart of accounts, journal vouchers and financial year settings.',
    keywords: ['accounting', 'journal', 'voucher', 'chart of accounts', 'ledger', 'double entry', 'financial year', 'lock', 'accrual', 'cash basis', 'period'],
  },
  {
    id: 'MULTI_CURRENCY',
    label: 'Multi Currency',
    icon: Coins,
    description: 'Foreign currencies and exchange rates for international transactions.',
    keywords: ['multi currency', 'forex', 'exchange rate', 'usd', 'eur', 'gbp', 'aed', 'dollar', 'rupee', 'base currency'],
  },
];
