import { AlertTriangle, CheckCircle2, ExternalLink, Info, Loader2, Mail, Pencil, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import {
  contactFieldFor,
  describeShareStatus,
  followEmailStatus,
  loadShareContext,
  normalizeMessageChannel,
  sendShareEmail,
  shareError,
  shareOnWhatsapp,
} from '../../utils/documentShare';
import partiesStorage from '../../utils/partiesStorage';

function WhatsAppGlyph({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="20" fill="#25d366" />
      <path fill="#ffffff" d="M34.8 28.5c-.5-.2-2.8-1.4-3.2-1.5-.4-.2-.8-.2-1.1.2-.3.5-1.2 1.5-1.5 1.8-.3.3-.6.4-1.1.2-.5-.2-2.2-.8-4.2-2.6-1.6-1.4-2.6-3.1-2.9-3.6-.3-.5 0-.8.2-1 .2-.2.5-.5.7-.8.2-.3.3-.5.5-.8.2-.3.1-.6 0-.8-.1-.2-1.1-2.6-1.5-3.6-.4-.9-.8-.8-1.1-.8h-1c-.3 0-.9.1-1.4.6-.5.5-1.9 1.8-1.9 4.5 0 2.6 1.9 5.2 2.2 5.5.3.4 3.8 5.8 9.2 8.1 1.3.6 2.3.9 3.1 1.2 1.3.4 2.5.4 3.4.2 1-.2 3.2-1.3 3.6-2.6.5-1.2.5-2.3.3-2.6-.2-.2-.5-.3-1-.5z" />
    </svg>
  );
}

const TONE = {
  info: 'border-sky-200 bg-sky-50 text-sky-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'border-rose-200 bg-rose-50 text-rose-700',
};

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());

/**
 * Share a saved document with its party by Email or WhatsApp. The recipient comes from the party record (loaded
 * fresh from the server), the channel defaults to Settings ▸ Transaction Message, and every outcome is shown as the
 * server reports it: an e-mail is Pending, Sent or Failed; a WhatsApp share is only "opened", never "delivered".
 */
