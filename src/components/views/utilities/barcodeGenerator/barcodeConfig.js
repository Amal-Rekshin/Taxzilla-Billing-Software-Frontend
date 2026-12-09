import JsBarcode from 'jsbarcode';

import businessProfileService from '../../../../utils/businessProfile';

// Retrieve active business profile or sensible default
export const getActiveBusinessProfile = () => {
  const parsed = businessProfileService.getProfile();
  return {
    businessName: parsed?.businessName || parsed?.name || 'Taxzilla Store',
    phoneNumber: parsed?.phoneNumber || parsed?.phone || '',
    gstin: parsed?.gstin || '',
  };
};

// Standard presets configuration for Label sizes
export const DEFAULT_LABEL_SIZES = {
  // Thermal Label Roll Printers
  '2 Labels (50×25mm)': {
    name: '2 Labels (50×25mm)',
    printerType: 'label',
    widthMm: 50,
    heightMm: 25,
    cols: 2,
    rollWidthMm: 104,
    gapMm: 3,
    barcodeHeight: 28,
    barcodeWidth: 1.3,
  },
  '1 Label (50×25mm)': {
    name: '1 Label (50×25mm)',
    printerType: 'label',
    widthMm: 50,
    heightMm: 25,
    cols: 1,
    rollWidthMm: 54,
    gapMm: 2,
    barcodeHeight: 30,
    barcodeWidth: 1.4,
  },
  '1 Label (100×50mm)': {
    name: '1 Label (100×50mm)',
    printerType: 'label',
    widthMm: 100,
    heightMm: 50,
    cols: 1,
    rollWidthMm: 104,
    gapMm: 3,
    barcodeHeight: 52,
    barcodeWidth: 2.0,
  },
  '2 Labels (38×25mm)': {
    name: '2 Labels (38×25mm)',
    printerType: 'label',
    widthMm: 38,
    heightMm: 25,
    cols: 2,
    rollWidthMm: 80,
    gapMm: 2,
    barcodeHeight: 26,
    barcodeWidth: 1.1,
  },
  '3 Labels (32×19mm)': {
    name: '3 Labels (32×19mm)',
    printerType: 'label',
    widthMm: 32,
    heightMm: 19,
    cols: 3,
    rollWidthMm: 102,
    gapMm: 2,
    barcodeHeight: 20,
    barcodeWidth: 1.0,
  },

  // Regular A4 Sheet Printers (Avery style die-cut sticker sheets)
  '24 Labels (A4 - 3×8)': {
    name: '24 Labels (A4 - 3×8)',
    printerType: 'regular',
    widthMm: 64,
    heightMm: 33.8,
    cols: 3,
    rowsPerPage: 8,
    barcodeHeight: 34,
    barcodeWidth: 1.4,
  },
  '40 Labels (A4 - 4×10)': {
    name: '40 Labels (A4 - 4×10)',
    printerType: 'regular',
    widthMm: 48.5,
    heightMm: 25.4,
    cols: 4,
    rowsPerPage: 10,
    barcodeHeight: 26,
    barcodeWidth: 1.2,
  },
  '65 Labels (A4 - 5×13)': {
    name: '65 Labels (A4 - 5×13)',
    printerType: 'regular',
    widthMm: 38.1,
    heightMm: 21.2,
    cols: 5,
    rowsPerPage: 13,
    barcodeHeight: 20,
    barcodeWidth: 1.0,
  },
  '84 Labels (A4 - 4×21)': {
    name: '84 Labels (A4 - 4×21)',
    printerType: 'regular',
    widthMm: 46,
    heightMm: 11.1,
    cols: 4,
    rowsPerPage: 21,
    barcodeHeight: 16,
    barcodeWidth: 0.9,
  },
  '12 Labels (A4 - 2×6)': {
    name: '12 Labels (A4 - 2×6)',
    printerType: 'regular',
    widthMm: 105,
    heightMm: 48,
    cols: 2,
    rowsPerPage: 6,
    barcodeHeight: 48,
    barcodeWidth: 1.8,
  },
};

/**
 * Generates an SVG string representation of a Code 128 barcode for printing
 */
