import { Loader2, RotateCcw, X } from 'lucide-react';
import React, { useState } from 'react';
import { gatewayErrorMessage, newIdempotencyKey } from '../../utils/razorpayCheckout';
import { formatTime } from './GatewayConfigPanel';

const money = (v) => `₹ ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const STATUS_CLS = {
  CAPTURED: 'text-[#4f7a1f] bg-[#85C041]/15',
  PARTIALLY_REFUNDED: 'text-amber-700 bg-amber-50',
  REFUNDED: 'text-slate-600 bg-slate-100',
  FAILED: 'text-rose-700 bg-rose-50',
  AUTHORIZED: 'text-sky-700 bg-sky-50',
  CREATED: 'text-slate-600 bg-slate-100',
};

function RefundDialog({ payment, onRefund, onClose }) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // One key per dialog: a double click or a retry after a timeout cannot refund twice.
  const [idempotencyKey] = useState(() => newIdempotencyKey('refund'));
  const max = Number(payment.refundableAmount || 0);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const value = amount.trim() === '' ? null : Number(amount);
    if (value !== null && (!(value > 0) || value > max)) {
      setError(`Enter an amount between ₹0.01 and ${money(max)}, or leave it blank for a full refund.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onRefund(payment.id, { amount: value === null ? undefined : value.toFixed(2), reason: reason.trim() || undefined }, idempotencyKey);
      onClose(true);
    } catch (err) {
      setError(gatewayErrorMessage(err, 'Refund failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="bg-white rounded-2xl shadow-xl w-full max-w-md p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Refund {payment.razorpayPaymentId}</h3>
          <button type="button" onClick={() => onClose(false)} className="p-1 rounded hover:bg-slate-100 cursor-pointer" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-slate-600">
          Refundable: <strong>{money(max)}</strong> of {money(payment.amount)}. The refund goes through the Razorpay account that took this
          payment.
        </p>
        <label className="block">
          <span className="block font-semibold text-slate-700 mb-1">Amount (blank = full remaining amount)</span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={max.toFixed(2)}
            className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D]/40"
          />
        </label>
        <label className="block">
          <span className="block font-semibold text-slate-700 mb-1">Reason</span>
          <input
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D]/40"
          />
        </label>
        {error && <p className="text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => onClose(false)} className="px-4 py-2 rounded-xl border border-slate-300 font-semibold cursor-pointer">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Refund
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * Paged list of online payments. `page` is a PageView from the API; refunds are offered only when `onRefund` is given
 * (the caller decides from the user's permissions; the server enforces them anyway).
 */
export default function PaymentTransactionsTable({ page, loading, showFirm = false, onRefund, onPageChange, onRefunded }) {
  const [refunding, setRefunding] = useState(null);
  const rows = page?.content || [];

  if (loading && !rows.length) {
    return (
      <p className="text-slate-500 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading payments…
      </p>
    );
  }
  if (!rows.length) return <p className="text-slate-500">No online payments yet.</p>;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-200">
              <th className="py-2 pr-3 font-semibold">Date</th>
              {showFirm && <th className="py-2 pr-3 font-semibold">Firm</th>}
              <th className="py-2 pr-3 font-semibold">Invoice</th>
              <th className="py-2 pr-3 font-semibold">Razorpay payment</th>
              <th className="py-2 pr-3 font-semibold text-right">Amount</th>
              <th className="py-2 pr-3 font-semibold text-right">Refunded</th>
              <th className="py-2 pr-3 font-semibold">Status</th>
              <th className="py-2 pr-3 font-semibold">Gateway</th>
              {onRefund && <th className="py-2" />}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-slate-100">
                <td className="py-2 pr-3 whitespace-nowrap">{formatTime(p.capturedAt || p.createdAt)}</td>
                {showFirm && <td className="py-2 pr-3">{p.firmName}</td>}
                <td className="py-2 pr-3">{p.invoiceNumber || '—'}</td>
                <td className="py-2 pr-3 font-mono">{p.razorpayPaymentId}</td>
                <td className="py-2 pr-3 text-right font-semibold">{money(p.amount)}</td>
                <td className="py-2 pr-3 text-right">{money(p.refundedAmount)}</td>
                <td className="py-2 pr-3">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${STATUS_CLS[p.status] || 'bg-slate-100'}`}>{p.status.replaceAll('_', ' ')}</span>
                </td>
                <td className="py-2 pr-3">
                  {p.collectionMethod === 'CHECKOUT' ? 'Checkout' : 'QR'} · {p.environment}
                </td>
                {onRefund && (
                  <td className="py-2 text-right">
                    {['CAPTURED', 'PARTIALLY_REFUNDED'].includes(p.status) && Number(p.refundableAmount) > 0 && (
                      <button
                        type="button"
                        onClick={() => setRefunding(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 font-semibold hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Refund
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {page.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <button type="button" disabled={page.page <= 0} onClick={() => onPageChange(page.page - 1)} className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40 cursor-pointer">
            Previous
          </button>
          <span className="text-slate-500">
            Page {page.page + 1} of {page.totalPages}
          </span>
          <button type="button" disabled={page.page + 1 >= page.totalPages} onClick={() => onPageChange(page.page + 1)} className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40 cursor-pointer">
            Next
          </button>
        </div>
      )}
      {refunding && (
        <RefundDialog
          payment={refunding}
          onRefund={onRefund}
          onClose={(done) => {
            setRefunding(null);
            if (done) onRefunded?.();
          }}
        />
      )}
    </div>
  );
}

export { money };
