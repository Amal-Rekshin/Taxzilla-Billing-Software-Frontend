import {
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  Eye,
  FileText,
  HardDrive,
  Mail,
  RefreshCw,
  RotateCw,
  Search,
  Server,
  ShieldCheck,
  X
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../../services/api';
import { formatDiagnosticsMessage, formatMinutesDuration } from '../../../utils/dateUtils';
import PageSectionHeader from '../../common/PageSectionHeader';

const STATUS_ICONS = {
  UP: { color: 'text-emerald-700 bg-emerald-50 border-emerald-200', dot: 'bg-emerald-500', text: 'Operational' },
  DEGRADED: { color: 'text-amber-700 bg-amber-50 border-amber-200', dot: 'bg-amber-500', text: 'Degraded' },
  DOWN: { color: 'text-rose-700 bg-rose-50 border-rose-200', dot: 'bg-rose-500', text: 'Outage / Critical' },
};

function formatDetailItem(k, v) {
  if (v === null || v === undefined) return 'N/A';
  if (Array.isArray(v)) {
    return `${v.length} recorded`;
  }
  if (typeof v === 'object') {
    return 'Active';
  }
  if (k.toLowerCase().includes('minutes') || k.toLowerCase().includes('mins')) {
    const m = Number(v);
    if (!isNaN(m)) return formatMinutesDuration(m);
  }
  if (k.toLowerCase().includes('bytes')) {
    const num = Number(v);
    if (!isNaN(num)) {
      if (num >= 1024 * 1024 * 1024) return `${(num / (1024 * 1024 * 1024)).toFixed(1)} GB`;
      if (num >= 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(0)} MB`;
      return `${(num / 1024).toFixed(0)} KB`;
    }
  }
  if (k.toLowerCase().includes('path') && typeof v === 'string') {
    return v.length > 28 ? `...${v.slice(-25)}` : v;
  }
  if ((k.toLowerCase().includes('at') || k.toLowerCase().includes('refresh')) && typeof v === 'string' && v.includes('T')) {
    try {
      const d = new Date(v);
      if (!isNaN(d.getTime())) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {}
  }
  if (Array.isArray(v)) {
    return `${v.length} items`;
  }
  if (typeof v === 'object') {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return String(v);
}

export default function SystemMonitoringView() {
  const [health, setHealth] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [countdown, setCountdown] = useState(30);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null);

  // Table filters & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'SUCCESS' | 'FAILED'
  const [pageSize, setPageSize] = useState(15);
  const [currentPage, setCurrentPage] = useState(1);

  // Detail Modal State
  const [selectedJob, setSelectedJob] = useState(null);
  const [copied, setCopied] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [h, m, j] = await Promise.all([
        api.super.system.getHealth().catch(() => null),
        api.super.system.getMetrics().catch(() => null),
        api.super.system.getJobs().catch(() => []),
      ]);
      setHealth(h);
      setMetrics(m);
      setJobs(j || []);
      setCountdown(30);
      setLastRefreshedAt(new Date());
    } catch (err) {
      setError(err?.message || 'Failed to fetch telemetry');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto-refresh timer
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          fetchData();
          return 30;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchData]);

  const components = [
    { key: 'api', label: 'Core API Server', icon: Server, data: health?.api },
    { key: 'database', label: 'PostgreSQL Database', icon: Database, data: health?.database },
    { key: 'jobs', label: 'Scheduled Jobs', icon: Clock, data: health?.jobs },
    { key: 'emailOutbox', label: 'Email Delivery Outbox', icon: Mail, data: health?.emailOutbox },
    { key: 'auditQueue', label: 'Audit Log Queue', icon: FileText, data: health?.auditQueue },
    { key: 'storage', label: 'File Storage System', icon: HardDrive, data: health?.storage },
    { key: 'backups', label: 'Database Backup Freshness', icon: ShieldCheck, data: health?.backups },
    { key: 'summaryFreshness', label: 'KPI & Summary Freshness', icon: RotateCw, data: health?.summaryFreshness },
  ];

  // Filtered Jobs
  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      if (statusFilter !== 'ALL' && j.status?.toUpperCase() !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = j.jobName?.toLowerCase().includes(q);
        const matchError = j.error?.toLowerCase().includes(q);
        const matchDetails = typeof j.details === 'string' && j.details.toLowerCase().includes(q);
        if (!matchName && !matchError && !matchDetails) return false;
      }
      return true;
    });
  }, [jobs, statusFilter, searchQuery]);

  // Pagination calculation
  const totalItems = filteredJobs.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const paginatedJobs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredJobs.slice(start, start + pageSize);
  }, [filteredJobs, currentPage, pageSize]);

  // Adjust page if out of bounds
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  // Export to CSV
  const handleExportCsv = () => {
    if (!filteredJobs.length) return;
    const headers = ['ID', 'Job Name', 'Started At', 'Finished At', 'Duration (ms)', 'Status', 'Error', 'Details'];
    const rows = filteredJobs.map((j) => [
      j.id || '',
      `"${(j.jobName || '').replace(/"/g, '""')}"`,
      j.startedAt ? new Date(j.startedAt).toISOString() : '',
      j.finishedAt ? new Date(j.finishedAt).toISOString() : '',
      j.durationMs ?? '',
      j.status || '',
      `"${(j.error || '').replace(/"/g, '""')}"`,
      `"${(typeof j.details === 'string' ? j.details : JSON.stringify(j.details || '')).replace(/"/g, '""')}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `system_job_runs_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyDetails = (text) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Metrics calculation
  const heapUsed = Number(metrics?.jvmHeapUsedBytes || 0) / (1024 * 1024);
  const heapMax = Number(metrics?.jvmHeapMaxBytes || 0) / (1024 * 1024);
  const heapPct = heapMax > 0 ? Math.min(100, Math.round((heapUsed / heapMax) * 100)) : 0;
  const cpuLoad = (Number(metrics?.cpuLoad || 0) * 100).toFixed(1);

  return (
    <div className="w-full space-y-5 pb-16">
      {/* Header Bar */}
      <PageSectionHeader
        icon={Activity}
        title="System Monitoring & Health"
        badge={<>
              {health?.overallStatus && (
                <span
                  className={`text-[10px] sm:text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border flex items-center gap-1.5 ${
                    STATUS_ICONS[health.overallStatus]?.color || 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${STATUS_ICONS[health.overallStatus]?.dot}`} />
                  <span>OVERALL: {health.overallStatus}</span>
                </span>
              )}
        </>}
        description="Live health telemetry, JVM metrics, and scheduled job execution audit log"
        actions={<>
          {lastRefreshedAt && (
            <span className="text-[11px] text-slate-400 font-mono hidden md:inline-block">
              Checked at {lastRefreshedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}

          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              autoRefresh ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-slate-50 text-slate-500 border-slate-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{autoRefresh ? `Auto-refresh in ${countdown}s` : 'Auto-refresh Paused'}</span>
          </button>

          <button
            type="button"
            onClick={fetchData}
            disabled={loading}
            className="p-2 sm:p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer disabled:opacity-50"
            title="Refresh now"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-purple-600' : ''}`} />
          </button>
        </>}
      />

      {/* HEALTH STATUS CARDS (8 Components) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {components.map((comp) => {
          const Icon = comp.icon;
          const status = comp.data?.status || 'UP';
          const cfg = STATUS_ICONS[status] || STATUS_ICONS.UP;

          return (
            <div
              key={comp.key}
              className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-2.5 hover:border-slate-300 transition"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center border border-purple-100/60">
                    <Icon className="w-4 h-4 stroke-[2]" />
                  </div>
                  <h3 className="text-xs font-bold text-slate-800">{comp.label}</h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                  <span className="text-[11px] font-extrabold text-slate-600 uppercase">{status}</span>
                </div>
              </div>

              <p className="text-xs text-slate-500 line-clamp-2 min-h-[32px]">{formatDiagnosticsMessage(comp.data?.message) || 'Operational'}</p>

              {comp.data?.details && (
                <div className="pt-2 border-t border-slate-100 text-[10px] text-slate-500 space-y-1 font-mono">
                  {Object.entries(comp.data.details)
                    .filter(([k, v]) => k !== 'latestRuns' && k !== 'jobs' && !Array.isArray(v))
                    .slice(0, 3)
                    .map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 font-semibold truncate">{k}:</span>
                        <span className="text-slate-700 font-bold truncate max-w-[130px]">{formatDetailItem(k, v)}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* METRICS ROW */}
      {metrics && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">JVM Heap Used</span>
              <span className="text-lg font-black text-slate-900 mt-0.5 block">{heapUsed.toFixed(0)} MB</span>
            </div>
            <div className="mt-2 space-y-1">
              <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full rounded-full ${heapPct > 85 ? 'bg-rose-500' : heapPct > 65 ? 'bg-amber-500' : 'bg-purple-600'}`}
                  style={{ width: `${heapPct}%` }}
                />
              </div>
              <span className="text-[10px] text-slate-400 flex justify-between">
                <span>Max: {heapMax.toFixed(0)} MB</span>
                <span className="font-bold text-slate-600">{heapPct}%</span>
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">CPU Load</span>
              <span className="text-lg font-black text-slate-900 mt-0.5 block">{cpuLoad}%</span>
            </div>
            <span className="text-[10px] text-slate-400">System Load Average</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Uptime</span>
              <span className="text-lg font-black text-slate-900 mt-0.5 block">
                {(Number(metrics.uptimeSeconds || 0) / 3600).toFixed(1)}h
              </span>
            </div>
            <span className="text-[10px] text-slate-400">Since last boot</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Requests (60m)</span>
              <span className="text-lg font-black text-purple-700 mt-0.5 block">{metrics.requestsLast60Min || 0}</span>
            </div>
            <span className="text-[10px] text-slate-400">Rolling window</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Error Rate (60m)</span>
              <span className="text-lg font-black text-rose-600 mt-0.5 block">
                {(Number(metrics.errorRateLast60Min || 0) * 100).toFixed(2)}%
              </span>
            </div>
            <span className="text-[10px] text-slate-400">HTTP 5xx failures</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">p95 Latency (60m)</span>
              <span className="text-lg font-black text-emerald-600 mt-0.5 block">{metrics.p95LatencyMsLast60Min || 0} ms</span>
            </div>
            <span className="text-[10px] text-slate-400">95th percentile</span>
          </div>
        </div>
      )}

      {/* SCHEDULED JOBS EXECUTION LOG TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col shrink-0 mt-3 overflow-hidden">
        {/* Table Controls Bar */}
        <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-purple-600" />
            <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider">
              Scheduled Job Executions (@TrackedJob Audit)
            </h2>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-600">
              {filteredJobs.length} {filteredJobs.length === 1 ? 'run' : 'runs'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search Input */}
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search job or details..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Status Filter Tabs */}
            <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 text-xs">
              {['ALL', 'SUCCESS', 'FAILED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition cursor-pointer ${
                    statusFilter === st ? 'bg-purple-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st === 'SUCCESS' ? 'Success' : 'Failed'}
                </button>
              ))}
            </div>

            {/* Page Size Selector */}
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="text-xs font-semibold bg-white border border-slate-200 rounded-xl px-2 py-1.5 text-slate-700 focus:outline-none focus:border-purple-500"
            >
              <option value={15}>15 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>

            {/* Export CSV Button */}
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-white text-xs font-bold text-slate-700 flex items-center gap-1.5 transition cursor-pointer"
              title="Export visible jobs to CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export</span>
            </button>
          </div>
        </div>

        {/* Scrollable Table Viewport with Sticky Header */}
        <div className="overflow-x-auto min-h-[380px] max-h-[620px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[700px]">
            <thead className="sticky top-0 bg-slate-100/95 backdrop-blur z-10 border-b border-slate-200">
              <tr className="text-slate-700 font-bold">
                <th className="py-3 px-4">Job Name</th>
                <th className="py-3 px-4">Started At</th>
                <th className="py-3 px-4">Finished At</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Error / Details</th>
                <th className="py-3 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedJobs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs text-slate-400">
                    No scheduled jobs match the filter.
                  </td>
                </tr>
              ) : (
                paginatedJobs.map((j) => {
                  const isSuccess = j.status === 'SUCCESS';
                  return (
                    <tr
                      key={j.id || `${j.jobName}-${j.startedAt}`}
                      onClick={() => setSelectedJob(j)}
                      className="hover:bg-slate-50/80 transition cursor-pointer group"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span>{j.jobName}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap font-medium">
                        {j.startedAt ? new Date(j.startedAt).toLocaleString() : '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap font-medium">
                        {j.finishedAt ? new Date(j.finishedAt).toLocaleTimeString() : 'In Progress...'}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {j.durationMs != null ? `${j.durationMs} ms` : '-'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1.5 ${
                            isSuccess
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isSuccess ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                          <span>{j.status}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-xs text-[11px] truncate text-slate-600">
                        {j.error ? (
                          <span className="text-rose-600 font-semibold">{j.error}</span>
                        ) : j.details ? (
                          typeof j.details === 'string' ? j.details : JSON.stringify(j.details)
                        ) : (
                          'Normal'
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedJob(j);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 group-hover:text-purple-600 group-hover:bg-purple-50 transition cursor-pointer"
                          title="View Execution Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Pagination Bar */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <div>
            Showing <span className="font-bold text-slate-700">{totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1}</span> to{' '}
            <span className="font-bold text-slate-700">{Math.min(totalItems, currentPage * pageSize)}</span> of{' '}
            <span className="font-bold text-slate-700">{totalItems}</span> runs
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              title="Previous Page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-semibold text-slate-700">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              title="Next Page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* JOB RUN DETAIL MODAL */}
      {selectedJob && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center border border-purple-100">
                  <Clock className="w-4 h-4 stroke-[2]" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 font-mono">{selectedJob.jobName}</h3>
                  <p className="text-[11px] text-slate-400 font-mono">Run ID: {selectedJob.id || 'N/A'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Meta stats */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Status</span>
                  <span
                    className={`text-xs font-black inline-block mt-0.5 ${
                      selectedJob.status === 'SUCCESS' ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {selectedJob.status}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Duration</span>
                  <span className="text-xs font-black text-slate-800 font-mono mt-0.5 block">
                    {selectedJob.durationMs != null ? `${selectedJob.durationMs} ms` : '-'}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 col-span-2 sm:col-span-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Execution Time</span>
                  <span className="text-xs font-bold text-slate-800 mt-0.5 block truncate">
                    {selectedJob.startedAt ? new Date(selectedJob.startedAt).toLocaleTimeString() : '-'}
                  </span>
                </div>
              </div>

              {/* Start & Finish Timestamps */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Started:</span>
                  <span className="font-mono text-slate-700 font-semibold">
                    {selectedJob.startedAt ? new Date(selectedJob.startedAt).toLocaleString() : '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Finished:</span>
                  <span className="font-mono text-slate-700 font-semibold">
                    {selectedJob.finishedAt ? new Date(selectedJob.finishedAt).toLocaleString() : 'In Progress...'}
                  </span>
                </div>
              </div>

              {/* Error Output */}
              {selectedJob.error && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-rose-600 uppercase tracking-wider block">
                    Execution Error
                  </span>
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 font-mono text-[11px] whitespace-pre-wrap max-h-36 overflow-y-auto">
                    {selectedJob.error}
                  </div>
                </div>
              )}

              {/* Details JSON */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    Payload & Details
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyDetails(
                        typeof selectedJob.details === 'string'
                          ? selectedJob.details
                          : JSON.stringify(selectedJob.details, null, 2)
                      )
                    }
                    className="text-[11px] text-purple-600 hover:text-purple-800 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied!' : 'Copy Payload'}</span>
                  </button>
                </div>
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl font-mono text-[11px] max-h-48 overflow-y-auto custom-scrollbar">
                  {selectedJob.details
                    ? typeof selectedJob.details === 'string'
                      ? (() => {
                          try {
                            return JSON.stringify(JSON.parse(selectedJob.details), null, 2);
                          } catch {
                            return selectedJob.details;
                          }
                        })()
                      : JSON.stringify(selectedJob.details, null, 2)
                    : 'No additional details recorded.'}
                </pre>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition cursor-pointer shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
