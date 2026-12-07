/**
 * Template Catalog & Whitelists
 * Must mirror TemplateConfigValidator.java exactly to avoid contract drift.
 */

export const ALLOWED_FONTS = ['Inter', 'Roboto', 'Lato', 'Montserrat', 'Open Sans'];

export const ALLOWED_PAPER_SIZES = ['A4', 'A5', 'THERMAL_80MM', 'THERMAL_58MM'];

export const ALLOWED_LAYOUTS = [
  'classic',
  'minimal',
  'bold',
  'elegant',
  'grid',
  'stripe',
  'compact',
  'thermal',
];

export const LOCKED_COLUMNS = ['item_name', 'total'];

export const MIN_VISIBLE_COLUMNS = 3;
export const MAX_VISIBLE_COLUMNS = 12;
export const MAX_CONFIG_SIZE_BYTES = 64 * 1024;

export const COLUMN_CATALOG = [
  { key: 'item_index', label: '#', align: 'center', defaultWidth: '5%', description: 'Serial index of the line item' },
  { key: 'item_name', label: 'Item Description', align: 'left', defaultWidth: '35%', description: 'Item / Product / Service name (Locked)' },
  { key: 'hsn_sac', label: 'HSN/SAC', align: 'center', defaultWidth: '10%', description: 'Harmonized System of Nomenclature code' },
  { key: 'qty', label: 'Qty', align: 'right', defaultWidth: '8%', description: 'Billed quantity' },
  { key: 'unit', label: 'Unit', align: 'center', defaultWidth: '7%', description: 'Measuring unit (PCS, KGS, etc.)' },
  { key: 'unit_price', label: 'Rate / Price', align: 'right', defaultWidth: '11%', description: 'Unit selling price' },
  { key: 'discount', label: 'Discount', align: 'right', defaultWidth: '8%', description: 'Discount applied' },
  { key: 'taxable_value', label: 'Taxable Amt', align: 'right', defaultWidth: '12%', description: 'Net amount before GST' },
  { key: 'cgst', label: 'CGST', align: 'right', defaultWidth: '8%', description: 'Central GST (same-state only)' },
  { key: 'sgst', label: 'SGST', align: 'right', defaultWidth: '8%', description: 'State GST (same-state only)' },
  { key: 'igst', label: 'IGST', align: 'right', defaultWidth: '8%', description: 'Integrated GST (inter-state only)' },
  { key: 'cess', label: 'Cess', align: 'right', defaultWidth: '6%', description: 'Additional compensation cess' },
  { key: 'total', label: 'Amount', align: 'right', defaultWidth: '12%', description: 'Total line item amount (Locked)' },
];

export const SECTION_CATALOG = [
  { key: 'company_header', label: 'Company Header & Logo', description: 'Business logo, name, GSTIN, and contact details' },
  { key: 'invoice_meta', label: 'Invoice Meta', description: 'Invoice number, date, due date, and payment status' },
  { key: 'bill_to', label: 'Bill To (Buyer Details)', description: 'Customer name, billing address, phone, and GSTIN' },
  { key: 'ship_to', label: 'Ship To (Consignee)', description: 'Shipping delivery address if different from billing' },
  { key: 'items_table', label: 'Items & Services Table', description: 'The tabular list of products or services' },
  { key: 'tax_summary', label: 'GST Tax Summary', description: 'Breakdown of taxable value, CGST, SGST, IGST rates and amounts' },
  { key: 'bank_details', label: 'Bank & UPI Details', description: 'Bank account number, IFSC, branch, and payment terms' },
  { key: 'terms_conditions', label: 'Terms & Conditions', description: 'Business terms, warranty notes, and return policy' },
  { key: 'signature', label: 'Authorized Signatory', description: 'Digital signature image and authorized signatory title' },
  { key: 'qr_code', label: 'UPI / Dynamic QR Code', description: 'Instant payment QR code for scanning via UPI apps' },
  { key: 'acknowledgement_slip', label: 'Perforated Acknowledgement', description: 'Tear-off acknowledgement slip at the bottom' },
];

export const DEFAULT_PALETTES = {
  purple: {
    primary: '#753C8D',
    secondary: '#4A235A',
    headerBg: '#753C8D',
    headerText: '#FFFFFF',
    accent: '#F4ECF7',
    text: '#1E293B',
    border: '#E2E8F0',
  },
  blue: {
    primary: '#1E3A8A',
    secondary: '#172554',
    headerBg: '#1E3A8A',
    headerText: '#FFFFFF',
    accent: '#DBEAFE',
    text: '#0F172A',
    border: '#BFDBFE',
  },
  slate: {
    primary: '#0F172A',
    secondary: '#334155',
    headerBg: '#F8FAFC',
    headerText: '#0F172A',
    accent: '#F1F5F9',
    text: '#334155',
    border: '#E2E8F0',
  },
  emerald: {
    primary: '#047857',
    secondary: '#064E3B',
    headerBg: '#D1FAE5',
    headerText: '#064E3B',
    accent: '#ECFDF5',
    text: '#111827',
    border: '#6EE7B7',
  },
  amber: {
    primary: '#78350F',
    secondary: '#451A03',
    headerBg: '#FEF3C7',
    headerText: '#78350F',
    accent: '#FFFBEB',
    text: '#292524',
    border: '#FDE68A',
  },
};
