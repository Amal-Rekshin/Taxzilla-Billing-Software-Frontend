/**
 * Invoice templates (gallery, designer, owner preview) as print settings. A template is only a starting point: it is
 * drawn by the document engine, and using it for the firm saves it into Settings → Print.
 */
import { ALL_CUSTOMIZABLE_COLUMNS } from '../utils/documentDataService';
import { deepMerge, getPrintDocument, savePrintDocument, standardPrintConfig } from '../utils/printConfigurationResolver';

const LAYOUTS = {
  classic: { activeTemplate: 'tally' },
  minimal: { activeTemplate: 'minimal', tableBorders: 'horizontal' },
  bold: { activeTemplate: 'corporate' },
  elegant: { activeTemplate: 'classic_bill' },
  grid: { activeTemplate: 'simple_boxed', tableBorders: 'all' },
  stripe: { activeTemplate: 'tally', tableBorders: 'horizontal', alternateRowBg: true },
  compact: { activeTemplate: 'compact_gst', cellPadding: 'compact' },
  thermal: { activeTemplate: 'compact_gst' },
};

/** Template column -> the column(s) of the print settings. */
const COLUMN_KEYS = {
  item_index: 'item_index', item_name: 'item_name', hsn_sac: 'hsn_sac', qty: 'quantity', unit: 'unit', unit_price: 'unit_price',
  discount: 'discount_amount', taxable_value: 'taxable_amount', cgst: 'cgst_amount', sgst: 'sgst_amount', igst: 'igst_amount', total: 'total_amount',
};

const SECTION_KEYS = {
  company_header: 'printHeader', tax_summary: 'showHsnSummary', bank_details: 'showBankDetails', terms_conditions: 'printTerms',
  signature: 'showAuthorizedSignature', qr_code: 'showQrCode',
};

const FONTS = { Roboto: 'Roboto, sans-serif' };

const parse = (template) => {
  const config = template?.configJson ?? template ?? {};
  if (typeof config !== 'string') return config;
  try {
    return JSON.parse(config);
  } catch {
    return {};
  }
};

export const isThermalTemplate = (template) => String(parse(template).paperSize || '').startsWith('THERMAL') || parse(template).layout === 'thermal';

function columnsOf(columns) {
  const chosen = (columns || []).filter((c) => COLUMN_KEYS[c.key]).map((c) => ({
    ...ALL_CUSTOMIZABLE_COLUMNS.find((x) => x.key === COLUMN_KEYS[c.key]),
    label: c.label || c.key,
    align: c.align || 'left',
    width: c.width || '8%',
    visible: c.visible !== false,
  }));
  if (!chosen.some((c) => c.visible)) return null;
  const taxShown = chosen.some((c) => c.visible && ['cgst_amount', 'sgst_amount'].includes(c.key));
  const used = new Set(chosen.map((c) => c.key));
  return [
    // CGST / SGST and IGST belong together: the document shows the ones that apply to it.
    ...chosen.map((c) => (c.key === 'igst_amount' ? { ...c, visible: c.visible || taxShown } : c)),
    ...ALL_CUSTOMIZABLE_COLUMNS.filter((c) => !used.has(c.key)).map((c) => ({ ...c, visible: false })),
  ];
}

