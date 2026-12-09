import {
  AlertCircle,
  AlertTriangle,
  Building,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Filter,
  Headphones,
  Lock,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserX,
  X
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';
import { warnUnlessExpected } from '../../../utils/logger';

const CATEGORIES = [
  { value: 'LOGIN', label: 'Login & Authentication' },
  { value: 'ACCESS_AND_MENU', label: 'Page Access & Permissions' },
  { value: 'FIRM', label: 'Firm & Organization Setup' },
  { value: 'INVOICE', label: 'Invoicing & Billing' },
  { value: 'STOCK', label: 'Inventory & Stock' },
  { value: 'REPORTS', label: 'Reports & Analytics' },
  { value: 'TECHNICAL', label: 'Technical Issues / Errors' },
  { value: 'FEATURE_REQUEST', label: 'Feature Request / Feedback' },
  { value: 'SUSPENDED_UNEXPECTEDLY', label: 'Account Suspended Unexpectedly' },
  { value: 'PAYMENT_COMPLETED', label: 'Payment Completed but Suspended' },
  { value: 'SUBSCRIPTION_LICENSE', label: 'Subscription / License Issue' },
  { value: 'INCORRECT_SUSPENSION', label: 'Incorrect Suspension' },
  { value: 'ACCOUNT_OWNERSHIP', label: 'Account Ownership Issue' },
  { value: 'REACTIVATION_REQUEST', label: 'Request for Account Reactivation' },
  { value: 'OTHER', label: 'Other' },
];

const PRIORITIES = [
  { value: 'LOW', label: 'Low', color: 'bg-slate-100 text-slate-700 border-slate-200' },
  { value: 'MEDIUM', label: 'Medium', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'HIGH', label: 'High', color: 'bg-rose-50 text-rose-700 border-rose-200' },
];

const STATUS_CONFIGS = {
  OPEN: { label: 'Open', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  UNDER_REVIEW: { label: 'Under Review', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  IN_PROGRESS: { label: 'In Progress', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  AWAITING_USER_RESPONSE: { label: 'Awaiting User Response', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  WAITING_ON_CUSTOMER: { label: 'Waiting on Customer', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  ESCALATED: { label: 'Escalated', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  RESOLVED: { label: 'Resolved', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CLOSED: { label: 'Closed', color: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const getStatusBadge = (status, isDev) => {
  const cfg = STATUS_CONFIGS[status] || { label: status || 'Unknown', color: 'bg-slate-100 text-slate-700 border-slate-200' };
  if (!isDev) return cfg;
  switch (status) {
    case 'OPEN':
      return { label: 'Open', color: 'bg-blue-950/40 text-blue-300 border-blue-800/60' };
    case 'IN_PROGRESS':
      return { label: 'In Progress', color: 'bg-amber-950/40 text-amber-300 border-amber-800/60' };
    case 'WAITING_ON_CUSTOMER':
      return { label: 'Waiting on Customer', color: 'bg-purple-950/40 text-purple-300 border-purple-800/60' };
    case 'RESOLVED':
      return { label: 'Resolved', color: 'bg-emerald-950/40 text-emerald-300 border-emerald-800/60' };
    default:
      return { label: status, color: 'bg-slate-800 text-slate-300 border-slate-700' };
  }
};

const getPriorityBadge = (priority, isDev) => {
  const prio = PRIORITIES.find((p) => p.value === priority) || PRIORITIES[1];
  if (!isDev) return prio;
  switch (priority) {
    case 'HIGH':
      return { ...prio, color: 'bg-rose-950/40 text-rose-300 border-rose-800/60' };
    case 'MEDIUM':
      return { ...prio, color: 'bg-blue-950/40 text-blue-300 border-blue-800/60' };
    case 'LOW':
      return { ...prio, color: 'bg-slate-800 text-slate-300 border-slate-700' };
    default:
      return prio;
  }
};

export default function CustomerSupportView() {
  const { user } = useAuth();
  const location = useLocation();
  const isDevRoute = location.pathname.startsWith('/developer');
  const isOwnerRoute = location.pathname.startsWith('/owner');
  const isOwner =
    user?.role === 'OWNER' ||
    user?.role === 'ROLE_OWNER' ||
    user?.accountType === 'OWNER' ||
    isOwnerRoute;
  const isDeveloper =
    user?.role === 'DEVELOPER' ||
    user?.role === 'ROLE_DEVELOPER' ||
    user?.accountType === 'DEVELOPER' ||
    isDevRoute;

  const normalizeStats = (s) => {
    if (!s) return null;
    return {
      openCount: Number(s.openCount ?? s.open ?? 0),
      inProgressCount: Number(s.inProgressCount ?? s.inProgress ?? 0),
      waitingCount: Number(s.waitingCount ?? s.waitingOnCustomerCount ?? s.waitingOnCustomer ?? s.waiting ?? 0),
      resolvedCount: Number(s.resolvedCount ?? s.resolved ?? 0),
      unassignedCount: Number(s.unassignedCount ?? s.unassigned ?? 0),
      overdueCount: Number(s.overdueCount ?? s.overdue ?? 0),
    };
  };

  const [stats, setStats] = useState({
    openCount: 0,
    inProgressCount: 0,
    waitingCount: 0,
    resolvedCount: 0,
    unassignedCount: 0,
    overdueCount: 0,
  });

  const [tickets, setTickets] = useState([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchParams, setSearchParams] = useSearchParams();
  const initialWaiting48h = searchParams.get('filter') === 'waiting_48h' || searchParams.get('waiting48h') === 'true';

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  const [appealOnly, setAppealOnly] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [waiting48hFilter, setWaiting48hFilter] = useState(initialWaiting48h);

  useEffect(() => {
    const isW48 = searchParams.get('filter') === 'waiting_48h' || searchParams.get('waiting48h') === 'true';
    if (isW48 !== waiting48hFilter) {
      setWaiting48hFilter(isW48);
      setPage(0);
    }
  }, [searchParams]);

  // Detail drawer
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [ticketDetail, setTicketDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  // Message composer
  const [composerBody, setComposerBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [composerFiles, setComposerFiles] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState(null);

  // Edit ticket metadata in side panel
  const [editStatus, setEditStatus] = useState('');
  const [editPriority, setEditPriority] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editAssignedTo, setEditAssignedTo] = useState('');
  const [isUpdatingMeta, setIsUpdatingMeta] = useState(false);
  const [superAdminsList, setSuperAdminsList] = useState([]);

  useEffect(() => {
    if (isOwner && api.owner?.superAdmins?.list) {
      api.owner.superAdmins.list({ size: 100 })
        .then((res) => {
          setSuperAdminsList(res?.content || []);
        })
        .catch((err) => {
          warnUnlessExpected('[CustomerSupportView] Failed to fetch super admins for assignment:', err);
        });
    }
  }, [isOwner]);

  const fetchStats = useCallback(async () => {
    try {
      const s = await api.super.tickets.stats();
      if (s) setStats(normalizeStats(s));
    } catch (err) {
      console.warn('[CustomerSupportView] Failed to fetch stats:', err);
    }
  }, []);

  const displayStats = useMemo(() => {
    const norm = normalizeStats(stats);
    const hasApiValues = norm && Object.values(norm).some((v) => typeof v === 'number' && v > 0);
    if (hasApiValues) {
      return norm;
    }
    // Fallback: derive dynamically from currently available tickets array if stats is all 0 or not yet loaded
    if (Array.isArray(tickets) && tickets.length > 0) {
      const openCount = tickets.filter((t) => String(t.status || '').toUpperCase() === 'OPEN').length;
      const inProgressCount = tickets.filter((t) => String(t.status || '').toUpperCase() === 'IN_PROGRESS').length;
      const waitingCount = tickets.filter((t) => {
        const st = String(t.status || '').toUpperCase();
        return st === 'WAITING_ON_CUSTOMER' || st === 'WAITING';
      }).length;
      const resolvedCount = tickets.filter((t) => {
        const st = String(t.status || '').toUpperCase();
        return st === 'RESOLVED' || st === 'CLOSED';
      }).length;
      const unassignedCount = tickets.filter((t) => !t.assignedSuperAdminId && !t.assignedTo && !t.assignedSuperAdminName).length;
      const overdueCount = tickets.filter((t) => Boolean(t.isOverdue || t.overdue)).length;

      return {
        openCount,
        inProgressCount,
        waitingCount,
        resolvedCount,
        unassignedCount,
        overdueCount,
      };
    }
    return norm || {
      openCount: 0,
      inProgressCount: 0,
      waitingCount: 0,
      resolvedCount: 0,
      unassignedCount: 0,
      overdueCount: 0,
    };
  }, [stats, tickets]);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const queryParams = {
        page,
        size: pageSize,
      };
      if (statusFilter !== 'ALL') queryParams.status = statusFilter;
      if (priorityFilter !== 'ALL') queryParams.priority = priorityFilter;
      if (categoryFilter !== 'ALL') queryParams.category = categoryFilter;
      if (searchQuery.trim()) queryParams.q = searchQuery.trim();
      if (onlyUnassigned) queryParams.assignedTo = 'null';
      if (appealOnly) queryParams.appealOnly = true;
      if (dateFrom) queryParams.from = `${dateFrom}T00:00:00Z`;
      if (dateTo) queryParams.to = `${dateTo}T23:59:59Z`;
      if (waiting48hFilter) {
        queryParams.waiting48h = true;
        queryParams.filter = 'waiting_48h';
      }

      const res = await api.super.tickets.list(queryParams);
      if (res) {
        let content = res.content || [];
        if (onlyOverdue) {
          content = content.filter((t) => t.isOverdue || t.overdue);
        }
        setTickets(content);
        setTotalElements(res.totalElements || content.length);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, priorityFilter, categoryFilter, searchQuery, onlyOverdue, onlyUnassigned, appealOnly, dateFrom, dateTo, waiting48hFilter]);

  const handleUnsuspendFromTicket = async () => {
    if (!selectedTicketId) return;
    const reason = window.prompt('Enter written reason to unsuspend this Super Admin account (min 3 characters):');
    if (!reason || reason.trim().length < 3) {
      if (reason !== null) alert('A written reason of at least 3 characters is required.');
      return;
    }
    try {
      await api.super.tickets.unsuspend(selectedTicketId, reason.trim());
      alert('Super Admin account has been unsuspended.');
      const detail = await api.super.tickets.get(selectedTicketId);
      setTicketDetail(detail);
      fetchTickets();
    } catch (err) {
      alert('Failed to unsuspend account: ' + (err?.message || 'Error'));
    }
  };

  useEffect(() => {
    fetchStats();
    fetchTickets();
  }, [fetchStats, fetchTickets]);

  const loadDetail = async (ticketId) => {
    setSelectedTicketId(ticketId);
    setDetailLoading(true);
    setDetailError(null);
    setSendError(null);
    try {
      const data = await api.super.tickets.get(ticketId);
      setTicketDetail(data);
      if (data?.ticket) {
        setEditStatus(data.ticket.status);
        setEditPriority(data.ticket.priority);
        setEditCategory(data.ticket.category);
        setEditAssignedTo(data.ticket.assignedTo || data.ticket.assignedSuperAdminId || '');
      }
    } catch (err) {
      setDetailError(err?.message || 'Failed to load ticket details');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!composerBody.trim() && composerFiles.length === 0) return;

    setIsSending(true);
    setSendError(null);

    try {
      const formData = new FormData();
      formData.append('body', composerBody.trim());
      formData.append('isInternal', isInternalNote ? 'true' : 'false');
      composerFiles.forEach((file) => {
        formData.append('attachments', file);
      });

      await api.super.tickets.addMessage(selectedTicketId, formData);
      setComposerBody('');
      setComposerFiles([]);
      await loadDetail(selectedTicketId);
      await fetchStats();
      await fetchTickets();
    } catch (err) {
      setSendError(err?.message || 'Failed to send reply');
    } finally {
      setIsSending(false);
    }
  };

  const handleUpdateMeta = async () => {
    if (!selectedTicketId) return;
    setIsUpdatingMeta(true);
    try {
      const payload = {
        status: editStatus,
        priority: editPriority,
        category: editCategory,
      };
      if (isOwner) {
        payload.assignedTo = editAssignedTo || null;
      }
      await api.super.tickets.update(selectedTicketId, payload);
      await loadDetail(selectedTicketId);
      await fetchStats();
      await fetchTickets();
    } catch (err) {
      alert('Failed to update ticket: ' + (err?.message || 'Error'));
    } finally {
      setIsUpdatingMeta(false);
    }
  };

  const handleAssignMe = async () => {
    if (!selectedTicketId) return;
    try {
      await api.super.tickets.assignMe(selectedTicketId);
      await loadDetail(selectedTicketId);
      await fetchStats();
      await fetchTickets();
    } catch (err) {
      alert('Failed to assign ticket: ' + (err?.message || 'Error'));
    }
  };

  const handleDownloadAttachment = async (attachment) => {
    if (!selectedTicketId) return;
    try {
      const blob = await api.super.tickets.downloadAttachment(selectedTicketId, attachment.id);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.fileName || 'attachment';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Failed to download attachment: ' + (err?.message || 'Network error'));
    }
  };

  const handleFileChange = (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 5) {
      alert('Maximum 5 files allowed per message');
      return;
    }
    for (const f of selected) {
      if (f.size > 5 * 1024 * 1024) {
        alert(`File ${f.name} exceeds 5MB size limit`);
        return;
      }
    }
    setComposerFiles(selected);
  };

  return (
    <div className="flex-1 w-full space-y-5 sm:space-y-6">
      {/* Top Header */}
      <PageSectionHeader
        tone={isDevRoute ? 'dark' : 'light'}
        icon={Headphones}
        title="Customer Support Desk"
        badge={<>
              <span className={`text-[10px] sm:text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border flex items-center gap-1.5 ${
                isDevRoute
                  ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                  : 'bg-[#85C041]/15 text-[#548021] border-[#85C041]/30'
              }`}>
                <span className={`w-2 h-2 rounded-full ${isDevRoute ? 'bg-violet-400' : 'bg-[#85C041]'}`} />
                <span>{isDevRoute ? 'Technical SLA Support & Diagnostics' : 'Super Admin SLA Desk'}</span>
              </span>
        </>}
        description="Respond to customer inquiries, manage SLA response times, and collaborate with internal notes"
        actions={<>
          <button
            type="button"
            onClick={() => {
              fetchStats();
              fetchTickets();
            }}
            className={`p-2 sm:p-2.5 rounded-xl border transition cursor-pointer shadow-2xs ${
              isDevRoute
                ? 'border-slate-800 bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900'
            }`}
            title="Refresh dashboard"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#753C8D]' : ''}`} />
          </button>
        </>}
      />

      {/* STATS STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {[
          {
            label: 'Open',
            count: displayStats.openCount || 0,
            color: isDevRoute ? 'bg-blue-950/30 border-blue-800/50 text-blue-300' : 'text-blue-700 bg-blue-50 border-blue-200',
            active: statusFilter === 'OPEN',
            onClick: () => {
              setStatusFilter('OPEN');
              setOnlyOverdue(false);
              setOnlyUnassigned(false);
            },
          },
          {
            label: 'In Progress',
            count: displayStats.inProgressCount || 0,
            color: isDevRoute ? 'bg-amber-950/30 border-amber-800/50 text-amber-300' : 'text-amber-700 bg-amber-50 border-amber-200',
            active: statusFilter === 'IN_PROGRESS',
            onClick: () => {
              setStatusFilter('IN_PROGRESS');
              setOnlyOverdue(false);
              setOnlyUnassigned(false);
            },
          },
          {
            label: 'Waiting on Cust.',
            count: displayStats.waitingCount || 0,
            color: isDevRoute ? 'bg-purple-950/30 border-purple-800/50 text-purple-300' : 'text-purple-700 bg-purple-50 border-purple-200',
            active: statusFilter === 'WAITING_ON_CUSTOMER',
            onClick: () => {
              setStatusFilter('WAITING_ON_CUSTOMER');
              setOnlyOverdue(false);
              setOnlyUnassigned(false);
            },
          },
          {
            label: 'Resolved',
            count: displayStats.resolvedCount || 0,
            color: isDevRoute ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300' : 'text-emerald-700 bg-emerald-50 border-emerald-200',
            active: statusFilter === 'RESOLVED',
            onClick: () => {
              setStatusFilter('RESOLVED');
              setOnlyOverdue(false);
              setOnlyUnassigned(false);
            },
          },
          {
            label: 'Unassigned',
            count: displayStats.unassignedCount || 0,
            color: isDevRoute ? 'bg-orange-950/30 border-orange-800/50 text-orange-300' : 'text-orange-700 bg-orange-50 border-orange-200',
            active: onlyUnassigned,
            onClick: () => {
              setOnlyUnassigned(!onlyUnassigned);
              setOnlyOverdue(false);
            },
          },
          {
            label: 'SLA Overdue',
            count: displayStats.overdueCount || 0,
            color: isDevRoute ? 'bg-rose-950/30 border-rose-800/50 text-rose-300' : 'text-rose-700 bg-rose-50 border-rose-200',
            active: onlyOverdue,
            onClick: () => {
              setOnlyOverdue(!onlyOverdue);
              setOnlyUnassigned(false);
            },
          },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className={`p-3.5 sm:p-4 rounded-xl border text-left transition cursor-pointer ${card.color} ${
              card.active
                ? isDevRoute
                  ? 'ring-2 ring-violet-500 shadow-md bg-opacity-80'
                  : 'ring-2 ring-purple-600 shadow-sm'
                : 'hover:shadow-2xs'
            }`}
          >
            <span className={`text-[11px] font-bold tracking-tight block uppercase ${isDevRoute ? 'opacity-90 text-slate-300' : 'opacity-80'}`}>
              {card.label}
            </span>
            <span className="text-xl sm:text-2xl font-black mt-1 block">{card.count}</span>
          </button>
        ))}
      </div>

      {/* FILTER CONTROLS */}
      <div className={`p-4 rounded-xl border shadow-2xs space-y-3 ${
        isDevRoute ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {['ALL', 'OPEN', 'IN_PROGRESS', 'WAITING_ON_CUSTOMER', 'RESOLVED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setOnlyOverdue(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  statusFilter === st && !onlyOverdue && !onlyUnassigned
                    ? isDevRoute
                      ? 'bg-violet-600 text-white shadow-2xs'
                      : 'bg-purple-600 text-white shadow-2xs'
                    : isDevRoute
                      ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 border border-slate-700/60'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st === 'ALL' ? 'All Statuses' : STATUS_CONFIGS[st]?.label || st}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setOnlyOverdue(!onlyOverdue);
                if (!onlyOverdue) {
                  setStatusFilter('ALL');
                  setOnlyUnassigned(false);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                onlyOverdue
                  ? 'bg-rose-600 text-white shadow-2xs'
                  : isDevRoute
                    ? 'bg-rose-950/40 text-rose-300 hover:bg-rose-900/50 border border-rose-800/60'
                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Overdue Only</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOnlyUnassigned(!onlyUnassigned);
                if (!onlyUnassigned) {
                  setStatusFilter('ALL');
                  setOnlyOverdue(false);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                onlyUnassigned
                  ? 'bg-orange-600 text-white shadow-2xs'
                  : isDevRoute
                    ? 'bg-orange-950/40 text-orange-300 hover:bg-orange-900/50 border border-orange-800/60'
                    : 'bg-orange-50 text-orange-700 hover:bg-orange-100 border border-orange-200'
              }`}
            >
              <UserX className="w-3.5 h-3.5" />
              <span>Unassigned Only</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const nextVal = !waiting48hFilter;
                setWaiting48hFilter(nextVal);
                if (nextVal) {
                  setSearchParams({ filter: 'waiting_48h' });
                  setOnlyOverdue(false);
                  setOnlyUnassigned(false);
                } else {
                  setSearchParams({});
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                waiting48hFilter
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : isDevRoute
                    ? 'bg-amber-950/40 text-amber-300 hover:bg-amber-900/50 border border-amber-800/60'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Waiting &gt; 48h</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAppealOnly(!appealOnly);
                setPage(0);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                appealOnly
                  ? 'bg-[#753C8D] text-white shadow-2xs'
                  : isDevRoute
                    ? 'bg-purple-950/40 text-purple-300 hover:bg-purple-900/50 border border-purple-800/60'
                    : 'bg-purple-50 text-[#753C8D] hover:bg-purple-100 border border-purple-200'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Suspension Appeals</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => { setDateFrom(e.target.value); setPage(0); }}
              title="From submission date"
              className={`px-2.5 py-1.5 rounded-lg border text-xs ${isDevRoute ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'}`}
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => { setDateTo(e.target.value); setPage(0); }}
              title="To submission date"
              className={`px-2.5 py-1.5 rounded-lg border text-xs ${isDevRoute ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'}`}
            />
            <div className="relative min-w-[220px]">
              <Search className={`w-3.5 h-3.5 absolute left-3 top-3 ${isDevRoute ? 'text-slate-500' : 'text-slate-400'}`} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ticket #, org, Super Admin, email..."
              className={`w-full pl-9 pr-3 py-1.5 rounded-lg text-xs focus:outline-none focus:ring-2 ${
                isDevRoute
                  ? 'bg-slate-950 border border-slate-800 text-white placeholder-slate-500 focus:border-violet-500 focus:ring-violet-500/20'
                  : 'border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 focus:ring-purple-500/20 focus:border-purple-500'
              }`}
            />
            </div>
          </div>
        </div>

        {/* Secondary dropdown filters */}
        <div className={`flex items-center gap-3 pt-2 border-t text-xs ${
          isDevRoute ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
        }`}>
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5" />
            <span className="font-semibold">Priority:</span>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className={`rounded-lg px-2 py-1 text-xs focus:outline-none ${
                isDevRoute
                  ? 'border border-slate-800 bg-slate-950 text-slate-200 focus:ring-1 focus:ring-violet-500'
                  : 'border border-slate-200 bg-white text-slate-700 focus:ring-1 focus:ring-purple-500'
              }`}
            >
              <option value="ALL">All Priorities</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-semibold">Category:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={`rounded-lg px-2 py-1 text-xs focus:outline-none ${
                isDevRoute
                  ? 'border border-slate-800 bg-slate-950 text-slate-200 focus:ring-1 focus:ring-violet-500'
                  : 'border border-slate-200 bg-white text-slate-700 focus:ring-1 focus:ring-purple-500'
              }`}
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {waiting48hFilter && (
        <div className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-medium border ${
          isDevRoute
            ? 'bg-amber-950/40 border-amber-800/50 text-amber-200'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}>
          <div className="flex items-center gap-2">
            <Clock className={`w-4 h-4 ${isDevRoute ? 'text-amber-400' : 'text-amber-700'}`} />
            <span>Showing support tickets waiting open or in-progress for more than 48 hours</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setWaiting48hFilter(false);
              setSearchParams({});
            }}
            className={`font-bold underline cursor-pointer ${
              isDevRoute ? 'text-amber-300 hover:text-amber-100' : 'text-amber-800 hover:text-amber-950'
            }`}
          >
            Clear Filter
          </button>
        </div>
      )}

      {/* TICKET TABLE */}
      {loading ? (
        <div className={`rounded-2xl border p-12 text-center shadow-xs ${
          isDevRoute ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div className={`w-8 h-8 border-3 border-t-transparent rounded-full animate-spin mx-auto mb-3 ${
            isDevRoute ? 'border-violet-500' : 'border-purple-600'
          }`} />
          <p className={`text-xs font-semibold ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>Loading support inbox...</p>
        </div>
      ) : error ? (
        <div className={`rounded-2xl border p-6 text-center text-xs font-medium ${
          isDevRoute
            ? 'bg-rose-950/40 border-rose-800/70 text-rose-300'
            : 'bg-rose-50 border-rose-200 text-rose-700'
        }`}>
          <AlertCircle className={`w-6 h-6 mx-auto mb-2 ${isDevRoute ? 'text-rose-400' : 'text-rose-500'}`} />
          {error}
        </div>
      ) : tickets.length === 0 ? (
        <div className={`rounded-2xl border p-12 text-center shadow-xs space-y-3 ${
          isDevRoute ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
            isDevRoute ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-400'
          }`}>
            <Headphones className="w-6 h-6" />
          </div>
          <h3 className={`text-sm font-bold ${isDevRoute ? 'text-white' : 'text-slate-800'}`}>No tickets found</h3>
          <p className={`text-xs max-w-sm mx-auto ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>
            No support tickets match the selected filters.
          </p>
        </div>
      ) : (
        <div className={`rounded-2xl border shadow-xs overflow-hidden ${
          isDevRoute ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b font-bold tracking-tight ${
                  isDevRoute ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}>
                  <th className="py-3 px-4">Ticket</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Organization</th>
                  <th className="py-3 px-4">Raised By</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Assigned To</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDevRoute ? 'divide-slate-800/80' : 'divide-slate-100'}`}>
                {tickets.map((t) => {
                  const isOverdue = t.isOverdue || t.overdue;
                  const statusCfg = getStatusBadge(t.status, isDevRoute);
                  const prioCfg = getPriorityBadge(t.priority, isDevRoute);

                  return (
                    <tr
                      key={t.id}
                      onClick={() => loadDetail(t.id)}
                      className={`transition cursor-pointer ${
                        isDevRoute ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-mono font-bold px-2 py-0.5 rounded border ${
                            isDevRoute
                              ? 'text-violet-300 bg-violet-950/40 border-violet-800/50'
                              : 'text-purple-700 bg-purple-50 border-purple-100'
                          }`}>
                            {t.ticketNo}
                          </span>
                          {isOverdue && (
                            <span
                              className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-600 text-white animate-pulse"
                              title="SLA Overdue: First response SLA threshold exceeded!"
                            >
                              OVERDUE
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 max-w-xs">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <div className={`font-bold truncate ${isDevRoute ? 'text-white' : 'text-slate-900'}`}>{t.subject}</div>
                          {t.isSuspensionAppeal && (
                            <span className="px-1.5 py-0.5 rounded bg-[#753C8D]/15 text-[#753C8D] border border-[#753C8D]/30 text-[10px] font-bold shrink-0">
                              Suspension Appeal
                            </span>
                          )}
                          {t.unreadForStaff > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#85C041] text-white text-[10px] font-bold shrink-0">
                              {t.unreadForStaff} new
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] truncate ${isDevRoute ? 'text-slate-500' : 'text-slate-400'}`}>
                          {CATEGORIES.find((c) => c.value === t.category)?.label || t.category}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className={`font-semibold ${isDevRoute ? 'text-slate-200' : 'text-slate-800'}`}>{t.organizationName || 'N/A'}</div>
                        <div className={`font-mono text-[10px] ${isDevRoute ? 'text-slate-500' : 'text-slate-400'}`}>{t.organizationCode}</div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className={`font-medium ${isDevRoute ? 'text-slate-200' : 'text-slate-800'}`}>{t.raisedByName || 'Customer'}</div>
                        <div className={`text-[10px] ${isDevRoute ? 'text-slate-500' : 'text-slate-400'}`}>{t.raisedByEmail}</div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${prioCfg.color}`}>
                          {prioCfg.label}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${statusCfg.color}`}>
                          {statusCfg.label}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {t.assignedSuperAdminName ? (
                          <span className={`font-semibold flex items-center gap-1 ${isDevRoute ? 'text-slate-300' : 'text-slate-700'}`}>
                            <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                            {t.assignedSuperAdminName}
                          </span>
                        ) : (
                          <span className={`font-bold px-2 py-0.5 rounded border ${
                            isDevRoute
                              ? 'text-orange-300 bg-orange-950/40 border-orange-800/50'
                              : 'text-orange-600 bg-orange-50 border-orange-200'
                          }`}>
                            Unassigned
                          </span>
                        )}
                      </td>

                      <td className={`py-3 px-4 whitespace-nowrap text-[11px] ${isDevRoute ? 'text-slate-500' : 'text-slate-400'}`}>
                        {new Date(t.createdAt).toLocaleDateString()}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            loadDetail(t.id);
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer ${
                            isDevRoute
                              ? 'border-violet-700/60 bg-violet-950/50 hover:bg-violet-900/60 text-violet-300'
                              : 'border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-700'
                          }`}
                        >
                          Work Ticket
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className={`p-3 border-t flex flex-wrap items-center justify-between gap-3 text-xs sticky bottom-0 z-10 shadow-xs ${
            isDevRoute ? 'bg-slate-950/90 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
          }`}>
            <div className="flex items-center gap-2">
              <span>
                Showing {totalElements === 0 ? 0 : page * pageSize + 1} to{' '}
                {Math.min((page + 1) * pageSize, totalElements)} of {totalElements} tickets
              </span>
              <span className={isDevRoute ? 'text-slate-700' : 'text-slate-300'}>•</span>
              <div className="flex items-center gap-1.5">
                <span>Show</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(0);
                  }}
                  className={`px-2 py-1 rounded-lg border text-xs font-semibold focus:outline-none ${
                    isDevRoute
                      ? 'border-slate-800 bg-slate-900 text-slate-200'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
                <span>per page</span>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className={`px-2.5 py-1.5 rounded-lg border disabled:opacity-40 font-semibold transition cursor-pointer flex items-center gap-1 ${
                  isDevRoute
                    ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-200'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span className={`px-3 py-1 font-bold ${isDevRoute ? 'text-slate-200' : 'text-slate-800'}`}>
                Page {page + 1} of {Math.max(1, totalPages)}
              </span>
              <button
                type="button"
                disabled={page >= totalPages - 1}
                onClick={() => setPage((p) => p + 1)}
                className={`px-2.5 py-1.5 rounded-lg border disabled:opacity-40 font-semibold transition cursor-pointer flex items-center gap-1 ${
                  isDevRoute
                    ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-200'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETAIL / WORKBENCH DRAWER */}
      {selectedTicketId && (
        <div className={`fixed inset-0 z-50 flex items-center justify-end backdrop-blur-xs ${
          isDevRoute ? 'bg-slate-950/80' : 'bg-slate-900/40'
        }`}>
          <div className={`w-full max-w-4xl h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200 ${
            isDevRoute ? 'bg-slate-900 text-slate-200 border-l border-slate-800' : 'bg-white'
          }`}>
            {/* Header */}
            <div className={`p-4 sm:p-5 border-b flex items-center justify-between ${
              isDevRoute ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'
            }`}>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded border ${
                    isDevRoute ? 'text-violet-300 bg-violet-950/40 border-violet-800/50' : 'text-purple-700 bg-purple-100 border-purple-200'
                  }`}>
                    {ticketDetail?.ticket?.ticketNo}
                  </span>
                  {ticketDetail?.ticket?.isOverdue && (
                    <span className="text-[10px] font-black px-2 py-0.5 rounded bg-rose-600 text-white animate-pulse">
                      OVERDUE SLA
                    </span>
                  )}
                  {ticketDetail?.ticket?.status && (() => {
                    const stBadge = getStatusBadge(ticketDetail.ticket.status, isDevRoute);
                    return (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${stBadge.color}`}>
                        {stBadge.label}
                      </span>
                    );
                  })()}
                </div>
                <h2 className={`text-base font-bold ${isDevRoute ? 'text-white' : 'text-slate-900'}`}>{ticketDetail?.ticket?.subject}</h2>
                {ticketDetail?.ticket?.organizationName && (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className={`flex items-center gap-1 font-semibold ${isDevRoute ? 'text-slate-300' : 'text-slate-700'}`}>
                      <Building className="w-3.5 h-3.5 text-slate-400" />
                      {ticketDetail.ticket.organizationName}
                      {ticketDetail.ticket.organizationCode ? ` (${ticketDetail.ticket.organizationCode})` : ''}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedTicketId(null);
                  setTicketDetail(null);
                }}
                className={`p-2 rounded-lg border transition cursor-pointer ${
                  isDevRoute
                    ? 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'border-slate-200 hover:bg-white text-slate-500 hover:text-slate-800'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Main Workbench Layout: Left (Thread & Composer) + Right (Action Controls) */}
            <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
              {/* Left Column: Messages & Composer */}
              <div className={`flex-1 flex flex-col overflow-hidden ${isDevRoute ? 'border-r border-slate-800' : 'border-r border-slate-200'}`}>
                {/* Message Scroll Area */}
                <div className={`flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 ${
                  isDevRoute ? 'bg-slate-950/60' : 'bg-slate-50/50'
                }`}>
                  {detailLoading ? (
                    <div className="py-12 text-center">
                      <div className={`w-8 h-8 border-3 border-t-transparent rounded-full animate-spin mx-auto mb-2 ${
                        isDevRoute ? 'border-violet-500' : 'border-purple-600'
                      }`} />
                      <p className={`text-xs font-medium ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>Loading thread...</p>
                    </div>
                  ) : ticketDetail?.messages?.map((msg) => {
                    const isCustomer = msg.authorType === 'CUSTOMER';
                    const isInternal = Boolean(msg.isInternal);

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                      >
                        <div className="flex items-center gap-2 mb-1 text-[11px] text-slate-400">
                          {isInternal ? (
                            <span className={`font-bold flex items-center gap-1 px-1.5 py-0.2 rounded border ${
                              isDevRoute
                                ? 'text-amber-300 bg-amber-950/50 border-amber-800/60'
                                : 'text-amber-700 bg-amber-50 border-amber-200'
                            }`}>
                              <Lock className="w-3 h-3 text-amber-500" />
                              Internal Note • {msg.authorName || 'Super Admin'}
                            </span>
                          ) : isCustomer ? (
                            <span className={`font-semibold ${isDevRoute ? 'text-slate-300' : 'text-slate-700'}`}>
                              Customer: {msg.authorName} ({ticketDetail?.ticket?.raisedByEmail})
                            </span>
                          ) : (
                            <span className={`font-semibold ${isDevRoute ? 'text-violet-300' : 'text-purple-700'}`}>
                              Public Reply • {msg.authorName || 'Support Agent'}
                            </span>
                          )}
                          <span>•</span>
                          <span>{new Date(msg.createdAt).toLocaleString()}</span>
                        </div>

                        <div
                          className={`max-w-[90%] rounded-2xl p-4 text-xs shadow-2xs whitespace-pre-wrap leading-relaxed ${
                            isInternal
                              ? isDevRoute
                                ? 'bg-amber-950/30 text-amber-200 border-2 border-amber-800/80 rounded-tr-sm ring-1 ring-amber-500/20'
                                : 'bg-amber-50/90 text-amber-950 border-2 border-amber-300 rounded-tr-sm ring-1 ring-amber-400/30'
                              : isCustomer
                              ? isDevRoute
                                ? 'bg-slate-900 text-slate-200 border border-slate-800 rounded-tl-sm'
                                : 'bg-white text-slate-800 border border-slate-200 rounded-tl-sm'
                              : isDevRoute
                              ? 'bg-violet-600 text-white rounded-tr-sm'
                              : 'bg-purple-600 text-white rounded-tr-sm'
                          }`}
                        >
                          {isInternal && (
                            <div className={`mb-2 pb-2 border-b flex items-center gap-1.5 text-[11px] font-bold ${
                              isDevRoute ? 'border-amber-800/60 text-amber-300' : 'border-amber-200/80 text-amber-800'
                            }`}>
                              <Lock className="w-3.5 h-3.5 text-amber-500" />
                              <span>INTERNAL NOTE — Private & invisible to customer</span>
                            </div>
                          )}

                          {msg.body}

                          {/* Attachments */}
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div
                              className={`mt-3 pt-2.5 border-t space-y-1.5 ${
                                isInternal
                                  ? isDevRoute ? 'border-amber-800/50' : 'border-amber-200'
                                  : isCustomer
                                  ? isDevRoute ? 'border-slate-800' : 'border-slate-100'
                                  : isDevRoute ? 'border-violet-500/40' : 'border-purple-500/50'
                              }`}
                            >
                              <span
                                className={`text-[10px] font-bold tracking-wider uppercase block ${
                                  isInternal
                                    ? isDevRoute ? 'text-amber-400' : 'text-amber-700'
                                    : isCustomer
                                    ? isDevRoute ? 'text-slate-400' : 'text-slate-400'
                                    : isDevRoute ? 'text-violet-200' : 'text-purple-200'
                                }`}
                              >
                                Attachments ({msg.attachments.length})
                              </span>
                              {msg.attachments.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => handleDownloadAttachment(att)}
                                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer text-left w-full ${
                                    isInternal
                                      ? isDevRoute
                                        ? 'bg-amber-950/60 hover:bg-amber-900/60 text-amber-200 border border-amber-800/60'
                                        : 'bg-amber-100 hover:bg-amber-200/70 text-amber-900 border border-amber-300'
                                      : isCustomer
                                      ? isDevRoute
                                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
                                      : isDevRoute
                                      ? 'bg-violet-700/60 hover:bg-violet-700 text-white'
                                      : 'bg-purple-700/60 hover:bg-purple-700 text-white'
                                  }`}
                                >
                                  <Download className="w-3 h-3 shrink-0" />
                                  <span className="truncate flex-1">{att.fileName}</span>
                                  <span className="text-[10px] opacity-75 shrink-0">
                                    {(att.sizeBytes / 1024).toFixed(0)} KB
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Composer */}
                <div className={`p-4 border-t space-y-3 ${
                  isDevRoute ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}>
                  {sendError && (
                    <div className={`p-2.5 rounded-xl text-xs border ${
                      isDevRoute ? 'bg-rose-950/40 border-rose-800/60 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}>
                      {sendError}
                    </div>
                  )}

                  {/* Mode Selector */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsInternalNote(false)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        !isInternalNote
                          ? isDevRoute ? 'bg-violet-600 text-white shadow-2xs' : 'bg-purple-600 text-white shadow-2xs'
                          : isDevRoute ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700/60' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Public Reply (Notifies Customer)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsInternalNote(true)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        isInternalNote
                          ? 'bg-amber-500 text-white shadow-2xs'
                          : isDevRoute
                          ? 'bg-amber-950/40 text-amber-300 hover:bg-amber-900/50 border border-amber-800/60'
                          : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Internal Note (Private)</span>
                    </button>
                  </div>

                  <form onSubmit={handleSendMessage} className="space-y-2">
                    <textarea
                      rows={3}
                      value={composerBody}
                      onChange={(e) => setComposerBody(e.target.value)}
                      placeholder={
                        isInternalNote
                          ? 'Write an internal note for super admins only...'
                          : 'Write a response to the customer (they will receive email & notification)...'
                      }
                      className={`w-full text-xs rounded-xl border p-3 focus:outline-none focus:ring-2 resize-none ${
                        isInternalNote
                          ? isDevRoute
                            ? 'bg-amber-950/20 border-amber-800/60 focus:bg-slate-950 focus:ring-amber-500/30 text-amber-100'
                            : 'bg-amber-50/50 border-amber-300 focus:bg-white focus:ring-amber-400 text-amber-950'
                          : isDevRoute
                          ? 'bg-slate-950 border-slate-800 focus:bg-slate-950 focus:ring-violet-500/20 focus:border-violet-500 text-white placeholder-slate-500'
                          : 'bg-slate-50 border-slate-200 focus:bg-white focus:ring-purple-500/20 focus:border-purple-500 text-slate-900'
                      }`}
                    />

                    <div className="flex items-center justify-between gap-2">
                      <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                        isDevRoute
                          ? 'border-slate-800 hover:bg-slate-800 text-slate-300'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                      }`}>
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>Attach Files ({composerFiles.length}/5)</span>
                        <input
                          type="file"
                          multiple
                          accept=".png,.jpg,.jpeg,.pdf,.txt,.csv,.xlsx"
                          className="hidden"
                          onChange={handleFileChange}
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={isSending || (!composerBody.trim() && composerFiles.length === 0)}
                        className={`flex items-center gap-2 px-5 py-2 rounded-xl text-white font-semibold text-xs shadow-sm hover:shadow transition disabled:opacity-50 cursor-pointer ${
                          isInternalNote
                            ? 'bg-amber-600 hover:bg-amber-700'
                            : isDevRoute
                            ? 'bg-violet-600 hover:bg-violet-500'
                            : 'bg-purple-600 hover:bg-purple-700'
                        }`}
                      >
                        {isSending ? (
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>{isInternalNote ? 'Save Internal Note' : 'Send Public Reply'}</span>
                      </button>
                    </div>

                    {composerFiles.length > 0 && (
                      <div className={`text-[11px] flex items-center gap-2 ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>
                        <span>Attached:</span>
                        <span className={`font-semibold truncate max-w-sm ${isDevRoute ? 'text-slate-200' : 'text-slate-700'}`}>
                          {composerFiles.map((f) => f.name).join(', ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setComposerFiles([])}
                          className="text-rose-400 hover:underline text-[10px] cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </form>
                </div>
              </div>

              {/* Right Column: Ticket Controls & Metadata */}
              <div className={`w-full md:w-72 p-4 sm:p-5 space-y-5 overflow-y-auto ${
                isDevRoute ? 'bg-slate-950/80 border-l border-slate-800' : 'bg-slate-50'
              }`}>
                <div className="space-y-4">
                  <h3 className={`text-xs font-bold uppercase tracking-wider ${isDevRoute ? 'text-white' : 'text-slate-800'}`}>
                    Ticket Management
                  </h3>

                  {/* Hierarchical Auto-Mapping & Assignment */}
                  <div className={`p-3 rounded-xl border space-y-2 ${
                    isDevRoute ? 'bg-violet-950/30 border-violet-800/40' : 'bg-purple-50/50 border-purple-100'
                  }`}>
                    <div className="flex items-center justify-between">
                      <label className={`text-[11px] font-bold flex items-center gap-1.5 ${
                        isDevRoute ? 'text-violet-300' : 'text-purple-950'
                      }`}>
                        <ShieldCheck className={`w-3.5 h-3.5 ${isDevRoute ? 'text-violet-400' : 'text-[#753C8D]'}`} />
                        Auto-Mapped Assignee
                      </label>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                        isDevRoute ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/50' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        Role Hierarchy
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className={`text-xs font-bold ${isDevRoute ? 'text-white' : 'text-slate-800'}`}>
                        {ticketDetail?.ticket?.assignedSuperAdminName ||
                          (isDeveloper
                            ? 'Developer Oversight'
                            : isOwner
                            ? 'Platform Owner'
                            : 'Respected Super Admin')}
                      </div>
                      <div className={`text-[10px] font-medium ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>
                        {isDeveloper
                          ? 'Developer Oversight Mode: All Reports Visible'
                          : isOwner
                          ? 'Auto-Mapped to: Platform Owner Panel'
                          : ticketDetail?.ticket?.category === 'LOGIN' || ticketDetail?.ticket?.targetLevel === 'ADMIN'
                          ? 'Auto-Mapped to: Respected Organization Admin'
                          : 'Auto-Mapped to: Respected Super Admin'}
                      </div>
                    </div>

                    {isOwner && (
                      <div className={`pt-2 border-t space-y-1 ${isDevRoute ? 'border-slate-800' : 'border-purple-100/60'}`}>
                        <label className={`text-[10px] font-semibold block ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>
                          Assign to Super Admin
                        </label>
                        <select
                          value={editAssignedTo}
                          onChange={(e) => setEditAssignedTo(e.target.value)}
                          className={`w-full text-xs rounded-xl border px-2.5 py-1.5 focus:outline-none ${
                            isDevRoute
                              ? 'border-slate-800 bg-slate-900 text-slate-200 focus:ring-2 focus:ring-violet-500/20'
                              : 'border-slate-200 bg-white text-slate-700 focus:ring-2 focus:ring-purple-500/20'
                          }`}
                        >
                          <option value="">-- Auto-Mapped Portfolio --</option>
                          {superAdminsList.map((sa) => (
                            <option key={sa.id} value={sa.id}>
                              {sa.name} ({sa.email})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Suspension Appeal Details & Unsuspend Integration */}
                  {ticketDetail?.ticket?.isSuspensionAppeal && (
                    <div className={`p-3 rounded-xl border space-y-2.5 ${
                      isDevRoute ? 'bg-rose-950/25 border-rose-800/50' : 'bg-rose-50/60 border-rose-200'
                    }`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[11px] font-bold uppercase tracking-wide ${
                          isDevRoute ? 'text-rose-300' : 'text-rose-800'
                        }`}>
                          Suspension Appeal
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ticketDetail.ticket.accountStatus === 'SUSPENDED'
                            ? 'bg-rose-600 text-white'
                            : 'bg-emerald-600 text-white'
                        }`}>
                          {ticketDetail.ticket.accountStatus || 'UNKNOWN'}
                        </span>
                      </div>

                      <div className={`text-[11px] space-y-1 ${isDevRoute ? 'text-slate-300' : 'text-slate-700'}`}>
                        {ticketDetail.ticket.contactEmail && (
                          <div><strong>Contact Email:</strong> {ticketDetail.ticket.contactEmail}</div>
                        )}
                        {ticketDetail.ticket.contactPhone && (
                          <div><strong>Contact Phone:</strong> {ticketDetail.ticket.contactPhone}</div>
                        )}
                        {ticketDetail.ticket.suspensionReasonSnapshot && (
                          <div><strong>Suspension Reason:</strong> {ticketDetail.ticket.suspensionReasonSnapshot}</div>
                        )}
                        {ticketDetail.ticket.suspendedAtSnapshot && (
                          <div><strong>Suspended At:</strong> {new Date(ticketDetail.ticket.suspendedAtSnapshot).toLocaleString()}</div>
                        )}
                      </div>

                      {(isOwner || isDeveloper) && ticketDetail.ticket.accountStatus === 'SUSPENDED' && (
                        <button
                          type="button"
                          onClick={handleUnsuspendFromTicket}
                          className="w-full py-2 px-3 rounded-xl bg-[#85C041] hover:bg-[#73aa35] text-white font-bold text-xs shadow-xs transition cursor-pointer"
                        >
                          Unsuspend Super Admin Account
                        </button>
                      )}

                      {ticketDetail?.suspensionHistory?.length > 0 && (
                        <div className={`pt-2 border-t space-y-1.5 ${isDevRoute ? 'border-rose-800/40' : 'border-rose-200/80'}`}>
                          <div className={`text-[10px] font-bold uppercase ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>
                            Suspension Audit History
                          </div>
                          <div className="max-h-36 overflow-y-auto space-y-1.5">
                            {ticketDetail.suspensionHistory.map((ev) => (
                              <div key={ev.id} className={`text-[10px] p-1.5 rounded-lg ${isDevRoute ? 'bg-slate-900/80 text-slate-300' : 'bg-white text-slate-700 border border-rose-100'}`}>
                                <div className="font-bold">{ev.action}</div>
                                {ev.reason && <div className="truncate" title={ev.reason}>{ev.reason}</div>}
                                <div className="text-slate-400">{ev.createdAt ? new Date(ev.createdAt).toLocaleString() : ''}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Status */}
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>
                      Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className={`w-full text-xs rounded-xl border px-3 py-2 focus:outline-none ${
                        isDevRoute
                          ? 'border-slate-800 bg-slate-900 text-slate-200 focus:ring-2 focus:ring-violet-500/20'
                          : 'border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-purple-500/20'
                      }`}
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="AWAITING_USER_RESPONSE">AWAITING_USER_RESPONSE</option>
                      <option value="WAITING_ON_CUSTOMER">WAITING_ON_CUSTOMER</option>
                      <option value="ESCALATED">ESCALATED</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  </div>

                  {/* Priority */}
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>
                      Priority
                    </label>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value)}
                      className={`w-full text-xs rounded-xl border px-3 py-2 focus:outline-none ${
                        isDevRoute
                          ? 'border-slate-800 bg-slate-900 text-slate-200 focus:ring-2 focus:ring-violet-500/20'
                          : 'border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-purple-500/20'
                      }`}
                    >
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                    </select>
                  </div>

                  {/* Category */}
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>
                      Category
                    </label>
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className={`w-full text-xs rounded-xl border px-3 py-2 focus:outline-none ${
                        isDevRoute
                          ? 'border-slate-800 bg-slate-900 text-slate-200 focus:ring-2 focus:ring-violet-500/20'
                          : 'border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-purple-500/20'
                      }`}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleUpdateMeta}
                    disabled={isUpdatingMeta}
                    className={`w-full py-2 rounded-xl font-bold text-xs shadow-xs transition disabled:opacity-50 cursor-pointer ${
                      isDevRoute
                        ? 'bg-violet-600 hover:bg-violet-500 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {isUpdatingMeta ? 'Updating...' : 'Save Changes'}
                  </button>
                </div>

                {/* SLA & Timing Details */}
                <div className={`pt-4 border-t space-y-2.5 text-xs ${
                  isDevRoute ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'
                }`}>
                  <h4 className={`text-[11px] font-bold uppercase tracking-wider ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>
                    SLA & Activity
                  </h4>

                  <div>
                    <span className="text-[10px] text-slate-400 block">First Response</span>
                    <span className={`font-semibold ${isDevRoute ? 'text-slate-200' : 'text-slate-700'}`}>
                      {ticketDetail?.ticket?.firstResponseAt
                        ? new Date(ticketDetail.ticket.firstResponseAt).toLocaleString()
                        : 'Pending first reply'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 block">Resolved At</span>
                    <span className={`font-semibold ${isDevRoute ? 'text-slate-200' : 'text-slate-700'}`}>
                      {ticketDetail?.ticket?.resolvedAt
                        ? new Date(ticketDetail.ticket.resolvedAt).toLocaleString()
                        : 'Not resolved'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 block">Last Activity</span>
                    <span className={`font-semibold ${isDevRoute ? 'text-slate-200' : 'text-slate-700'}`}>
                      {ticketDetail?.ticket?.lastActivityAt
                        ? new Date(ticketDetail.ticket.lastActivityAt).toLocaleString()
                        : 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

