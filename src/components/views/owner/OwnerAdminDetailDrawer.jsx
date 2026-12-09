import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Calendar,
  Edit2,
  Lock,
  Save,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import api from '../../../services/api';

function formatDateTime(val) {
  if (!val) return 'Never';
  try {
    return new Date(val).toLocaleString();
  } catch {
    return String(val);
  }
}

function StatusBadge({ status }) {
  const s = (status || 'ACTIVE').toUpperCase();
  const tone =
    s === 'ACTIVE'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : s === 'SUSPENDED' || s === 'EXPIRED'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-amber-50 text-amber-800 border-amber-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${tone}`}>
      {s}
    </span>
  );
}

function DetailField({ label, value, mono = false }) {
  return (
    <div>
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`text-xs font-semibold text-slate-800 break-all ${mono ? 'font-mono text-[11px]' : ''}`}>
        {value !== undefined && value !== null && value !== '' ? value : 'Not specified'}
      </div>
    </div>
  );
}

function buildFormState(data, fallbackRow) {
  const src = data || fallbackRow || {};
  return {
    name: src.name || '',
    email: src.email || '',
    phone: src.phone || '',
    status: (src.status || 'ACTIVE').toUpperCase(),
    needsReassignment: Boolean(src.needsReassignment),
    businessName: src.businessName || '',
    orgStatus: (src.orgStatus || src.status || 'ACTIVE').toUpperCase(),
    planTier: (src.planTier || 'ENTERPRISE').toUpperCase(),
    validUntil: src.validUntil ? String(src.validUntil).slice(0, 10) : '',
    clearValidUntil: false,
    maxFirms: src.maxFirms ?? 1,
    maxUsers: src.maxUsers ?? 5,
    overrideMaxFirms: src.overrideMaxFirms ?? '',
    overrideMaxUsers: src.overrideMaxUsers ?? '',
    menuLocked: Boolean(src.menuLocked),
    writesDisabled: Boolean(src.writesDisabled),
    writesDisabledReason: src.writesDisabledReason || '',
    suspendedReason: src.suspendedReason || '',
  };
}

export default function OwnerAdminDetailDrawer({
  adminId,
  rowSummary,
  onClose,
  onOpenReassign,
  onUpdated,
}) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('overview');
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState(() => buildFormState(null, rowSummary));
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const {
    data: detailData,
    isLoading: detailLoading,
    error: detailError,
  } = useQuery({
    queryKey: ['owner', 'admins', 'detail', adminId],
    queryFn: () => api.owner.admins.get(adminId),
    enabled: Boolean(adminId),
  });

  const detail = detailData || rowSummary || {};

  useEffect(() => {
    setActiveTab('overview');
    setIsEditing(false);
    setSaveError(null);
  }, [adminId]);

  useEffect(() => {
    if (detailData && !isEditing) {
      setForm(buildFormState(detailData, rowSummary));
    }
  }, [detailData, rowSummary, isEditing]);

  if (!adminId) return null;

  const startEditing = () => {
    setSaveError(null);
    setForm(buildFormState(detailData, rowSummary));
    setActiveTab('overview');
    setIsEditing(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError(null);

    if (!form.name.trim()) {
      setSaveError('Admin name is required.');
      return;
    }
    if (!form.email.trim() || !form.email.includes('@')) {
      setSaveError('A valid email address is required.');
      return;
    }
    if (detail.organizationId && !form.businessName.trim()) {
      setSaveError('Business name is required.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      status: form.status,
      needsReassignment: Boolean(form.needsReassignment),
      businessName: form.businessName.trim() || undefined,
      orgStatus: form.orgStatus,
      planTier: form.planTier,
      validUntil: form.clearValidUntil ? null : form.validUntil || null,
      clearValidUntil: Boolean(form.clearValidUntil),
      maxFirms: form.maxFirms ? Number(form.maxFirms) : undefined,
      maxUsers: form.maxUsers ? Number(form.maxUsers) : undefined,
      overrideMaxFirms:
        form.overrideMaxFirms === '' || form.overrideMaxFirms === null
          ? 0
          : Number(form.overrideMaxFirms),
      overrideMaxUsers:
        form.overrideMaxUsers === '' || form.overrideMaxUsers === null
          ? 0
          : Number(form.overrideMaxUsers),
      menuLocked: Boolean(form.menuLocked),
      writesDisabled: Boolean(form.writesDisabled),
      writesDisabledReason: form.writesDisabledReason.trim(),
      suspendedReason: form.suspendedReason.trim(),
    };

    setIsSaving(true);
    try {
      const updated = await api.owner.admins.update(adminId, payload);
      queryClient.setQueryData(['owner', 'admins', 'detail', adminId], updated);
      queryClient.invalidateQueries({ queryKey: ['owner', 'admins'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
      setIsEditing(false);
      onUpdated?.(`Updated ${updated?.name || form.name} (${updated?.businessName || form.businessName}).`);
    } catch (err) {
      setSaveError(err?.message || 'Failed to update Admin & Organization details.');
    } finally {
      setIsSaving(false);
    }
  };

  const firms = detail.firms || [];
  const orgUsers = detail.users || [];
  const recentActivity = detail.recentActivity || [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Ownership Details"
      data-testid="owner-admin-detail-drawer"
    >
      <div className="bg-white w-full max-w-2xl h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Building2 className="w-4 h-4 text-[#753C8D] shrink-0" />
              <h3 className="text-base font-black text-slate-900 truncate">
                {detail.businessName || 'Taxzilla Customer'}
              </h3>
              <StatusBadge status={detail.status} />
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                {detail.plan || 'Standard Plan'}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-slate-700">{detail.name}</span>
              <span className="text-slate-300">·</span>
              <span>{detail.email}</span>
              {detail.orgCode && (
                <>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-[11px] text-slate-600">{detail.orgCode}</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Actions */}
        <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
          <div className="flex flex-wrap items-center gap-2">
            {!isEditing ? (
              <button
                type="button"
                onClick={startEditing}
                className="px-3 py-1.5 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" /> Edit & Update
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setSaveError(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
              >
                Cancel Edit
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenReassign?.(adminId)}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 border border-slate-200 cursor-pointer transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#753C8D]" /> Reassign Super Admin
            </button>
          </div>

          {detail.needsReassignment && (
            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold">
              Needs Reassignment
            </span>
          )}
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 px-5 gap-6 text-xs font-bold bg-white">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`py-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'overview'
                ? 'border-[#753C8D] text-[#753C8D]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            All Details & Edit
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('entities')}
            className={`py-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'entities'
                ? 'border-[#753C8D] text-[#753C8D]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>Firms & Users</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-600">
              {firms.length}/{orgUsers.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={`py-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'activity'
                ? 'border-[#753C8D] text-[#753C8D]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>Activity</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-600">
              {recentActivity.length}
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/40">
          {detailError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{detailError?.message || 'Unable to load full admin details.'}</span>
            </div>
          )}

          {saveError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}

          {detailLoading && !detailData ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading full account details...</div>
          ) : activeTab === 'overview' && isEditing ? (
            <form onSubmit={handleSave} className="space-y-5">
              {/* Editable Admin Fields */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Admin Account Fields
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-admin-name">
                      Admin Name *
                    </label>
                    <input
                      id="edit-admin-name"
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-admin-email">
                      Admin Email *
                    </label>
                    <input
                      id="edit-admin-email"
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-admin-phone">
                      Phone Number
                    </label>
                    <input
                      id="edit-admin-phone"
                      type="text"
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="10 digits or +91..."
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-admin-status">
                      Admin Account Status
                    </label>
                    <select
                      id="edit-admin-status"
                      value={form.status}
                      onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                      <option value="PENDING_SETUP">PENDING_SETUP</option>
                    </select>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.needsReassignment}
                    onChange={(e) => setForm((f) => ({ ...f, needsReassignment: e.target.checked }))}
                    className="rounded border-slate-300 text-[#753C8D] accent-[#753C8D]"
                  />
                  <span>Flag Admin as Needs Reassignment</span>
                </label>
              </div>

              {/* Editable Organization Fields */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Organization, Plan & Quotas
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-business-name">
                      Business / Organization Name
                    </label>
                    <input
                      id="edit-business-name"
                      type="text"
                      value={form.businessName}
                      onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-org-status">
                      Organization Status
                    </label>
                    <select
                      id="edit-org-status"
                      value={form.orgStatus}
                      onChange={(e) => setForm((f) => ({ ...f, orgStatus: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                      <option value="EXPIRED">EXPIRED</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-plan-tier">
                      Plan Tier
                    </label>
                    <select
                      id="edit-plan-tier"
                      value={form.planTier}
                      onChange={(e) => setForm((f) => ({ ...f, planTier: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="FREE">FREE</option>
                      <option value="STANDARD">STANDARD</option>
                      <option value="GROWTH">GROWTH</option>
                      <option value="ENTERPRISE">ENTERPRISE</option>
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-slate-600" htmlFor="edit-valid-until">
                        License Valid Until
                      </label>
                      <label className="inline-flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.clearValidUntil}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              clearValidUntil: e.target.checked,
                              validUntil: e.target.checked ? '' : f.validUntil,
                            }))
                          }
                          className="accent-[#753C8D]"
                        />
                        <span>No expiry</span>
                      </label>
                    </div>
                    <input
                      id="edit-valid-until"
                      type="date"
                      disabled={form.clearValidUntil}
                      value={form.validUntil}
                      onChange={(e) => setForm((f) => ({ ...f, validUntil: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-max-firms">
                      Base Max Firms
                    </label>
                    <input
                      id="edit-max-firms"
                      type="number"
                      min={1}
                      value={form.maxFirms}
                      onChange={(e) => setForm((f) => ({ ...f, maxFirms: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-max-users">
                      Base Max Users
                    </label>
                    <input
                      id="edit-max-users"
                      type="number"
                      min={1}
                      value={form.maxUsers}
                      onChange={(e) => setForm((f) => ({ ...f, maxUsers: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-ov-firms">
                      Override Max Firms (blank clears)
                    </label>
                    <input
                      id="edit-ov-firms"
                      type="number"
                      min={0}
                      placeholder="Auto from plan"
                      value={form.overrideMaxFirms}
                      onChange={(e) => setForm((f) => ({ ...f, overrideMaxFirms: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-ov-users">
                      Override Max Users (blank clears)
                    </label>
                    <input
                      id="edit-ov-users"
                      type="number"
                      min={0}
                      placeholder="Auto from plan"
                      value={form.overrideMaxUsers}
                      onChange={(e) => setForm((f) => ({ ...f, overrideMaxUsers: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </div>

                {form.orgStatus === 'SUSPENDED' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-suspended-reason">
                      Suspension Reason
                    </label>
                    <input
                      id="edit-suspended-reason"
                      type="text"
                      value={form.suspendedReason}
                      onChange={(e) => setForm((f) => ({ ...f, suspendedReason: e.target.value }))}
                      placeholder="Reason for suspending organization..."
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.menuLocked}
                      onChange={(e) => setForm((f) => ({ ...f, menuLocked: e.target.checked }))}
                      className="accent-[#753C8D]"
                    />
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Menu Locked</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.writesDisabled}
                      onChange={(e) => setForm((f) => ({ ...f, writesDisabled: e.target.checked }))}
                      className="accent-[#753C8D]"
                    />
                    <span>Read-Only (Disable Writes)</span>
                  </label>
                </div>

                {form.writesDisabled && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1" htmlFor="edit-writes-reason">
                      Writes Disabled Reason
                    </label>
                    <input
                      id="edit-writes-reason"
                      type="text"
                      value={form.writesDisabledReason}
                      onChange={(e) => setForm((f) => ({ ...f, writesDisabledReason: e.target.value }))}
                      placeholder="Reason write operations are disabled..."
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSaving ? 'Updating...' : 'Save Changes'}
                </button>
              </div>
            </form>
          ) : activeTab === 'overview' ? (
            <div className="space-y-4">
              {/* Admin Profile */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#753C8D]" />
                  Admin Account Details
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <DetailField label="Admin Name" value={detail.name} />
                  <DetailField label="Email Address" value={detail.email} />
                  <DetailField label="Phone Number" value={detail.phone} />
                  <DetailField label="Admin Status" value={detail.status || 'ACTIVE'} />
                  <DetailField label="MFA Enabled" value={detail.mfaEnabled ? 'Yes' : 'No'} />
                  <DetailField label="Must Change Password" value={detail.mustChangePassword ? 'Yes' : 'No'} />
                  <DetailField label="Last Login" value={formatDateTime(detail.lastLoginAt)} />
                  <DetailField label="Created At" value={formatDateTime(detail.createdAt)} />
                  <DetailField label="Admin ID" value={detail.id || detail.adminId} mono />
                </div>
              </div>

              {/* Organization & Subscription */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#753C8D]" />
                  Organization, Plan & Controls
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <DetailField label="Business Name" value={detail.businessName} />
                  <DetailField label="Org Code" value={detail.orgCode} mono />
                  <DetailField label="Organization Status" value={detail.orgStatus || detail.status} />
                  <DetailField label="Plan" value={detail.plan || 'Standard Plan'} />
                  <DetailField label="Plan Tier" value={detail.planTier} />
                  <DetailField
                    label="Valid Until"
                    value={detail.validUntil ? String(detail.validUntil).slice(0, 10) : 'No expiry limit'}
                  />
                  <DetailField
                    label="Firms Usage / Quota"
                    value={`${firms.length} used · max ${detail.effectiveMaxFirms ?? detail.maxFirms ?? 'N/A'}`}
                  />
                  <DetailField
                    label="Users Usage / Quota"
                    value={`${orgUsers.length} used · max ${detail.effectiveMaxUsers ?? detail.maxUsers ?? 'N/A'}`}
                  />
                  <DetailField
                    label="Quota Overrides"
                    value={`Firms: ${detail.overrideMaxFirms ?? 'Auto'} · Users: ${detail.overrideMaxUsers ?? 'Auto'}`}
                  />
                  <DetailField label="Menu Locked" value={detail.menuLocked ? 'Yes (Locked)' : 'No'} />
                  <DetailField label="Writes Disabled" value={detail.writesDisabled ? 'Yes (Read-Only)' : 'No'} />
                  <DetailField label="Organization ID" value={detail.organizationId} mono />
                </div>
                {(detail.suspendedReason || detail.writesDisabledReason) && (
                  <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {detail.suspendedReason && (
                      <DetailField label="Suspension Reason" value={detail.suspendedReason} />
                    )}
                    {detail.writesDisabledReason && (
                      <DetailField label="Read-Only Reason" value={detail.writesDisabledReason} />
                    )}
                  </div>
                )}
              </div>

              {/* Ownership & Scoping */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#753C8D]" />
                  Ownership & Scoping Flags
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <DetailField label="Super Admin Owner" value={detail.superAdminName || 'Unassigned'} />
                  <DetailField label="Super Admin Email" value={detail.superAdminEmail || 'N/A'} />
                  <DetailField label="Super Admin Status" value={detail.superAdminStatus || 'N/A'} />
                  <DetailField label="Ownership Origin" value={detail.backfilled ? 'Phase 1 Backfilled' : 'Direct'} />
                  <DetailField label="Needs Reassignment" value={detail.needsReassignment ? 'Yes' : 'No'} />
                  <DetailField label="Admin Scope" value={detail.adminScope || 'OWN'} />
                </div>
              </div>
            </div>
          ) : activeTab === 'entities' ? (
            <div className="space-y-4">
              {/* Firms */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#753C8D]" />
                  Firms ({firms.length})
                </h4>
                {firms.length === 0 ? (
                  <div className="text-xs text-slate-400">No firms created in this organization yet.</div>
                ) : (
                  <div className="space-y-2">
                    {firms.map((f) => (
                      <div key={f.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{f.name}</div>
                          <div className="text-[11px] text-slate-500">
                            GSTIN: {f.gstin || 'N/A'} · State: {f.stateName || f.stateCode || 'N/A'}
                          </div>
                        </div>
                        <StatusBadge status={f.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Users */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#753C8D]" />
                  Organization Users ({orgUsers.length})
                </h4>
                {orgUsers.length === 0 ? (
                  <div className="text-xs text-slate-400">No active users found.</div>
                ) : (
                  <div className="space-y-2">
                    {orgUsers.map((u) => (
                      <div key={u.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {u.name} <span className="text-[10px] font-semibold text-slate-400">({u.accountType})</span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {u.email} {u.phone ? `· ${u.phone}` : ''}
                          </div>
                        </div>
                        <StatusBadge status={u.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#753C8D]" />
                Recent Audit Activity
              </h4>
              {recentActivity.length === 0 ? (
                <div className="text-xs text-slate-400">No recent audit activity recorded for this account.</div>
              ) : (
                <div className="space-y-2">
                  {recentActivity.map((logItem, idx) => (
                    <div key={logItem.id || idx} className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800">{logItem.action}</span>
                        <span className="text-[10px] text-slate-400">{formatDateTime(logItem.createdAt)}</span>
                      </div>
                      {logItem.reason && <div className="text-[11px] text-slate-600">{logItem.reason}</div>}
                      <div className="text-[10px] text-slate-400">
                        Role: {logItem.actorRole || 'SYSTEM'} · Result: {logItem.result || 'SUCCESS'} {logItem.ip ? `· IP: ${logItem.ip}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