/** The print settings a template stands for (only the settings it defines). */
export function templateToPrintSettings(template) {
  const t = parse(template);
  const out = { ...(LAYOUTS[String(t.layout || 'classic').toLowerCase()] || LAYOUTS.classic) };
  if (['A4', 'A5', 'Letter', 'Legal'].includes(t.paperSize)) out.paperSize = t.paperSize;
  if (t.orientation) out.orientation = /land/i.test(t.orientation) ? 'Landscape' : 'Portrait';
  if (t.fontFamily) out.fontFamily = FONTS[t.fontFamily] || 'Inter, sans-serif';
  ['topMargin', 'bottomMargin', 'leftMargin', 'rightMargin'].forEach((key) => {
    if (Number.isFinite(Number(t[key])) && t[key] !== null && t[key] !== '') out[key] = Number(t[key]);
  });
  if (t.lineHeight) out.lineHeight = String(t.lineHeight);
  const c = t.colors || {};
  const plain = t.saveInk ? { headerBg: '#ffffff', tableHeaderBg: '#ffffff', sectionBg: '#ffffff', grandTotalBg: '#ffffff' } : {};
  if (Object.keys(c).length || t.saveInk) {
    const text = c.text || '#1E293B';
    out.theme = {
      ...(c.primary ? { primary: c.primary, sectionHeading: c.primary, tableHeaderBg: c.headerBg || c.primary, grandTotalBg: c.accent || '#ffffff', grandTotalText: c.primary } : {}),
      ...(c.secondary ? { secondary: c.secondary, accent: c.secondary } : {}),
      ...(c.headerBg ? { headerBg: c.headerBg } : {}),
      ...(c.headerText ? { headerText: c.headerText, tableHeaderText: c.headerText } : {}),
      ...(c.border ? { tableBorder: c.border } : {}),
      sectionBg: '#ffffff',
      footerText: text,
      ...plain,
      ...(t.saveInk ? { headerText: text, tableHeaderText: text } : {}),
    };
  }
  const columns = columnsOf(t.columns);
  if (columns) out.columns = columns;
  Object.entries(SECTION_KEYS).forEach(([from, to]) => {
    if (t.sections && t.sections[from] !== undefined) out[to] = t.sections[from] !== false;
  });
  if (t.sections && t.sections.ship_to === false) out.billingShippingLayout = 'billing-only';
  return out;
}

/** A complete configuration to preview a template with, independent of any firm. */
export function templatePreviewConfig(template, sample = null) {
  return {
    ...deepMerge(standardPrintConfig('sale'), templateToPrintSettings(template)),
    autoColumns: true,
    ...(sample ? { companyName: sample.companyName, addressText: sample.companyAddress, gstinText: sample.companyGstin, phoneText: sample.companyPhone, emailText: sample.companyEmail, bankName: sample.bankName, accountNo: sample.bankAccountNo, ifsc: sample.bankIfsc, branch: sample.bankBranch } : {}),
  };
}

/** The sample invoice of the template pages as a document record. */
export function sampleToRecord(sample) {
  const inter = Boolean(sample.isInterstate);
  return {
    ...sample,
    __sample: true,
    linesLoaded: true,
    billingAddress: sample.partyAddress,
    shippingAddress: [sample.shipToName, sample.shipToAddress].filter(Boolean).join('\n'),
    stateOfSupply: sample.placeOfSupply,
    cgstTotal: inter ? 0 : sample.cgstTotal,
    sgstTotal: inter ? 0 : sample.sgstTotal,
    igstTotal: inter ? sample.igstTotal || sample.totalTax : 0,
    total: sample.grandTotal,
    discountTotal: sample.totalDiscount,
    received: sample.receivedAmount,
    balance: sample.balanceDue,
    items: (sample.items || []).map((i) => ({
      ...i,
      hsn: i.hsn_sac,
      quantity: i.qty,
      price: i.unitPrice,
      taxPercent: i.gstRate,
      discountAmount: i.discount,
      taxableAmount: i.taxableValue,
      taxAmount: inter ? i.igstAmount : i.cgstAmount + i.sgstAmount,
      cgst: inter ? 0 : i.cgstAmount,
      sgst: inter ? 0 : i.sgstAmount,
      igst: inter ? i.igstAmount : 0,
      amount: i.totalAmount,
    })),
  };
}

/** Uses a template for the sales invoices of the active firm: saved into its print settings and used everywhere. */
export async function applyTemplateToFirm(template) {
  const doc = getPrintDocument();
  const settings = templateToPrintSettings(template);
  return savePrintDocument({ ...doc, overrides: { ...doc.overrides, sale: deepMerge(doc.overrides.sale || {}, settings) } });
}
