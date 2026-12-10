import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, LifeBuoy, RefreshCw, ShieldCheck } from 'lucide-react';
import api from '../../services/api';
import SupportCenter from './SupportCenter';
import { LEVEL_LABEL, PRIORITY_META, ROLE_LABEL, STATUS_META, TIMELINE_LABEL, errorText, fmtDateTime } from './supportMeta';

const STAT_TILES = [
  ['total', 'Total requests'],
  ['open', 'Open'],
  ['pending', 'Pending'],
  ['critical', 'Critical (open)'],
  ['escalated', 'Escalated (open)'],
  ['repeatedly_escalated', 'Escalated 2+ times'],
  ['overdue', 'Overdue'],
  ['unassigned', 'Unassigned'],
  ['fallback', 'Fallback-routed'],
  ['resolved', 'Resolved'],
  ['closed', 'Closed'],
  ['rejected', 'Rejected'],
];

function num(v) {
  if (v === null || v === undefined) return '—';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString() : String(v);
}

function minutes(v) {
  if (v === null || v === undefined) return '—';
  const m = Number(v);
  if (m < 60) return `${m.toFixed(0)} min`;
  if (m < 1440) return `${(m / 60).toFixed(1)} h`;
  return `${(m / 1440).toFixed(1)} d`;
}