export default function DocumentShareDialog({ open, shareType, documentId, initialChannel, onClose }) {
  const [ctx, setCtx] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [channel, setChannel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null); // { tone, text }
  const [problem, setProblem] = useState(null); // { code, message }
  const [waFallbackUrl, setWaFallbackUrl] = useState(null);
  const [editing, setEditing] = useState(null); // 'email' | 'phone'
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!shareType || !documentId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await loadShareContext(shareType, documentId);
      // Without a recipient there is nothing to share to: show it as a load error instead of rendering a broken dialog.
      if (!data?.party) throw new Error('The sharing details for this document could not be loaded. Try again.');
      setCtx(data);
      setChannel((c) => c || (initialChannel ? normalizeMessageChannel(initialChannel) : (data?.preferredChannel === 'WHATSAPP' ? 'whatsapp' : 'email')));
    } catch (err) {
      setLoadError(shareError(err));
    } finally {
      setLoading(false);
    }
  }, [shareType, documentId, initialChannel]);

  useEffect(() => {
    if (!open) return;
    setCtx(null);
    setChannel(null);
    setStatus(null);
    setProblem(null);
    setWaFallbackUrl(null);
    setEditing(null);
    load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const party = ctx?.party;
  const doc = ctx?.document;
  const isEmailChannel = channel === 'email';
  const contactMissing = isEmailChannel ? !party?.email : !party?.phone;
  const contactInvalid = isEmailChannel ? Boolean(party?.email) && !party?.emailValid : Boolean(party?.phone) && !party?.phoneValid;

  const startEdit = (field) => {
    setEditing(field);
    setDraft(field === 'email' ? party?.email || '' : party?.phone || '');
  };

  const saveContact = async () => {
    const value = draft.trim();
    if (editing === 'email' && !isEmail(value)) {
      setProblem({ code: 'PARTY_EMAIL_INVALID', message: 'Enter a valid email address, e.g. name@company.com.' });
      return;
    }
    if (editing === 'phone' && value.replace(/\D/g, '').length < 10) {
      setProblem({ code: 'PARTY_PHONE_INVALID', message: 'Enter a 10-digit mobile number (country code optional).' });
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const update = editing === 'email' ? { email: value } : { phone: value };
      const cached = (partiesStorage.getParties?.() || []).some((p) => String(p.id) === String(party.partyId));
      if (cached) await partiesStorage.updateParty(party.partyId, update);
      else await api.parties.update(party.partyId, update);
      setEditing(null);
      await load();
      setStatus({ tone: 'success', text: `Saved ${party.partyName}'s ${editing === 'email' ? 'email address' : 'mobile number'}.` });
    } catch (err) {
      setProblem(shareError(err));
    } finally {
      setSaving(false);
    }
  };

  const share = async () => {
    setBusy(true);
    setProblem(null);
    setStatus(null);
    setWaFallbackUrl(null);
    try {
      if (isEmailChannel) {
        const res = await sendShareEmail(shareType, documentId);
        setStatus(describeShareStatus(res.event));
        if (res.event?.status === 'PENDING') {
          const final = await followEmailStatus(shareType, documentId, res.event.id);
          if (final) setStatus(describeShareStatus(final));
        }
      } else {
        const { result, blocked } = await shareOnWhatsapp(shareType, documentId);
        setStatus(describeShareStatus(result.event));
        if (blocked) setWaFallbackUrl(result.whatsappUrl);
      }
    } catch (err) {
      const e = shareError(err);
      setProblem(e);
      if (contactFieldFor(e.code)) load();
    } finally {
      setBusy(false);
    }
  };

  const fixField = problem ? contactFieldFor(problem.code) : (contactMissing || contactInvalid) ? (isEmailChannel ? 'email' : 'phone') : null;

  const tab = (id, label, icon, description) => {
    const on = channel === id;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => { setChannel(id); setStatus(null); setProblem(null); setWaFallbackUrl(null); setEditing(null); }}
        className={`flex flex-1 items-start gap-2 rounded-xl border px-3 py-2 text-left transition cursor-pointer ${on ? 'border-theme-purple bg-brand-purple-bg/60' : 'border-slate-200 bg-white hover:bg-slate-50'}`}
      >
        <span className="mt-0.5">{icon}</span>
        <span>
          <span className={`block text-[13px] font-semibold ${on ? 'text-theme-purple' : 'text-slate-800'}`}>{label}</span>
          <span className="block text-[11px] text-slate-500">{description}</span>
        </span>
      </button>
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose?.(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="tz-share-title" data-testid="document-share-dialog"
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl font-sans text-slate-800">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 id="tz-share-title" className="text-sm font-bold">
            Share {doc ? `${doc.documentLabel} ${doc.documentNumber || ''}` : 'document'}
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} disabled={busy} className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-xs">
          {loading && <p role="status" className="py-6 text-center text-slate-500"><Loader2 className="mr-1 inline h-4 w-4 animate-spin" />Loading the party's contact details…</p>}
          {loadError && (
            <div role="alert" className={`rounded-lg border px-3 py-2 ${TONE.error}`}>
              <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />{loadError.message}
            </div>
          )}

          {ctx && (
            <>
              <div className="flex gap-2" role="radiogroup" aria-label="Share channel">
                {tab('email', 'Send via Email', <Mail className="h-4 w-4 text-sky-600" />, "Party's registered email address")}
                {tab('whatsapp', 'Send via WhatsApp', <WhatsAppGlyph />, "Party's registered mobile number")}
              </div>

              <div className="rounded-xl border border-slate-200 p-3" data-testid="share-recipient">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-slate-500">To</div>
                    <div className="font-semibold">{party.partyName}</div>
                    <div className={contactMissing || contactInvalid ? 'text-rose-600' : 'text-slate-600'}>
                      {isEmailChannel
                        ? (party.email ? `${party.email}${party.emailValid ? '' : ' (not a valid email address)'}` : 'No email address saved')
                        : (party.phone ? `${party.phone}${party.phoneValid ? ` → +${party.whatsappNumber}` : ' (not a valid mobile number)'}` : 'No mobile number saved')}
                    </div>
                  </div>
                  {fixField && editing !== fixField && (
                    <button type="button" onClick={() => startEdit(fixField)} className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-theme-purple hover:bg-slate-50 cursor-pointer">
                      <Pencil className="mr-1 inline h-3 w-3" />Update party details
                    </button>
                  )}
                </div>
                {editing && (
                  <div className="mt-2 flex gap-2">
                    <input
                      aria-label={editing === 'email' ? 'Party email address' : 'Party mobile number'}
                      type={editing === 'email' ? 'email' : 'tel'}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={editing === 'email' ? 'name@company.com' : '98765 43210'}
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-theme-purple focus:outline-none"
                    />
                    <button type="button" onClick={saveContact} disabled={saving} className="rounded-lg bg-theme-purple px-3 py-1.5 font-semibold text-white disabled:opacity-60 cursor-pointer">
                      {saving ? 'Saving…' : 'Save'}
                    </button>
                    <button type="button" onClick={() => setEditing(null)} className="rounded-lg px-2 py-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer">Cancel</button>
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {isEmailChannel ? 'Email preview' : 'WhatsApp preview'}
                </div>
                {isEmailChannel && <div className="mb-1 font-semibold">Subject: {ctx.emailSubject}</div>}
                <pre data-testid="share-preview" className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 font-sans text-[12px] leading-5 text-slate-800">
                  {isEmailChannel ? ctx.emailPreview : ctx.whatsappPreview}
                </pre>
                <p className="mt-1 text-[11px] text-slate-500">
                  <Info className="mr-1 inline h-3 w-3" />
                  {isEmailChannel
                    ? 'Sent by Taxzilla’s email service with a secure link to the PDF (expires after 30 days).'
                    : 'Opens WhatsApp with this message and a secure link to the PDF; you press Send in WhatsApp.'}
                </p>
              </div>

              {problem && (
                <div role="alert" className={`rounded-lg border px-3 py-2 ${TONE.error}`} data-testid="share-error">
                  <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />{problem.message}
                </div>
              )}
              {status && (
                <div role="status" className={`rounded-lg border px-3 py-2 ${TONE[status.tone] || TONE.info}`} data-testid="share-status">
                  {status.tone === 'success' ? <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" /> : null}{status.text}
                </div>
              )}
              {waFallbackUrl && (
                <a href={waFallbackUrl} target="_blank" rel="noopener noreferrer" data-testid="share-whatsapp-fallback"
                  onClick={() => setStatus({ tone: 'success', text: 'WhatsApp opened. Send the message there; Taxzilla cannot confirm delivery.' })}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#25d366] px-3 py-1.5 font-semibold text-white">
                  <ExternalLink className="h-3.5 w-3.5" />Open WhatsApp
                </a>
              )}

              {Array.isArray(ctx.recentShares) && ctx.recentShares.length > 0 && (
                <details className="text-[11px] text-slate-600">
                  <summary className="cursor-pointer font-semibold">Previous shares ({ctx.recentShares.length})</summary>
                  <ul className="mt-1 space-y-0.5">
                    {ctx.recentShares.slice(0, 5).map((e) => (
                      <li key={e.id}>
                        {new Date(e.createdAt).toLocaleString('en-IN')} · {e.channel === 'EMAIL' ? 'Email' : 'WhatsApp'} · {e.recipient} · {e.status.replace('_', ' ').toLowerCase()}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">Close</button>
          <button
            type="button"
            onClick={share}
            disabled={!ctx || busy || contactMissing || contactInvalid}
            data-testid="share-submit"
            className="rounded-lg bg-theme-purple px-4 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {busy ? <><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />Sharing…</> : isEmailChannel ? 'Send Email' : 'Share on WhatsApp'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
