import { CalendarPlus, Check, Copy, Link2, Loader2, Mail, MessageCircle, RefreshCw, Share2, ShieldOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import AppConfirmationModal from '../../../common/AppConfirmationModal';
import api from '../../../../services/api';
import { CreatedLinkPanel } from './CreateShareLink';
import {
  absoluteShareUrl,
  categoryLabel,
  dangerButton,
  DataPreparationStatus,
  ErrorNotice,
  formatDateTime,
  inputClass,
  labelClass,
  primaryButton,
  reportLabel,
  RoleBadge,
  secondaryButton,
  Spinner,
  StatusBadge,
} from './shareUi';

const EVENT_LABELS = {
  LINK_CREATED: 'Link created',
  DATA_REFRESHED: 'Shared data refreshed',
  ACCESS_GRANTED: 'Opened by the recipient',
  ACCESS_DENIED: 'Access refused',
  FIRM_OPENED: 'Firm opened',
  REPORT_VIEWED: 'Report viewed',
  REPORT_EXPORTED: 'Report downloaded',
  REPORT_PRINTED: 'Report printed',
  LINK_EXTENDED: 'Validity extended',
  LINK_REVOKED: 'Link revoked',
  LINK_SUSPENDED: 'Link suspended',
  TOKEN_ROTATED: 'New link address generated',
  ADDRESS_COPIED: 'Link address copied',
};

const DENY_REASONS = {
  WRONG_PASSCODE: 'wrong passcode', LOCKED: 'locked after wrong passcodes', LINK_EXPIRED: 'link expired', LINK_REVOKED: 'link revoked',
  LINK_LIMIT_REACHED: 'view limit reached', VIEW_LIMIT: 'view limit reached', LINK_SUSPENDED: 'link suspended', NO_DATA: 'data removed',
};

/** Full details of one link, as the original creator made it, with the actions the viewer may take. */
export default function ShareLinkDetail({ linkId, onChanged }) {
  const [link, setLink] = useState(null);
  const [error, setError] = useState('');
  const [activity, setActivity] = useState(null);
  const [activityPage, setActivityPage] = useState(0);
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [reason, setReason] = useState('');
  const [extendDays, setExtendDays] = useState(30);
  const [rotated, setRotated] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      setLink(await api.accountantAccess.getLink(linkId));
    } catch (e) {
      setError(e.status === 404 ? 'This link does not exist or is outside your hierarchy.' : e.message || 'Could not load the link.');
    }
  }, [linkId]);

  const loadActivity = useCallback(async (page) => {
    try {
      setActivity(await api.accountantAccess.activity(linkId, page, 25));
      setActivityPage(page);
    } catch {
      setActivity({ content: [], totalPages: 0 });
    }
  }, [linkId]);

  useEffect(() => {
    load();
    loadActivity(0);
  }, [load, loadActivity]);

  // A new link's data is prepared in the background: keep the details current until it is ready.
  useEffect(() => {
    if (!link?.dataPreparing) return undefined;
    const timer = setTimeout(load, 1500);
    return () => clearTimeout(timer);
  }, [link, load]);

  const run = async (name, fn) => {
    setBusy(name);
    setActionError('');
    try {
      const res = await fn();
      if (res?.summary) setLink(res);
      await loadActivity(0);
      onChanged?.();
      return res;
    } catch (e) {
      setActionError(e.message || 'The action could not be completed.');
      return null;
    } finally {
      setBusy('');
      setConfirm(null);
    }
  };

  if (error) return <ErrorNotice message={error} onRetry={load} />;
  if (!link) return <Spinner label="Loading link details…" />;
  const dataReady = Boolean(link.snapshot && link.snapshot.status !== 'FAILED');
  if (rotated) {
    return <CreatedLinkPanel title="New link address" created={rotated} onDone={() => setRotated(null)} />;
  }

  const s = link.summary;
  const open = s.status === 'ACTIVE' || s.status === 'EXPIRED' || s.status === 'LIMIT_REACHED';
  const firmsById = new Map((link.firms || []).map((f) => [f.id, f.name]));
  const byCategory = (link.reports || []).reduce((acc, r) => {
    (acc[r.categoryKey] = acc[r.categoryKey] || []).push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start gap-3 justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900">{s.recipientName}</h2>
              <StatusBadge status={s.status} />
            </div>
            <p className="text-sm text-slate-600">{[s.caFirmName, s.recipientEmail, link.recipientPhone].filter(Boolean).join(' · ')}</p>
            {link.description && <p className="mt-1 text-sm text-slate-500">“{link.description}”</p>}
          </div>
          {s.canManage && (
            <div className="flex flex-wrap gap-2">
              {s.own && s.status === 'ACTIVE' && (
                <button type="button" className={secondaryButton} disabled={Boolean(busy) || link.dataPreparing} title={link.dataPreparing ? 'The data is still being prepared' : undefined} onClick={() => setConfirm('refresh')}><RefreshCw className="h-4 w-4" />Refresh data</button>
              )}
              {s.own && s.status === 'ACTIVE' && (
                <button type="button" className={secondaryButton} disabled={Boolean(busy)} onClick={() => setConfirm('rotate')}><Link2 className="h-4 w-4" />New link address</button>
              )}
              {open && s.status !== 'REVOKED' && (link.snapshot || link.dataPreparing) && (
                <button type="button" className={secondaryButton} disabled={Boolean(busy)} onClick={() => setConfirm('extend')}><CalendarPlus className="h-4 w-4" />Extend</button>
              )}
              {s.status !== 'REVOKED' && (
                <button type="button" className={dangerButton} disabled={Boolean(busy)} onClick={() => setConfirm('revoke')}><ShieldOff className="h-4 w-4" />Revoke</button>
              )}
            </div>
          )}
        </div>
        <ErrorNotice message={actionError} />
        <div className="mt-3"><DataPreparationStatus detail={link} onRetry={s.own && s.status === 'ACTIVE' ? () => setConfirm('refresh') : undefined} /></div>
        {link.statusReason && <p className="mt-2 text-xs text-slate-500">{link.statusReason}{link.revokedBy ? ` — by ${link.revokedBy.name}` : ''}</p>}

        {s.own && s.status !== 'REVOKED' && (
          <LinkAddressCard
            link={link}
            onAddressCopied={() => loadActivity(0)}
            onGenerateNew={s.status === 'ACTIVE' ? () => setConfirm('rotate') : undefined}
          />
        )}

        <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-6 gap-y-3 text-sm">
          <Field label="Created by"><span className="flex items-center gap-1.5 flex-wrap">{s.creator?.name}<RoleBadge role={s.creator?.role} /></span><span className="block text-xs text-slate-500">{s.creator?.email}</span></Field>
          <Field label="Organisation">{s.organization?.name || '—'}</Field>
          <Field label="Created from firm">{s.firm?.name || '—'}</Field>
          <Field label="Creator’s Super Admin">{link.creatorSuperAdmin?.name || '—'}</Field>
          <Field label="Data coverage">{link.dataScopeLabel}</Field>
          <Field label="Firms shared">{(link.firms || []).map((f) => f.name).join(', ') || '—'}</Field>
          <Field label="Created">{formatDateTime(s.createdAt)}</Field>
          <Field label="Expires">{formatDateTime(s.expiresAt)}</Field>
          <Field label="Last opened">{formatDateTime(s.lastAccessedAt)}</Field>
          <Field label="Views">{s.viewCount}{s.maxViews ? ` of ${s.maxViews}` : ' (no limit)'}</Field>
          <Field label="Passcode">{s.passcodeProtected ? 'Required' : 'Not required'}</Field>
          <Field label="Watermark">{link.watermarkText || 'None'}</Field>
          <Field label="Data as of">{dataReady ? `${formatDateTime(link.snapshot.dataAsOf)} (version ${link.snapshot.version})` : link.dataPreparing ? 'Being prepared…' : link.snapshot?.status === 'FAILED' ? 'Not prepared' : 'Removed'}</Field>
          <Field label="People covered">{dataReady ? link.snapshot.memberCount : '—'}</Field>
          <Field label="Records shared">{dataReady ? Number(link.snapshot.rowCount).toLocaleString('en-IN') : '—'}</Field>
          <Field label="Link ID"><span className="font-mono text-xs break-all">{s.id}</span></Field>
        </dl>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <h3 className="text-sm font-bold text-slate-900">Reports included ({s.reportCount})</h3>
        <p className="text-xs text-slate-500 mb-3">{(link.categories || []).map(categoryLabel).join(', ')}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {Object.entries(byCategory).map(([cat, reports]) => (
            <div key={cat} className="rounded-lg border border-slate-200 p-3">
              <p className="text-xs font-bold text-slate-700 mb-1.5">{categoryLabel(cat)}</p>
              <ul className="space-y-1">
                {reports.map((r) => (
                  <li key={r.reportKey} className="text-sm text-slate-700">
                    {reportLabel(r.reportKey)}
                    {(link.firms || []).length > 1 && r.firmIds.length < link.firms.length && (
                      <span className="text-[11px] text-slate-500"> — {r.firmIds.map((id) => firmsById.get(id)).filter(Boolean).join(', ')}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Activity</h3>
        {!activity ? <Spinner /> : activity.content.length === 0 ? <p className="text-sm text-slate-500">No activity yet.</p> : (
          <ol className="divide-y divide-slate-100">
            {activity.content.map((a, i) => (
              <li key={`${a.occurredAt}-${i}`} className="py-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
                <span className="text-xs text-slate-500 tabular-nums w-40 shrink-0">{formatDateTime(a.occurredAt)}</span>
                <span className="font-semibold text-slate-800">{EVENT_LABELS[a.eventType] || a.eventType}</span>
                {a.reportKey && <span className="text-slate-600">{reportLabel(a.reportKey)}</span>}
                {a.firm?.name && <span className="text-slate-500">{a.firm.name}</span>}
                {a.details?.format && <span className="text-slate-500 uppercase text-xs">{a.details.format}</span>}
                {a.details?.reason && <span className="text-slate-500">({DENY_REASONS[a.details.reason] || String(a.details.reason).toLowerCase()})</span>}
                {a.actor && <span className="text-slate-500">by {a.actor.name}</span>}
              </li>
            ))}
          </ol>
        )}
        {activity && activity.totalPages > 1 && (
          <div className="flex justify-end gap-2 mt-3">
            <button type="button" className={secondaryButton} disabled={activityPage === 0} onClick={() => loadActivity(activityPage - 1)}>Newer</button>
            <button type="button" className={secondaryButton} disabled={activityPage + 1 >= activity.totalPages} onClick={() => loadActivity(activityPage + 1)}>Older</button>
          </div>
        )}
      </section>

      <AppConfirmationModal
        isOpen={confirm === 'refresh'}
        title="Refresh the shared data?"
        description="The recipient will see your current data. Anyone viewing the reports now will need to open the link again."
        confirmText="Refresh data"
        variant="primary"
        isLoading={busy === 'refresh'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => run('refresh', () => api.accountantAccess.refreshLink(linkId))}
      />
      <AppConfirmationModal
        isOpen={confirm === 'rotate'}
        title="Generate a new link address?"
        description="The current address stops working immediately. Send the new address to the recipient."
        confirmText="Generate new address"
        variant="primary"
        isLoading={busy === 'rotate'}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const res = await run('rotate', () => api.accountantAccess.rotateLink(linkId));
          if (res?.url) {
            setRotated({ ...res, url: absoluteShareUrl(res.url), passcodeSet: s.passcodeProtected });
            load();
          }
        }}
      />
      {confirm === 'extend' && (
        <Dialog title="Extend validity" onClose={() => setConfirm(null)}>
          <label htmlFor="extend-days" className={labelClass}>Extend by</label>
          <select id="extend-days" className={inputClass} value={extendDays} onChange={(e) => setExtendDays(Number(e.target.value))}>
            {[7, 15, 30, 60, 90, 180].map((d) => <option key={d} value={d}>{d} days</option>)}
          </select>
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" className={secondaryButton} onClick={() => setConfirm(null)}>Cancel</button>
            <button type="button" className={secondaryButton} disabled={busy === 'extend'}
              onClick={() => run('extend', () => api.accountantAccess.extendLink(linkId, extendDays))}>{busy === 'extend' ? 'Extending…' : 'Extend'}</button>
          </div>
        </Dialog>
      )}
      {confirm === 'revoke' && (
        <Dialog title="Revoke this link?" onClose={() => setConfirm(null)}>
          <p className="text-sm text-slate-600 mb-3">The recipient loses access immediately and the shared data is removed. This cannot be undone.</p>
          <label htmlFor="revoke-reason" className={labelClass}>Reason (optional)</label>
          <input id="revoke-reason" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" className={secondaryButton} onClick={() => setConfirm(null)}>Cancel</button>
            <button type="button" className={dangerButton} disabled={busy === 'revoke'}
              onClick={() => run('revoke', () => api.accountantAccess.revokeLink(linkId, reason))}>{busy === 'revoke' ? 'Revoking…' : 'Revoke link'}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/**
 * The link's address for its creator: copied in one click (fetched from the server, which records it in the link's
 * activity), with Share / Email / WhatsApp. Links created before addresses were kept offer a new address instead.
 */
function LinkAddressCard({ link, onAddressCopied, onGenerateNew }) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const linkId = link.summary.id;

  useEffect(() => {
    setUrl('');
    setError('');
    setCopied(false);
  }, [linkId, link.addressAvailable]);

  const writeClipboard = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      return true;
    } catch {
      return false;
    }
  };

  const fetchAddress = async () => {
    if (url) return url;
    setLoading(true);
    setError('');
    try {
      const res = await api.accountantAccess.getLinkAddress(linkId);
      const full = absoluteShareUrl(res?.url);
      setUrl(full);
      onAddressCopied?.();
      return full;
    } catch (e) {
      setError(e.message || 'The link address could not be loaded.');
      return '';
    } finally {
      setLoading(false);
    }
  };

  // One click: load (first time) and copy. If the browser blocks the copy after loading, the address is shown
  // selected so a second click (or Ctrl/Cmd+C) copies it.
  const copy = async () => {
    const address = await fetchAddress();
    if (address && !(await writeClipboard(address))) {
      document.getElementById(`share-link-address-${linkId}`)?.select();
    }
  };

  if (!link.addressAvailable) {
    return (
      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-3" data-testid="link-address-unavailable">
        <p className="text-sm text-slate-600 max-w-xl">
          This link was created before addresses could be copied again. Generate a new address once to copy it from here; the
          current address then stops working.
        </p>
        {onGenerateNew && (
          <button type="button" className={secondaryButton} onClick={onGenerateNew}><Link2 className="h-4 w-4" />Generate copyable address</button>
        )}
      </div>
    );
  }

  const recipient = link.summary.recipientName || '';
  const message = url ? `Hello ${recipient}, here are the read-only reports shared with you on Taxzilla: ${url}` : '';
  const withAddress = async (fn) => {
    const address = await fetchAddress();
    if (address) fn(address);
  };

  return (
    <div className="mt-4 rounded-lg border border-slate-200 p-3 space-y-2.5" data-testid="link-address">
      <label htmlFor={`share-link-address-${linkId}`} className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Link address</label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          id={`share-link-address-${linkId}`}
          readOnly
          value={url || '••••••••••••••••••••••••••••••••••••'}
          onFocus={(e) => url && e.target.select()}
          onClick={() => !url && copy()}
          className={`${inputClass} font-mono text-xs ${url ? '' : 'text-slate-400 cursor-pointer'}`}
          aria-label="Link address"
          title={url ? undefined : 'Click Copy link to show and copy the address'}
        />
        <button type="button" onClick={copy} disabled={loading} className={`${primaryButton} text-no-wrap`} data-testid="copy-link-address">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <button type="button" className={secondaryButton} disabled={loading}
            onClick={() => withAddress((address) => navigator.share({ title: 'Shared reports', text: `Hello ${recipient}, here are the read-only reports shared with you on Taxzilla: ${address}`, url: address }).catch(() => {}))}>
            <Share2 className="h-4 w-4" />Share
          </button>
        )}
        <button type="button" className={secondaryButton} disabled={loading}
          onClick={() => withAddress((address) => {
            const body = `Hello ${recipient}, here are the read-only reports shared with you on Taxzilla: ${address}`;
            window.location.href = `mailto:${encodeURIComponent(link.summary.recipientEmail || '')}?subject=${encodeURIComponent('Shared reports from Taxzilla')}&body=${encodeURIComponent(body)}`;
          })}>
          <Mail className="h-4 w-4" />Email
        </button>
        <button type="button" className={secondaryButton} disabled={loading}
          onClick={() => withAddress((address) => {
            window.open(`https://wa.me/?text=${encodeURIComponent(`Hello ${recipient}, here are the read-only reports shared with you on Taxzilla: ${address}`)}`, '_blank', 'noopener,noreferrer');
          })}>
          <MessageCircle className="h-4 w-4" />WhatsApp
        </button>
      </div>
      {link.summary.passcodeProtected && <p className="text-xs text-amber-700">This link needs its passcode. Share the passcode separately, not in the same message.</p>}
      {error && <p className="text-xs text-rose-700" role="alert">{error}</p>}
      {!error && message && copied && <p className="sr-only" role="status">Link address copied</p>}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="text-slate-800 mt-0.5">{children}</dd>
    </div>
  );
}

function Dialog({ title, children, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/40 p-4" role="presentation" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md bg-white rounded-2xl shadow-xl p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-base font-bold text-slate-900 mb-3">{title}</h2>
        {children}
      </div>
    </div>
  );
}
