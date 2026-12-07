import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  Code2,
  Copy,
  Edit3,
  Eye,
  Flag,
  Globe,
  Layers,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Terminal,
  ToggleLeft,
  ToggleRight,
  X
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DeveloperFeatureFlagsView() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const flagParam = searchParams.get('flag');

  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [autoRefreshInterval, setAutoRefreshInterval] = useState(30000); // 30s
  const [internalSelectedKey, setInternalSelectedKey] = useState(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState({
    id: null,
    key: '',
    description: '',
    enabled: false,
    scopeType: 'ALL',
    planIdsText: '',
    orgIdsText: '',
  });

  const [actionFeedback, setActionFeedback] = useState(null);
  const [error, setError] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const {
    data: flagsData,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['dev', 'flags'],
    queryFn: () => api.dev.flags.list(),
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval : false,
  });

  const flags = useMemo(() => {
    return Array.isArray(flagsData) ? flagsData : flagsData?.items || [];
  }, [flagsData]);

  // Determine active flag for full detailed page
  const selectedKey = flagParam || internalSelectedKey;
  const activeFlag = useMemo(() => {
    if (!selectedKey) return null;
    return (
      flags.find(
        (f) =>
          f.key.toLowerCase() === String(selectedKey).toLowerCase() ||
          String(f.id) === String(selectedKey)
      ) || null
    );
  }, [flags, selectedKey]);

  const handleSelectFlag = (flag) => {
    setInternalSelectedKey(flag.key);
    setSearchParams({ flag: flag.key });
  };

  const handleBackToList = () => {
    setInternalSelectedKey(null);
    setSearchParams({});
  };

  const handleCopy = (text, type = 'key') => {
    if (!text) return;
    navigator.clipboard?.writeText(String(text));
    if (type === 'key') {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } else {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    }
  };

  const openCreate = () => {
    setForm({
      id: null,
      key: '',
      description: '',
      enabled: false,
      scopeType: 'ALL',
      planIdsText: '',
      orgIdsText: '',
    });
    setError(null);
    setEditorOpen(true);
  };

  const openEdit = (flag) => {
    setForm({
      id: flag.id,
      key: flag.key,
      description: flag.description || '',
      enabled: Boolean(flag.enabled),
      scopeType: flag.scopeType || 'ALL',
      planIdsText: (flag.planIds || []).join(', '),
      orgIdsText: (flag.organizationIds || []).join(', '),
    });
    setError(null);
    setEditorOpen(true);
  };

  const handleToggle = async (flag, e) => {
    e?.stopPropagation();
    setError(null);
    setTogglingId(flag.id || flag.key);
    try {
      const nextState = !flag.enabled;
      await api.dev.flags.update(flag.id, { enabled: nextState });
      setActionFeedback({
        type: 'success',
        message: `Feature flag "${flag.key}" is now ${nextState ? 'ENABLED' : 'DISABLED'}. 60s cache evicted.`,
      });
      queryClient.invalidateQueries({ queryKey: ['dev', 'flags'] });
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      setError(err?.message || 'Failed to toggle feature flag state.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError(null);
    const planIds = form.planIdsText.split(',').map((s) => s.trim()).filter(Boolean);
    const organizationIds = form.orgIdsText.split(',').map((s) => s.trim()).filter(Boolean);

    try {
      if (form.id) {
        await api.dev.flags.update(form.id, {
          description: form.description,
          enabled: form.enabled,
          scopeType: form.scopeType,
          planIds,
          organizationIds,
        });
        setActionFeedback({
          type: 'success',
          message: `Feature flag "${form.key}" updated successfully.`,
        });
      } else {
        await api.dev.flags.save({
          key: form.key,
          description: form.description,
          enabled: form.enabled,
          scopeType: form.scopeType,
          planIds,
          organizationIds,
        });
        setActionFeedback({
          type: 'success',
          message: `Feature flag "${form.key}" created successfully.`,
        });
      }
      setEditorOpen(false);
      queryClient.invalidateQueries({ queryKey: ['dev', 'flags'] });
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      setError(err?.message || 'Failed to save feature flag.');
    }
  };

  // KPI Computations
  const totalFlags = flags.length;
  const globallyActive = flags.filter((f) => f.enabled && f.scopeType === 'ALL').length;
  const scopedActive = flags.filter((f) => f.enabled && f.scopeType !== 'ALL').length;
  const inactiveFlags = flags.filter((f) => !f.enabled).length;

  // Filtered Flags
  const filteredFlags = useMemo(() => {
    return flags.filter((f) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        f.key.toLowerCase().includes(q) ||
        (f.description && f.description.toLowerCase().includes(q));

      if (!matchesSearch) return false;

      if (scopeFilter !== 'ALL') {
        if (f.scopeType !== scopeFilter) return false;
      }

      if (statusFilter === 'ENABLED') return f.enabled;
      if (statusFilter === 'DISABLED') return !f.enabled;

      return true;
    });
  }, [flags, searchQuery, scopeFilter, statusFilter]);

  /* ========================================================================
     DETAILED FEATURE FLAG VIEW (Opened when any field or row is clicked)
     ======================================================================== */
  if (activeFlag) {
    const isGlobal = activeFlag.scopeType === 'ALL';
    const isPlan = activeFlag.scopeType === 'PLAN';
    const isOrg = activeFlag.scopeType === 'ORG_LIST';

    return (
      <div className="space-y-6 animate-in fade-in">
        {/* Navigation Breadcrumb & Back Action */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBackToList}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Feature Flags
            </button>
            <span className="text-slate-600">/</span>
            <span className="text-xs font-bold text-slate-400">Rollout Telemetry</span>
            <span className="text-slate-600">/</span>
            <span className="text-xs font-mono font-bold text-white">{activeFlag.key}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-indigo-400' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Action Feedback Banner */}
        {actionFeedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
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

        {/* Detailed Flag Header Banner */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 relative overflow-hidden shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div
                className={`p-3.5 rounded-2xl ${
                  activeFlag.enabled
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                    : 'bg-slate-800 text-slate-400 border border-slate-700/50'
                }`}
              >
                <Flag className="w-8 h-8" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl font-black text-white font-mono">{activeFlag.key}</h1>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeFlag.key, 'key')}
                    className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
                    title="Copy Flag Key"
                  >
                    {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold text-xs border ${
                      activeFlag.enabled
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${activeFlag.enabled ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                    {activeFlag.enabled ? 'ENABLED' : 'DISABLED'}
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 inline-flex items-center gap-1">
                    {isGlobal ? <Globe className="w-3.5 h-3.5" /> : isPlan ? <Layers className="w-3.5 h-3.5" /> : <Building2 className="w-3.5 h-3.5" />}
                    Scope: {activeFlag.scopeType}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-2 max-w-3xl leading-relaxed">
                  {activeFlag.description || 'No description provided for this feature flag.'}
                </p>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => handleToggle(activeFlag, e)}
                disabled={togglingId === (activeFlag.id || activeFlag.key)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer inline-flex items-center gap-2 ${
                  activeFlag.enabled
                    ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/20'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20'
                }`}
              >
                {activeFlag.enabled ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                {activeFlag.enabled ? 'Disable Flag' : 'Enable Flag'}
              </button>
              <button
                type="button"
                onClick={() => openEdit(activeFlag)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white transition cursor-pointer inline-flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5 text-indigo-400" />
                Edit Scope &amp; Target
              </button>
            </div>
          </div>
        </div>

        {/* 4 Technical Telemetry KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <span className="text-xs text-slate-400 font-bold">Target Audience Reach</span>
            <div className="mt-2 text-2xl font-black text-white">
              {isGlobal ? '100% of Tenants' : isPlan ? `${activeFlag.planIds?.length || 0} Plan Tier(s)` : `${activeFlag.organizationIds?.length || 0} Specific Org(s)`}
            </div>
            <p className="mt-1 text-[11px] text-indigo-400">
              {isGlobal ? 'Platform-wide unrestricted rollout' : isPlan ? 'Restricted to subscription tiers' : 'Whitelisted organizations'}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <span className="text-xs text-slate-400 font-bold">Evaluation Mode</span>
            <div className="mt-2 text-2xl font-black text-emerald-400">&lt; 1 ms</div>
            <p className="mt-1 text-[11px] text-slate-500">In-memory Caffeine with 60s TTL</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <span className="text-xs text-slate-400 font-bold">Audit Trail Status</span>
            <div className="mt-2 text-2xl font-black text-white">SHA-256</div>
            <p className="mt-1 text-[11px] text-slate-500">All state changes immutably logged</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <span className="text-xs text-slate-400 font-bold">Lifecycle Phase</span>
            <div className={`mt-2 text-2xl font-black ${activeFlag.enabled ? 'text-emerald-400' : 'text-slate-400'}`}>
              {activeFlag.enabled ? 'Production Live' : 'Suspended / Inactive'}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Controlled by Level 1 Developer</p>
          </div>
        </div>

        {/* Technical Specification & Target Configuration */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Target Scope Details */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Sliders className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-bold text-white">Rollout Scope Configuration</h2>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Scope Type</span>
                <span className="font-mono font-bold text-indigo-300">{activeFlag.scopeType}</span>
              </div>

              {isPlan && (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <span className="text-slate-400 block font-bold">Whitelisted Subscription Plan Tiers</span>
                  {(activeFlag.planIds || []).length === 0 ? (
                    <span className="text-slate-500 italic">No plans assigned yet.</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activeFlag.planIds.map((pid) => (
                        <span key={pid} className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono text-[11px] font-bold">
                          {pid}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {isOrg && (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-bold">Target Organization UUIDs</span>
                    <span className="text-[10px] text-slate-500">{(activeFlag.organizationIds || []).length} registered</span>
                  </div>
                  {(activeFlag.organizationIds || []).length === 0 ? (
                    <span className="text-slate-500 italic">No organization IDs assigned.</span>
                  ) : (
                    <div className="space-y-1 max-h-40 overflow-y-auto">
                      {activeFlag.organizationIds.map((oid) => (
                        <div key={oid} className="p-1.5 px-2 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[11px] text-slate-300 flex items-center justify-between">
                          <span>{oid}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(oid, 'key')}
                            className="text-slate-500 hover:text-white"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Last Modified Timestamp</span>
                <span className="font-mono text-slate-300">
                  {activeFlag.updatedAt ? new Date(activeFlag.updatedAt).toLocaleString() : '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Created Timestamp</span>
                <span className="font-mono text-slate-300">
                  {activeFlag.createdAt ? new Date(activeFlag.createdAt).toLocaleString() : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Developer Code Snippets & Resolution Logic */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Code2 className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-white">Application Integration &amp; Usage</h2>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-400 block font-bold mb-1">Backend Resolution (Spring Boot)</span>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[11px] text-emerald-300 overflow-x-auto select-all">
                  <code>{`if (flagService.isEnabled("${activeFlag.key}", orgId, planId)) {\n    // Execute feature pathway\n}`}</code>
                </div>
              </div>

              <div>
                <span className="text-slate-400 block font-bold mb-1">Frontend Resolution (React Hook)</span>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[11px] text-indigo-300 overflow-x-auto select-all">
                  <code>{`const isFeatureEnabled = useFeature("${activeFlag.key}");\nif (isFeatureEnabled) {\n    return <NewFeatureComponent />;\n}`}</code>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-500/30 text-indigo-200">
                <div className="flex items-center gap-2 font-bold mb-1 text-indigo-300">
                  <ShieldCheck className="w-4 h-4" />
                  Cache Invalidation Guarantee
                </div>
                <p className="text-[11px] text-indigo-300/80 leading-relaxed">
                  Every state toggle immediately evicts the local cache across all cluster nodes and clears the 60s Redis key, guaranteeing real-time rollout within seconds.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Raw JSON Telemetry Inspector */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-2xl">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-bold text-white">Raw Feature Flag Record</h2>
              <span className="text-[11px] text-slate-500 font-mono ml-2">ID: {activeFlag.id || 'N/A'}</span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(JSON.stringify(activeFlag, null, 2), 'json')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
            >
              {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
              {copiedJson ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <div className="p-4 bg-slate-950 overflow-x-auto">
            <pre className="text-[11px] font-mono text-slate-300 leading-relaxed select-all">
              {JSON.stringify(activeFlag, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    );
  }

  /* ========================================================================
     MAIN FEATURE FLAGS LIST VIEW (Overview & Table)
     ======================================================================== */
  return (
    <div className="space-y-6">
      {/* Top Header & Global Actions */}
      <PageSectionHeader
        icon={Flag}
        title="Feature Flags"
        badge={<>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {globallyActive + scopedActive} of {totalFlags} Active
            </span>
        </>}
        description="Control feature rollouts globally, by plan, or by specific organization IDs. Every change clears the 60s cache and is audited."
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
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-indigo-400' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer shadow-lg shadow-indigo-600/30"
          >
            <Plus className="w-3.5 h-3.5" />
            New Flag
          </button>
        </>}
      />

      {/* Action Feedback Banner */}
      {actionFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between animate-in fade-in ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{actionFeedback.message}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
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
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Total Registered</span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Flag className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-white">{totalFlags}</div>
          <p className="mt-1 text-[11px] text-slate-500">Configured feature flags</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Globally Enabled</span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <Globe className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-400">{globallyActive}</div>
          <p className="mt-1 text-[11px] text-slate-500">Active platform-wide</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Scoped Rollouts</span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-indigo-300">{scopedActive}</div>
          <p className="mt-1 text-[11px] text-slate-500">Plan tiers or whitelisted orgs</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Suspended / Inactive</span>
            <div className="p-1.5 rounded-lg bg-slate-800 text-slate-400">
              <ToggleLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-400">{inactiveFlags}</div>
          <p className="mt-1 text-[11px] text-slate-500">Disabled flags</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search flag key or description..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition font-mono"
          />
        </div>

        <select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 transition cursor-pointer"
        >
          <option value="ALL">All Scopes</option>
          <option value="ALL">GLOBAL (All Tenants)</option>
          <option value="PLAN">PLAN (Tier Based)</option>
          <option value="ORG_LIST">ORG_LIST (Org Whitelist)</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 transition cursor-pointer"
        >
          <option value="ALL">All Statuses</option>
          <option value="ENABLED">Enabled Only</option>
          <option value="DISABLED">Disabled Only</option>
        </select>
      </div>

      {/* Feature Flags Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Platform Feature Flags</h2>
            <span className="text-[11px] text-slate-500 font-medium ml-1">
              (Click any field or row to open full detailed telemetry)
            </span>
          </div>
          <span className="text-xs text-slate-400">
            {filteredFlags.length} {filteredFlags.length === 1 ? 'flag' : 'flags'} listed
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-950/70 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Changed</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {isLoading && flags.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                    <div className="flex items-center justify-center gap-2 text-xs">
                      <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
                      Loading feature flags...
                    </div>
                  </td>
                </tr>
              ) : filteredFlags.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                    No feature flags match your search query or filter criteria.
                  </td>
                </tr>
              ) : (
                filteredFlags.map((f) => {
                  const isToggling = togglingId === (f.id || f.key);
                  const isPlan = f.scopeType === 'PLAN';
                  const isOrg = f.scopeType === 'ORG_LIST';

                  return (
                    <tr
                      key={f.id || f.key}
                      onClick={() => handleSelectFlag(f)}
                      className="hover:bg-slate-800/60 cursor-pointer transition group"
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-mono font-bold text-white group-hover:text-indigo-300 transition text-xs flex items-center gap-2">
                          <span>{f.key}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 max-w-md">
                          {f.description || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 border ${
                              f.scopeType === 'ALL'
                                ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                                : isPlan
                                ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                                : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                            }`}
                          >
                            {f.scopeType === 'ALL' ? (
                              <Globe className="w-3 h-3" />
                            ) : isPlan ? (
                              <Layers className="w-3 h-3" />
                            ) : (
                              <Building2 className="w-3 h-3" />
                            )}
                            {f.scopeType}
                          </span>
                          {isPlan && (
                            <span className="text-[11px] text-slate-400">
                              {(f.planIds || []).join(', ') || 'All plans'}
                            </span>
                          )}
                          {isOrg && (
                            <span className="text-[11px] text-slate-400">
                              {(f.organizationIds || []).length} org(s)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={(e) => handleToggle(f, e)}
                          disabled={isToggling}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold cursor-pointer transition border ${
                            f.enabled
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-750'
                          }`}
                        >
                          {isToggling ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : f.enabled ? (
                            <ToggleRight className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <ToggleLeft className="w-4 h-4 text-slate-400" />
                          )}
                          <span>{f.enabled ? 'ENABLED' : 'DISABLED'}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-slate-400">
                        <div className="text-slate-300 font-medium">
                          {f.updatedBy ? `Actor: ${String(f.updatedBy).slice(0, 8)}...` : 'System Default'}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {f.updatedAt ? new Date(f.updatedAt).toLocaleString() : '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right space-x-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleSelectFlag(f)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer transition text-xs inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-indigo-400" /> Details
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(f)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer transition text-xs inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit Scope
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

      {/* Editor Modal (Create or Edit Flag) */}
      {editorOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Flag className="w-5 h-5 text-indigo-400" />
                <h2 className="text-base font-black text-white">
                  {form.id ? 'Edit Feature Flag' : 'Create Feature Flag'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Flag Key *
              </label>
              <input
                type="text"
                value={form.key}
                disabled={Boolean(form.id)}
                onChange={(e) => setForm((f) => ({ ...f, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') }))}
                placeholder="beta_gst_ai"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-indigo-500 disabled:opacity-60"
                required
              />
              <p className="text-[10px] text-slate-500 mt-1">Lowercase alphanumeric with underscores.</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Summarize the behavior and capabilities controlled by this flag..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Scope Type
                </label>
                <select
                  value={form.scopeType}
                  onChange={(e) => setForm((f) => ({ ...f, scopeType: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="ALL">ALL (Platform-wide)</option>
                  <option value="PLAN">PLAN (Plan Tiers)</option>
                  <option value="ORG_LIST">ORG_LIST (Org Whitelist)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Initial State
                </label>
                <div className="pt-1.5">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.enabled}
                      onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
                      className="rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="font-semibold">{form.enabled ? 'Enabled' : 'Disabled'}</span>
                  </label>
                </div>
              </div>
            </div>

            {form.scopeType === 'PLAN' && (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-300">
                  Plan IDs (comma-separated)
                </label>
                <input
                  type="text"
                  value={form.planIdsText}
                  onChange={(e) => setForm((f) => ({ ...f, planIdsText: e.target.value }))}
                  placeholder="1x5, 5x25, Enterprise"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                />
                <p className="text-[10px] text-slate-500">Only tenants subscribed to these plans will have access.</p>
              </div>
            )}

            {form.scopeType === 'ORG_LIST' && (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-300">
                  Organization IDs (comma-separated UUIDs)
                </label>
                <textarea
                  rows={3}
                  value={form.orgIdsText}
                  onChange={(e) => setForm((f) => ({ ...f, orgIdsText: e.target.value }))}
                  placeholder="12a9f1f5-18cd-4527-af42-a967a4c10f27, ..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                />
                <p className="text-[10px] text-slate-500">Only tenants matching these UUIDs will have access.</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition shadow-lg shadow-indigo-600/30"
              >
                Save Flag
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
