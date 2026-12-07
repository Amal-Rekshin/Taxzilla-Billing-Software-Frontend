import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  X,
  Zap,
  BellRing
} from 'lucide-react';
import { useMemo, useState } from 'react';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DeveloperAlertsView() {
  const queryClient = useQueryClient();
  const [editingRule, setEditingRule] = useState(null);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [thresholdInput, setThresholdInput] = useState('');
  const [windowInput, setWindowInput] = useState(10);
  const [channelInput, setChannelInput] = useState('EMAIL');
  const [enabledInput, setEnabledInput] = useState(true);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState(30000);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [actionFeedback, setActionFeedback] = useState(null);
  const [rulesSearch, setRulesSearch] = useState('');

  const {
    data: alerts = [],
    isLoading: alertsLoading,
    isFetching: alertsFetching,
    refetch: refetchAlerts,
  } = useQuery({
    queryKey: ['dev', 'alerts'],
    queryFn: () => api.dev.alerts.list(),
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
  });

  const {
    data: rules = [],
    isLoading: rulesLoading,
    isFetching: rulesFetching,
    refetch: refetchRules,
  } = useQuery({
    queryKey: ['dev', 'alertRules'],
    queryFn: () => api.dev.alerts.rules(),
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
  });

  const isRefreshing = alertsFetching || rulesFetching;

  const handleManualRefresh = () => {
    refetchAlerts();
    refetchRules();
  };

  const handleEvaluateRules = async () => {
    setIsEvaluating(true);
    setActionFeedback(null);
    try {
      await api.dev.jobs.runNow('alertEvaluationJob');
      setActionFeedback({
        type: 'success',
        message: 'Alert evaluation completed. All rules checked against live metrics.',
      });
      setTimeout(() => {
        refetchAlerts();
        refetchRules();
      }, 500);
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Failed to trigger alert evaluation job',
      });
      setTimeout(() => setActionFeedback(null), 4000);
    } finally {
      setIsEvaluating(false);
    }
  };

  const openAlerts = alerts.filter(
    (a) => a.state === 'OPEN' || a.state === 'ACKNOWLEDGED'
  );
  const resolvedAlerts = alerts.filter((a) => a.state === 'RESOLVED');

  const handleOpenEditRule = (rule) => {
    setEditingRule(rule);
    setThresholdInput(String(rule.threshold));
    setWindowInput(rule.windowMinutes != null ? rule.windowMinutes : 10);
    setChannelInput(rule.channel || 'EMAIL');
    setEnabledInput(Boolean(rule.enabled));
  };

  const handleSaveRule = async (e) => {
    e.preventDefault();
    if (!editingRule) return;
    try {
      await api.dev.alerts.updateRule(editingRule.id, {
        threshold: Number(thresholdInput),
        windowMinutes: Number(windowInput),
        channel: channelInput,
        enabled: enabledInput,
      });
      setActionFeedback({
        type: 'success',
        message: `Alert rule "${editingRule.name}" updated successfully.`,
      });
      setEditingRule(null);
      queryClient.invalidateQueries({ queryKey: ['dev', 'alertRules'] });
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Failed to update alert rule',
      });
    }
  };

  const handleAcknowledge = async (alertId) => {
    try {
      await api.dev.alerts.acknowledge(alertId);
      setActionFeedback({
        type: 'success',
        message: 'Alert incident acknowledged and recorded in audit log.',
      });
      queryClient.invalidateQueries({ queryKey: ['dev', 'alerts'] });
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Failed to acknowledge alert',
      });
    }
  };

  const filteredRules = useMemo(() => {
    const q = rulesSearch.toLowerCase().trim();
    if (!q) return rules;
    return rules.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.metric.toLowerCase().includes(q) ||
        (r.channel && r.channel.toLowerCase().includes(q))
    );
  }, [rules, rulesSearch]);

  const metricDescriptions = {
    ERROR_RATE_PCT: 'Percentage of uncaught API server errors over window',
    P95_LATENCY_MS: '95th percentile response latency threshold',
    BACKUP_AGE_HOURS: 'Maximum hours since latest successful database backup',
    EMAIL_OUTBOX_SIZE: 'Maximum queued undelivered outgoing email backlog',
    JOB_CONSECUTIVE_FAILURES: 'Consecutive execution failure count threshold',
    FAILED_LOGINS_COUNT: 'Spike in invalid login credentials within window',
  };

  return (
    <div className="space-y-6">
      {/* Header & Global Controls */}
      <PageSectionHeader
        icon={BellRing}
        title="Alerts &amp; Rules"
        badge={<>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                openAlerts.length === 0
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  openAlerts.length === 0 ? 'bg-emerald-400' : 'bg-rose-400 animate-pulse'
                }`}
              />
              {openAlerts.length === 0
                ? 'All Systems Nominal'
                : `${openAlerts.length} Active Incident(s)`}
            </span>
        </>}
        description="Automated threshold evaluation, incident dispatching, and configurable operational alert rules."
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
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleEvaluateRules}
            disabled={isEvaluating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm shadow-indigo-600/30 transition cursor-pointer disabled:opacity-50"
          >
            <Zap className={`w-3.5 h-3.5 ${isEvaluating ? 'animate-spin' : ''}`} />
            {isEvaluating ? 'Evaluating...' : 'Evaluate Rules Now'}
          </button>
        </>}
      />

      {/* Action Feedback Banner */}
      {actionFeedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between animate-in fade-in ${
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
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Stat KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Configured Rules</span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Sliders className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-white">{rules.length}</div>
          <p className="mt-1 text-[11px] text-slate-500">
            {rules.filter((r) => r.enabled).length} active threshold rules
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Open Incidents</span>
            <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400">
              <Bell className="w-4 h-4" />
            </div>
          </div>
          <div className={`mt-2 text-2xl font-black ${openAlerts.length > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
            {openAlerts.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Unresolved operational breaches</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Resolved Incidents</span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-400">{resolvedAlerts.length}</div>
          <p className="mt-1 text-[11px] text-slate-500">Historically mitigated events</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Dispatch Channels</span>
            <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
              <Mail className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-white">EMAIL</div>
          <p className="mt-1 text-[11px] text-slate-500">Super Admin & Developer alert</p>
        </div>
      </div>

      {/* 1. Open Alerts Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-bold text-white">Open Alerts ({openAlerts.length})</h2>
          </div>
          <span className="text-xs text-slate-400">Real-time incident state</span>
        </div>

        <div className="divide-y divide-slate-800/80">
          {alertsLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-400" />
              Checking open incidents...
            </div>
          ) : openAlerts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center justify-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-emerald-400/80 mb-1" />
              <p className="font-semibold text-slate-300">No open alerts. All systems nominal.</p>
              <p className="text-[11px] text-slate-500">Metrics are currently within all defined threshold ranges.</p>
            </div>
          ) : (
            openAlerts.map((a) => (
              <div
                key={a.id}
                onClick={() => setSelectedAlert(a)}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs hover:bg-slate-800/40 cursor-pointer transition group"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white group-hover:text-indigo-300 transition text-sm">
                      {a.ruleName}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        a.state === 'OPEN'
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                          : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {a.state}
                    </span>
                  </div>
                  <div className="text-slate-300 text-xs">{a.message}</div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-3 mt-1">
                    <span>Opened: {a.openedAt ? new Date(a.openedAt).toLocaleString() : 'N/A'}</span>
                    {a.value != null && <span>Current Value: <strong className="text-white font-mono">{a.value}</strong></span>}
                  </div>
                </div>

                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  {a.state === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => handleAcknowledge(a.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer transition text-xs shadow-sm shadow-amber-600/30"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Acknowledge
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedAlert(a)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                    title="Inspect incident details"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 2. Alert Rules Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Configurable Alert Rules</h2>
            <span className="text-[11px] text-slate-500 font-medium ml-1">
              (Click any row to customize thresholds and channels)
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={rulesSearch}
              onChange={(e) => setRulesSearch(e.target.value)}
              placeholder="Search rules..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition w-48 sm:w-60"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Rule Name</th>
                <th className="py-3 px-4">Metric Tracked</th>
                <th className="py-3 px-4">Breach Condition</th>
                <th className="py-3 px-4">Window</th>
                <th className="py-3 px-4">Channel</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {rulesLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Loading alert rules...
                  </td>
                </tr>
              ) : filteredRules.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No alert rules match your search.
                  </td>
                </tr>
              ) : (
                filteredRules.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => handleOpenEditRule(r)}
                    className="hover:bg-slate-800/40 cursor-pointer transition group"
                  >
                    <td className="py-3.5 px-4 font-bold text-white group-hover:text-indigo-300 transition">
                      <div>
                        <span>{r.name}</span>
                        {metricDescriptions[r.metric] && (
                          <p className="text-[10px] text-slate-400 font-normal mt-0.5">
                            {metricDescriptions[r.metric]}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-indigo-300 font-semibold">
                      {r.metric}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-200">
                      <span className="text-slate-400 mr-1">{r.comparison === 'LT' ? '<' : '>'}</span>
                      <strong className="text-white">{r.threshold}</strong>
                    </td>
                    <td className="py-3.5 px-4 text-slate-300">
                      <div className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-500" />
                        <span>{r.windowMinutes}m</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                        {r.channel || 'EMAIL'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          r.enabled
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${r.enabled ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                        {r.enabled ? 'ENABLED' : 'DISABLED'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleOpenEditRule(r)}
                        className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition cursor-pointer"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Alert History Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Alert Incident History</h2>
          </div>
          <span className="text-xs text-slate-400">Past 100 system incident events</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Opened</th>
                <th className="py-3 px-4">Rule Name</th>
                <th className="py-3 px-4">Breach Value</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Diagnostic Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {alerts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No alert incident history recorded yet.
                  </td>
                </tr>
              ) : (
                alerts.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => setSelectedAlert(a)}
                    className="hover:bg-slate-800/40 cursor-pointer transition"
                  >
                    <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                      {a.openedAt ? new Date(a.openedAt).toLocaleString() : '—'}
                    </td>
                    <td className="py-3 px-4 font-semibold text-white">{a.ruleName}</td>
                    <td className="py-3 px-4 font-mono text-indigo-300 font-bold">{a.value}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          a.state === 'RESOLVED'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : a.state === 'ACKNOWLEDGED'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                            : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                        }`}
                      >
                        {a.state}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-400 max-w-md truncate">
                      {a.message || 'Threshold breached'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Rule Specification Modal (When row or edit button is clicked) */}
      {editingRule && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Alert Rule"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in"
          onClick={() => setEditingRule(null)}
        >
          <div
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 text-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">{editingRule.name}</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Threshold &amp; Notification Settings</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingRule(null)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 text-xs text-slate-400 space-y-1">
              <div>
                <span className="font-semibold text-slate-300">Metric Tracked: </span>
                <span className="font-mono text-indigo-400">{editingRule.metric}</span>
              </div>
              <div className="text-[11px] text-slate-500">
                {metricDescriptions[editingRule.metric] || 'System metric evaluated periodically'}
              </div>
            </div>

            <form onSubmit={handleSaveRule} className="space-y-4">
              <div>
                <label htmlFor="rule-threshold" className="block text-xs font-bold text-slate-300 mb-1">
                  Threshold Value ({editingRule.comparison === 'LT' ? 'Trigger below' : 'Trigger above'})
                </label>
                <input
                  id="rule-threshold"
                  type="number"
                  step="any"
                  required
                  value={thresholdInput}
                  onChange={(e) => setThresholdInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-indigo-500 transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rule-window" className="block text-xs font-bold text-slate-300 mb-1">
                    Evaluation Window
                  </label>
                  <select
                    id="rule-window"
                    value={windowInput}
                    onChange={(e) => setWindowInput(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none cursor-pointer"
                  >
                    <option value={5}>5 minutes</option>
                    <option value={10}>10 minutes</option>
                    <option value={30}>30 minutes</option>
                    <option value={60}>60 minutes</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="rule-channel" className="block text-xs font-bold text-slate-300 mb-1">
                    Dispatch Channel
                  </label>
                  <select
                    id="rule-channel"
                    value={channelInput}
                    onChange={(e) => setChannelInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="EMAIL">EMAIL</option>
                    <option value="WEBHOOK">WEBHOOK</option>
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white block">Rule Active</span>
                  <span className="text-[11px] text-slate-500">Enable periodic threshold evaluation</span>
                </div>
                <input
                  type="checkbox"
                  checked={enabledInput}
                  onChange={(e) => setEnabledInput(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-0 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRule(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-800 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition shadow-sm shadow-indigo-600/30"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Incident Details Inspection Modal (When clicking any alert incident) */}
      {selectedAlert && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in"
          onClick={() => setSelectedAlert(null)}
        >
          <div
            className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 text-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">{selectedAlert.ruleName}</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Incident Telemetry Diagnostics</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlert(null)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Incident State</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                    selectedAlert.state === 'RESOLVED'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : selectedAlert.state === 'ACKNOWLEDGED'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                      : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                  }`}
                >
                  {selectedAlert.state}
                </span>
              </div>
              <div className="text-xs text-slate-200 pt-1 border-t border-slate-800/60 font-mono">
                {selectedAlert.message}
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl divide-y divide-slate-800/70 text-xs">
              <div className="p-2.5 px-3 flex items-center justify-between">
                <span className="text-slate-400">Opened At</span>
                <span className="font-mono text-slate-200">
                  {selectedAlert.openedAt ? new Date(selectedAlert.openedAt).toLocaleString() : 'N/A'}
                </span>
              </div>
              <div className="p-2.5 px-3 flex items-center justify-between">
                <span className="text-slate-400">Breach Value</span>
                <span className="font-mono text-rose-400 font-bold">{selectedAlert.value}</span>
              </div>
              <div className="p-2.5 px-3 flex items-center justify-between">
                <span className="text-slate-400">Acknowledged At</span>
                <span className="font-mono text-slate-200">
                  {selectedAlert.acknowledgedAt
                    ? new Date(selectedAlert.acknowledgedAt).toLocaleString()
                    : 'Pending Acknowledgment'}
                </span>
              </div>
              <div className="p-2.5 px-3 flex items-center justify-between">
                <span className="text-slate-400">Resolved At</span>
                <span className="font-mono text-slate-200">
                  {selectedAlert.resolvedAt
                    ? new Date(selectedAlert.resolvedAt).toLocaleString()
                    : 'Unresolved (Active Incident)'}
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              {selectedAlert.state === 'OPEN' && (
                <button
                  type="button"
                  onClick={() => {
                    handleAcknowledge(selectedAlert.id);
                    setSelectedAlert(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white transition cursor-pointer inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Acknowledge Incident
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedAlert(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white transition cursor-pointer"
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
