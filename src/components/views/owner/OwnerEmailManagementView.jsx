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
  Server,
  Activity,
  Send,
  Lock,
  RefreshCw,
  Save,
  Undo2,
  Check,
  Key,
  Globe,
  HelpCircle,
  Clock
} from 'lucide-react';
import api from '../../../services/api';
import EmailHealthPanel from './EmailHealthPanel';
import { EMAIL_LOG_FILTERS, emailStatusLabel, isEmailAccepted } from '../../../utils/emailStatus';
import { withDirectSsl, withSmtpPort, withStartTls } from '../../../utils/smtpSecurity';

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

export default function OwnerEmailManagementView() {
  const [activeTab, setActiveTab] = useState('routing'); // routing | smtp | logs
  const [features, setFeatures] = useState([]);
  const [savedPolicies, setSavedPolicies] = useState({});
  const [draftPolicies, setDraftPolicies] = useState({});
  const [statistics, setStatistics] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingPolicies, setSavingPolicies] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  // Bulk modal
  const [bulkModalCategory, setBulkModalCategory] = useState(null);
  const [bulkTargetMode, setBulkTargetMode] = useState('OWNER');

  // Owner SMTP Form
  const [smtpForm, setSmtpForm] = useState({
    host: '',
    port: 587,
    username: '',
    password: '',
    fromName: 'Taxzilla Billing',
    fromEmail: '',
    useTls: true,
    useSsl: false,
    timeoutMs: 10000,
    active: true,
    hasPassword: false,
  });
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Delivery Logs
  const [logs, setLogs] = useState([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logPage, setLogPage] = useState(0);
  const [logStatusFilter, setLogStatusFilter] = useState('ALL');
  const [retryingId, setRetryingId] = useState(null);

  const fetchData = async () => {
    try {
      setRefreshing(true);
      const [featRes, polRes, statsRes, smtpRes] = await Promise.all([
        api.emailManagement.getFeatures(),
        api.emailManagement.getPolicies({ scopeType: 'OWNER' }),
        api.emailManagement.getStatistics(),
        api.emailManagement.getConfiguration({ scopeType: 'OWNER' }),
      ]);

      setFeatures(Array.isArray(featRes) ? featRes : featRes?.data || []);

      const polMap = {};
      const polList = Array.isArray(polRes) ? polRes : polRes?.data || [];
      polList.forEach((p) => {
        polMap[p.featureKey] = {
          routingMode: p.routingMode || 'OWNER',
          fallbackToOwner: p.fallbackToOwner !== false,
          enabled: p.enabled !== false,
        };
      });

      setSavedPolicies(polMap);
      setDraftPolicies(JSON.parse(JSON.stringify(polMap)));
      setStatistics(statsRes);

      if (smtpRes) {
        const fromAddr = smtpRes.fromEmail || (smtpRes.username && smtpRes.username.includes('@') ? smtpRes.username : '');
        setSmtpForm((prev) => ({
          ...prev,
          host: smtpRes.host || '',
          port: smtpRes.port || 587,
          username: smtpRes.username || '',
          password: '',
          fromName: smtpRes.fromName || 'Taxzilla Billing',
          fromEmail: smtpRes.fromEmail || '',
          useTls: smtpRes.useTls !== false,
          useSsl: smtpRes.useSsl === true,
          timeoutMs: smtpRes.timeoutMs || 10000,
          active: smtpRes.active !== false,
          hasPassword: smtpRes.hasPassword === true,
        }));
        setTestEmailTo((prev) => (prev && prev.trim() ? prev : fromAddr));
      }
    } catch (err) {
      console.error('Failed to load owner email management:', err);
      setStatusMessage({ type: 'error', text: 'Error loading configuration: ' + (err.message || err) });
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
    if (activeTab === 'logs') {
      fetchLogs();
    }
  }, [activeTab, logPage, logStatusFilter]);

  // Unsaved changes detection
  const hasUnsavedChanges = useMemo(() => {
    return JSON.stringify(savedPolicies) !== JSON.stringify(draftPolicies);
  }, [savedPolicies, draftPolicies]);

  const changedCount = useMemo(() => {
    let count = 0;
    Object.keys(draftPolicies).forEach((k) => {
      const s = savedPolicies[k];
      const d = draftPolicies[k];
      if (!s || s.routingMode !== d.routingMode || s.fallbackToOwner !== d.fallbackToOwner) {
        count++;
      }
    });
    return count;
  }, [savedPolicies, draftPolicies]);

  const filteredFeatures = useMemo(() => {
    return features.filter((f) => {
      const matchesSearch =
        f.featureName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.featureKey.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCat = selectedCategory === 'ALL' || f.category === selectedCategory;
      return matchesSearch && matchesCat;
    });
  }, [features, searchQuery, selectedCategory]);

  const handleRoutingChange = (featureKey, newMode) => {
    setDraftPolicies((prev) => ({
      ...prev,
      [featureKey]: {
        ...(prev[featureKey] || { fallbackToOwner: true }),
        routingMode: newMode,
        enabled: newMode !== 'DISABLED',
      },
    }));
  };

  const handleFallbackChange = (featureKey, val) => {
    setDraftPolicies((prev) => ({
      ...prev,
      [featureKey]: {
        ...(prev[featureKey] || { routingMode: 'OWNER', enabled: true }),
        fallbackToOwner: val,
      },
    }));
  };

  const handleResetChanges = () => {
    setDraftPolicies(JSON.parse(JSON.stringify(savedPolicies)));
  };

  const handleSaveAllPolicies = async () => {
    try {
      setSavingPolicies(true);
      const items = Object.entries(draftPolicies).map(([featureKey, val]) => ({
        featureKey,
        routingMode: val.routingMode,
        fallbackToOwner: val.fallbackToOwner,
        enabled: val.routingMode !== 'DISABLED',
      }));

      const featureRoutings = Object.fromEntries(items.map((item) => [item.featureKey, item.routingMode]));

      await api.emailManagement.bulkUpdatePolicies({
        scopeType: 'OWNER',
        featureRoutings,
        items,
      });

      setStatusMessage({ type: 'success', text: `Saved routing policies for ${items.length} features!` });
      await fetchData();
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Failed to save policies: ' + (err.message || err) });
    } finally {
      setSavingPolicies(false);
    }
  };

  // Bulk Category Routing
  const handleOpenBulk = (category) => {
    setBulkModalCategory(category);
    setBulkTargetMode('OWNER');
  };

  const handleApplyBulkCategory = () => {
    if (!bulkModalCategory) return;
    const featsInCat = features.filter((f) => f.category === bulkModalCategory);

    setDraftPolicies((prev) => {
      const next = { ...prev };
      featsInCat.forEach((f) => {
        // Guard against disabling mandatory features
        if (f.mandatory && bulkTargetMode === 'DISABLED') {
          return;
        }
        next[f.featureKey] = {
          ...(next[f.featureKey] || { fallbackToOwner: true }),
          routingMode: bulkTargetMode,
          enabled: bulkTargetMode !== 'DISABLED',
        };
      });
      return next;
    });

    setBulkModalCategory(null);
  };

  // Save Owner SMTP
  const handleSaveSmtp = async (e) => {
    e?.preventDefault();
    try {
      setSavingSmtp(true);
      await api.emailManagement.saveConfiguration({
        scopeType: 'OWNER',
        provider: 'SMTP',
        host: smtpForm.host,
        port: Number(smtpForm.port),
        username: smtpForm.username,
        password: smtpForm.password || undefined,
        fromName: smtpForm.fromName,
        fromEmail: smtpForm.fromEmail,
        useTls: smtpForm.useTls,
        useSsl: smtpForm.useSsl,
        timeoutMs: Number(smtpForm.timeoutMs),
        active: smtpForm.active,
      });

      setStatusMessage({ type: 'success', text: 'Owner SMTP configuration securely saved.' });
      await fetchData();
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Failed to save SMTP settings: ' + (err.message || err) });
    } finally {
      setSavingSmtp(false);
    }
  };

  // Live Test Email
  const handleSendTestEmail = async () => {
    const trimmedTo = testEmailTo.trim();
    if (!trimmedTo) {
      setStatusMessage({ type: 'error', text: 'Please enter a valid recipient email address for testing.' });
      return;
    }
    if (trimmedTo.endsWith('@example.com') || trimmedTo.endsWith('.internal')) {
      setStatusMessage({
        type: 'error',
        text: `Placeholder domain '@example.com' has no mailbox and will bounce. Please enter your real email address (e.g. alice@example.com).`
      });
      return;
    }
    try {
      setSendingTest(true);
      setTestResult(null);
      const res = await api.emailManagement.testConfiguration({
        to: trimmedTo,
        recipientEmail: trimmedTo,
        scopeType: 'OWNER',
        host: smtpForm.host,
        port: Number(smtpForm.port),
        username: smtpForm.username,
        password: smtpForm.password || undefined,
        fromName: smtpForm.fromName,
        fromEmail: smtpForm.fromEmail,
        useTls: smtpForm.useTls,
        useSsl: smtpForm.useSsl,
        timeoutMs: Number(smtpForm.timeoutMs),
      });

      setTestResult({
        success: true,
        message: res?.message || 'Test email dispatched successfully!',
        latencyMs: res?.latencyMs,
      });
      setStatusMessage({ type: 'success', text: 'The mail server accepted the test email. Check the inbox and the spam folder.' });
    } catch (err) {
      setTestResult({
        success: false,
        message: err.message || 'SMTP handshake or authentication failed',
      });
      setStatusMessage({ type: 'error', text: 'SMTP test failed: ' + (err.message || err) });
    } finally {
      setSendingTest(false);
    }
  };

  const handleRetryLog = async (id) => {
    try {
      setRetryingId(id);
      await api.emailManagement.retryLog(id);
      setStatusMessage({ type: 'success', text: 'Email re-queued for delivery!' });
      await fetchLogs();
      const stats = await api.emailManagement.getStatistics();
      setStatistics(stats);
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Retry failed: ' + (err.message || err) });
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className=" max-w-full mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-[#753C8D] flex items-center justify-center font-bold">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">Email Management & Routing Hub</h1>
              <p className="text-xs text-slate-500">
                Configure feature-level email routing (Owner vs Super Admin), manage Platform SMTP credentials, and monitor delivery telemetry.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasUnsavedChanges && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                {changedCount} unsaved change{changedCount > 1 ? 's' : ''}
              </span>
              <button
                type="button"
                onClick={handleResetChanges}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer flex items-center gap-1"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Reset
              </button>
              <button
                type="button"
                disabled={savingPolicies}
                onClick={handleSaveAllPolicies}
                className="px-4 py-1.5 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white text-xs font-bold shadow-xs cursor-pointer transition flex items-center gap-1.5"
              >
                {savingPolicies ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save Changes
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={fetchData}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 transition shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Status banner */}
      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl text-xs flex items-center justify-between gap-3 ${
            statusMessage.type === 'error'
              ? 'bg-rose-50 border border-rose-200 text-rose-800'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-slate-600 text-xs font-bold"
          >
            ×
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Delivered Emails
          </div>
          <div className="text-2xl font-black text-emerald-600">{statistics?.totalSent ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-1">Platform successful deliveries</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-amber-600" /> Pending In Outbox
          </div>
          <div className="text-2xl font-black text-amber-600">{statistics?.totalPending ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-1">Awaiting SMTP dispatch</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5 text-rose-600" /> Delivery Failures
          </div>
          <div className="text-2xl font-black text-rose-600">{statistics?.totalFailed ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-1">Ready for re-dispatch</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
            <Server className="w-3.5 h-3.5 text-purple-600" /> Platform Owner SMTP
          </div>
          <div className="text-sm font-bold text-slate-800 truncate mt-1">
            {smtpForm.host ? `${smtpForm.host}:${smtpForm.port}` : 'Not configured'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {smtpForm.active ? (
              <span className="text-emerald-700 font-semibold">● Active Provider</span>
            ) : (
              <span className="text-slate-400 font-semibold">○ Disabled</span>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        {[
          { id: 'routing', label: 'Feature-Wise Routing Policies', icon: Layers },
          { id: 'smtp', label: 'Owner SMTP Credentials & Testing', icon: Server },
          { id: 'logs', label: 'Delivery Telemetry & Outbox Logs', icon: Activity },
          { id: 'health', label: 'Approved Emails & Jobs', icon: CheckCircle2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 flex items-center gap-2 transition cursor-pointer ${
                isActive
                  ? 'border-[#753C8D] text-[#753C8D]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: FEATURE-WISE ROUTING POLICIES */}
      {activeTab === 'routing' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="flex flex-col md:flex-row items-center gap-3 justify-between bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search feature by name or key..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#753C8D]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>

              {selectedCategory !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => handleOpenBulk(selectedCategory)}
                  className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-[#753C8D] font-bold text-xs transition cursor-pointer shrink-0"
                >
                  Bulk Set Category
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Feature Name & Key</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Routing Mode</th>
                    <th className="px-4 py-3">Fallback to Owner</th>
                    <th className="px-4 py-3">Restriction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredFeatures.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400 text-xs">
                        No features found matching query.
                      </td>
                    </tr>
                  ) : (
                    filteredFeatures.map((feat) => {
                      const pol = draftPolicies[feat.featureKey] || { routingMode: 'OWNER', fallbackToOwner: true };
                      const isMandatory = feat.mandatory;
                      const hasChanged =
                        savedPolicies[feat.featureKey]?.routingMode !== pol.routingMode ||
                        savedPolicies[feat.featureKey]?.fallbackToOwner !== pol.fallbackToOwner;

                      return (
                        <tr
                          key={feat.featureKey}
                          className={`hover:bg-slate-50/70 transition ${hasChanged ? 'bg-amber-50/40' : ''}`}
                        >
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-800 flex items-center gap-1.5">
                              {feat.featureName}
                              {hasChanged && (
                                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Unsaved modification" />
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-purple-700">{feat.featureKey}</div>
                            {feat.description && (
                              <div className="text-[11px] text-slate-500 mt-0.5">{feat.description}</div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold text-[10px]">
                              {feat.category}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={pol.routingMode}
                              onChange={(e) => handleRoutingChange(feat.featureKey, e.target.value)}
                              className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition focus:outline-none ${
                                pol.routingMode === 'OWNER'
                                  ? 'bg-purple-50 text-[#753C8D] border-purple-200'
                                  : pol.routingMode === 'SUPER_ADMIN'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              <option value="OWNER">OWNER</option>
                              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                              {!isMandatory && <option value="DISABLED">DISABLED</option>}
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={pol.fallbackToOwner !== false}
                                onChange={(e) => handleFallbackChange(feat.featureKey, e.target.checked)}
                                className="rounded border-slate-300 text-[#753C8D] focus:ring-[#753C8D]"
                              />
                              <span className="text-[11px] font-medium text-slate-600">
                                {pol.fallbackToOwner !== false ? 'Enabled' : 'Disabled'}
                              </span>
                            </label>
                          </td>
                          <td className="px-4 py-3">
                            {isMandatory ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                <Lock className="w-3 h-3 text-amber-600" /> Mandatory
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">Optional</span>
                            )}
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

      {/* TAB 2: OWNER SMTP CONFIGURATION & TEST */}
      {activeTab === 'smtp' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* SMTP Credentials Form */}
          <div className="md:col-span-2 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#753C8D]" />
                <h2 className="text-sm font-bold text-slate-800">Platform Owner SMTP Provider</h2>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={smtpForm.active}
                  onChange={(e) => setSmtpForm({ ...smtpForm, active: e.target.checked })}
                  className="rounded border-slate-300 text-[#753C8D] focus:ring-[#753C8D]"
                />
                <span className="text-xs font-bold text-slate-700">Provider Active</span>
              </label>
            </div>

            <form onSubmit={handleSaveSmtp} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="md:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">SMTP Server Host</label>
                  <input
                    type="text"
                    placeholder="e.g. smtp.gmail.com or mail.taxzilla.in"
                    value={smtpForm.host}
                    onChange={(e) => setSmtpForm({ ...smtpForm, host: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Port</label>
                  <input
                    type="number"
                    placeholder="587 or 465"
                    value={smtpForm.port}
                    onChange={(e) => setSmtpForm(withSmtpPort(smtpForm, e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">SMTP Username / Account</label>
                  <input
                    type="text"
                    placeholder="e.g. notifications@yourdomain.com"
                    value={smtpForm.username}
                    onChange={(e) => setSmtpForm({ ...smtpForm, username: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>SMTP Password / App Key</span>
                    {smtpForm.hasPassword && (
                      <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                        Encrypted Key Stored
                      </span>
                    )}
                  </label>
                  <input
                    type="password"
                    placeholder={smtpForm.hasPassword ? '•••••••••••• (Leave blank to keep current)' : 'Enter SMTP password or App Password'}
                    value={smtpForm.password}
                    onChange={(e) => setSmtpForm({ ...smtpForm, password: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sender Display Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Taxzilla Billing"
                    value={smtpForm.fromName}
                    onChange={(e) => setSmtpForm({ ...smtpForm, fromName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sender Email Address</label>
                  <input
                    type="email"
                    placeholder="e.g. alice@example.com"
                    value={smtpForm.fromEmail}
                    onChange={(e) => setSmtpForm({ ...smtpForm, fromEmail: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer p-3 rounded-xl border border-slate-200">
                  <input
                    type="checkbox"
                    checked={smtpForm.useTls}
                    onChange={(e) => setSmtpForm(withStartTls(smtpForm, e.target.checked))}
                    className="rounded border-slate-300 text-[#753C8D] focus:ring-[#753C8D]"
                  />
                  <div>
                    <div className="font-bold text-slate-800">STARTTLS</div>
                    <div className="text-[10px] text-slate-500">Port 587 recommended</div>
                  </div>
                </label>

                <label className="flex items-center gap-2 cursor-pointer p-3 rounded-xl border border-slate-200">
                  <input
                    type="checkbox"
                    checked={smtpForm.useSsl}
                    onChange={(e) => setSmtpForm(withDirectSsl(smtpForm, e.target.checked))}
                    className="rounded border-slate-300 text-[#753C8D] focus:ring-[#753C8D]"
                  />
                  <div>
                    <div className="font-bold text-slate-800">Direct SSL / TLS</div>
                    <div className="text-[10px] text-slate-500">Port 465 recommended</div>
                  </div>
                </label>

                <div className="p-3 rounded-xl border border-slate-200">
                  <label className="block font-bold text-slate-700 text-[11px] mb-1">Timeout (ms)</label>
                  <input
                    type="number"
                    value={smtpForm.timeoutMs}
                    onChange={(e) => setSmtpForm({ ...smtpForm, timeoutMs: e.target.value })}
                    className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end pt-3 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={savingSmtp}
                  className="px-5 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white text-xs font-bold shadow-xs cursor-pointer transition flex items-center gap-1.5"
                >
                  {savingSmtp ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save SMTP Configuration</span>
                </button>
              </div>
            </form>
          </div>

          {/* Test Email Section */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Send className="w-4 h-4 text-[#753C8D]" />
              <h2 className="text-sm font-bold text-slate-800">Send End-to-End Test Email</h2>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Verify your SMTP host connection, TLS handshake, authentication credentials, and inbox deliverability with a live test email.
            </p>

            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Recipient Email Address</label>
                <input
                  type="email"
                  placeholder="e.g. bob@example.com"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                />
              </div>

              <button
                type="button"
                disabled={sendingTest || !testEmailTo.trim()}
                onClick={handleSendTestEmail}
                className="w-full px-4 py-2.5 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white text-xs font-bold shadow-xs cursor-pointer transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {sendingTest ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{sendingTest ? 'Sending Test Email...' : 'Send Live Test Email'}</span>
              </button>

              {testResult && (
                <div
                  className={`p-3.5 rounded-xl text-xs space-y-1.5 ${
                    testResult.success
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border border-rose-200 text-rose-800'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    {testResult.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600" />
                    )}
                    <span>{testResult.success ? 'Delivery Succeeded' : 'Delivery Failed'}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">{testResult.message}</p>
                  {testResult.latencyMs != null && (
                    <div className="text-[10px] font-mono text-emerald-700">
                      Handshake latency: {testResult.latencyMs}ms
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DELIVERY LOGS & HEALTH */}
      {activeTab === 'health' && <EmailHealthPanel />}

      {activeTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white p-3.5 rounded-2xl border border-slate-200/80">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700">Filter Status:</span>
              {EMAIL_LOG_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setLogStatusFilter(st);
                    setLogPage(0);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    logStatusFilter === st
                      ? 'bg-[#753C8D] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {emailStatusLabel(st)}
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-500">
              Page {logPage + 1} ({logsTotal} delivery events)
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Feature Key</th>
                    <th className="px-4 py-3">Recipient</th>
                    <th className="px-4 py-3">Provider</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Latency / Diagnostics</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400 text-xs">
                        No delivery logs recorded.
                      </td>
                    </tr>
                  ) : (
                    logs.map((lg) => {
                      return (
                        <tr key={lg.id} className="hover:bg-slate-50/70 transition">
                          <td className="px-4 py-3 text-slate-500 font-mono text-[11px]">
                            {lg.createdAt ? new Date(lg.createdAt).toLocaleString() : '-'}
                          </td>
                          <td className="px-4 py-3 font-mono text-purple-700 font-bold">{lg.featureKey}</td>
                          <td className="px-4 py-3 font-semibold text-slate-800">{lg.recipient}</td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[10px]">
                              {lg.provider || 'SMTP'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isEmailAccepted(lg.status)
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : lg.status === 'FAILED'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : lg.status === 'SKIPPED'
                                  ? 'bg-slate-100 text-slate-600 border border-slate-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {emailStatusLabel(lg.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3 max-w-xs truncate">
                            {isEmailAccepted(lg.status) ? (
                              <span className="text-emerald-700 font-mono text-[11px]">
                                {lg.latencyMs != null ? `${lg.latencyMs}ms` : 'Accepted'}
                              </span>
                            ) : (
                              <span className="text-rose-600 text-[11px]" title={lg.sanitizedErrorMessage}>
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
                                className="px-2.5 py-1 rounded-lg text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 transition cursor-pointer flex items-center gap-1 ml-auto"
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
              <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <button
                  type="button"
                  disabled={logPage === 0}
                  onClick={() => setLogPage((p) => Math.max(0, p - 1))}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 disabled:opacity-40 cursor-pointer font-bold"
                >
                  Previous
                </button>
                <span>
                  Page {logPage + 1} of {Math.ceil(logsTotal / 15)}
                </span>
                <button
                  type="button"
                  disabled={(logPage + 1) * 15 >= logsTotal}
                  onClick={() => setLogPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 disabled:opacity-40 cursor-pointer font-bold"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bulk Category Modal */}
      {bulkModalCategory && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Bulk Update: {bulkModalCategory}
              </h2>
              <button
                type="button"
                onClick={() => setBulkModalCategory(null)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                Choose the routing mode to apply to all features under category{' '}
                <strong>{bulkModalCategory}</strong>. Mandatory features will automatically retain their active policy.
              </p>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Target Routing Mode</label>
                <select
                  value={bulkTargetMode}
                  onChange={(e) => setBulkTargetMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#753C8D]"
                >
                  <option value="OWNER">OWNER - Route through Platform Owner SMTP</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN - Route through Super Admin SMTP</option>
                  <option value="DISABLED">DISABLED - Disable all optional features in category</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBulkModalCategory(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyBulkCategory}
                  className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white text-xs font-bold shadow-xs cursor-pointer transition"
                >
                  Apply to Category
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
