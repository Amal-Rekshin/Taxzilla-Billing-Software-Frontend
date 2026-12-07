import { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Loader2, Mail, MessageCircle, Share2, X } from 'lucide-react';
import {
  buildReportShareText,
  normalizeShareRow,
  resolvePartyContact,
  shareDocumentWithPdf,
} from '../../utils/reportDocumentShare';

/**
 * Functional Share Modal for report & transaction rows.
 * Downloads/generates the real document PDF and opens WhatsApp, Email, or direct PDF download.
 */
export default function ReportDocumentShareModal({ row, onClose, onToast }) {
  const normalized = row ? normalizeShareRow(row) : null;
  const contact = normalized ? resolvePartyContact(normalized) : { phone: '', email: '' };

  const [phone, setPhone] = useState(contact.phone);
  const [email, setEmail] = useState(contact.email);
  const [busyChannel, setBusyChannel] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [fallbackUrl, setFallbackUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!row) return;
    const next = resolvePartyContact(normalizeShareRow(row));
    setPhone(next.phone);
    setEmail(next.email);
    setBusyChannel(null);
    setStatusMessage('');
    setErrorMessage('');
    setFallbackUrl('');
    setCopied(false);
  }, [row]);

  if (!normalized) return null;

  const triggerShare = async (channel) => {
    setBusyChannel(channel);
    setErrorMessage('');
    setStatusMessage('');
    setFallbackUrl('');
    try {
      const result = await shareDocumentWithPdf({
        channel,
        row: normalized,
        phoneOverride: phone,
        emailOverride: email,
      });
      if (result?.aborted) {
        setBusyChannel(null);
        return;
      }
      if (result?.message) {
        setStatusMessage(result.message);
        onToast?.(result.message);
      }
      if (result?.popupBlocked && result?.url) {
        setFallbackUrl(result.url);
      }
    } catch (err) {
      const msg = err?.message || 'Could not generate or share the PDF.';
      setErrorMessage(msg);
    } finally {
      setBusyChannel(null);
    }
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard?.writeText(buildReportShareText(normalized, { pdfMode: 'none' }));
      setCopied(true);
      onToast?.(`Copied #${normalized.docNo} details to clipboard!`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage('Clipboard access is unavailable in this browser.');
    }
  };

  const amountDisplay = Number(normalized.total || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 select-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busyChannel) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="report-document-share-modal"
        className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
            <Share2 className="w-4 h-4 text-blue-600" />
            <span>
              Share #{normalized.docNo} ({normalized.typeLabel})
            </span>
          </span>
          <button
            type="button"
            aria-label="Close"
            onClick={() => onClose?.()}
            className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-semibold text-slate-800 truncate">{normalized.partyName}</div>
              <div className="text-[11px] text-slate-500">{normalized.date || 'Document PDF'}</div>
            </div>
            <div className="font-mono font-bold text-slate-900 shrink-0">₹ {amountDisplay}</div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="tel"
              aria-label="WhatsApp phone number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="WhatsApp number"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-700 focus:border-emerald-500 focus:outline-none"
            />
            <input
              type="email"
              aria-label="Recipient email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-700 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={Boolean(busyChannel)}
            onClick={() => triggerShare('whatsapp')}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold cursor-pointer transition disabled:opacity-60"
          >
            <span className="flex items-center gap-3">
              {busyChannel === 'whatsapp' ? (
                <Loader2 className="w-4 h-4 text-emerald-600 animate-spin" />
              ) : (
                <MessageCircle className="w-4 h-4 text-emerald-600" />
              )}
              <span>Share via WhatsApp</span>
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-600">PDF</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyChannel)}
            onClick={() => triggerShare('email')}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold cursor-pointer transition disabled:opacity-60"
          >
            <span className="flex items-center gap-3">
              {busyChannel === 'email' ? (
                <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
              ) : (
                <Mail className="w-4 h-4 text-blue-600" />
              )}
              <span>Share via Email</span>
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wide text-blue-600">PDF</span>
          </button>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              disabled={Boolean(busyChannel)}
              onClick={() => triggerShare('download')}
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 font-semibold cursor-pointer transition disabled:opacity-60"
            >
              {busyChannel === 'download' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              disabled={Boolean(busyChannel)}
              onClick={handleCopySummary}
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 font-semibold cursor-pointer transition disabled:opacity-60"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-600" />}
              <span>{copied ? 'Copied' : 'Copy Summary'}</span>
            </button>
          </div>

          {statusMessage && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">
              {statusMessage}
            </div>
          )}

          {fallbackUrl && (
            <a
              href={fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open WhatsApp manually
            </a>
          )}

          {errorMessage && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
              {errorMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
