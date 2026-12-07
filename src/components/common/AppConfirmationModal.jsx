import { useEffect } from 'react';
import { AlertTriangle, AlertCircle, HelpCircle, X } from 'lucide-react';

const VARIANT_CONFIGS = {
  danger: {
    icon: AlertTriangle,
    iconWrapper: 'bg-rose-50 border-rose-100 text-rose-600',
    confirmButton: 'bg-rose-600 hover:bg-rose-700 text-white',
  },
  warning: {
    icon: AlertCircle,
    iconWrapper: 'bg-amber-50 border-amber-100 text-amber-600',
    confirmButton: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  primary: {
    icon: HelpCircle,
    iconWrapper: 'bg-[#753C8D]/10 border-[#753C8D]/20 text-[#753C8D]',
    confirmButton: 'bg-[#753C8D] hover:bg-[#602e75] text-white',
  },
};

export default function AppConfirmationModal({
  isOpen,
  title = 'Are you sure?',
  description = 'Please confirm this action to proceed.',
  details = [],
  notice = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  isLoading = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isLoading) {
        onCancel?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  const currentVariant = VARIANT_CONFIGS[variant] || VARIANT_CONFIGS.danger;
  const Icon = currentVariant.icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmation-modal-title"
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[10001] flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0"
        onClick={() => {
          if (!isLoading) onCancel?.();
        }}
      />

      {/* Dialog Body */}
      <div className="relative w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 space-y-5">
        <button
          type="button"
          onClick={onCancel}
          disabled={isLoading}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
          aria-label="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-4">
          <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 shadow-xs ${currentVariant.iconWrapper}`}>
            <Icon className="w-6 h-6 stroke-[2.2]" />
          </div>
          <div className="space-y-1.5 pr-4">
            <h2 id="confirmation-modal-title" className="text-base font-bold text-slate-900 tracking-tight">
              {title}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              {description}
            </p>
          </div>
        </div>

        {details?.length > 0 && (
          <dl className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 space-y-1.5 text-xs">
            {details.map((d) => (
              <div key={d.label} className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-slate-500 font-medium">{d.label}</dt>
                <dd className="min-w-0 break-words text-right font-semibold text-slate-900">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {notice && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium leading-relaxed text-amber-900">
            {notice}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-2 shadow-xs disabled:opacity-60 ${currentVariant.confirmButton}`}
          >
            {isLoading ? 'Processing...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
