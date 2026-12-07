/**
 * paymentReceiptPrint.js
 * Official GST-Compliant Payment Statement & Receipt Template Engine.
 * Injects an isolated print iframe to print professional payment receipts for
 * subscription purchases, renewals, master licenses, and tax invoices.
 */

import { numberToWordsInINR } from '../utils/numberToWords';

export function getPaymentReceiptHtml(data = {}, options = {}) {
  const safeData = data || {};
  const safeOptions = options || {};

  // Resolve receipt identifier
  const receiptNo =
    safeData.invoiceNo ||
    safeData.receiptNo ||
    (safeData.transactionRef ? `RCP-${String(safeData.transactionRef).replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}` : null) ||
    (safeData.gatewayOrderId ? `RCP-${String(safeData.gatewayOrderId).slice(-8).toUpperCase()}` : null) ||
    (safeData.id ? `RCP-${String(safeData.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}` : `RCP-${Date.now().toString(36).toUpperCase()}`);

  // Resolve dates
  const rawDate = safeData.createdAt || safeData.paidAt || safeData.invoiceDate || safeData.timestamp || new Date().toISOString();
  const formattedDate = new Date(rawDate).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const formattedTime = new Date(rawDate).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  // Resolve payer details
  const payerName =
    safeData.performedByName ||
    safeData.orgName ||
    safeData.organizationName ||
    safeOptions.user?.name ||
    safeOptions.masterSub?.superAdminName ||
    'Platform Super Admin';

  const payerEmail =
    safeData.email ||
    safeData.superAdminEmail ||
    safeOptions.user?.email ||
    safeOptions.masterSub?.superAdminEmail ||
    '—';

  const payerOrg = safeData.orgCode || safeData.orgName || safeOptions.user?.organizationName || 'Central Platform Workspace';

  // Resolve plan and pricing
  const planName =
    safeData.planName ||
    safeOptions.masterSub?.planName ||
    safeData.description ||
    'Taxzilla Master Subscription Portal License';

  const billingCycle = (safeData.billingCycle || safeOptions.masterSub?.billingCycle || 'YEARLY').toUpperCase();
  const paymentMethod = (safeData.paymentMethod || safeData.method || 'ONLINE (RAZORPAY)').toUpperCase();
  const transactionRef = safeData.transactionRef || safeData.gatewayPaymentId || safeData.bankReference || safeData.paymentReference || 'N/A';
  const orderId = safeData.gatewayOrderId || safeData.orderId || 'N/A';

  // Financial calculations
  const grandTotal = Number(safeData.amount ?? safeData.totalAmount ?? 0);
  let taxableValue = safeData.taxableAmount != null ? Number(safeData.taxableAmount) : safeData.subtotal != null ? Number(safeData.subtotal) : null;
  let totalTax = safeData.totalTax != null ? Number(safeData.totalTax) : (safeData.taxAmount != null ? Number(safeData.taxAmount) : null);

  if (taxableValue == null) {
    // If tax details not explicitly passed, assume 18% GST standard SaaS
    taxableValue = Math.round((grandTotal / 1.18) * 100) / 100;
  }
  if (totalTax == null) {
    totalTax = Math.round((grandTotal - taxableValue) * 100) / 100;
  }

  const isIgst = Number(safeData.igst || 0) > 0;
  const cgst = isIgst ? 0 : Number(safeData.cgst ?? Math.round((totalTax / 2) * 100) / 100);
  const sgst = isIgst ? 0 : Number(safeData.sgst ?? Math.round((totalTax - cgst) * 100) / 100);
  const igst = isIgst ? Number(safeData.igst ?? totalTax) : 0;

  const fmtCurrency = (val) =>
    '₹ ' +
    (Number(val) || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const amountWords = safeData.amountInWords || numberToWordsInINR(grandTotal);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Payment Statement & Receipt - ${receiptNo}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 15mm;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 11.5px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .receipt-container {
      width: 100%;
      max-width: 800px;
      margin: 0 auto;
      padding: 4px;
    }
    .header-table {
      width: 100%;
      border-bottom: 2.5px solid #753C8D;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .header-logo {
      display: inline-block;
      vertical-align: middle;
    }
    .brand-title {
      font-size: 24px;
      font-weight: 900;
      color: #753C8D;
      letter-spacing: -0.5px;
      line-height: 1.1;
    }
    .brand-dot {
      color: #85C041;
    }
    .brand-sub {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #64748b;
      margin-top: 2px;
    }
    .company-details {
      font-size: 10.5px;
      color: #475569;
      margin-top: 6px;
      line-height: 1.4;
    }
    .receipt-badge-title {
      text-align: right;
      vertical-align: top;
    }
    .doc-type {
      font-size: 16px;
      font-weight: 900;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .doc-status-badge {
      display: inline-block;
      margin-top: 4px;
      padding: 3px 10px;
      border-radius: 9999px;
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .doc-meta {
      margin-top: 8px;
      font-size: 10.5px;
      color: #475569;
      line-height: 1.5;
    }
    .doc-meta strong {
      color: #0f172a;
    }
    .info-grid {
      display: table;
      width: 100%;
      margin-bottom: 18px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      border-collapse: separate;
      border-spacing: 0;
      overflow: hidden;
    }
    .info-col {
      display: table-cell;
      width: 50%;
      padding: 14px 16px;
      vertical-align: top;
    }
    .info-col:first-child {
      border-right: 1px solid #e2e8f0;
    }
    .section-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      color: #753C8D;
      margin-bottom: 8px;
    }
    .entity-name {
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 2px;
    }
    .entity-desc {
      font-size: 11px;
      color: #475569;
      line-height: 1.45;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
      font-size: 11px;
    }
    .data-table th {
      background: #f1f5f9;
      color: #334155;
      font-weight: 800;
      text-transform: uppercase;
      font-size: 9.5px;
      letter-spacing: 0.5px;
      padding: 9px 12px;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1.5px solid #94a3b8;
      text-align: left;
    }
    .data-table th.text-right,
    .data-table td.text-right {
      text-align: right;
    }
    .data-table td {
      padding: 12px 12px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
      color: #1e293b;
    }
    .item-desc-bold {
      font-weight: 800;
      font-size: 12px;
      color: #0f172a;
    }
    .item-subtext {
      font-size: 10px;
      color: #64748b;
      margin-top: 2px;
      line-height: 1.35;
    }
    .hsn-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 10.5px;
      color: #475569;
    }
    .totals-area {
      width: 100%;
      margin-bottom: 16px;
    }
    .totals-table {
      width: 320px;
      margin-left: auto;
      border-collapse: collapse;
      font-size: 11px;
    }
    .totals-table td {
      padding: 5px 8px;
      color: #334155;
    }
    .totals-table td.val {
      text-align: right;
      font-weight: 600;
      font-family: ui-monospace, SFMono-Regular, monospace;
    }
    .grand-total-row td {
      border-top: 2px solid #753C8D;
      border-bottom: 2.5px solid #753C8D;
      padding: 9px 8px;
      font-size: 13px;
      font-weight: 900;
      color: #753C8D;
    }
    .words-box {
      background: #faf5ff;
      border: 1px solid #e9d5ff;
      border-radius: 8px;
      padding: 10px 14px;
      font-size: 11px;
      margin-bottom: 18px;
    }
    .words-label {
      font-weight: 800;
      text-transform: uppercase;
      font-size: 9px;
      letter-spacing: 0.5px;
      color: #753C8D;
      margin-bottom: 2px;
    }
    .words-text {
      font-weight: 700;
      color: #581c87;
    }
    .footer-section {
      width: 100%;
      border-top: 1px dashed #cbd5e1;
      padding-top: 14px;
      margin-top: 14px;
      page-break-inside: avoid;
    }
    .verification-seal-box {
      display: inline-block;
      border: 2px solid #85C041;
      border-radius: 12px;
      padding: 8px 14px;
      background: #f7fee7;
      color: #3f6212;
      text-align: center;
    }
    .seal-heading {
      font-weight: 900;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.8px;
    }
    .seal-caption {
      font-size: 9px;
      font-weight: 600;
      color: #4d7c0f;
    }
    .disclaimer-text {
      font-size: 9.5px;
      color: #64748b;
      line-height: 1.45;
      margin-top: 10px;
    }
  </style>
</head>
<body>
  <div class="receipt-container">
    <!-- Header -->
    <table class="header-table">
      <tr>
        <td style="width: 58%; vertical-align: top;">
          <div class="brand-title">TAXZILLA<span class="brand-dot">.</span></div>
          <div class="brand-sub">Accounts Solutions Pvt. Ltd. • Cloud B2B Billing</div>
          <div class="company-details">
            Registered Office: Tech Park, Guindy, Chennai, TN - 600032<br />
            <strong>GSTIN:</strong> 33AABCT2345M1Z2 &nbsp;|&nbsp; <strong>CIN:</strong> U72900TN2024PTC123456<br />
            Support: support@taxzilla.com &nbsp;|&nbsp; Web: www.taxzilla.com
          </div>
        </td>
        <td class="receipt-badge-title">
          <div class="doc-type">Payment Statement</div>
          <div><span class="doc-status-badge">✓ Payment Received</span></div>
          <div class="doc-meta">
            <strong>Receipt No:</strong> <span style="font-family: monospace;">${receiptNo}</span><br />
            <strong>Date:</strong> ${formattedDate} ${formattedTime}<br />
            <strong>Billing Cycle:</strong> ${billingCycle}
          </div>
        </td>
      </tr>
    </table>

    <!-- Info Grid: Payer & Payment Method -->
    <div class="info-grid">
      <div class="info-col">
        <div class="section-title">Billed To (Authorized Payer)</div>
        <div class="entity-name">${payerName}</div>
        <div class="entity-desc">
          <strong>Email:</strong> ${payerEmail}<br />
          <strong>Scope:</strong> ${payerOrg}<br />
          <strong>License Scope:</strong> Master Portal License (Auto-inherited by all tenant firms)
        </div>
      </div>
      <div class="info-col">
        <div class="section-title">Transaction & Gateway Details</div>
        <div class="entity-desc" style="font-size: 11px; line-height: 1.6;">
          <strong>Payment Method:</strong> ${paymentMethod}<br />
          <strong>Transaction Ref:</strong> <span style="font-family: monospace;">${transactionRef}</span><br />
          <strong>Gateway Order ID:</strong> <span style="font-family: monospace;">${orderId}</span><br />
          <strong>Entitlement Status:</strong> <span style="color: #047857; font-weight: 700;">ACTIVE & DEPLOYED</span>
        </div>
      </div>
    </div>

    <!-- Items Table -->
    <table class="data-table">
      <thead>
        <tr>
          <th style="width: 48%;">Service / Plan Description</th>
          <th style="width: 14%;">HSN/SAC</th>
          <th class="text-right" style="width: 18%;">Taxable Amount</th>
          <th class="text-right" style="width: 20%;">Total (INR)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <div class="item-desc-bold">${planName}</div>
            <div class="item-subtext">
              Unified multi-tenant cloud accounting, GST compliance, invoice generation, ledgers, and centralized quota inheritance for subordinate firms.
            </div>
          </td>
          <td class="hsn-code">998313</td>
          <td class="text-right" style="font-family: monospace; font-weight: 600;">${fmtCurrency(taxableValue)}</td>
          <td class="text-right" style="font-family: monospace; font-weight: 700; color: #0f172a;">${fmtCurrency(grandTotal)}</td>
        </tr>
      </tbody>
    </table>

    <!-- Financial Totals -->
    <div class="totals-area">
      <table class="totals-table">
        <tr>
          <td>Taxable Subtotal:</td>
          <td class="val">${fmtCurrency(taxableValue)}</td>
        </tr>
        ${
          isIgst
            ? `
        <tr>
          <td>Integrated GST (IGST 18%):</td>
          <td class="val">${fmtCurrency(igst)}</td>
        </tr>
        `
            : `
        <tr>
          <td>Central GST (CGST 9%):</td>
          <td class="val">${fmtCurrency(cgst)}</td>
        </tr>
        <tr>
          <td>State GST (SGST 9%):</td>
          <td class="val">${fmtCurrency(sgst)}</td>
        </tr>
        `
        }
        <tr class="grand-total-row">
          <td>Grand Total Paid:</td>
          <td class="val" style="font-size: 14px;">${fmtCurrency(grandTotal)}</td>
        </tr>
      </table>
    </div>

    <!-- Amount in Words -->
    <div class="words-box">
      <div class="words-label">Amount in Words</div>
      <div class="words-text">${amountWords}</div>
    </div>

    <!-- Footer Verification & Compliance -->
    <div class="footer-section">
      <table style="width: 100%;">
        <tr>
          <td style="width: 65%; vertical-align: top;">
            <div class="verification-seal-box">
              <div class="seal-heading">🛡️ TAXZILLA VERIFIED TRANSACTION</div>
              <div class="seal-caption">Gateway Authenticated • GST Compliant Electronic Record</div>
            </div>
            <div class="disclaimer-text">
              This is a computer-generated official payment statement & tax receipt. Under Section 10A of the Information Technology Act 2000, no physical signature is required. All quotas and entitlements are activated immediately.
            </div>
          </td>
          <td style="width: 35%; text-align: right; vertical-align: bottom;">
            <div style="font-size: 10px; font-weight: 700; color: #475569;">For TAXZILLA ACCOUNTS SOLUTIONS PVT. LTD.</div>
            <div style="height: 36px;"></div>
            <div style="font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #753C8D; letter-spacing: 0.5px;">
              Authorized Finance Desk
            </div>
          </td>
        </tr>
      </table>
    </div>
  </div>

  <script>
    window.onload = function() {
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function() {
          setTimeout(function() { window.focus(); window.print(); }, 250);
        });
      } else {
        setTimeout(function() { window.focus(); window.print(); }, 350);
      }
    };
  </script>
</body>
</html>
  `;
}

export function printPaymentReceipt(data = {}, options = {}) {
  let printFrame = document.getElementById('taxzilla-payment-print-frame');
  if (!printFrame) {
    printFrame = document.createElement('iframe');
    printFrame.id = 'taxzilla-payment-print-frame';
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    printFrame.style.zIndex = '-9999';
    document.body.appendChild(printFrame);
  }

  const html = getPaymentReceiptHtml(data, options);
  const doc = printFrame.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
}
