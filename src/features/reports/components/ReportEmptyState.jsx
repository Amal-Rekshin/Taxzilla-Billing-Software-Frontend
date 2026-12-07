import { AlertTriangle, FileQuestion, Inbox, Lock } from 'lucide-react';

const VARIANTS = {
  empty: { icon: Inbox, box: 'bg-slate-50 text-slate-400 border-slate-200' },
  error: { icon: AlertTriangle, box: 'bg-rose-50 text-rose-500 border-rose-100' },
  denied: { icon: Lock, box: 'bg-amber-50 text-amber-600 border-amber-100' },
  notFound: { icon: FileQuestion, box: 'bg-slate-50 text-slate-400 border-slate-200' },
};

/** Empty, error, access-denied and not-found states. `action` is an optional button/link node. */
export default function ReportEmptyState({ variant = 'empty', title, message, action, compact = false }) {
  const v = VARIANTS[variant] || VARIANTS.empty;
  const Icon = v.icon;
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex flex-col items-center justify-center text-center px-6 ${compact ? 'py-8' : 'py-14'}`}
    >
      <div className={`w-12 h-12 rounded-xl border flex items-center justify-center ${v.box}`} aria-hidden="true">
        <Icon className="w-6 h-6" />
      </div>
      <h2 className="mt-3 text-sm font-semibold text-slate-800">{title}</h2>
      {message && <p className="mt-1 max-w-md text-[13px] text-slate-500 leading-relaxed">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
