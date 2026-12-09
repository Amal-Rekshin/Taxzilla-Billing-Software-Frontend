import React, { useState, useEffect, useMemo } from 'react';
import {
  Mail,
  Shield,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Search,
  Filter,
  Layers,
  ArrowRight,
  Server,
  Activity,
  Send,
  Lock,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  Info
} from 'lucide-react';
import api from '../../../services/api';
import { EMAIL_LOG_FILTERS, emailStatusLabel, isEmailAccepted } from '../../../utils/emailStatus';

const CATEGORIES = [
  { id: 'ALL', label: 'All Categories' },
  { id: 'AUTHENTICATION', label: 'Authentication' },
  { id: 'USER_MANAGEMENT', label: 'User Management' },
  { id: 'SALES_INVOICES', label: 'Sales & Invoices' },
  { id: 'PURCHASES', label: 'Purchases' },
  { id: 'PAYMENTS', label: 'Payments' },
  { id: 'SUBSCRIPTION_BILLING', label: 'Subscription & Billing' },
  { id: 'INVENTORY', label: 'Inventory' },
  { id: 'ACCOUNTANT_CA', label: 'Accountant & CA' },
  { id: 'REPORTS', label: 'Reports' },
  { id: 'SYSTEM_SECURITY', label: 'System & Security' },
];

