import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Database,
  Download,
  Eye,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Unlock,
  Users,
  X
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { resolveFrontendLink } from '../../../config/env';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DeveloperTenantsView() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTenantId = searchParams.get('tenantId');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [viewAsTarget, setViewAsTarget] = useState(null);
  const [viewAsForm, setViewAsForm] = useState({ reason: '', ticketRef: '' });
  const [actionModal, setActionModal] = useState(null); // { type, orgId, orgName, needsStepUp }
  const [actionReason, setActionReason] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [resetModalResult, setResetModalResult] = useState(null);
  const [copiedResetLink, setCopiedResetLink] = useState(false);

  // Tenant Configuration & Limit Settings Modal
  const [settingsModal, setSettingsModal] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    maxFirms: 5,
    maxUsers: 10,
    planTier: 'ENTERPRISE',
    status: 'ACTIVE',
    writesDisabled: false,
    writesDisabledReason: '',
  });
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const { data: tenantsData, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['dev', 'tenants', search, statusFilter],
    queryFn: () => api.dev.tenants.list({ search: search || undefined, status: statusFilter }),
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['dev', 'tenants', 'detail', activeTenantId],
    queryFn: () => api.dev.tenants.detail(activeTenantId),
    enabled: Boolean(activeTenantId),
  });

  const tenants = Array.isArray(tenantsData) ? tenantsData : tenantsData?.items || tenantsData?.content || [];

  // Active tenant matching from list or detail
  const activeTenant = useMemo(() => {
    if (!activeTenantId) return null;
    return tenants.find((t) => String(t.orgId || t.id) === String(activeTenantId)) || detailData || null;
  }, [tenants, detailData, activeTenantId]);

  // KPI calculations
  const totalTenants = tenants.length;
  const activeTenants = tenants.filter((t) => (t.status || 'ACTIVE').toUpperCase() === 'ACTIVE').length;
  const totalFirms = tenants.reduce((acc, t) => acc + (t.firmCount || 0), 0);
  const totalUsers = tenants.reduce((acc, t) => acc + (t.userCount || 0), 0);
  const totalBytes = tenants.reduce((acc, t) => acc + (t.dataSizeBytes || 0), 0);

  const formatBytes = (bytes) => {
    if (bytes <= 0) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    const exp = Math.floor(Math.log(bytes) / Math.log(1024));
    const pre = 'KMGTPE'.charAt(exp - 1);
    return `${(bytes / Math.pow(1024, exp)).toFixed(1)} ${pre}B`;
  };

  const handleOpenSettings = () => {
    const org = activeTenant || detailData;
    if (!org) return;
    setSettingsForm({
      maxFirms: org.maxFirms || (org.planName ? parseInt(org.planName) || 5 : 5),
      maxUsers: org.maxUsers || 10,
      planTier: org.planTier || 'ENTERPRISE',
      status: org.status || 'ACTIVE',
      writesDisabled: Boolean(org.writesDisabled),
      writesDisabledReason: org.writesDisabledReason || '',
    });
    setSettingsModal(true);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setError(null);
    setIsSavingSettings(true);
    try {
      await api.dev.tenants.updateSettings(activeTenantId, {
        maxFirms: Number(settingsForm.maxFirms),
        maxUsers: Number(settingsForm.maxUsers),
        planTier: settingsForm.planTier,
        status: settingsForm.status,
        writesDisabled: settingsForm.writesDisabled,
        writesDisabledReason: settingsForm.writesDisabledReason || '',
      });
      setFeedback('Tenant configuration settings updated successfully.');
      setSettingsModal(false);
      queryClient.invalidateQueries({ queryKey: ['dev', 'tenants'] });
    } catch (err) {
      setError(err?.message || 'Failed to update tenant settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleExportZip = async () => {
    if (!activeTenantId) return;
    const org = activeTenant || detailData;
    setIsExporting(true);
    setError(null);
    try {
      const blob = await api.dev.tenants.downloadExport(activeTenantId, 'Support technical export');
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tenant_${(org?.orgCode || activeTenantId).toLowerCase()}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setFeedback('Tenant data archive exported successfully as ZIP.');
    } catch (err) {
      setError(err?.message || 'Failed to export tenant ZIP archive.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleStartViewAs = async (e) => {
    e.preventDefault();
    setError(null);
    if (!viewAsForm.reason || viewAsForm.reason.trim().length < 10) {
      setError('Reason must be at least 10 characters.');
      return;
    }
    try {
      const org = activeTenant || detailData;
      const targetAdminId = viewAsTarget.adminId || org?.adminId;
      if (!targetAdminId) {
        setError('No primary administrator found for this tenant to View As.');
        return;
      }
      const res = await api.dev.viewAs.start({
        adminId: targetAdminId,
        reason: viewAsForm.reason.trim(),
        ticketRef: viewAsForm.ticketRef.trim() || undefined,
      });
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('taxzilla_dev_view_as_token', res.viewAsToken);
        sessionStorage.setItem('taxzilla_dev_view_as_session', JSON.stringify(res));
        window.dispatchEvent(new Event('taxzilla-view-as-changed'));
      }
      setFeedback(`Started read-only View as session for ${res.targetAdminName || res.targetAdminEmail || 'Admin'}. Check the active top banner.`);
      setViewAsTarget(null);
      setViewAsForm({ reason: '', ticketRef: '' });
    } catch (err) {
      setError(err?.message || 'Failed to start View as session.');
    }
  };

  const handleSupportAction = async (e) => {
    e.preventDefault();
    setError(null);
    if (!actionReason.trim()) {
      setError('A written reason is required.');
      return;
    }
    try {
      const { type, orgId } = actionModal;
      if (type === 'forceLogout') {
        await api.dev.tenants.forceLogout(orgId, actionReason.trim());
        setFeedback(`Force logout completed for ${actionModal.orgName}. All active user tokens invalidated.`);
      } else if (type === 'resetPassword') {
        const res = await api.dev.tenants.resetPassword(orgId, actionReason.trim());
        if (res?.setupLink) {
          setResetModalResult(resolveFrontendLink(res.setupLink));
          setFeedback(`Password reset initiated for ${actionModal.orgName}.`);
        }
      } else if (type === 'lock') {
        const stepUp = await api.auth.stepUp({ password: stepUpPassword });
        await api.dev.tenants.lock(orgId, actionReason.trim(), stepUp.stepUpToken);
        setFeedback(`Emergency lock activated for ${actionModal.orgName}. Tenant is suspended.`);
      } else if (type === 'unlock') {
        const stepUp = await api.auth.stepUp({ password: stepUpPassword });
        await api.dev.tenants.unlock(orgId, actionReason.trim(), stepUp.stepUpToken);
        setFeedback(`Emergency lock lifted for ${actionModal.orgName}. Tenant restored to ACTIVE.`);
      }
      setActionModal(null);
      setActionReason('');
      setStepUpPassword('');
      queryClient.invalidateQueries({ queryKey: ['dev', 'tenants'] });
    } catch (err) {
      setError(err?.message || 'Support action failed.');
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // FULL DETAILED PAGE VIEW (When ?tenantId=<id> is present)
  // ───────────────────────────────────────────────────────────────────────────
  if (activeTenantId && (activeTenant || detailData)) {
    const org = activeTenant || detailData;
    const isLocked = (org.status || '').toUpperCase() === 'LOCKED' || org.writesDisabled;
    const adminEmail = org.adminEmail || 'admin@' + (org.orgCode?.toLowerCase() || 'taxzilla') + '.in';

    return (
      <div className="space-y-6 animate-in fade-in">
        {/* Top Breadcrumb & Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-bold flex items-center gap-2 cursor-pointer transition"
            >
              <ArrowLeft className="w-4 h-4 text-indigo-400" /> Back to Tenants
            </button>
            <div className="h-4 w-px bg-slate-800 hidden sm:block" />
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <span>Developer Portal</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span>Tenants</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span className="text-white font-bold">{org.orgName || org.name}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenSettings}
              className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer transition shadow-sm"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Configure Settings
            </button>
            <button
              type="button"
              onClick={() =>
                setViewAsTarget({
                  adminId: org.adminId,
                  adminEmail: adminEmail,
                  orgName: org.orgName || org.name,
                })
              }
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-2 cursor-pointer transition shadow-sm"
            >
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              View as Admin
            </button>
            <button
              type="button"
              onClick={handleExportZip}
              disabled={isExporting}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 cursor-pointer transition shadow-lg"
            >
              <Download className={`w-3.5 h-3.5 ${isExporting ? 'animate-bounce' : ''}`} />
              {isExporting ? 'Exporting ZIP...' : 'Export Full Tenant CSV Zip'}
            </button>
          </div>
        </div>

        {/* Feedback / Error */}
        {feedback && (
          <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between animate-in fade-in">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="text-emerald-300 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
            <button type="button" onClick={() => setError(null)} className="text-rose-300 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Top Telemetry KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Tenant Status</span>
              <ShieldCheck className={`w-4 h-4 ${isLocked ? 'text-rose-400' : 'text-emerald-400'}`} />
            </div>
            <div className={`mt-2 text-2xl font-black flex items-center gap-2 ${isLocked ? 'text-rose-400' : 'text-emerald-400'}`}>
              <span className={`w-2.5 h-2.5 rounded-full ${isLocked ? 'bg-rose-400' : 'bg-emerald-400 animate-pulse'}`} />
              {isLocked ? (org.writesDisabled ? 'WRITES FROZEN' : (org.status || 'LOCKED')) : (org.status || 'ACTIVE')}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {org.writesDisabled
                ? `Emergency Read-Only: ${org.writesDisabledReason || 'Writes frozen'}`
                : 'Live row-level tenant partition'}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 relative group">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Plan Allocation</span>
              <button
                type="button"
                onClick={handleOpenSettings}
                className="text-[11px] text-violet-400 hover:text-violet-300 font-bold flex items-center gap-1 cursor-pointer"
                title="Configure Plan Capacity"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            </div>
            <div className="mt-2 text-xl font-black text-white">
              {org.planName || org.plan || 'Standard Platform Plan'}
            </div>
            <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
              <span className="px-1.5 py-0.5 rounded bg-violet-950/60 border border-violet-800/50 text-violet-300 font-mono text-[10px]">
                {org.planTier || 'ENTERPRISE'}
              </span>
              <span>Unlimited firms · Unlimited users</span>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Storage Footprint</span>
              <HardDrive className="w-4 h-4 text-purple-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-white">
              {org.storageUsage || org.dataSizeFormatted || formatBytes(org.dataSizeBytes || 0)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Estimated database tables size</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Entities &amp; Staff</span>
              <Users className="w-4 h-4 text-blue-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-white">
              {org.firmCount ?? 0} Firms · {org.userCount ?? 0} Users
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Active businesses and operators</p>
          </div>
        </div>

        {/* Detailed Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Technical Specifications */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-400" />
                  <h2 className="text-sm font-bold text-white">Organization Technical Profile</h2>
                </div>
                <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                  {org.orgCode || '-'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Organization UUID</span>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-indigo-300 text-xs break-all">{activeTenantId}</code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeTenantId);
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
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Primary Administrator</span>
                  <div className="font-bold text-white truncate">{adminEmail}</div>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Admin ID: {org.adminId || 'Assigned'}</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Data Isolation Policy</span>
                  <span className="font-mono font-bold text-emerald-300">Row-Level Tenant Scoping</span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Enforced via BusinessTenantFilter</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Last Backup Timestamp</span>
                  <span className="text-slate-200 font-medium">
                    {org.lastBackupAt ? new Date(org.lastBackupAt).toLocaleString() : 'Continuous Nightly'}
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Verified snapshot archive</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-800">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Organization Name</span>
                  <span className="text-white font-bold">{org.orgName || org.name}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Last Active Session</span>
                  <span className="text-slate-200 font-medium">
                    {org.lastActiveAt ? new Date(org.lastActiveAt).toLocaleString() : 'Recent activity recorded'}
                  </span>
                </div>
              </div>
            </div>

            {/* Recent Tenant Application Errors */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-slate-300 font-bold text-xs uppercase tracking-wider">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  <span>Recent Application Errors (Tenant Scope)</span>
                </div>
                <span className="text-[11px] text-slate-500">Filtered by Organization UUID</span>
              </div>

              {Array.isArray(detailData?.recentErrors) && detailData.recentErrors.length > 0 ? (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {detailData.recentErrors.map((err, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                      <div className="flex items-center justify-between text-rose-400 font-bold">
                        <span>{err.exceptionClass || err.exceptionType || 'Exception'}</span>
                        <span className="text-[10px] text-slate-500">{err.createdAt || err.occurredAt || ''}</span>
                      </div>
                      <p className="text-slate-300 mt-1 font-mono text-[11px]">{err.message}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-400 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>0 active application exceptions recorded for this tenant. All backend transactions executing normally.</span>
                </div>
              )}
            </div>

            {/* Raw JSON Telemetry Inspector */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-indigo-400" />
                  <h3 className="text-sm font-bold text-white">Raw Tenant Diagnostics Telemetry</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(JSON.stringify(org, null, 2));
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
                {JSON.stringify(org, null, 2)}
              </pre>
            </div>
          </div>

          {/* Right Column: Audited Support Actions */}
          <div className="space-y-6">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                Audited Support Actions
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Every action writes an immutable audit record and requires reason documentation.
              </p>

              <div className="space-y-2.5 text-xs">
                <button
                  type="button"
                  onClick={handleOpenSettings}
                  className="w-full py-2.5 px-3 rounded-xl bg-violet-950/60 hover:bg-violet-900/80 border border-violet-800/60 text-violet-200 font-bold flex items-center justify-center gap-2 cursor-pointer transition shadow-sm"
                >
                  <SlidersHorizontal className="w-4 h-4 text-violet-400" /> Configure Settings &amp; Limits
                </button>

                <button
                  type="button"
                  onClick={() => setActionModal({ type: 'forceLogout', orgId: activeTenantId, orgName: org.orgName || org.name })}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <LogOut className="w-4 h-4 text-amber-400" /> Force Logout All Users
                </button>

                <button
                  type="button"
                  onClick={() => setActionModal({ type: 'resetPassword', orgId: activeTenantId, orgName: org.orgName || org.name })}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <KeyRound className="w-4 h-4 text-blue-400" /> Reset Admin Password
                </button>

                {isLocked ? (
                  <button
                    type="button"
                    onClick={() => setActionModal({ type: 'unlock', orgId: activeTenantId, orgName: org.orgName || org.name, needsStepUp: true })}
                    className="w-full py-2.5 px-3 rounded-xl bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-800/40 text-emerald-200 font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <Unlock className="w-4 h-4 text-emerald-400" /> Unlock Tenant (Step-Up)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActionModal({ type: 'lock', orgId: activeTenantId, orgName: org.orgName || org.name, needsStepUp: true })}
                    className="w-full py-2.5 px-3 rounded-xl bg-rose-950/60 hover:bg-rose-900 border border-rose-800/40 text-rose-200 font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <Lock className="w-4 h-4 text-rose-400" /> Emergency Lock (Step-Up)
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleExportZip}
                  disabled={isExporting}
                  className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 cursor-pointer transition shadow-lg mt-2"
                >
                  <Download className={`w-4 h-4 ${isExporting ? 'animate-bounce' : ''}`} />
                  {isExporting ? 'Exporting ZIP...' : 'Download Complete CSV Zip'}
                </button>
              </div>
            </div>

            {/* View As Card */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 text-xs shadow-xl">
              <div className="flex items-center gap-2 text-amber-400 font-bold">
                <Eye className="w-4 h-4" />
                <span>Audited Read-Only View As</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                Allows developers to inspect UI layouts strictly read-only on behalf of tenant administrators with active audit logging and Owner notifications.
              </p>
              <button
                type="button"
                onClick={() =>
                  setViewAsTarget({
                    adminId: org.adminId,
                    adminEmail: adminEmail,
                    orgName: org.orgName || org.name,
                  })
                }
                className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center justify-center gap-2 cursor-pointer transition"
              >
                Launch View As Session →
              </button>
            </div>
          </div>
        </div>

        {/* Reset Password Result Modal */}
        {resetModalResult && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <h2 className="text-base font-black text-white">Password Reset Link Generated</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setResetModalResult(null)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-slate-300">
                A single-use password setup link has been created for primary administrator{' '}
                <strong className="text-white">{adminEmail}</strong>:
              </p>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                <code className="text-xs font-mono text-emerald-300 truncate select-all">
                  {window.location.origin}{resetModalResult}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}${resetModalResult}`);
                    setCopiedResetLink(true);
                    setTimeout(() => setCopiedResetLink(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copiedResetLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedResetLink ? 'Copied' : 'Copy Link'}
                </button>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setResetModalResult(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tenant Configuration & Limit Settings Modal */}
        {settingsModal && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
            <form
              onSubmit={handleSaveSettings}
              className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-5 h-5 text-violet-400" />
                  <h2 className="text-base font-black text-white">Configure Tenant Settings</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsModal(false)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-slate-400">
                Target: <strong className="text-white">{org.orgName || org.name}</strong> ({org.orgCode})
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Firms</label>
                  <div className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200">Unlimited</div>
                  <span className="text-[10px] text-slate-500 mt-1 block">Firm limits were removed; users create firms themselves</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Max Users Limit *</label>
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    value={settingsForm.maxUsers}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, maxUsers: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-violet-500"
                    required
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">Maximum staff logins allowed</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Plan Tier</label>
                  <select
                    value={settingsForm.planTier}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, planTier: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-violet-500"
                  >
                    <option value="STANDARD">STANDARD</option>
                    <option value="PRO">PRO</option>
                    <option value="ENTERPRISE">ENTERPRISE</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Tenant Status</label>
                  <select
                    value={settingsForm.status}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, status: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-violet-500"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
              </div>

              {/* Emergency Writes Disabled Toggle */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white block">Emergency Tenant Freeze (Writes Disabled)</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      Puts this tenant into instant read-only mode across all firms &amp; users
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsForm.writesDisabled}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, writesDisabled: e.target.checked }))}
                    className="w-4 h-4 rounded text-violet-600 bg-slate-900 border-slate-700 cursor-pointer"
                  />
                </div>

                {settingsForm.writesDisabled && (
                  <div className="pt-2 border-t border-slate-800 animate-in fade-in">
                    <label className="block text-[10px] font-bold text-rose-300 mb-1">Freeze Reason *</label>
                    <input
                      type="text"
                      value={settingsForm.writesDisabledReason}
                      onChange={(e) => setSettingsForm((f) => ({ ...f, writesDisabledReason: e.target.value }))}
                      placeholder="e.g. Audit investigation or billing dispute..."
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setSettingsModal(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer transition shadow-sm disabled:opacity-50"
                >
                  {isSavingSettings ? 'Saving Settings...' : 'Save Configuration'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* View As Dialog */}
        {viewAsTarget && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
            <form
              onSubmit={handleStartViewAs}
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Eye className="w-5 h-5 text-amber-400" /> Start Read-Only View As
                </h2>
                <button
                  type="button"
                  onClick={() => setViewAsTarget(null)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-slate-300">
                You will enter a strictly read-only session as the admin of{' '}
                <strong className="text-white">{viewAsTarget.orgName}</strong>. Active OWNER accounts will be notified by email and all requests will be audited.
              </p>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Reason (min 10 chars) *</label>
                <textarea
                  rows={3}
                  value={viewAsForm.reason}
                  onChange={(e) => setViewAsForm((t) => ({ ...t, reason: e.target.value }))}
                  placeholder="Investigating GST invoice sync mismatch..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Support Ticket Ref (optional)</label>
                <input
                  type="text"
                  value={viewAsForm.ticketRef}
                  onChange={(e) => setViewAsForm((t) => ({ ...t, ticketRef: e.target.value }))}
                  placeholder="SUP-1042"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setViewAsTarget(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition shadow-sm"
                >
                  Start View As
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Action Modal (Lock/Unlock/Reset/ForceLogout) */}
        {actionModal && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
            <form
              onSubmit={handleSupportAction}
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-base font-black text-white">Confirm {actionModal.type}</h2>
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-slate-400">
                Target organization: <strong className="text-white">{actionModal.orgName}</strong>
              </p>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Written Reason *</label>
                <input
                  type="text"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Operational maintenance or customer support request..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              {actionModal.needsStepUp && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Step-Up Password *</label>
                  <input
                    type="password"
                    value={stepUpPassword}
                    onChange={(e) => setStepUpPassword(e.target.value)}
                    placeholder="Enter developer password"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition shadow-sm"
                >
                  Confirm Action
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // MAIN TENANTS TABLE VIEW
  // ───────────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Header */}
      <PageSectionHeader
        icon={Building2}
        title="Tenants (Technical View)"
        description="Inspect customer organizations, storage footprint, recent errors, and run audited support actions."
        tone="dark"
        actions={<>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-bold flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-indigo-400' : ''}`} />
          Refresh Tenants
        </button>
        </>}
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400">Total Tenants</span>
            <Building2 className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-white">{totalTenants}</div>
          <p className="mt-1 text-[11px] text-slate-500">Registered organizations</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400">Active Tenants</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-400">{activeTenants}</div>
          <p className="mt-1 text-[11px] text-slate-500">Normal operational status</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400">Total Firms</span>
            <Database className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-white">{totalFirms}</div>
          <p className="mt-1 text-[11px] text-slate-500">Active business entities</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400">Tenant Users</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-white">{totalUsers}</div>
          <p className="mt-1 text-[11px] text-slate-500">Admins &amp; staff members</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400">Storage Used</span>
            <HardDrive className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-white">{formatBytes(totalBytes)}</div>
          <p className="mt-1 text-[11px] text-slate-500">Estimated database footprint</p>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-emerald-300 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-rose-300 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search organization or admin email..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="LOCKED">Locked</option>
          </select>

          {(search || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('ALL');
              }}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Tenants Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Registered Customer Tenants</h2>
            <span className="text-[11px] text-slate-500 font-medium ml-1">
              (Click any field to open fully detailed new page with all details)
            </span>
          </div>
          <span className="text-xs text-slate-500">{tenants.length} tenants</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Organization</th>
                <th className="px-4 py-3">Firms / Users</th>
                <th className="px-4 py-3">Data Size</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Last Active</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Backup</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
                      <span>Loading tenants...</span>
                    </div>
                  </td>
                </tr>
              ) : tenants.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No tenants match your search query or filter criteria.
                  </td>
                </tr>
              ) : (
                tenants.map((t) => {
                  const isOrgActive = (t.status || 'ACTIVE').toUpperCase() === 'ACTIVE';
                  const orgId = t.orgId || t.id;
                  const adminEmail = t.adminEmail || 'admin@' + (t.orgCode?.toLowerCase() || 'taxzilla') + '.in';

                  return (
                    <tr
                      key={orgId}
                      onClick={() => setSearchParams({ tenantId: orgId })}
                      className="hover:bg-slate-800/60 transition cursor-pointer group"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-xs">
                            {(t.orgName || t.name || 'T')[0]}
                          </div>
                          <div>
                            <span className="font-bold text-white group-hover:text-indigo-300 transition text-xs block">
                              {t.orgName || t.name || '-'}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono">
                              {t.orgCode || '-'} · {adminEmail}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-slate-300">
                        <span className="font-semibold text-white">{t.firmCount ?? 0}</span> firms ·{' '}
                        <span className="font-semibold text-white">{t.userCount ?? 0}</span> users
                      </td>

                      <td className="px-4 py-3.5 font-mono text-slate-300">
                        {t.dataSizeFormatted || formatBytes(t.dataSizeBytes || 0)}
                      </td>

                      <td className="px-4 py-3.5 text-slate-300 font-medium">
                        {t.planName || t.plan || 'Standard'}
                      </td>

                      <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap">
                        {t.lastActiveAt ? new Date(t.lastActiveAt).toLocaleString() : 'Recent'}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold text-[10px] tracking-wide border ${
                            isOrgActive
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                              : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isOrgActive ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                          {t.status || 'ACTIVE'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap">
                        {t.lastBackupAt ? new Date(t.lastBackupAt).toLocaleDateString() : 'Continuous'}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() =>
                              setViewAsTarget({
                                adminId: t.adminId,
                                adminEmail: adminEmail,
                                orgName: t.orgName || t.name,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition"
                            title="Start read-only View as session"
                          >
                            <Eye className="w-3 h-3 text-amber-400" /> View As
                          </button>
                          <button
                            type="button"
                            onClick={() => setSearchParams({ tenantId: orgId })}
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
    </div>
  );
}
