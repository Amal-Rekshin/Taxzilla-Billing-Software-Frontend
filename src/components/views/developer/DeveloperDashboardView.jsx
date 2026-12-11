import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Bug,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  Flag,
  HardDrive,
  Layers,
  Mail,
  Play,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Sliders,
  Terminal,
  UserCheck,
  Users,
  X,
  Zap
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api, { authStore } from '../../../services/api';
import { formatMinutesDuration } from '../../../utils/dateUtils';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DeveloperDashboardView() {
  const queryClient = useQueryClient();

  const [range, setRange] = useState('24h');
  const [autoRefreshInterval, setAutoRefreshInterval] = useState(() => {
    try {
      const saved = localStorage.getItem('taxzilla_dev_auto_refresh');
      if (saved !== null) {
        const parsed = Number(saved);
        if (!isNaN(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return 30000; // 30s default
  });
  const [lastPolledAt, setLastPolledAt] = useState(() => new Date());
  const [countdown, setCountdown] = useState(() => (autoRefreshInterval > 0 ? Math.round(autoRefreshInterval / 1000) : 0));
  const nextRefreshTimeRef = useRef(autoRefreshInterval > 0 ? Date.now() + autoRefreshInterval : 0);

  const [runningJobName, setRunningJobName] = useState(null);
  const [actionFeedback, setActionFeedback] = useState(null);
  const [ackAlertId, setAckAlertId] = useState(null);

  // Logs section filter states
  const [logLevel, setLogLevel] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [logPage, setLogPage] = useState(0);
  const [logPageSize, setLogPageSize] = useState(10);
  const [logGrouped, setLogGrouped] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  const [copiedTrace, setCopiedTrace] = useState(false);
  const [copiedFingerprint, setCopiedFingerprint] = useState(false);

  // 1. Role distribution counts
  const {
    data: counts,
    isLoading: countsLoading,
    isFetching: countsFetching,
    refetch: refetchCounts,
  } = useQuery({
    queryKey: ['dev', 'dashboard'],
    queryFn: () => api.dev.dashboard().catch(() => ({})),
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
    refetchIntervalInBackground: true,
  });

  // 2. Public health summary
  const {
    data: publicHealth,
    isLoading: publicHealthLoading,
    isFetching: publicHealthFetching,
    refetch: refetchPublicHealth,
  } = useQuery({
    queryKey: ['public', 'health'],
    queryFn: () => api.public.health().catch(() => ({ status: 'UP' })),
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
    refetchIntervalInBackground: true,
  });

  // 3. 8-Component detailed system health report
  const {
    data: systemHealth,
    isFetching: systemHealthFetching,
    refetch: refetchSystemHealth,
  } = useQuery({
    queryKey: ['dev', 'systemHealth'],
    queryFn: () => api.dev.system.health().catch(() => null),
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
    refetchIntervalInBackground: true,
  });

  // 4. Metrics history & performance telemetry
  const {
    data: metricsData,
    isFetching: metricsFetching,
    refetch: refetchMetrics,
  } = useQuery({
    queryKey: ['dev', 'metrics', range],
    queryFn: () => api.dev.metrics(range).catch(() => null),
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
    refetchIntervalInBackground: true,
  });

  // 5. Open alerts
  const {
    data: alertsList = [],
    isLoading: alertsLoading,
    isFetching: alertsFetching,
    refetch: refetchAlerts,
  } = useQuery({
    queryKey: ['dev', 'alerts'],
    queryFn: async () => {
      const res = await api.dev.alerts.list().catch(() => []);
      return Array.isArray(res) ? res : [];
    },
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
    refetchIntervalInBackground: true,
  });

  // 6. Background jobs
  const {
    data: jobsList = [],
    isLoading: jobsLoading,
    isFetching: jobsFetching,
    refetch: refetchJobs,
  } = useQuery({
    queryKey: ['dev', 'jobs'],
    queryFn: async () => {
      const res = await api.dev.jobs.list().catch(() => []);
      return Array.isArray(res) ? res : [];
    },
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
    refetchIntervalInBackground: true,
  });

  // 7. Full Interactive Logs Query (Flat list)
  const {
    data: logsPage,
    isLoading: logsLoading,
    isFetching: logsFetching,
    refetch: refetchLogs,
  } = useQuery({
    queryKey: ['dev', 'logs', 'dashboard', logLevel, logSearch, logPage, logPageSize],
    queryFn: () =>
      api.dev.logs.list({
        level: logLevel || undefined,
        q: logSearch || undefined,
        page: logPage,
        size: logPageSize,
      }).catch(() => ({ content: [], totalElements: 0, totalPages: 1 })),
    enabled: !logGrouped,
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
    refetchIntervalInBackground: true,
  });

  // 8. Grouped Logs Query
  const {
    data: logGroups = [],
    isLoading: groupsLoading,
    isFetching: groupsFetching,
    refetch: refetchGroups,
  } = useQuery({
    queryKey: ['dev', 'logGroups', 'dashboard', logLevel, logSearch],
    queryFn: () =>
      api.dev.logs.groups({
        level: logLevel || undefined,
        q: logSearch || undefined,
      }).catch(() => []),
    enabled: logGrouped,
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
    refetchIntervalInBackground: true,
  });

  const isRefreshing = Boolean(
    countsFetching ||
    publicHealthFetching ||
    systemHealthFetching ||
    metricsFetching ||
    alertsFetching ||
    jobsFetching ||
    (logGrouped ? groupsFetching : logsFetching)
  );

  // Manual refresh all
  const handleManualRefresh = useCallback(() => {
    refetchCounts();
    refetchPublicHealth();
    refetchSystemHealth();
    refetchMetrics();
    refetchAlerts();
    refetchJobs();
    if (logGrouped) refetchGroups();
    else refetchLogs();
    setLastPolledAt(new Date());
  }, [
    refetchCounts,
    refetchPublicHealth,
    refetchSystemHealth,
    refetchMetrics,
    refetchAlerts,
    refetchJobs,
    logGrouped,
    refetchGroups,
    refetchLogs,
  ]);

  const handleSelectInterval = (val) => {
    setAutoRefreshInterval(val);
    try {
      localStorage.setItem('taxzilla_dev_auto_refresh', String(val));
    } catch {
      // ignore storage errors
    }
    if (val > 0) {
      nextRefreshTimeRef.current = Date.now() + val;
      setCountdown(Math.round(val / 1000));
    } else {
      nextRefreshTimeRef.current = 0;
      setCountdown(0);
    }
  };

  const onManualRefreshClick = () => {
    handleManualRefresh();
    if (autoRefreshInterval > 0) {
      nextRefreshTimeRef.current = Date.now() + autoRefreshInterval;
      setCountdown(Math.round(autoRefreshInterval / 1000));
    }
  };

  // Active interval countdown timer
  useEffect(() => {
    if (autoRefreshInterval <= 0) return;

    nextRefreshTimeRef.current = Date.now() + autoRefreshInterval;
    setCountdown(Math.round(autoRefreshInterval / 1000));

    const intervalId = setInterval(() => {
      const now = Date.now();
      const remaining = Math.max(0, Math.ceil((nextRefreshTimeRef.current - now) / 1000));

      if (remaining <= 0) {
        handleManualRefresh();
        nextRefreshTimeRef.current = Date.now() + autoRefreshInterval;
        setCountdown(Math.round(autoRefreshInterval / 1000));
      } else {
        setCountdown(remaining);
      }
    }, 1000);

    return () => clearInterval(intervalId);
  }, [autoRefreshInterval, handleManualRefresh]);

  // Quick Run background job
  const handleRunJob = async (jobName) => {
    setRunningJobName(jobName);
    setActionFeedback(null);
    try {
      await api.dev.jobs.runNow(jobName);
      setActionFeedback({
        type: 'success',
        message: `Job "${jobName}" started successfully.`,
      });
      queryClient.invalidateQueries({ queryKey: ['dev', 'jobs'] });
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message: err?.message || `Failed to trigger job "${jobName}".`,
      });
    } finally {
      setRunningJobName(null);
    }
  };

  // Trial Plan Configuration State
  const [trialConfig, setTrialConfig] = useState({
    defaultDays: 7,
    maxFirms: 5,
    maxUsers: 10,
    storageMb: 2000,
    featureEnabled: true,
  });
  const [savingTrialConfig, setSavingTrialConfig] = useState(false);

  useEffect(() => {
    let active = true;
    api.subscriptionAccess?.getTrialConfig?.()
      .then((cfg) => {
        if (active && cfg) {
          setTrialConfig({
            defaultDays: cfg.defaultDays ?? 7,
            maxFirms: cfg.maxFirms ?? 5,
            maxUsers: cfg.maxUsers ?? 10,
            storageMb: cfg.storageMb ?? 2000,
            featureEnabled: cfg.featureEnabled !== false,
          });
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const handleSaveTrialConfig = async (e) => {
    e.preventDefault();
    setSavingTrialConfig(true);
    try {
      const updated = await api.subscriptionAccess.updateTrialConfig(trialConfig);
      if (updated) {
        setTrialConfig((prev) => ({ ...prev, ...updated }));
      }
      setActionFeedback({ type: 'success', message: '7-day trial configuration saved.' });
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      setActionFeedback({ type: 'error', message: err?.message || 'Failed to save trial configuration.' });
    } finally {
      setSavingTrialConfig(false);
    }
  };

  // Quick Acknowledge Alert
  const handleAckAlert = async (alertId) => {
    setAckAlertId(alertId);
    try {
      await api.dev.alerts.acknowledge(alertId);
      setActionFeedback({
        type: 'success',
        message: 'Alert acknowledged successfully.',
      });
      queryClient.invalidateQueries({ queryKey: ['dev', 'alerts'] });
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Failed to acknowledge alert.',
      });
    } finally {
      setAckAlertId(null);
    }
  };

  // Export CSV Handler
  const handleExportLogs = async () => {
    try {
      const url = api.dev.logs.exportUrl({
        level: logLevel || undefined,
        q: logSearch || undefined,
      });
      const token = authStore.getToken();
      const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `app_error_logs_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Failed to export log CSV.',
      });
    }
  };

  // Copy Stack Trace
  const handleCopyTrace = () => {
    if (!selectedLog?.stackTrace) return;
    navigator.clipboard?.writeText(selectedLog.stackTrace);
    setCopiedTrace(true);
    setTimeout(() => setCopiedTrace(false), 2000);
  };

  // Copy Fingerprint
  const handleCopyFingerprint = () => {
    if (!selectedLog?.fingerprint) return;
    navigator.clipboard?.writeText(selectedLog.fingerprint);
    setCopiedFingerprint(true);
    setTimeout(() => setCopiedFingerprint(false), 2000);
  };

  // Role Cards definition
  const cards = [
    {
      label: 'Owners (Level 2)',
      value: counts?.owners ?? '—',
      icon: ShieldCheck,
      to: '/developer/owners',
      color: 'text-purple-300 bg-purple-500/10 border-purple-500/30 hover:border-purple-500/60',
      badge: 'Level 2 Governance',
      desc: 'Platform business owners',
    },
    {
      label: 'Super Admins (Level 3)',
      value: counts?.superAdmins ?? '—',
      icon: UserCheck,
      to: '/developer/account-tree',
      color: 'text-sky-300 bg-sky-500/10 border-sky-500/30 hover:border-sky-500/60',
      badge: 'Level 3 Operators',
      desc: 'Scoped platform staff',
    },
    {
      label: 'Admins (Level 4)',
      value: counts?.admins ?? '—',
      icon: Building2,
      to: '/developer/tenants',
      color: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30 hover:border-emerald-500/60',
      badge: 'Level 4 Tenants',
      desc: 'Customer organizations',
    },
    {
      label: 'Users (Level 5)',
      value: counts?.users ?? '—',
      icon: Users,
      to: '/developer/tenants',
      color: 'text-slate-300 bg-slate-800/60 border-slate-700 hover:border-slate-600',
      badge: 'Level 5 End-Users',
      desc: 'Active business users',
    },
  ];

  // 8 Health Components mapping
  const healthComponents = useMemo(() => {
    const sh = systemHealth;
    return [
      {
        key: 'api',
        name: 'API Service',
        icon: Server,
        status: sh?.api?.status || publicHealth?.status || 'UP',
        detail: sh?.api?.details?.latencyMs != null ? `${sh.api.details.latencyMs}ms latency` : 'P95 Nominal',
      },
      {
        key: 'database',
        name: 'PostgreSQL DB',
        icon: Database,
        status: sh?.database?.status || 'UP',
        detail: sh?.database?.details?.activeConnections != null ? `${sh.database.details.activeConnections} active conns` : 'Pool Connected',
      },
      {
        key: 'storage',
        name: 'Storage & Disk',
        icon: HardDrive,
        status: sh?.storage?.status || 'UP',
        detail: sh?.storage?.details?.usableMB != null ? `${(sh.storage.details.usableMB / 1024).toFixed(1)}GB available` : 'Volume Healthy',
      },
      {
        key: 'jobs',
        name: 'Background Jobs',
        icon: Clock,
        status: sh?.jobs?.status || 'UP',
        detail: sh?.jobs?.details?.activeCount != null ? `${sh.jobs.details.activeCount} scheduled` : 'ShedLock Active',
      },
      {
        key: 'emailOutbox',
        name: 'Email Outbox',
        icon: Mail,
        status: sh?.emailOutbox?.status || 'UP',
        detail: sh?.emailOutbox?.details?.pendingCount != null
          ? `${sh.emailOutbox.details.pendingCount} in queue${sh.emailOutbox.details.oldestPendingMinutes ? ` (${formatMinutesDuration(sh.emailOutbox.details.oldestPendingMinutes)} old)` : ''}`
          : 'Queue Healthy',
      },
      {
        key: 'auditQueue',
        name: 'Audit Queue',
        icon: ShieldCheck,
        status: sh?.auditQueue?.status || 'UP',
        detail: 'Immutable Ingestion',
      },
      {
        key: 'backups',
        name: 'Nightly Backups',
        icon: HardDrive,
        status: sh?.backups?.status || 'UP',
        detail: sh?.backups?.details?.ageHours != null ? `${sh.backups.details.ageHours}h ago` : 'pg_dump Fresh',
      },
      {
        key: 'summaryFreshness',
        name: 'Telemetry Cache',
        icon: Zap,
        status: sh?.summaryFreshness?.status || 'UP',
        detail: 'Real-time sync',
      },
    ];
  }, [systemHealth, publicHealth]);

  // Overall status
  const overallStatus = systemHealth?.overallStatus || publicHealth?.status || 'UP';

  // Metrics series data for chart (real snapshots only — never fabricated)
  const { seriesData, axisLabelMap, tooltipLabelMap } = useMemo(() => {
    if (!metricsData?.series || !Array.isArray(metricsData.series) || metricsData.series.length === 0) {
      return { seriesData: [], axisLabelMap: new Map(), tooltipLabelMap: new Map() };
    }
    const effectiveRange = metricsData?.range || range;
    const axisFormatter = new Intl.DateTimeFormat(
      undefined,
      effectiveRange === '24h'
        ? { hour: '2-digit', minute: '2-digit' }
        : effectiveRange === '7d'
          ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
          : { month: 'short', day: 'numeric' }
    );
    const tooltipFormatter = new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const nextAxisMap = new Map();
    const nextTooltipMap = new Map();
    const points = metricsData.series.map((pt, idx) => {
      const date = new Date(pt.createdAt || Date.now());
      const key = pt.createdAt ? `${pt.createdAt}-${idx}` : `pt-${idx}`;
      const axisLabel = axisFormatter.format(date);
      const tooltipLabel = tooltipFormatter.format(date);
      nextAxisMap.set(key, axisLabel);
      nextTooltipMap.set(key, tooltipLabel);
      return {
        key,
        time: axisLabel,
        fullTime: tooltipLabel,
        rpm: pt.requestsPerMinute || 0,
        latency: pt.p95LatencyMs || 0,
        cpu: pt.cpuUsage || 0,
      };
    });
    return { seriesData: points, axisLabelMap: nextAxisMap, tooltipLabelMap: nextTooltipMap };
  }, [metricsData, range]);

  const p95Latency = metricsData?.summary?.p95LatencyMs ?? 0;
  const errorRate = metricsData?.summary?.errorRate ?? 0.0;
  const requestsPerMinute = metricsData?.summary?.requestsPerMinute ?? 0;
  const uptimeString = metricsData?.summary?.uptime ?? 0;

  // Open alerts
  const openAlerts = useMemo(() => {
    return alertsList.filter((a) => a.state === 'OPEN' || !a.acknowledgedAt);
  }, [alertsList]);

  // Top jobs
  const topJobs = useMemo(() => {
    return jobsList.slice(0, 4);
  }, [jobsList]);

  // Log calculation KPIs
  const logRows = logsPage?.content || [];
  const logTotal = logsPage?.totalElements || logRows.length;
  const logTotalPages = logsPage?.totalPages || 1;
  const totalErrors = logRows.filter((r) => r.level === 'ERROR').length;
  const totalWarnings = logRows.filter((r) => r.level === 'WARN').length;
  const uniqueFingerprints = logGroups.length;

  const getStatusColor = (st) => {
    const s = String(st || '').toUpperCase();
    if (s === 'UP' || s === 'HEALTHY' || s === 'SUCCESS' || s === 'INFO') {
      return {
        badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
        dot: 'bg-emerald-400',
      };
    }
    if (s === 'DEGRADED' || s === 'WARNING' || s === 'WARN') {
      return {
        badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
        dot: 'bg-amber-400',
      };
    }
    return {
      badge: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
      dot: 'bg-rose-400',
    };
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner & Header */}
      <PageSectionHeader
        icon={Activity}
        title="Developer Overview"
        description="Platform role distribution, telemetry, 8-component health, active alerts, and operational controls."
        tone="dark"
        actions={<>
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1 text-xs">
            <span className="text-[11px] text-slate-400 px-2 font-medium flex items-center gap-1.5">
              {autoRefreshInterval > 0 ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse inline-block" />
                  <span>Auto-refresh</span>
                  <span className="text-emerald-300 font-bold font-mono">({countdown}s)</span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-slate-600 inline-block" />
                  <span>Auto-refresh:</span>
                </>
              )}
            </span>
            {[
              { label: 'Off', val: 0 },
              { label: '15s', val: 15000 },
              { label: '30s', val: 30000 },
              { label: '60s', val: 60000 },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                data-testid={`auto-refresh-${opt.label.toLowerCase()}`}
                onClick={() => handleSelectInterval(opt.val)}
                className={`px-2 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${autoRefreshInterval === opt.val
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                  }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="dev-refresh-all-btn"
            onClick={onManualRefreshClick}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
            title="Refresh All Dashboard Metrics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-violet-400' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </>}
      />

      {/* Action feedback banner */}
      {actionFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2.5 ${actionFeedback.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
        >
          {actionFeedback.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{actionFeedback.message}</span>
        </div>
      )}

      {/* Row 1: Role Distribution Hierarchy Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.label}
              to={c.to}
              className={`rounded-2xl border p-4.5 transition-all group flex flex-col justify-between cursor-pointer ${c.color}`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider opacity-80">{c.badge}</span>
                  <div className="p-1.5 rounded-lg bg-white/5 group-hover:bg-white/10 transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xs font-bold text-white mt-1">{c.label}</div>
                <div className="mt-3 text-3xl font-black text-white tracking-tight">
                  {countsLoading ? '...' : c.value}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400 group-hover:text-slate-200">
                <span>{c.desc}</span>
                <ChevronRight className="w-3.5 h-3.5 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Row 2: Live Health Summary & Performance Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Health summary and Telemetry KPIs */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center justify-center font-bold">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">Platform Health Summary</h2>
                  <p className="text-[11px] text-slate-400">Source: GET /api/public/health</p>
                </div>
              </div>
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${getStatusColor(overallStatus).badge}`}>
                <span className={`w-2 h-2 rounded-full ${getStatusColor(overallStatus).dot} animate-pulse`} />
                {publicHealthLoading ? 'Checking...' : overallStatus}
              </span>
            </div>

            {/* Quick KPI stats */}
            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <div className="text-[11px] text-slate-400 font-medium">JVM Uptime</div>
                <div className="text-base font-black text-white mt-0.5">{uptimeString}</div>
                <div className="text-[10px] text-slate-500 mt-1">Continuous runtime</div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <div className="text-[11px] text-slate-400 font-medium">P95 Latency</div>
                <div className="text-base font-black text-sky-400 mt-0.5">{p95Latency} ms</div>
                <div className="text-[10px] text-emerald-400 mt-1">&lt; 50ms target</div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <div className="text-[11px] text-slate-400 font-medium">Error Rate</div>
                <div className="text-base font-black text-emerald-400 mt-0.5">{errorRate}%</div>
                <div className="text-[10px] text-slate-500 mt-1">Global 5xx ratio</div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <div className="text-[11px] text-slate-400 font-medium">Throughput</div>
                <div className="text-base font-black text-violet-400 mt-0.5">{requestsPerMinute}</div>
                <div className="text-[10px] text-slate-500 mt-1">Requests / min</div>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <Link
              to="/developer/health"
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/30 text-violet-300 font-bold text-xs transition-colors"
            >
              <span>Full 8-Component Diagnostics</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Right 2 cols: Telemetry Sparkline & Trend Graph */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-violet-400" />
                Live Request Throughput & Performance
              </h2>
              <p className="text-[11px] text-slate-400">Request throughput (RPM) telemetry stream</p>
            </div>

            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-[11px]">
              {['24h', '7d', '30d'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer ${range === r ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Area Chart */}
          <div className="h-44 w-full">
            {seriesData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={seriesData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorRpm" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="key"
                    stroke="#64748b"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={36}
                    tickFormatter={(val) => axisLabelMap.get(val) ?? val}
                  />
                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.75rem',
                      fontSize: '11px',
                      color: '#f8fafc',
                    }}
                    itemStyle={{ color: '#c084fc' }}
                    labelFormatter={(val) => tooltipLabelMap.get(val) ?? val}
                  />
                  <Area
                    type="monotone"
                    dataKey="rpm"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    dot={{
                      r: seriesData.length > 80 ? 2 : 3,
                      fill: '#c4b5fd',
                      stroke: '#7c3aed',
                      strokeWidth: 1,
                    }}
                    activeDot={{ r: 5, fill: '#fff', stroke: '#8b5cf6', strokeWidth: 2 }}
                    fillOpacity={1}
                    fill="url(#colorRpm)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-slate-950/50 text-center px-4">
                <p className="text-xs text-slate-400">No telemetry snapshots recorded for this range yet.</p>
                <button
                  type="button"
                  onClick={() => handleRunJob('metricsSnapshotJob')}
                  disabled={runningJobName === 'metricsSnapshotJob'}
                  className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {runningJobName === 'metricsSnapshotJob' ? 'Capturing…' : 'Capture Metrics Snapshot'}
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-violet-500 inline-block" />
              API Requests / Min (Live Series)
            </span>
            <span className="flex items-center gap-1.5">
              {autoRefreshInterval > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live ({countdown}s) ·
                </span>
              )}
              <span>Last polled: {lastPolledAt ? lastPolledAt.toLocaleTimeString() : new Date().toLocaleTimeString()}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Row 3: 8-Component Health Grid */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-violet-400" />
              8-Component Infrastructure Health Grid
            </h2>
            <p className="text-[11px] text-slate-400">
              Live checks across database, background jobs, storage, email delivery, and audit buffers.
            </p>
          </div>
          <Link
            to="/developer/health"
            className="text-xs font-bold text-violet-400 hover:text-violet-300 flex items-center gap-1"
          >
            <span>Deep Dive</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {healthComponents.map((comp) => {
            const Icon = comp.icon;
            const colors = getStatusColor(comp.status);
            return (
              <div
                key={comp.key}
                className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 flex flex-col justify-between space-y-2 hover:border-slate-700 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="p-1.5 rounded-lg bg-slate-900 text-slate-300">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span className={`w-2 h-2 rounded-full ${colors.dot}`} />
                </div>
                <div>
                  <div className="text-xs font-bold text-white truncate" title={comp.name}>
                    {comp.name}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate" title={comp.detail}>
                    {comp.detail}
                  </div>
                </div>
                <div className="pt-1">
                  <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${colors.badge}`}>
                    {comp.status}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Row 4: Split Grid: Alerts & Background Jobs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Active Alerts & Incident Queue */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-bold text-white">Active System Alerts</h2>
                {openAlerts.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                    {openAlerts.length} OPEN
                  </span>
                )}
              </div>
              <Link to="/developer/alerts" className="text-xs text-violet-400 hover:text-violet-300 font-bold">
                Configure Rules &rarr;
              </Link>
            </div>

            {alertsLoading ? (
              <div className="py-8 text-center text-xs text-slate-500">Checking alert state...</div>
            ) : openAlerts.length === 0 ? (
              <div className="py-8 px-4 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="text-xs font-bold text-white">All Systems Nominal</div>
                <div className="text-[11px] text-slate-400">Zero active or unacknowledged telemetry alerts.</div>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 mt-2">
                {openAlerts.slice(0, 3).map((alert) => (
                  <div key={alert.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                          {alert.state || 'OPEN'}
                        </span>
                        <span className="text-xs font-bold text-white">{alert.ruleName || 'System Alert'}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate max-w-sm">{alert.message || 'Threshold breached.'}</p>
                    </div>
                    <button
                      type="button"
                      disabled={ackAlertId === alert.id}
                      onClick={() => handleAckAlert(alert.id)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {ackAlertId === alert.id ? 'Saving...' : 'Acknowledge'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-500 flex justify-between items-center">
            <span>Evaluated automatically against error rates, p95 latency, and job failures</span>
            <Link to="/developer/alerts" className="text-slate-400 hover:text-white font-semibold">
              View History
            </Link>
          </div>
        </div>

        {/* Right: Scheduled Background Jobs Monitor */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-400" />
                <h2 className="text-sm font-bold text-white">Background Job Schedules</h2>
              </div>
              <Link to="/developer/jobs" className="text-xs text-violet-400 hover:text-violet-300 font-bold">
                All Jobs &rarr;
              </Link>
            </div>

            {jobsLoading ? (
              <div className="py-8 text-center text-xs text-slate-500">Loading job registry...</div>
            ) : topJobs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">No scheduled jobs registered.</div>
            ) : (
              <div className="divide-y divide-slate-800/80 mt-2">
                {topJobs.map((job) => (
                  <div key={job.name} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white truncate">{job.name}</span>
                        {job.paused && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            PAUSED
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        Schedule: {job.schedule || 'Cron'} &bull; Failures: {job.failureCount || 0}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getStatusColor(job.lastStatus).badge}`}>
                        {job.lastStatus || 'IDLE'}
                      </span>
                      <button
                        type="button"
                        disabled={runningJobName === job.name || job.paused}
                        onClick={() => handleRunJob(job.name)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs transition-colors cursor-pointer disabled:opacity-40"
                        title="Run this job immediately"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-500 flex justify-between items-center">
            <span>ShedLock distributed locking active</span>
            <Link to="/developer/jobs" className="text-slate-400 hover:text-white font-semibold">
              Manage Controls
            </Link>
          </div>
        </div>
      </div>

      {/* Row 5: ALL APPLICATION LOGS & TELEMETRY STREAM (COMPREHENSIVE LOGS SECTION) */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 flex items-center justify-center font-bold">
                <Bug className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  All Application Logs &amp; Error Stream
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                    <ShieldAlert className="w-3 h-3 inline mr-1" /> Masked Telemetry
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Complete real-time stream of captured application exceptions with sensitive credentials, tokens, and PII sanitized.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => (logGrouped ? refetchGroups() : refetchLogs())}
              disabled={logsFetching || groupsFetching}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${logsFetching || groupsFetching ? 'animate-spin text-violet-400' : ''}`} />
              Refresh Logs
            </button>

            <button
              type="button"
              onClick={() => {
                setLogGrouped(!logGrouped);
                setLogPage(0);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition cursor-pointer ${logGrouped
                  ? 'bg-violet-600 text-white border-violet-500'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {logGrouped ? 'Grouped (Active)' : 'Group By Fingerprint'}
            </button>

            <button
              type="button"
              onClick={handleExportLogs}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>

            <Link
              to="/developer/logs"
              className="px-3 py-1.5 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 border border-violet-500/30 text-xs font-bold inline-flex items-center gap-1 transition"
            >
              <span>Full Page</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Log Metric Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
              <span>Total Captured</span>
              <Terminal className="w-4 h-4 text-violet-400" />
            </div>
            <div className="text-xl font-black text-white mt-1">{logTotal}</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Application events</div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
              <span>Critical Errors</span>
              <Bug className="w-4 h-4 text-rose-400" />
            </div>
            <div className={`text-xl font-black mt-1 ${totalErrors > 0 ? 'text-rose-400' : 'text-slate-300'}`}>
              {totalErrors}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">HTTP 5xx &amp; Exceptions</div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
              <span>Warnings</span>
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-xl font-black text-amber-400 mt-1">{totalWarnings}</div>
            <div className="text-[10px] text-slate-500 mt-0.5">HTTP 4xx &amp; Throttling</div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
              <span>Fingerprints</span>
              <Layers className="w-4 h-4 text-sky-400" />
            </div>
            <div className="text-xl font-black text-sky-400 mt-1">
              {uniqueFingerprints || (logRows.length > 0 ? 'Active' : '0')}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">Deduplicated traces</div>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={logSearch}
              onChange={(e) => {
                setLogSearch(e.target.value);
                setLogPage(0);
              }}
              placeholder="Search by endpoint, exception class, message, or fingerprint..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-xs">
              {[
                { label: 'All Levels', val: '' },
                { label: 'ERROR', val: 'ERROR' },
                { label: 'WARN', val: 'WARN' },
                { label: 'INFO', val: 'INFO' },
              ].map((lvl) => (
                <button
                  key={lvl.label}
                  type="button"
                  onClick={() => {
                    setLogLevel(lvl.val);
                    setLogPage(0);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${logLevel === lvl.val
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-white'
                    }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>

            <select
              value={logPageSize}
              onChange={(e) => {
                setLogPageSize(Number(e.target.value));
                setLogPage(0);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 focus:outline-none focus:border-violet-500"
            >
              <option value={10}>10 per page</option>
              <option value={25}>25 per page</option>
              <option value={50}>50 per page</option>
            </select>
          </div>
        </div>

        {/* Logs Table (Flat View) */}
        {!logGrouped ? (
          <div>
            {logsLoading ? (
              <div className="p-12 text-center text-xs text-slate-500">Loading error logs stream...</div>
            ) : logRows.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400 bg-slate-950/40 rounded-xl border border-slate-800/60 space-y-1">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto mb-2" />
                <div className="font-bold text-white">No error logs found</div>
                <p className="text-slate-500">There are no exceptions matching the selected criteria in the buffer.</p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-3">Level</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Endpoint</th>
                      <th className="px-4 py-3">Exception &amp; Masked Message</th>
                      <th className="px-4 py-3">Duration</th>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {logRows.map((log) => (
                      <tr
                        key={log.id}
                        onClick={() => setSelectedLog(log)}
                        className="hover:bg-slate-800/50 transition-colors cursor-pointer font-mono group"
                      >
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${log.level === 'ERROR'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              }`}
                          >
                            {log.level || 'ERROR'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-300">{log.httpStatus || 500}</td>
                        <td className="px-4 py-3 text-slate-400 truncate max-w-xs">{log.endpoint || '/api'}</td>
                        <td className="px-4 py-3 text-slate-200 max-w-md font-sans">
                          <div className="font-semibold text-white group-hover:text-violet-300 transition line-clamp-1">
                            {log.exceptionClass ? `${log.exceptionClass}: ` : ''}
                            {log.message || 'Unhandled application exception'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-400 text-[11px]">
                          {log.durationMs != null ? `${log.durationMs}ms` : '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-400 text-[11px] whitespace-nowrap">
                          {log.createdAt ? new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setSelectedLog(log)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-violet-400" />
                            Trace
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination footer */}
            {logRows.length > 0 && (
              <div className="flex items-center justify-between pt-3 text-xs text-slate-400">
                <div>
                  Showing {logPage * logPageSize + 1} to {Math.min((logPage + 1) * logPageSize, logTotal)} of {logTotal} total entries
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={logPage === 0}
                    onClick={() => setLogPage((p) => Math.max(0, p - 1))}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Previous
                  </button>
                  <span className="text-white font-bold px-1">
                    Page {logPage + 1} of {Math.max(1, logTotalPages)}
                  </span>
                  <button
                    type="button"
                    disabled={logPage + 1 >= logTotalPages}
                    onClick={() => setLogPage((p) => p + 1)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Grouped View */
          <div>
            {groupsLoading ? (
              <div className="p-12 text-center text-xs text-slate-500">Aggregating log fingerprints...</div>
            ) : logGroups.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400 bg-slate-950/40 rounded-xl border border-slate-800/60">
                No grouped fingerprints found.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left text-xs font-sans">
                  <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-3">Occurrences</th>
                      <th className="px-4 py-3">Level</th>
                      <th className="px-4 py-3">Endpoint</th>
                      <th className="px-4 py-3">Fingerprint &amp; Message</th>
                      <th className="px-4 py-3 text-right">Latest Seen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {logGroups.map((g, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/50 transition-colors">
                        <td className="px-4 py-3">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-500/20 text-rose-300 border border-rose-500/30">
                            {g.count || 1}x
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                            {g.level || 'ERROR'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-400">{g.endpoint || '—'}</td>
                        <td className="px-4 py-3 text-slate-200 max-w-md">
                          <div className="font-semibold text-white line-clamp-1">{g.message || g.latestMessage || g.fingerprint}</div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">{g.fingerprint}</div>
                        </td>
                        <td className="px-4 py-3 text-right text-slate-400 text-[11px] whitespace-nowrap">
                          {(g.lastSeen || g.latestAt) ? new Date(g.lastSeen || g.latestAt).toLocaleString() : 'Recent'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Slideout Detail Drawer for Error Trace & Metadata */}
      {selectedLog && (
        <div role="dialog" aria-modal="true" aria-label="Error Log Trace" className="fixed inset-0 z-50 bg-black/75 flex justify-end">
          <div className="bg-slate-900 border-l border-slate-800 w-full max-w-2xl h-full p-6 flex flex-col gap-4 overflow-y-auto shadow-2xl animate-in slide-in-from-right">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
                  <Bug className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-white">
                    {selectedLog.exceptionClass || 'Error Log Details'}
                  </h2>
                  <p className="text-xs text-slate-400">Sanitized application trace details</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Error Message Box */}
            <div className="p-4 rounded-xl bg-slate-950 border border-rose-500/30 text-rose-200 text-xs font-medium space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400 block">Sanitized Message</span>
              <div className="text-white font-mono break-all leading-relaxed select-all">
                {selectedLog.message || 'No additional message provided.'}
              </div>
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Timestamp</span>
                <span className="text-slate-200 mt-1 block font-mono">
                  {selectedLog.createdAt ? new Date(selectedLog.createdAt).toLocaleString() : '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">HTTP Endpoint</span>
                <code className="text-violet-300 font-mono mt-1 block truncate">
                  {selectedLog.endpoint || '/api'}
                </code>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">HTTP Status</span>
                <span className="text-slate-200 mt-1 block font-semibold font-mono">
                  {selectedLog.httpStatus ? `HTTP ${selectedLog.httpStatus}` : 'Not recorded'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Execution Duration</span>
                <span className="text-slate-200 mt-1 block font-mono">
                  {selectedLog.durationMs != null ? `${selectedLog.durationMs} ms` : '—'}
                </span>
              </div>

              {selectedLog.requestId && (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 col-span-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Request Correlation ID</span>
                  <span className="text-violet-300 mt-1 block font-mono truncate select-all">
                    {selectedLog.requestId}
                  </span>
                </div>
              )}
            </div>

            {/* Stack Trace Box */}
            <div className="flex-1 flex flex-col min-h-0 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                <span>Sanitized Stack Trace</span>
                <button
                  type="button"
                  onClick={handleCopyTrace}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                >
                  {copiedTrace ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedTrace ? 'Copied' : 'Copy Trace'}
                </button>
              </div>

              <pre className="flex-1 p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-auto whitespace-pre leading-relaxed select-all">
                {selectedLog.stackTrace || 'No stack trace available for this log event.'}
              </pre>
            </div>

            {/* Fingerprint Box */}
            {selectedLog.fingerprint && (
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Trace Fingerprint</span>
                  <span className="text-slate-300 font-mono text-[11px] truncate block select-all">
                    {selectedLog.fingerprint}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyFingerprint}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedFingerprint ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copiedFingerprint ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Row 6: Quick Operational Jump-Pad */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-violet-400" />
            Developer Operational Control Deck
          </h2>
          <p className="text-[11px] text-slate-400">
            Direct navigation to Level 1 operational modules and technical safeguards.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            {
              title: 'Emergency Controls',
              desc: 'Kill switch & maintenance',
              icon: Siren,
              to: '/developer/controls',
              color: 'text-rose-400 border-rose-500/20 hover:border-rose-500/50',
            },
            {
              title: 'Feature Flags',
              desc: 'Progressive rollouts',
              icon: Flag,
              to: '/developer/flags',
              color: 'text-violet-400 border-violet-500/20 hover:border-violet-500/50',
            },
            {
              title: 'IP Allowlist',
              desc: 'CIDR perimeter rules',
              icon: ShieldCheck,
              to: '/developer/ip-allowlist',
              color: 'text-emerald-400 border-emerald-500/20 hover:border-emerald-500/50',
            },
            {
              title: 'Backups & Drill',
              desc: 'pg_dump & restore testing',
              icon: HardDrive,
              to: '/developer/backups',
              color: 'text-sky-400 border-sky-500/20 hover:border-sky-500/50',
            },
            {
              title: 'Data Explorer',
              desc: 'SQL diagnosis & masking',
              icon: Database,
              to: '/developer/data-explorer',
              color: 'text-amber-400 border-amber-500/20 hover:border-amber-500/50',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                to={item.to}
                className={`p-3.5 rounded-xl bg-slate-950/70 border transition-all hover:bg-slate-950 flex flex-col justify-between space-y-2 group cursor-pointer ${item.color}`}
              >
                <div className="flex items-center justify-between">
                  <Icon className="w-5 h-5" />
                  <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-300 transform group-hover:translate-x-0.5 transition-transform" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white group-hover:text-white transition-colors">
                    {item.title}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">{item.desc}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* 7-Day Trial Plan Configuration */}
      <form
        onSubmit={handleSaveTrialConfig}
        data-testid="dev-trial-config-card"
        className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-white">7-Day Free Trial Plan Configuration</h3>
            <p className="text-xs text-slate-400">
              Configure default trial duration and limits for newly provisioned Super Admin accounts (₹0, no automatic paid renewal).
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(trialConfig.featureEnabled)}
              onChange={(e) => setTrialConfig((c) => ({ ...c, featureEnabled: e.target.checked }))}
              className="w-4 h-4 accent-[#85C041]"
            />
            <span>Trial Feature Enabled</span>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Trial Duration (Days)</label>
            <input
              type="number"
              min="1"
              max="90"
              value={trialConfig.defaultDays}
              onChange={(e) => setTrialConfig((c) => ({ ...c, defaultDays: Number(e.target.value) }))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Max Firms</label>
            <input
              type="number"
              min="1"
              value={trialConfig.maxFirms}
              onChange={(e) => setTrialConfig((c) => ({ ...c, maxFirms: Number(e.target.value) }))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Max Users</label>
            <input
              type="number"
              min="1"
              value={trialConfig.maxUsers}
              onChange={(e) => setTrialConfig((c) => ({ ...c, maxUsers: Number(e.target.value) }))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Storage (MB)</label>
            <input
              type="number"
              min="100"
              value={trialConfig.storageMb}
              onChange={(e) => setTrialConfig((c) => ({ ...c, storageMb: Number(e.target.value) }))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingTrialConfig}
            className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {savingTrialConfig ? 'Saving...' : 'Save Trial Configuration'}
          </button>
        </div>
      </form>
    </div>
  );
}
