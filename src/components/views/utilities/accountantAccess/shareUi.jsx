import { AlertCircle, CalendarClock, CheckCircle2, Eye, KeyRound, Link2, Loader2, ShieldCheck, ShieldOff, TimerOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ALL_REPORTS, REPORT_CATEGORIES } from '../../../../features/reports/reportCatalog';
import api from '../../../../services/api';

export const ROLE_LABELS = { SUPER_ADMIN: 'Super Admin', ADMIN: 'Admin', USER: 'User' };

export const STATUS_META = {
  ACTIVE: { label: 'Active', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  EXPIRED: { label: 'Expired', className: 'bg-slate-100 text-slate-600 border-slate-200' },
  REVOKED: { label: 'Revoked', className: 'bg-red-50 text-red-700 border-red-200' },
  SUSPENDED: { label: 'Suspended', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  LIMIT_REACHED: { label: 'View limit reached', className: 'bg-amber-50 text-amber-700 border-amber-200' },
};

export const STATUS_FILTERS = [
  { value: '', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'EXPIRING_SOON', label: 'Expiring soon (7 days)' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'REVOKED', label: 'Revoked' },
  { value: 'LIMIT_REACHED', label: 'View limit reached' },
  { value: 'SUSPENDED', label: 'Suspended' },
];

const REPORTS_BY_ID = new Map(ALL_REPORTS.map((r) => [r.id, r]));
const CATEGORIES_BY_KEY = new Map(REPORT_CATEGORIES.map((c) => [c.key, c]));

export const reportLabel = (id) => REPORTS_BY_ID.get(id)?.label || id;
export const categoryLabel = (key) => CATEGORIES_BY_KEY.get(key)?.label || key;

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** The link address as the recipient should receive it (the server may return a path on this origin). */
export function absoluteShareUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return typeof window !== 'undefined' ? `${window.location.origin}${url}` : url;
}

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] || { label: status || '—', className: 'bg-slate-100 text-slate-600 border-slate-200' };
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${meta.className}`}>{meta.label}</span>;
}

export function RoleBadge({ role }) {
  const tone = role === 'SUPER_ADMIN' ? 'bg-theme-purple-subtle text-theme-purple-dark border-theme-purple/20'
    : role === 'ADMIN' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-slate-100 text-slate-700 border-slate-200';
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${tone}`}>{ROLE_LABELS[role] || role || '—'}</span>;
}

export function SummaryCards({ summary, loading }) {
  const cards = [
    { key: 'total', label: 'Total links', icon: Link2 },
    { key: 'active', label: 'Active', icon: ShieldCheck },
    { key: 'expiringSoon', label: 'Expiring soon', icon: CalendarClock },
    { key: 'expired', label: 'Expired', icon: TimerOff },
    { key: 'revoked', label: 'Revoked', icon: ShieldOff },
    { key: 'totalViews', label: 'Total views', icon: Eye },
    { key: 'passcodeProtected', label: 'Passcode protected', icon: KeyRound },
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
      {cards.map(({ key, label, icon: Icon }) => (
        <div key={key} className="bg-white border border-slate-200 rounded-xl px-3.5 py-3 flex items-center gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <span className="h-9 w-9 shrink-0 rounded-lg bg-theme-purple-subtle text-theme-purple flex items-center justify-center"><Icon className="h-4 w-4" /></span>
          <div className="min-w-0">
            <p className="text-lg font-bold text-slate-900 leading-tight tabular-nums">{loading || !summary ? '–' : Number(summary[key] || 0).toLocaleString('en-IN')}</p>
            <p className="text-[11px] text-slate-500 truncate">{label}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ErrorNotice({ message, onRetry }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">
      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && <button type="button" onClick={onRetry} className="text-xs font-semibold underline cursor-pointer">Try again</button>}
    </div>
  );
}

/**
 * A new link is returned at once and its report data is prepared in the background (detail.dataPreparing). This keeps
 * the given detail up to date by polling GET /links/{id} until the data is ready or preparing failed.
 */
export function usePreparedLink(linkId, initial) {
  const [detail, setDetail] = useState(initial);
  useEffect(() => setDetail(initial), [initial]);
  const preparing = Boolean(detail?.dataPreparing);
  useEffect(() => {
    if (!linkId || !preparing) return undefined;
    let cancelled = false;
    let timer;
    const started = Date.now();
    const tick = async () => {
      try {
        const next = await api.accountantAccess.getLink(linkId);
        if (cancelled) return;
        setDetail(next);
        if (!next?.dataPreparing) return;
      } catch {
        if (cancelled) return;
      }
      if (Date.now() - started < 5 * 60_000) timer = setTimeout(tick, 1500);
    };
    timer = setTimeout(tick, 1000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [linkId, preparing]);
  return [detail, setDetail];
}

/** Preparing / ready / failed state of a link's report data. Renders nothing when there is nothing to say. */
export function DataPreparationStatus({ detail, showReady = false, onRetry, retrying = false }) {
  if (!detail) return null;
  if (detail.dataPreparing) {
    return (
      <div role="status" data-testid="share-data-preparing" className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-sm text-sky-800">
        <Loader2 className="h-4 w-4 mt-0.5 shrink-0 animate-spin" />
        <span>Preparing the report data… You can copy and send the link now. It opens as soon as the data is ready, usually within a minute.</span>
      </div>
    );
  }
  if (detail.snapshot?.status === 'FAILED') {
    return (
      <div role="alert" data-testid="share-data-failed" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">
        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
        <span className="flex-1">The report data could not be prepared{detail.snapshot.errorMessage ? `: ${detail.snapshot.errorMessage}` : '.'}</span>
        {onRetry && (
          <button type="button" onClick={onRetry} disabled={retrying} className="text-xs font-semibold underline cursor-pointer disabled:opacity-60">
            {retrying ? 'Trying again…' : 'Try again'}
          </button>
        )}
      </div>
    );
  }
  if (showReady && detail.snapshot?.status === 'READY') {
    const firms = detail.snapshot.firmCount;
    return (
      <div role="status" data-testid="share-data-ready" className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">
        <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
        <span>Report data ready: {Number(detail.snapshot.rowCount || 0).toLocaleString('en-IN')} records from {firms} firm{firms === 1 ? '' : 's'}.</span>
      </div>
    );
  }
  return null;
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" />{label}
    </div>
  );
}

export const inputClass = 'w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-theme-purple/30 focus:border-theme-purple';
export const labelClass = 'block text-xs font-semibold text-slate-700 mb-1';
export const primaryButton = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-theme-purple text-white text-sm font-semibold hover:bg-theme-purple-dark disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer';
export const secondaryButton = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer';
export const dangerButton = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg border border-red-200 bg-white text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer';
