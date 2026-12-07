import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  HardDrive,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  X
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DatabaseBackupsView() {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);

  // Step-up modal for manual backup
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isTriggering, setIsTriggering] = useState(false);
  const [modalError, setModalError] = useState(null);

  // Restore command modal / popup
  const [restoreModalBackup, setRestoreModalBackup] = useState(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Track downloading / deleting state per id
  const [downloadingId, setDownloadingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const fetchBackups = useCallback(async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    setError(null);
    try {
      const data = await api.super.backups.list();
      setBackups(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!isBackground) {
        setError(err?.message || 'Failed to load backup logs from server');
      }
    } finally {
      if (!isBackground) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBackups();
  }, [fetchBackups]);

  // Auto-poll every 2 seconds whenever any backup is RUNNING
  const hasRunningBackup = backups.some((b) => b.status === 'RUNNING');
  useEffect(() => {
    if (!hasRunningBackup) return;
    const interval = setInterval(() => {
      fetchBackups(true);
    }, 2000);
    return () => clearInterval(interval);
  }, [hasRunningBackup, fetchBackups]);

  const handleRunBackup = async (e) => {
    e.preventDefault();
    if (!password) {
      setModalError('Super Admin password is required to confirm backup execution.');
      return;
    }

    setIsTriggering(true);
    setModalError(null);

    try {
      // 1. Obtain Step-Up Token
      const stepUpRes = await api.auth.stepUp(password);
      const stepUpToken = stepUpRes?.stepUpToken;

      // 2. Trigger manual backup
      await api.super.backups.run(stepUpToken);
      setIsModalOpen(false);
      setPassword('');
      setActionNotice('Backup run started in background. Telemetry is polling live...');
      setTimeout(() => setActionNotice(null), 5000);
      await fetchBackups(true);
    } catch (err) {
      setModalError(err?.message || 'Failed to authenticate step-up or trigger backup');
    } finally {
      setIsTriggering(false);
    }
  };

  const handleDownload = async (backup) => {
    try {
      setDownloadingId(backup.id);
      await api.super.backups.download(backup.id);
    } catch (err) {
      alert(err.message || 'Failed to download backup file');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (backup) => {
    if (!window.confirm(`Are you sure you want to delete backup snapshot from ${new Date(backup.startedAt).toLocaleString()}? This action cannot be undone.`)) {
      return;
    }

    try {
      setDeletingId(backup.id);
      await api.super.backups.delete(backup.id);
      setBackups((prev) => prev.filter((b) => b.id !== backup.id));
      setActionNotice('Backup record removed successfully.');
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err) {
      alert(err.message || 'Failed to delete backup');
    } finally {
      setDeletingId(null);
    }
  };

  // Metrics calculation
  const totalSizeBytes = backups.reduce((acc, b) => (b.status === 'SUCCESS' && b.sizeBytes ? acc + b.sizeBytes : acc), 0);
  const totalSizeMB = (totalSizeBytes / (1024 * 1024)).toFixed(1);
  const lastSuccess = backups.find((b) => b.status === 'SUCCESS');
  const lastRunTime = lastSuccess ? new Date(lastSuccess.finishedAt || lastSuccess.startedAt).toLocaleString() : 'No successful run yet';

  return (
    <div className="w-full min-h-full bg-slate-50/50 space-y-4 font-sans">
      {/* Top Header Card */}
      <PageSectionHeader
        icon={Database}
        title="Database Backups & Disaster Recovery"
        description="Automated PostgreSQL custom dumps, point-in-time recovery compliance, on-demand snapshots, and download capabilities."
        actions={<>
          <button
            type="button"
            onClick={() => fetchBackups(false)}
            disabled={loading}
            className="p-2 sm:p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer shadow-2xs"
            title="Refresh Backups"
          >
            <RefreshCw className={`w-4 h-4 ${loading || hasRunningBackup ? 'animate-spin text-[#753C8D]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setPassword('');
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Run Backup Now</span>
          </button>
        </>}
      />

      {actionNotice && (
        <div className="bg-purple-50 border border-purple-200 text-[#753C8D] px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#753C8D]" />
            <span>{actionNotice}</span>
          </div>
          <button type="button" onClick={() => setActionNotice(null)} className="text-slate-400 hover:text-slate-600 text-base leading-none">
            ×
          </button>
        </div>
      )}

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Last Successful Backup */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Latest Snapshot</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-[#548021] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
            {lastSuccess ? new Date(lastSuccess.startedAt).toLocaleDateString() : 'None Yet'}
          </div>
          <p className="text-[11px] text-slate-500 truncate">
            {lastSuccess ? `Finished at ${new Date(lastSuccess.finishedAt || lastSuccess.startedAt).toLocaleTimeString()}` : 'Run backup to seed'}
          </p>
        </div>

        {/* Card 2: Schedule & SLA */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Automated Schedule</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-[#753C8D] flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-sm sm:text-base font-bold text-slate-900">02:00 AM IST Daily</div>
          <p className="text-[11px] text-slate-500">30-day automatic disk retention</p>
        </div>

        {/* Card 3: Disk Storage Used */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Storage Volume</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
              <HardDrive className="w-4 h-4" />
            </div>
          </div>
          <div className="text-sm sm:text-base font-bold text-slate-900">{totalSizeMB} MB</div>
          <p className="text-[11px] text-slate-500">{backups.filter((b) => b.status === 'SUCCESS').length} valid snapshots stored</p>
        </div>

        {/* Card 4: Backup Engine */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Engine & Compression</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Terminal className="w-4 h-4" />
            </div>
          </div>
          <div className="text-sm sm:text-base font-bold text-slate-900">pg_dump (Custom -Fc)</div>
          <p className="text-[11px] text-slate-500">Zlib binary block compressed</p>
        </div>
      </div>

      {/* POLICY & RUNBOOK NOTICE CARD */}
      <div className="bg-white p-5 rounded-2xl border border-purple-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#753C8D]" />
            <span className="font-bold text-xs text-slate-900 uppercase tracking-wider">
              Automatic Backup Policy & Retention
            </span>
          </div>
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
            The platform automatically runs custom format <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-800 font-mono text-[11px]">pg_dump -F c</code> every morning at <strong>02:00 IST</strong> into the secure storage directory. Backups are retained on disk for <strong>30 days</strong>. If a scheduled run fails or exceeds the 26-hour freshness threshold, critical alerts are dispatched to all Super Admins.
          </p>
        </div>

        <Link
          to="/super-admin/help?slug=restore-backup"
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-[#753C8D] text-xs font-bold transition whitespace-nowrap self-start md:self-auto cursor-pointer shadow-2xs"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>View Restore Runbook</span>
          <ExternalLink className="w-3 h-3 ml-0.5 opacity-60" />
        </Link>
      </div>

      {/* BACKUPS HISTORY TABLE CARD */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Backup Snapshots Ledger</h2>
            <p className="text-xs text-slate-500">Complete immutable record of all automatic and manual point-in-time snapshots.</p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
            {backups.length} Records
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-8 h-8 border-3 border-[#753C8D] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-semibold text-slate-500">Loading backup history...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-700 text-xs font-medium space-y-2">
            <AlertTriangle className="w-6 h-6 mx-auto text-rose-500" />
            <div>{error}</div>
            <button
              type="button"
              onClick={() => fetchBackups(false)}
              className="mt-2 px-3 py-1.5 bg-white border border-rose-200 rounded-lg text-xs font-semibold hover:bg-rose-50 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : backups.length === 0 ? (
          <div className="p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-purple-50 text-[#753C8D] flex items-center justify-center mx-auto border border-purple-100">
              <Database className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-800">No backup runs recorded yet</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Automatic backups run daily at 02:00 IST. You can also trigger an immediate manual snapshot right now.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setPassword('');
                setIsModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Trigger Initial Backup</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold tracking-tight">
                  <th className="py-3.5 px-4">Started At</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">Size</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Duration</th>
                  <th className="py-3.5 px-4">Triggered By</th>
                  <th className="py-3.5 px-4">Location / File</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.map((b) => {
                  const isSuccess = b.status === 'SUCCESS';
                  const isRunning = b.status === 'RUNNING';

                  return (
                    <tr key={b.id} className="hover:bg-slate-50/60 transition">
                      <td className="py-3.5 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        <div>{new Date(b.startedAt).toLocaleDateString()}</div>
                        <div className="text-[10px] text-slate-400 font-normal">
                          {new Date(b.startedAt).toLocaleTimeString()}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            b.type === 'SCHEDULED'
                              ? 'bg-purple-50 text-[#753C8D] border-purple-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}
                        >
                          {b.type}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {b.sizeBytes != null ? `${(b.sizeBytes / (1024 * 1024)).toFixed(2)} MB` : '-'}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                            isSuccess
                              ? 'bg-[#85C041]/15 text-[#548021] border-[#85C041]/30'
                              : isRunning
                              ? 'bg-amber-50 text-amber-700 border-amber-200 animate-pulse'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {isRunning && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />}
                          {isSuccess && <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]" />}
                          {b.status}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {b.durationMs != null ? `${(b.durationMs / 1000).toFixed(1)}s` : '-'}
                      </td>

                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap font-medium">
                        {b.triggeredBy || 'SYSTEM'}
                      </td>

                      <td className="py-3.5 px-4 max-w-xs truncate text-slate-500 font-mono text-[11px]">
                        {b.error ? (
                          <span className="text-rose-600 font-semibold truncate block" title={b.error}>
                            {b.error}
                          </span>
                        ) : (
                          <span className="truncate block text-slate-600" title={b.location || ''}>
                            {b.location ? b.location.split('/').pop() : '-'}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {isSuccess && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDownload(b)}
                                disabled={downloadingId === b.id}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition cursor-pointer shadow-2xs"
                                title="Download .dump file"
                              >
                                {downloadingId === b.id ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#753C8D]" />
                                ) : (
                                  <Download className="w-3.5 h-3.5 text-[#753C8D]" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setRestoreModalBackup(b);
                                  setCopiedCmd(false);
                                }}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition cursor-pointer shadow-2xs"
                                title="View Restore Command"
                              >
                                <Terminal className="w-3.5 h-3.5 text-slate-600" />
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDelete(b)}
                            disabled={deletingId === b.id}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition cursor-pointer shadow-2xs"
                            title="Delete backup record"
                          >
                            {deletingId === b.id ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin text-rose-600" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* STEP-UP CONFIRMATION MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center border border-purple-100">
                  <Lock className="w-5 h-5 text-[#753C8D]" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Step-Up Authentication</h2>
                  <p className="text-xs text-slate-500">Confirm password to trigger database snapshot</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleRunBackup} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Super Admin Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your current password..."
                    className="w-full text-xs rounded-xl border border-slate-300 pr-9 px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#753C8D] text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold text-xs hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isTriggering}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-semibold text-xs shadow-sm hover:shadow transition disabled:opacity-50 cursor-pointer"
                >
                  {isTriggering ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Verifying & Running...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Authorize & Run Backup</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESTORE COMMAND POPUP MODAL */}
      {restoreModalBackup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center border border-purple-100">
                  <Terminal className="w-5 h-5 text-[#753C8D]" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Database Restoration Command</h2>
                  <p className="text-xs text-slate-500">Run via terminal to restore this exact snapshot</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRestoreModalBackup(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                To restore this backup into your PostgreSQL instance, run the standard <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-800">pg_restore</code> utility with cleanup flag:
              </p>

              <div className="relative p-3 bg-slate-900 text-purple-200 font-mono text-[11px] rounded-xl overflow-x-auto select-all">
                <code>
                  {`pg_restore -h localhost -p 5432 -U postgress -d taxzilla_erp -c --clean --if-exists "${restoreModalBackup.location || 'taxzilla_backup.dump'}"`}
                </code>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-400">
                  Password: <code className="font-mono text-slate-700">2805</code> (or standard PGPASSWORD env)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const cmd = `pg_restore -h localhost -p 5432 -U postgress -d taxzilla_erp -c --clean --if-exists "${restoreModalBackup.location || 'taxzilla_backup.dump'}"`;
                    navigator.clipboard.writeText(cmd);
                    setCopiedCmd(true);
                    setTimeout(() => setCopiedCmd(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-lg shadow-2xs transition cursor-pointer"
                >
                  {copiedCmd ? <Check className="w-3.5 h-3.5 text-[#85C041]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCmd ? 'Copied Command!' : 'Copy Command'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
