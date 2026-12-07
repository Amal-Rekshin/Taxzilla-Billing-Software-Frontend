import { Check, Copy, Eye, Loader2, Mail, MessageCircle, Share2, ShieldCheck, UserRound, X } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  absoluteShareUrl,
  DataPreparationStatus,
  formatDate,
  inputClass,
  labelClass,
  primaryButton,
  secondaryButton,
  StatusBadge,
  usePreparedLink,
} from '../../../components/views/utilities/accountantAccess/shareUi';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import { getCategory } from '../reportCatalog';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DAY = 86_400_000;
const DEFAULT_DAYS = 30;

const pad = (n) => String(n).padStart(2, '0');
const isoDay = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
/** Whole days from today to the chosen expiry date (the link is valid until the end of that day count). */
export const daysUntil = (iso) => {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return NaN;
  return Math.round((new Date(y, m - 1, d).getTime() - startOfToday().getTime()) / DAY);
};

/** Firm the report is shared from: the active firm, when the creator may share this report's category there. */
function shareFirm(options, firmId, categoryKey) {
  const firm = (options?.firms || []).find((f) => String(f.id) === String(firmId));
  if (!firm) return { firm: null, reason: 'You cannot share reports from the active firm.' };
  if (!(firm.categories || []).includes(categoryKey)) {
    return { firm, reason: `${getCategory(categoryKey)?.label || 'These reports'} are not shareable for your account in ${firm.name}.` };
  }
  return { firm, reason: '' };
}

/**
 * Share Report: gives a CA or accountant read-only access to this one report of the active firm, through the
 * Accountant & CA Access links (POST /api/accountant-access/links). The recipient opens it in the shared-report
 * portal, which is view-only: no add, edit or delete is possible there or through the API.
 *
 * Also lists this report's existing shares (GET /links?reportKey=&firmId=) with their status, and lets the owner of a
 * share revoke it (POST /links/{id}/revoke) after confirming.
 */
