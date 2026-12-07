import { AlertCircle, AlertTriangle, CheckCircle2, RotateCcw, Save, X } from 'lucide-react';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const secondary = (isDev) => `px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 ${
  isDev ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200' : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
}`;
const primary = 'px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors shadow-xs inline-flex items-center gap-1.5';

/** Shown only while there are unsaved changes; sticks to the top of the page. */
export function PendingChangesBar({ isDev, count, templateCount, saving, blocked, onSave, onDiscard }) {
  if (count === 0) return null;
  return (
    <div
      role="status"
      data-testid="pending-changes-bar"
      className={`sticky top-0 z-30 p-3 rounded-2xl border shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        isDev ? 'bg-slate-900 border-amber-500/40 text-slate-100' : 'bg-amber-50 border-amber-200 text-slate-900'
      }`}
    >
      <div className="text-xs font-semibold flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
        <span>{plural(count, 'unsaved change')} in {plural(templateCount, 'template')}</span>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onDiscard} disabled={saving} className={secondary(isDev)}>
          <RotateCcw className="w-3.5 h-3.5" /> Discard Changes
        </button>
        <button type="button" onClick={onSave} disabled={saving || blocked} className={primary}>
          <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}

/** Someone else saved a template this user is still editing. */
export function ConflictNotice({ isDev, names, deletedCount, onKeep, onDiscard }) {
  if (names.length === 0 && deletedCount === 0) return null;
  return (
    <div
      role="alert"
      data-testid="permission-conflict"
      className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        isDev ? 'bg-amber-950/60 border-amber-500/40 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
      }`}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
        <span>
          {names.length > 0 && <>Someone else changed <strong>{names.join(', ')}</strong>. The latest version is shown with your unsaved changes on top. </>}
          {deletedCount > 0 && <>{plural(deletedCount, 'template')} you edited no longer exist{deletedCount === 1 ? 's' : ''}. </>}
          Nothing has been saved.
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button type="button" onClick={onDiscard} className={secondary(isDev)}>Discard My Changes</button>
        <button type="button" onClick={onKeep} className={primary}>Keep My Changes</button>
      </div>
    </div>
  );
}

export function Notices({ isDev, feedback, error, onClearFeedback, onClearError }) {
  return (
    <>
      {feedback && (
        <div role="status" className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 animate-in fade-in duration-200 ${
          isDev ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button type="button" aria-label="Dismiss message" onClick={onClearFeedback} className="text-emerald-500 hover:text-emerald-400 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 animate-in fade-in duration-200 ${
          isDev ? 'bg-rose-950/70 border-rose-500/40 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'
        }`}>
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" aria-label="Dismiss error" onClick={onClearError} className="text-rose-500 hover:text-rose-400 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
}

/** Save, discard or stay. */
export function UnsavedChangesDialog({ isDev, open, saving, canSave = true, saveLabel = 'Save Changes', message, onSave, onDiscard, onCancel }) {
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="unsaved-title" data-testid="unsaved-changes-dialog"
      className="fixed inset-0 z-[10001] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className={`rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 border ${
        isDev ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}>
        <h3 id="unsaved-title" className="text-base font-bold">You have unsaved changes</h3>
        <p className={`text-xs leading-normal ${isDev ? 'text-slate-300' : 'text-slate-600'}`}>{message}</p>
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button type="button" onClick={onCancel} disabled={saving} className={secondary(isDev)}>Cancel</button>
          <button type="button" onClick={onDiscard} disabled={saving} className={secondary(isDev)}>Discard</button>
          <button type="button" onClick={onSave} disabled={saving || !canSave} className={primary}>{saving ? 'Saving...' : saveLabel}</button>
        </div>
      </div>
    </div>
  );
}
