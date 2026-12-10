import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, Copy, Download, ImageUp, Printer, QrCode, RefreshCw, Trash2 } from 'lucide-react';
import api from '../../../services/api';
import accountsStorage from '../../../utils/accountsStorage';
import { parseUpiAmount, UPI_QR_SOURCE, upiQrFileName } from '../../../utils/upiQr';
import { useCurrencySymbol } from '../../../hooks/useFirmSettings';

const QR_SIZE = 220;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const UPLOAD_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const isUuid = (v) => /^[0-9a-fA-F-]{36}$/.test(String(v || ''));

function svgToDataUrl(svgEl) {
  const clone = svgEl.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const markup = new XMLSerializer().serializeToString(clone);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The QR image could not be rendered'));
    img.src = src;
  });
}

/** Draws the QR (any image source) on a white canvas with a quiet zone and saves it as PNG. */
async function downloadQrPng(src, fileName) {
  const img = await loadImage(src);
  const qr = 1024;
  const margin = 64;
  const ratio = img.naturalWidth && img.naturalHeight ? img.naturalHeight / img.naturalWidth : 1;
  const canvas = document.createElement('canvas');
  canvas.width = qr + margin * 2;
  canvas.height = Math.round(qr * ratio) + margin * 2;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, margin, margin, qr, Math.round(qr * ratio));
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The PNG could not be created');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Prints only the QR card, in a hidden iframe with its own inline styles. */
function printQrCard({ qrSrc, title, upiId, payeeName, amountText }) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)} - UPI QR</title>
<style>
  @page { size: A5 portrait; margin: 12mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: Inter, Arial, sans-serif; display: flex; justify-content: center; }
  .card { width: 92mm; padding: 8mm 7mm; border-radius: 8mm; color: #fff; text-align: center;
          background: linear-gradient(180deg, #6b21a8 0%, #7e22ce 45%, #312e81 100%); }
  .pill { display: inline-block; padding: 1mm 3mm; border-radius: 99px; background: rgba(255,255,255,.2);
          font-size: 8pt; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; }
  h1 { font-size: 13pt; margin: 2mm 0 0; } .sub { font-size: 8pt; color: #e9d5ff; margin: 1mm 0 4mm; }
  .plate { background: #fff; border-radius: 5mm; padding: 5mm; display: inline-block; }
  .plate img { width: 62mm; height: auto; display: block; image-rendering: pixelated; }
  .amt { font-size: 14pt; font-weight: 800; margin-top: 3mm; }
  .upi { font-family: ui-monospace, Menlo, monospace; font-size: 10pt; font-weight: 700; margin-top: 3mm; }
  .payee { font-size: 8pt; color: #e9d5ff; margin-top: 1mm; } .apps { font-size: 8pt; color: #d8b4fe; margin-top: 2mm; }
</style></head><body><div class="card">
  <div class="pill">Accepted Here</div><h1>${escapeHtml(title)}</h1><div class="sub">Instant Merchant Settlement</div>
  <div class="plate"><img src="${qrSrc}" alt="UPI QR code"></div>
  ${amountText ? `<div class="amt">${escapeHtml(amountText)}</div>` : ''}
  ${upiId ? `<div class="upi">${escapeHtml(upiId)}</div>` : ''}
  ${payeeName ? `<div class="payee">${escapeHtml(payeeName)}</div>` : ''}
  <div class="apps">BHIM &bull; Google Pay &bull; PhonePe &bull; Paytm</div>
</div></body></html>`;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  document.body.appendChild(frame);
  const doc = frame.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  const img = doc.querySelector('img');
  const go = () => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 1000);
  };
  if (img && !img.complete) {
    img.onload = go;
    img.onerror = go;
  } else {
    setTimeout(go, 50);
  }
}

/**
 * "UPI QR Code" tab of a bank account: the QR generated from its UPI ID (optionally for a fixed amount) or the
 * merchant's own uploaded QR image, with download, copy and print.
 */
export default function UpiQrCard({ account, onEditAccount, showToast = () => { } }) {
  const currencySymbol = useCurrencySymbol();
  const cardRef = useRef(null);
  const fileInputRef = useRef(null);
  const [amountInput, setAmountInput] = useState('');
  const [amountError, setAmountError] = useState('');
  const [appliedAmount, setAppliedAmount] = useState(null);
  const [uploadedSrc, setUploadedSrc] = useState(() => accountsStorage.getCachedUpiQrImage(account?.upiQrImageId));
  const [uploadedError, setUploadedError] = useState('');
  const [busy, setBusy] = useState(false);

  const saved = isUuid(account?.id);
  const hasUpiId = Boolean(account?.upiId);
  const hasUpload = Boolean(account?.upiQrImageId);
  const mode = account?.upiQrSource === UPI_QR_SOURCE.UPLOADED && hasUpload ? UPI_QR_SOURCE.UPLOADED : UPI_QR_SOURCE.GENERATED;
  const title = account?.name || account?.bank || 'Bank Account';

  // A different account (or a cleared UPI ID) starts from the open-amount QR.
  useEffect(() => {
    setAmountInput('');
    setAmountError('');
    setAppliedAmount(null);
  }, [account?.id, account?.upiId]);

  const qrQuery = useQuery({
    queryKey: ['accounts', account?.id, 'upi-qr', appliedAmount, account?.upiId, account?.upiPayeeName],
    queryFn: () => api.accounts.upiQr(account.id, { amount: appliedAmount ?? undefined }),
    enabled: saved && hasUpiId && mode === UPI_QR_SOURCE.GENERATED,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    let cancelled = false;
    if (!hasUpload || !saved) {
      setUploadedSrc(null);
      return undefined;
    }
    const cached = accountsStorage.getCachedUpiQrImage(account.upiQrImageId);
    setUploadedSrc(cached);
    setUploadedError('');
    if (!cached) {
      accountsStorage.loadUpiQrImageDataUrl(account).then((src) => {
        if (cancelled) return;
        if (src) setUploadedSrc(src);
        else setUploadedError('The uploaded QR image could not be loaded.');
      });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, account?.upiQrImageId, hasUpload, saved]);

  const amountText = useMemo(() => {
    if (mode !== UPI_QR_SOURCE.GENERATED || appliedAmount == null) return '';
    return `${currencySymbol}${Number(appliedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }, [appliedAmount, currencySymbol, mode]);

  const handleGenerate = () => {
    const { amount, error } = parseUpiAmount(amountInput);
    setAmountError(error);
    if (error) return;
    setAppliedAmount(amount);
  };

  const handleClear = () => {
    setAmountInput('');
    setAmountError('');
    setAppliedAmount(null);
  };

  const currentQrSrc = () => {
    if (mode === UPI_QR_SOURCE.UPLOADED) return uploadedSrc;
    const svg = cardRef.current?.querySelector('svg[data-upi-qr]');
    return svg ? svgToDataUrl(svg) : null;
  };

  const handleDownload = async () => {
    const src = currentQrSrc();
    if (!src) return;
    try {
      await downloadQrPng(src, upiQrFileName(account?.bank || title));
    } catch (err) {
      showToast(err.message || 'Could not download the QR code', 'error');
    }
  };

  const handleCopy = async () => {
    const upiId = account?.upiId;
    if (!upiId) return;
    try {
      await navigator.clipboard.writeText(upiId);
      showToast(`UPI ID ${upiId} copied`);
    } catch {
      showToast('Could not copy. Select the UPI ID and copy it manually.', 'error');
    }
  };

  const handlePrint = () => {
    const src = currentQrSrc();
    if (!src) return;
    printQrCard({
      qrSrc: src,
      title,
      upiId: account?.upiId || '',
      payeeName: mode === UPI_QR_SOURCE.GENERATED ? qrQuery.data?.payeeName || '' : '',
      amountText,
    });
  };

  const handleFileChosen = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!UPLOAD_TYPES.includes(file.type)) {
      showToast('Upload a PNG, JPG/JPEG or WebP image of your QR code', 'error');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('The QR image must be 2 MB or smaller', 'error');
      return;
    }
    setBusy(true);
    try {
      await accountsStorage.uploadUpiQrImage(account.id, file);
      showToast('QR image uploaded. Invoices and this tab now use it.');
    } catch (err) {
      showToast(err.message || 'Could not upload the QR image', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveUpload = async () => {
    setBusy(true);
    try {
      await accountsStorage.removeUpiQrImage(account.id);
      showToast('Uploaded QR image removed');
    } catch (err) {
      showToast(err.message || 'Could not remove the QR image', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChooseSource = async (source) => {
    if (source === mode) return;
    if (source === UPI_QR_SOURCE.UPLOADED && !hasUpload) {
      fileInputRef.current?.click();
      return;
    }
    setBusy(true);
    try {
      await accountsStorage.setUpiQrSource(account.id, source);
    } catch (err) {
      showToast(err.message || 'Could not change the QR', 'error');
    } finally {
      setBusy(false);
    }
  };

  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="image/png,image/jpeg,image/webp"
      className="hidden"
      data-testid="upi-qr-file-input"
      onChange={handleFileChosen}
    />
  );

  const header = (
    <div className="text-center space-y-1">
      <h3 className="text-base font-extrabold text-slate-900">Scan &amp; Pay Instant UPI QR</h3>
      <p className="text-xs text-slate-500">Customers can scan this QR code using any UPI app (GPay, PhonePe, Paytm, BHIM)</p>
    </div>
  );

  if (!saved) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-2xs space-y-4">
        {header}
        <p className="text-center text-xs text-slate-500">This account is not saved on the server yet. Reload the page and try again.</p>
      </div>
    );
  }

  // Empty state: nothing to show yet.
  if (!hasUpiId && !hasUpload) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-2xs space-y-5" data-testid="upi-qr-empty">
        {header}
        {fileInput}
        <div className="max-w-sm mx-auto rounded-2xl border-2 border-dashed border-purple-200 bg-purple-50/40 p-4 sm:p-6 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-xl bg-purple-100 text-[#753c8d] flex items-center justify-center">
            <QrCode className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-slate-800">Add a UPI ID to generate a QR code</p>
          <p className="text-[11px] text-slate-500">Or upload the QR image your bank, PhonePe or Paytm gave you.</p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onEditAccount?.(account)}
              className="px-4 py-2 rounded-xl bg-[#753c8d] hover:bg-[#632d78] text-white text-xs font-bold shadow-sm transition cursor-pointer"
            >
              Add UPI ID
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <ImageUp className="w-4 h-4" />
              <span>Upload QR image</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const qrLoading = mode === UPI_QR_SOURCE.GENERATED ? qrQuery.isLoading : !uploadedSrc && !uploadedError;
  const qrError =
    mode === UPI_QR_SOURCE.GENERATED
      ? qrQuery.isError
        ? qrQuery.error?.message || 'Could not generate the UPI QR code'
        : ''
      : uploadedError;
  const qrReady = !qrLoading && !qrError && (mode === UPI_QR_SOURCE.UPLOADED ? Boolean(uploadedSrc) : Boolean(qrQuery.data?.upiLink));

  const segBtn = (active) =>
    `px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer disabled:opacity-60 ${active ? 'bg-white text-[#753c8d] shadow-sm' : 'text-slate-500 hover:text-slate-700'
    }`;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-2xs w-full">
      {fileInput}

      <div className="grid grid-cols-1 md:grid-cols-[auto_minmax(0,1fr)] items-center gap-6 lg:gap-8">
        {/* QR standee card */}
        <div
          ref={cardRef}
          data-testid="upi-qr-card"
          className="w-full max-w-[288px] mx-auto md:mx-0 bg-gradient-to-b from-purple-800 via-purple-700 to-indigo-900 rounded-3xl p-4 sm:p-5 text-white shadow-xl text-center space-y-3 shrink-0"
        >
          <div>
            <div className="inline-block px-3 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase tracking-wider">
              Accepted Here
            </div>
            <h4 className="font-extrabold text-sm mt-1">{title}</h4>
            <p className="text-[10px] text-purple-200">Instant Merchant Settlement</p>
          </div>

          {/* White plate: its padding plus the QR's own margin is the quiet zone scanners need. */}
          <div className="bg-white p-2.5 rounded-2xl shadow-inner inline-flex items-center justify-center w-full max-w-[240px] aspect-square mx-auto">
            {qrLoading && (
              <div className="w-full h-full max-w-[220px] max-h-[220px] rounded-xl bg-slate-200 animate-pulse" data-testid="upi-qr-skeleton" aria-label="Loading QR code" />
            )}
            {!qrLoading && qrError && (
              <div className="w-full max-w-[220px] min-h-[180px] flex flex-col items-center justify-center gap-2 px-3 text-center" role="alert">
                <AlertTriangle className="w-7 h-7 text-rose-500" />
                <p className="text-[11px] font-semibold text-slate-700">{qrError}</p>
                {mode === UPI_QR_SOURCE.GENERATED && (
                  <button
                    type="button"
                    onClick={() => qrQuery.refetch()}
                    className="flex items-center gap-1 text-[11px] font-bold text-[#753c8d] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Try again
                  </button>
                )}
              </div>
            )}
            {qrReady && mode === UPI_QR_SOURCE.GENERATED && (
              <QRCodeSVG
                data-upi-qr="true"
                value={qrQuery.data.upiLink}
                size={QR_SIZE}
                level="M"
                marginSize={2}
                bgColor="#ffffff"
                fgColor="#000000"
                style={{ width: '100%', maxWidth: QR_SIZE, height: 'auto' }}
                title={`UPI QR for ${qrQuery.data.upiId}`}
              />
            )}
            {qrReady && mode === UPI_QR_SOURCE.UPLOADED && (
              <img src={uploadedSrc} alt="Uploaded UPI QR code" className="w-full max-w-[220px] h-auto max-h-[240px] object-contain" />
            )}
          </div>

          <div className="space-y-0.5">
            {amountText && <div className="text-base font-extrabold" data-testid="upi-qr-amount">{amountText}</div>}
            {hasUpiId && <div className="text-[11px] font-mono font-bold text-purple-100 break-all">{account.upiId}</div>}
            {mode === UPI_QR_SOURCE.GENERATED && qrQuery.data?.payeeName && (
              <div className="text-[10px] text-purple-200">{qrQuery.data.payeeName}</div>
            )}
            <p className="text-[10px] text-purple-300">BHIM • Google Pay • PhonePe • Paytm</p>
          </div>
        </div>

        {/* Controls kept visible alongside the QR card without scrolling */}
        <div className="space-y-4 text-center md:text-left">
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-slate-900">Scan &amp; Pay Instant UPI QR</h3>
            <p className="text-xs text-slate-500">Customers can scan this QR code using any UPI app (GPay, PhonePe, Paytm, BHIM)</p>
          </div>

          {/* QR source: generated from the UPI ID, or the merchant's own uploaded image */}
          <div className="flex flex-col items-center md:items-start gap-2">
            <div className="inline-flex flex-wrap justify-center max-w-full rounded-xl bg-slate-100 p-1 gap-1 sm:gap-0" role="group" aria-label="QR source">
              <button
                type="button"
                disabled={busy || !hasUpiId}
                aria-pressed={mode === UPI_QR_SOURCE.GENERATED}
                onClick={() => handleChooseSource(UPI_QR_SOURCE.GENERATED)}
                className={segBtn(mode === UPI_QR_SOURCE.GENERATED)}
                title={hasUpiId ? '' : 'Add a UPI ID to generate a QR code'}
              >
                Generated from UPI ID
              </button>
              <button
                type="button"
                disabled={busy}
                aria-pressed={mode === UPI_QR_SOURCE.UPLOADED}
                onClick={() => handleChooseSource(UPI_QR_SOURCE.UPLOADED)}
                className={segBtn(mode === UPI_QR_SOURCE.UPLOADED)}
              >
                Uploaded QR image
              </button>
            </div>
            {hasUpload && (
              <div className="flex items-center gap-3 text-[11px]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1 font-bold text-[#753c8d] hover:underline cursor-pointer disabled:opacity-60"
                >
                  <ImageUp className="w-3.5 h-3.5" />
                  Replace image
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRemoveUpload}
                  className="flex items-center gap-1 font-bold text-rose-600 hover:underline cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove image
                </button>
              </div>
            )}
          </div>

          {/* Fixed-amount QR */}
          {mode === UPI_QR_SOURCE.GENERATED && (
            <div className="max-w-xs mx-auto md:mx-0 space-y-1 text-left">
              <label htmlFor="upi-qr-amount" className="block text-xs font-bold text-slate-700">
                Amount ({currencySymbol}) <span className="font-medium text-slate-400">optional</span>
              </label>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  id="upi-qr-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="Any amount"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleGenerate();
                    }
                  }}
                  className={`flex-1 min-w-[140px] border rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-purple-600 ${amountError ? 'border-rose-400' : 'border-slate-300'
                    }`}
                />
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="px-3 py-2 rounded-lg bg-[#753c8d] hover:bg-[#632d78] text-white text-xs font-bold transition cursor-pointer"
                >
                  Generate
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={appliedAmount == null && !amountInput}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Clear
                </button>
              </div>
              {amountError ? (
                <p className="text-[11px] text-rose-600">{amountError}</p>
              ) : (
                <p className="text-[11px] text-slate-400">Leave blank so the customer types the amount.</p>
              )}
            </div>
          )}

          <div className="flex flex-wrap justify-center md:justify-start gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!qrReady}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!hasUpiId}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Copy className="w-4 h-4" />
              <span>Copy UPI ID</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!qrReady}
              className="px-4 py-2 rounded-xl bg-[#753c8d] hover:bg-[#632d78] text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
