import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Edit2,
  ExternalLink,
  Filter,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { resolveFrontendLink } from '../../../config/env';
import api from '../../../services/api';
import { formatPhoneInput, getPhoneMaxLength, isValidPhone } from '../../../utils/validationUtils';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerSuperAdminsView() {
  const queryClient = useQueryClient();

  // Search, filter, pagination state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [pageSize, setPageSize] = useState('10  ');
  const [page, setPage] = useState(0);

  // Drawer & modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'admins' | 'activity'
  const [editingProfile, setEditingProfile] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', phone: '' });

  // Create form state
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    phone: '',
    templateIds: [],
    startWithTrial: false,
    trialGrantReason: '',
    stepUpPassword: ''
  });

  // Action modal state
  const [actionModal, setActionModal] = useState(null); // { type, id, name }
  const [reason, setReason] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState('');

  // Status feedback
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Setup / Password Setting Link modal
  const [setupLinkModal, setSetupLinkModal] = useState({
    open: false,
    title: '',
    name: '',
    email: '',
    passwordSettingLink: '',
    expiresText: 'Valid for 48 hours',
  });
  const [copiedLink, setCopiedLink] = useState(false);

  // Extend validity modal state
  const [extendValidityModal, setExtendValidityModal] = useState({ open: false, id: null, name: '', days: 30 });

  const handleExtendValidity = async (e) => {
    e.preventDefault();
    if (!extendValidityModal.id) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.owner.superAdmins.extendValidity(extendValidityModal.id, Number(extendValidityModal.days));
      setFeedback(`Successfully extended license validity by ${extendValidityModal.days} days.`);
      setExtendValidityModal({ open: false, id: null, name: '', days: 30 });
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins'] });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to extend validity');
    } finally {
      setSubmitting(false);
    }
  };

  // Queries - Load ALL Super Admins in a single call
  const { data: superAdminsResponse, isLoading, isFetching } = useQuery({
    queryKey: ['owner', 'super-admins', 'all'],
    queryFn: () => api.owner.superAdmins.list({ unpaged: true, size: 10000 }),
  });

  const { data: templatesData } = useQuery({
    queryKey: ['owner', 'templates'],
    queryFn: () => api.owner.templates.list(),
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['owner', 'super-admins', 'detail', selectedId],
    queryFn: () => api.owner.superAdmins.detail(selectedId),
    enabled: Boolean(selectedId),
  });

  const allSuperAdmins = useMemo(() => {
    return Array.isArray(superAdminsResponse)
      ? superAdminsResponse
      : superAdminsResponse?.items || superAdminsResponse?.content || [];
  }, [superAdminsResponse]);

  // Client-side search and status filter across ALL super admins in memory
  const filteredSuperAdmins = useMemo(() => {
    return allSuperAdmins.filter((sa) => {
      if (statusFilter && statusFilter !== 'ALL' && sa.status !== statusFilter) {
        return false;
      }
      if (searchTerm && searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        const nameMatch = (sa.name || '').toLowerCase().includes(term);
        const emailMatch = (sa.email || '').toLowerCase().includes(term);
        const phoneMatch = (sa.phone || '').toLowerCase().includes(term);
        return nameMatch || emailMatch || phoneMatch;
      }
      return true;
    });
  }, [allSuperAdmins, searchTerm, statusFilter]);

  const totalFiltered = filteredSuperAdmins.length;
  const isAll = pageSize === 'ALL';
  const numericPageSize = isAll ? Math.max(1, totalFiltered) : Number(pageSize);
  const totalPages = isAll ? 1 : Math.ceil(totalFiltered / numericPageSize) || 1;

  // Sliced super admins for the current table page view
  const superAdmins = useMemo(() => {
    if (isAll) return filteredSuperAdmins;
    const start = page * numericPageSize;
    return filteredSuperAdmins.slice(start, start + numericPageSize);
  }, [filteredSuperAdmins, isAll, page, numericPageSize]);

  const totalElements = allSuperAdmins.length;

  useEffect(() => {
    setPage(0);
  }, [searchTerm, statusFilter, pageSize]);

  const templates = Array.isArray(templatesData) ? templatesData : templatesData?.items || [];

  const superAdminTemplates = useMemo(() => {
    return templates.filter((t) => {
      const upper = (t.name || '').toUpperCase();
      return upper !== 'DEVELOPER_DEFAULT' && upper !== 'OWNER_DEFAULT' && upper !== 'ADMIN_DEFAULT' && upper !== 'USER_DEFAULT';
    });
  }, [templates]);

  useEffect(() => {
    if (createOpen && createForm.templateIds.length === 0) {
      const saDefault = superAdminTemplates.find((t) => t.name === 'SUPER_ADMIN_DEFAULT');
      if (saDefault) {
        setCreateForm((f) => ({ ...f, templateIds: [saDefault.id] }));
      }
    }
  }, [createOpen, superAdminTemplates]);

  // Handlers
  const openDetail = (id) => {
    setSelectedId(id);
    setActiveTab('overview');
    setEditingProfile(false);
    setError(null);
  };

  const startEditProfile = () => {
    if (detailData) {
      setEditForm({ name: detailData.name || '', phone: detailData.phone || '' });
      setEditingProfile(true);
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    if (!editForm.name.trim()) {
      setError('Name is required');
      return;
    }
    if (editForm.phone?.trim() && !isValidPhone(editForm.phone.trim())) {
      setError('Phone number must be exactly 10 digits (or 13 characters starting with +91)');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await api.owner.superAdmins.update(selectedId, {
        name: editForm.name.trim(),
        phone: editForm.phone.trim() || undefined,
      });
      setFeedback(`Profile for ${editForm.name} updated successfully.`);
      setEditingProfile(false);
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins', 'detail', selectedId] });
    } catch (err) {
      setError(err?.message || 'Failed to update profile.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError(null);
    if (!createForm.name.trim() || !createForm.email.trim()) {
      setError('Full Name and Email are required.');
      return;
    }
    if (createForm.phone?.trim() && !isValidPhone(createForm.phone.trim())) {
      setError('Phone number must be exactly 10 digits (or 13 characters starting with +91)');
      return;
    }
    if (!createForm.stepUpPassword) {
      setError('Owner step-up password is required.');
      return;
    }

    setSubmitting(true);
    try {
      const stepUp = await api.auth.stepUp({ password: createForm.stepUpPassword });
      const createdRes = await api.owner.superAdmins.create(
        {
          name: createForm.name.trim(),
          email: createForm.email.trim(),
          phone: createForm.phone.trim() || undefined,
          templateIds: createForm.templateIds,
          startWithTrial: Boolean(createForm.startWithTrial),
          trialGrantReason: createForm.trialGrantReason?.trim() || undefined,
        },
        stepUp.stepUpToken
      );

      const rawGeneratedLink =
        createdRes?.passwordSettingLink ||
        createdRes?.setupLink ||
        (createdRes?.rawToken ? `/setup-password?token=${createdRes.rawToken}` : '');
      const generatedLink = resolveFrontendLink(rawGeneratedLink);

      const createdName = createdRes?.name || createForm.name.trim();
      const createdEmail = createdRes?.email || createForm.email.trim();

      setFeedback(`Super Admin ${createdEmail} created. An invite email with setup link has been sent.`);
      setCreateOpen(false);
      setCreateForm({ name: '', email: '', phone: '', templateIds: [], startWithTrial: false, trialGrantReason: '', stepUpPassword: '' });
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins'] });

      if (generatedLink) {
        setSetupLinkModal({
          open: true,
          title: 'Super Admin Provisioned Successfully',
          name: createdName,
          email: createdEmail,
          passwordSettingLink: generatedLink,
          expiresText: 'Valid for 48 hours',
        });
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to create Super Admin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (e) => {
    e.preventDefault();
    setError(null);
    if (!reason.trim() || reason.trim().length < 3) {
      setError('A written reason of at least 3 characters is required.');
      return;
    }

    const needsStepUp = ['suspend', 'resetPassword', 'forceLogout'].includes(actionModal?.type);
    if (needsStepUp && !stepUpPassword) {
      setError('Step-up verification password is required for this action.');
      return;
    }

    setSubmitting(true);
    try {
      let stepUpToken = null;
      if (needsStepUp) {
        const stepUp = await api.auth.stepUp({ password: stepUpPassword });
        stepUpToken = stepUp.stepUpToken;
      }

      if (actionModal.type === 'suspend') {
        await api.owner.superAdmins.suspend(actionModal.id, reason.trim(), stepUpToken);
        setFeedback(`Super Admin ${actionModal.name} suspended. Managed Admins flagged for reassignment.`);
      } else if (actionModal.type === 'reactivate') {
        await api.owner.superAdmins.reactivate(actionModal.id, reason.trim(), stepUpToken);
        setFeedback(`Super Admin ${actionModal.name} reactivated.`);
      } else if (actionModal.type === 'resetPassword') {
        const resetRes = await api.owner.superAdmins.resetPassword(actionModal.id, { reason: reason.trim() }, stepUpToken);
        const rawResetLink =
          resetRes?.passwordSettingLink ||
          resetRes?.resetLink ||
          resetRes?.setupLink ||
          (resetRes?.rawToken ? `/reset-password?token=${resetRes.rawToken}` : '');
        const resetLink = resolveFrontendLink(rawResetLink);
        setFeedback(`Password reset link generated for ${actionModal.name}.`);
        if (resetLink) {
          setSetupLinkModal({
            open: true,
            title: 'Password Reset Link Generated',
            name: actionModal.name,
            email: actionModal.email || '',
            passwordSettingLink: resetLink,
            expiresText: 'Valid for 24 hours',
          });
        }
      } else if (actionModal.type === 'forceLogout') {
        await api.owner.superAdmins.forceLogout(actionModal.id, reason.trim(), stepUpToken);
        setFeedback(`All sessions for ${actionModal.name} have been revoked.`);
      }

      setActionModal(null);
      setReason('');
      setStepUpPassword('');
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins', 'detail', actionModal.id] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
    } catch (err) {
      setError(err?.message || 'Action failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleCreateTemplate = (tid) => {
    setCreateForm((f) => ({
      ...f,
      templateIds: f.templateIds.includes(tid)
        ? f.templateIds.filter((id) => id !== tid)
        : [...f.templateIds, tid],
    }));
  };

  const handleAssignTemplate = async (saId, templateId) => {
    try {
      await api.owner.superAdmins.assignTemplate(saId, templateId);
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'templates'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'permission-matrix'] });
      setFeedback('Template assigned successfully.');
    } catch (err) {
      setError(err?.message || 'Failed to assign template.');
    }
  };

  const handleRemoveTemplate = async (saId, templateId) => {
    try {
      await api.owner.superAdmins.removeTemplate(saId, templateId);
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'templates'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'permission-matrix'] });
      setFeedback('Template removed successfully.');
    } catch (err) {
      setError(err?.message || 'Failed to remove template.');
    }
  };

  const handleToggleAssignedTemplate = async (saId, currentTemplates, tid) => {
    const currentIds = (currentTemplates || []).map((t) => t.id);
    const nextIds = currentIds.includes(tid)
      ? currentIds.filter((x) => x !== tid)
      : [...currentIds, tid];
    try {
      await api.owner.superAdmins.assignTemplates(saId, nextIds);
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'templates'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'permission-matrix'] });
      setFeedback('Assigned templates updated.');
    } catch (err) {
      setError(err?.message || 'Failed to update templates.');
    }
  };

  return (
    <div className="space-y-6" data-testid="owner-super-admins-view">
      {/* Header */}
      <PageSectionHeader
        icon={Users}
        title="Super Admins"
        description="Provision and manage Super Admin accounts, monitor activity audit trails, and assign permission templates."
        actions={<>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setFeedback(null);
            setCreateOpen(true);
          }}
          className="self-start sm:self-auto px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
        >
          <UserPlus className="w-4 h-4" /> New Super Admin
        </button>
        </>}
      />

      {/* Notifications */}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#85C041]/15 border border-[#85C041]/30 text-[#466723] text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#85C041]" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-[#568127] hover:text-[#3b5620]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-rose-400 hover:text-rose-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 border border-slate-200 rounded-2xl shadow-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, email, or phone..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(0);
            }}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:border-[#753C8D] focus:ring-1 focus:ring-[#753C8D]"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-xl bg-slate-50 text-xs text-slate-600">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-hidden cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Status: Active</option>
              <option value="SUSPENDED">Status: Suspended</option>
            </select>
          </div>
        </div>
      </div>

      {/* Super Admins Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Super Admin</th>
                <th className="px-4 py-3">Managed Admins</th>
                <th className="px-4 py-3">Assigned Templates</th>
                <th className="px-4 py-3">License & Validity</th>
                <th className="px-4 py-3">Last Active</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-[#753C8D]" />
                      <span>Loading Super Admins...</span>
                    </div>
                  </td>
                </tr>
              ) : superAdmins.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No Super Admins found matching criteria.
                  </td>
                </tr>
              ) : (
                superAdmins.map((sa) => (
                  <tr key={sa.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{sa.name}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <Mail className="w-3 h-3 text-slate-400" />
                        <span>{sa.email}</span>
                      </div>
                      {sa.phone && (
                        <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <Phone className="w-2.5 h-2.5" />
                          <span>{sa.phone}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-[#753C8D] border border-purple-100">
                        {sa.adminCount ?? 0} Admin{(sa.adminCount === 1) ? '' : 's'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {(sa.assignedTemplates && sa.assignedTemplates.length > 0) ? (
                          sa.assignedTemplates.map((t) => (
                            <span key={t.id} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200">
                              {t.name}
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">No template</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              sa.subscriptionStatus === 'EXPIRED' || sa.isExpired || (sa.validUntil && new Date(sa.validUntil) < new Date())
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : sa.subscriptionStatus === 'TRIAL' || sa.subscriptionBillingCycle === 'FREE_TRIAL'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            <Crown className="w-2.5 h-2.5" />
                            {sa.subscriptionStatus === 'EXPIRED' || sa.isExpired || (sa.validUntil && new Date(sa.validUntil) < new Date())
                              ? 'Expired'
                              : sa.subscriptionStatus === 'TRIAL' || sa.subscriptionBillingCycle === 'FREE_TRIAL'
                              ? '7-Day Trial'
                              : sa.subscriptionBillingCycle === 'DEFAULT'
                              ? 'Default (1d)'
                              : 'Active'}
                          </span>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 text-[9px] font-black rounded ${
                              sa.accessMode === 'VIEW_ONLY' || sa.subscriptionStatus === 'EXPIRED' || sa.isExpired || (sa.validUntil && new Date(sa.validUntil) < new Date())
                                ? 'bg-slate-100 text-slate-700 border border-slate-300'
                                : 'bg-purple-50 text-[#753C8D] border border-purple-200'
                            }`}
                          >
                            {sa.accessMode === 'VIEW_ONLY' || sa.subscriptionStatus === 'EXPIRED' || sa.isExpired || (sa.validUntil && new Date(sa.validUntil) < new Date())
                              ? 'VIEW-ONLY'
                              : 'FULL-ACCESS'}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 font-medium flex items-center gap-1">
                          <span>{sa.validUntil ? `Until: ${sa.validUntil}` : 'No expiry set'}</span>
                          {sa.daysRemaining != null && (
                            <span className="text-[9px] text-slate-400 font-semibold">
                              ({sa.daysRemaining}d left)
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500 text-[11px]">
                      {sa.lastActiveAt ? new Date(sa.lastActiveAt).toLocaleString() : 'Never'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        sa.status === 'ACTIVE'
                          ? 'bg-[#85C041]/15 text-[#466723] border-[#85C041]/30'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {sa.status === 'ACTIVE' ? 'Status: Active' : 'Status: Suspended'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openDetail(sa.id)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer text-xs transition-colors"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtendValidityModal({ open: true, id: sa.id, name: sa.name, days: 30 })}
                        className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-[#753C8D] font-bold cursor-pointer text-xs transition-colors border border-purple-100"
                        title="Extend License Validity"
                      >
                        + Extend
                      </button>
                      {(!sa.hasUsedTrial && sa.subscriptionBillingCycle !== 'FREE_TRIAL') && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.owner.superAdmins.grantTrial(sa.id, '7-Day Free Trial granted by Owner');
                              setFeedback(`7-Day Free Trial granted to ${sa.name || sa.email}!`);
                              queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins'] });
                            } catch (err) {
                              setError(err?.message || 'Failed to grant trial');
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold cursor-pointer text-xs transition-colors border border-amber-200"
                          title="Grant 7-Day Free Trial"
                        >
                          + 7d Trial
                        </button>
                      )}
                      {sa.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setActionModal({ type: 'suspend', id: sa.id, name: sa.name });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold inline-flex items-center gap-1 cursor-pointer text-xs border border-rose-200 transition-colors"
                        >
                          <Ban className="w-3 h-3" /> Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setActionModal({ type: 'reactivate', id: sa.id, name: sa.name });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold inline-flex items-center gap-1 cursor-pointer text-xs border border-emerald-200 transition-colors"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Reactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination & Summary footer */}
        <div className="px-4 py-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 bg-slate-50/50">
          <div className="flex flex-wrap items-center gap-2.5">
            <div>
              Showing <span className="font-semibold text-slate-900">{superAdmins.length}</span> of{' '}
              <span className="font-semibold text-slate-900">{filteredSuperAdmins.length}</span> Super Admins
              {filteredSuperAdmins.length !== allSuperAdmins.length && (
                <span className="text-slate-400 ml-1">({allSuperAdmins.length} total)</span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              All {allSuperAdmins.length} Loaded (Single Call)
            </span>
          </div>

          <div className="flex items-center gap-4">
            {/* Rows per page selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-500 font-medium">Rows per page:</span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(e.target.value);
                  setPage(0);
                }}
                className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 cursor-pointer focus:outline-hidden focus:border-[#753C8D]"
              >
                <option value="ALL">All ({filteredSuperAdmins.length})</option>
                <option value="10">10</option>
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
            </div>

            {/* Page navigation buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 0 || isAll}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Previous Page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-semibold">
                Page {isAll ? 1 : page + 1} of {Math.max(1, totalPages)}
              </span>
              <button
                type="button"
                disabled={page + 1 >= totalPages || isAll}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Next Page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Details Drawer with Tabs */}
      {selectedId && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex justify-end" data-testid="super-admin-detail-drawer">
          <div className="w-full max-w-2xl lg:max-w-3xl bg-white border-l border-slate-200 flex flex-col h-full shadow-2xl transition-all">
            {/* Drawer Header */}
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-[#753C8D] shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 leading-tight">
                    {detailLoading ? 'Loading...' : detailData?.name}
                  </h2>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                      detailData?.status === 'ACTIVE'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${detailData?.status === 'ACTIVE' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                      {detailData?.status === 'ACTIVE' ? 'Status: Active' : 'Status: Suspended'}
                    </span>
                    {detailData?.email && (
                      <span className="text-[11px] text-slate-500 hidden sm:inline">
                        {detailData.email}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition"
                aria-label="Close Drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Actions Row */}
            <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center gap-2 bg-white">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setActionModal({ type: 'resetPassword', id: detailData.id, name: detailData.name, email: detailData.email });
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 border border-slate-200 cursor-pointer transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-600" /> Reset Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setActionModal({ type: 'forceLogout', id: detailData.id, name: detailData.name });
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 border border-slate-200 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-600" /> Force Logout
              </button>
              {detailData?.status === 'ACTIVE' ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setActionModal({ type: 'suspend', id: detailData.id, name: detailData.name });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 border border-rose-200 cursor-pointer transition-colors"
                >
                  <Ban className="w-3.5 h-3.5" /> Suspend
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setActionModal({ type: 'reactivate', id: detailData.id, name: detailData.name });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#85C041]/15 hover:bg-[#85C041]/25 text-[#466723] text-xs font-bold inline-flex items-center gap-1.5 border border-[#85C041]/30 cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#85C041]" /> Reactivate
                </button>
              )}
            </div>

            {/* Tab Bar */}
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
                Overview
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('templates')}
                className={`py-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'templates'
                    ? 'border-[#753C8D] text-[#753C8D]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <span>Templates</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === 'templates' ? 'bg-purple-100 text-[#753C8D]' : 'bg-slate-100 text-slate-600'
                }`}>
                  {detailData?.assignedTemplates?.length ?? 0}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('admins')}
                className={`py-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'admins'
                    ? 'border-[#753C8D] text-[#753C8D]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <span>Managed Admins</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === 'admins' ? 'bg-purple-100 text-[#753C8D]' : 'bg-slate-100 text-slate-600'
                }`}>
                  {detailData?.adminCount ?? 0}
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
                <span>Activity & Audit</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === 'activity' ? 'bg-purple-100 text-[#753C8D]' : 'bg-slate-100 text-slate-600'
                }`}>
                  {detailData?.recentActivity?.length ?? 0}
                </span>
              </button>
            </div>

            {/* Tab Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {detailLoading ? (
                <div className="py-12 text-center text-slate-400">Loading details...</div>
              ) : (
                <>
                  {/* TAB 1: OVERVIEW */}
                  {activeTab === 'overview' && (
                    <div className="space-y-6">
                      {/* Profile details & Edit Form */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4 shadow-xs">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Profile Details</h3>
                          {!editingProfile ? (
                            <button
                              type="button"
                              onClick={startEditProfile}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3" /> Edit
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingProfile(false)}
                              className="text-xs text-slate-500 hover:text-slate-700"
                            >
                              Cancel
                            </button>
                          )}
                        </div>

                        {editingProfile ? (
                          <form onSubmit={handleUpdateProfile} className="space-y-3 pt-2">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">Full Name *</label>
                              <input
                                type="text"
                                value={editForm.name}
                                onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                                required
                              />
                            </div>
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <label className="block text-[11px] font-bold text-slate-600">Phone</label>
                                <span className="text-[10px] text-slate-400">10 digits (or +91...)</span>
                              </div>
                              <input
                                type="tel"
                                inputMode="tel"
                                placeholder="e.g. 9876543210 or +919876543210"
                                value={editForm.phone}
                                maxLength={getPhoneMaxLength(editForm.phone)}
                                onChange={(e) => setEditForm((f) => ({ ...f, phone: formatPhoneInput(e.target.value) }))}
                                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#753C8D] focus:outline-hidden"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={submitting}
                              className="px-3.5 py-1.5 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Save className="w-3.5 h-3.5" /> Save Changes
                            </button>
                          </form>
                        ) : (
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <div className="text-[11px] text-slate-400">Email Address</div>
                              <div className="font-semibold text-slate-800">{detailData?.email}</div>
                            </div>
                            <div>
                              <div className="text-[11px] text-slate-400">Phone Number</div>
                              <div className="font-semibold text-slate-800">{detailData?.phone || 'Not specified'}</div>
                            </div>
                            <div>
                              <div className="text-[11px] text-slate-400">Admin Scope</div>
                              <div className="font-semibold text-slate-800">{detailData?.adminScope || 'OWN'}</div>
                            </div>
                            <div>
                              <div className="text-[11px] text-slate-400">Last Active</div>
                              <div className="font-semibold text-slate-800">
                                {detailData?.lastActiveAt ? new Date(detailData.lastActiveAt).toLocaleString() : 'Never'}
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px] text-slate-400">License Validity</div>
                              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    detailData?.subscriptionStatus === 'EXPIRED'
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-emerald-100 text-emerald-700'
                                  }`}
                                >
                                  {detailData?.subscriptionStatus || 'ACTIVE'}
                                </span>
                                <span>{detailData?.validUntil || 'Active'}</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Subscription & License Card */}
                      <div className="bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 rounded-2xl p-4 space-y-3 shadow-xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Crown className="w-4 h-4 text-[#753C8D]" />
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                              Portal Subscription & License
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => setExtendValidityModal({ open: true, id: detailData?.id, name: detailData?.name, days: 30 })}
                            className="px-2.5 py-1 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shadow-xs"
                          >
                            + Extend Validity
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <div className="text-[10px] text-slate-500 font-medium">Status</div>
                            <div className="font-bold text-slate-800">{detailData?.subscriptionStatus || 'ACTIVE'}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-500 font-medium">Subscription Type</div>
                            <div className="font-bold text-slate-800">{detailData?.subscriptionType || detailData?.subscriptionBillingCycle || 'DEFAULT'}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-500 font-medium">Access Mode</div>
                            <div className="font-bold text-slate-800">{detailData?.accessMode || 'FULL_ACCESS'}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-500 font-medium">Valid Until</div>
                            <div className="font-bold text-slate-800">
                              {detailData?.validUntil || 'Active'}
                              {detailData?.daysRemaining != null && ` (${detailData.daysRemaining}d left)`}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Template Assignment */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                        <div className="flex items-center gap-2">
                          <Shield className="w-4 h-4 text-[#753C8D]" />
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            Assigned Permission Templates
                          </h3>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Toggle templates to grant or revoke sets of platform permissions held by this Super Admin.
                        </p>
                        <div className="space-y-2 pt-1">
                          {superAdminTemplates.length === 0 ? (
                            <div className="text-xs text-slate-400 italic">No templates available.</div>
                          ) : (
                            superAdminTemplates.map((t) => {
                              const assigned = (detailData?.assignedTemplates || []).some((at) => at.id === t.id);
                              return (
                                <label
                                  key={t.id}
                                  className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 hover:bg-slate-50 cursor-pointer transition-colors"
                                >
                                  <div>
                                    <div className="text-xs font-bold text-slate-800">{t.name}</div>
                                    {t.description && (
                                      <div className="text-[10px] text-slate-400">{t.description}</div>
                                    )}
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={assigned}
                                    onChange={() => handleToggleAssignedTemplate(detailData.id, detailData.assignedTemplates, t.id)}
                                    className="w-4 h-4 text-[#753C8D] rounded border-slate-300 focus:ring-[#753C8D] accent-[#753C8D]"
                                  />
                                </label>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: TEMPLATES (STEP 4) */}
                  {activeTab === 'templates' && (
                    <div className="space-y-6">
                      {/* Currently Assigned Templates */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Shield className="w-4 h-4 text-[#753C8D]" />
                            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                              Assigned Permission Templates
                            </h3>
                          </div>
                          <span className="text-[11px] font-bold text-slate-500">
                            {(detailData?.assignedTemplates || []).length} assigned
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-500">
                          Permissions held by {detailData?.name} come exclusively from these templates. Removing a template revokes its permissions immediately.
                        </p>

                        <div className="space-y-2.5">
                          {(detailData?.assignedTemplates || []).length === 0 ? (
                            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                              No permission templates are currently assigned. This Super Admin has no functional access.
                            </div>
                          ) : (
                            detailData.assignedTemplates.map((t) => (
                              <div
                                key={t.id}
                                className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors"
                              >
                                <div className="min-w-0 pr-3">
                                  <div className="text-xs font-bold text-slate-900">{t.name}</div>
                                  {t.description && (
                                    <div className="text-[11px] text-slate-500 mt-0.5">{t.description}</div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveTemplate(detailData.id, t.id)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 border border-rose-200 cursor-pointer shrink-0 transition-colors"
                                  aria-label={`Remove template ${t.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                  <span>Remove</span>
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Available Templates to Assign */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
                        <div className="flex items-center gap-2">
                          <Plus className="w-4 h-4 text-[#753C8D]" />
                          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                            Available Templates to Assign
                          </h3>
                        </div>

                        {(() => {
                          const assignedIds = new Set((detailData?.assignedTemplates || []).map((t) => t.id));
                          const unassigned = superAdminTemplates.filter((t) => !assignedIds.has(t.id));

                          if (unassigned.length === 0) {
                            return (
                              <div className="text-xs text-slate-400 italic">
                                All available permission templates have been assigned to this account.
                              </div>
                            );
                          }

                          return (
                            <div className="space-y-2.5">
                              {unassigned.map((t) => (
                                <div
                                  key={t.id}
                                  className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:border-purple-200 hover:bg-purple-50/20 transition-all"
                                >
                                  <div className="min-w-0 pr-3">
                                    <div className="text-xs font-bold text-slate-900">{t.name}</div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                      {t.description || `${(t.permissionCodes || []).length} permissions`}
                                    </div>
                                    <div className="flex flex-wrap gap-1 mt-1.5">
                                      {(t.permissionCodes || []).map((c) => (
                                        <span key={c} className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-mono text-[9px]">
                                          {c}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleAssignTemplate(detailData.id, t.id)}
                                    className="px-3 py-1.5 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Assign</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: ADMINS */}
                  {activeTab === 'admins' && (
                    <div className="space-y-4">
                      <div className="p-3.5 bg-purple-50/70 border border-purple-200/80 rounded-xl text-purple-900 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-[#753C8D] shrink-0" />
                          <span>
                            Customer accounts currently assigned to <span className="font-bold">{detailData?.name}</span>.
                          </span>
                        </div>
                        <a
                          href={`/owner/admin-ownership?superAdminId=${detailData?.id}`}
                          className="whitespace-nowrap px-3 py-1.5 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                        >
                          <span>Reassign in Admin Ownership</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b border-slate-200">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Business / Admin</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Plan</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                              <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Ownership Flags</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(detailData?.managedAdmins || []).length === 0 ? (
                              <tr>
                                <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                                  <Users className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                                  <p className="font-medium text-slate-600">No Admins assigned yet</p>
                                  <p className="text-[11px] text-slate-400 mt-0.5">
                                    No organization administrators are assigned to this Super Admin.
                                  </p>
                                </td>
                              </tr>
                            ) : (
                              detailData.managedAdmins.map((adm) => (
                                <tr key={adm.id} className="hover:bg-slate-50/70 transition-colors">
                                  <td className="px-4 py-3">
                                    <div className="font-bold text-slate-900">{adm.businessName || adm.name}</div>
                                    <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                      <span>{adm.name}</span>
                                      <span>•</span>
                                      <span>{adm.email}</span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-purple-50 text-[#753C8D] border border-purple-200/80 text-[11px] font-bold">
                                      {adm.plan || 'Standard Plan'}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                        adm.status === 'ACTIVE'
                                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                          : 'bg-slate-100 text-slate-700 border-slate-200'
                                      }`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full ${
                                          adm.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-400'
                                        }`}
                                      />
                                      {adm.status}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-right whitespace-nowrap">
                                    <div className="flex items-center justify-end gap-1.5">
                                      {adm.needsReassignment && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                          Needs Reassignment
                                        </span>
                                      )}
                                      {adm.backfilled && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                          Backfilled
                                        </span>
                                      )}
                                      {!adm.needsReassignment && !adm.backfilled && (
                                        <span className="inline-flex items-center text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md font-medium">
                                          Direct
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: ACTIVITY & AUDIT */}
                  {activeTab === 'activity' && (
                    <div className="space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Recent 10 Audit Entries
                      </h3>
                      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b border-slate-200">
                            <tr>
                              <th className="px-3 py-2.5">Action</th>
                              <th className="px-3 py-2.5">Reason / Details</th>
                              <th className="px-3 py-2.5">IP</th>
                              <th className="px-3 py-2.5 text-right">Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(detailData?.recentActivity || []).length === 0 ? (
                              <tr>
                                <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                                  No audit entries recorded for this account.
                                </td>
                              </tr>
                            ) : (
                              detailData.recentActivity.map((log) => (
                                <tr key={log.id} className="hover:bg-slate-50/70">
                                  <td className="px-3 py-2.5 font-bold text-slate-900">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono bg-purple-50 text-[#753C8D] border border-purple-100">
                                      {log.action}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-600 text-[11px]">
                                    {log.reason || '—'}
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-400 font-mono text-[10px]">
                                    {log.ip || '127.0.0.1'}
                                  </td>
                                  <td className="px-3 py-2.5 text-right text-slate-500 text-[10px]">
                                    {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Super Admin Drawer */}
      {createOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex justify-end" data-testid="create-super-admin-drawer">
          <form onSubmit={handleCreate} className="w-full max-w-md bg-white border-l border-slate-200 flex flex-col h-full shadow-2xl">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#753C8D]" />
                <h2 className="text-base font-black text-slate-900">Provision Super Admin</h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-start justify-between gap-2">
                  <span>{error}</span>
                  <button type="button" onClick={() => setError(null)} className="text-rose-400 hover:text-rose-600 shrink-0 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="p-3 bg-purple-50 border border-purple-100 rounded-xl text-[#753C8D] text-[11px]">
                The role will always be <strong>SUPER_ADMIN</strong> with creator set to your Owner account. An invitation email with a secure link to set their initial password will be sent.
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Full Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Anand Kumar"
                  value={createForm.name}
                  onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#753C8D] focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Email Address *</label>
                <input
                  type="email"
                  placeholder="e.g. alice@example.com"
                  value={createForm.email}
                  onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#753C8D] focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-slate-600">Phone Number</label>
                  <span className="text-[10px] text-slate-400">10 digits (or +91...)</span>
                </div>
                <input
                  type="tel"
                  inputMode="tel"
                  placeholder="e.g. 9876543210 or +919876543210"
                  value={createForm.phone}
                  maxLength={getPhoneMaxLength(createForm.phone)}
                  onChange={(e) => setCreateForm((f) => ({ ...f, phone: formatPhoneInput(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#753C8D] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1.5">Assign Permission Templates</label>
                <div className="space-y-1.5 max-h-48 overflow-y-auto p-1">
                  {superAdminTemplates.length === 0 ? (
                    <div className="text-xs text-slate-400 italic">No templates created yet.</div>
                  ) : (
                    superAdminTemplates.map((t) => (
                      <label key={t.id} className="flex items-center gap-2 p-2 rounded-xl border border-slate-100 hover:bg-slate-50 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={createForm.templateIds.includes(t.id)}
                          onChange={() => toggleCreateTemplate(t.id)}
                          className="w-4 h-4 text-[#753C8D] rounded border-slate-300 focus:ring-[#753C8D] accent-[#753C8D]"
                        />
                        <span className="font-semibold">{t.name}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              {/* Explicit 7-Day Free Trial Choice */}
              <div className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/60 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="start-with-trial-checkbox"
                    checked={Boolean(createForm.startWithTrial)}
                    onChange={(e) => setCreateForm((f) => ({ ...f, startWithTrial: e.target.checked }))}
                    className="mt-0.5 w-4 h-4 text-[#753C8D] rounded border-slate-300 focus:ring-[#753C8D] accent-[#753C8D]"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">Start with a 7-day free trial</div>
                    <div className="text-[11px] text-slate-600 leading-snug mt-0.5">
                      {createForm.startWithTrial
                        ? 'Grants 7 calendar days of full workspace access (FREE_TRIAL). Automatically enters View-Only mode on expiry unless a paid plan is purchased.'
                        : 'Default validity of exactly 1 day is granted. Automatically enters View-Only mode after 1 day unless a paid plan is purchased.'}
                    </div>
                  </div>
                </label>

                {createForm.startWithTrial && (
                  <input
                    type="text"
                    placeholder="Optional trial grant note (e.g. Onboarding demo)"
                    value={createForm.trialGrantReason}
                    onChange={(e) => setCreateForm((f) => ({ ...f, trialGrantReason: e.target.value }))}
                    className="w-full px-3 py-1.5 rounded-lg border border-purple-200 bg-white text-[11px] focus:ring-1 focus:ring-[#753C8D] focus:outline-hidden"
                  />
                )}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Step-Up Verification (Owner Password) *
                </label>
                <input
                  type="password"
                  placeholder="Enter your Owner password to confirm creation"
                  value={createForm.stepUpPassword}
                  onChange={(e) => setCreateForm((f) => ({ ...f, stepUpPassword: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#753C8D] focus:outline-hidden"
                  required
                />
              </div>
            </div>

            <div className="p-5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Creating & Inviting...' : 'Create & Send Invite'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Action Dialog (Suspend, Reactivate, Reset Password, Force Logout) */}
      {actionModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAction}
            className="w-full max-w-md bg-white rounded-2xl p-6 space-y-4 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                actionModal.type === 'suspend'
                  ? 'bg-rose-50 text-rose-600 border border-rose-100'
                  : actionModal.type === 'reactivate'
                  ? 'bg-[#85C041]/15 text-[#466723] border border-[#85C041]/30'
                  : 'bg-purple-50 text-[#753C8D] border border-purple-100'
              }`}>
                {actionModal.type === 'suspend' && <Ban className="w-5 h-5" />}
                {actionModal.type === 'reactivate' && <CheckCircle2 className="w-5 h-5 text-[#85C041]" />}
                {actionModal.type === 'resetPassword' && <KeyRound className="w-5 h-5 text-[#753C8D]" />}
                {actionModal.type === 'forceLogout' && <LogOut className="w-5 h-5 text-rose-600" />}
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  {actionModal.type === 'suspend' && `Suspend Super Admin`}
                  {actionModal.type === 'reactivate' && `Reactivate Super Admin`}
                  {actionModal.type === 'resetPassword' && `Reset Password`}
                  {actionModal.type === 'forceLogout' && `Force Logout User`}
                </h2>
                <div className="text-xs text-slate-500 font-semibold">{actionModal.name}</div>
              </div>
            </div>

            {error && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-start justify-between gap-2">
                <span>{error}</span>
                <button type="button" onClick={() => setError(null)} className="text-rose-400 hover:text-rose-600 shrink-0 cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {actionModal.type === 'suspend' && (
              <p className="text-[11px] text-slate-500 bg-amber-50 border border-amber-200 rounded-xl p-3">
                Suspending this Super Admin will revoke all their active sessions and flag all their managed Admins for reassignment. The Admins will remain active.
              </p>
            )}

            {actionModal.type === 'resetPassword' && (
              <p className="text-[11px] text-purple-800 bg-purple-50 border border-purple-200 rounded-xl p-3">
                A secure password reset link will be sent to their registered email address.
              </p>
            )}

            {actionModal.type === 'forceLogout' && (
              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
                All active devices and sessions for this account will be terminated immediately.
              </p>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Reason for action * (Audit log entry)
              </label>
              <input
                type="text"
                placeholder="State the justification for this action..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#753C8D] focus:outline-hidden"
                required
              />
            </div>

            {['suspend', 'resetPassword', 'forceLogout'].includes(actionModal.type) && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Step-Up Verification (Owner Password) *
                </label>
                <input
                  type="password"
                  placeholder="Enter your Owner password to authorize"
                  value={stepUpPassword}
                  onChange={(e) => setStepUpPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#753C8D] focus:outline-hidden"
                  required
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setActionModal(null);
                  setReason('');
                  setStepUpPassword('');
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors ${
                  actionModal.type === 'suspend'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#753C8D] hover:bg-[#602e75]'
                }`}
              >
                {submitting ? 'Processing...' : 'Confirm Action'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Extend Validity Modal */}
      {extendValidityModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleExtendValidity}
            className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold text-slate-900">Extend Portal License</h3>
              </div>
              <button
                type="button"
                onClick={() => setExtendValidityModal({ open: false, id: null, name: '', days: 30 })}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-start justify-between gap-2">
                <span>{error}</span>
                <button type="button" onClick={() => setError(null)} className="text-rose-400 hover:text-rose-600 shrink-0 cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <p className="text-xs text-slate-500">
              Grant complimentary or extended portal access to Super Admin{' '}
              <strong className="text-slate-900">{extendValidityModal.name}</strong>.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Days to Extend
              </label>
              <div className="grid grid-cols-5 gap-1.5 mb-2">
                {[1, 7, 30, 90, 365].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setExtendValidityModal((prev) => ({ ...prev, days: d }))}
                    className={`py-1.5 text-xs font-bold rounded-lg border text-center transition cursor-pointer ${
                      Number(extendValidityModal.days) === d
                        ? 'border-[#753C8D] bg-purple-50 text-[#753C8D]'
                        : 'border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    +{d}d
                  </button>
                ))}
              </div>
              <input
                type="number"
                min="1"
                max="3650"
                value={extendValidityModal.days}
                onChange={(e) => setExtendValidityModal((prev) => ({ ...prev, days: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl font-mono focus:outline-hidden focus:border-[#753C8D]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setExtendValidityModal({ open: false, id: null, name: '', days: 30 })}
                className="px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-1.5 text-xs font-bold text-white bg-[#753C8D] hover:bg-[#602e75] rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Extending...' : 'Grant Validity'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Password Setting Link / Invitation Modal */}
      {setupLinkModal.open && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4" data-testid="setup-link-modal">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-purple-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{setupLinkModal.title}</h3>
                  <p className="text-xs text-slate-500">
                    Account for <strong className="text-slate-800">{setupLinkModal.name}</strong> ({setupLinkModal.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSetupLinkModal((prev) => ({ ...prev, open: false }))}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-purple-50/70 border border-purple-100 rounded-xl mb-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold text-[#753C8D] uppercase tracking-wider">
                  Password Setting Link
                </span>
                <span className="text-[10px] font-semibold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                  {setupLinkModal.expiresText || 'Valid for 48 hours'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mb-2.5">
                The invitation email has been enqueued. You can also copy and share this direct link so the Super Admin can set their password immediately:
              </p>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={setupLinkModal.passwordSettingLink}
                  data-testid="password-setting-link-input"
                  className="w-full px-3 py-2 text-xs bg-white border border-purple-200 rounded-lg text-slate-700 font-mono select-all focus:outline-hidden focus:ring-1 focus:ring-[#753C8D]"
                  onClick={(e) => e.target.select()}
                />
                <button
                  type="button"
                  data-testid="copy-password-setting-link-btn"
                  onClick={() => {
                    if (navigator?.clipboard?.writeText) {
                      navigator.clipboard.writeText(setupLinkModal.passwordSettingLink);
                    }
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className={`px-3 py-2 text-xs font-bold rounded-lg shrink-0 flex items-center gap-1.5 transition cursor-pointer ${
                    copiedLink
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#753C8D] hover:bg-[#602e75] text-white shadow-xs'
                  }`}
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-no-wrap" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <a
                href={setupLinkModal.passwordSettingLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#753C8D] hover:underline"
              >
                <span>Open link in new tab</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={() => setSetupLinkModal((prev) => ({ ...prev, open: false }))}
                className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