export default function DeveloperEmailManagementView() {
  const [activeTab, setActiveTab] = useState('registry'); // registry | monitoring | defaults
  const [features, setFeatures] = useState([]);
  const [policies, setPolicies] = useState({});
  const [statistics, setStatistics] = useState(null);
  const [logs, setLogs] = useState([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logPage, setLogPage] = useState(0);
  const [logStatusFilter, setLogStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [retryingId, setRetryingId] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);

  // Edit policy state
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [editRoutingMode, setEditRoutingMode] = useState('OWNER');
  const [editFallback, setEditFallback] = useState(true);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Global default state
  const [defaultRoutingMode, setDefaultRoutingMode] = useState('OWNER');
  const [savingDefault, setSavingDefault] = useState(false);

  const fetchData = async () => {
    try {
      setRefreshing(true);
      const [featRes, polRes, statsRes] = await Promise.all([
        api.emailManagement.getFeatures(),
        api.emailManagement.getPolicies({ scopeType: 'GLOBAL_DEFAULT' }),
        api.emailManagement.getStatistics(),
      ]);

      setFeatures(Array.isArray(featRes) ? featRes : featRes?.data || []);

      const polMap = {};
      const polList = Array.isArray(polRes) ? polRes : polRes?.data || [];
      polList.forEach((p) => {
        polMap[p.featureKey] = p;
      });
      setPolicies(polMap);
      setStatistics(statsRes);
    } catch (err) {
      console.error('Failed to load email registry:', err);
      setStatusMessage({ type: 'error', text: 'Failed to load registry data: ' + (err.message || err) });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await api.emailManagement.getLogs({
        page: logPage,
        size: 15,
        status: logStatusFilter !== 'ALL' ? logStatusFilter : undefined,
      });
      setLogs(res?.content || []);
      setLogsTotal(res?.totalElements || 0);
    } catch (err) {
      console.error('Failed to load delivery logs:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab === 'monitoring') {
      fetchLogs();
    }
  }, [activeTab, logPage, logStatusFilter]);

  const filteredFeatures = useMemo(() => {
    return features.filter((f) => {
      const matchesSearch =
        f.featureName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.featureKey.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (f.description && f.description.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCat = selectedCategory === 'ALL' || f.category === selectedCategory;
      return matchesSearch && matchesCat;
    });
  }, [features, searchQuery, selectedCategory]);

  const handleOpenEdit = (feat) => {
    const pol = policies[feat.featureKey] || {};
    setEditingPolicy(feat);
    setEditRoutingMode(pol.routingMode || 'OWNER');
    setEditFallback(pol.fallbackToOwner !== false);
  };

  const handleSavePolicy = async () => {
    if (!editingPolicy) return;
    try {
      setSavingPolicy(true);
      await api.emailManagement.updatePolicy(
        editingPolicy.featureKey,
        {
          routingMode: editRoutingMode,
          fallbackToOwner: editFallback,
          enabled: editRoutingMode !== 'DISABLED',
        },
        { scopeType: 'GLOBAL_DEFAULT' }
      );

      setStatusMessage({ type: 'success', text: `Policy for ${editingPolicy.featureName} saved successfully.` });
      setEditingPolicy(null);
      await fetchData();
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Failed to update policy: ' + (err.message || err) });
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleRetryLog = async (id) => {
    try {
      setRetryingId(id);
      await api.emailManagement.retryLog(id);
      setStatusMessage({ type: 'success', text: 'Email delivery re-queued successfully!' });
      await fetchLogs();
      const stats = await api.emailManagement.getStatistics();
      setStatistics(stats);
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Retry failed: ' + (err.message || err) });
    } finally {
      setRetryingId(null);
    }
  };

  const handleApplyGlobalDefault = async () => {
    try {
      setSavingDefault(true);
      const items = features
        .filter((f) => !f.mandatory || defaultRoutingMode !== 'DISABLED')
        .map((f) => ({
          featureKey: f.featureKey,
          routingMode: defaultRoutingMode,
          fallbackToOwner: true,
          enabled: defaultRoutingMode !== 'DISABLED',
        }));

      const featureRoutings = Object.fromEntries(items.map((item) => [item.featureKey, item.routingMode]));

      await api.emailManagement.bulkUpdatePolicies({
        scopeType: 'GLOBAL_DEFAULT',
        featureRoutings,
        fallbackToOwner: true,
        items,
      });

      setStatusMessage({
        type: 'success',
        text: `Global default routing set to ${defaultRoutingMode} across ${items.length} features.`,
      });
      await fetchData();
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Failed to apply global default: ' + (err.message || err) });
    } finally {
      setSavingDefault(false);
    }
  };

  return (
    <div className=" max-w-full mx-auto space-y-6 text-slate-100">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#753C8D]/20 border border-[#753C8D]/40 text-purple-300 flex items-center justify-center font-bold shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">Centralized Email Management</h1>
              <p className="text-xs text-slate-400">
                Platform-level feature registry, routing policies, mandatory security enforcement, and live delivery monitoring.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchData}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-200 hover:bg-slate-800 hover:text-white flex items-center gap-1.5 transition shadow-xs cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-purple-400' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Status banner */}
      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl text-xs flex items-center justify-between gap-3 ${
            statusMessage.type === 'error'
              ? 'bg-rose-500/10 border border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-purple-400" /> Canonical Features
          </div>
          <div className="text-2xl font-black text-white">{features.length}</div>
          <div className="text-[11px] text-slate-400 mt-1">
            {features.filter((f) => f.mandatory).length} Mandatory Security Policies
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Total Sent
          </div>
          <div className="text-2xl font-black text-emerald-400">{statistics?.totalSent ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">Delivered via SMTP / Providers</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-amber-400" /> Pending Queue
          </div>
          <div className="text-2xl font-black text-amber-400">{statistics?.totalPending ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">In active dispatch pipeline</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5 text-rose-400" /> Delivery Failures
          </div>
          <div className="text-2xl font-black text-rose-400">{statistics?.totalFailed ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">Requires manual or auto retry</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-purple-400" /> Health Ratio
          </div>
          <div className="text-2xl font-black text-purple-300">
            {statistics?.totalSent + statistics?.totalFailed > 0
              ? `${Math.round((statistics.totalSent / (statistics.totalSent + statistics.totalFailed)) * 100)}%`
              : '100%'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Delivery Success Rate</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 overflow-x-auto">
        {[
          { id: 'registry', label: 'Feature Registry & Policies', icon: Layers },
          { id: 'monitoring', label: 'Platform Email Monitoring', icon: Activity },
          { id: 'defaults', label: 'Global Defaults & Security Policy', icon: Shield },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'border-[#753C8D] text-purple-300 bg-[#753C8D]/10 rounded-t-lg'
                  : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-900/50 rounded-t-lg'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: REGISTRY & POLICIES */}
      {activeTab === 'registry' && (
        <div className="space-y-4">
          {/* Filters & Search */}
          <div className="flex flex-col md:flex-row items-center gap-3 justify-between bg-slate-900 p-3.5 rounded-2xl border border-slate-800">
            <div className="relative w-full md:w-96">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search feature key, name, or description..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:ring-2 focus:ring-[#753C8D]/30 focus:border-purple-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-200 focus:outline-none focus:border-purple-500 cursor-pointer"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Features Table */}
          <div className="bg-slate-900 rounded-2xl border border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Feature Name & Key</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Routing Mode</th>
                    <th className="px-4 py-3">Security Restriction</th>
                    <th className="px-4 py-3">Fallback</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredFeatures.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-xs">
                        No email features match your search criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredFeatures.map((feat) => {
                      const pol = policies[feat.featureKey] || {};
                      const routing = pol.routingMode || 'OWNER';
                      const isMandatory = feat.mandatory;

                      return (
                        <tr key={feat.featureKey} className="hover:bg-slate-800/40 transition">
                          <td className="px-4 py-3">
                            <div className="font-bold text-white">{feat.featureName}</div>
                            <div className="text-[11px] font-mono text-purple-300">{feat.featureKey}</div>
                            {feat.description && (
                              <div className="text-[11px] text-slate-400 mt-0.5 max-w-md">{feat.description}</div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-slate-300 font-semibold text-[10px]">
                              {feat.category}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold tracking-tight inline-flex items-center gap-1 ${
                                routing === 'OWNER'
                                  ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                                  : routing === 'SUPER_ADMIN'
                                  ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                                  : 'bg-slate-800 text-slate-400 border border-slate-700'
                              }`}
                            >
                              <Server className="w-3 h-3" />
                              {routing}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {isMandatory ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
                                <Lock className="w-3 h-3 text-amber-400" /> Mandatory (Cannot Disable)
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">Optional</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`text-[11px] font-semibold ${
                                pol.fallbackToOwner !== false ? 'text-emerald-400' : 'text-slate-500'
                              }`}
                            >
                              {pol.fallbackToOwner !== false ? 'Owner Fallback ON' : 'Off'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(feat)}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold text-purple-300 bg-[#753C8D]/25 hover:bg-[#753C8D]/40 border border-purple-500/30 transition cursor-pointer"
                            >
                              Configure
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PLATFORM EMAIL MONITORING */}
      {activeTab === 'monitoring' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 p-3.5 rounded-2xl border border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="text-xs font-bold text-slate-300 mr-1 whitespace-nowrap">Filter Status:</span>
              {EMAIL_LOG_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setLogStatusFilter(st);
                    setLogPage(0);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    logStatusFilter === st
                      ? 'bg-[#753C8D] text-white shadow-xs'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {emailStatusLabel(st)}
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-400 whitespace-nowrap">
              Showing page {logPage + 1} ({logsTotal} total events)
            </div>
          </div>

          <div className="bg-slate-900 rounded-2xl border border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">Timestamp</th>
                    <th className="px-4 py-3 whitespace-nowrap">Feature</th>
                    <th className="px-4 py-3 whitespace-nowrap">Recipient</th>
                    <th className="px-4 py-3 whitespace-nowrap">Provider</th>
                    <th className="px-4 py-3 whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 whitespace-nowrap">Latency / Error</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400 text-xs">
                        No delivery logs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((lg) => {
                      return (
                        <tr key={lg.id} className="hover:bg-slate-800/40 transition">
                          <td className="px-4 py-3 text-slate-400 font-mono text-[11px] whitespace-nowrap">
                            {lg.createdAt ? new Date(lg.createdAt).toLocaleString() : '-'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-mono text-purple-300 font-bold">{lg.featureKey}</span>
                          </td>
                          <td className="px-4 py-3 font-semibold text-white">{lg.recipient}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700/80 text-slate-300 font-mono text-[10px]">
                              {lg.provider || 'SMTP'}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                                isEmailAccepted(lg.status)
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : lg.status === 'FAILED'
                                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                  : lg.status === 'SKIPPED'
                                  ? 'bg-slate-800 text-slate-400 border border-slate-700'
                                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              }`}
                            >
                              {emailStatusLabel(lg.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3 max-w-xs truncate">
                            {isEmailAccepted(lg.status) ? (
                              <span className="text-emerald-400 font-mono text-[11px]">
                                {lg.latencyMs != null ? `${lg.latencyMs}ms` : 'Accepted'}
                              </span>
                            ) : (
                              <span className="text-rose-400 text-[11px]" title={lg.sanitizedErrorMessage}>
                                {lg.sanitizedErrorMessage || '-'}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {lg.status === 'FAILED' && (
                              <button
                                type="button"
                                disabled={retryingId === lg.outboxId}
                                onClick={() => handleRetryLog(lg.outboxId)}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 transition cursor-pointer flex items-center gap-1 ml-auto"
                              >
                                <RotateCcw
                                  className={`w-3 h-3 ${retryingId === lg.outboxId ? 'animate-spin' : ''}`}
                                />
                                Retry
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {logsTotal > 15 && (
              <div className="p-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-300">
                <button
                  type="button"
                  disabled={logPage === 0}
                  onClick={() => setLogPage((p) => Math.max(0, p - 1))}
                  className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-40 cursor-pointer font-bold"
                >
                  Previous
                </button>
                <span className="text-slate-400">
                  Page {logPage + 1} of {Math.ceil(logsTotal / 15)}
                </span>
                <button
                  type="button"
                  disabled={(logPage + 1) * 15 >= logsTotal}
                  onClick={() => setLogPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-40 cursor-pointer font-bold"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL DEFAULTS & MANDATORY POLICIES */}
      {activeTab === 'defaults' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Global Default Setup */}
          <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-2 text-white font-bold text-sm">
              <Server className="w-4 h-4 text-purple-400" />
              Global Default Routing Mode
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Define the default routing target for all newly registered email features across Taxzilla. Global defaults
              ensure new capabilities automatically use the correct mail infrastructure without requiring manual overrides.
            </p>

            <div className="space-y-3 pt-2">
              <label className="block text-xs font-bold text-slate-300">Platform Default Strategy</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDefaultRoutingMode('OWNER')}
                  className={`p-3.5 rounded-xl border text-left cursor-pointer transition ${
                    defaultRoutingMode === 'OWNER'
                      ? 'border-purple-500 bg-[#753C8D]/20 ring-2 ring-[#753C8D]/30'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                  }`}
                >
                  <div className="font-bold text-xs text-white">OWNER Mode</div>
                  <div className="text-[11px] text-slate-400 mt-1">Use Platform Owner SMTP for newly added features.</div>
                </button>

                <button
                  type="button"
                  onClick={() => setDefaultRoutingMode('SUPER_ADMIN')}
                  className={`p-3.5 rounded-xl border text-left cursor-pointer transition ${
                    defaultRoutingMode === 'SUPER_ADMIN'
                      ? 'border-sky-500 bg-sky-500/15 ring-2 ring-sky-500/30'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                  }`}
                >
                  <div className="font-bold text-xs text-white">SUPER_ADMIN Mode</div>
                  <div className="text-[11px] text-slate-400 mt-1">Use tenant hierarchy Super Admin SMTP credentials.</div>
                </button>
              </div>

              <div className="pt-3">
                <button
                  type="button"
                  disabled={savingDefault}
                  onClick={handleApplyGlobalDefault}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white font-bold text-xs shadow-xs cursor-pointer transition flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {savingDefault ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Apply Default Mode to All Optional Features</span>
                </button>
              </div>
            </div>
          </div>

          {/* Mandatory Security Policies Explanation */}
          <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-2 text-white font-bold text-sm">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              Mandatory Security Email Policies
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Taxzilla enforces strict backend validation to prevent disabling mission-critical authentication, security
              alerts, and compliance notifications. Even if a user or tenant attempts to set these to DISABLED, the backend
              rejects the request with <code className="text-purple-300 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800 font-mono">400 Bad Request</code>.
            </p>

            <div className="space-y-2 pt-2">
              {[
                {
                  key: 'auth.account_registration',
                  name: 'Account Registration',
                  reason: 'Ensures new users receive immediate account setup links and credentials verification.',
                },
                {
                  key: 'auth.forgot_password',
                  name: 'Forgot Password',
                  reason: 'Mandatory password recovery access link. Account takeover risk if suppressed.',
                },
                {
                  key: 'auth.password_reset_confirmation',
                  name: 'Password Reset Confirmation',
                  reason: 'Alerts account holder immediately if password is altered maliciously.',
                },
                {
                  key: 'auth.password_changed_alert',
                  name: 'Password Changed Alert',
                  reason: 'Real-time security telemetry to safeguard organizational accounts.',
                },
                {
                  key: 'system.important_alert',
                  name: 'Important System Alerts',
                  reason: 'Emergency security advisories, billing lockouts, and compliance notices.',
                },
              ].map((item) => (
                <div key={item.key} className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{item.name}</span>
                    <span className="font-mono text-[10px] text-purple-300 bg-slate-950 px-2 py-0.5 rounded border border-amber-500/30">
                      {item.key}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Edit Policy Modal */}
      {editingPolicy && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-800 animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 flex items-center justify-between border-b border-slate-800">
              <h2 className="text-sm font-bold text-white tracking-tight">Configure Email Feature Policy</h2>
              <button
                type="button"
                onClick={() => setEditingPolicy(null)}
                className="text-slate-400 hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <div className="text-xs font-bold text-white">{editingPolicy.featureName}</div>
                <div className="text-[11px] font-mono text-purple-300">{editingPolicy.featureKey}</div>
                {editingPolicy.description && (
                  <p className="text-xs text-slate-400 mt-1">{editingPolicy.description}</p>
                )}
              </div>

              {editingPolicy.mandatory && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>This feature is mandatory. Disabling is strictly prohibited by security policy.</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-300">Routing Mode</label>
                <select
                  value={editRoutingMode}
                  onChange={(e) => setEditRoutingMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100 focus:ring-2 focus:ring-[#753C8D]/30 focus:border-purple-500 focus:outline-none"
                >
                  <option value="OWNER">OWNER - Route through Platform Owner SMTP</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN - Route through tenant Super Admin SMTP</option>
                  {!editingPolicy.mandatory && (
                    <option value="DISABLED">DISABLED - Do not send emails for this feature</option>
                  )}
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="editFallbackCheck"
                  checked={editFallback}
                  onChange={(e) => setEditFallback(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-[#753C8D] focus:ring-[#753C8D]"
                />
                <label htmlFor="editFallbackCheck" className="text-xs text-slate-300 font-medium cursor-pointer">
                  Fallback to Platform Owner SMTP if Super Admin SMTP is unconfigured or unavailable
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingPolicy(null)}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingPolicy}
                  onClick={handleSavePolicy}
                  className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white text-xs font-bold shadow-xs cursor-pointer transition flex items-center gap-1.5 disabled:opacity-60"
                >
                  {savingPolicy && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Policy</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
