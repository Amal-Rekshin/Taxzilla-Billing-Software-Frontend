import { AlertTriangle, CheckCircle2, Loader2, QrCode, RefreshCw } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../services/api';
import { gatewayErrorMessage } from '../../utils/razorpayCheckout';

const NOT_AVAILABLE = 'Online payment is not available yet. Please contact your administrator.';
const POLL_MS = 10000;

const isServerInvoice = (id) => /^[0-9a-fA-F-]{36}$/.test(String(id || ''));
const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Razorpay payment QR of one saved sale invoice. The QR is created by the server on the account of the firm's Platform
 * Super Admin, for the invoice's outstanding balance; this component never sends an amount or an account. The invoice
 * is marked paid only by the server (Razorpay webhook or "Check payment status"), never by this component.
 *
 * Props: invoice ({ id }), onQrImage(dataUrl|null, amount) to embed the QR in preview/print, onPaid() after the server
 * reports the QR paid, onMessage(text) for toasts.
 */
export default function InvoicePaymentQrPanel({ invoice, onQrImage, onPaid, onMessage, compact = false }) {
  const invoiceId = invoice?.id;
  const [view, setView] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const paidRef = useRef(false);
  const imageFor = useRef(null);
  // Callbacks live in refs so a parent re-render never restarts loading.
  const onQrImageRef = useRef(onQrImage);
  const onPaidRef = useRef(onPaid);
  const onMessageRef = useRef(onMessage);
  onQrImageRef.current = onQrImage;
  onPaidRef.current = onPaid;
  onMessageRef.current = onMessage;

  const apply = useCallback(
    async (next) => {
      setView(next);
      const qr = next?.qr;
      const usable = qr && qr.status === 'ACTIVE' && !qr.stale && qr.imageAvailable;
      if (!usable) {
        imageFor.current = null;
        setImageUrl(null);
        onQrImageRef.current?.(null, null);
      } else if (imageFor.current !== qr.id) {
        try {
          const blob = await api.paymentGateway.invoiceQr.image(invoiceId);
          const dataUrl = await blobToDataUrl(blob);
          imageFor.current = qr.id;
          setImageUrl(dataUrl);
          onQrImageRef.current?.(dataUrl, qr.amount);
        } catch {
          setImageUrl(null);
          onQrImageRef.current?.(null, null);
        }
      }
      if (qr?.status === 'PAID' && !paidRef.current) {
        paidRef.current = true;
        onMessageRef.current?.('Payment received through the QR code. The invoice has been updated.');
        onPaidRef.current?.(next);
      }
    },
    [invoiceId]
  );

  const load = useCallback(async () => {
    if (!isServerInvoice(invoiceId)) return;
    try {
      await apply(await api.paymentGateway.invoiceQr.get(invoiceId));
      setError('');
    } catch (err) {
      setError(gatewayErrorMessage(err, 'Could not load the payment QR.'));
    } finally {
      setLoading(false);
    }
  }, [apply, invoiceId]);

  useEffect(() => {
    paidRef.current = false;
    imageFor.current = null;
    setLoading(true);
    load();
  }, [load]);

  // While a QR is waiting for payment, re-read its status (cheap: database only; webhooks update it).
  const waiting = view?.qr?.status === 'ACTIVE';
  useEffect(() => {
    if (!waiting) return undefined;
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [waiting, load]);

  if (!isServerInvoice(invoiceId)) return null;

  const run = async (kind, fn, okMessage) => {
    if (busy) return;
    setBusy(kind);
    setError('');
    try {
      await apply(await fn(invoiceId));
      if (okMessage) onMessageRef.current?.(okMessage);
    } catch (err) {
      const msg = err?.code === 'GATEWAY_NOT_CONFIGURED' ? NOT_AVAILABLE : gatewayErrorMessage(err, 'Could not reach the payment service. Please try again.');
      setError(msg);
    } finally {
      setBusy('');
    }
  };

  const qr = view?.qr;
  const balance = Number(view?.invoiceBalance || 0);
  const canGenerate = view?.available && balance > 0 && view?.invoiceStatus !== 'CANCELLED';
  const needsNew = !qr || ['EXPIRED', 'CLOSED', 'FAILED'].includes(qr.status) || qr.stale;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs space-y-3" data-testid="invoice-payment-qr">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-slate-800">
          <QrCode className="w-4 h-4 text-[#753C8D]" />
          <span>Payment QR (UPI)</span>
          {qr?.environment === 'TEST' && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">Test mode</span>
          )}
        </div>
        {qr && <QrStatusBadge status={qr.status} stale={qr.stale} />}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>
      ) : (
        <>
          {!view?.available && !qr && (
            <p className="text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2" role="status">{view?.message || NOT_AVAILABLE}</p>
          )}

          {qr?.status === 'ACTIVE' && !qr.stale && (
            <div className={`flex ${compact ? 'flex-row items-center' : 'flex-col items-center'} gap-3`}>
              {imageUrl ? (
                <img src={imageUrl} alt={`Payment QR for ${money(qr.amount)}`} className="w-40 h-auto rounded border border-slate-200 bg-white" />
              ) : (
                <p className="text-slate-500">The QR image could not be loaded. Use “Generate payment QR” to try again.</p>
              )}
              <div className="text-center space-y-0.5">
                <p className="font-bold text-slate-900">Scan to pay {money(qr.amount)}</p>
                <p className="text-slate-500">Reference {qr.reference}</p>
                {qr.expiresAt && <p className="text-slate-500">Valid until {new Date(qr.expiresAt).toLocaleString('en-IN')}</p>}
              </div>
            </div>
          )}

          {qr?.stale && qr.status === 'ACTIVE' && (
            <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
              This QR asks for {money(qr.amount)}, but the invoice balance is now {money(balance)}. Generate a new QR for the current balance.
            </p>
          )}
          {qr?.status === 'PAID' && (
            <p className="text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Paid {money(qr.amount)} through the QR code{qr.paidAt ? ` on ${new Date(qr.paidAt).toLocaleString('en-IN')}` : ''}.
            </p>
          )}
          {qr && ['EXPIRED', 'CLOSED', 'FAILED'].includes(qr.status) && (
            <p className="text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2">
              {qr.status === 'EXPIRED' ? 'The last QR expired without a payment.' : qr.status === 'CLOSED' ? 'The last QR was replaced or closed.' : 'The last QR could not be created.'}
              {canGenerate ? ' You can generate a new one.' : ''}
            </p>
          )}

          {error && (
            <p role="alert" className="text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </p>
          )}

          <div className="flex flex-wrap gap-2 justify-end">
            {canGenerate && needsNew && (
              <button
                type="button"
                onClick={() => run('generate', api.paymentGateway.invoiceQr.generate, 'Payment QR ready.')}
                disabled={Boolean(busy)}
                className="px-3 py-1.5 rounded-lg bg-[#753C8D] hover:bg-[#5C2B70] text-white font-bold cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
              >
                {busy === 'generate' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <QrCode className="w-3.5 h-3.5" />}
                {qr?.stale ? `Generate QR for ${money(balance)}` : 'Generate payment QR'}
              </button>
            )}
            {qr && qr.status !== 'PAID' && qr.razorpayQrCodeId && (
              <button
                type="button"
                onClick={() => run('check', api.paymentGateway.invoiceQr.check)}
                disabled={Boolean(busy)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
              >
                {busy === 'check' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Check payment status
              </button>
            )}
          </div>

          {Array.isArray(view?.payments) && view.payments.length > 0 && (
            <div>
              <p className="font-semibold text-slate-700 mb-1">Online payments</p>
              <ul className="space-y-1">
                {view.payments.slice(0, 5).map((p) => (
                  <li key={p.id} className="flex justify-between gap-2 text-slate-600">
                    <span className="font-mono truncate">{p.razorpayPaymentId}</span>
                    <span>{money(p.amount)} · {p.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function QrStatusBadge({ status, stale }) {
  const label = stale && status === 'ACTIVE' ? 'Outdated amount' : {
    ACTIVE: 'Awaiting payment', PAID: 'Paid', EXPIRED: 'Expired', CLOSED: 'Replaced', CREATING: 'Creating', FAILED: 'Failed',
  }[status] || status;
  const tone = status === 'PAID' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : status === 'ACTIVE' && !stale ? 'bg-purple-50 text-[#753C8D] border-purple-200'
      : 'bg-slate-50 text-slate-600 border-slate-200';
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${tone}`}>{label}</span>;
}
