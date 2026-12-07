import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Bug,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  Download,
  Eye,
  HardDrive,
  Layers,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Terminal,
  X
} from 'lucide-react';
import { useState } from 'react';
import api, { authStore } from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DeveloperLogsView() {
  // Top-level Section Tab: 'backend' | 'database'
  const [activeSection, setActiveSection] = useState('backend');

  // Backend state
  const [grouped, setGrouped] = useState(false);
  const [backendViewMode, setBackendViewMode] = useState('errors'); // 'errors' | 'requests'
  const [level, setLevel] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);

  // Database state
  const [copiedQuery, setCopiedQuery] = useState(null);

  // Inspection drawers
  const [selectedLog, setSelectedLog] = useState(null);
  const [copiedTrace, setCopiedTrace] = useState(false);

  // 1. Backend Application Errors
  const {
    data: logsPage,
    isLoading: logsLoading,
    isFetching: logsFetching,
    refetch: refetchLogs,
  } = useQuery({
    queryKey: ['dev', 'logs', level, endpoint, q, page],
    queryFn: () =>
      api.dev.logs.list({
        level: level || undefined,
        endpoint: endpoint || undefined,
        q: q || undefined,
        page,
        size: 25,
      }),
    enabled: activeSection === 'backend' && !grouped && backendViewMode === 'errors',
  });

  // Backend Grouped Errors
  const {
    data: groups = [],
    isLoading: groupsLoading,
    isFetching: groupsFetching,
    refetch: refetchGroups,
  } = useQuery({
    queryKey: ['dev', 'logGroups', level, endpoint, q],
    queryFn: () =>
      api.dev.logs.groups({
        level: level || undefined,
        endpoint: endpoint || undefined,
        q: q || undefined,
      }),
    enabled: activeSection === 'backend' && grouped && backendViewMode === 'errors',
  });

  // Backend HTTP Server Access Logs
  const {
    data: backendFullData,
    isLoading: backendLogsLoading,
    isFetching: backendLogsFetching,
    refetch: refetchBackendLogs,
  } = useQuery({
    queryKey: ['dev', 'backendLogs', q, page],
    queryFn: () =>
      api.dev.logs.backend.list({
        q: q || undefined,
        page,
        size: 25,
      }),
    enabled: activeSection === 'backend' && backendViewMode === 'requests',
  });

  // 2. Database Logs & Queries
  const {
    data: dbLogsData,
    isLoading: dbLoading,
    isFetching: dbFetching,
    refetch: refetchDbLogs,
  } = useQuery({
    queryKey: ['dev', 'databaseLogs'],
    queryFn: () => api.dev.logs.database.get(),
    enabled: activeSection === 'database',
  });

  const isRefreshing =
    logsFetching ||
    groupsFetching ||
    backendLogsFetching ||
    dbFetching;

  const handleRefreshCurrent = () => {
    if (activeSection === 'backend') {
      if (backendViewMode === 'requests') refetchBackendLogs();
      else if (grouped) refetchGroups();
      else refetchLogs();
    } else if (activeSection === 'database') {
      refetchDbLogs();
    }
  };

  const handleExport = async () => {
    const url = api.dev.logs.exportUrl({
      level: level || undefined,
      endpoint: endpoint || undefined,
      q: q || undefined,
    });
    const token = authStore.getToken();
    const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'app_error_logs.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const rows = logsPage?.content || [];
  const totalElements = logsPage?.totalElements || rows.length;
  const totalErrors = rows.filter((r) => r.level === 'ERROR').length;
  const totalWarnings = rows.filter((r) => r.level === 'WARN').length;
  const uniqueGroups = groups.length;

  const serverLogRows = backendFullData?.serverLogs?.content || [];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <PageSectionHeader
        icon={Bug}
        title="Logs &amp; Telemetry Diagnostics"
        badge={<>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
              <ShieldAlert className="w-3.5 h-3.5" />
              Masked Telemetry
            </span>
        </>}
        description="Real-time inspection of Backend application logs, HTTP access logs, and Database query metrics with automated PII masking."
        tone="dark"
        actions={<>
          <button
            type="button"
            onClick={handleRefreshCurrent}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
            Refresh
          </button>

          {activeSection === 'backend' && (
            <button
              type="button"
              onClick={handleExport}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
        </>}
      />

      {/* Dedicated Section Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveSection('backend')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeSection === 'backend'
              ? 'bg-theme-purple text-white shadow-lg shadow-theme-purple/30 '
              : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Server className="w-4 h-4" />
          <span>Backend Logs</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-purple-950/60 text-purple-200 border border-purple-400/30">
            {totalElements}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('database')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeSection === 'database'
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
              : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>Database Logs</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-purple-950/60 text-purple-200 border border-purple-400/30">
            PostgreSQL 18
          </span>
        </button>
      </div>

      {/* =========================================================================
          SECTION 1: BACKEND LOGS
          ========================================================================= */}
      {activeSection === 'backend' && (
        <div className="space-y-6">
          {/* Sub-toggle: Errors vs Server HTTP requests */}
          <div className="flex items-center justify-between">
            <div className="inline-flex bg-slate-950 p-1 rounded-xl border border-slate-800 gap-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setBackendViewMode('errors');
                  setGrouped(false);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                  backendViewMode === 'errors' && !grouped
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Application Errors &amp; Exceptions
              </button>
              <button
                type="button"
                aria-pressed={grouped}
                onClick={() => {
                  setBackendViewMode('errors');
                  setGrouped((v) => !v);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  grouped
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Grouped View
              </button>
              <button
                type="button"
                onClick={() => {
                  setBackendViewMode('requests');
                  setGrouped(false);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                  backendViewMode === 'requests'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                HTTP Access Server Logs
              </button>
            </div>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>Total Captured</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                  <Terminal className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-white">{totalElements}</div>
              <p className="mt-1 text-[11px] text-slate-500">Uncaught application error events</p>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>Critical Errors</span>
                <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400">
                  <Bug className="w-4 h-4" />
                </div>
              </div>
              <div className={`mt-2 text-2xl font-black ${totalErrors > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                {totalErrors}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">Severity level ERROR</p>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>Warnings</span>
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-amber-400">{totalWarnings}</div>
              <p className="mt-1 text-[11px] text-slate-500">Severity level WARN</p>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>Error Fingerprints</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                  <Layers className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-indigo-400">{uniqueGroups || (rows.length > 0 ? 'Active' : '0')}</div>
              <p className="mt-1 text-[11px] text-slate-500">Unique deduplicated stack traces</p>
            </div>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
            <div className="relative">
              <label htmlFor="dev-log-search" className="sr-only">Search logs</label>
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="dev-log-search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(0);
                }}
                placeholder="Search message, class, or trace..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="dev-log-endpoint" className="sr-only">Endpoint filter</label>
              <input
                id="dev-log-endpoint"
                value={endpoint}
                onChange={(e) => {
                  setEndpoint(e.target.value);
                  setPage(0);
                }}
                placeholder="Filter by endpoint (e.g. /api/dev/owners)"
                className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>
            <div>
              <label htmlFor="dev-log-level" className="sr-only">Log level</label>
              <select
                id="dev-log-level"
                value={level}
                onChange={(e) => {
                  setLevel(e.target.value);
                  setPage(0);
                }}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="">All Log Levels</option>
                <option value="ERROR">ERROR</option>
                <option value="WARN">WARN</option>
              </select>
            </div>
          </div>

          {/* Main Table: Application Errors vs HTTP Server Logs */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-bold text-white">
                  {backendViewMode === 'requests'
                    ? 'HTTP Access Server Log Stream'
                    : grouped
                    ? 'Deduplicated Error Fingerprints'
                    : 'Application Error Log Stream'}
                </h2>
                <span className="text-[11px] text-slate-500 font-medium ml-1">
                  (Click any row to inspect complete stack trace &amp; telemetry)
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              {backendViewMode === 'requests' ? (
                /* HTTP Server Requests Table */
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Occurred At</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">URL</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Latency</th>
                      <th className="py-3 px-4">IP Address</th>
                      <th className="py-3 px-4">Correlation / Trace</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {backendLogsLoading ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          <div className="flex items-center justify-center gap-2">
                            <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
                            <span>Loading server access logs...</span>
                          </div>
                        </td>
                      </tr>
                    ) : serverLogRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          No server request logs recorded.
                        </td>
                      </tr>
                    ) : (
                      serverLogRows.map((s) => (
                        <tr key={s.id || s.correlationId} className="hover:bg-slate-800/60 transition">
                          <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                            {s.occurredAt ? new Date(s.occurredAt).toLocaleTimeString() : '—'}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${
                              s.httpMethod === 'POST' ? 'bg-indigo-500/20 text-indigo-300' :
                              s.httpMethod === 'GET' ? 'bg-emerald-500/20 text-emerald-300' :
                              s.httpMethod === 'DELETE' ? 'bg-rose-500/20 text-rose-300' :
                              'bg-amber-500/20 text-amber-300'
                            }`}>
                              {s.httpMethod}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-white text-[11px] max-w-xs truncate">
                            {s.requestUrl}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${
                              s.responseStatus < 300 ? 'text-emerald-400 bg-emerald-500/10' :
                              s.responseStatus < 500 ? 'text-amber-400 bg-amber-500/10' :
                              'text-rose-400 bg-rose-500/10'
                            }`}>
                              {s.responseStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-300">
                            {s.responseTimeMs} ms
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">
                            {s.ipAddress || '127.0.0.1'}
                          </td>
                          <td className="py-3 px-4 font-mono text-indigo-300 text-[11px]">
                            {s.correlationId || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : grouped ? (
                /* Grouped Errors Table */
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Count</th>
                      <th className="py-3 px-4">Exception Class</th>
                      <th className="py-3 px-4">Sample Message</th>
                      <th className="py-3 px-4">Endpoint</th>
                      <th className="py-3 px-4">Last Seen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {groupsLoading ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          <div className="flex items-center justify-center gap-2">
                            <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
                            <span>Grouping errors by fingerprint...</span>
                          </div>
                        </td>
                      </tr>
                    ) : groups.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          No grouped errors found matching your filters.
                        </td>
                      </tr>
                    ) : (
                      groups.map((g) => (
                        <tr
                          key={g.fingerprint}
                          onClick={() =>
                            setSelectedLog({
                              exceptionClass: g.exceptionClass,
                              message: g.message,
                              endpoint: g.endpoint,
                              createdAt: g.lastSeen,
                              stackTrace: g.sampleStackTrace || g.message,
                              fingerprint: g.fingerprint,
                              count: g.count,
                            })
                          }
                          className="hover:bg-slate-800/60 transition cursor-pointer group"
                        >
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-bold text-[11px]">
                              {g.count}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-indigo-300 font-bold group-hover:text-indigo-200">
                            {g.exceptionClass || 'Error'}
                          </td>
                          <td className="py-3 px-4 text-slate-200 max-w-md truncate font-medium">
                            {g.message}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">{g.endpoint || '—'}</td>
                          <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                            {g.lastSeen ? new Date(g.lastSeen).toLocaleString() : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                /* Application Error Logs Table */
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Time</th>
                      <th className="py-3 px-4">Level</th>
                      <th className="py-3 px-4">Endpoint</th>
                      <th className="py-3 px-4">Exception &amp; Message</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {logsLoading ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          <div className="flex items-center justify-center gap-2">
                            <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
                            <span>Loading error logs...</span>
                          </div>
                        </td>
                      </tr>
                    ) : rows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          No error logs recorded. All systems operational.
                        </td>
                      </tr>
                    ) : (
                      rows.map((r) => (
                        <tr
                          key={r.id}
                          onClick={() => setSelectedLog(r)}
                          className="hover:bg-slate-800/60 transition cursor-pointer group"
                        >
                          <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                            {r.createdAt ? new Date(r.createdAt).toLocaleString() : '—'}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold text-[10px] tracking-wide border ${
                                r.level === 'WARN'
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                  : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                              }`}
                            >
                              {r.level}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-300 text-[11px]">{r.endpoint || '—'}</td>
                          <td className="py-3.5 px-4 text-slate-200 max-w-lg">
                            <div className="font-semibold text-white group-hover:text-indigo-300 transition line-clamp-1">
                              {r.exceptionClass ? `${r.exceptionClass}: ` : ''}
                              {r.message}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => setSelectedLog(r)}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer transition text-xs"
                            >
                              <Eye className="w-3.5 h-3.5 text-indigo-400" /> Trace
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          SECTION 2: DATABASE LOGS
          ========================================================================= */}
      {activeSection === 'database' && (
        <div className="space-y-6">
          {/* 4 Database KPI Telemetry Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>Connection Pool</span>
                <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400">
                  <Cpu className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-white">
                {dbLogsData?.connectionPool?.activeConnections ?? 0} / {dbLogsData?.connectionPool?.maxPoolSize ?? 0}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {dbLogsData?.connectionPool?.idleConnections ?? 0} idle connections ready
              </p>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>Cache Hit Ratio</span>
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-emerald-400">
                {dbLogsData?.databaseOverview?.cacheHitRatio ?? 0}%
              </div>
              <p className="mt-1 text-[11px] text-slate-500">Shared buffers memory efficiency</p>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>Database Size</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                  <HardDrive className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-white">
                {dbLogsData?.databaseOverview?.sizePretty ?? '0 MB'}
              </div>  
              <p className="mt-1 text-[11px] text-slate-500">Database: taxzilla_erp</p>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>Active Query Monitor</span>
                <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400">
                  <Activity className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-white">
                {dbLogsData?.activeQueries?.length ?? 0}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">Live PostgreSQL backend processes</p>
            </div>
          </div>

          {/* Active & Recent PostgreSQL Queries */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-purple-400" />
                <h2 className="text-sm font-bold text-white">PostgreSQL Live &amp; Recent Query Stream</h2>
                <span className="text-[11px] text-slate-500 font-medium ml-1">
                  (Real-time statement telemetry from pg_stat_activity)
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">PID</th>
                    <th className="py-3 px-4">State</th>
                    <th className="py-3 px-4">Duration</th>
                    <th className="py-3 px-4">Client Addr</th>
                    <th className="py-3 px-4">SQL Query Statement</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {dbLoading ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        <div className="flex items-center justify-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin text-purple-400" />
                          <span>Inspecting database activity...</span>
                        </div>
                      </td>
                    </tr>
                  ) : (dbLogsData?.activeQueries || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No active database queries running right now. PostgreSQL is idle.
                      </td>
                    </tr>
                  ) : (
                    (dbLogsData.activeQueries || []).map((qRow, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/60 transition">
                        <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">{qRow.pid}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${
                              qRow.state === 'active'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {qRow.state}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <span className={qRow.isSlow ? 'text-rose-400 font-bold' : 'text-slate-300'}>
                            {qRow.durationMs} ms
                          </span>
                          {qRow.isSlow && (
                            <span className="ml-1 px-1.5 py-0.2 rounded text-[9px] bg-rose-500/20 text-rose-300 border border-rose-500/30">
                              SLOW
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">
                          {qRow.clientAddr || 'local'}
                        </td>
                        <td className="py-3 px-4 font-mono text-indigo-200 max-w-lg truncate select-all">
                          {qRow.query || '—'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(qRow.query || '');
                              setCopiedQuery(idx);
                              setTimeout(() => setCopiedQuery(null), 2000);
                            }}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs inline-flex items-center gap-1 cursor-pointer transition"
                          >
                            {copiedQuery === idx ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedQuery === idx ? 'Copied' : 'Copy'}</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table I/O Activity */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-bold text-white">Database Table I/O &amp; Tuple Operations</h2>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Table Name</th>
                    <th className="py-3 px-4">Sequential Scans</th>
                    <th className="py-3 px-4">Index Scans</th>
                    <th className="py-3 px-4">Tuples Inserted</th>
                    <th className="py-3 px-4">Tuples Updated</th>
                    <th className="py-3 px-4">Tuples Deleted</th>
                    <th className="py-3 px-4">Total Write Volume</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 font-mono text-[11px]">
                  {(dbLogsData?.tableStats || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500 font-sans text-xs">
                        No table statistics available.
                      </td>
                    </tr>
                  ) : (
                    (dbLogsData.tableStats || []).map((t, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/60 transition">
                        <td className="py-3 px-4 font-bold text-white font-sans">{t.tableName}</td>
                        <td className="py-3 px-4 text-slate-400">{t.seqScan}</td>
                        <td className="py-3 px-4 text-emerald-400">{t.idxScan}</td>
                        <td className="py-3 px-4 text-indigo-300">{t.inserted}</td>
                        <td className="py-3 px-4 text-amber-300">{t.updated}</td>
                        <td className="py-3 px-4 text-rose-300">{t.deleted}</td>
                        <td className="py-3 px-4 text-white font-bold">{t.totalWrites}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Backend Stack Trace Slideout Drawer */}
      {selectedLog && (
        <div role="dialog" aria-modal="true" aria-label="Error Stack Trace" className="fixed inset-0 z-50 bg-black/70 flex justify-end">
          <div className="bg-slate-900 border-l border-slate-800 w-full max-w-2xl h-full p-6 flex flex-col gap-4 overflow-y-auto shadow-2xl animate-in slide-in-from-right">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Bug className="w-5 h-5 text-rose-400" />
                <h2 className="text-base font-black text-white">
                  {selectedLog.exceptionClass || 'Backend Error Details'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Error Message Banner */}
            <div className="p-4 rounded-xl bg-slate-950 border border-rose-500/30 text-rose-200 text-xs font-medium space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400 block">Error Message</span>
              <div className="text-white font-mono break-all leading-relaxed select-all">
                {selectedLog.message}
              </div>
            </div>

            {/* Context Telemetry Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Occurred At</span>
                <span className="text-slate-200 mt-1 block">
                  {selectedLog.createdAt ? new Date(selectedLog.createdAt).toLocaleString() : '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">HTTP Endpoint</span>
                <code className="text-indigo-300 font-mono mt-1 block truncate">
                  {selectedLog.endpoint || 'Internal Execution'}
                </code>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Status Code</span>
                <span className="text-slate-200 mt-1 block font-semibold">
                  {(selectedLog.httpStatus ?? selectedLog.statusCode) ? `HTTP ${selectedLog.httpStatus ?? selectedLog.statusCode}` : 'Not recorded'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Client IP</span>
                <span className="text-slate-200 mt-1 block font-mono">
                  {selectedLog.clientIp || '127.0.0.1'}
                </span>
              </div>
            </div>

            {/* Stack Trace */}
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex items-center justify-between text-xs font-bold text-slate-400 mb-2">
                <span>Masked Stack Trace (Sanitized)</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(selectedLog.stackTrace || selectedLog.message);
                    setCopiedTrace(true);
                    setTimeout(() => setCopiedTrace(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer font-semibold"
                >
                  {copiedTrace ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedTrace ? 'Copied Trace' : 'Copy Trace'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-96 flex-1 select-all">
                {selectedLog.stackTrace || 'No stack trace captured.'}
              </pre>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
