import {
  AlertTriangle,
  ArrowLeft,
  BarChart2,
  BookOpen,
  Briefcase,
  Building,
  Calendar,
  Check,
  CheckCircle,
  ChevronDown,
  Copy,
  CreditCard,
  Download,
  Edit2,
  HelpCircle,
  Home,
  Landmark,
  Layers,
  LayoutDashboard,
  Loader2,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingCart,
  Users,
  Wrench,
  XCircle,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../../../services/api';
import {
  GSTIN_MAX_LENGTH,
  extractStateCodeFromGstin,
  formatGstinInput,
  formatPhoneInput,
  getPhoneMaxLength,
  isValidGstin,
  isValidPhone,
} from '../../../utils/validationUtils';
import { usePermission } from '../../auth/PermissionGuards';

const GROUP_ICONS = {
  home: Home,
  parties: Users,
  items: Package,
  sale: ShoppingCart,
  purchase: Receipt,
  cashBank: Landmark,
  accounting: BookOpen,
  reports: BarChart2,
  sync: RefreshCw,
  utilities: Wrench,
  settings: Settings,
  plans: CreditCard,
  support: HelpCircle,
};

export default function AdminDetailView({ orgId: propOrgId, onBack, isMasterDetail = false, hideBack = false, onUpdate, refreshKey }) {
  const { orgId: paramOrgId } = useParams();
  const orgId = propOrgId || paramOrgId;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [org, setOrg] = useState(null);
  const [orgUsers, setOrgUsers] = useState([]);

  // Granular Permission Guards
  const canCreateAdminUser = usePermission('org.create_admin');
  const canSuspendOrg = usePermission('org.suspend');
  const canExtendOrg = usePermission('org.extend');
  const canResetAccess = usePermission('org.reset_password');

  // Modals / action states
  const [suspendModalOpen, setSuspendModalOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [newValidDate, setNewValidDate] = useState('');
  const [editLimitsOpen, setEditLimitsOpen] = useState(false);
  const [editForm, setEditForm] = useState({ orgName: '', maxFirms: 1, maxUsers: 5, validUntil: '' });
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState(null);
  const [resetLinkModal, setResetLinkModal] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const openEditLimitsModal = () => {
    if (org) {
      setEditForm({
        orgName: org.orgName || '',
        maxFirms: org.maxFirms || 1,
        maxUsers: org.maxUsers || 5,
        overrideMaxFirms: org.overrideMaxFirms != null ? org.overrideMaxFirms : '',
        overrideMaxUsers: org.overrideMaxUsers != null ? org.overrideMaxUsers : '',
        menuLocked: Boolean(org.menuLocked),
        validUntil: org.validUntil || '',
      });
    }
    setEditLimitsOpen(true);
  };

  // Data Export state
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportPassword, setExportPassword] = useState('');
  const [exportStepUpLoading, setExportStepUpLoading] = useState(false);
  const [exportJob, setExportJob] = useState(null);
  const [exportError, setExportError] = useState(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  // Responsive More Actions dropdown
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const moreActionsRef = useRef(null);

  // Create User modal state
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createUserForm, setCreateUserForm] = useState({ name: '', email: '', phone: '', accountType: 'USER', firmIds: [] });
  const [createUserLoading, setCreateUserLoading] = useState(false);
  const [createUserResult, setCreateUserResult] = useState(null);

  // Assign Firms modal state
  const [assignFirmsModalUser, setAssignFirmsModalUser] = useState(null);
  const [selectedFirmIds, setSelectedFirmIds] = useState(new Set());
  const [assignFirmsLoading, setAssignFirmsLoading] = useState(false);
  const [assignFirmsSuccess, setAssignFirmsSuccess] = useState('');
  const [assignFirmsError, setAssignFirmsError] = useState('');

  const handleOpenAssignFirms = (u) => {
    setAssignFirmsModalUser(u);
    setAssignFirmsSuccess('');
    setAssignFirmsError('');
    const available = org?.firms || [];
    let initialIds = [];
    if (u.firmIds && u.firmIds.length > 0) {
      initialIds = u.firmIds;
    } else if (u.firms && u.firms.length > 0) {
      initialIds = u.firms.map((f) => String(f.id));
    } else if (u.accountType === 'ADMIN' || u.accountType === 'SUPER_ADMIN') {
      initialIds = available.map((f) => String(f.id));
    }
    setSelectedFirmIds(new Set(initialIds.map(String)));
  };

  const toggleFirmSelection = (firmId) => {
    const s = String(firmId);
    setSelectedFirmIds((prev) => {
      const next = new Set(prev);
      if (next.has(s)) {
        next.delete(s);
      } else {
        next.add(s);
      }
      return next;
    });
  };

  const selectAllFirms = () => {
    const all = (org?.firms || []).map((f) => String(f.id));
    setSelectedFirmIds(new Set(all));
  };

  const clearAllFirms = () => {
    setSelectedFirmIds(new Set());
  };

  const handleSaveFirmAssignment = async () => {
    if (!assignFirmsModalUser) return;
    setAssignFirmsLoading(true);
    setAssignFirmsError('');
    setAssignFirmsSuccess('');
    try {
      const firmIdArray = Array.from(selectedFirmIds);
      await api.super.admins.assignUserFirms(orgId, assignFirmsModalUser.id, firmIdArray);
      setAssignFirmsSuccess('Firm assignments updated successfully');
      await loadData();
      if (onUpdate) onUpdate();
      setTimeout(() => {
        setAssignFirmsModalUser(null);
      }, 700);
    } catch (err) {
      setAssignFirmsError(err?.response?.data?.message || err?.message || 'Failed to assign firms');
    } finally {
      setAssignFirmsLoading(false);
    }
  };

  // Create Firm modal state
  const [createFirmOpen, setCreateFirmOpen] = useState(false);
  const [createFirmForm, setCreateFirmForm] = useState({ name: '', gstin: '', stateCode: '', address: '', phone: '', email: '' });
  const [createFirmLoading, setCreateFirmLoading] = useState(false);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreateUserLoading(true);
    try {
      const payload = {
        ...createUserForm,
        firmIds: createUserForm.firmIds && createUserForm.firmIds.length > 0 ? createUserForm.firmIds : undefined,
      };
      const res = await api.super.admins.createUser(orgId, payload);
      setCreateUserResult(res);
      await loadData();
      if (onUpdate) onUpdate();
      window.dispatchEvent(new CustomEvent('taxzilla:users-updated', { detail: { orgId } }));
    } catch (err) {
      alert(err?.message || 'Failed to create user');
    } finally {
      setCreateUserLoading(false);
    }
  };

  const handleCreateFirmGstinChange = (val) => {
    const formatted = formatGstinInput(val);
    const statePrefix = extractStateCodeFromGstin(formatted);
    setCreateFirmForm((prev) => ({
      ...prev,
      gstin: formatted,
      stateCode: statePrefix && (!prev.stateCode || prev.stateCode.length < 2) ? statePrefix : prev.stateCode,
    }));
  };

  const handleCreateFirm = async (e) => {
    e.preventDefault();
    if (createFirmForm.phone && createFirmForm.phone.trim()) {
      const cleanPhone = formatPhoneInput(createFirmForm.phone);
      if (!isValidPhone(cleanPhone)) {
        alert('Phone number must be exactly 10 digits (or 13 characters starting with +91)');
        return;
      }
    }
    if (createFirmForm.gstin && createFirmForm.gstin.trim()) {
      const cleanGstin = formatGstinInput(createFirmForm.gstin);
      if (!isValidGstin(cleanGstin)) {
        alert('Invalid GSTIN format. GSTIN must be a 15-character valid Indian GSTIN (e.g. 27AAAAA0000A1Z5).');
        return;
      }
      const gstinState = cleanGstin.substring(0, 2);
      if (createFirmForm.stateCode && createFirmForm.stateCode.trim() && createFirmForm.stateCode.trim() !== gstinState) {
        alert(`State code (${createFirmForm.stateCode}) must match the first 2 digits of the GSTIN (${gstinState}).`);
        return;
      }
    }
    setCreateFirmLoading(true);
    try {
      const payload = {
        ...createFirmForm,
        gstin: createFirmForm.gstin ? formatGstinInput(createFirmForm.gstin) : undefined,
        phone: createFirmForm.phone ? formatPhoneInput(createFirmForm.phone) : undefined,
        stateCode: createFirmForm.stateCode ? createFirmForm.stateCode.trim() : (createFirmForm.gstin ? createFirmForm.gstin.substring(0, 2) : undefined),
      };
      await api.super.admins.createFirm(orgId, payload);
      setCreateFirmOpen(false);
      setCreateFirmForm({ name: '', gstin: '', stateCode: '', address: '', phone: '', email: '' });
      await loadData();
    } catch (err) {
      alert(err?.message || 'Failed to create firm');
    } finally {
      setCreateFirmLoading(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (moreActionsRef.current && !moreActionsRef.current.contains(e.target)) {
        setMoreActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sidebar menus are configured globally per role by Developer and Owner (Sidebar Access Control),
  // so there are no per-organization menu switches here.
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'firms' | 'users' | 'subscription' | 'payments'
  const [subscription, setSubscription] = useState(null);
  const [orgPayments, setOrgPayments] = useState([]);

  const loadData = useCallback(async () => {
    if (!orgId) return;
    try {
      setLoading(true);
      setError(null);
      const [orgData, subData, payData, usersData] = await Promise.all([
        api.super.admins.get(orgId),
        api.super.billing.subscriptions.get(orgId).catch(() => null),
        api.super.billing.payments.getOrgPayments(orgId).catch(() => []),
        api.super.admins.getUsers(orgId, { size: 100 }).catch(async () => {
          return api.super.users.list({ orgId, size: 100 }).catch(() => ({ content: [] }));
        }),
      ]);
      setOrg(orgData);
      setSubscription(subData);
      setOrgPayments(payData || []);
      const userList = Array.isArray(usersData)
        ? usersData
        : (usersData?.content || []);
      setOrgUsers(userList);
      setEditForm({
        orgName: orgData.orgName || '',
        maxFirms: orgData.maxFirms || 1,
        maxUsers: orgData.maxUsers || 5,
        overrideMaxFirms: orgData.overrideMaxFirms != null ? orgData.overrideMaxFirms : '',
        overrideMaxUsers: orgData.overrideMaxUsers != null ? orgData.overrideMaxUsers : '',
        menuLocked: Boolean(orgData.menuLocked),
        validUntil: orgData.validUntil || '',
      });
    } catch (err) {
      console.error('Failed to load organization:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to load organization details');
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  useEffect(() => {
    const handleUsersUpdated = (e) => {
      if (!e?.detail?.orgId || e.detail.orgId === orgId) {
        loadData();
      }
    };
    window.addEventListener('taxzilla:users-updated', handleUsersUpdated);
    return () => window.removeEventListener('taxzilla:users-updated', handleUsersUpdated);
  }, [loadData, orgId]);

  const handleSuspend = async (e) => {
    e.preventDefault();
    if (!suspendReason.trim()) return;
    try {
      setActionLoading(true);
      await api.super.admins.suspend(orgId, suspendReason.trim());
      setSuspendModalOpen(false);
      setSuspendReason('');
      await loadData();
      onUpdate?.();
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to suspend organization');
    } finally {
      setActionLoading(false);
    }
  };

  const handleActivate = async () => {
    if (!window.confirm(`Activate ${org.orgName}?`)) return;
    try {
      setActionLoading(true);
      await api.super.admins.activate(orgId);
      await loadData();
      onUpdate?.();
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to activate organization');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExtendValidity = async (e) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      await api.super.admins.extendValidity(orgId, newValidDate || null);
      setExtendModalOpen(false);
      await loadData();
      onUpdate?.();
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to extend validity');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetAccess = async () => {
    if (!window.confirm(`Generate a fresh onboarding setup link for ${org?.adminUser?.name || 'Admin'}?`)) return;
    try {
      setActionLoading(true);
      const res = await api.super.admins.resetAccess(orgId);
      setResetLinkModal(res?.setupLink || 'Link generated');
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to reset admin access');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateLimits = async (e) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      const payload = {
        orgName: editForm.orgName,
      };
      await api.super.admins.update(orgId, payload);
      setEditLimitsOpen(false);
      await loadData();
      onUpdate?.();
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to update organization');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteOrg = async (e) => {
    e.preventDefault();
    if (deleteConfirmName !== org.orgName) {
      alert('Confirmation name does not match organization name exactly.');
      return;
    }
    if (!deletePassword) {
      alert('Super Admin password is required for step-up verification.');
      return;
    }
    try {
      setActionLoading(true);
      setDeleteError(null);
      const stepUpRes = await api.auth.stepUp(deletePassword);
      const stepUpToken = stepUpRes?.stepUpToken || stepUpRes?.token;

      await api.super.admins.delete(orgId, deleteConfirmName, stepUpToken);
      alert('Organization soft deleted successfully.');
      setDeleteModalOpen(false);
      setDeleteConfirmName('');
      setDeletePassword('');
      onUpdate?.();
      navigate('/super-admin/admins');
    } catch (err) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to delete organization';
      setDeleteError(errMsg);
      alert(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleStartExport = async (e) => {
    e.preventDefault();
    if (!exportPassword) return;
    try {
      setExportStepUpLoading(true);
      setExportError(null);
      const stepUp = await api.auth.stepUp(exportPassword);
      const res = await api.super.export.request(orgId, stepUp?.stepUpToken);
      setExportJob(res);
      setExportPassword('');
    } catch (err) {
      setExportError(err?.response?.data?.message || err?.message || 'Failed to initiate export');
    } finally {
      setExportStepUpLoading(false);
    }
  };

  const [cancellingExport, setCancellingExport] = useState(false);
  const handleCancelExport = async () => {
    if (!exportJob?.id) return;
    try {
      setCancellingExport(true);
      const res = await api.super.export.cancel(exportJob.id, 'Cancelled by Super Admin');
      setExportJob(res);
    } catch (err) {
      console.error('Failed to cancel export job:', err);
    } finally {
      setCancellingExport(false);
    }
  };

  useEffect(() => {
    let interval = null;
    const activeStatuses = ['QUEUED', 'RUNNING', 'PROCESSING', 'CANCELLATION_REQUESTED'];
    if (exportJob && exportJob.id && activeStatuses.includes(exportJob.status)) {
      interval = setInterval(async () => {
        try {
          const status = await api.super.export.getStatus(exportJob.id);
          setExportJob(status);
          if (status.status === 'DONE' || status.status === 'FAILED' || status.status === 'CANCELLED') {
            clearInterval(interval);
          }
        } catch (err) {
          console.error('Failed to poll export status:', err);
        }
      }, 1500);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [exportJob]);

  const handleDownloadZip = async () => {
    if (!exportJob?.id || !exportJob?.downloadToken) return;
    try {
      setDownloadingZip(true);
      const blob = await api.super.export.download(exportJob.id, exportJob.downloadToken);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${org?.orgCode || 'org'}_export.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to download zip file');
    } finally {
      setDownloadingZip(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !org) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <button
          onClick={() => navigate('/super-admin/admins')}
          className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Organizations
        </button>
        <div className="bg-red-50 border border-red-200 text-red-700 p-6 rounded-2xl flex items-center gap-4">
          <AlertTriangle className="w-6 h-6 shrink-0" />
          <div>
            <h3 className="font-bold">Organization Not Found</h3>
            <p className="text-sm mt-1">{error || 'Could not load organization information.'}</p>
          </div>
        </div>
      </div>
    );
  }

  const statusColors = {
    ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    SUSPENDED: 'bg-amber-100 text-amber-800 border-amber-300',
    EXPIRED: 'bg-rose-100 text-rose-800 border-rose-300',
    DELETED: 'bg-slate-200 text-slate-800 border-slate-300',
  };

  const tabs = [
    { id: 'overview', label: 'Overview & Usage', icon: LayoutDashboard },
    { id: 'firms', label: 'Firms', icon: Building, count: org.firms?.length || 0 },
    { id: 'users', label: 'Users', icon: Users, count: orgUsers.length || org.totalUsers || 0 },
    { id: 'subscription', label: 'Plan & Limits', icon: Layers },
    { id: 'payments', label: 'Payments', icon: CreditCard, count: orgPayments.length },
  ];

  return (
    <div className={isMasterDetail ? "p-3.5 sm:p-5 lg:p-6 space-y-5 sm:space-y-6" : "w-full p-4 sm:p-6 lg:p-8 space-y-6"}>
      {/* Top Header & Navigation Tabs Bar (Sticky in Master-Detail) */}
      <div className={isMasterDetail ? "sticky top-0 bg-white z-20 -mx-3.5 -mt-3.5 px-3.5 pt-3.5 sm:-mx-5 sm:-mt-5 sm:px-5 sm:pt-5 lg:-mx-6 lg:-mt-6 lg:px-6 lg:pt-6 space-y-4 pb-2 border-b border-slate-100" : "space-y-4 pb-2 border-b border-slate-100"}>
      {/* Header & Back navigation */}
      <div className={`flex flex-col ${isMasterDetail ? '2xl:flex-row 2xl:items-center' : 'lg:flex-row lg:items-center'} justify-between gap-3 sm:gap-4`}>
        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
          {!hideBack && (!isMasterDetail || onBack) && (
            <button
              onClick={() => onBack ? onBack() : navigate('/super-admin/admins')}
              className="p-1.5 -ml-1 mt-0.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition cursor-pointer shrink-0"
              title="Back to Organizations"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg lg:text-xl font-black text-slate-900 tracking-tight break-words">
                {org.orgName}
              </h1>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={openEditLimitsModal}
                  className="p-1 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition cursor-pointer shrink-0"
                  title="Edit Organization Name"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-purple-100 text-purple-700 font-bold border border-purple-200 shrink-0">
                  {org.orgCode}
                </span>
                <span className={`text-xs px-2.5 py-0.5 rounded-full border font-bold shrink-0 ${statusColors[org.status] || 'bg-slate-100 text-slate-700'}`}>
                  {org.status}
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-500 break-words">
              Admin: <span className="font-semibold text-slate-700">{org.adminUser?.name || 'Administrator'}</span> {org.adminUser?.email ? `(${org.adminUser.email})` : ''}
            </p>
          </div>
        </div>

        {/* Action Buttons: Responsive & Cleanly Grouped */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Refresh Details Button */}
          <button
            type="button"
            onClick={async () => {
              await loadData();
              onUpdate?.();
            }}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition cursor-pointer"
            title="Reload from backend"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Quick Primary Actions */}
          <button
            type="button"
            onClick={openEditLimitsModal}
            className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-xs transition cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit Space</span>
          </button>

          {/* <button
            type="button"
            onClick={() => setExtendModalOpen(true)}
            className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white shadow-xs transition cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Extend Validity</span>
          </button> */}

          {/* Quick Activate/Suspend (visible on xl and up) */}
          <div className="hidden xl:inline-flex">
            {org.status === 'SUSPENDED' ? (
              <button
                type="button"
                onClick={handleActivate}
                disabled={actionLoading}
                className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition cursor-pointer"
              >
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Activate</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSuspendModalOpen(true)}
                disabled={actionLoading}
                className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Suspend</span>
              </button>
            )}
          </div>

          {/* More Actions Dropdown Menu */}
          <div className="relative" ref={moreActionsRef}>
            <button
              type="button"
              onClick={() => setMoreActionsOpen((prev) => !prev)}
              className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/80 transition cursor-pointer shadow-2xs"
            >
              <span>Actions</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${moreActionsOpen ? 'rotate-180' : ''}`} />
            </button>

            {moreActionsOpen && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-40 animate-in fade-in zoom-in-95 duration-100">
                {/* Mobile / Tablet / Laptop Activate/Suspend inside menu */}
                <div className="xl:hidden">
                  {org.status === 'SUSPENDED' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        handleActivate();
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 text-left transition cursor-pointer"
                    >
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Activate Organization</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        setSuspendModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-50 text-left transition cursor-pointer"
                    >
                      <XCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Suspend Organization</span>
                    </button>
                  )}
                  <div className="border-t border-slate-100 my-1" />
                </div>

                {/* <button
                  type="button"
                  onClick={() => {
                    setMoreActionsOpen(false);
                    handleResetAccess();
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 text-left transition cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 text-purple-600 shrink-0" />
                  <span>Reset Admin Access</span>
                </button> */}

                <button
                  type="button"
                  onClick={() => {
                    setMoreActionsOpen(false);
                    setExportModalOpen(true);
                    setExportError(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 text-left transition cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#753C8D] shrink-0" />
                  <span>Export Data (.zip)</span>
                </button>

                <div className="border-t border-slate-100 my-1" />

                {/* <button
                  type="button"
                  onClick={() => {
                    setMoreActionsOpen(false);
                    setDeleteModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 text-left transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Delete Organization</span>
                </button> */}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tabs Bar with smooth horizontal swipe/scroll on mobile & tablet */}
      <div className="border-b border-slate-200">
        <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200 pb-px">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'border-purple-600 text-purple-700 bg-purple-50/50 rounded-t-lg'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50 rounded-t-lg'
                }`}
              >
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-none ${
                      isActive ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.dot && <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Suspension alert if any */}
          {org.status === 'SUSPENDED' && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-amber-900">Organization Suspended</h4>
                <p className="text-xs text-amber-800 mt-0.5">
                  Reason: {org.suspendedReason || 'No reason specified'}
                </p>
                {org.suspendedAt && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Suspended on: {new Date(org.suspendedAt).toLocaleString()}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Metric cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Firms Usage</span>
                <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                  <Briefcase className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900">
                {org.totalFirms} <span className="text-xs sm:text-sm font-normal text-slate-500">firms</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] sm:text-[11px]">
                <span className="text-slate-400 font-medium">Users create firms without approval</span>
                <span className="font-bold text-purple-700 bg-purple-50 border border-purple-200/70 px-1.5 py-0.5 rounded text-[10px]">
                  Unlimited
                </span>
              </div>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Users Usage</span>
                <div className="w-7 h-7 rounded-lg bg-purple-50 text-[#753C8D] flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900">
                {org.totalUsers} <span className="text-xs sm:text-sm font-normal text-slate-500">users</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] sm:text-[11px]">
                <span className="text-slate-400 font-medium">Create unlimited users & admins</span>
                <span className="font-bold text-purple-700 bg-purple-50 border border-purple-200/70 px-1.5 py-0.5 rounded text-[10px]">
                  Unlimited
                </span>
              </div>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Validity Period</span>
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Calendar className="w-4 h-4" />
                </div>
              </div>
              <div className="text-base sm:text-lg font-black text-slate-900">
                {org.validUntil ? new Date(org.validUntil).toLocaleDateString() : 'Unlimited'}
              </div>
              <p className="text-[11px] text-slate-500 mt-2 truncate">
                {org.validUntil ? 'Expires on date above' : 'No expiration date configured'}
              </p>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Admin Status</span>
                <div className="w-7 h-7 rounded-lg bg-purple-50 text-[#753C8D] flex items-center justify-center border border-purple-100">
                  <Shield className="w-4 h-4" />
                </div>
              </div>
              <div className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <span className={`inline-block w-2.5 h-2.5 rounded-full ${
                  org.adminUser?.status === 'ACTIVE' || org.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-amber-500'
                }`} />
                <span>{org.adminUser?.status || org.status || 'ACTIVE'}</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2 truncate font-mono">
                {org.adminUser?.email || '—'}
              </p>
            </div>
          </div>

          {/* Admin User Details Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-2xs">
            <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3 flex-wrap gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                <Shield className="w-4 h-4 text-purple-600 shrink-0" />
                <span>Space Administrator Profile</span>
              </h3>
              <button
                type="button"
                onClick={handleResetAccess}
                disabled={actionLoading}
                className="text-xs font-bold text-purple-600 hover:text-purple-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reset Password</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              <div className="p-3 sm:p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Full Name</span>
                <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1 truncate">
                  {org.adminUser?.name || '—'}
                </p>
              </div>

              <div className="p-3 sm:p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email Address</span>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1 truncate font-mono">
                    {org.adminUser?.email || '—'}
                  </p>
                </div>
                {org.adminUser?.email && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(org.adminUser.email);
                      alert('Email copied to clipboard!');
                    }}
                    className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition cursor-pointer shrink-0"
                    title="Copy Email"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="p-3 sm:p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-1">
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Phone Number</span>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1 truncate">
                    {org.adminUser?.phone || '—'}
                  </p>
                </div>
                {org.adminUser?.phone && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(org.adminUser.phone);
                      alert('Phone number copied to clipboard!');
                    }}
                    className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition cursor-pointer shrink-0"
                    title="Copy Phone"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FIRMS */}
      {activeTab === 'firms' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Registered Firms ({org.firms?.length || 0})
            </h3>
            <button
              type="button"
              onClick={() => { setCreateFirmForm({ name: '', gstin: '', stateCode: '', address: '', phone: '', email: '' }); setCreateFirmOpen(true); }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Firm
            </button>
          </div>
          {org.firms && org.firms.length > 0 ? (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {org.firms.map((firm) => (
                <div key={firm.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{firm.name}</h4>
                    <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                      <span>GSTIN: <span className="font-mono font-medium">{firm.gstin || 'None'}</span></span>
                      <span>•</span>
                      <span>State: {firm.stateCode || firm.state || 'N/A'}</span>
                    </div>
                  </div>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${
                      firm.status === 'ACTIVE'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {firm.status || 'ACTIVE'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-6 text-center">No firms created yet by this organization.</p>
          )}
        </div>
      )}

      {/* TAB: USERS */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Admins & Users ({orgUsers.length})
              </h3>
              <p className="text-xs text-slate-500">All registered administrators and staff users under this organization space</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200">
                Capacity: Unlimited
              </span>
              {canCreateAdminUser && (
                <button
                  type="button"
                  onClick={() => { setCreateUserResult(null); setCreateUserForm({ name: '', email: '', phone: '', accountType: 'USER', firmIds: [] }); setCreateUserOpen(true); }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Admin / User
                </button>
              )}
            </div>
          </div>

          {orgUsers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">User Name</th>
                    <th className="py-2.5 px-3">Email Address</th>
                    <th className="py-2.5 px-3">Account Type</th>
                    <th className="py-2.5 px-3">Assigned Firms</th>
                    <th className="py-2.5 px-3">Phone</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orgUsers.map((u) => {
                    const available = org?.firms || [];
                    let userFirms = [];
                    if (u.firms && u.firms.length > 0) {
                      userFirms = u.firms;
                    } else if (u.firmIds && u.firmIds.length > 0) {
                      const set = new Set(u.firmIds.map(String));
                      userFirms = available.filter((f) => set.has(String(f.id)));
                    } else if (u.accountType === 'ADMIN' || u.accountType === 'SUPER_ADMIN') {
                      userFirms = available;
                    }

                    return (
                      <tr key={u.id} className="hover:bg-slate-50 transition">
                        <td className="py-2.5 px-3 font-bold text-slate-900">{u.name || 'Unnamed User'}</td>
                        <td className="py-2.5 px-3 text-slate-600 font-mono">{u.email}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            u.accountType === 'ADMIN' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {u.accountType || u.role || 'USER'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          {available.length === 0 ? (
                            <span className="text-[11px] text-slate-400 italic">No firms registered</span>
                          ) : userFirms.length === available.length ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                              <Building className="w-3 h-3 text-purple-600" />
                              All Firms ({userFirms.length})
                            </span>
                          ) : userFirms.length === 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              No Firms Assigned
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1 max-w-xs">
                              {userFirms.slice(0, 2).map((f) => (
                                <span
                                  key={f.id}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200"
                                  title={f.gstin ? `GSTIN: ${f.gstin}` : f.name}
                                >
                                  <Building className="w-2.5 h-2.5 text-blue-500" />
                                  <span className="truncate max-w-[90px]">{f.name}</span>
                                </span>
                              ))}
                              {userFirms.length > 2 && (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 cursor-help"
                                  title={userFirms.map((f) => f.name).join(', ')}
                                >
                                  +{userFirms.length - 2} more
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">{u.phone || '—'}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            u.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}>
                            {u.status || 'ACTIVE'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenAssignFirms(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-purple-100 text-slate-700 hover:text-purple-700 border border-slate-200 hover:border-purple-300 transition cursor-pointer"
                            title="Assign or modify firm access for this member"
                          >
                            <Building className="w-3.5 h-3.5 text-purple-600" />
                            Assign Firms
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-8 text-slate-400 text-xs">
              No additional users found for this organization.
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PLAN & SUBSCRIPTION */}
      {activeTab === 'subscription' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4 mb-6">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                  {subscription?.planCode || 'ACTIVE TIER'}
                </span>
                <h3 className="text-xl font-black text-slate-900 mt-2">
                  {subscription?.planName || 'Enterprise Plan'} (v{subscription?.planVersion || subscription?.version || 1})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Billing Cycle: <strong className="text-slate-800">{subscription?.billingCycle || 'YEARLY'}</strong>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExtendModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-bold text-white bg-[#753C8D] hover:bg-[#602e75] rounded-xl shadow-xs transition cursor-pointer"
                >
                  Extend Validity
                </button>
                <Link
                  to="/super-admin/plans"
                  className="px-3 py-1.5 text-xs font-bold text-[#753C8D] bg-purple-50 hover:bg-purple-100 rounded-xl border border-purple-200 transition cursor-pointer"
                >
                  Upgrade / Change Plan
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[11px] font-bold text-slate-400 uppercase">Firms</div>
                <div className="text-2xl font-black text-slate-900 mt-1">Unlimited</div>
                <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200/60 inline-block mt-1">
                  No firm limit
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[11px] font-bold text-slate-400 uppercase">Effective Max Users</div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  Unlimited
                </div>
                <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200/60 inline-block mt-1">
                  No user limit
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[11px] font-bold text-slate-400 uppercase">Menu Access Lock</div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {org.menuLocked ? 'LOCKED' : 'UNLOCKED'}
                </div>
                <span className="text-[10px] text-slate-400">
                  {org.menuLocked ? 'Protected from plan updates' : 'Syncs with plan version'}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[11px] font-bold text-slate-400 uppercase">Valid Until</div>
                <div className="text-lg font-mono font-black text-slate-900 mt-1">
                  {org.validUntil || 'Unlimited'}
                </div>
                <span className="text-[10px] text-emerald-600 font-bold">
                  Status: {org.status}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PAYMENTS */}
      {activeTab === 'payments' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 mb-4">Payment History ({orgPayments.length})</h3>
          {orgPayments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Transaction</th>
                    <th className="py-2.5 px-3">Cycle & Source</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orgPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                        {p.gatewayOrderId || p.id?.substring(0, 8)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {p.billingCycle} • <span className="font-mono">{p.source}</span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">₹{p.amount}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            p.status === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                        {p.paidAt ? new Date(p.paidAt).toLocaleDateString() : new Date(p.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-6 text-center">No platform payments recorded for this organization.</p>
          )}
        </div>
      )}

      {/* Reset Link Modal */}
      {resetLinkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-purple-600">
              <RefreshCw className="w-6 h-6" />
              <h3 className="text-lg font-bold text-slate-900">Admin Setup Link Generated</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Share this link securely with the administrator. It allows them to set up their password and log in:
            </p>
            <div className="flex items-center gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs text-purple-700 break-all select-all">
              <span className="flex-1">{resetLinkModal}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(resetLinkModal);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2000);
                }}
                className="p-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 shrink-0"
              >
                {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setResetLinkModal(null)}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-slate-900 text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suspend Modal */}
      {suspendModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSuspend} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Suspend Organization</h3>
            <p className="text-xs text-slate-600">
              Users and Admins of this organization will receive a 403 error explaining the suspension and cannot perform transactions.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Suspension Reason *</label>
              <textarea
                required
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="e.g. Non-payment, violation of terms, request by client"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSuspendModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-amber-600 hover:bg-amber-700 text-white"
              >
                Confirm Suspension
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Extend Validity Modal */}
      {extendModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleExtendValidity} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Extend Organization Validity</h3>
            <p className="text-xs text-slate-600">
              Set a new expiration date for this organization. Leave blank for unlimited access.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Valid Until (YYYY-MM-DD)</label>
              <input
                type="date"
                value={newValidDate}
                onChange={(e) => setNewValidDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExtendModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white"
              >
                Save Date
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Limits Modal */}
      {editLimitsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleUpdateLimits} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Edit Organization Space</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Organization Name *</label>
              <input
                type="text"
                required
                value={editForm.orgName}
                onChange={(e) => setEditForm({ ...editForm, orgName: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600"
              />
            </div>

            <div className="bg-purple-50/60 border border-purple-200/70 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-purple-900">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#753C8D]" />
                  <span>Plan-Governed Quotas</span>
                </span>
                <span className="text-[10px] uppercase px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full font-extrabold border border-purple-200">
                  Active Plan
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white p-2.5 rounded-lg border border-purple-100">
                  <span className="text-slate-500 text-[10px] font-bold uppercase block">Firms</span>
                  <span className="text-base font-black text-slate-900">Unlimited</span>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-purple-100">
                  <span className="text-slate-500 text-[10px] font-bold uppercase block">Users</span>
                  <span className="text-base font-black text-slate-900">Unlimited</span>
                </div>
              </div>
              <p className="text-[11px] text-purple-800 font-medium leading-relaxed">
                Firm, user, and admin creation is unlimited across all organizations.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditLimitsOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
              >
                {actionLoading ? 'Saving...' : 'Save Space'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Org Modal */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleDeleteOrg} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-lg font-bold text-slate-900">Soft Delete Organization</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              This action will mark the organization, its users, and firms as DELETED and immediately block all access.
            </p>
            {deleteError && (
              <div className="p-3 text-xs bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">
                {deleteError}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Type <span className="font-bold text-rose-600">{org.orgName}</span> to confirm:
              </label>
              <input
                type="text"
                required
                value={deleteConfirmName}
                onChange={(e) => setDeleteConfirmName(e.target.value)}
                placeholder={org.orgName}
                className="w-full px-3 py-2 text-xs border border-rose-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Super Admin Password (Step-up Verification):
              </label>
              <input
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter your password to authorize delete"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteModalOpen(false);
                  setDeleteConfirmName('');
                  setDeletePassword('');
                  setDeleteError(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading || deleteConfirmName !== org.orgName || !deletePassword}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white flex items-center gap-1.5"
              >
                {actionLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                Delete Organization
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Export Data Modal */}
      {exportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 text-[#753C8D]">
                <Download className="w-6 h-6" />
                <h3 className="text-lg font-bold text-slate-900">Export Organization Data</h3>
              </div>
              <button
                onClick={() => {
                  setExportModalOpen(false);
                  setExportJob(null);
                  setExportError(null);
                  setExportPassword('');
                }}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {exportError && (
              <div className="p-3 text-xs bg-red-50 border border-red-200 text-red-700 rounded-lg">
                {exportError}
              </div>
            )}

            {!exportJob ? (
              <form onSubmit={handleStartExport} className="space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Exporting <strong>{org.orgName}</strong> generates a secure ZIP file containing CSVs for parties, items, sales, purchases, payments, expenses, ledger entries, firms, and users (credentials excluded).
                </p>
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 flex items-start gap-2">
                  <Shield className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>Super Admin step-up authentication required to authorize full data export.</span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Super Admin Password
                  </label>
                  <input
                    type="password"
                    required
                    value={exportPassword}
                    onChange={(e) => setExportPassword(e.target.value)}
                    placeholder="Enter your password to confirm"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#753C8D]"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setExportModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={exportStepUpLoading || !exportPassword}
                    className="px-4 py-2 text-xs font-bold rounded-lg bg-[#753C8D] hover:bg-[#602e75] disabled:bg-slate-300 text-white flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                  >
                    {exportStepUpLoading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Verifying...
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" /> Start Export
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="text-xs text-slate-600">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold">Export Job Status:</span>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      exportJob.status === 'DONE'
                        ? 'bg-emerald-100 text-emerald-800'
                        : exportJob.status === 'FAILED'
                        ? 'bg-red-100 text-red-800'
                        : exportJob.status === 'CANCELLED'
                        ? 'bg-slate-200 text-slate-800'
                        : exportJob.status === 'CANCELLATION_REQUESTED'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-blue-100 text-blue-800 animate-pulse'
                    }`}>
                      {exportJob.status}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2.5 my-2 overflow-hidden">
                    <div
                      className={`h-2.5 rounded-full transition-all duration-300 ${
                        exportJob.status === 'DONE'
                          ? 'bg-emerald-500'
                          : exportJob.status === 'FAILED'
                          ? 'bg-red-500'
                          : exportJob.status === 'CANCELLED'
                          ? 'bg-slate-400'
                          : exportJob.status === 'CANCELLATION_REQUESTED'
                          ? 'bg-amber-500'
                          : 'bg-[#753C8D]'
                      }`}
                      style={{ width: `${Math.max(exportJob.progress || 0, exportJob.status === 'DONE' ? 100 : 10)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {exportJob.status === 'QUEUED' && 'Export job queued in background...'}
                    {(exportJob.status === 'RUNNING' || exportJob.status === 'PROCESSING') && `Streaming records into encrypted ZIP (${exportJob.progress || 0}%)...`}
                    {exportJob.status === 'CANCELLATION_REQUESTED' && 'Cancellation requested. Safely purging temporary archives...'}
                    {exportJob.status === 'CANCELLED' && 'Export job cancelled. No partial files or residual archives remain.'}
                    {exportJob.status === 'DONE' && 'Export finished! Ready for download. Links remain valid for 7 days.'}
                    {exportJob.status === 'FAILED' && 'Export failed. Check system logs for details.'}
                  </p>
                </div>

                {/* Cancel Action while running */}
                {(exportJob.status === 'QUEUED' || exportJob.status === 'RUNNING' || exportJob.status === 'PROCESSING') && (
                  <button
                    type="button"
                    onClick={handleCancelExport}
                    disabled={cancellingExport}
                    className="w-full py-2 px-3 text-xs font-bold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                  >
                    {cancellingExport ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Cancelling Export...
                      </>
                    ) : (
                      <>
                        <X className="w-3.5 h-3.5" /> Cancel Ongoing Export
                      </>
                    )}
                  </button>
                )}

                {exportJob.status === 'DONE' && (
                  <button
                    type="button"
                    onClick={handleDownloadZip}
                    disabled={downloadingZip}
                    className="w-full py-2.5 px-4 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-2 shadow-sm transition-colors"
                  >
                    {downloadingZip ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" /> Downloading...
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" /> Download Export ZIP
                      </>
                    )}
                  </button>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setExportModalOpen(false);
                      setExportJob(null);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE USER MODAL */}
      {createUserOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            {createUserResult ? (
              <div className="space-y-4">
                <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6" />
                </div>
                <div className="text-center">
                  <h3 className="text-base font-bold text-slate-900">
                    {createUserResult.accountType === 'ADMIN' ? 'Admin Created Successfully' : 'User Created Successfully'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    <b>{createUserResult.name}</b> ({createUserResult.accountType || 'USER'}) — <span className="font-mono">{createUserResult.email}</span>
                  </p>
                </div>
                {createUserResult.setupLink && (
                  <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-xs">
                    <div className="font-semibold text-purple-900 mb-1">Invitation Setup Link:</div>
                    <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-purple-100 text-[11px] font-mono break-all">
                      <span>{window.location.origin}{createUserResult.setupLink}</span>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText(`${window.location.origin}${createUserResult.setupLink}`)}
                        className="ml-auto text-purple-600 hover:text-purple-800 flex-shrink-0 cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCreateUserOpen(false);
                    setCreateUserResult(null);
                    loadData();
                    if (onUpdate) onUpdate();
                  }}
                  className="w-full py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl text-xs cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateUser} className="space-y-4">
                <h3 className="text-base font-bold text-slate-900 border-b pb-2">Add Member to Organization</h3>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Account Role *</label>
                  <select
                    value={createUserForm.accountType || 'USER'}
                    onChange={(e) => setCreateUserForm({ ...createUserForm, accountType: e.target.value })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500 bg-white"
                  >
                    <option value="USER">Staff / Regular User</option>
                    <option value="ADMIN">Organization Administrator (Admin)</option>
                  </select>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {createUserForm.accountType === 'ADMIN'
                      ? 'Admins have full administrative rights over this organization and its firms.'
                      : 'Staff users access features based on assigned menu permissions.'}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={createUserForm.name}
                    onChange={(e) => setCreateUserForm({ ...createUserForm, name: e.target.value })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                    placeholder="e.g. Ravi Kumar"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={createUserForm.email}
                    onChange={(e) => setCreateUserForm({ ...createUserForm, email: e.target.value })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                    placeholder="ravi@example.com"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Phone (optional)</label>
                    <span className="text-[10px] text-slate-400">10 digits (or +91...)</span>
                  </div>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={createUserForm.phone}
                    maxLength={getPhoneMaxLength(createUserForm.phone)}
                    onChange={(e) => setCreateUserForm({ ...createUserForm, phone: formatPhoneInput(e.target.value) })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                    placeholder="e.g. 9876543210 or +919876543210"
                  />
                </div>

                {/* Firm Selection for new user/admin */}
                {(org?.firms || []).length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700">Assign Permitted Firms</label>
                      <div className="flex items-center gap-2 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setCreateUserForm(f => ({ ...f, firmIds: (org?.firms || []).map(x => x.id) }))}
                          className="text-purple-600 hover:text-purple-800 font-semibold cursor-pointer"
                        >
                          Select All
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setCreateUserForm(f => ({ ...f, firmIds: [] }))}
                          className="text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
                        >
                          Clear All
                        </button>
                      </div>
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2 bg-slate-50">
                      {(org?.firms || []).map((f) => {
                        const checked = (createUserForm.firmIds || []).includes(f.id);
                        return (
                          <label key={f.id} className="flex items-center justify-between p-1.5 rounded-lg border bg-white text-xs cursor-pointer hover:bg-slate-50">
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setCreateUserForm((prev) => {
                                    const current = prev.firmIds || [];
                                    const updated = current.includes(f.id)
                                      ? current.filter((id) => id !== f.id)
                                      : [...current, f.id];
                                    return { ...prev, firmIds: updated };
                                  });
                                }}
                                className="w-3.5 h-3.5 text-purple-600 rounded border-slate-300 focus:ring-purple-500"
                              />
                              <span className="font-semibold text-slate-800">{f.name}</span>
                            </div>
                            {f.gstin && <span className="text-[10px] text-slate-500 font-mono">{f.gstin}</span>}
                          </label>
                        );
                      })}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">
                      {createUserForm.accountType === 'ADMIN'
                        ? 'Admins default to all organization firms unless specific firms are checked.'
                        : 'Select which firm(s) this staff user is authorized to manage.'}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setCreateUserOpen(false)}
                    className="px-4 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createUserLoading}
                    className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    {createUserLoading ? 'Creating...' : (createUserForm.accountType === 'ADMIN' ? 'Create Admin' : 'Create User')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ASSIGN FIRMS MODAL */}
      {assignFirmsModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center">
                  <Building className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Assign Firms</h3>
                  <p className="text-xs text-slate-500">
                    Configure firm access permissions for <b>{assignFirmsModalUser.name}</b>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssignFirmsModalUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-slate-800">{assignFirmsModalUser.name}</div>
                <div className="text-slate-500 font-mono text-[11px]">{assignFirmsModalUser.email}</div>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                assignFirmsModalUser.accountType === 'ADMIN' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
              }`}>
                {assignFirmsModalUser.accountType || 'USER'}
              </span>
            </div>

            {assignFirmsSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600" />
                {assignFirmsSuccess}
              </div>
            )}

            {assignFirmsError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                {assignFirmsError}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-slate-700">
                  Select Permitted Firms ({selectedFirmIds.size} of {(org?.firms || []).length} selected)
                </label>
                {(org?.firms || []).length > 0 && (
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={selectAllFirms}
                      className="text-purple-600 hover:text-purple-800 font-semibold cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={clearAllFirms}
                      className="text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                )}
              </div>

              {(org?.firms || []).length === 0 ? (
                <div className="text-center py-8 px-4 rounded-xl border border-dashed border-slate-200 bg-slate-50">
                  <Building className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-600">No firms exist in this organization</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Create a firm first under the Firms tab before assigning access.</p>
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-2 border border-slate-200 rounded-xl p-2 bg-slate-50/50">
                  {(org?.firms || []).map((firm) => {
                    const isChecked = selectedFirmIds.has(String(firm.id));
                    return (
                      <label
                        key={firm.id}
                        className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                          isChecked
                            ? 'bg-purple-50/70 border-purple-300 shadow-xs'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleFirmSelection(firm.id)}
                            className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500 cursor-pointer"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{firm.name}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 font-mono">
                              {firm.gstin ? <span>GSTIN: {firm.gstin}</span> : null}
                              {firm.stateCode ? <span>State: {firm.stateCode}</span> : null}
                            </div>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          firm.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {firm.status || 'ACTIVE'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="text-[11px] text-slate-500 bg-purple-50/50 p-2.5 rounded-xl border border-purple-100">
              💡 <b>Data Security Note:</b> When logging into this organization, this member will only see parties, invoices, ledger entries, and inventory items that belong to the checked firms.
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setAssignFirmsModalUser(null)}
                disabled={assignFirmsLoading}
                className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveFirmAssignment}
                disabled={assignFirmsLoading || (org?.firms || []).length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#753C8D] hover:bg-[#602e75] disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                {assignFirmsLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Firm Access
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE FIRM MODAL */}
      {createFirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
            <form onSubmit={handleCreateFirm} className="space-y-4">
              <h3 className="text-base font-bold text-slate-900 border-b pb-2">Create New Firm</h3>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Firm Name *</label>
                <input
                  type="text"
                  required
                  value={createFirmForm.name}
                  onChange={(e) => setCreateFirmForm({ ...createFirmForm, name: e.target.value })}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                  placeholder="e.g. Acme Trading Co."
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">GSTIN</label>
                    <span className="text-[10px] text-slate-400">15 characters</span>
                  </div>
                  <input
                    type="text"
                    value={createFirmForm.gstin}
                    maxLength={GSTIN_MAX_LENGTH}
                    onChange={(e) => handleCreateFirmGstinChange(e.target.value)}
                    className={`w-full px-3 py-1.5 border rounded-xl text-xs font-mono uppercase outline-none focus:ring-purple-500 focus:border-purple-500 ${
                      createFirmForm.gstin && !isValidGstin(createFirmForm.gstin)
                        ? 'border-amber-400 bg-amber-50/20 text-slate-900'
                        : 'border-slate-300 text-slate-800'
                    }`}
                    placeholder="27AAAAA0000A1Z5"
                  />
                  {createFirmForm.gstin && !isValidGstin(createFirmForm.gstin) && (
                    <span className="text-[10px] text-amber-600 mt-1 block font-normal">
                      {createFirmForm.gstin.length < GSTIN_MAX_LENGTH
                        ? `GSTIN must be 15 characters (${createFirmForm.gstin.length}/${GSTIN_MAX_LENGTH})`
                        : 'Invalid GSTIN pattern (e.g. 27AAAAA0000A1Z5)'}
                    </span>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State Code</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={createFirmForm.stateCode}
                    onChange={(e) => setCreateFirmForm({ ...createFirmForm, stateCode: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500 font-mono"
                    placeholder="27"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Address</label>
                <input
                  type="text"
                  value={createFirmForm.address}
                  onChange={(e) => setCreateFirmForm({ ...createFirmForm, address: e.target.value })}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                  placeholder="123 Main Street, City"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Phone</label>
                    <span className="text-[10px] text-slate-400">10 digits (or +91...)</span>
                  </div>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={createFirmForm.phone}
                    maxLength={getPhoneMaxLength(createFirmForm.phone)}
                    onChange={(e) => setCreateFirmForm({ ...createFirmForm, phone: formatPhoneInput(e.target.value) })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                    placeholder="e.g. 9876543210 or +919876543210"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Email</label>
                  <input
                    type="email"
                    value={createFirmForm.email}
                    onChange={(e) => setCreateFirmForm({ ...createFirmForm, email: e.target.value })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                    placeholder="firm@example.com"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setCreateFirmOpen(false)}
                  className="px-4 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createFirmLoading}
                  className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {createFirmLoading ? 'Creating...' : 'Create Firm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

