import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Code,
  Download,
  Eye,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import api, { authStore } from '../../services/api';

const LEVEL_CHIPS = [
  { value: '', label: 'All Levels' },
  { value: 1, label: 'L1 Developer' },
  { value: 2, label: 'L2 Owner' },
  { value: 3, label: 'L3 Super Admin' },
  { value: 4, label: 'L4 Admin' },
  { value: 5, label: 'L5 User' },
];

export default function AuditTrailTable() {
  const auth = useAuth();
  const callerLevel = typeof auth?.level === 'number' ? auth.level : 3;

  const [level, setLevel] = useState('');
  const [q, setQ] = useState('');
  const [organization, setOrganization] = useState('');
  const [action, setAction] = useState('');
  const [result, setResult] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(0);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [exporting, setExporting] = useState(false);
  const exportAbortRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedEntry(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['auditTrail', level, q, organization, action, result, from, to, page],
    queryFn: () =>
      api.audit.list({
        level: level || undefined,
        q: q.trim() || undefined,
        organization: organization.trim() || undefined,
        action: action.trim() || undefined,
        result: result || undefined,
        from: from ? new Date(from).toISOString() : undefined,
        to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined,
        page,
        size: 25,
      }),
  });

  const handleExportCsv = async () => {
    if (exporting) return; // Prevent duplicate clicks
    if (exportAbortRef.current) {
      exportAbortRef.current.abort();
    }
    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      setExporting(true);
      const url = api.audit.exportUrl({
        level: level || undefined,
        q: q.trim() || undefined,
        organization: organization.trim() || undefined,
        action: action.trim() || undefined,
        result: result || undefined,
        from: from ? new Date(from).toISOString() : undefined,
        to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined,
      });
      const token = authStore.getToken();
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      if (controller.signal.aborted) return;
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `audit_trail_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      if (err.name === 'AbortError' || controller.signal.aborted) {
        console.log('[AuditTrailTable] CSV export cancelled by user');
        return;
      }
      console.error('Audit CSV export failed:', err);
    } finally {
      setExporting(false);
      exportAbortRef.current = null;
    }
  };

  const visibleChips = LEVEL_CHIPS.filter((c) => {
    if (c.value === '') return true;
    // OWNER (2) can also filter L1 Developer; otherwise only callerLevel and below
    if (callerLevel === 2) return true;
    return c.value >= callerLevel;
  });

  const rows = data?.content || [];
  const totalPages = data?.totalPages || 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Level Chips + Export */}
      <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by actor level">
          {visibleChips.map((chip) => (
            <button
              key={String(chip.value)}
              type="button"
              onClick={() => {
                setLevel(chip.value);
                setPage(0);
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                level === chip.value
                  ? 'bg-purple-600 text-white border-purple-600'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            aria-label="Refresh audit trail"
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          {exporting ? (
            <button
              type="button"
              onClick={() => {
                if (exportAbortRef.current) {
                  exportAbortRef.current.abort();
                  exportAbortRef.current = null;
                }
                setExporting(false);
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Cancel Export</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters Row */}
      <div className="p-3.5 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 bg-slate-50/50">
        <div className="relative lg:col-span-2">
          <label htmlFor="audit-actor-search" className="sr-only">Search actor or reason</label>
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="audit-actor-search"
            type="text"
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(0); }}
            placeholder="Search actor, reason, action..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>
        <div>
          <label htmlFor="audit-action-filter" className="sr-only">Action</label>
          <input
            id="audit-action-filter"
            type="text"
            value={action}
            onChange={(e) => { setAction(e.target.value); setPage(0); }}
            placeholder="Action (e.g. LOGIN)"
            className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>
        <div>
          <label htmlFor="audit-result-filter" className="sr-only">Result</label>
          <select
            id="audit-result-filter"
            value={result}
            onChange={(e) => { setResult(e.target.value); setPage(0); }}
            className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="">All Results</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="DENIED">DENIED</option>
            <option value="FAILED">FAILED</option>
          </select>
        </div>
        <div>
          <label htmlFor="audit-from-date" className="sr-only">From date</label>
          <input
            id="audit-from-date"
            type="date"
            value={from}
            onChange={(e) => { setFrom(e.target.value); setPage(0); }}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>
        <div>
          <label htmlFor="audit-to-date" className="sr-only">To date</label>
          <input
            id="audit-to-date"
            type="date"
            value={to}
            onChange={(e) => { setTo(e.target.value); setPage(0); }}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-auto flex-1">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 sticky top-0">
            <tr>
              <th className="py-3 px-4">Time</th>
              <th className="py-3 px-4">Actor</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Organization</th>
              <th className="py-3 px-4">Result</th>
              <th className="py-3 px-4">Reason</th>
              <th className="py-3 px-4 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-400">Loading immutable audit trail...</td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-400">No audit entries found for your scope.</td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                    {row.createdAt ? new Date(row.createdAt).toLocaleString() : '—'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{row.actorEmail || row.actorId || 'System'}</div>
                    <div className="text-[10px] font-bold text-purple-700">
                      {row.actorLevel ? `L${row.actorLevel} · ` : ''}{row.actorRole}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] font-semibold text-slate-800">{row.action}</td>
                  <td className="py-3 px-4 text-slate-600">{row.organizationName || 'Platform'}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        row.result === 'SUCCESS'
                          ? 'bg-emerald-50 text-emerald-700'
                          : row.result === 'DENIED'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {row.result}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-700 max-w-xs truncate">{row.reason || '—'}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedEntry(row)}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Inspect
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>Page {page + 1} of {totalPages}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Detail Drawer */}
      {selectedEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Audit entry metadata"
          className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end"
        >
          <div className="bg-white w-full max-w-lg h-full shadow-2xl border-l border-slate-200 p-5 flex flex-col gap-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Code className="w-4 h-4 text-purple-600" />
                Audit Entry Details
              </h3>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setSelectedEntry(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div><dt className="text-slate-400 font-bold">Action</dt><dd className="font-mono font-semibold">{selectedEntry.action}</dd></div>
              <div><dt className="text-slate-400 font-bold">Result</dt><dd className="font-semibold">{selectedEntry.result}</dd></div>
              <div><dt className="text-slate-400 font-bold">Actor</dt><dd>{selectedEntry.actorEmail || selectedEntry.actorId || 'System'}</dd></div>
              <div><dt className="text-slate-400 font-bold">Role / Level</dt><dd>L{selectedEntry.actorLevel} · {selectedEntry.actorRole}</dd></div>
              <div><dt className="text-slate-400 font-bold">Target</dt><dd>{selectedEntry.targetType || '—'} {selectedEntry.targetId || ''}</dd></div>
              <div><dt className="text-slate-400 font-bold">IP Address</dt><dd className="font-mono">{selectedEntry.ip || '—'}</dd></div>
            </dl>
            <div>
              <div className="text-xs font-bold text-slate-500 mb-1">Reason</div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800">
                {selectedEntry.reason || '—'}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-500 mb-1">Metadata (JSONB)</div>
              <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] overflow-x-auto">
                {selectedEntry.metadata
                  ? (() => {
                      try { return JSON.stringify(JSON.parse(selectedEntry.metadata), null, 2); }
                      catch { return selectedEntry.metadata; }
                    })()
                  : '{}'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

