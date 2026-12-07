import { useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

const TOAST_ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const TOAST_STYLES = {
  success: {
    border: 'border-l-4 border-emerald-500',
    iconColor: 'text-emerald-600',
    titleColor: 'text-emerald-950',
    badge: 'bg-emerald-50 text-emerald-700',
  },
  error: {
    border: 'border-l-4 border-rose-500',
    iconColor: 'text-rose-600',
    titleColor: 'text-rose-950',
    badge: 'bg-rose-50 text-rose-700',
  },
  warning: {
    border: 'border-l-4 border-amber-500',
    iconColor: 'text-amber-600',
    titleColor: 'text-amber-950',
    badge: 'bg-amber-50 text-amber-700',
  },
  info: {
    border: 'border-l-4 border-sky-500',
    iconColor: 'text-sky-600',
    titleColor: 'text-sky-950',
    badge: 'bg-sky-50 text-sky-700',
  },
};

export default function AppToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      role="region"
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-5 right-5 z-[10000] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none p-2 sm:p-0"
    >
      {toasts.map((toast) => {
        const type = toast.type || 'info';
        const Icon = TOAST_ICONS[type] || Info;
        const style = TOAST_STYLES[type] || TOAST_STYLES.info;

        return (
          <div
            key={toast.id}
            role="alert"
            className={`pointer-events-auto flex items-start gap-3 p-3.5 bg-white rounded-xl shadow-xl border border-slate-200/90 ${style.border} transition-all transform animate-in slide-in-from-bottom-3 duration-200`}
          >
            <div className={`shrink-0 mt-0.5 ${style.iconColor}`}>
              <Icon className="w-5 h-5 stroke-[2.2]" />
            </div>

            <div className="flex-1 min-w-0 pr-1">
              {toast.title && (
                <h4 className={`text-xs font-bold ${style.titleColor} mb-0.5 tracking-tight`}>
                  {toast.title}
                </h4>
              )}
              <p className="text-xs text-slate-700 leading-snug font-medium break-words">
                {toast.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