function Breakdown({ title, rows, labels }) {
  const max = Math.max(1, ...(rows || []).map((r) => Number(r.count) || 0));
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      {(rows || []).length === 0 ? <p className="text-sm text-slate-400">No data</p> : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.key} className="text-xs">
              <div className="flex justify-between text-slate-700"><span>{labels?.[r.key]?.label || labels?.[r.key] || r.key}</span><span className="tabular-nums">{num(r.count)}</span></div>
              <div className="mt-0.5 h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-[#753C8D]" style={{ width: `${(100 * (Number(r.count) || 0)) / max}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AuditLogs() {
  const [page, setPage] = useState(0);
  const [action, setAction] = useState('');
  const [data, setData] = useState({ content: [], totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    api.supportDesk.auditLogs({ page, size: 50, action })
      .then((res) => alive && setData(res || { content: [], totalPages: 0 }))
      .catch((err) => alive && setError(errorText(err, 'Could not load the activity log.')))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [page, action]);

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <select value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" aria-label="Action filter">
          <option value="">All actions</option>
          {Object.entries(TIMELINE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <span className="text-xs text-slate-500">Append-only history; every Developer view is recorded here.</span>
      </div>
      {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500">
            <tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Request</th><th className="px-3 py-2">Action</th><th className="px-3 py-2">By</th><th className="px-3 py-2">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">Loading…</td></tr>
            ) : (data.content || []).length === 0 ? (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">No activity.</td></tr>
            ) : data.content.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap px-3 py-2 text-slate-500">{fmtDateTime(e.createdAt)}</td>
                <td className="px-3 py-2 font-mono">{e.ticketNumber}</td>
                <td className="px-3 py-2">{TIMELINE_LABEL[e.action] || e.action}{e.metadata?.toLevel ? ` → ${LEVEL_LABEL[e.metadata.toLevel] || e.metadata.toLevel}` : ''}</td>
                <td className="px-3 py-2">{e.actorName || 'System'}{e.actorRole ? ` (${ROLE_LABEL[e.actorRole] || e.actorRole})` : ''}</td>
                <td className="px-3 py-2 text-slate-500">{e.newStatus ? `${STATUS_META[e.oldStatus]?.label || e.oldStatus || '—'} → ${STATUS_META[e.newStatus]?.label || e.newStatus}` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.totalPages > 1 && (
        <div className="mt-3 flex justify-end gap-2 text-sm">
          <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40">Previous</button>
          <span className="py-1">Page {page + 1} of {data.totalPages}</span>
          <button type="button" disabled={page + 1 >= data.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40">Next</button>
        </div>
      )}
    </div>
  );
}

/** Developer Global Support Dashboard: platform-wide figures, every request (audited) and the activity log. */
export default function DeveloperSupportDashboard({ legacyHref }) {
  const [view, setView] = useState('overview');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStats(await api.supportDesk.analytics());
    } catch (err) {
      setError(errorText(err, 'Could not load support analytics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (view === 'overview') load(); }, [view, load]);

  const totals = stats?.totals || {};
  const sla = stats?.sla30Days || {};

  return (
    <div className="p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <LifeBuoy className="text-[#753C8D]" size={22} />
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Global Support</h1>
            <p className="flex items-center gap-1 text-xs text-slate-500"><ShieldCheck size={12} />Platform-wide view. Opening a request is recorded in the audit log.</p>
          </div>
        </div>
        {legacyHref && <Link to={legacyHref} className="text-xs text-slate-500 underline hover:text-[#753C8D]">Classic helpdesk</Link>}
        {view === 'overview' && (
          <button type="button" onClick={load} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh
          </button>
        )}
      </div>

      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {[['overview', 'Overview'], ['requests', 'All requests'], ['activity', 'Activity log']].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setView(k)}
            className={`px-3 py-2 text-sm ${view === k ? 'border-b-2 border-[#753C8D] font-medium text-[#753C8D]' : 'text-slate-500 hover:text-slate-700'}`}>
            {k === 'activity' && <Activity size={13} className="mr-1 inline" />}{label}
          </button>
        ))}
      </div>

      {view === 'overview' && (
        <>
          {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
          {loading && !stats ? (
            <div className="flex items-center justify-center p-10 text-sm text-slate-500"><RefreshCw size={16} className="mr-2 animate-spin" />Loading…</div>
          ) : stats && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {STAT_TILES.map(([k, label]) => (
                  <div key={k} className="rounded-xl border border-slate-200 bg-white p-3">
                    <p className="text-[11px] text-slate-500">{label}</p>
                    <p className={`mt-1 text-xl font-semibold tabular-nums ${['critical', 'overdue'].includes(k) && Number(totals[k]) > 0 ? 'text-rose-600' : 'text-slate-900'}`}>{num(totals[k])}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                {[
                  ['Avg first response', minutes(sla.avg_first_response_minutes)],
                  ['Avg resolution', minutes(sla.avg_resolution_minutes)],
                  ['First response in SLA', sla.first_response_within_sla_pct != null ? `${sla.first_response_within_sla_pct}%` : '—'],
                  ['Resolved in SLA', sla.resolution_within_sla_pct != null ? `${sla.resolution_within_sla_pct}%` : '—'],
                  ['SLA breaches', num(sla.breached)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-slate-200 bg-white p-3">
                    <p className="text-[11px] text-slate-500">{label} <span className="text-slate-400">(30 days)</span></p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{value}</p>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <h3 className="px-4 pt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Requests by tenant (top 25)</h3>
                <table className="mt-2 min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr><th className="px-4 py-2">Organization</th><th className="px-4 py-2 text-right">Total</th><th className="px-4 py-2 text-right">Open</th><th className="px-4 py-2 text-right">Critical</th><th className="px-4 py-2 text-right">Overdue</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(stats.byTenant || []).length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-4 text-center text-slate-400">No requests yet</td></tr>
                    ) : stats.byTenant.map((t) => (
                      <tr key={t.organization_id || 'none'}>
                        <td className="px-4 py-2">{t.organization_name || <span className="text-slate-400">Platform (no organization)</span>}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{num(t.total)}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{num(t.open)}</td>
                        <td className={`px-4 py-2 text-right tabular-nums ${Number(t.critical) > 0 ? 'text-rose-600' : ''}`}>{num(t.critical)}</td>
                        <td className={`px-4 py-2 text-right tabular-nums ${Number(t.overdue) > 0 ? 'text-rose-600' : ''}`}>{num(t.overdue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <Breakdown title="Open requests by level" rows={stats.byLevel} labels={LEVEL_LABEL} />
                <Breakdown title="Open requests by priority" rows={stats.byPriority} labels={PRIORITY_META} />
                <Breakdown title="All requests by status" rows={stats.byStatus} labels={STATUS_META} />
                <Breakdown title="Raised by role" rows={stats.byRequesterRole} labels={ROLE_LABEL} />
                <Breakdown title="By category" rows={stats.byCategory} />
              </div>
            </div>
          )}
        </>
      )}

      {view === 'requests' && <SupportCenter panel="developer" embedded canRaise={false} />}
      {view === 'activity' && <AuditLogs />}
    </div>
  );
}