export default function ShareReportModal({ report, open, onClose }) {
  const auth = useAuth();
  const firmId = auth?.activeFirm?.id || null;
  const titleId = useId();
  const dialogRef = useRef(null);
  const firstFieldRef = useRef(null);

  const [options, setOptions] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [shares, setShares] = useState(null);
  const [sharesError, setSharesError] = useState('');
  const [recipients, setRecipients] = useState([]);
  const [form, setForm] = useState(() => ({
    recipientName: '',
    recipientEmail: '',
    expiresOn: isoDay(new Date(Date.now() + DEFAULT_DAYS * DAY)),
    message: '',
  }));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [created, setCreated] = useState(null);
  const [confirmRevoke, setConfirmRevoke] = useState(null);
  const [revoking, setRevoking] = useState(null);

  const loadShares = useCallback(async () => {
    if (!report?.id) return;
    setSharesError('');
    try {
      const page = await api.accountantAccess.listLinks({ scope: 'mine', reportKey: report.id, firmId: firmId || undefined, size: 50 });
      setShares(page?.content || []);
    } catch (e) {
      setShares([]);
      setSharesError(e?.message || 'Existing shares could not be loaded.');
    }
  }, [report?.id, firmId]);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setLoadError('');
    api.accountantAccess
      .options()
      .then((res) => alive && setOptions(res))
      .catch((e) => alive && setLoadError(e?.message || 'Sharing options could not be loaded.'));
    loadShares();
    // Earlier recipients, offered for quick selection.
    api.accountantAccess
      .listLinks({ scope: 'mine', size: 100 })
      .then((page) => {
        if (!alive) return;
        const seen = new Map();
        (page?.content || []).forEach((l) => {
          const email = String(l.recipientEmail || '').toLowerCase();
          if (email && !seen.has(email)) seen.set(email, { email, name: l.recipientName || '' });
        });
        setRecipients(Array.from(seen.values()));
      })
      .catch(() => alive && setRecipients([]));
    return () => {
      alive = false;
    };
  }, [open, loadShares]);

  // Focus, Escape and the page behind the dialog.
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const t = setTimeout(() => firstFieldRef.current?.focus?.(), 30);
    const onKey = (e) => {
      if (e.key === 'Escape' && !submittingRef.current) {
        e.stopPropagation();
        onClose?.();
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])');
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [open, onClose]);

  const maxDays = options?.maxLinkDays || 365;
  const { firm, reason: firmReason } = useMemo(
    () => (options ? shareFirm(options, firmId, report?.categoryKey) : { firm: null, reason: '' }),
    [options, firmId, report?.categoryKey]
  );

  if (!open || !report) return null;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const pickRecipient = (e) => {
    const r = recipients.find((x) => x.email === e.target.value);
    if (r) setForm((f) => ({ ...f, recipientEmail: r.email, recipientName: r.name || f.recipientName }));
  };

  const validate = () => {
    const e = {};
    if (!form.recipientName.trim()) e.recipientName = 'Enter the recipient’s name.';
    if (!EMAIL_RE.test(form.recipientEmail.trim())) e.recipientEmail = 'Enter a valid email address.';
    const days = daysUntil(form.expiresOn);
    if (!Number.isFinite(days) || days < 1 || days > maxDays) {
      e.expiresOn = `Choose a date between tomorrow and ${formatDate(Date.now() + maxDays * DAY)}.`;
    }
    if (form.message.length > 1000) e.message = 'Keep the message under 1,000 characters.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (submittingRef.current) return;
    setSubmitError('');
    if (!firm || firmReason) return;
    if (!validate()) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await api.accountantAccess.createLink({
        recipientName: form.recipientName.trim(),
        recipientEmail: form.recipientEmail.trim(),
        description: form.message.trim() || `${report.title} shared from Taxzilla`,
        validityDays: daysUntil(form.expiresOn),
        firmIds: [firm.id],
        reports: [{ categoryKey: report.categoryKey, reportKey: report.id }],
      });
      setCreated({ ...res, url: absoluteShareUrl(res.url) });
      loadShares();
    } catch (e) {
      setSubmitError(e?.message || 'The report could not be shared. Please try again.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const revoke = async (share) => {
    setRevoking(share.id);
    try {
      await api.accountantAccess.revokeLink(share.id, `Revoked from ${report.title}`);
      setConfirmRevoke(null);
      await loadShares();
    } catch (e) {
      setSharesError(e?.message || 'Access could not be revoked.');
    } finally {
      setRevoking(null);
    }
  };

  const resetForAnother = () => {
    setCreated(null);
    setForm((f) => ({ ...f, recipientName: '', recipientEmail: '', message: '' }));
    setErrors({});
    setTimeout(() => firstFieldRef.current?.focus?.(), 30);
  };

  const errorText = (key) => errors[key] && <p id={`share-report-${key}-error`} className="mt-1 text-xs text-red-600">{errors[key]}</p>;
  const described = (key) => (errors[key] ? { 'aria-invalid': true, 'aria-describedby': `share-report-${key}-error` } : {});
  const blocked = Boolean(loadError || firmReason);

  return createPortal(
    <div
      className="fixed inset-0 z-[65] bg-slate-900/40 flex items-end sm:items-center justify-center sm:p-4 print:hidden"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submittingRef.current) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="share-report-modal"
        className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200"
      >
        <div className="sticky top-0 z-10 bg-white px-5 py-3.5 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-theme-purple shrink-0" aria-hidden="true" />
              Share report
            </h2>
            <p className="text-sm font-semibold text-slate-800 mt-1 truncate">{report.title}</p>
            {report.description && <p className="text-xs text-slate-500 mt-0.5">{report.description}</p>}
          </div>
          <button
            type="button"
            onClick={() => !submittingRef.current && onClose?.()}
            aria-label="Close"
            className="p-2 -m-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {created ? (
            <SharedPanel created={created} report={report} onAnother={resetForAnother} onDone={onClose} />
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              {!options && !loadError && (
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading sharing options…
                </p>
              )}
              {(loadError || firmReason) && (
                <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  {loadError || firmReason}
                </p>
              )}
              {firm && !firmReason && (
                <p className="text-xs text-slate-500">
                  From <span className="font-semibold text-slate-700">{firm.name}</span>
                  {firm.gstin ? ` · GSTIN ${firm.gstin}` : ''}
                </p>
              )}

              <fieldset disabled={blocked || submitting} className="space-y-4">
                <legend className="sr-only">Recipient</legend>
                {recipients.length > 0 && (
                  <div>
                    <label htmlFor="share-report-previous" className={labelClass}>Earlier recipient</label>
                    <select id="share-report-previous" className={inputClass} value="" onChange={pickRecipient}>
                      <option value="">Choose someone you shared with before…</option>
                      {recipients.map((r) => (
                        <option key={r.email} value={r.email}>{r.name ? `${r.name} (${r.email})` : r.email}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="share-report-name" className={labelClass}>Recipient name *</label>
                    <input ref={firstFieldRef} id="share-report-name" className={inputClass} value={form.recipientName} onChange={set('recipientName')} maxLength={150} autoComplete="name" {...described('recipientName')} />
                    {errorText('recipientName')}
                  </div>
                  <div>
                    <label htmlFor="share-report-email" className={labelClass}>Recipient email *</label>
                    <input id="share-report-email" type="email" inputMode="email" className={inputClass} value={form.recipientEmail} onChange={set('recipientEmail')} maxLength={254} autoComplete="email" {...described('recipientEmail')} />
                    {errorText('recipientEmail')}
                  </div>
                </div>

                <div role="radiogroup" aria-labelledby="share-report-permission-label">
                  <span id="share-report-permission-label" className={labelClass}>Access permission</span>
                  <label className="flex items-start gap-2.5 rounded-lg border border-theme-purple/40 bg-theme-purple-subtle/40 px-3 py-2.5 cursor-pointer">
                    <input type="radio" name="share-report-permission" value="VIEW" checked readOnly className="mt-1 h-4 w-4 accent-[#753c8d]" />
                    <span>
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><Eye className="w-3.5 h-3.5" aria-hidden="true" />View only</span>
                      <span className="block text-xs text-slate-600 mt-0.5">
                        The recipient can open this report{firm?.canExport ? ' and download or print it' : ''}. They cannot add, edit or delete anything, and the original report is never changed.
                      </span>
                    </span>
                  </label>
                </div>

                <div>
                  <label htmlFor="share-report-expiry" className={labelClass}>Access until</label>
                  <input
                    id="share-report-expiry"
                    type="date"
                    className={inputClass}
                    value={form.expiresOn}
                    min={isoDay(new Date(Date.now() + DAY))}
                    max={isoDay(new Date(Date.now() + maxDays * DAY))}
                    onChange={set('expiresOn')}
                    {...described('expiresOn')}
                  />
                  {errorText('expiresOn')}
                  <p className="mt-1 text-[11px] text-slate-500">Defaults to {DEFAULT_DAYS} days. Access ends earlier if you revoke it.</p>
                </div>

                <div>
                  <label htmlFor="share-report-message" className={labelClass}>Message (optional)</label>
                  <textarea id="share-report-message" rows={2} className={`${inputClass} h-auto py-2`} value={form.message} onChange={set('message')} maxLength={1000} placeholder="For example: FY 2025-26 review" {...described('message')} />
                  {errorText('message')}
                </div>
              </fieldset>

              {submitError && (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{submitError}</p>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button type="button" className={secondaryButton} onClick={onClose} disabled={submitting}>Cancel</button>
                <button type="submit" className={primaryButton} disabled={submitting || blocked || !options} aria-busy={submitting}>
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="w-4 h-4" aria-hidden="true" />}
                  {submitting ? 'Sharing…' : 'Share view-only access'}
                </button>
              </div>
            </form>
          )}

          <ExistingShares
            shares={shares}
            error={sharesError}
            confirmId={confirmRevoke}
            revokingId={revoking}
            onAskRevoke={setConfirmRevoke}
            onCancelRevoke={() => setConfirmRevoke(null)}
            onRevoke={revoke}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}

function SharedPanel({ created, report, onAnother, onDone }) {
  const linkId = created.link?.summary?.id;
  const [detail] = usePreparedLink(linkId, created.link);
  const [copied, setCopied] = useState(false);
  const summary = created.link?.summary || {};
  const message = `Hello ${summary.recipientName || ''}, here is the read-only ${report.title} report shared with you on Taxzilla: ${created.url}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(created.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="space-y-3" data-testid="share-report-success">
      <div role="status" className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
        <Check className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          Shared with <b>{summary.recipientName}</b> ({summary.recipientEmail}) — view only, until {formatDate(summary.expiresAt)}.
        </span>
      </div>
      <p className="text-xs text-slate-600">Copy the link now; for security it is shown only once.</p>
      <div className="flex flex-col sm:flex-row gap-2">
        <label htmlFor="share-report-url" className="sr-only">Link address</label>
        <input id="share-report-url" readOnly value={created.url} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono text-xs`} />
        <button type="button" onClick={copy} className={`${primaryButton} shrink-0 whitespace-nowrap`}>
          {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <a className={secondaryButton} href={`mailto:${encodeURIComponent(summary.recipientEmail || '')}?subject=${encodeURIComponent(`${report.title} shared from Taxzilla`)}&body=${encodeURIComponent(message)}`}>
          <Mail className="w-4 h-4" aria-hidden="true" />Email
        </a>
        <a className={secondaryButton} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
          <MessageCircle className="w-4 h-4" aria-hidden="true" />WhatsApp
        </a>
      </div>
      <DataPreparationStatus detail={detail} showReady />
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
        <button type="button" className={secondaryButton} onClick={onAnother}>Share with someone else</button>
        <button type="button" className={primaryButton} onClick={onDone}>Done</button>
      </div>
    </div>
  );
}

function ExistingShares({ shares, error, confirmId, revokingId, onAskRevoke, onCancelRevoke, onRevoke }) {
  if (shares === null && !error) return null;
  return (
    <section aria-labelledby="share-report-existing" className="border-t border-slate-100 pt-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 id="share-report-existing" className="text-sm font-bold text-slate-900">Shared with</h3>
        <Link to="/accountant-access" className="text-xs font-semibold text-theme-purple hover:underline">Manage all shares</Link>
      </div>
      {error && <p role="alert" className="text-xs text-rose-600 mb-2">{error}</p>}
      {shares && shares.length === 0 && <p className="text-xs text-slate-500">This report has not been shared from this firm yet.</p>}
      <ul className="space-y-2">
        {(shares || []).map((s) => {
          const open = s.status === 'ACTIVE' || s.status === 'EXPIRING_SOON';
          const others = Math.max(0, (s.reportCount || 1) - 1);
          return (
            <li key={s.id} className="rounded-lg border border-slate-200 px-3 py-2.5">
              <div className="flex items-start gap-2.5">
                <UserRound className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold text-slate-800 truncate">{s.recipientName}</span>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="text-xs text-slate-500 truncate">{s.recipientEmail}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {open ? `Until ${formatDate(s.expiresAt)}` : `Ended ${formatDate(s.expiresAt)}`} · {s.viewCount || 0} view{s.viewCount === 1 ? '' : 's'}
                    {others > 0 ? ` · also shares ${others} other report${others === 1 ? '' : 's'}` : ''}
                  </p>
                </div>
                {open && s.canManage && confirmId !== s.id && (
                  <button type="button" onClick={() => onAskRevoke(s.id)} className="h-9 px-3 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer shrink-0">
                    Revoke
                  </button>
                )}
              </div>
              {confirmId === s.id && (
                <div role="alertdialog" aria-label={`Revoke access for ${s.recipientName}`} className="mt-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2.5">
                  <p className="text-xs text-red-800">
                    Revoke access for {s.recipientName}? The link stops working immediately
                    {others > 0 ? `, including the ${others} other report${others === 1 ? '' : 's'} it shares` : ''}.
                  </p>
                  <div className="mt-2 flex justify-end gap-2">
                    <button type="button" onClick={onCancelRevoke} disabled={revokingId === s.id} className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Keep access</button>
                    <button type="button" onClick={() => onRevoke(s)} disabled={revokingId === s.id} className="h-9 px-3 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5">
                      {revokingId === s.id && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                      Revoke access
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
