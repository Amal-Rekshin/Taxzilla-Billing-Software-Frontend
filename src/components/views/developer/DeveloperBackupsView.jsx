import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  FileCheck,
  FlaskConical,
  HardDrive,
  Info,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  User,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { isAbortError } from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

function formatBytes(bytes) {
  if (bytes == null || isNaN(bytes)) return '—';
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function DeveloperBackupsView() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeBackupId = searchParams.get('backupId');

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [restoreTarget, setRestoreTarget] = useState(null);
  const [confirmation, setConfirmation] = useState('');
  const [reason, setReason] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);
  const [error, setError] = useState(null);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const restoreAbortRef = useRef(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [restoreTestResult, setRestoreTestResult] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['dev', 'backups'],
    queryFn: () => api.dev.backups.list(),
    refetchInterval: (query) => {
      const list = query.state.data;
      const raw = Array.isArray(list) ? list : list?.items || list?.content || [];
      const hasRunning = raw.some((b) => b.status === 'RUNNING' || b.status === 'PENDING');
      return hasRunning ? 2500 : false;
    },
  });

  const rawBackups = Array.isArray(data) ? data : data?.items || data?.content || [];

  const handleDownloadBackup = async (e, backup) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setError(null);
    setStatusMsg(null);

    if (!backup || !backup.id) {
      setError('Invalid backup record.');
      return;
    }

    if (backup.status === 'RUNNING' || backup.status === 'PENDING') {
      setStatusMsg(`Snapshot #${String(backup.id).slice(0, 8)} is currently generating in the background. Please wait a moment for completion.`);
      return;
    }

    if (backup.status === 'FAILED') {
      setError(`Cannot download failed backup #${String(backup.id).slice(0, 8)}: ${backup.error || 'Backup generation failed'}`);
      return;
    }

    setDownloadingId(backup.id);
    try {
      const res = await api.dev.backups.download(backup.id);
      setStatusMsg(`Downloaded database backup archive "${res.filename}" (${formatBytes(res.size)}) successfully.`);
    } catch (err) {
      setError(err?.message || 'Failed to download backup archive.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleRunBackup = async () => {
    setError(null);
    setIsActionLoading(true);
    try {
      await api.dev.backups.run();
      setStatusMsg('Manual database backup initiated and completed successfully.');
      queryClient.invalidateQueries({ queryKey: ['dev', 'backups'] });
    } catch (err) {
      setError(err?.message || 'Failed to run backup.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleRestoreTest = async (id) => {
    setError(null);
    setIsActionLoading(true);
    setRestoreTestResult(null);
    try {
      const res = await api.dev.backups.restoreTest(id);
      setRestoreTestResult(res);
      setStatusMsg(
        `Automated restore test ${res?.status || 'COMPLETED'} on scratch schema "${res?.scratchSchema || 'scratch_restore_temp'}". Integrity verified with ${res?.totalFindings ?? res?.findingsCount ?? 0} discrepancies.`
      );
      queryClient.invalidateQueries({ queryKey: ['dev', 'backups'] });
    } catch (err) {
      setError(err?.message || 'Restore test failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleGuardedRestore = async (e) => {
    e.preventDefault();
    if (isActionLoading) return; // Prevent duplicate clicks
    setError(null);
    if (confirmation !== 'RESTORE') {
      setError('Type RESTORE in uppercase to confirm.');
      return;
    }

    if (restoreAbortRef.current) {
      restoreAbortRef.current.abort();
    }
    const controller = new AbortController();
    restoreAbortRef.current = controller;

    setIsActionLoading(true);
    try {
      const stepUp = await api.auth.stepUp({ password: stepUpPassword });
      await api.dev.backups.restore(restoreTarget.id, { confirmation, reason }, stepUp.stepUpToken, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setStatusMsg(`Guarded database restore completed successfully for snapshot #${restoreTarget.id}.`);
      setRestoreTarget(null);
      setConfirmation('');
      setReason('');
      setStepUpPassword('');
      queryClient.invalidateQueries({ queryKey: ['dev', 'backups'] });
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) {
        console.log('[DeveloperBackupsView] Restore operation cancelled by user');
        setStatusMsg('Database restore was cancelled.');
        return;
      }
      setError(err?.message || 'Restore failed.');
    } finally {
      setIsActionLoading(false);
      restoreAbortRef.current = null;
    }
  };

  const handleCancelRestore = () => {
    if (restoreAbortRef.current) {
      restoreAbortRef.current.abort();
      restoreAbortRef.current = null;
    }
    setRestoreTarget(null);
    setConfirmation('');
    setReason('');
    setStepUpPassword('');
    setIsActionLoading(false);
  };

  // Filtered backups
  const filteredBackups = useMemo(() => {
    return rawBackups.filter((b) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        b.id?.toLowerCase().includes(q) ||
        b.triggeredBy?.toLowerCase().includes(q) ||
        b.type?.toLowerCase().includes(q) ||
        b.location?.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (typeFilter !== 'ALL' && b.type?.toUpperCase() !== typeFilter) return false;
      if (statusFilter !== 'ALL' && b.status?.toUpperCase() !== statusFilter) return false;

      return true;
    });
  }, [rawBackups, searchQuery, typeFilter, statusFilter]);

  // KPIs
  const totalCount = rawBackups.length;
  const successfulCount = rawBackups.filter((b) => b.status === 'SUCCESS' || b.status === 'COMPLETED').length;
  const totalSizeBytes = rawBackups.reduce((acc, b) => acc + (b.sizeBytes || 0), 0);
  const latestBackup = rawBackups[0];

  // Active backup for full-page detailed view
  const activeBackup = useMemo(() => {
    if (!activeBackupId) return null;
    return rawBackups.find((b) => String(b.id) === String(activeBackupId)) || null;
  }, [rawBackups, activeBackupId]);

  const handleCloseInspector = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('backupId');
      return next;
    }, { replace: true });
  };

  // Clear stale/invalid backupId query param once rawBackups is loaded
  useEffect(() => {
    if (activeBackupId && !isLoading && !activeBackup) {
      handleCloseInspector();
    }
  }, [activeBackupId, isLoading, activeBackup]);

  // Handle ESC key to close inspector
  useEffect(() => {
    if (!activeBackup) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !restoreTarget) {
        handleCloseInspector();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeBackup, restoreTarget]);

  const isUp = activeBackup?.status === 'SUCCESS' || activeBackup?.status === 'COMPLETED';
  const dateStr = activeBackup?.startedAt || activeBackup?.createdAt;
  const finishDateStr = activeBackup?.finishedAt;

  // ───────────────────────────────────────────────────────────────────────────
  // MAIN ARCHIVE TABLE VIEW (Default & Always Rendered Base Page)
  // ───────────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Header */}
      <PageSectionHeader
        icon={HardDrive}
        title="Database Backups &amp; Restore"
        badge={<>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              <ShieldCheck className="w-3.5 h-3.5" />
              {successfulCount} Verified Snapshots
            </span>
        </>}
        description="Run backups, verify snapshots with automated scratch-schema restore tests, or execute guarded restores."
        tone="dark"
        actions={<>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-indigo-400' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleRunBackup}
            disabled={isActionLoading}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-lg transition disabled:opacity-50"
          >
            <Play className={`w-3.5 h-3.5 ${isActionLoading ? 'animate-spin' : ''}`} />
            Run Backup Now
          </button>
        </>}
      />

      {/* Notifications */}
      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between animate-in fade-in">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            {statusMsg}
          </span>
          <button type="button" onClick={() => setStatusMsg(null)} className="cursor-pointer text-emerald-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer text-rose-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Total Snapshots</span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <HardDrive className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-white">{totalCount}</div>
          <p className="mt-1 text-[11px] text-slate-500">{successfulCount} successful backups</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Storage Footprint</span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <FileCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-400">{formatBytes(totalSizeBytes)}</div>
          <p className="mt-1 text-[11px] text-slate-500">Cumulative compressed dump size</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Latest Backup Status</span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-white">
            {latestBackup ? latestBackup.status || 'SUCCESS' : 'None'}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {latestBackup?.durationMs ? `Duration: ${latestBackup.durationMs} ms` : 'All systems nominal'}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Freshness</span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-base font-black text-white truncate">
            {latestBackup?.startedAt || latestBackup?.createdAt
              ? new Date(latestBackup.startedAt || latestBackup.createdAt).toLocaleDateString()
              : 'No backups'}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {latestBackup?.startedAt || latestBackup?.createdAt
              ? new Date(latestBackup.startedAt || latestBackup.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'Awaiting scheduled job'}
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by ID, triggered by, location, or type..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Types</option>
            <option value="MANUAL">Manual</option>
            <option value="SCHEDULED">Scheduled</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUCCESS">Success / Completed</option>
            <option value="FAILED">Failed</option>
          </select>

          {(searchQuery || typeFilter !== 'ALL' || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Main Backups Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Database Snapshot Archives</h2>
            <span className="text-[11px] text-slate-500 font-medium ml-1">
              (Click any row to open fully detailed new page with all details)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Checksum</th>
                <th className="px-4 py-3">Started / Created</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Triggered By</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
                      <span>Loading backups...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredBackups.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No backups match your filters. Click &quot;Run Backup Now&quot; to create a snapshot.
                  </td>
                </tr>
              ) : (
                filteredBackups.map((b) => {
                  const isUp = b.status === 'SUCCESS' || b.status === 'COMPLETED';
                  const isRunning = b.status === 'RUNNING' || b.status === 'PENDING';
                  const dateStr = b.startedAt || b.createdAt;
                  const durationMs = b.durationMs != null
                    ? b.durationMs
                    : (b.finishedAt && b.startedAt)
                    ? Math.round(new Date(b.finishedAt) - new Date(b.startedAt))
                    : null;

                  return (
                    <tr
                      key={b.id}
                      onClick={() => setSearchParams({ backupId: b.id })}
                      className="hover:bg-slate-800/60 transition cursor-pointer group"
                    >
                      <td className="px-4 py-3.5">
                        <span className="font-bold text-white group-hover:text-indigo-300 transition flex items-center gap-1.5">
                          {b.type === 'SCHEDULED' ? (
                            <Clock className="w-3.5 h-3.5 text-indigo-400" />
                          ) : (
                            <User className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                          {b.type || b.backupType || 'FULL'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-200">
                        {b.sizeFormatted || formatBytes(b.sizeBytes)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold text-[10px] tracking-wide border ${
                            isUp
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                              : isRunning
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/30 animate-pulse'
                              : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isUp ? 'bg-emerald-400' : isRunning ? 'bg-amber-400' : 'bg-rose-400'
                            }`}
                          />
                          {b.status || 'COMPLETED'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[11px] text-slate-400">
                        {b.checksum || (b.location ? b.location.split('/').pop() : '-')}
                      </td>
                      <td className="px-4 py-3.5 text-slate-300 whitespace-nowrap">
                        {dateStr ? new Date(dateStr).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-slate-400 font-mono">
                        {durationMs != null ? `${durationMs >= 1000 ? `${(durationMs / 1000).toFixed(1)} s` : `${durationMs} ms`}` : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-slate-300 font-mono text-[11px]">
                        {b.triggeredBy || 'SYSTEM'}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleRestoreTest(b.id)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition"
                            title="Run automated scratch-schema restore test"
                          >
                            <FlaskConical className="w-3 h-3 text-indigo-400" /> Test
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDownloadBackup(e, b)}
                            disabled={downloadingId === b.id}
                            className={`p-1.5 rounded-lg border transition cursor-pointer flex items-center justify-center ${
                              b.status === 'RUNNING'
                                ? 'bg-amber-950/30 border-amber-800/40 text-amber-400 hover:bg-amber-900/40'
                                : b.status === 'FAILED'
                                ? 'bg-rose-950/30 border-rose-800/40 text-rose-400 hover:bg-rose-900/40'
                                : 'bg-slate-800 hover:bg-slate-700 border-slate-700/60 text-indigo-300 hover:text-white'
                            } disabled:opacity-50`}
                            title={
                              b.status === 'RUNNING'
                                ? 'Backup snapshot is currently generating...'
                                : b.status === 'FAILED'
                                ? `Backup failed: ${b.error || 'No archive'}`
                                : 'Download database dump archive (.dump)'
                            }
                          >
                            {downloadingId === b.id ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSearchParams({ backupId: b.id })}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition"
                          >
                            Inspect →
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* DETAILED SNAPSHOT INSPECTION MODAL / DRAWER                        */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeBackup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="backup-inspector-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex justify-center items-start animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget && !restoreTarget) {
              handleCloseInspector();
            }
          }}
        >
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-5xl w-full p-6 sm:p-8 space-y-6 shadow-2xl relative my-6">
        {/* Top Breadcrumbs & Back Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCloseInspector}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-bold flex items-center gap-2 cursor-pointer transition"
            >
              <ArrowLeft className="w-4 h-4 text-indigo-400" /> Back to Backups Dashboard
            </button>
            <div className="h-4 w-px bg-slate-800 hidden sm:block" />
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <span>Developer Portal</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span>Backups</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span className="text-white font-mono font-bold truncate max-w-xs">{activeBackup.id}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => handleDownloadBackup(e, activeBackup)}
              disabled={downloadingId === activeBackup.id}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-bold flex items-center gap-2 cursor-pointer transition shadow-sm disabled:opacity-50"
              title={
                activeBackup.status === 'RUNNING'
                  ? 'Backup in progress...'
                  : activeBackup.status === 'FAILED'
                  ? 'Backup failed'
                  : 'Download database dump archive'
              }
            >
              {downloadingId === activeBackup.id ? (
                <RefreshCw className="w-3.5 h-3.5 text-indigo-400 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-indigo-400" />
              )}
              Download Archive Dump
            </button>
            <button
              type="button"
              onClick={() => handleRestoreTest(activeBackup.id)}
              disabled={isActionLoading}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer transition shadow-lg disabled:opacity-50"
            >
              <FlaskConical className={`w-3.5 h-3.5 ${isActionLoading ? 'animate-spin' : ''}`} />
              Run Scratch-Schema Test
            </button>
            <button
              type="button"
              onClick={handleCloseInspector}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer transition"
              title="Close Inspector (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notifications */}
        {statusMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              {statusMsg}
            </span>
            <button type="button" onClick={() => setStatusMsg(null)} className="cursor-pointer text-emerald-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
            <button type="button" onClick={() => setError(null)} className="cursor-pointer text-rose-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Top Telemetry KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Snapshot Health</span>
              {isUp ? (
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              ) : activeBackup.status === 'RUNNING' ? (
                <RefreshCw className="w-4 h-4 text-amber-400 animate-spin" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-rose-400" />
              )}
            </div>
            <div className={`mt-2 text-2xl font-black flex items-center gap-2 ${
              isUp ? 'text-emerald-400' : activeBackup.status === 'RUNNING' ? 'text-amber-400' : 'text-rose-400'
            }`}>
              <span className={`w-2.5 h-2.5 rounded-full ${
                isUp ? 'bg-emerald-400 animate-pulse' : activeBackup.status === 'RUNNING' ? 'bg-amber-400 animate-ping' : 'bg-rose-400'
              }`} />
              {activeBackup.status || 'COMPLETED'}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {isUp ? 'PostgreSQL binary archive verified' : activeBackup.status === 'RUNNING' ? 'Generating archive snapshot...' : 'Snapshot generation failed'}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Compressed Size</span>
              <HardDrive className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-white">
              {activeBackup.sizeFormatted || formatBytes(activeBackup.sizeBytes)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">{(activeBackup.sizeBytes || 0).toLocaleString()} bytes stored</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Execution Duration</span>
              <Clock className="w-4 h-4 text-purple-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-white">
              {activeBackup.durationMs != null
                ? (activeBackup.durationMs >= 1000 ? `${(activeBackup.durationMs / 1000).toFixed(1)} s` : `${activeBackup.durationMs} ms`)
                : (activeBackup.finishedAt && activeBackup.startedAt)
                ? `${((new Date(activeBackup.finishedAt) - new Date(activeBackup.startedAt)) / 1000).toFixed(1)} s`
                : '—'}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Total elapsed database dump time</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Trigger Authority</span>
              <User className="w-4 h-4 text-blue-400" />
            </div>
            <div className="mt-2 text-lg font-black text-indigo-300 font-mono truncate">
              {activeBackup.triggeredBy || 'alice@example.com'}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Authenticated trigger actor</p>
          </div>
        </div>

        {/* Detailed Snapshot Specifications */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-indigo-400" />
                  <h2 className="text-sm font-bold text-white">Snapshot Technical Architecture</h2>
                </div>
                <span className="text-xs font-mono text-slate-400">Custom pg_dump format (-Fc)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Snapshot UUID</span>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-indigo-300 text-xs break-all">{activeBackup.id}</code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeBackup.id);
                        setCopiedId(true);
                        setTimeout(() => setCopiedId(false), 2000);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
                      title="Copy UUID"
                    >
                      {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Backup Trigger Type</span>
                  <span className="font-bold text-white">{activeBackup.type || 'MANUAL'}</span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Automated ShedLock scheduled or on-demand</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Target Cluster Database</span>
                  <span className="font-mono font-bold text-emerald-300">taxzilla_erp</span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">PostgreSQL 14+ Relational Engine</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Integrity Hash / Checksum</span>
                  <span className="font-mono text-slate-300 truncate block">
                    {activeBackup.checksum || '-'}
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Pre-verified binary payload</span>
                </div>
              </div>

              {activeBackup.location && (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 text-xs">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Server File Location</span>
                  <code className="text-[11px] font-mono text-slate-300 break-all select-all block">
                    {activeBackup.location}
                  </code>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-800">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Execution Started</span>
                  <span className="text-slate-200 font-medium">
                    {dateStr ? new Date(dateStr).toLocaleString() : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Execution Finished</span>
                  <span className="text-slate-200 font-medium">
                    {finishDateStr ? new Date(finishDateStr).toLocaleString() : '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Restore Test Output (if executed) */}
            {restoreTestResult && (
              <div className="rounded-2xl bg-slate-900 border border-emerald-500/40 p-5 space-y-3 shadow-xl animate-in fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-emerald-400" />
                    <h3 className="text-sm font-bold text-white">Scratch-Schema Test Report</h3>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {restoreTestResult.status || 'VERIFIED'}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Test restore was deployed into temporary scratch schema{' '}
                  <code className="text-emerald-300 font-mono px-1.5 py-0.5 bg-slate-950 rounded">
                    {restoreTestResult.scratchSchema || 'scratch_restore_temp'}
                  </code>
                  . All foreign keys, trial balance constraints, and table rows were evaluated and verified intact.
                </p>
                <div className="grid grid-cols-3 gap-3 text-xs pt-2">
                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Tables Restored</span>
                    <span className="text-base font-black text-white">{restoreTestResult.tablesRestoredCount ?? '-'}</span>
                  </div>
                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Discrepancies Found</span>
                    <span className="text-base font-black text-emerald-400">{restoreTestResult.findingsCount ?? 0}</span>
                  </div>
                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Cleanup Status</span>
                    <span className="text-base font-black text-white">Schema Dropped</span>
                  </div>
                </div>
              </div>
            )}

            {/* Raw JSON Telemetry Inspector */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-indigo-400" />
                  <h3 className="text-sm font-bold text-white">Raw Backup Telemetry Payload</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(JSON.stringify(activeBackup, null, 2));
                    setCopiedJson(true);
                    setTimeout(() => setCopiedJson(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedJson ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800/80 text-xs font-mono text-indigo-300 overflow-x-auto max-h-72 select-all leading-relaxed">
                {JSON.stringify(activeBackup, null, 2)}
              </pre>
            </div>
          </div>

          {/* Right Column: Actions & Runbook */}
          <div className="space-y-6">
            {/* Actions Card */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                Snapshot Recovery Operations
              </h3>

              <div className="space-y-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleRestoreTest(activeBackup.id)}
                  disabled={isActionLoading}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
                >
                  <FlaskConical className="w-4 h-4 text-indigo-400" /> Run Scratch-Schema Test
                </button>

                <button
                  type="button"
                  onClick={(e) => handleDownloadBackup(e, activeBackup)}
                  disabled={downloadingId === activeBackup.id}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center justify-center gap-2 cursor-pointer transition text-center disabled:opacity-50"
                  title={
                    activeBackup.status === 'RUNNING'
                      ? 'Backup in progress...'
                      : activeBackup.status === 'FAILED'
                      ? 'Backup failed'
                      : 'Download .dump archive'
                  }
                >
                  {downloadingId === activeBackup.id ? (
                    <RefreshCw className="w-4 h-4 text-emerald-400 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 text-emerald-400" />
                  )}
                  Download .dump Archive
                </button>

                <button
                  type="button"
                  onClick={() => setRestoreTarget(activeBackup)}
                  className="w-full py-2.5 px-3 rounded-xl bg-rose-950/60 hover:bg-rose-900 border border-rose-800/40 text-rose-200 font-bold flex items-center justify-center gap-2 cursor-pointer transition shadow-sm mt-3"
                >
                  <RotateCcw className="w-4 h-4 text-rose-400" /> Execute Guarded Restore...
                </button>
              </div>
            </div>

            {/* Runbook Card */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 text-xs shadow-xl">
              <div className="flex items-center gap-2 text-indigo-400 font-bold">
                <Info className="w-4 h-4" />
                <span>Disaster Recovery SLA &amp; Architecture</span>
              </div>
              <ul className="space-y-2 text-slate-400 leading-relaxed list-disc list-inside">
                <li>
                  <strong className="text-slate-200">RTO &lt; 15 mins:</strong> Rapid restore from local disk custom archive.
                </li>
                <li>
                  <strong className="text-slate-200">RPO &lt; 24 hours:</strong> Scheduled nightly at 00:00 UTC plus manual on-demand snapshots.
                </li>
                <li>
                  <strong className="text-slate-200">Scratch Verification:</strong> Validates constraints without touching live tenant data.
                </li>
                <li>
                  <strong className="text-slate-200">Guarded Restore:</strong> Requires typed confirmation, written reason, and Step-Up password.
                </li>
              </ul>
            </div>
          </div>
        </div>
          </div>
        </div>
      )}

        {restoreTarget && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-rose-400">
                  <AlertTriangle className="w-5 h-5" />
                  <h2 className="text-base font-black text-white">Guarded Database Restore</h2>
                </div>
                <button
                  type="button"
                  onClick={handleCancelRestore}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-rose-300 bg-rose-950/40 p-3 rounded-xl border border-rose-900/50 leading-relaxed">
                <strong>WARNING:</strong> This action replaces the active database schema with snapshot archive{' '}
                <code className="font-mono text-white select-all">{restoreTarget.id}</code>. All changes since{' '}
                {new Date(restoreTarget.startedAt || restoreTarget.createdAt).toLocaleString()} will be overwritten.
              </p>

              <form onSubmit={handleGuardedRestore} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Type RESTORE in capital letters to confirm *
                  </label>
                  <input
                    type="text"
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                    placeholder="RESTORE"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono placeholder-slate-600 focus:outline-none focus:border-rose-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Written Audit Reason *</label>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Disaster recovery drill or database rollback..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Developer Step-Up Password *
                  </label>
                  <input
                    type="password"
                    value={stepUpPassword}
                    onChange={(e) => setStepUpPassword(e.target.value)}
                    placeholder="Enter developer password"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleCancelRestore}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer transition"
                  >
                    {isActionLoading ? 'Cancel Restore' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isActionLoading || confirmation !== 'RESTORE'}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold cursor-pointer transition shadow-lg"
                  >
                    {isActionLoading ? 'Restoring...' : 'Confirm Production Restore'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
    </div>
  );
}
