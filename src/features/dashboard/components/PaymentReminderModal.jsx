import React, { useState } from 'react';
import { X, Send, AlertTriangle, Phone, MessageSquare } from 'lucide-react';
import { dashboardApi } from '../api/dashboardApi';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate } from '../utils/formatDate';
import { fillTemplate } from '../../../utils/messaging';
import { formatAmount } from '../../../utils/money';
import settingsStorage, { getActiveAccountName } from '../../../utils/settingsStorage';

/**
 * The firm's reminder text (Settings ▸ Party ▸ Payment Reminder message) with {party_name}, {due_amount},
 * {firm_name}, {invoice_no} and {due_date} filled in. Null when reminders are off, no template is set, or a
 * placeholder cannot be filled (the built-in text is used then, never a half-filled message).
 */
export function reminderFromTemplate(invoice, settings = settingsStorage.getSettings(), firmName = getActiveAccountName()) {
  if (!settings || settings.enablePaymentReminder === false) return null;
  const template = String(settings.partyReminderTemplate || '').trim();
  if (!template) return null;
  const text = fillTemplate(template, {
    party_name: invoice.partyName || 'Customer',
    due_amount: formatAmount(invoice.balance, { settings }),
    amount: formatCurrency(invoice.balance),
    firm_name: firmName && firmName !== 'Taxzilla Accounts' ? firmName : undefined,
    invoice_no: invoice.number || undefined,
    due_date: invoice.dueDate ? formatDate(invoice.dueDate) : undefined,
  });
  return /\{[a-z_]+\}/i.test(text) ? null : text;
}

export function PaymentReminderModal(props) {
  if (!props.isOpen || !props.invoice) return null;
  return <PaymentReminderModalDialog key={props.invoice.id} {...props} />;
}

function PaymentReminderModalDialog({ onClose, invoice, onSuccess }) {
  const defaultMsg = reminderFromTemplate(invoice) || `Dear ${invoice.partyName || 'Customer'}, this is a gentle reminder that invoice ${invoice.number || ''} for ${formatCurrency(invoice.balance)} was due on ${formatDate(invoice.dueDate)}. Please make the payment at your earliest convenience. Thank you.`;
  const [message, setMessage] = useState(defaultMsg);
  const [loading, setLoading] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState(false);
  const [error, setError] = useState(null);

  const handleSend = async (confirmDuplicate = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await dashboardApi.sendReminder({
        invoiceId: invoice.id,
        confirmDuplicate,
        customMessage: message,
      });

      if (res.waLink) {
        window.open(res.waLink, '_blank', 'noopener,noreferrer');
      }

      if (typeof onSuccess === 'function') {
        onSuccess();
      }
      onClose();
    } catch (err) {
      if (err.response?.status === 409 || err.status === 409) {
        setDuplicateWarning(true);
      } else {
        setError(err.response?.data?.message || err.message || 'Failed to prepare payment reminder');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2 text-slate-800">
            <MessageSquare className="w-5 h-5 text-emerald-600" />
            <h3 className="font-semibold text-base">Send Payment Reminder</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 text-xs">
          {/* Invoice Summary */}
          <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
            <div>
              <span className="text-[11px] text-slate-500 font-medium">Customer:</span>
              <p className="font-semibold text-slate-900 truncate">{invoice.partyName}</p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 font-medium">Phone:</span>
              <p className="font-semibold text-slate-900 flex items-center gap-1">
                <Phone className="w-3 h-3 text-slate-400" />
                <span>{invoice.partyPhone || 'Not provided'}</span>
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 font-medium">Invoice No:</span>
              <p className="font-mono text-slate-800">{invoice.number}</p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 font-medium">Outstanding Balance:</span>
              <p className="font-bold text-rose-600">{formatCurrency(invoice.balance)}</p>
            </div>
          </div>

          {/* Duplicate Warning */}
          {duplicateWarning && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-[11px]">Reminder already sent within 24 hours</p>
                <p className="text-[11px] text-amber-700">
                  A payment reminder for this invoice was already dispatched recently. Would you like to confirm and send another?
                </p>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="text-[11px]">{error}</span>
            </div>
          )}

          {/* Message Textarea */}
          <div className="space-y-1.5">
            <label htmlFor="reminder-message" className="font-semibold text-slate-700 text-[11px]">
              WhatsApp Message Preview (Editable)
            </label>
            <textarea
              id="reminder-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 font-sans leading-relaxed text-slate-800"
              placeholder="Enter reminder text..."
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-3.5 border-t border-slate-100 bg-slate-50/50">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>

          {duplicateWarning ? (
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSend(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Confirm & Send Again</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSend(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send on WhatsApp</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
