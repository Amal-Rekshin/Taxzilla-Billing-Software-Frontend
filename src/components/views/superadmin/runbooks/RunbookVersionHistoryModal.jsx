import { ArrowLeftRight, History, RotateCcw, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { getCategoryLabel, getStatusMeta } from './runbookConstants';

export default function RunbookVersionHistoryModal({
  isOpen,
  runbook,
  versions,
  loading,
  canRestore,
  busyRestore,
  isDark = false,
  onClose,
  onRestoreVersion,
}) {
  const sorted = useMemo(
    () =>
      [...(Array.isArray(versions) ? versions : [])].sort(
        (a, b) => Number(b.versionNumber || 0) - Number(a.versionNumber || 0)
      ),
    [versions]
  );

  const [selectedLeft, setSelectedLeft] = useState(null);
  const [selectedRight, setSelectedRight] = useState(null);

  if (!isOpen || !runbook) return null;

  const leftVersion =
    sorted.find((v) => v.versionNumber === selectedLeft) || sorted[0] || null;
  const rightVersion =
    sorted.find((v) => v.versionNumber === selectedRight) || sorted[1] || null;

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs p-4 overflow-y-auto ${isDark ? 'bg-slate-950/70' : 'bg-slate-900/45'}`}>
      <div
        className={`rounded-2xl border shadow-xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`px-6 py-4 border-b flex items-center justify-between ${
            isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <History className={`w-5 h-5 ${isDark ? 'text-purple-400' : 'text-[#753C8D]'}`} />
            <div>
              <h2 className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Version History &amp; Comparison — {runbook.referenceId || runbook.slug}
              </h2>
              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{runbook.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg cursor-pointer ${
              isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {loading ? (
            <div className={`py-12 text-center text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
              Loading preserved versions...
            </div>
          ) : sorted.length === 0 ? (
            <div className={`py-10 text-center text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
              Only the active version (v{runbook.versionNumber || 1}) exists so far. Future edits and status updates will preserve snapshots here.
            </div>
          ) : (
            <>
              {/* Preserved Versions Table */}
              <div className={`overflow-x-auto rounded-xl border ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      className={`border-b ${
                        isDark ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <th className="py-2.5 px-3 font-bold">Version</th>
                      <th className="py-2.5 px-3 font-bold">Previous</th>
                      <th className="py-2.5 px-3 font-bold">Status</th>
                      <th className="py-2.5 px-3 font-bold">Updated By</th>
                      <th className="py-2.5 px-3 font-bold">Updated Date</th>
                      <th className="py-2.5 px-3 font-bold">Change Summary</th>
                      <th className="py-2.5 px-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                    {sorted.map((ver) => {
                      const st = getStatusMeta(ver.status, isDark);
                      const isCurrent = Number(ver.versionNumber) === Number(runbook.versionNumber);
                      return (
                        <tr key={ver.id || ver.versionNumber} className={isDark ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50/70'}>
                          <td className={`py-2.5 px-3 font-mono font-bold ${isDark ? 'text-purple-300' : 'text-[#753C8D]'}`}>
                            v{ver.versionNumber}{' '}
                            {isCurrent && (
                              <span
                                className={`ml-1 text-[10px] font-sans font-bold px-1.5 py-0.5 rounded ${
                                  isDark ? 'text-emerald-300 bg-emerald-500/15' : 'text-emerald-700 bg-emerald-50'
                                }`}
                              >
                                Current
                              </span>
                            )}
                          </td>
                          <td className={`py-2.5 px-3 font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {ver.previousVersion ? `v${ver.previousVersion}` : 'Initial'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badgeClass}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className={`py-2.5 px-3 ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                            {ver.updatedByName || 'Platform Administrator'}
                          </td>
                          <td className={`py-2.5 px-3 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {ver.updatedAt ? new Date(ver.updatedAt).toLocaleString() : '-'}
                          </td>
                          <td className={`py-2.5 px-3 ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                            {ver.changeSummary || 'Updated procedure'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedLeft(ver.versionNumber)}
                                className={`px-2 py-1 rounded border text-[10px] font-bold cursor-pointer ${
                                  isDark
                                    ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                                    : 'border-slate-200 hover:bg-slate-100 text-slate-700'
                                }`}
                              >
                                Left
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedRight(ver.versionNumber)}
                                className={`px-2 py-1 rounded border text-[10px] font-bold cursor-pointer ${
                                  isDark
                                    ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                                    : 'border-slate-200 hover:bg-slate-100 text-slate-700'
                                }`}
                              >
                                Right
                              </button>
                              {canRestore && !isCurrent && (
                                <button
                                  type="button"
                                  disabled={busyRestore}
                                  onClick={() => onRestoreVersion?.(runbook.slug, ver.versionNumber)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[10px] font-bold cursor-pointer disabled:opacity-50 ${
                                    isDark
                                      ? 'bg-[#753C8D]/25 hover:bg-[#753C8D]/40 text-purple-200 border-[#753C8D]/50'
                                      : 'bg-purple-50 hover:bg-purple-100 text-[#753C8D] border-purple-200'
                                  }`}
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Restore
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Side-by-Side Version Comparison */}
              {leftVersion && (
                <div className="space-y-2.5">
                  <div className={`flex items-center gap-2 text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                    <ArrowLeftRight className={`w-4 h-4 ${isDark ? 'text-purple-400' : 'text-[#753C8D]'}`} />
                    <span>Side-by-Side Version Comparison</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[
                      { slot: 'Selected Version A', ver: leftVersion },
                      { slot: 'Selected Version B', ver: rightVersion },
                    ].map(({ slot, ver }) => (
                      <div
                        key={slot}
                        className={`rounded-xl border p-4 space-y-2 ${
                          isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        {ver ? (
                          <>
                            <div
                              className={`flex items-center justify-between border-b pb-2 ${
                                isDark ? 'border-slate-800' : 'border-slate-200'
                              }`}
                            >
                              <span className={`text-xs font-black ${isDark ? 'text-purple-300' : 'text-[#753C8D]'}`}>
                                v{ver.versionNumber} — {ver.title}
                              </span>
                              <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                {getCategoryLabel(ver.category)}
                              </span>
                            </div>
                            <pre
                              className={`whitespace-pre-wrap font-sans text-xs leading-relaxed max-h-60 overflow-y-auto ${
                                isDark ? 'text-slate-300' : 'text-slate-700'
                              }`}
                            >
                              {ver.bodyMarkdown}
                            </pre>
                          </>
                        ) : (
                          <div className={`text-xs py-8 text-center ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                            Select another version row (&quot;Right&quot;) to compare differences.
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
