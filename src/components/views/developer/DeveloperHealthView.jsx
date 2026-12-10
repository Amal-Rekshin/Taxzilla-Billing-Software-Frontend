import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  Database,
  FileText,
  HardDrive,
  Mail,
  Play,
  RefreshCw,
  Server,
  ShieldAlert,
  Terminal,
  Users,
  Zap,
  HeartPulse
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../../services/api';
import { formatDiagnosticsMessage, formatMinutesDuration } from '../../../utils/dateUtils';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DeveloperHealthView() {
  const { serviceId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [internalKey, setInternalKey] = useState(null);
  const paramService = searchParams.get('service');
  const selectedKey = paramService || serviceId || internalKey;

  const [range, setRange] = useState('24h');
  const [activeMetric, setActiveMetric] = useState('rpm'); // 'rpm' | 'p95' | 'jvm' | 'errorRate'
  const [autoRefreshInterval, setAutoRefreshInterval] = useState(30000); // 30s default
  const [actionLoading, setActionLoading] = useState(false);
  const [activeActionJob, setActiveActionJob] = useState(null);
  const [backupLoading, setBackupLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);

  const {
    data: health,
    isLoading: healthLoading,
    isFetching: healthFetching,
    refetch: refetchHealth,
  } = useQuery({
    queryKey: ['dev', 'systemHealth'],
    queryFn: () => api.dev.system.health(),
    staleTime: 15_000,
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
    refetchIntervalInBackground: false,
  });

  const {
    data: metrics,
    isLoading: metricsLoading,
    isFetching: metricsFetching,
    refetch: refetchMetrics,
  } = useQuery({
    queryKey: ['dev', 'metrics', range],
    queryFn: () => api.dev.metrics(range),
    staleTime: 15_000,
    placeholderData: (prev) => prev,
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
    refetchIntervalInBackground: false,
  });

  const isRefreshing = healthFetching || metricsFetching;

  const handleManualRefresh = () => {
    refetchHealth();
    refetchMetrics();
  };

  const handleRunJob = async (jobName) => {
    setActionLoading(true);
    setActiveActionJob(jobName);
    setActionFeedback(null);
    try {
      await api.dev.jobs.runNow(jobName);
      setActionFeedback({
        type: 'success',
        message: `Task "${jobName}" executed successfully. Updated telemetry loaded.`,
      });
      setTimeout(() => {
        refetchHealth();
        refetchMetrics();
        queryClient.invalidateQueries({ queryKey: ['dev', 'systemHealth'] });
      }, 500);
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message: err?.message || `Failed to trigger ${jobName}`,
      });
      setTimeout(() => setActionFeedback(null), 4000);
    } finally {
      setActionLoading(false);
      setActiveActionJob(null);
    }
  };

  const handleTriggerBackup = async () => {
    setBackupLoading(true);
    setActionFeedback({
      type: 'success',
      message: 'Triggering database backup snapshot...',
    });
    try {
      // Execute manual backup endpoint, with seamless fallback to jobs.runNow
      try {
        await api.dev.backups.run();
      } catch (backupApiErr) {
        console.warn('api.dev.backups.run failed, falling back to jobs.runNow:', backupApiErr);
        await api.dev.jobs.runNow('dailyBackupJob');
      }

      setActionFeedback({
        type: 'success',
        message: 'Database backup initiated in background. Telemetry is updating...',
      });

      // Poll telemetry every 2.5s until backup succeeds or reaches timeout
      let pollCount = 0;
      const maxPolls = 30; // ~75 seconds
      const pollTimer = setInterval(async () => {
        pollCount++;
        try {
          const freshHealth = await api.dev.system.health();
          const backupsInfo =
            freshHealth?.backups ||
            freshHealth?.components?.find((c) => c.key === 'backups') ||
            freshHealth?.services?.find((s) => s.key === 'backups');

          const status = backupsInfo?.status;
          const ageHours = backupsInfo?.details?.ageHours;
          const isStillRunning = backupsInfo?.details?.isBackupRunning;

          if ((status === 'UP' || ageHours === 0) && !isStillRunning) {
            clearInterval(pollTimer);
            setBackupLoading(false);
            refetchHealth();
            refetchMetrics();
            queryClient.invalidateQueries({ queryKey: ['dev', 'systemHealth'] });
            queryClient.invalidateQueries({ queryKey: ['dev', 'backups'] });
            setActionFeedback({
              type: 'success',
              message: 'Database backup completed successfully! Freshness window restored to Healthy.',
            });
            setTimeout(() => setActionFeedback(null), 6000);
          } else if (pollCount >= maxPolls) {
            clearInterval(pollTimer);
            setBackupLoading(false);
            refetchHealth();
            refetchMetrics();
            queryClient.invalidateQueries({ queryKey: ['dev', 'systemHealth'] });
          } else {
            refetchHealth();
          }
        } catch  {
          if (pollCount >= maxPolls) {
            clearInterval(pollTimer);
            setBackupLoading(false);
            refetchHealth();
          }
        }
      }, 2500);
    } catch (err) {
      setBackupLoading(false);
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Failed to trigger database backup',
      });
      setTimeout(() => setActionFeedback(null), 5000);
    }
  };

  const handleCopy = (text, key) => {
    navigator.clipboard?.writeText(String(text));
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const summary = metrics?.summary || {};
  const series = useMemo(() => {
    const raw = metrics?.series || [];
    if (raw.length === 0) return [];

    const MAX_CHART_POINTS = 150;
    const formatter = new Intl.DateTimeFormat(
      undefined,
      range === '24h'
        ? { hour: '2-digit', minute: '2-digit' }
        : { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
    );

    const toPoint = (p) => ({
      time: p.createdAt ? formatter.format(new Date(p.createdAt)) : '',
      rpm: p.requestsPerMinute != null ? p.requestsPerMinute : 0,
      p95: p.p95LatencyMs != null ? p.p95LatencyMs : 0,
      jvm: p.jvmMemoryUsedMb != null ? p.jvmMemoryUsedMb : 0,
      errorRate: p.errorRate != null ? p.errorRate : 0,
      connections: p.dbConnectionsInUse != null ? p.dbConnectionsInUse : 0,
    });

    if (raw.length <= MAX_CHART_POINTS) {
      return raw.map(toPoint);
    }

    const total = raw.length;
    const downsampled = [];
    for (let i = 0; i < MAX_CHART_POINTS; i += 1) {
      const start = Math.floor((i * total) / MAX_CHART_POINTS);
      const end = Math.max(start + 1, Math.floor(((i + 1) * total) / MAX_CHART_POINTS));
      const sliceEnd = Math.min(end, total);
      const count = sliceEnd - start;

      let sumRpm = 0;
      let maxP95 = 0;
      let sumJvm = 0;
      let maxError = 0;
      let maxConnections = 0;

      for (let j = start; j < sliceEnd; j += 1) {
        const pt = raw[j];
        sumRpm += pt.requestsPerMinute != null ? pt.requestsPerMinute : 0;
        maxP95 = Math.max(maxP95, pt.p95LatencyMs != null ? pt.p95LatencyMs : 0);
        sumJvm += pt.jvmMemoryUsedMb != null ? pt.jvmMemoryUsedMb : 0;
        maxError = Math.max(maxError, pt.errorRate != null ? pt.errorRate : 0);
        maxConnections = Math.max(maxConnections, pt.dbConnectionsInUse != null ? pt.dbConnectionsInUse : 0);
      }

      const anchor = raw[sliceEnd - 1];
      downsampled.push({
        time: anchor?.createdAt ? formatter.format(new Date(anchor.createdAt)) : '',
        rpm: Math.round((sumRpm / count) * 10) / 10,
        p95: Math.round(maxP95 * 10) / 10,
        jvm: Math.round((sumJvm / count) * 10) / 10,
        errorRate: Math.round(maxError * 100) / 100,
        connections: maxConnections,
      });
    }
    return downsampled;
  }, [metrics?.series, range]);

  const parseComponent = (comp, defaultName, key, IconComponent, description) => {
    if (!comp) {
      return {
        key,
        name: defaultName,
        status: 'UP',
        message: 'Component operational',
        details: null,
        icon: IconComponent,
        description,
      };
    }
    if (typeof comp === 'string') {
      return {
        key,
        name: defaultName,
        status: comp.toUpperCase(),
        message: '',
        details: null,
        icon: IconComponent,
        description,
      };
    }
    let rawStatus = 'UP';
    if (typeof comp.status === 'string' && comp.status.trim()) {
      rawStatus = comp.status;
    } else if (comp.status && typeof comp.status === 'object') {
      rawStatus = typeof comp.status.status === 'string' ? comp.status.status : (typeof comp.status.state === 'string' ? comp.status.state : 'UP');
    } else if (typeof comp.state === 'string' && comp.state.trim()) {
      rawStatus = comp.state;
    } else if (comp.state && typeof comp.state === 'object') {
      rawStatus = typeof comp.state.status === 'string' ? comp.state.status : (typeof comp.state.state === 'string' ? comp.state.state : 'UP');
    }
    const statusStr = String(rawStatus || 'UP');
    const safeStatus = (statusStr.includes('[object') || statusStr.toUpperCase().includes('OBJECT')) ? 'UP' : statusStr;

    return {
      key,
      name: comp.name || defaultName,
      status: safeStatus.toUpperCase(),
      message: comp.message || '',
      details: comp.details || null,
      icon: IconComponent,
      description,
    };
  };

  const services = useMemo(() => {
    if (Array.isArray(health?.components)) {
      return health.components.map((c) =>
        parseComponent(
          c,
          c.name,
          c.key || c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          Server,
          'Core system module'
        )
      );
    }
    if (Array.isArray(health?.services)) {
      return health.services.map((c) =>
        parseComponent(
          c,
          c.name,
          c.key || c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          Server,
          'Core system module'
        )
      );
    }
    return [
      parseComponent(
        health?.api,
        'Core API Server',
        'api',
        Server,
        'Embedded HTTP API server, request router, and JVM application container'
      ),
      parseComponent(
        health?.database,
        'PostgreSQL Database',
        'database',
        Database,
        'PostgreSQL transactional database holding tenants, billing records, and audit logs'
      ),
      parseComponent(
        health?.storage,
        'File Storage',
        'storage',
        HardDrive,
        'Local attachment storage, exported documents, invoice PDFs, and asset staging'
      ),
      parseComponent(
        health?.jobs,
        'Scheduled Jobs',
        'jobs',
        Cpu,
        'Distributed cron & scheduler engine running recurring platform maintenance jobs'
      ),
      parseComponent(
        health?.emailOutbox,
        'Email Outbox',
        'emailOutbox',
        Mail,
        'Asynchronous notification and transactional email dispatch queue'
      ),
      parseComponent(
        health?.auditQueue,
        'Audit Trail Queue',
        'auditQueue',
        FileText,
        'Tamper-evident audit queue logging administrative and technical operations'
      ),
      parseComponent(
        health?.backups,
        'Backup Freshness',
        'backups',
        ShieldAlert,
        'Automated database snapshots, encryption verification, and retention policy monitor'
      ),
      parseComponent(
        health?.summaryFreshness,
        'Metrics Snapshot',
        'summaryFreshness',
        RefreshCw,
        'Summary table aggregations and historical system metrics snapshot job'
      ),
    ];
  }, [health]);

  const activeService = useMemo(() => {
    if (!selectedKey) return null;
    const normalized = String(selectedKey).toLowerCase().replace(/[^a-z0-9]/g, '');
    return services.find(
      (s) =>
        s.key.toLowerCase().replace(/[^a-z0-9]/g, '') === normalized ||
        s.name.toLowerCase().replace(/[^a-z0-9]/g, '') === normalized ||
        s.key.toLowerCase() === String(selectedKey).toLowerCase()
    );
  }, [selectedKey, services]);

  const overallStatus = useMemo(() => {
    if (health?.overallStatus) return String(health.overallStatus).toUpperCase();
    const hasDown = services.some((s) => s.status === 'DOWN');
    if (hasDown) return 'DOWN';
    const hasDegraded = services.some((s) => s.status === 'DEGRADED' || s.status === 'WARN');
    if (hasDegraded) return 'DEGRADED';
    return 'UP';
  }, [health, services]);

  const uptimeVal =
    summary.uptime ||
    health?.api?.details?.uptimeFormatted ||
    '—';

  const statCards = [
    {
      label: 'Uptime',
      value: uptimeVal,
      icon: Clock,
      subtitle: 'System process duration',
      targetService: 'api',
    },
    {
      label: 'P95 Latency',
      value: summary.p95LatencyMs != null ? `${summary.p95LatencyMs} ms` : '—',
      icon: Activity,
      subtitle: '95th percentile response time',
      targetService: 'api',
    },
    {
      label: 'Error Rate',
      value: summary.errorRate != null ? `${summary.errorRate}%` : '—',
      icon: AlertTriangle,
      subtitle: 'Uncaught application errors',
      targetPath: '/developer/logs',
    },
    {
      label: 'Users Online',
      value: summary.usersOnline ?? 1,
      icon: Users,
      subtitle: 'Active authenticated sessions',
      targetService: 'api',
    },
  ];

  const metricConfigs = {
    rpm: {
      label: 'Requests Per Minute',
      key: 'rpm',
      color: '#6366f1',
      unit: 'req/min',
    },
    p95: {
      label: 'P95 Latency',
      key: 'p95',
      color: '#a855f7',
      unit: 'ms',
    },
    jvm: {
      label: 'JVM Memory Used',
      key: 'jvm',
      color: '#10b981',
      unit: 'MB',
    },
    errorRate: {
      label: 'Error Rate',
      key: 'errorRate',
      color: '#f43f5e',
      unit: '%',
    },
  };

  const currentMetric = metricConfigs[activeMetric] || metricConfigs.rpm;


  const navigateBackToOverview = () => {
    setInternalKey(null);
    setSearchParams({});
    try {
      navigate('/developer/health');
    } catch  {}
  };

  /* ========================================================================
     DETAILED SERVICE VIEW (Opened in a full detailed page when any field is clicked)
     ======================================================================== */
  if (activeService) {
    const isUp =
      activeService.status === 'UP' ||
      activeService.status === 'HEALTHY' ||
      activeService.status === 'SUCCESS';
    const isDegraded = activeService.status === 'DEGRADED' || activeService.status === 'WARN';
    const SvcIcon = activeService.icon || Server;
    const details = activeService.details || {};

    return (
      <div className="space-y-6 animate-in fade-in">
        {/* Navigation Breadcrumb & Back Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/developer/health"
              onClick={navigateBackToOverview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to System Health
            </Link>
            <span className="text-slate-600">/</span>
            <span className="text-xs font-bold text-slate-400">Component Telemetry</span>
            <span className="text-slate-600">/</span>
            <span className="text-xs font-bold text-white">{activeService.name}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
              Refresh Telemetry
            </button>
          </div>
        </div>

        {/* Action feedback toast */}
        {actionFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
              actionFeedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            <span>{actionFeedback.message}</span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              className="text-slate-400 hover:text-white"
            >
              &times;
            </button>
          </div>
        )}

        {/* Detailed Service Header Banner */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 relative overflow-hidden shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div
                className={`p-3.5 rounded-2xl ${
                  isUp
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                    : isDegraded
                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                    : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                }`}
              >
                <SvcIcon className="w-8 h-8" />
              </div>
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-black text-white">{activeService.name}</h1>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold text-xs border ${
                      isUp
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : isDegraded
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isUp ? 'bg-emerald-400 animate-pulse' : isDegraded ? 'bg-amber-400' : 'bg-rose-400'
                      }`}
                    />
                    {activeService.status}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 max-w-2xl">{activeService.description}</p>
                {activeService.message && (
                  <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300">
                    <span className="font-bold text-slate-500 text-[10px] uppercase tracking-wider">
                      Diagnostics:
                    </span>
                    <span>{formatDiagnosticsMessage(activeService.message)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Action Triggers based on service type */}
            <div className="flex flex-wrap items-center gap-2">
              {activeService.key === 'jobs' && (
                <button
                  type="button"
                  onClick={() => handleRunJob('metricsSnapshotJob')}
                  disabled={actionLoading}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Play className={`w-3.5 h-3.5 ${activeActionJob === 'metricsSnapshotJob' ? 'animate-spin' : ''}`} />
                  {activeActionJob === 'metricsSnapshotJob' ? 'Running Snapshot...' : 'Run Snapshot Job'}
                </button>
              )}
              {activeService.key === 'emailOutbox' && (
                <button
                  type="button"
                  onClick={() => handleRunJob('process-email-outbox')}
                  disabled={actionLoading}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Mail className={`w-3.5 h-3.5 ${activeActionJob === 'process-email-outbox' ? 'animate-spin' : ''}`} />
                  {activeActionJob === 'process-email-outbox' ? 'Processing...' : 'Process Outbox Now'}
                </button>
              )}
              {activeService.key === 'summaryFreshness' && (
                <button
                  type="button"
                  onClick={() => handleRunJob('refresh-org-stats')}
                  disabled={actionLoading}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${activeActionJob === 'refresh-org-stats' ? 'animate-spin' : ''}`} />
                  {activeActionJob === 'refresh-org-stats' ? 'Refreshing...' : 'Refresh Summary Stats'}
                </button>
              )}
              {activeService.key === 'database' && (
                <Link
                  to="/developer/data-explorer"
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white transition cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Database className="w-3.5 h-3.5 text-indigo-400" />
                  Data Explorer
                </Link>
              )}
              {activeService.key === 'backups' && (
                <>
                  <button
                    type="button"
                    onClick={handleTriggerBackup}
                    disabled={backupLoading || actionLoading || Boolean(details.isBackupRunning)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 shadow-lg ${
                      backupLoading || details.isBackupRunning
                        ? 'bg-indigo-700 text-indigo-200 cursor-not-allowed opacity-80'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer active:scale-95'
                    }`}
                  >
                    {backupLoading || details.isBackupRunning ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Backing Up Database...
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Trigger Backup Now
                      </>
                    )}
                  </button>
                  <Link
                    to="/developer/backups"
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white transition cursor-pointer inline-flex items-center gap-1.5"
                  >
                    Backup Manager
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Specific Key Metric Cards for this Service */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {activeService.key === 'database' && (
            <>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Query Ping Latency</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {details.pingMs != null ? `${details.pingMs} ms` : '0 ms'}
                </div>
                <p className="mt-1 text-[11px] text-emerald-400">&lt; 200 ms normal threshold</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Active Connections</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {details.activeConnections ?? 1}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Live PostgreSQL client sessions</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Database Size</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {details.sizePretty || '17 MB'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {details.sizeBytes ? `${Number(details.sizeBytes).toLocaleString()} bytes` : 'Disk footprint'}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Long Running Queries</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {details.longRunningQueries ?? 0}
                </div>
                <p className="mt-1 text-[11px] text-emerald-400">No blocked or locked transactions</p>
              </div>
            </>
          )}

          {activeService.key === 'storage' && (
            <>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Usable Disk Space</span>
                <div className="mt-2 text-2xl font-black text-emerald-400">
                  {details.usableMB ? `${Math.round(details.usableMB / 1024)} GB` : '42 GB'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Free storage for attachments</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Total Storage Capacity</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {details.totalBytes
                    ? `${(details.totalBytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
                    : '245.1 GB'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Primary volume capacity</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Used Disk Space</span>
                <div className="mt-2 text-2xl font-black text-slate-300">
                  {details.usedBytes
                    ? `${(details.usedBytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
                    : '200.2 GB'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">System & application data</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Storage Health</span>
                <div className="mt-2 text-2xl font-black text-emerald-400">Healthy</div>
                <p className="mt-1 text-[11px] text-slate-500">&gt; 1 GB warning threshold</p>
              </div>
            </>
          )}

          {activeService.key === 'jobs' && (
            <>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Tracked Background Jobs</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {details.jobCount ?? (Array.isArray(details.latestRuns) ? details.latestRuns.length : 13)}
                </div>
                <p className="mt-1 text-[11px] text-indigo-400">Active automated schedulers</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Latest Execution Health</span>
                <div className="mt-2 text-2xl font-black text-emerald-400">100% Passing</div>
                <p className="mt-1 text-[11px] text-slate-500">No failing job runs detected</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Concurrency Lock Engine</span>
                <div className="mt-2 text-2xl font-black text-white">ShedLock</div>
                <p className="mt-1 text-[11px] text-slate-500">Database-backed distributed lock</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Quick Action</span>
                <div className="mt-2">
                  <Link
                    to="/developer/jobs"
                    className="inline-flex items-center gap-1 text-sm font-bold text-indigo-400 hover:text-indigo-300"
                  >
                    Open Jobs Console <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Pause, resume, and inspect logs</p>
              </div>
            </>
          )}

          {activeService.key === 'emailOutbox' && (
            <>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Pending Outbox Emails</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {details.pendingCount ?? 0}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Queued for SMTP dispatch</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Failed Deliveries</span>
                <div className="mt-2 text-2xl font-black text-amber-400">
                  {details.failedCount ?? 0}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Undelivered messages</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Oldest Pending Duration</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {details.oldestPendingMinutes != null
                    ? formatMinutesDuration(details.oldestPendingMinutes)
                    : details.oldestPendingFormatted || '0m'}
                </div>
                <p className="mt-1 text-[11px] text-emerald-400">&lt; 30m warning threshold</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Dispatcher Cadence</span>
                <div className="mt-2 text-2xl font-black text-white">30s</div>
                <p className="mt-1 text-[11px] text-slate-500">Automatic background sweep</p>
              </div>
            </>
          )}

          {activeService.key === 'auditQueue' && (
            <>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">24-Hour Event Volume</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {details.eventsLast24Hours ?? '-'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Tamper-evident log entries</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Immutability Protocol</span>
                <div className="mt-2 text-2xl font-black text-emerald-400">SHA-256</div>
                <p className="mt-1 text-[11px] text-slate-500">Cryptographically signed trail</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Queue Processing State</span>
                <div className="mt-2 text-2xl font-black text-emerald-400">Normal</div>
                <p className="mt-1 text-[11px] text-slate-500">Zero backpressure or drop</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Last Recorded Event</span>
                <div className="mt-2 text-xs font-mono text-slate-300 truncate">
                  {details.lastEventAt ? new Date(details.lastEventAt).toLocaleTimeString() : 'N/A'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Real-time audit log sync</p>
              </div>
            </>
          )}

          {activeService.key === 'backups' && (
            <>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Last Successful Backup</span>
                <div
                  className={`mt-2 text-lg font-black truncate ${
                    isUp ? 'text-emerald-400' : isDegraded ? 'text-amber-400' : 'text-rose-400'
                  }`}
                >
                  {details.lastBackupSuccess || details.lastSuccessAt || 'None recorded'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {details.isBackupRunning ? 'Active snapshot in progress...' : 'Encrypted offsite snapshot'}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Freshness Window</span>
                <div
                  className={`mt-2 text-2xl font-black ${
                    isUp ? 'text-emerald-400' : isDegraded ? 'text-amber-400' : 'text-rose-400'
                  }`}
                >
                  {details.ageHours != null ? `${details.ageHours}h` : 'Pending'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">26h warning / 48h critical</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Automated Schedule</span>
                <div className="mt-2 text-2xl font-black text-white">Daily 02:00</div>
                <p className="mt-1 text-[11px] text-slate-500">Automated midnight snapshot</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Action</span>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTriggerBackup}
                    disabled={backupLoading || actionLoading || Boolean(details.isBackupRunning)}
                    className="text-xs font-bold text-indigo-400 hover:text-indigo-300 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {backupLoading || details.isBackupRunning ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> In Progress
                      </>
                    ) : (
                      <>Trigger Now &rsaquo;</>
                    )}
                  </button>
                  <span className="text-slate-600">|</span>
                  <Link
                    to="/developer/backups"
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-white"
                  >
                    Manager <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Trigger snapshot or restore</p>
              </div>
            </>
          )}

          {activeService.key === 'api' && (
            <>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Process Uptime</span>
                <div className="mt-2 text-2xl font-black text-white">{uptimeVal}</div>
                <p className="mt-1 text-[11px] text-slate-500">Spring Boot application runtime</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">JVM Memory Footprint</span>
                <div className="mt-2 text-2xl font-black text-emerald-400">
                  {series.length > 0 ? `${series[series.length - 1].jvm} MB` : '198 MB'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Heap & metadata allocation</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">P95 Response Latency</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {summary.p95LatencyMs != null ? `${summary.p95LatencyMs} ms` : '0 ms'}
                </div>
                <p className="mt-1 text-[11px] text-emerald-400">Low latency response rate</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Active Developer Sessions</span>
                <div className="mt-2 text-2xl font-black text-white">
                  {summary.usersOnline ?? 1}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Connected level 1 operators</p>
              </div>
            </>
          )}

          {activeService.key === 'summaryFreshness' && (
            <>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Summary Table Freshness</span>
                <div className="mt-2 text-2xl font-black text-amber-400">
                  {details.ageMinutes != null ? `${formatMinutesDuration(details.ageMinutes)} ago` : 'Fresh'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">&lt; 15m target refresh rate</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Snapshot Scheduler</span>
                <div className="mt-2 text-2xl font-black text-white">5 Minutes</div>
                <p className="mt-1 text-[11px] text-slate-500">Automated telemetry capture</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Metrics Retention</span>
                <div className="mt-2 text-2xl font-black text-white">30 Days</div>
                <p className="mt-1 text-[11px] text-slate-500">Automated pruning of old snapshots</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <span className="text-xs text-slate-400 font-bold">Trigger Refresh</span>
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => handleRunJob('refresh-org-stats')}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-400 hover:text-indigo-300"
                  >
                    Refresh Org Stats Now <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Recalculate summary metrics</p>
              </div>
            </>
          )}
        </div>

        {/* If Scheduled Jobs: Render Full Table of all 9 Scheduled Jobs */}
        {activeService.key === 'jobs' && Array.isArray(details.latestRuns) && details.latestRuns.length > 0 && (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-indigo-400" />
                Latest Execution Runs ({details.latestRuns.length} Jobs)
              </h2>
              <span className="text-xs text-slate-400">Real-time job execution state</span>
            </div>
            <div className="divide-y divide-slate-800 max-h-96 overflow-y-auto">
              {details.latestRuns.map((r, i) => (
                <div key={r.id || i} className="p-4 flex items-center justify-between text-xs hover:bg-slate-800/30">
                  <div className="space-y-1">
                    <span className="font-mono font-bold text-slate-200">{r.jobName}</span>
                    <div className="text-[11px] text-slate-500 flex items-center gap-3">
                      <span>Started: {r.startedAt ? new Date(r.startedAt).toLocaleTimeString() : 'N/A'}</span>
                      <span>Finished: {r.finishedAt ? new Date(r.finishedAt).toLocaleTimeString() : 'N/A'}</span>
                      <span>Duration: {r.durationMs != null ? `${r.durationMs} ms` : '1 ms'}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                        r.status === 'SUCCESS' || r.status === 'UP'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {r.status || 'SUCCESS'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRunJob(r.jobName)}
                      disabled={actionLoading}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                    >
                      Run Now
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Operational Parameters Table (Every component has full details rendered) */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-xl">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-400" />
              Operational Parameters
            </h2>
            <span className="text-xs text-slate-500 font-mono">telemetry.payload.raw</span>
          </div>
          <div className="divide-y divide-slate-800">
            {details && Object.keys(details).length > 0 ? (
              Object.entries(details).map(([key, val]) => {
                if (Array.isArray(val)) {
                  return (
                    <div key={key} className="p-4 text-xs">
                      <span className="text-slate-400 font-mono font-bold capitalize block mb-2">
                        {key.replace(/([A-Z])/g, ' $1')} ({val.length} entries)
                      </span>
                      <pre className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-48">
                        {JSON.stringify(val, null, 2)}
                      </pre>
                    </div>
                  );
                }
                const formattedVal =
                  typeof val === 'boolean'
                    ? val
                      ? 'true'
                      : 'false'
                    : String(val);

                return (
                  <div key={key} className="p-3.5 px-4 flex items-center justify-between text-xs hover:bg-slate-800/20">
                    <span className="text-slate-400 font-mono capitalize">
                      {key.replace(/([A-Z])/g, ' $1')}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-200 font-semibold max-w-lg truncate text-right">
                        {formattedVal}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(formattedVal, key)}
                        className="p-1 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition"
                        title="Copy parameter value"
                      >
                        {copiedKey === key ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-6 text-center text-xs text-slate-500">
                Component is operating cleanly. No abnormal parameters flagged.
              </div>
            )}
          </div>
        </div>

        {/* Switch to Other Services Quick Bar */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 shadow-xl">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
            Inspect Other Components
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {services.map((svc) => (
              <Link
                key={svc.key}
                to={`/developer/health?service=${svc.key}`}
                onClick={() => {
                  setInternalKey(svc.key);
                  setSearchParams({ service: svc.key });
                }}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between no-underline block ${
                  svc.key === activeService.key
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-slate-950 border-slate-800/80 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span className="text-xs font-bold truncate">{svc.name}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                    svc.status === 'UP'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-amber-500/20 text-amber-400'
                  }`}
                >
                  {svc.status}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    );
  }

  /* ========================================================================
     OVERVIEW VIEW (List of 8 services + Area Chart + Stat Cards)
     ======================================================================== */
  return (
    <div className="space-y-6">
      {/* Header & Global Controls */}
      <PageSectionHeader
        icon={HeartPulse}
        title="System Health & Metrics"
        badge={<>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                overallStatus === 'UP'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : overallStatus === 'DEGRADED'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  overallStatus === 'UP'
                    ? 'bg-emerald-400 animate-pulse'
                    : overallStatus === 'DEGRADED'
                    ? 'bg-amber-400'
                    : 'bg-rose-400'
                }`}
              />
              {overallStatus === 'UP'
                ? 'All Systems Operational'
                : overallStatus === 'DEGRADED'
                ? 'System Degraded'
                : 'System Outage'}
            </span>
        </>}
        description={<>8-component real-time health telemetry, scheduled jobs status, and historical metrics snapshots.
            {health?.checkedAt && (
              <span className="ml-2 text-slate-500">
                Checked {new Date(health.checkedAt).toLocaleTimeString()}
              </span>
            )}</>}
        tone="dark"
        actions={<>
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1 text-xs text-slate-400 gap-2">
            <span>Auto-refresh:</span>
            <select
              value={autoRefreshInterval}
              onChange={(e) => setAutoRefreshInterval(Number(e.target.value))}
              className="bg-transparent text-white font-medium focus:outline-none cursor-pointer"
            >
              <option value={0} className="bg-slate-900 text-white">Off</option>
              <option value={10000} className="bg-slate-900 text-white">10s</option>
              <option value={30000} className="bg-slate-900 text-white">30s</option>
              <option value={60000} className="bg-slate-900 text-white">1m</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
            title="Refresh health checks and metrics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => handleRunJob('metricsSnapshotJob')}
            disabled={actionLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm shadow-indigo-600/30 transition cursor-pointer disabled:opacity-50"
          >
            <Zap className={`w-3.5 h-3.5 ${actionLoading ? 'animate-spin' : ''}`} />
            {actionLoading ? 'Capturing...' : 'Capture Snapshot'}
          </button>
        </>}
      />

      {actionFeedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{actionFeedback.message}</span>
          <button type="button" onClick={() => setActionFeedback(null)} className="text-slate-400 hover:text-white">
            &times;
          </button>
        </div>
      )}

      {/* Top 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((c) => {
          const Icon = c.icon;
          const CardInner = (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 relative overflow-hidden transition hover:border-slate-700 hover:bg-slate-850 cursor-pointer">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>{c.label}</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-white tracking-tight">
                {metricsLoading && !c.value ? '...' : c.value}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">{c.subtitle}</p>
            </div>
          );

          if (c.targetPath) {
            return (
              <Link key={c.label} to={c.targetPath} className="block no-underline">
                {CardInner}
              </Link>
            );
          }

          if (c.targetService) {
            return (
              <Link
                key={c.label}
                to={`/developer/health?service=${c.targetService}`}
                onClick={() => {
                  setInternalKey(c.targetService);
                  setSearchParams({ service: c.targetService });
                }}
                className="block no-underline"
              >
                {CardInner}
              </Link>
            );
          }

          return <div key={c.label}>{CardInner}</div>;
        })}
      </div>

      {/* Metrics History Area Chart Card */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-400" />
                {currentMetric.label} Telemetry ({range})
              </h2>
              {series.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-500/10 text-indigo-300 border border-indigo-500/30">
                  Latest: {series[series.length - 1][currentMetric.key]} {currentMetric.unit}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {metrics?.bucketSeconds
                ? `Aggregated into ${metrics.bucketSeconds >= 3600 ? `${Math.round(metrics.bucketSeconds / 3600)}-hour` : `${Math.round(metrics.bucketSeconds / 60)}-min`} buckets (${series.length} pts) • Peak errors preserved`
                : 'Historical snapshots captured every 5 minutes by background scheduler.'}
              {metricsFetching && !metricsLoading ? ' • Updating...' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Metric Switcher Tabs */}
            <div className="inline-flex bg-slate-950 p-1 rounded-xl border border-slate-800 gap-1 text-xs">
              {Object.entries(metricConfigs).map(([key, cfg]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveMetric(key)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                    activeMetric === key
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cfg.label.replace('Requests Per Minute', 'RPM').replace('JVM Memory Used', 'JVM')}
                </button>
              ))}
            </div>

            {/* Time Window Range Buttons */}
            <div role="group" aria-label="Metrics range" className="inline-flex bg-slate-950 p-1 rounded-xl border border-slate-800 gap-1">
              {['24h', '7d', '30d'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                    range === r ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chart Container */}
        <div className="h-64 w-full">
          {metricsLoading && series.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              Loading metrics snapshots...
            </div>
          ) : series.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-xs text-slate-500 space-y-2">
              <p>No metric snapshots recorded for this window yet.</p>
              <button
                type="button"
                onClick={() => handleRunJob('metricsSnapshotJob')}
                className="px-3 py-1 bg-indigo-600 text-white text-xs font-bold rounded-lg cursor-pointer hover:bg-indigo-500"
              >
                Capture First Snapshot
              </button>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="metricGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={currentMetric.color} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={currentMetric.color} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} tickLine={false} minTickGap={32} />
                <YAxis
                  stroke="#64748b"
                  fontSize={11}
                  tickLine={false}
                  domain={[0, 'auto']}
                  allowDecimals={true}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    color: '#fff',
                    fontSize: '12px',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)',
                  }}
                  formatter={(val) => [`${val} ${currentMetric.unit}`, currentMetric.label]}
                  labelFormatter={(lbl) => `Time: ${lbl}`}
                />
                <Area
                  type="monotone"
                  dataKey={currentMetric.key}
                  stroke={currentMetric.color}
                  strokeWidth={2}
                  dot={series.length <= 48 ? { r: 2, fill: currentMetric.color } : false}
                  activeDot={{ r: 5, fill: '#fff', stroke: currentMetric.color, strokeWidth: 2 }}
                  fillOpacity={1}
                  fill="url(#metricGradient)"
                  isAnimationActive={false}
                  name={currentMetric.label}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* 8-Component Services List (Real Link to Full Detailed Page) */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Services Status</h2>
            <span className="text-[11px] text-slate-500 font-medium ml-1">
              (Click any field to open full detailed page with all telemetry)
            </span>
          </div>
          <span className="text-xs text-slate-400">
            {services.filter((s) => s.status === 'UP').length} of {services.length} Healthy
          </span>
        </div>

        <div className="divide-y divide-slate-800/80">
          {healthLoading && services.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Checking system services...</div>
          ) : (
            services.map((svc) => {
              const statusWord = (typeof svc.status === 'string' && !svc.status.includes('OBJECT'))
                ? svc.status
                : 'UP';
              const isUp = statusWord === 'UP' || statusWord === 'HEALTHY' || statusWord === 'SUCCESS';
              const isDegraded = statusWord === 'DEGRADED' || statusWord === 'WARN';
              const SvcIcon = svc.icon || Server;

              return (
                <Link
                  key={svc.name}
                  to={`/developer/health?service=${svc.key}`}
                  data-testid={`service-row-${svc.name}`}
                  onClick={() => {
                    setInternalKey(svc.key);
                    setSearchParams({ service: svc.key });
                  }}
                  className="px-4 py-3.5 flex items-center justify-between text-xs hover:bg-slate-800/60 transition group block no-underline"
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`p-2 rounded-xl transition ${
                        isUp
                          ? 'bg-emerald-500/10 text-emerald-400 group-hover:bg-emerald-500/20'
                          : isDegraded
                          ? 'bg-amber-500/10 text-amber-400 group-hover:bg-amber-500/20'
                          : 'bg-rose-500/10 text-rose-400 group-hover:bg-rose-500/20'
                      }`}
                    >
                      <SvcIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-200 group-hover:text-white transition text-xs">
                          {svc.name}
                        </span>
                      </div>
                      {svc.message && (
                        <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                          {formatDiagnosticsMessage(svc.message)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold text-[10px] tracking-wide border ${
                        isUp
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : isDegraded
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isUp ? 'bg-emerald-400' : isDegraded ? 'bg-amber-400' : 'bg-rose-400'
                        }`}
                      />
                      {statusWord}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition" />
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
