import {
  AlertTriangle,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit2,
  Eye,
  KeyRound,
  Plus,
  Search, Shield,
  Trash2,
  UserCheck,
  UserX,
  X
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import api from '../../../services/api';
import UserDetailsDrawer from './UserDetailsDrawer';
import UserDrawer from './UserDrawer';

const PAGE_SIZE = 25;
const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const fmtDateTime = (v) => (v ? new Date(v).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never');

/**
 * Users of the signed-in Admin's organization. The server returns only this Admin's users and firms, and
 * enforces every rule shown here (firm ownership, per-firm permissions, activation).
 */
export default function UsersTab({ organization, orgFirms = [] }) {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [firmFilter, setFirmFilter] = useState('');
  const [permissionCatalog, setPermissionCatalog] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [detailsUser, setDetailsUser] = useState(null);

  // Reset link modal state
  const [resetModalData, setResetModalData] = useState(null);
  const [copied, setCopied] = useState(false);

  // Action confirmations
  const [confirmAction, setConfirmAction] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(0);
  }, [debouncedSearch, statusFilter, firmFilter]);

  useEffect(() => {
    api.org.permissionCatalog.get().then((c) => setPermissionCatalog(Array.isArray(c) ? c : [])).catch(() => {});
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.org.users.list({ page, size: PAGE_SIZE, q: debouncedSearch, status: statusFilter, firmId: firmFilter || undefined });
      const rows = (res?.content || []).filter((u) => u.accountType !== 'SUPER_ADMIN' && u.status !== 'DELETED');
      setUsers(rows);
      setTotal(Number(res?.totalElements ?? rows.length));
      setDetailsUser((cur) => (cur ? rows.find((u) => u.id === cur.id) || cur : cur));
    } catch (err) {
      setLoadError(err?.message || 'Could not load users');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, firmFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    const onUpdated = () => fetchUsers();
    window.addEventListener('taxzilla:users-updated', onUpdated);
    return () => window.removeEventListener('taxzilla:users-updated', onUpdated);
  }, [fetchUsers]);

  const isUnlimitedUsers = organization?.maxUsers === -1 || organization?.maxUsers == null || organization?.maxUsers === 0;
  const maxUsers = organization?.maxUsers || 5;
  const isFiltered = Boolean(debouncedSearch.trim() || statusFilter !== 'ALL' || firmFilter);
  const currentCount = isFiltered ? null : total;
  const isQuotaReached = !isUnlimitedUsers && currentCount !== null && currentCount >= maxUsers;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleOpenCreate = () => {
    setSelectedUser(null);
    setIsDrawerOpen(true);
  };

  const handleOpenEdit = (user) => {
    setDetailsUser(null);
    setSelectedUser(user);
    setIsDrawerOpen(true);
  };

  const handleToggleSuspend = async (user) => {
    try {
      if (user.status === 'SUSPENDED') {
        await api.org.users.activate(user.id);
      } else {
        await api.org.users.suspend(user.id);
      }
      fetchUsers();
    } catch (err) {
      alert(err?.message || 'Failed to update user status');
    } finally {
      setConfirmAction(null);
    }
  };

  const handleResetAccess = async (user) => {
    try {
      const res = await api.org.users.resetAccess(user.id);
      if (res?.setupLink) {
        setResetModalData({
          user,
          link: window.location.origin + res.setupLink,
        });
      }
    } catch (err) {
      alert(err?.message || 'Failed to reset user access');
    }
  };

  const handleDelete = async (user) => {
    try {
      await api.org.users.delete(user.id);
      setDetailsUser(null);
      fetchUsers();
    } catch (err) {
      alert(err?.message || 'Failed to delete user');
    } finally {
      setConfirmAction(null);
    }
  };

  const handleCopyResetLink = () => {
    if (!resetModalData?.link) return;
    navigator.clipboard.writeText(resetModalData.link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const statusBadge = (status) => {
    const cls = status === 'SUSPENDED'
      ? 'bg-red-50 text-red-700 border border-red-200'
      : status === 'PENDING_SETUP'
      ? 'bg-amber-50 text-amber-700 border border-amber-200'
      : 'bg-[#85C041]/15 text-[#4a771e] border border-[#85C041]/30';
    const label = status === 'SUSPENDED' ? 'Inactive' : status === 'PENDING_SETUP' ? 'Pending setup' : 'Active';
    return <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${cls}`}>{label}</span>;
  };

  return (
    <div className="space-y-4">
      {/* Header controls & Quota */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-bold text-sm sm:text-base text-slate-800">Users</h2>
            {currentCount !== null && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#753C8D]/10 text-[#753C8D] border border-[#753C8D]/20">
                <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]" />
                <span>
                  {isUnlimitedUsers
                    ? `${currentCount} users · Unlimited`
                    : `${currentCount} of ${maxUsers} users used`}
                </span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Users you create belong to your Admin account. Assign firms and set what each user may do in every firm.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search name, email, phone..."
              aria-label="Search users"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] w-44 sm:w-56"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]"
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Inactive</option>
            <option value="PENDING_SETUP">Pending Setup</option>
          </select>

          <select
            value={firmFilter}
            onChange={(e) => setFirmFilter(e.target.value)}
            aria-label="Filter by firm"
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] max-w-[180px]"
          >
            <option value="">All Firms</option>
            {orgFirms.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>

          <button
            type="button"
            disabled={isQuotaReached}
            onClick={handleOpenCreate}
            title={isQuotaReached ? `User quota of ${maxUsers} reached. Contact Taxzilla to upgrade.` : ''}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl transition ${
              isQuotaReached
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                : 'bg-[#753C8D] hover:bg-[#612f75] text-white shadow-xs'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create User</span>
          </button>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Assigned Admin</th>
                <th className="px-4 py-3">Assigned Firms</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Last Login</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">Loading users...</td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-red-600" role="alert">
                    {loadError}{' '}
                    <button type="button" className="underline font-semibold" onClick={fetchUsers}>Retry</button>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    {isFiltered ? 'No users match these filters.' : 'No users yet. Create the first user to give your team access.'}
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isOrgAdmin = u.accountType === 'ADMIN';
                  const isSuspended = u.status === 'SUSPENDED';
                  const firms = u.firms || [];

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-800">{u.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{u.email}</div>
                        {u.phone && <div className="text-[10px] text-slate-400">{u.phone}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                          isOrgAdmin
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {isOrgAdmin && <Shield className="w-3 h-3 text-[#753C8D]" />}
                          {u.role || (isOrgAdmin ? 'Admin' : 'User')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px]">
                        {isOrgAdmin ? <span className="text-slate-400">—</span> : (u.assignedAdmin?.name || '—')}
                      </td>
                      <td className="px-4 py-3 max-w-[220px]">
                        {isOrgAdmin ? (
                          <span className="text-[11px] text-slate-500 italic">All organization firms</span>
                        ) : firms.length === 0 ? (
                          <span className="text-[11px] text-amber-700">None</span>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-700" title={firms.map((f) => f.firmName).join(', ')}>
                            {firms.slice(0, 2).map((f) => f.firmName).join(', ')}
                            {firms.length > 2 ? ` +${firms.length - 2}` : ''}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">{statusBadge(u.status)}</td>
                      <td className="px-4 py-3 text-[11px] whitespace-nowrap">{fmtDate(u.createdAt)}</td>
                      <td className="px-4 py-3 text-[11px] whitespace-nowrap">{fmtDateTime(u.lastLoginAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailsUser(u)}
                            title="View details & activity"
                            aria-label={`View ${u.name}`}
                            className="p-1.5 text-slate-500 hover:text-[#753C8D] hover:bg-[#753C8D]/10 rounded-lg transition"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {!isOrgAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(u)}
                                title="Edit user, firms & permissions"
                                aria-label={`Edit ${u.name}`}
                                className="p-1.5 text-slate-500 hover:text-[#753C8D] hover:bg-[#753C8D]/10 rounded-lg transition"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResetAccess(u)}
                                title="Reset password (new setup link)"
                                aria-label={`Reset password of ${u.name}`}
                                className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: 'suspend', user: u })}
                                title={isSuspended ? 'Activate account' : 'Deactivate account'}
                                aria-label={`${isSuspended ? 'Activate' : 'Deactivate'} ${u.name}`}
                                className={`p-1.5 rounded-lg transition ${
                                  isSuspended
                                    ? 'text-emerald-600 hover:bg-emerald-50'
                                    : 'text-amber-600 hover:bg-amber-50'
                                }`}
                              >
                                {isSuspended ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: 'delete', user: u })}
                                title="Delete user"
                                aria-label={`Delete ${u.name}`}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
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
        {total > PAGE_SIZE && (
          <div className="flex items-center justify-between px-4 py-2 border-t border-slate-100 text-[11px] text-slate-500">
            <span>Page {page + 1} of {pageCount} · {total} users</span>
            <div className="flex items-center gap-1">
              <button type="button" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} aria-label="Previous page" className="p-1 rounded-lg hover:bg-slate-100 disabled:opacity-40">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((p) => p + 1)} aria-label="Next page" className="p-1 rounded-lg hover:bg-slate-100 disabled:opacity-40">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit / Create Drawer */}
      <UserDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        user={selectedUser}
        orgFirms={orgFirms}
        permissionCatalog={permissionCatalog}
        onSuccess={fetchUsers}
      />

      <UserDetailsDrawer
        isOpen={Boolean(detailsUser)}
        user={detailsUser}
        onClose={() => setDetailsUser(null)}
        onEdit={handleOpenEdit}
        onResetPassword={handleResetAccess}
        onToggleStatus={(u) => setConfirmAction({ type: 'suspend', user: u })}
      />

      {/* Reset Link Modal */}
      {resetModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="font-bold text-sm text-slate-800">Fresh Access Link Generated</h3>
              <button
                type="button"
                onClick={() => setResetModalData(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                A new one-time password setup link has been created for <strong>{resetModalData.user.email}</strong>. Share it with them to set up a new password:
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={resetModalData.link}
                  className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono text-slate-700 select-all"
                />
                <button
                  type="button"
                  onClick={handleCopyResetLink}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#753C8D] hover:bg-[#612f75] rounded-xl transition shadow-xs"
                >
                  {copied ? <CheckCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>
            <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setResetModalData(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm overflow-hidden p-6 text-center space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-slate-800">
                {confirmAction.type === 'suspend'
                  ? confirmAction.user.status === 'SUSPENDED'
                    ? 'Activate User Account?'
                    : 'Deactivate User Account?'
                  : 'Delete User Account?'}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                {confirmAction.type === 'suspend'
                  ? (confirmAction.user.status === 'SUSPENDED'
                      ? `${confirmAction.user.name} will be able to sign in again.`
                      : `${confirmAction.user.name} is signed out everywhere and cannot sign in until activated.`)
                  : `Are you sure you want to delete ${confirmAction.user.name}? This will revoke their access.`}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction.type === 'suspend') {
                    handleToggleSuspend(confirmAction.user);
                  } else {
                    handleDelete(confirmAction.user);
                  }
                }}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-xl transition shadow-xs ${
                  confirmAction.type === 'delete' ? 'bg-red-600 hover:bg-red-700' : 'bg-[#753C8D] hover:bg-[#612f75]'
                }`}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

