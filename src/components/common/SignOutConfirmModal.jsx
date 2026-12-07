import { LogOut, X } from 'lucide-react';
import { useEffect } from 'react';

/**
 * Global Sign Out Confirmation Modal
 * Displays a confirmation popup before logging out of any panel in Taxzilla.
 */
export default function SignOutConfirmModal({
  isOpen,
  onConfirm,
  onCancel,
  isLoggingOut = false,
}) {
  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isLoggingOut) {
        onCancel?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel, isLoggingOut]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="signout-modal-title"
      data-testid="signout-confirm-modal"
      data-taxzilla-allow-readonly="true"
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      {/* Backdrop click to dismiss */}
      <div
        className="fixed inset-0"
        data-testid="signout-modal-backdrop"
        onClick={() => {
          if (!isLoggingOut) onCancel?.();
        }}
      />

      {/* Dialog Card */}
      <div className="relative w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 space-y-5">
        <button
          type="button"
          onClick={onCancel}
          disabled={isLoggingOut}
          data-testid="signout-modal-close"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
          aria-label="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shrink-0 shadow-xs">
            <LogOut className="w-6 h-6 stroke-[2.2]" />
          </div>
          <div className="space-y-1.5 pr-4">
            <h2 id="signout-modal-title" className="text-base font-bold text-slate-900 tracking-tight flex items-baseline gap-2">
              <span>Log out?</span>
              <span className="text-xs text-slate-400 font-normal">Sign Out Confirmation</span>
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed font-medium">
              Are you sure you want to sign out / log out of your account? Any unsaved changes in open forms will be lost.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoggingOut}
            data-testid="signout-modal-cancel-btn"
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoggingOut}
            data-testid="signout-modal-confirm-btn"
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer flex items-center gap-2 shadow-xs disabled:opacity-60"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isLoggingOut ? 'Logging out...' : 'Log out (Yes, Sign Out)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
