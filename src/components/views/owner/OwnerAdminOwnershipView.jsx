import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  GitFork,
  Lock,
  Search,
  ShieldAlert,
  Square,
  User,
  X
} from 'lucide-react';
import { useState } from 'react';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';
import OwnerAdminDetailDrawer from './OwnerAdminDetailDrawer';

export default function OwnerAdminOwnershipView() {
  const queryClient = useQueryClient();

  // Filters & Pagination state
  const [search, setSearch] = useState('');
  const [superAdminId, setSuperAdminId] = useState('');
  const [plan, setPlan] = useState('');
  const [status, setStatus] = useState('ALL');
  const [needsReassignment, setNeedsReassignment] = useState('');
  const [backfilled, setBackfilled] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 15;

  // Selection state
  const [selectedAdminIds, setSelectedAdminIds] = useState([]);
  const [detailAdminRow, setDetailAdminRow] = useState(null);

  // Modal & Step-up state
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [toSuperAdminId, setToSuperAdminId] = useState('');
  const [reason, setReason] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);

  // Fetch Admins list
  const { data: adminsResponse, isLoading, isFetching } = useQuery({
    queryKey: ['owner', 'admins', { search, superAdminId, plan, status, needsReassignment, backfilled, page }],
    queryFn: () =>
      api.owner.admins.list({
        search,
        superAdminId: superAdminId || undefined,
        plan: plan || undefined,
        status: status !== 'ALL' ? status : undefined,
        needsReassignment: needsReassignment !== '' ? needsReassignment : undefined,
        backfilled: backfilled !== '' ? backfilled : undefined,
        page,
        size: pageSize,
      }),
  });

  // Fetch Super Admins for dropdowns
  const { data: superAdminsResponse } = useQuery({
    queryKey: ['owner', 'super-admins', 'active-list'],
    queryFn: () => api.owner.superAdmins.list({ size: 100 }),
  });

  const admins = Array.isArray(adminsResponse)
    ? adminsResponse
    : adminsResponse?.content || [];
  const totalElements = adminsResponse?.totalElements ?? admins.length;
  const totalPages = adminsResponse?.totalPages ?? Math.ceil(totalElements / pageSize);

  const superAdmins = Array.isArray(superAdminsResponse)
    ? superAdminsResponse
    : superAdminsResponse?.content || superAdminsResponse?.items || [];
  const activeSuperAdmins = superAdmins.filter((sa) => (sa.status || '').toUpperCase() === 'ACTIVE');

  // Multi-select handlers
  const allCurrentSelected =
    admins.length > 0 && admins.every((adm) => selectedAdminIds.includes(adm.id || adm.adminId));

  const toggleSelectAll = () => {
    if (allCurrentSelected) {
      const currentIds = admins.map((adm) => adm.id || adm.adminId);
      setSelectedAdminIds((prev) => prev.filter((id) => !currentIds.includes(id)));
    } else {
      const currentIds = admins.map((adm) => adm.id || adm.adminId);
      setSelectedAdminIds((prev) => Array.from(new Set([...prev, ...currentIds])));
    }
  };

  const toggleSelectAdmin = (id) => {
    setSelectedAdminIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleOpenReassignModal = () => {
    setError(null);
    setReason('');
    setToSuperAdminId('');
    setStepUpPassword('');
    setReassignModalOpen(true);
  };

  const handleConfirmReassign = async (e) => {
    e.preventDefault();
    setError(null);

    if (selectedAdminIds.length === 0) {
      setError('Select at least one Admin to reassign.');
      return;
    }
    if (!toSuperAdminId) {
      setError('Please select a destination Super Admin.');
      return;
    }
    if (!reason || reason.trim().length < 10) {
      setError('Reason must be at least 10 characters.');
      return;
    }
    if (!stepUpPassword) {
      setError('Step-up password is required for this action.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Step-up verification
      const stepUp = await api.auth.stepUp({ password: stepUpPassword });
      const stepUpToken = stepUp.stepUpToken;

      const res = await api.owner.admins.reassign(
        {
          adminIds: selectedAdminIds,
          toSuperAdminId,
          reason: reason.trim(),
        },
        stepUpToken
      );

      const targetSa = activeSuperAdmins.find((sa) => sa.id === toSuperAdminId);
      setFeedback(
        `Successfully reassigned ${res.reassignedCount ?? selectedAdminIds.length} Admin(s) to ${
          targetSa ? targetSa.name : 'new Super Admin'
        }. Audit records logged and email notifications sent.`
      );
      setSelectedAdminIds([]);
      setReassignModalOpen(false);

      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: ['owner', 'admins'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
    } catch (err) {
      setError(err?.message || 'Reassignment failed. Please verify your password and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageSectionHeader
        icon={GitFork}
        title="Admin Ownership & Account Scoping"
        description="Review customer ownership, Phase 1 backfill status, and securely reassign organizations between Super Admins."
        actions={<>
        {selectedAdminIds.length > 0 && (
          <button
            type="button"
            onClick={handleOpenReassignModal}
            className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Reassign Selected ({selectedAdminIds.length})
          </button>
        )}
        </>}
      />

      {/* Alerts */}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#85C041]/15 border border-[#85C041]/30 text-[#466723] text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#85C041] shrink-0" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-[#568127] hover:text-[#3b5620]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && !reassignModalOpen && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-rose-600 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
          {/* Search */}
          <div className="md:col-span-2 relative">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Search</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search business, admin name, or email..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] outline-none"
              />
            </div>
          </div>

          {/* Super Admin filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Super Admin</label>
            <select
              value={superAdminId}
              onChange={(e) => {
                setSuperAdminId(e.target.value);
                setPage(0);
              }}
              className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white text-slate-700 outline-none"
            >
              <option value="">All Super Admins</option>
              {superAdmins.map((sa) => (
                <option key={sa.id} value={sa.id}>
                  {sa.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
              className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white text-slate-700 outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
              <option value="EXPIRED">EXPIRED</option>
            </select>
          </div>

          {/* Needs Reassignment filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Reassignment</label>
            <select
              value={needsReassignment}
              onChange={(e) => {
                setNeedsReassignment(e.target.value);
                setPage(0);
              }}
              className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white text-slate-700 outline-none"
            >
              <option value="">All</option>
              <option value="true">Needs Reassignment</option>
              <option value="false">Assigned</option>
            </select>
          </div>

          {/* Backfill filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Backfilled</label>
            <select
              value={backfilled}
              onChange={(e) => {
                setBackfilled(e.target.value);
                setPage(0);
              }}
              className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white text-slate-700 outline-none"
            >
              <option value="">All</option>
              <option value="true">Phase 1 Backfilled</option>
              <option value="false">Directly Created</option>
            </select>
          </div>
        </div>

        {/* Selected Banner */}
        {selectedAdminIds.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <div className="text-purple-900 font-bold flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-[#753C8D]" />
              <span>{selectedAdminIds.length} Admin account(s) selected</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedAdminIds([])}
                className="text-slate-500 hover:text-slate-800 text-xs underline cursor-pointer"
              >
                Clear selection
              </button>
              <button
                type="button"
                onClick={handleOpenReassignModal}
                className="px-3 py-1 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeftRight className="w-3 h-3" /> Reassign
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b border-slate-200">
            <tr>
              <th className="px-4 py-3 w-10 text-center">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-slate-400 hover:text-[#753C8D] cursor-pointer"
                  title={allCurrentSelected ? 'Deselect all on this page' : 'Select all on this page'}
                >
                  {allCurrentSelected ? (
                    <CheckSquare className="w-4 h-4 text-[#753C8D]" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                </button>
              </th>
              <th className="px-4 py-3">Business / Admin</th>
              <th className="px-4 py-3">Super Admin (Owner)</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ownership Flags</th>
              <th className="px-4 py-3 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  Loading customer accounts...
                </td>
              </tr>
            ) : admins.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  No Admin accounts matched your filters.
                </td>
              </tr>
            ) : (
              admins.map((r) => {
                const adminId = r.id || r.adminId;
                const isSelected = selectedAdminIds.includes(adminId);
                return (
                  <tr
                    key={adminId}
                    onClick={() => setDetailAdminRow(r)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-purple-50/60 hover:bg-purple-50/90' : 'hover:bg-slate-50/90'
                    }`}
                  >
                    <td
                      className="px-4 py-3 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectAdmin(adminId);
                        }}
                        className="text-slate-400 hover:text-[#753C8D] cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-[#753C8D]" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </td>

                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{r.businessName || 'Taxzilla Customer'}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                        <User className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{r.name}</span>
                        <span className="text-slate-300">·</span>
                        <span>{r.email}</span>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">
                        {r.superAdminName || 'Unassigned'}
                      </div>
                      {r.superAdminEmail && (
                        <div className="text-[11px] text-slate-400">{r.superAdminEmail}</div>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {r.plan || 'Standard Plan'}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'SUSPENDED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {r.status || 'ACTIVE'}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.needsReassignment && (
                          <span
                            title="Super Admin was suspended or account flagged for re-assignment"
                            className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold inline-flex items-center gap-1"
                          >
                            <ShieldAlert className="w-3 h-3 text-rose-600" />
                            Needs Reassignment
                          </span>
                        )}

                        {r.backfilled ? (
                          <span
                            title="Assigned to default Super Admin during Phase 1 foundation migration"
                            className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold"
                          >
                            Backfilled (Phase 1)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px]">
                            Direct
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailAdminRow(r);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-[#753C8D]/40 hover:bg-purple-50/40 text-[#753C8D] text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        View / Edit
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Pagination Bar */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <div>
            Showing <span className="font-bold text-slate-700">{admins.length}</span> of{' '}
            <span className="font-bold text-slate-700">{totalElements}</span> customer accounts
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0 || isLoading}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs">
              Page {page + 1} of {Math.max(1, totalPages)}
            </span>
            <button
              type="button"
              disabled={page >= totalPages - 1 || isLoading}
              onClick={() => setPage((p) => p + 1)}
              className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Detail & Edit Drawer */}
      <OwnerAdminDetailDrawer
        adminId={detailAdminRow?.id || detailAdminRow?.adminId || null}
        rowSummary={detailAdminRow}
        onClose={() => setDetailAdminRow(null)}
        onOpenReassign={(id) => {
          setSelectedAdminIds([id]);
          setDetailAdminRow(null);
          handleOpenReassignModal();
        }}
        onUpdated={(msg) => setFeedback(msg)}
      />

      {/* Reassign Modal */}
      {reassignModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="w-5 h-5 text-[#753C8D]" />
                <h3 className="text-base font-black text-slate-900">Reassign Admin Accounts</h3>
              </div>
              <button
                type="button"
                onClick={() => setReassignModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmReassign} className="p-6 space-y-4">
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-purple-900 text-xs">
                You are moving <span className="font-bold">{selectedAdminIds.length}</span> customer organization(s)
                to a new Super Admin. Ownership will update immediately, clear the needs-reassignment flag, record
                audit trail entries, and notify both Super Admins by email.
              </div>

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Destination Super Admin */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Destination Super Admin *
                </label>
                <select
                  value={toSuperAdminId}
                  onChange={(e) => setToSuperAdminId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white text-slate-800 outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]"
                  required
                >
                  <option value="">Select active Super Admin...</option>
                  {activeSuperAdmins.map((sa) => (
                    <option key={sa.id} value={sa.id}>
                      {sa.name} ({sa.email})
                    </option>
                  ))}
                </select>
              </div>

              {/* Reason */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">Written Reason *</label>
                  <span
                    className={`text-[10px] ${
                      reason.trim().length >= 10 ? 'text-[#85C041] font-bold' : 'text-slate-400'
                    }`}
                  >
                    {reason.trim().length}/10 chars min
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain why these accounts are being transferred between Super Admins..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]"
                  required
                />
              </div>

              {/* Step-up password verification */}
              <div className="pt-2 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#753C8D]" />
                  Step-Up Verification: Enter Your Password *
                </label>
                <input
                  type="password"
                  placeholder="Your Owner login password"
                  value={stepUpPassword}
                  onChange={(e) => setStepUpPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]"
                  required
                />
              </div>

              <div className="pt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReassignModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    !toSuperAdminId ||
                    reason.trim().length < 10 ||
                    !stepUpPassword
                  }
                  className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  {isSubmitting ? 'Transferring...' : `Confirm Reassignment (${selectedAdminIds.length})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
