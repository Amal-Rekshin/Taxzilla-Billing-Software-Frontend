import {
  AlertCircle,
  ArrowRight,
  Building,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit2,
  Eye,
  Filter,
  Mail,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function GlobalUsersView() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [accountType, setAccountType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  // Selected user for Slide-Over Drawer
  const [selectedUser, setSelectedUser] = useState(null);
  const [copiedId, setCopiedId] = useState(false);

  // Update Last Login State
  const [updatingLogin, setUpdatingLogin] = useState(false);
  const [showLoginPicker, setShowLoginPicker] = useState(false);
  const [customLoginInput, setCustomLoginInput] = useState('');
  const [loginUpdateSuccess, setLoginUpdateSuccess] = useState(false);

  const handleUpdateLastLogin = async (timestamp) => {
    if (!selectedUser?.id) return;
    try {
      setUpdatingLogin(true);
      await api.super.users.updateLastLogin(selectedUser.id, timestamp);
      setSelectedUser((prev) => ({ ...prev, lastLoginAt: timestamp }));
      setUsers((prev) =>
        prev.map((u) => (u.id === selectedUser.id ? { ...u, lastLoginAt: timestamp } : u))
      );
      setShowLoginPicker(false);
      setLoginUpdateSuccess(true);
      setTimeout(() => setLoginUpdateSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to update last login:', err);
      alert('Failed to update last login: ' + (err?.message || 'Server error'));
    } finally {
      setUpdatingLogin(false);
    }
  };

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.super.users.list({
        search: search.trim() || undefined,
        accountType: accountType || undefined,
        page,
        size: 25,
      });

      let items = res?.content || [];
      if (statusFilter) {
        items = items.filter((u) => u.status === statusFilter);
      }

      setUsers(items);
      setTotalPages(res?.totalPages || 0);
      setTotalElements(res?.totalElements || 0);
    } catch (err) {
      console.error('Failed to load global users:', err);
      setError(err?.message || 'Failed to load global users directory');
    } finally {
      setLoading(false);
    }
  }, [search, accountType, statusFilter, page]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    const handleUsersUpdated = () => {
      loadUsers();
    };
    window.addEventListener('taxzilla:users-updated', handleUsersUpdated);
    return () => window.removeEventListener('taxzilla:users-updated', handleUsersUpdated);
  }, [loadUsers]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(0);
    loadUsers();
  };

  const handleClearSearch = () => {
    setSearch('');
    setPage(0);
  };

  const getInitials = (name, email) => {
    if (name && name.trim()) {
      const parts = name.trim().split(/\s+/);
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return name.slice(0, 2).toUpperCase();
    }
    if (email) return email.slice(0, 2).toUpperCase();
    return 'U';
  };

  const formatDate = (isoStr) => {
    if (!isoStr) return '—';
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return '—';
    }
  };

  const formatDateTime = (isoStr) => {
    if (!isoStr) return 'Never';
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'Never';
    }
  };

  const copyToClipboard = (text) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  // Metrics summary counts based on loaded data
  const adminCount = users.filter((u) => u.accountType === 'ADMIN').length;
  const userCount = users.filter((u) => u.accountType === 'USER').length;
  const superAdminCount = users.filter((u) => u.accountType === 'SUPER_ADMIN').length;
  const activeCount = users.filter((u) => !u.status || u.status === 'ACTIVE').length;

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full w-full gap-3 sm:gap-4 overflow-hidden relative">
      {/* Top Header Bar */}
      <PageSectionHeader
        icon={Users}
        title="Global User Directory"
        badge={<>
              <span className="text-[10px] sm:text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border flex items-center gap-1.5 bg-[#85C041]/15 text-[#548021] border-[#85C041]/30">
                <span className="w-2 h-2 rounded-full bg-[#85C041]" />
                <span>PLATFORM SCOPE</span>
              </span>
        </>}
        description="Complete cross-organization directory of Super Admins, Tenant Admins, and Space Users across all organizations."
        actions={<>
          <button
            type="button"
            onClick={loadUsers}
            className="p-2 sm:p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer shadow-2xs"
            title="Refresh user directory"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#753C8D]' : ''}`} />
          </button>
        </>}
        className="shrink-0"
      />

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Users</div>
          <div className="text-xl font-black text-slate-900 mt-0.5">{totalElements}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Platform registered</div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider">Tenant Admins</div>
          <div className="text-xl font-black text-blue-700 mt-0.5">{adminCount}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Organization owners</div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">Staff / Users</div>
          <div className="text-xl font-black text-emerald-700 mt-0.5">{userCount}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Assigned to firms</div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-purple-600 uppercase tracking-wider">Active Status</div>
          <div className="text-xl font-black text-purple-700 mt-0.5">{activeCount}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Operational accounts</div>
        </div>
      </div>

      {/* Filter and Search Bar Card */}
      <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3 shrink-0">
        <form onSubmit={handleSearchSubmit} className="flex-1 w-full flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email address, or phone number..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition text-slate-800 font-medium"
            />
            {search && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="submit"
            className="px-4 py-2 text-xs font-bold rounded-xl bg-purple-600 text-white hover:bg-purple-700 transition cursor-pointer shadow-xs shrink-0"
          >
            Search
          </button>
        </form>

        {/* Quick Filter Pills */}
        <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto scrollbar-none pb-0.5 shrink-0">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:inline" />
          {[
            { id: '', label: 'All Roles' },
            { id: 'SUPER_ADMIN', label: 'Super Admins' },
            { id: 'ADMIN', label: 'Tenant Admins' },
            { id: 'USER', label: 'Space Users' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setAccountType(tab.id);
                setPage(0);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                accountType === tab.id
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}

          {/* Status selector */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="PENDING_SETUP">Pending Setup</option>
          </select>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between shrink-0 animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadUsers}
            className="px-3 py-1 bg-white border border-rose-200 text-rose-800 rounded-lg hover:bg-rose-100 font-bold transition cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Directory Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex-1 min-h-0 flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-2">
            <div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-slate-500 font-medium">Loading user directory...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-2">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">No users found</h3>
            <p className="text-xs text-slate-400">Try adjusting your search terms or filters.</p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-auto scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 z-10 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px] shadow-2xs">
                <tr>
                  <th className="py-3 px-4 sm:px-6">User / Contact</th>
                  <th className="py-3 px-4">Account Type</th>
                  <th className="py-3 px-4">Organization Space</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Last Login</th>
                  <th className="py-3 px-4">Created Date</th>
                  <th className="py-3 px-4 text-right pr-6">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {users.map((u) => {
                  const isSuperAdmin = u.accountType === 'SUPER_ADMIN';
                  const isAdmin = u.accountType === 'ADMIN';

                  return (
                    <tr
                      key={u.id}
                      onClick={() => setSelectedUser(u)}
                      className="hover:bg-purple-50/40 transition-colors cursor-pointer group"
                    >
                      {/* User Profile Info */}
                      <td className="py-3 px-4 sm:px-6">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 border ${
                              isSuperAdmin
                                ? 'bg-purple-100 text-purple-800 border-purple-200'
                                : isAdmin
                                ? 'bg-blue-100 text-blue-800 border-blue-200'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {getInitials(u.name, u.email)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 group-hover:text-purple-700 transition-colors truncate">
                              {u.name || 'Unnamed User'}
                            </div>
                            <div className="text-[11px] text-slate-600 font-mono flex items-center gap-1 truncate">
                              <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{u.email}</span>
                            </div>
                            {u.phone ? (
                              <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1 mt-0.5">
                                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{u.phone}</span>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      {/* Account Type Badge */}
                      <td className="py-3 px-4">
                        {isSuperAdmin ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                            <Shield className="w-3 h-3 text-purple-600" />
                            <span>SUPER ADMIN</span>
                          </span>
                        ) : isAdmin ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            <Building className="w-3 h-3 text-blue-600" />
                            <span>ADMIN</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <UserCheck className="w-3 h-3 text-emerald-600" />
                            <span>USER</span>
                          </span>
                        )}
                      </td>

                      {/* Organization Space Column */}
                      <td className="py-3 px-4">
                        {u.organizationId ? (
                          <Link
                            to={`/super-admin/admins/${u.organizationId}`}
                            onClick={(e) => e.stopPropagation()}
                            className="group/org inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-purple-100 border border-slate-200 hover:border-purple-300 text-slate-800 hover:text-purple-800 transition"
                            title="Open Organization Console"
                          >
                            <Building className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                            <span className="font-bold text-xs truncate max-w-[150px]">
                              {u.orgName || `Tenant Space`}
                            </span>
                            {u.orgCode && (
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white text-purple-700 font-bold border border-purple-200">
                                {u.orgCode}
                              </span>
                            )}
                          </Link>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            <Shield className="w-3 h-3 text-purple-600 shrink-0" />
                            <span>Platform Wide</span>
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full font-bold border ${
                            u.status === 'SUSPENDED'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : u.status === 'PENDING_SETUP'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.status === 'SUSPENDED'
                                ? 'bg-rose-500'
                                : u.status === 'PENDING_SETUP'
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                          />
                          <span>{u.status || 'ACTIVE'}</span>
                        </span>
                      </td>

                      {/* Last Login */}
                      <td className="py-3 px-4 text-slate-600">
                        {u.lastLoginAt ? (
                          <div className="flex items-center gap-1.5 text-slate-700">
                            <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="font-medium">{formatDateTime(u.lastLoginAt)}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Never</span>
                        )}
                      </td>

                      {/* Created At */}
                      <td className="py-3 px-4 text-slate-600">
                        {u.createdAt ? (
                          <div className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                            <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{formatDate(u.createdAt)}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Action Button */}
                      <td className="py-3 px-4 text-right pr-6">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedUser(u);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Fixed Pagination Bar at Bottom */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 shrink-0 text-xs text-slate-600 font-medium">
          <span>
            Showing <b className="text-slate-900 font-bold">{users.length}</b> of <b className="text-slate-900 font-bold">{totalElements}</b> users (Page {page + 1} of {Math.max(1, totalPages)})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition cursor-pointer"
              title="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-bold text-slate-800 px-2">
              {page + 1} / {Math.max(1, totalPages)}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition cursor-pointer"
              title="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Slide-over User Profile Drawer */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end animate-in fade-in duration-200">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
            onClick={() => setSelectedUser(null)}
          />

          {/* Drawer Content */}
          <div className="relative w-full max-w-md bg-white shadow-2xl flex flex-col h-full border-l border-slate-200 z-10 animate-in slide-in-from-right duration-250">
            {/* Drawer Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm shrink-0 border ${
                    selectedUser.accountType === 'SUPER_ADMIN'
                      ? 'bg-purple-100 text-purple-800 border-purple-200'
                      : selectedUser.accountType === 'ADMIN'
                      ? 'bg-blue-100 text-blue-800 border-blue-200'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  }`}
                >
                  {getInitials(selectedUser.name, selectedUser.email)}
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    {selectedUser.name || 'Unnamed User'}
                  </h2>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-xs font-mono text-slate-500">
                      ID: {selectedUser.id ? selectedUser.id.substring(0, 8) : '—'}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(selectedUser.id)}
                      className="text-slate-400 hover:text-slate-600"
                      title="Copy User ID"
                    >
                      {copiedId ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 text-xs text-slate-700">
              {/* Account Status Badge Box */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                <span className="font-semibold text-slate-600">Account Status</span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full font-bold border ${
                    selectedUser.status === 'SUSPENDED'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : selectedUser.status === 'PENDING_SETUP'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      selectedUser.status === 'SUSPENDED'
                        ? 'bg-rose-500'
                        : selectedUser.status === 'PENDING_SETUP'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                  />
                  <span>{selectedUser.status || 'ACTIVE'}</span>
                </span>
              </div>

              {/* Contact Information */}
              <div className="space-y-3">
                <h3 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] text-slate-400">
                  Contact Information
                </h3>
                <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-slate-400" />
                      Email Address:
                    </span>
                    <a
                      href={`mailto:${selectedUser.email}`}
                      className="font-semibold text-purple-700 hover:underline"
                    >
                      {selectedUser.email}
                    </a>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      Phone Number:
                    </span>
                    <span className="font-semibold text-slate-800">
                      {selectedUser.phone || 'Not provided'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Organization & Access Scope */}
              <div className="space-y-3">
                <h3 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] text-slate-400">
                  Organization Space & Scope
                </h3>
                <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Account Type:</span>
                    <span className="font-bold text-slate-800">{selectedUser.accountType}</span>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-slate-500">Security Role:</span>
                    <span className="font-mono text-slate-700 font-semibold">{selectedUser.role}</span>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-slate-500">Assigned Organization:</span>
                    {selectedUser.organizationId ? (
                      <span className="font-bold text-purple-700">
                        {selectedUser.orgName || 'Tenant Organization'} ({selectedUser.orgCode || 'ORG'})
                      </span>
                    ) : (
                      <span className="font-semibold text-slate-600">Platform Wide (No single tenant)</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Security & Access Timestamps */}
              <div className="space-y-3">
                <h3 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] text-slate-400">
                  Authentication & Timestamps
                </h3>
                <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-slate-400" />
                      2-Factor Authentication:
                    </span>
                    <span
                      className={`font-bold ${
                        selectedUser.mfaEnabled ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {selectedUser.mfaEnabled ? 'Enabled & Enforced' : 'Disabled'}
                    </span>
                  </div>

                  <div className="border-t border-slate-100 pt-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        Last Login:
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {formatDateTime(selectedUser.lastLoginAt)}
                        </span>
                        {loginUpdateSuccess ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 animate-in fade-in">
                            <Check className="w-3 h-3 text-emerald-600" /> Updated
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setShowLoginPicker(!showLoginPicker);
                              if (!customLoginInput && selectedUser.lastLoginAt) {
                                try {
                                  const d = new Date(selectedUser.lastLoginAt);
                                  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
                                  setCustomLoginInput(d.toISOString().slice(0, 16));
                                } catch {}
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-md border border-purple-200 transition cursor-pointer"
                            title="Update Last Login"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Update</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Editor for Updating Last Login */}
                    {showLoginPicker && (
                      <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-xl space-y-2.5 animate-in fade-in slide-in-from-top-1">
                        <div className="text-[11px] font-bold text-purple-900 uppercase tracking-wide flex items-center justify-between">
                          <span>Set Last Login Timestamp</span>
                          <button
                            type="button"
                            onClick={() => setShowLoginPicker(false)}
                            className="text-slate-400 hover:text-slate-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Quick Action: Set to Now */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={updatingLogin}
                            onClick={() => handleUpdateLastLogin(new Date().toISOString())}
                            className="flex-1 py-1.5 px-3 bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold rounded-lg shadow-2xs transition inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-purple-200" />
                            <span>Set to Now (Active)</span>
                          </button>

                          {selectedUser.lastLoginAt && (
                            <button
                              type="button"
                              disabled={updatingLogin}
                              onClick={() => handleUpdateLastLogin(null)}
                              className="py-1.5 px-2.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold rounded-lg transition inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Reset to Never"
                            >
                              <RotateCcw className="w-3 h-3 text-slate-400" />
                              <span>Clear</span>
                            </button>
                          )}
                        </div>

                        {/* Custom Date & Time Picker */}
                        <div className="pt-1.5 border-t border-purple-200/60 space-y-1.5">
                          <label className="block text-[10px] font-bold text-slate-600 uppercase">
                            Or Custom Date &amp; Time
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="datetime-local"
                              value={customLoginInput}
                              onChange={(e) => setCustomLoginInput(e.target.value)}
                              className="flex-1 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-purple-500 font-mono"
                            />
                            <button
                              type="button"
                              disabled={updatingLogin || !customLoginInput}
                              onClick={() => {
                                if (customLoginInput) {
                                  const iso = new Date(customLoginInput).toISOString();
                                  handleUpdateLastLogin(iso);
                                }
                              }}
                              className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition disabled:opacity-50 cursor-pointer"
                            >
                              {updatingLogin ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      Account Created:
                    </span>
                    <span className="font-medium text-slate-800">
                      {formatDate(selectedUser.createdAt)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Drawer Footer Actions */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-200 font-bold transition cursor-pointer"
              >
                Close
              </button>

              {selectedUser.organizationId && (
                <Link
                  to={`/super-admin/admins/${selectedUser.organizationId}`}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  <span>Open Tenant Space</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
