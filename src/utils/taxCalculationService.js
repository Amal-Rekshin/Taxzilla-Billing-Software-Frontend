/**
 * Centralized Tax and GST Calculation Service for Taxzilla Frontend
 *
 * Implements high-precision financial arithmetic matching the backend authoritative GstCalculator.
 * Supports:
 * - Tax Exclusive (Without Tax) and Tax Inclusive (With Tax) pricing
 * - Item-wise percentage and fixed rupee discount
 * - Document-level discount and additional incidental charges (Freight, Packaging, etc.)
 * - Intra-state (CGST + SGST or UTGST for Union Territories without legislature) vs Inter-state (IGST)
 * - Compensation Cess
 * - Half-up rounding to 2 decimal places with zero-paisa split drift
 */

import { getTaxRateNumber } from '../data/taxRates.js';

// Union Territories without legislature that levy UTGST instead of SGST
const UT_STATE_CODES = new Set(['04', '25', '26', '31', '35', '38', '97']);

/**
 * Checks if a 2-digit GST state code represents a Union Territory without legislature
 */
export function isUnionTerritoryWithoutLegislature(stateCode) {
  if (!stateCode) return false;
  const clean = String(stateCode).trim().padStart(2, '0');
  return UT_STATE_CODES.has(clean);
}

/**
 * Rounds a number to specified decimal places using round-half-up
 */
