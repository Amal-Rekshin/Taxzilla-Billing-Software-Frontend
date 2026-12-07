import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRightLeft,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import api, { authStore } from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

const RANK_LABELS = {
  DEVELOPER: { rank: 1, title: 'Developer Portal', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  OWNER: { rank: 2, title: 'Owner Panel (Super Super Admin)', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  SUPER_ADMIN: { rank: 3, title: 'Super Admin Console', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  ADMIN: { rank: 4, title: 'Organization Admin', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  USER: { rank: 5, title: 'User', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export default function RoleHierarchyGovernanceView() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('accounts'); // 'accounts' | 'audit'
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);

  // Create subordinate modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', email: '', phone: '', orgName: '', password: '' });
  const [createdResult, setCreatedResult] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Action modal (Suspend / Activate / Reset Password / Delete / Reassign / View-As)
  const [actionModal, setActionModal] = useState(null); // { type, target }
  const [reason, setReason] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [newSuperAdminId, setNewSuperAdminId] = useState('');
  const [actionError, setActionError] = useState(null);
  const [resetLinkResult, setResetLinkResult] = useState(null);

  // Audit log filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActorType, setAuditActorType] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setCreateOpen(false);
        setActionModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const { data: capabilities, isLoading: capLoading } = useQuery({
    queryKey: ['hierarchy', 'capabilities'],
    queryFn: () => api.hierarchy.capabilities(),
  });

  const { data: accountsPage, isLoading: accountsLoading, refetch: refetchAccounts } = useQuery({
    queryKey: ['hierarchy', 'accounts', roleFilter, statusFilter, search, page],
    queryFn: () =>
      api.hierarchy.accounts.list({
        accountType: roleFilter || undefined,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
        page,
        size: 25,
      }),
    enabled: activeTab === 'accounts',
  });

  // Super Admins list for OWNER's Admin Reassignment dropdown
  const { data: superAdminsPage } = useQuery({
    queryKey: ['hierarchy', 'superAdminsForReassign'],
    queryFn: () => api.hierarchy.accounts.list({ accountType: 'SUPER_ADMIN', status: 'ACTIVE', size: 100 }),
    enabled: Boolean(capabilities?.canReassignAdmins),
  });

  const { data: auditData, isLoading: auditLoading, refetch: refetchAudit } = useQuery({
    queryKey: ['hierarchy', 'auditLogs', auditSearch, auditActorType],
    queryFn: () =>
      api.hierarchy.auditLogs.list({
        q: auditSearch.trim() || undefined,
        actorType: auditActorType || undefined,
        limit: 50,
      }),
    enabled: activeTab === 'audit',
  });

  const createMutation = useMutation({
    mutationFn: (payload) => api.hierarchy.accounts.create(payload),
    onSuccess: (res) => {
      setCreatedResult(res);
      queryClient.invalidateQueries({ queryKey: ['hierarchy', 'accounts'] });
    },
    onError: (err) => {
      setActionError(err?.message || 'Failed to create account');
    },
  });

  const runSteppedUpAction = async (e) => {
    e.preventDefault();
    if (!actionModal) return;
    setActionError(null);

    try {
      const stepUpRes = await api.auth.stepUp({ password: stepUpPassword });
      const stepUpToken = stepUpRes?.stepUpToken || stepUpRes?.token;
      if (!stepUpToken) {
        throw new Error('Step-up verification failed');
      }

      const { type, target } = actionModal;
      if (type === 'suspend') {
        await api.hierarchy.accounts.suspend(target.id, reason.trim(), stepUpToken);
      } else if (type === 'activate') {
        await api.hierarchy.accounts.activate(target.id, reason.trim() || 'Reactivated', stepUpToken);
      } else if (type === 'reset') {
        const res = await api.hierarchy.accounts.resetPassword(target.id, reason.trim() || 'Password reset', stepUpToken);
        setResetLinkResult(res?.setupLink || '');
        queryClient.invalidateQueries({ queryKey: ['hierarchy', 'accounts'] });
        return;
      } else if (type === 'delete') {
        await api.hierarchy.accounts.remove(target.id, reason.trim(), stepUpToken);
      } else if (type === 'reassign') {
        await api.hierarchy.admins.reassign(target.id, { newSuperAdminId, reason: reason.trim() }, stepUpToken);
      } else if (type === 'viewAs') {
        await api.hierarchy.viewAs.start({ targetUserId: target.id, reason: reason.trim() }, stepUpToken);
        queryClient.invalidateQueries({ queryKey: ['hierarchy', 'viewAsActive'] });
      }

      setActionModal(null);
      setReason('');
      setStepUpPassword('');
      setNewSuperAdminId('');
      queryClient.invalidateQueries({ queryKey: ['hierarchy', 'accounts'] });
      queryClient.invalidateQueries({ queryKey: ['hierarchy', 'auditLogs'] });
    } catch (err) {
      setActionError(err?.message || 'Action failed');
    }
  };

  const openActionModal = (type, target) => {
    setActionModal({ type, target });
    setReason('');
    setStepUpPassword('');
    setNewSuperAdminId('');
    setActionError(null);
    setResetLinkResult(null);
  };

  const callerType = capabilities?.accountType || authStore.getAccountType?.() || 'SUPER_ADMIN';
  const callerMeta = RANK_LABELS[callerType] || RANK_LABELS.SUPER_ADMIN;
  const accounts = accountsPage?.content || [];
  const auditLogs = auditData?.items || [];
  const superAdmins = superAdminsPage?.content || [];

  return (
    <div className="flex-1 flex flex-col gap-4 min-h-0">
      {/* Header Banner */}
      <PageSectionHeader
        icon={ShieldCheck}
        title={callerMeta.title}
        badge={
          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${callerMeta.badge}`}>
            Level {callerMeta.rank} · {callerType}
          </span>
        }
        description={capabilities?.directSubordinate
          ? `You can create ${capabilities.directSubordinate} accounts and manage accounts strictly below your rank.`
          : 'Account governance and upward audit oversight.'}
        tabs={[
          { id: 'accounts', label: 'Accounts', icon: Users },
          { id: 'audit', label: 'Upward Audit Logs', icon: FileText },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        tabsLabel="Hierarchy sections"
        actions={capabilities?.directSubordinate ? (
            <button
              type="button"
              onClick={() => {
                setCreatedResult(null);
                setActionError(null);
                setCreateForm({ name: '', email: '', phone: '', orgName: '', password: '' });
                setCreateOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
            >
              <UserPlus className="w-4 h-4" />
              Create {capabilities.directSubordinate}
            </button>
        ) : null}
      >
        {capabilities?.permissionCodes?.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {capabilities.permissionCodes.map((code) => (
              <span
                key={code}
                className="text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200"
              >
                {code}
              </span>
            ))}
          </div>
        )}
      </PageSectionHeader>

      {capabilities?.readOnlyOrgView && (
        <div className="bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl px-4 py-2.5 text-xs font-medium flex items-center gap-2">
          <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>
            <strong>Developer Technical Mode:</strong> You can create and manage Level 2 <code>OWNER</code> accounts.
            All lower-tier organization accounts and business data are strictly read-only.
          </span>
        </div>
      )}

      {/* Accounts Tab */}
      {activeTab === 'accounts' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <label htmlFor="hierarchy-search" className="sr-only">Search accounts</label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="hierarchy-search"
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Search by name or email..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label htmlFor="hierarchy-role-filter" className="sr-only">Filter by role</label>
              <select
                id="hierarchy-role-filter"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(0);
                }}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="">All Visible Roles</option>
                <option value="OWNER">OWNER</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="ADMIN">ADMIN</option>
                <option value="USER">USER</option>
              </select>
            </div>

            <div>
              <label htmlFor="hierarchy-status-filter" className="sr-only">Filter by status</label>
              <select
                id="hierarchy-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(0);
                }}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="PENDING_SETUP">PENDING_SETUP</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => refetchAccounts()}
              aria-label="Refresh accounts"
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-3 px-4">Account</th>
                  <th className="py-3 px-4">Role / Rank</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Organization</th>
                  <th className="py-3 px-4">Created By</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accountsLoading || capLoading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      Loading role hierarchy...
                    </td>
                  </tr>
                ) : accounts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No accounts match the current filters.
                    </td>
                  </tr>
                ) : (
                  accounts.map((acc) => {
                    const meta = RANK_LABELS[acc.accountType] || RANK_LABELS.USER;
                    return (
                      <tr key={acc.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{acc.name}</div>
                          <div className="text-[11px] text-slate-500">{acc.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta.badge}`}>
                            L{acc.rank} · {acc.accountType}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              acc.status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700'
                                : acc.status === 'SUSPENDED'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {acc.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{acc.organizationName || '—'}</td>
                        <td className="py-3 px-4 text-slate-600">{acc.createdByName || 'System'}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {acc.canViewAs && (
                              <button
                                type="button"
                                onClick={() => openActionModal('viewAs', acc)}
                                className="px-2 py-1 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="View business data as this user (requires reason & step-up)"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                View as
                              </button>
                            )}
                            {capabilities?.canReassignAdmins && acc.accountType === 'ADMIN' && (
                              <button
                                type="button"
                                onClick={() => openActionModal('reassign', acc)}
                                className="px-2 py-1 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                Reassign
                              </button>
                            )}
                            {acc.canManage ? (
                              <>
                                {acc.status === 'SUSPENDED' ? (
                                  <button
                                    type="button"
                                    onClick={() => openActionModal('activate', acc)}
                                    className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Activate
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openActionModal('suspend', acc)}
                                    className="px-2 py-1 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    Suspend
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openActionModal('reset', acc)}
                                  className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  Reset
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openActionModal('delete', acc)}
                                  className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Delete
                                </button>
                              </>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">Read-only</span>
                            )}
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
      )}

      {/* Upward Audit Logs Tab */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <label htmlFor="audit-search" className="sr-only">Search audit logs</label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="audit-search"
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search action, actor email, or summary..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label htmlFor="audit-actor-filter" className="sr-only">Filter by actor role</label>
              <select
                id="audit-actor-filter"
                value={auditActorType}
                onChange={(e) => setAuditActorType(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="">All Permitted Actor Roles</option>
                {(callerType === 'DEVELOPER' || callerType === 'OWNER') && <option value="DEVELOPER">DEVELOPER</option>}
                {(callerType === 'DEVELOPER' || callerType === 'OWNER') && <option value="OWNER">OWNER</option>}
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="ADMIN">ADMIN</option>
                <option value="USER">USER</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => refetchAudit()}
              aria-label="Refresh audit logs"
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Actor & Role</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Summary / Reason</th>
                  <th className="py-3 px-4">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLoading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">Loading audit logs...</td>
                  </tr>
                ) : auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">No audit entries found.</td>
                  </tr>
                ) : (
                  auditLogs.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {entry.occurredAt ? new Date(entry.occurredAt).toLocaleString() : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{entry.actorEmail || 'System'}</div>
                        <div className="text-[10px] font-bold text-purple-700">{entry.actorType}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] font-semibold text-slate-800">{entry.action}</td>
                      <td className="py-3 px-4 text-slate-700">{entry.summary}</td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500">{entry.ip || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Subordinate Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-subordinate-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="create-subordinate-title" className="text-base font-black text-slate-900">
                Create {capabilities?.directSubordinate} Account
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdResult ? (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                  Account created successfully!
                </div>
                {createdResult.setupLink && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-600">Setup Link</div>
                    <div className="flex items-center gap-2">
                      <code className="text-[11px] text-slate-800 break-all flex-1">{createdResult.setupLink}</code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(createdResult.setupLink);
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 2000);
                        }}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 cursor-pointer"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="w-full py-2 rounded-xl bg-purple-600 text-white text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setActionError(null);
                  createMutation.mutate({
                    ...createForm,
                    accountType: capabilities?.directSubordinate,
                  });
                }}
                className="space-y-3"
              >
                {actionError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                    {actionError}
                  </div>
                )}
                <div>
                  <label htmlFor="create-name" className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                  <input
                    id="create-name"
                    type="text"
                    required
                    value={createForm.name}
                    onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label htmlFor="create-email" className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                  <input
                    id="create-email"
                    type="email"
                    required
                    value={createForm.email}
                    onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                {capabilities?.directSubordinate === 'ADMIN' && (
                  <div>
                    <label htmlFor="create-org" className="block text-xs font-bold text-slate-700 mb-1">Organization Name</label>
                    <input
                      id="create-org"
                      type="text"
                      required
                      value={createForm.orgName}
                      onChange={(e) => setCreateForm((p) => ({ ...p, orgName: e.target.value }))}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                )}
                {capabilities?.directSubordinate !== 'ADMIN' && (
                  <div>
                    <label htmlFor="create-password" className="block text-xs font-bold text-slate-700 mb-1">
                      Initial Password (optional — leave blank for setup link)
                    </label>
                    <input
                      id="create-password"
                      type="password"
                      value={createForm.password}
                      onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createMutation.isPending}
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {createMutation.isPending ? 'Creating...' : `Create ${capabilities?.directSubordinate}`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Step-Up Action Modal */}
      {actionModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="action-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="action-modal-title" className="text-base font-black text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                {actionModal.type === 'suspend' && 'Suspend Account'}
                {actionModal.type === 'activate' && 'Activate Account'}
                {actionModal.type === 'reset' && 'Reset Password'}
                {actionModal.type === 'delete' && 'Delete Account'}
                {actionModal.type === 'reassign' && 'Reassign Admin to Super Admin'}
                {actionModal.type === 'viewAs' && 'Start Audited View-As Session'}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setActionModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-200">
              Target: <strong>{actionModal.target.name}</strong> ({actionModal.target.email} · {actionModal.target.accountType})
            </div>

            {resetLinkResult ? (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                  Password reset link generated:
                </div>
                <code className="block p-2.5 rounded-xl bg-slate-100 text-[11px] break-all">{resetLinkResult}</code>
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="w-full py-2 rounded-xl bg-purple-600 text-white text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={runSteppedUpAction} className="space-y-3">
                {actionError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                    {actionError}
                  </div>
                )}

                {actionModal.type === 'reassign' && (
                  <div>
                    <label htmlFor="reassign-sa" className="block text-xs font-bold text-slate-700 mb-1">
                      Target Super Admin
                    </label>
                    <select
                      id="reassign-sa"
                      required
                      value={newSuperAdminId}
                      onChange={(e) => setNewSuperAdminId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                    >
                      <option value="">Select Super Admin...</option>
                      {superAdmins.map((sa) => (
                        <option key={sa.id} value={sa.id}>
                          {sa.name} ({sa.email})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="action-reason" className="block text-xs font-bold text-slate-700 mb-1">
                    Written Reason (logged in Audit Trail)
                  </label>
                  <textarea
                    id="action-reason"
                    required
                    minLength={actionModal.type === 'viewAs' ? 5 : 3}
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Explain why this action is being performed..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label htmlFor="step-up-password" className="block text-xs font-bold text-slate-700 mb-1">
                    Confirm Your Password (Step-Up Verification)
                  </label>
                  <input
                    id="step-up-password"
                    type="password"
                    required
                    value={stepUpPassword}
                    onChange={(e) => setStepUpPassword(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActionModal(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Confirm & Execute
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