export function generateBarcodeSvgString(code, options = {}) {
  if (typeof document === 'undefined') return '';
  const cleanCode = String(code || 'ITEM-CODE').trim();
  try {
    const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    JsBarcode(svgEl, cleanCode, {
      format: 'CODE128',
      displayValue: false,
      margin: 0,
      width: options.width || 1.3,
      height: options.height || 28,
      lineColor: '#000000',
    });
    return svgEl.outerHTML;
  } catch (e) {
    return `<div style="font-family:monospace;font-size:10px;font-weight:bold;letter-spacing:1px;border-top:1px dashed #000;border-bottom:1px dashed #000;padding:2px 0;">||| |||| || ||| ${cleanCode}</div>`;
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Print Engine: Prepares printable HTML and launches native browser print dialog
 */
export function printBarcodeLabels({
  stickers,
  printerType,
  currentSizeConfig,
  additionalFields,
  businessName,
  onSuccess,
}) {
  const cfg = currentSizeConfig || DEFAULT_LABEL_SIZES['2 Labels (50×25mm)'];
  const cols = Math.max(1, Number(cfg.cols) || 2);
  const widthMm = Number(cfg.widthMm) || 50;
  const heightMm = Number(cfg.heightMm) || 25;
  const gapMm = Number(cfg.gapMm) || 2;
  const stickersHtml = stickers
    .map((stk) => {
      const svgHtml = generateBarcodeSvgString(stk.itemCode || 'CODE', {
        width: cfg.barcodeWidth || 1.3,
        height: cfg.barcodeHeight || 28,
      });

      return `
        <div class="sticker-card">
          ${additionalFields.companyName && stk.header ? `<div class="sticker-header">${escapeHtml(stk.header)}</div>` : ''}
          <div class="sticker-barcode">
            ${svgHtml}
          </div>
          ${additionalFields.itemCode ? `<div class="sticker-code">${escapeHtml(stk.itemCode || '')}</div>` : ''}
          ${additionalFields.mrp && stk.line1 ? `<div class="sticker-line">${escapeHtml(stk.line1)}</div>` : ''}
          ${additionalFields.salePrice && stk.line2 ? `<div class="sticker-line">${escapeHtml(stk.line2)}</div>` : ''}
          ${additionalFields.line3 && stk.line3 ? `<div class="sticker-line">${escapeHtml(stk.line3)}</div>` : ''}
          ${additionalFields.line4 && stk.line4 ? `<div class="sticker-line">${escapeHtml(stk.line4)}</div>` : ''}
        </div>
      `;
    })
    .join('');

  const isThermal = printerType === 'label';
  const pageCss = isThermal
    ? `@page { size: ${widthMm * cols + (cols > 1 ? gapMm : 0)}mm ${heightMm}mm; margin: 0; }`
    : `@page { size: A4 portrait; margin: 8mm 6mm; }`;

  const printHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Barcode Labels - ${escapeHtml(businessName || 'Taxzilla')}</title>
  <style>
    ${pageCss}
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    .print-grid {
      display: grid;
      grid-template-columns: repeat(${cols}, ${widthMm}mm);
      gap: ${gapMm}mm;
      justify-content: ${isThermal ? 'center' : 'start'};
      padding: ${isThermal ? '0' : '4mm'};
    }
    .sticker-card {
      width: ${widthMm}mm;
      height: ${heightMm}mm;
      padding: 1.5mm 2mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      background: #ffffff;
      border: 0.5px solid #e2e8f0;
      page-break-inside: avoid;
      break-inside: avoid;
      overflow: hidden;
    }
    .sticker-header {
      font-size: 8pt;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.1;
      margin-bottom: 1mm;
      max-width: 100%;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    .sticker-barcode {
      display: flex;
      justify-content: center;
      align-items: center;
      max-width: 95%;
      margin: 0 auto;
    }
    .sticker-barcode svg {
      max-width: 100%;
      height: ${cfg.barcodeHeight || 28}px;
      display: block;
    }
    .sticker-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 7.5pt;
      font-weight: 700;
      color: #334155;
      letter-spacing: 1px;
      margin-top: 0.8mm;
    }
    .sticker-line {
      font-size: 6.8pt;
      font-weight: 600;
      color: #475569;
      line-height: 1.2;
      max-width: 100%;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    @media screen {
      body { background: #f1f5f9; padding: 20px; display: flex; justify-content: center; }
      .print-grid { background: #ffffff; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); border-radius: 6px; }
    }
  </style>
</head>
<body>
  <div class="print-grid">
    ${stickersHtml}
  </div>
</body>
</html>`;

  const oldFrame = document.getElementById('taxzilla-barcode-print-frame');
  if (oldFrame) oldFrame.remove();

  const printFrame = document.createElement('iframe');
  printFrame.id = 'taxzilla-barcode-print-frame';
  printFrame.setAttribute('aria-hidden', 'true');
  printFrame.style.position = 'fixed';
  printFrame.style.left = '-9999px';
  printFrame.style.top = '0';
  printFrame.style.width = '210mm';
  printFrame.style.height = '297mm';
  printFrame.style.border = '0';
  printFrame.style.opacity = '0';
  printFrame.style.pointerEvents = 'none';
  document.body.appendChild(printFrame);

  const frameWin = printFrame.contentWindow;
  const frameDoc = frameWin?.document || printFrame.contentDocument;

  if (frameDoc) {
    frameDoc.open();
    frameDoc.write(printHtml);
    frameDoc.close();
  }

  if (onSuccess) onSuccess();

  setTimeout(() => {
    try {
      if (frameWin && typeof frameWin.print === 'function') {
        frameWin.focus();
        frameWin.print();
        return;
      }
    } catch {
      // Fall through to popup fallback
    }
    const popup = window.open('', '_blank', 'width=840,height=680');
    if (popup) {
      popup.document.open();
      popup.document.write(printHtml);
      popup.document.close();
      popup.focus();
      setTimeout(() => popup.print(), 250);
    }
  }, 200);
}
