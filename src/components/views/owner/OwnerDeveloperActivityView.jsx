import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Eye,
  FileText,
  Globe,
  Info,
  Terminal,
  User,
  X
} from 'lucide-react';
import { useEffect, useState } from 'react';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerDeveloperActivityView() {
  const [filterType, setFilterType] = useState('ALL');
  const [selectedLog, setSelectedLog] = useState(null);
  const [copiedField, setCopiedField] = useState(null);

  // Close modal on ESC key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedLog(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const copyToClipboard = (text, fieldName) => {
    if (!text) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(String(text));
    }
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const { data: activityData, isLoading, refetch } = useQuery({
    queryKey: ['owner', 'developer-activity'],
    queryFn: async () => {
      try {
        if (api.owner?.developerActivity) {
          return await api.owner.developerActivity(100);
        }
        return await api.owner.oversight.developerActivity(100);
      } catch (err) {
        console.warn('Failed to load developer activity:', err);
        return [];
      }
    },
  });

  const rawEntries = Array.isArray(activityData) ? activityData : activityData?.items || activityData?.content || [];

  const filteredEntries = rawEntries.filter((e) => {
    if (filterType === 'VIEW_AS') {
      return (e.action && e.action.includes('VIEW_AS')) || (e.eventType && e.eventType.includes('VIEW_AS'));
    }
    if (filterType === 'RESTORE') {
      return (e.action && e.action.includes('RESTORE')) || (e.eventType && e.eventType.includes('RESTORE'));
    }
    if (filterType === 'HIGH_IMPACT') {
      const act = (e.action || e.eventType || '').toUpperCase();
      return act.includes('VIEW_AS') || act.includes('RESTORE') || act.includes('EMERGENCY') || act.includes('LOCK');
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <PageSectionHeader
        icon={Terminal}
        title="Developer Activity Timeline"
        description="Audited Level 1 Developer actions: logins, View-As sessions, database restores, emergency controls, feature flags, and IP allowlist modifications. Click any entry to inspect full log details and payload."
        actions={<>
          <button
            type="button"
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              filterType === 'ALL' ? 'bg-[#753C8D] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Actions
          </button>
          <button
            type="button"
            onClick={() => setFilterType('VIEW_AS')}
            className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer flex items-center gap-1 ${
              filterType === 'VIEW_AS' ? 'bg-[#753C8D] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5" /> View-As
          </button>
          <button
            type="button"
            onClick={() => setFilterType('RESTORE')}
            className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer flex items-center gap-1 ${
              filterType === 'RESTORE' ? 'bg-[#753C8D] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" /> Restores
          </button>
          <button
            type="button"
            onClick={() => setFilterType('HIGH_IMPACT')}
            className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer flex items-center gap-1 ${
              filterType === 'HIGH_IMPACT' ? 'bg-[#753C8D] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" /> High Impact
          </button>
        </>}
      />

      {/* Timeline Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs table-fixed" data-testid="developer-activity-table">
            <colgroup>
              <col className="w-[24%]" />
              <col className="w-[18%]" />
              <col className="w-[36%]" />
              <col className="w-[10%]" />
              <col className="w-[12%]" />
            </colgroup>
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-bold text-slate-600">Event Type</th>
                <th className="px-4 py-3 font-bold text-slate-600">Developer</th>
                <th className="px-4 py-3 font-bold text-slate-600">Reason / Target</th>
                <th className="px-4 py-3 font-bold text-slate-600">Result</th>
                <th className="px-4 py-3 font-bold text-slate-600">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                    Loading Developer timeline...
                  </td>
                </tr>
              ) : filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                    No Developer actions recorded matching this filter.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((e) => {
                  const actionStr = (e.action || e.eventType || '').toUpperCase();
                  const isViewAs = actionStr.includes('VIEW_AS');
                  const isRestore = actionStr.includes('RESTORE');
                  const isHighlighted = Boolean(e.highlight || isViewAs || isRestore);

                  return (
                    <tr
                      key={e.id || `${e.action}-${e.time || e.createdAt}`}
                      onClick={() => setSelectedLog(e)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          setSelectedLog(e);
                        }
                      }}
                      title="Click to view full log details"
                      className={`group transition cursor-pointer ${
                        isHighlighted
                          ? 'bg-amber-50/80 hover:bg-amber-100/70 border-l-4 border-l-amber-500 font-medium'
                          : 'hover:bg-slate-50/90'
                      }`}
                    >
                      {/* Event Type */}
                      <td className="px-4 py-3 min-w-0">
                        <div className="flex items-center gap-2">
                          {isViewAs && <Eye className="w-4 h-4 text-[#753C8D] shrink-0" />}
                          {isRestore && <Database className="w-4 h-4 text-rose-600 shrink-0" />}
                          <div className="min-w-0 flex-1">
                            <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                              <span className="truncate">{e.action || e.eventType}</span>
                              {isHighlighted && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-black tracking-wider uppercase bg-amber-200 text-amber-900 shrink-0">
                                  {isViewAs ? 'View-As' : isRestore ? 'Restore' : 'High Impact'}
                                </span>
                              )}
                            </div>
                            {e.target && (
                              <div className="text-[10px] text-slate-500 font-normal truncate" title={e.target}>
                                Target: {e.target}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Developer */}
                      <td className="px-4 py-3 min-w-0">
                        <div className="font-semibold text-slate-800 truncate" title={e.developer || e.actorEmail || 'Developer'}>
                          {e.developer || e.actorEmail || 'Developer'}
                        </div>
                        {e.ip && <div className="text-[10px] font-mono text-slate-400 truncate">IP: {e.ip}</div>}
                      </td>

                      {/* Reason / Target with proper truncation & alignment */}
                      <td className="px-4 py-3 min-w-0 overflow-hidden">
                        <div
                          className="text-slate-700 font-mono text-[11px] truncate group-hover:text-[#753C8D] transition-colors"
                          title={e.reason || '—'}
                        >
                          {e.reason || '—'}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <span>Click to inspect details</span>
                          <ChevronRight className="w-3 h-3 text-[#753C8D]" />
                        </div>
                      </td>

                      {/* Result */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            (e.result || 'SUCCESS') === 'SUCCESS'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {e.result || 'SUCCESS'}
                        </span>
                      </td>

                      {/* Time */}
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap text-[11px]">
                        {e.time || e.createdAt
                          ? new Date(e.time || e.createdAt).toLocaleString()
                          : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Log Detail Modal */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setSelectedLog(null)}
          role="dialog"
          aria-modal="true"
          data-testid="log-detail-modal"
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(ev) => ev.stopPropagation()}
          >
            {/* Top Brand Accent Line */}
            <div className="h-1.5 w-full bg-theme-purple" />

            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-4 bg-slate-50/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center shrink-0">
                  <Terminal className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-black text-slate-900">
                      Developer Audit Log Details
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        (selectedLog.result || 'SUCCESS') === 'SUCCESS'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {selectedLog.result || 'SUCCESS'}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-500 mt-0.5">
                    Action: <span className="font-bold text-slate-700">{selectedLog.action || selectedLog.eventType}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition cursor-pointer"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700">
              {/* Structured Metadata Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Developer Info */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#753C8D]" /> Developer / Actor
                  </div>
                  <div className="font-semibold text-slate-900 break-all text-xs">
                    {selectedLog.developer || selectedLog.actorEmail || 'Developer'}
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-2">
                    <span>Role: <strong className="text-slate-700">{selectedLog.actorRole || 'DEVELOPER'}</strong> (Level {selectedLog.actorLevel ?? 1})</span>
                  </div>
                  {selectedLog.ip && (
                    <div className="text-[11px] font-mono text-slate-500 flex items-center justify-between">
                      <span>IP: {selectedLog.ip}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(selectedLog.ip, 'ip')}
                        className="text-[10px] text-[#753C8D] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        {copiedField === 'ip' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        {copiedField === 'ip' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Target & Scope */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#85C041]" /> Target & Scope
                  </div>
                  <div className="font-semibold text-slate-900 break-all text-xs font-mono">
                    {selectedLog.target || selectedLog.targetType || 'SYSTEM_GLOBAL'}
                  </div>
                  {selectedLog.targetId && (
                    <div className="text-[11px] text-slate-500 font-mono truncate" title={selectedLog.targetId}>
                      Target ID: {selectedLog.targetId}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    Organization: <strong className="text-slate-700">{selectedLog.organizationName || 'Taxzilla Platform'}</strong>
                  </div>
                </div>

                {/* Timestamp & Timing */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-500" /> Timestamp
                  </div>
                  <div className="font-semibold text-slate-900 text-xs">
                    {selectedLog.time || selectedLog.createdAt
                      ? new Date(selectedLog.time || selectedLog.createdAt).toLocaleString(undefined, {
                          dateStyle: 'full',
                          timeStyle: 'medium',
                        })
                      : '—'}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    ISO: {selectedLog.time || selectedLog.createdAt || '—'}
                  </div>
                </div>

                {/* System & Identity */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-amber-500" /> Log Trace ID
                  </div>
                  <div className="font-mono text-[11px] text-slate-800 break-all select-all">
                    {selectedLog.id || 'N/A'}
                  </div>
                  {selectedLog.userAgent && (
                    <div className="text-[10px] text-slate-400 truncate" title={selectedLog.userAgent}>
                      Client: {selectedLog.userAgent}
                    </div>
                  )}
                </div>
              </div>

              {/* Full Reason / Error Stack / SQL Log Console */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#753C8D]" /> Full Reason / Error Stack / SQL Execution
                  </label>
                  <button type="button" onClick={() => copyToClipboard(selectedLog.reason || '—', 'reason')} className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer" >
                    {copiedField === 'reason' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy Reason</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="bg-slate-950 text-slate-200 font-mono text-[11px] p-4 rounded-xl border border-slate-800 break-all whitespace-pre-wrap select-text leading-relaxed max-h-64 overflow-y-auto shadow-inner">
                  {selectedLog.reason || (
                    <span className="text-slate-500 italic">No additional reason or description recorded for this entry.</span>
                  )}
                </div>
              </div>

              {/* Metadata JSON if available */}
              {selectedLog.metadata && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-[#85C041]" /> Extended Metadata
                    </label>
                    <button type="button" onClick={() => copyToClipboard(selectedLog.metadata, 'metadata')} className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer" >
                      {copiedField === 'metadata' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-700">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Metadata</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="bg-slate-900 text-amber-200 font-mono text-[11px] p-3 rounded-xl border border-slate-800 break-all whitespace-pre-wrap select-text overflow-x-auto max-h-40">
                    {(() => {
                      try {
                        const parsed = JSON.parse(selectedLog.metadata);
                        return JSON.stringify(parsed, null, 2);
                      } catch {
                        return selectedLog.metadata;
                      }
                    })()}
                  </pre>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
              <button type="button" onClick={() => copyToClipboard(JSON.stringify(selectedLog, null, 2), 'full')} className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer" >
                {copiedField === 'full' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied Full JSON</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Full Log (JSON)</span>
                  </>
                )}
              </button>

              <button type="button" onClick={() => setSelectedLog(null)} className="px-5 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633277] text-white font-bold text-xs shadow-2xs transition cursor-pointer" >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
