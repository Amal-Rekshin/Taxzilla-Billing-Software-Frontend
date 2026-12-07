/**
 * sampleInvoice.js
 * Comprehensive sample invoice used for live template designer previews,
 * gallery thumbnails, and automated rendering verification tests.
 */

export const SAMPLE_INVOICE = {
  id: 'sample-inv-001',
  docTitle: 'Tax Invoice',
  docNo: 'INV-2026-0042',
  date: '19-11-2026',
  dueDate: '04-12-2026',
  paymentStatus: 'PAID',
  placeOfSupply: 'Tamil Nadu (33)',
  isInterstate: false,

  // Company details
  companyName: 'Taxzilla Accounts Solutions',
  companyAddress: 'Suite 402, Alpha Tech Towers, OMR IT Highway, Chennai, Tamil Nadu 600096',
  companyPhone: '+91 98765 43210',
  companyEmail: 'billing@taxzilla.in',
  companyGstin: '33AAACT1234F1Z5',
  companyPan: 'AAACT1234F',
  companyState: 'Tamil Nadu',
  companyStateCode: '33',

  // Customer / Bill To
  partyName: 'Apex Dynamics Logistics Ltd',
  partyAddress: 'Plot 18, Guindy Industrial Estate, Chennai, Tamil Nadu 600032',
  partyPhone: '+91 94440 12345',
  partyEmail: 'accounts@apexdynamics.com',
  partyGstin: '33AABCA9876K1ZY',
  partyPan: 'AABCA9876K',
  partyState: 'Tamil Nadu',
  partyStateCode: '33',

  // Ship To (Consignee)
  shipToName: 'Apex Dynamics Warehouse 4',
  shipToAddress: 'NH-48 Bypass, Sriperumbudur Hub, Kanchipuram 602105',

  // Line Items
  items: [
    {
      id: 'item-1',
      name: 'Cloud Accounting Server License - Annual Enterprise',
      hsn_sac: '998313',
      qty: 2,
      unit: 'NOS',
      unitPrice: 12500,
      discount: 1000,
      taxableValue: 24000,
      gstRate: 18,
      cgstRate: 9,
      cgstAmount: 2160,
      sgstRate: 9,
      sgstAmount: 2160,
      igstRate: 18,
      igstAmount: 4320,
      cessAmount: 0,
      totalAmount: 28320,
    },
    {
      id: 'item-2',
      name: 'Hardware POS Barcode Terminal Pro X200',
      hsn_sac: '847160',
      qty: 1,
      unit: 'SET',
      unitPrice: 18000,
      discount: 0,
      taxableValue: 18000,
      gstRate: 18,
      cgstRate: 9,
      cgstAmount: 1620,
      sgstRate: 9,
      sgstAmount: 1620,
      igstRate: 18,
      igstAmount: 3240,
      cessAmount: 0,
      totalAmount: 21240,
    },
    {
      id: 'item-3',
      name: 'High-Speed 80mm Thermal Paper Rolls (Pack of 50)',
      hsn_sac: '481190',
      qty: 5,
      unit: 'BOX',
      unitPrice: 1200,
      discount: 200,
      taxableValue: 5800,
      gstRate: 12,
      cgstRate: 6,
      cgstAmount: 348,
      sgstRate: 6,
      sgstAmount: 348,
      igstRate: 12,
      igstAmount: 696,
      cessAmount: 0,
      totalAmount: 6496,
    },
  ],

  // Summary Totals
  totalQty: 8,
  subTotal: 47800,
  totalDiscount: 1200,
  taxableTotal: 47800,
  cgstTotal: 4128,
  sgstTotal: 4128,
  igstTotal: 8256,
  cessTotal: 0,
  totalTax: 8256,
  grandTotal: 56056,
  receivedAmount: 56056,
  balanceDue: 0,
  amountInWords: 'Fifty Six Thousand Fifty Six Rupees only',

  // Bank & UPI
  bankName: 'HDFC Bank Ltd',
  bankAccountNo: '50200088991122',
  bankIfsc: 'HDFC0001234',
  bankBranch: 'OMR Road, Chennai',
  upiId: 'taxzilla@hdfcbank',

  // Notes & Sign
  terms: '1. Payment is strictly due within 15 days of invoice date.\n2. Goods once sold are subject to manufacturer replacement warranty.\n3. All disputes subject to Chennai jurisdiction.',
  authorizedSignatory: 'Taxzilla Technologies Pvt Ltd',
};

/**
 * Generates sample invoice with 1, 12, or 40 items for testing pagination/breaks.
 */
export function generateSampleInvoice(itemCount = 3, isInterstate = false) {
  const base = { ...SAMPLE_INVOICE, isInterstate };

  if (isInterstate) {
    base.partyState = 'Tamil Nadu';
    base.partyStateCode = '33';
    base.partyGstin = '29AABCA9876K1ZY';
    base.placeOfSupply = 'Tamil Nadu (33)';
  }
  if (itemCount === 3) {
    return base;
  }

  const generatedItems = [];
  let subTotal = 0;
  let taxTotal = 0;

  for (let i = 1; i <= itemCount; i++) {
    const rate = 1000 + (i * 150);
    const tax = Math.round(rate * 0.18);
    const tot = rate + tax;
    subTotal += rate;
    taxTotal += tax;

    generatedItems.push({
      id: `item-${i}`,
      name: `Commercial Product / Service SKU #${1000 + i} - Standard Batch Package`,
      hsn_sac: '998313',
      qty: 1,
      unit: 'NOS',
      unitPrice: rate,
      discount: 0,
      taxableValue: rate,
      gstRate: 18,
      cgstRate: isInterstate ? 0 : 9,
      cgstAmount: isInterstate ? 0 : Math.round(tax / 2),
      sgstRate: isInterstate ? 0 : 9,
      sgstAmount: isInterstate ? 0 : Math.round(tax / 2),
      igstRate: isInterstate ? 18 : 0,
      igstAmount: isInterstate ? tax : 0,
      cessAmount: 0,
      totalAmount: tot,
    });
  }

  base.items = generatedItems;
  base.subTotal = subTotal;
  base.taxableTotal = subTotal;
  base.totalTax = taxTotal;
  base.cgstTotal = isInterstate ? 0 : Math.round(taxTotal / 2);
  base.sgstTotal = isInterstate ? 0 : Math.round(taxTotal / 2);
  base.igstTotal = isInterstate ? taxTotal : 0;
  base.grandTotal = subTotal + taxTotal;
  base.receivedAmount = base.grandTotal;

  return base;
}

export const getSampleInvoice = generateSampleInvoice;

