import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';

export default function ProductionWriteConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  method,
  fullUrl,
  organizationName = 'Active Organization',
  isDark = true,
}) {
  const [understood, setUnderstood] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = () => {
    onConfirm?.();
    setUnderstood(false);
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className={`w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden border ${
        isDark ? 'bg-slate-900 border-rose-600/40' : 'bg-white border-rose-300'
      }`}>
        {/* Header */}
        <div className={`px-5 py-4 border-b flex items-center justify-between ${
          isDark ? 'bg-rose-950/40 border-rose-800/50' : 'bg-rose-50 border-rose-200'
        }`}>
          <div className="flex items-center gap-2.5 text-rose-600 font-bold text-sm">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
            <span>Confirm Production Write Operation</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1 rounded-lg transition ${
              isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className={`p-5 space-y-4 text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
          <div className={`p-3 rounded-xl border flex items-start gap-2.5 ${
            isDark ? 'bg-rose-950/30 border-rose-800/40 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}>
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong className={`block font-semibold mb-0.5 ${isDark ? 'text-white' : 'text-rose-950'}`}>High-Impact Mutation Notice</strong>
              You are about to execute a mutating <span className="font-mono font-bold text-rose-600">{method}</span> request directly against the live <span className="font-bold text-rose-600">PRODUCTION</span> database.
              This will permanently modify or delete live enterprise data.
            </div>
          </div>

          {/* Target Metadata Summary */}
          <div className={`rounded-xl border p-3 space-y-2 font-mono text-[11px] ${
            isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Method:</span>
              <span className={`font-black px-1.5 py-0.5 rounded border ${
                isDark ? 'bg-rose-950 text-rose-400 border-rose-800/50' : 'bg-rose-100 text-rose-700 border-rose-200'
              }`}>
                {method}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Environment:</span>
              <span className="text-rose-600 font-bold">PRODUCTION</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Organization:</span>
              <span className={isDark ? 'text-slate-200' : 'text-slate-800 font-bold'}>{organizationName}</span>
            </div>
            <div className={`pt-1 border-t ${isDark ? 'border-slate-800/60' : 'border-slate-200'}`}>
              <span className="text-slate-500 block mb-1">Target Endpoint:</span>
              <span className="text-emerald-500 font-bold break-all select-all">{fullUrl}</span>
            </div>
          </div>

          {/* Acknowledgement Checkbox */}
          <label className={`flex items-center gap-2.5 cursor-pointer p-2 rounded-lg transition select-none ${
            isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-100'
          }`}>
            <input
              type="checkbox"
              checked={understood}
              onChange={(e) => setUnderstood(e.target.checked)}
              className="w-4 h-4 rounded border-slate-400 bg-slate-100 text-rose-600 focus:ring-rose-500"
            />
            <span className={`text-xs font-medium ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              I have verified the payload and accept responsibility for modifying production records.
            </span>
          </label>
        </div>

        {/* Footer Actions */}
        <div className={`px-5 py-3.5 border-t flex items-center justify-end gap-2.5 ${
          isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-xl font-semibold text-xs transition ${
              isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
            }`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!understood}
            onClick={handleConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:hover:bg-rose-600 text-white font-bold text-xs transition shadow-sm cursor-pointer disabled:cursor-not-allowed"
          >
            Confirm & Execute Write
          </button>
        </div>
      </div>
    </div>
  );
}
