import { createContext, useContext, useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/*
 * Shared primitives for the scheduler consoles. The Owner panel is light, the Developer panel is dark; both use the
 * Taxzilla brand colours (#753C8D purple, #85C041 green). Components read the active theme from SchedulerThemeContext.
 */

const THEMES = {
  owner: {
    variant: 'owner',
    title: 'text-slate-900',
    text: 'text-slate-700',
    muted: 'text-slate-500',
    faint: 'text-slate-400',
    card: 'bg-white border border-slate-200 rounded-2xl shadow-2xs',
    inset: 'bg-slate-50 border border-slate-200 rounded-xl',
    input:
      'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#753C8D]/40 focus:border-[#753C8D]',
    primary: 'bg-[#753C8D] hover:bg-[#62307A] text-white',
    secondary: 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50',
    danger: 'bg-rose-600 hover:bg-rose-700 text-white',
    tabs: 'bg-white border border-slate-200 shadow-2xs',
    tabActive: 'bg-[#753C8D] text-white shadow-2xs',
    tabIdle: 'text-slate-600 hover:text-slate-900',
    th: 'bg-slate-50 text-slate-500',
    rowHover: 'hover:bg-slate-50',
    divide: 'divide-slate-100',
    border: 'border-slate-200',
    drawer: 'bg-white border-l border-slate-200',
    overlay: 'bg-slate-900/40',
    code: 'bg-slate-100 text-slate-800',
  },
  developer: {
    variant: 'developer',
    title: 'text-white',
    text: 'text-slate-200',
    muted: 'text-slate-400',
    faint: 'text-slate-500',
    card: 'bg-slate-900 border border-slate-800 rounded-2xl',
    inset: 'bg-slate-950/60 border border-slate-800 rounded-xl',
    input:
      'w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#753C8D]/60 focus:border-[#753C8D]',
    primary: 'bg-[#753C8D] hover:bg-[#8A4AA6] text-white',
    secondary: 'bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800',
    danger: 'bg-rose-600 hover:bg-rose-500 text-white',
    tabs: 'bg-slate-900 border border-slate-800',
    tabActive: 'bg-[#753C8D] text-white',
    tabIdle: 'text-slate-400 hover:text-white',
    th: 'bg-slate-950/60 text-slate-400',
    rowHover: 'hover:bg-slate-800/50',
    divide: 'divide-slate-800',
    border: 'border-slate-800',
    drawer: 'bg-slate-950 border-l border-slate-800',
    overlay: 'bg-black/60',
    code: 'bg-slate-950 text-slate-200 border border-slate-800',
  },
};

export const SchedulerThemeContext = createContext(THEMES.owner);
export const themeFor = (variant) => THEMES[variant] || THEMES.owner;
export const useTheme = () => useContext(SchedulerThemeContext);

// ---------------------------------------------------------------- formatting ---------------------------------

export function fmtDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function fmtRelative(value) {
  if (!value) return '';
  const diff = new Date(value).getTime() - Date.now();
  const abs = Math.abs(diff);
  const units = [
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
  ];
  for (const [unit, ms] of units) {
    if (abs >= ms) {
      const n = Math.round(abs / ms);
      return diff >= 0 ? `in ${n} ${unit}${n > 1 ? 's' : ''}` : `${n} ${unit}${n > 1 ? 's' : ''} ago`;
    }
  }
  return diff >= 0 ? 'in under a minute' : 'just now';
}

export function fmtDuration(ms) {
  if (ms === null || ms === undefined) return '—';
  const n = Number(ms);
  if (n < 1000) return `${Math.round(n)} ms`;
  if (n < 60_000) return `${(n / 1000).toFixed(1)} s`;
  return `${Math.floor(n / 60_000)} min ${Math.round((n % 60_000) / 1000)} s`;
}

export function fmtBytes(b) {
  if (b === null || b === undefined) return '—';
  const mb = Number(b) / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(0)} MB`;
}

export const POLICY_LABELS = {
  AUTOMATIC: 'Automatic',
  EVERY_EXECUTION: 'Approve every run',
  ONE_TIME: 'One-time approval only',
  RECURRING: 'Recurring approval',
};

export const errorMessage = (err, fallback = 'Something went wrong.') => {
  const msg = err?.data?.message || err?.message || fallback;
  // Server messages start with the machine code ("SELF_APPROVAL_FORBIDDEN: ..."); show the human part.
  return String(msg).replace(/^[A-Z_]{4,}:\s*/, '');
};

// ---------------------------------------------------------------- badges -------------------------------------

const RISK = {
  LOW: { owner: 'bg-emerald-50 text-emerald-700 ring-emerald-200', developer: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30' },
  MEDIUM: { owner: 'bg-amber-50 text-amber-700 ring-amber-200', developer: 'bg-amber-500/10 text-amber-300 ring-amber-500/30' },
  HIGH: { owner: 'bg-orange-50 text-orange-700 ring-orange-200', developer: 'bg-orange-500/10 text-orange-300 ring-orange-500/30' },
  CRITICAL: { owner: 'bg-rose-50 text-rose-700 ring-rose-200', developer: 'bg-rose-500/15 text-rose-300 ring-rose-500/40' },
};

const STATUS = {
  good: { owner: 'bg-[#85C041]/15 text-[#4E7A1E] ring-[#85C041]/40', developer: 'bg-[#85C041]/15 text-[#A6D86A] ring-[#85C041]/40' },
  bad: { owner: 'bg-rose-50 text-rose-700 ring-rose-200', developer: 'bg-rose-500/15 text-rose-300 ring-rose-500/40' },
  warn: { owner: 'bg-amber-50 text-amber-700 ring-amber-200', developer: 'bg-amber-500/10 text-amber-300 ring-amber-500/30' },
  info: { owner: 'bg-[#753C8D]/10 text-[#753C8D] ring-[#753C8D]/30', developer: 'bg-[#753C8D]/25 text-purple-200 ring-[#753C8D]/50' },
  neutral: { owner: 'bg-slate-100 text-slate-600 ring-slate-200', developer: 'bg-slate-800 text-slate-300 ring-slate-700' },
};

const STATUS_TONE = {
  SUCCESS: 'good', ACTIVE: 'good', APPROVED: 'info', HEALTHY: 'good', RUNNING: 'info',
  JOB_ENABLED: 'good', JOB_RESUMED: 'good', EMERGENCY_RESUME: 'good', EMERGENCY_RESUME_NON_CRITICAL: 'good', EMERGENCY_RECOVERY: 'good',
  FAILED: 'bad', REJECTED: 'bad', TIMED_OUT: 'bad', DEGRADED: 'bad',
  EMERGENCY_HALT: 'bad', EMERGENCY_CANCEL_PENDING: 'bad', EMERGENCY_STOP_RUNNING: 'bad',
  PENDING_APPROVAL: 'warn', INFO_REQUESTED: 'warn', PAUSED: 'warn', WAITING: 'warn', SKIPPED: 'warn',
  JOB_PAUSED: 'warn', JOB_DISABLED: 'warn', SCHEDULE_UPDATED: 'info', SCHEDULE_RESET: 'info', STOP_REQUESTED: 'warn', EMERGENCY_PAUSE_NON_CRITICAL: 'warn', CONFIG_UPDATED: 'info',
  EXPIRED: 'neutral', CANCELLED: 'neutral', INVALIDATED: 'neutral', NEVER_RUN: 'neutral', IDLE: 'neutral',
  INFRASTRUCTURE: 'neutral', DISCOVERED: 'warn', ORPHANED: 'neutral', NOT_TRACKED: 'neutral', DISABLED: 'neutral',
};

const STATUS_TEXT = {
  PENDING_APPROVAL: 'Pending approval',
  INFO_REQUESTED: 'Info requested',
  TIMED_OUT: 'Timed out',
  NEVER_RUN: 'Never run',
  NOT_TRACKED: 'Not tracked',
  JOB_PAUSED: 'Paused',
  JOB_RESUMED: 'Resumed',
  JOB_ENABLED: 'Enabled',
  JOB_DISABLED: 'Disabled',
  CONFIG_UPDATED: 'Config updated',
  SCHEDULE_UPDATED: 'Schedule changed',
  SCHEDULE_RESET: 'Default schedule restored',
  STOP_REQUESTED: 'Stop requested',
};

const pill = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset whitespace-nowrap';

export function RiskBadge({ risk }) {
  const t = useTheme();
  if (!risk) return null;
  const cls = (RISK[risk] || RISK.MEDIUM)[t.variant];
  return <span className={`${pill} ${cls}`}>{risk.charAt(0) + risk.slice(1).toLowerCase()} risk</span>;
}

export function StatusBadge({ status }) {
  const t = useTheme();
  if (!status) return null;
  const tone = STATUS_TONE[status] || 'neutral';
  const label = STATUS_TEXT[status] || status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, ' ');
  return <span className={`${pill} ${STATUS[tone][t.variant]}`}>{label}</span>;
}

export function Tag({ tone = 'neutral', children, title }) {
  const t = useTheme();
  return (
    <span title={title} className={`${pill} ${STATUS[tone][t.variant]}`}>
      {children}
    </span>
  );
}

// ---------------------------------------------------------------- layout -------------------------------------

export function Button({ kind = 'secondary', className = '', children, ...props }) {
  const t = useTheme();
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#753C8D]/60 ${t[kind]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Card({ className = '', children, ...props }) {
  const t = useTheme();
  return (
    <div {...props} className={`${t.card} ${className}`}>
      {children}
    </div>
  );
}

export function Stat({ label, value, hint, icon: Icon, tone, onClick }) {
  const t = useTheme();
  const toneCls =
    tone === 'good' ? 'text-[#85C041]' : tone === 'bad' ? 'text-rose-500' : tone === 'warn' ? 'text-amber-500' : t.title;
  const inner = (
    <>
      <div className={`flex items-center justify-between text-xs font-bold ${t.muted}`}>
        <span>{label}</span>
        {Icon ? <Icon className="w-4 h-4" aria-hidden="true" /> : null}
      </div>
      <div className={`mt-2 text-2xl font-black ${toneCls}`}>{value ?? '—'}</div>
      {hint ? <div className={`mt-1 text-[11px] ${t.faint}`}>{hint}</div> : null}
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${t.card} p-4 text-left w-full transition ${t.rowHover} cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#753C8D]/60`}
      >
        {inner}
      </button>
    );
  }
  return (
    <Card className="p-4">
      {inner}
    </Card>
  );
}

