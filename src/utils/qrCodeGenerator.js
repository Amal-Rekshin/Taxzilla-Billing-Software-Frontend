/**
 * qrCodeGenerator.js
 * Synchronous QR code SVG / data-URL generation for print pipelines that build HTML strings (invoice prints), plus the
 * UPI payment payload wrapper.
 *
 * The matrix comes from the `qrcode` package (ISO/IEC 18004, error correction level M). The previous home-made
 * encoder produced codes no scanner could read; it was replaced on 2026-12-01. React UIs that can render components
 * use qrcode.react's <QRCodeSVG> instead (see UpiQrCard).
 */
import QRCode from 'qrcode';
import { buildUpiLink } from './upiQr';

/**
 * The QR module matrix of `text` (rows of 0/1), level M by default.
 * @param {string} text
 * @param {{ level?: 'L'|'M'|'Q'|'H' }} [options]
 */
export function encodeQRMatrix(text, options = {}) {
  const qr = QRCode.create(String(text || ''), { errorCorrectionLevel: options.level || 'M' });
  const N = qr.modules.size;
  const matrix = new Array(N);
  for (let r = 0; r < N; r++) {
    const row = new Array(N);
    for (let c = 0; c < N; c++) row[c] = qr.modules.get(r, c) ? 1 : 0;
    matrix[r] = row;
  }
  return matrix;
}

/**
 * Generate a crisp SVG string for a QR code. `margin` is the quiet zone in modules (scanners need at least 2-4).
 */
export function generateQRCodeSVG(text, options = {}) {
  const { size = 120, margin = 2, color = '#000000', bgColor = '#ffffff', level = 'M' } = options;
  const matrix = encodeQRMatrix(text, { level });
  const N = matrix.length;
  const total = N + margin * 2;

  let path = '';
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (matrix[r][c] === 1) {
        path += `M${c + margin},${r + margin}h1v1h-1z `;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges">
    <rect width="100%" height="100%" fill="${bgColor}" />
    <path d="${path.trim()}" fill="${color}" />
  </svg>`;
}

/**
 * Generate Data URL string directly usable as <img src="..." />
 */
export function generateQRCodeDataUrl(text, options = {}) {
  const svg = generateQRCodeSVG(text, options);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * UPI payment link for an invoice: upi://pay?pa=..&pn=..&cu=INR[&am=..][&tn=..].
 * Returns '' when no valid UPI ID is given; it never invents one.
 */
export function generateUpiPaymentString({ upiId = '', payeeName = '', amount = 0, invoiceNo = '', note = '' } = {}) {
  const cleanNote = note || (invoiceNo ? `Invoice ${invoiceNo}` : '');
  return buildUpiLink({ upiId, payeeName, amount, note: cleanNote });
}

export default {
  encodeQRMatrix,
  generateQRCodeSVG,
  generateQRCodeDataUrl,
  generateUpiPaymentString,
};
