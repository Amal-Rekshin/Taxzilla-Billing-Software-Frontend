import { AlertCircle, CheckCircle2, RefreshCw, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import api from '../../../../services/api';

const INVALID_PREFIX_CHARS = /[*#@!&%$^+=\s]/;

export default function SequencesResetModal({
  open,
  onClose,
  financialYears = [],
  defaultFy,
  canManageSequences,
  onSaved,
}) {
  const [targetFyId, setTargetFyId] = useState(defaultFy?.id || financialYears[0]?.id || '');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [hasConflicts, setHasConflicts] = useState(false);

  useEffect(() => {
    if (open && (defaultFy?.id || financialYears[0]?.id)) {
      setTargetFyId((prev) => prev || defaultFy?.id || financialYears[0]?.id);
    }
  }, [open, defaultFy, financialYears]);

  useEffect(() => {
    if (!open || !targetFyId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setHasConflicts(false);
    api.financialYears
      .getSequences(targetFyId)
      .then((res) => {
        if (!cancelled) {
          setRows(Array.isArray(res) ? res : []);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Failed to load transaction numbering sequences');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, targetFyId]);

  if (!open) return null;

  const targetFy = financialYears.find((y) => String(y.id) === String(targetFyId)) || defaultFy;
  const isLockedFy = Boolean(targetFy?.status === 'CLOSED' || targetFy?.status === 'ARCHIVED');

  const computeLocalPreview = (row) => {
    const pfx = (row.prefix || '').trim();
    const start = Math.max(1, Number(row.startingNumber) || 1);
    const pad = Math.min(8, Math.max(1, Number(row.paddingLength) || 4));
    return `${pfx}${String(start).padStart(pad, '0')}`;
  };

  const updateRow = (idx, patch) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch, hasConflict: false, conflictMessage: null } : r)));
  };

  const handleResetAllToOne = () => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        startingNumber: 1,
        resetOnNewFy: true,
        hasConflict: false,
        conflictMessage: null,
      }))
    );
  };

  const validateClientSide = () => {
    for (const r of rows) {
      const pfx = (r.prefix || '').trim();
      if (!pfx) return `${r.docLabel}: Prefix is required`;
      if (pfx.startsWith('0')) return `${r.docLabel}: Prefix "${pfx}" cannot start with 0`;
      if (INVALID_PREFIX_CHARS.test(pfx)) return `${r.docLabel}: Prefix "${pfx}" cannot contain special characters (*, #, @, !, &, %)`;
      if (!Number.isFinite(Number(r.startingNumber)) || Number(r.startingNumber) < 1) {
        return `${r.docLabel}: Starting sequence must be >= 1`;
      }
      const pad = Number(r.paddingLength);
      if (!Number.isFinite(pad) || pad < 1 || pad > 8) {
        return `${r.docLabel}: Padding must be between 1 and 8`;
      }
    }
    return null;
  };

  const runPreviewOrSave = async (previewOnly) => {
    setError('');
    const clientErr = validateClientSide();
    if (clientErr) {
      setError(clientErr);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        previewOnly,
        sequences: rows.map((r) => ({
          docType: r.docType,
          prefix: (r.prefix || '').trim(),
          startingNumber: Math.max(1, Number(r.startingNumber) || 1),
          paddingLength: Math.min(8, Math.max(1, Number(r.paddingLength) || 4)),
          resetOnNewFy: Boolean(r.resetOnNewFy),
          active: r.active !== false,
        })),
      };
      const res = await api.financialYears.updateSequences(targetFyId, payload);
      if (Array.isArray(res?.sequences)) {
        setRows(res.sequences);
      }
      setHasConflicts(Boolean(res?.hasConflicts));
      if (!previewOnly && res?.saved) {
        onSaved?.(`Transaction prefixes & sequences updated cleanly for ${targetFy?.label || ''}`);
        onClose();
      }
    } catch (err) {
      setError(err?.message || 'Sequence conflict or validation failure');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">Restart Transaction Numbers & Prefixes</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Previous Financial Year document numbers remain untouched. Configure prefixes, starting sequence, and zero-padding for the selected Financial Year.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <label className="font-bold text-slate-700">Target Financial Year:</label>
            <select
              value={targetFyId}
              onChange={(e) => setTargetFyId(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-800 bg-slate-50"
            >
              {financialYears.map((fy) => (
                <option key={fy.id} value={fy.id}>
                  {fy.label} ({fy.status})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetAllToOne}
              disabled={isLockedFy || saving}
              className="px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50 text-[#753c8d] font-bold hover:bg-purple-100 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset All Start Numbers to 1
            </button>
            <button
              type="button"
              onClick={() => runPreviewOrSave(true)}
              disabled={loading || saving}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
            >
              Validate & Preview Conflicts
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {hasConflicts && !error && (
          <div className="mx-5 mt-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>One or more rows conflict with existing numbers in {targetFy?.label}. Update the prefix or starting sequence before saving.</span>
          </div>
        )}

        {isLockedFy && (
          <div className="mx-5 mt-3 p-3 rounded-lg bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold">
            {targetFy?.label} is {targetFy?.status}. Numbering sequences for closed years are locked to preserve historical integrity. Select an active or upcoming Financial Year (e.g. next FY) to configure resets.
          </div>
        )}

        <div className="flex-1 overflow-auto p-5">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading document numbering sequences...</div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                    <th className="py-2.5 px-3">Transaction Type</th>
                    <th className="py-2.5 px-3">Prefix</th>
                    <th className="py-2.5 px-3">Start #</th>
                    <th className="py-2.5 px-3">Padding</th>
                    <th className="py-2.5 px-3">Previous FY Last</th>
                    <th className="py-2.5 px-3">New FY Live Preview</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row, idx) => {
                    const preview = computeLocalPreview(row);
                    return (
                      <tr key={row.docType} className={row.hasConflict ? 'bg-rose-50/60' : 'hover:bg-slate-50/70'}>
                        <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">
                          {row.docLabel}
                          <div className="text-[10px] font-mono text-slate-400">{row.docType}</div>
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            disabled={isLockedFy}
                            value={row.prefix || ''}
                            onChange={(e) => updateRow(idx, { prefix: e.target.value })}
                            className="w-28 px-2 py-1 border border-slate-300 rounded font-mono font-bold text-slate-800 disabled:bg-slate-100"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min={1}
                            disabled={isLockedFy}
                            value={row.startingNumber ?? 1}
                            onChange={(e) => updateRow(idx, { startingNumber: Number(e.target.value) })}
                            className="w-20 px-2 py-1 border border-slate-300 rounded font-mono text-slate-800 disabled:bg-slate-100"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <select
                            disabled={isLockedFy}
                            value={row.paddingLength ?? 4}
                            onChange={(e) => updateRow(idx, { paddingLength: Number(e.target.value) })}
                            className="px-2 py-1 border border-slate-300 rounded font-mono text-slate-800 bg-white disabled:bg-slate-100"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                              <option key={n} value={n}>
                                {n} digits
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-500">
                          {row.previousFyLastNumber || 'None'}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-[#753c8d]">
                          {preview}
                        </td>
                        <td className="py-2 px-3">
                          {row.hasConflict ? (
                            <span className="text-[11px] font-bold text-rose-700">{row.conflictMessage || 'Conflict'}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            Example: Previous FY <code className="font-mono font-bold text-slate-700">INV000125</code> → New FY{' '}
            <code className="font-mono font-bold text-[#753c8d]">INV000001</code>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold text-xs hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isLockedFy || saving || !canManageSequences}
              onClick={() => runPreviewOrSave(false)}
              className="px-5 py-2 rounded-lg bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Validating & Saving...' : 'Validate & Save Sequences'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