export function Section({ title, description, actions, children }) {
  const t = useTheme();
  return (
    <div className="space-y-3 app-widget" role="region" aria-label={title}>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <div className={`text-sm font-black ${t.title}`}>{title}</div>
          {description ? <div className={`text-xs ${t.muted} mt-0.5`}>{description}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

export function Field({ label, hint, children, htmlFor }) {
  const t = useTheme();
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className={`block text-xs font-bold ${t.text}`}>
        {label}
      </label>
      {children}
      {hint ? <p className={`text-[11px] ${t.faint}`}>{hint}</p> : null}
    </div>
  );
}

export function Notice({ tone = 'info', children }) {
  const t = useTheme();
  return <div className={`rounded-xl px-3 py-2 text-xs ring-1 ring-inset ${STATUS[tone][t.variant]}`}>{children}</div>;
}

export function EmptyState({ children }) {
  const t = useTheme();
  return <div className={`${t.inset} p-6 text-center text-xs ${t.muted}`}>{children}</div>;
}

/** Accessible modal: focus moves inside, Escape closes, the backdrop closes unless busy. */
export function Modal({ title, onClose, children, footer, busy, wide }) {
  const t = useTheme();
  const ref = useRef(null);
  useEffect(() => {
    const first = ref.current?.querySelector('textarea, input, select, button');
    first?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);
  return (
    <div className={`fixed inset-0 z-[70] flex items-center justify-center p-4 ${t.overlay}`} onMouseDown={() => !busy && onClose?.()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`${t.card} w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} max-h-[90vh] overflow-y-auto shadow-2xl`}
      >
        <div className={`flex items-center justify-between gap-3 border-b ${t.border} px-5 py-3`}>
          <h3 className={`text-sm font-black ${t.title}`}>{title}</h3>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className={`${t.muted} hover:opacity-80 cursor-pointer`}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-4 space-y-4">{children}</div>
        {footer ? <div className={`flex flex-wrap justify-end gap-2 border-t ${t.border} px-5 py-3`}>{footer}</div> : null}
      </div>
    </div>
  );
}

/** Right-hand drawer for job and request details. */
export function Drawer({ title, subtitle, onClose, children }) {
  const t = useTheme();
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className={`fixed inset-0 z-[60] flex justify-end ${t.overlay}`} onMouseDown={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`${t.drawer} h-full w-full max-w-2xl overflow-y-auto shadow-2xl`}
      >
        <div className={`sticky top-0 z-10 flex items-start justify-between gap-3 border-b ${t.border} px-5 py-4 ${t.variant === 'owner' ? 'bg-white' : 'bg-slate-950'}`}>
          <div>
            <h3 className={`text-base font-black ${t.title}`}>{title}</h3>
            {subtitle ? <div className={`mt-1 text-xs ${t.muted}`}>{subtitle}</div> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close details" className={`${t.muted} hover:opacity-80 cursor-pointer`}>
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-6">{children}</div>
      </aside>
    </div>
  );
}