export function roundTo(val, decimals = 2) {
  const n = Number(val);
  if (isNaN(n) || !isFinite(n)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((n + Number.EPSILON) * factor) / factor;
}

/**
 * GST of one line, matching the backend GstCalculator: for an intra-state supply CGST and SGST are each computed
 * and rounded on their own (half = taxable x rate / 200), so they are always equal and the line's GST is their sum;
 * inter-state IGST = taxable x rate / 100. With a tax-inclusive price pass the inclusive net amount: the entered
 * price stays the line total and an odd paisa moves into the taxable value.
 * Returns { taxable, tax, cgst, sgst, igst }.
 */
export function splitLineGst({ taxable = 0, rate = 0, isInterState = false, inclusiveNet = null }) {
  const r = Number(rate) || 0;
  if (r <= 0) {
    const t = inclusiveNet !== null ? roundTo(inclusiveNet) : roundTo(taxable);
    return { taxable: t, tax: 0, cgst: 0, sgst: 0, igst: 0 };
  }
  if (inclusiveNet !== null) {
    const net = Math.max(0, Number(inclusiveNet) || 0);
    const rawTaxable = roundTo(net / (1 + r / 100));
    const rawTax = roundTo(net - rawTaxable);
    if (isInterState) return { taxable: rawTaxable, tax: rawTax, cgst: 0, sgst: 0, igst: rawTax };
    const half = roundTo(rawTax / 2);
    return { taxable: roundTo(net - 2 * half), tax: roundTo(2 * half), cgst: half, sgst: half, igst: 0 };
  }
  const base = Math.max(0, Number(taxable) || 0);
  if (isInterState) {
    const igst = roundTo((base * r) / 100);
    return { taxable: roundTo(base), tax: igst, cgst: 0, sgst: 0, igst };
  }
  const half = roundTo((base * r) / 200);
  return { taxable: roundTo(base), tax: roundTo(2 * half), cgst: half, sgst: half, igst: 0 };
}

/**
 * Calculates values for an individual line row.
 * Returns { qty, pricePerUnit, grossAmount, discountAmount, discountPercent, taxableAmount, taxPercent, taxAmount, cessRate, cessAmount, totalAmount }
 */
export function calculateLineValues({
  qty = 0,
  pricePerUnit = 0,
  discountPercent = '',
  discountAmount = '',
  taxPercent = 'Select',
  priceTaxType = 'Without Tax',
  cessRate = 0,
  cessAmount = '',
  isExempt = false,
  isInterState = null,
}) {
  const nQty = parseFloat(qty) || 0;
  const nPrice = parseFloat(pricePerUnit) || 0;
  const gross = roundTo(nQty * nPrice);

  let nDiscPercent = parseFloat(discountPercent) || 0;
  let nDiscAmt = parseFloat(discountAmount) || 0;

  // Sync discount amount if percent is provided and amount is empty
  if (nDiscPercent > 0 && !discountAmount && gross > 0) {
    nDiscAmt = roundTo((gross * nDiscPercent) / 100);
  } else if (nDiscAmt > 0 && !discountPercent && gross > 0) {
    nDiscPercent = roundTo((nDiscAmt / gross) * 100);
  }

  // Ensure discount does not exceed gross
  nDiscAmt = Math.min(nDiscAmt, gross);

  const rate = isExempt ? 0 : getTaxRateNumber(taxPercent);
  const nCessRate = isExempt ? 0 : (parseFloat(cessRate) || 0);

  let taxable = 0;
  let tax = 0;
  let cess = 0;
  let total = 0;

  const isInclusive = priceTaxType === 'With Tax';

  if (isInclusive) {
    // Price includes tax: netInclusive = gross - discount
    const netInclusive = Math.max(0, gross - nDiscAmt);
    const combinedRate = rate + nCessRate;
    if (combinedRate > 0) {
      taxable = roundTo(netInclusive / (1 + combinedRate / 100));
      const totalTaxAndCess = roundTo(netInclusive - taxable);
      if (nCessRate > 0 && rate > 0) {
        cess = roundTo(taxable * (nCessRate / 100));
        tax = roundTo(totalTaxAndCess - cess);
      } else if (nCessRate > 0) {
        cess = totalTaxAndCess;
        tax = 0;
      } else {
        tax = totalTaxAndCess;
        cess = 0;
        if (isInterState !== null) {
          // Known supply type: equal CGST/SGST halves, entered price stays the line total.
          const g = splitLineGst({ rate, isInterState, inclusiveNet: netInclusive });
          taxable = g.taxable;
          tax = g.tax;
        }
      }
    } else {
      taxable = netInclusive;
      tax = 0;
      cess = 0;
    }
    total = netInclusive;
  } else {
    // Price excludes tax: tax added on top
    taxable = Math.max(0, roundTo(gross - nDiscAmt));
    tax = isExempt || rate <= 0 ? 0
      : (isInterState !== null ? splitLineGst({ taxable, rate, isInterState }).tax : roundTo((taxable * rate) / 100));
    cess = isExempt || nCessRate <= 0 ? (parseFloat(cessAmount) || 0) : roundTo((taxable * nCessRate) / 100);
    total = roundTo(taxable + tax + cess);
  }

  return {
    qty: nQty,
    pricePerUnit: nPrice,
    grossAmount: gross,
    discountAmount: nDiscAmt > 0 ? nDiscAmt : 0,
    discountPercent: nDiscPercent > 0 ? nDiscPercent : 0,
    taxableAmount: taxable,
    taxPercent: rate,
    taxAmount: tax,
    cessRate: nCessRate,
    cessAmount: cess,
    totalAmount: total,
    priceTaxType,
  };
}

/**
 * Calculates complete document totals according to Indian GST rules.
 * Splitting:
 * - Same state -> CGST (50%) + SGST (50%) or UTGST (50% if union territory without legislature)
 * - Different state -> IGST (100%)
 */
export function calculateDocumentTotals({
  rows = [],
  priceTaxType = 'Without Tax',
  overallDiscountPercent = 0,
  overallDiscountAmount = 0,
  additionalCharges = 0,
  shippingCharge = 0,
  packagingCharge = 0,
  otherCharge = 0,
  isRoundOff = true,
  businessStateCode = '33', // Default Tamil Nadu
  placeOfSupplyStateCode = '33',
}) {
  // Determine State Tax Treatment (needed per line: CGST/SGST halves are rounded per line, like the backend)
  const bState = String(businessStateCode || '').trim().padStart(2, '0');
  const pState = String(placeOfSupplyStateCode || businessStateCode || '').trim().padStart(2, '0');
  const isInterState = Boolean(bState && pState && bState !== pState);
  const isUtgst = !isInterState && isUnionTerritoryWithoutLegislature(bState);

  let lineTaxableSum = 0;
  let lineTaxSum = 0;
  let lineCessSum = 0;
  let lineGrossSum = 0;
  let lineDiscountSum = 0;
  let totalQtySum = 0;

  rows.forEach((r) => {
    const qty = parseFloat(r.qty) || 0;
    const price = parseFloat(r.pricePerUnit) || 0;
    if (qty <= 0 && price <= 0 && !r.amount) return;

    const rowCalc = calculateLineValues({
      qty,
      pricePerUnit: price,
      discountPercent: r.discountPercent,
      discountAmount: r.discountAmount,
      taxPercent: r.taxPercent,
      priceTaxType,
      cessRate: r.cessRate,
      cessAmount: r.cessAmount,
      isExempt: Boolean(r.exempt),
      isInterState,
    });

    lineTaxableSum += rowCalc.taxableAmount;
    lineTaxSum += rowCalc.taxAmount;
    lineCessSum += rowCalc.cessAmount;
    lineGrossSum += rowCalc.grossAmount;
    lineDiscountSum += rowCalc.discountAmount;
    totalQtySum += qty;
  });

  lineTaxableSum = roundTo(lineTaxableSum);
  lineTaxSum = roundTo(lineTaxSum);
  lineCessSum = roundTo(lineCessSum);
  lineGrossSum = roundTo(lineGrossSum);
  lineDiscountSum = roundTo(lineDiscountSum);

  // Overall Document Discount
  let docDiscount = parseFloat(overallDiscountAmount) || 0;
  const docDiscPct = parseFloat(overallDiscountPercent) || 0;
  if (docDiscPct > 0 && docDiscount === 0 && lineTaxableSum > 0) {
    docDiscount = roundTo((lineTaxableSum * docDiscPct) / 100);
  }
  docDiscount = Math.min(docDiscount, lineTaxableSum);

  // Incidental / Additional Charges (Section 15 valuation)
  const addCharges = (parseFloat(additionalCharges) || 0) +
    (parseFloat(shippingCharge) || 0) +
    (parseFloat(packagingCharge) || 0) +
    (parseFloat(otherCharge) || 0);

  const netTaxable = roundTo(Math.max(0, lineTaxableSum - docDiscount) + addCharges);

  let cgstTotal = 0;
  let sgstTotal = 0;
  let utgstTotal = 0;
  let igstTotal = 0;

  if (isInterState) {
    igstTotal = lineTaxSum;
  } else {
    // Each line's GST is already two equal rounded halves, so the document halves are exactly equal too.
    const halfTax = roundTo(lineTaxSum / 2);
    const balanceTax = halfTax;
    cgstTotal = halfTax;
    if (isUtgst) {
      utgstTotal = balanceTax;
    } else {
      sgstTotal = balanceTax;
    }
  }

  const exactGrandTotal = roundTo(netTaxable + lineTaxSum + lineCessSum);
  let roundOff = 0;
  let finalPayable = exactGrandTotal;

  if (isRoundOff) {
    finalPayable = Math.round(exactGrandTotal);
    roundOff = roundTo(finalPayable - exactGrandTotal);
  }

  return {
    lineGrossSum,
    lineDiscountSum,
    taxableTotal: netTaxable,
    totalTax: lineTaxSum,
    cgstTotal,
    sgstTotal,
    utgstTotal,
    igstTotal,
    cessTotal: lineCessSum,
    documentDiscount: docDiscount,
    additionalCharges: addCharges,
    exactGrandTotal,
    roundOff,
    grandTotal: finalPayable,
    isInterState,
    isUtgst,
    totalQtySum,
  };
}

export default {
  splitLineGst,
  calculateLineValues,
  calculateDocumentTotals,
  isUnionTerritoryWithoutLegislature,
  roundTo,
};
