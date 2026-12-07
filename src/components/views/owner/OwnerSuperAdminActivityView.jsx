import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Building,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  FileText,
  Globe,
  RefreshCw,
  Search,
  ShieldAlert,
  Terminal,
  User,
  X,
  XCircle
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

// Clean IP formatting (e.g. ::1 or 0:0:0:0:0:0:0:1 -> 127.0.0.1 (Local))
const formatIp = (ip) => {
  if (!ip) return '127.0.0.1';
  if (ip === '0:0:0:0:0:0:0:1' || ip === '::1' || ip === '127.0.0.1') return '127.0.0.1 (Local)';
  return ip;
};

// Action badge styling
const getActionBadgeStyle = (action, isDenied) => {
  if (isDenied) return 'bg-rose-50 text-rose-700 border border-rose-200';
  if (action?.includes('LOGIN')) return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
  if (action?.includes('LOGOUT')) return 'bg-slate-100 text-slate-600 border border-slate-200';
  if (action?.includes('CREATE')) return 'bg-blue-50 text-blue-700 border border-blue-200';
  if (action?.includes('SETUP')) return 'bg-purple-50 text-purple-700 border border-purple-200';
  if (action?.includes('PASSWORD') || action?.includes('SUSPEND')) return 'bg-amber-50 text-amber-700 border border-amber-200';
  return 'bg-slate-50 text-slate-700 border border-slate-200';
};

// Target and associated email extraction
const extractTargetDisplay = (entry) => {
  const emailRegex = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/;
  let email = null;
  if (entry.reason && emailRegex.test(entry.reason)) {
    const match = entry.reason.match(emailRegex);
    if (match) email = match[1];
  }
  if (!email && entry.metadata) {
    try {
      const parsed = typeof entry.metadata === 'string' ? JSON.parse(entry.metadata) : entry.metadata;
      email = parsed?.targetEmail || parsed?.email || parsed?.actorEmail;
    } catch (e) {}
  }
  return {
    type: entry.targetType || 'SYSTEM',
    email,
    id: entry.targetId,
  };
};

export default function OwnerSuperAdminActivityView() {
  const queryClient = useQueryClient();

  const [searchParams, setSearchParams] = useSearchParams();
  const urlSaId = searchParams.get('superAdminId') || searchParams.get('id');

  // Default to URL param if provided, otherwise 'ALL' (combined live trail across all super admins)
  const [selectedSuperAdminId, setSelectedSuperAdminId] = useState(urlSaId || 'ALL');
  const [actionFilter, setActionFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'denied'
  const [page, setPage] = useState(0);
  const pageSize = 20;

  // Sync state if URL search param changes
  useEffect(() => {
    if (urlSaId && urlSaId !== selectedSuperAdminId) {
      setSelectedSuperAdminId(urlSaId);
    }
  }, [urlSaId]);

  // Interactive states
  const [selectedLog, setSelectedLog] = useState(null);
  const [copiedField, setCopiedField] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [saSearch, setSaSearch] = useState('');

  // Close modal on ESC key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedLog(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // 1. Fetch Super Admins for selector
  const {
    data: superAdminsResponse,
    isLoading: loadingSuperAdmins,
    refetch: refetchSuperAdmins,
  } = useQuery({
    queryKey: ['owner', 'super-admins', 'selector-list'],
    queryFn: () => api.owner.superAdmins.list({ size: 100 }),
  });

  const superAdmins = useMemo(() => {
    return Array.isArray(superAdminsResponse)
      ? superAdminsResponse
      : superAdminsResponse?.content || superAdminsResponse?.items || [];
  }, [superAdminsResponse]);

  // Sort super admins: primary / most recently active / highest admin count first
  const sortedSuperAdmins = useMemo(() => {
    return [...superAdmins].sort((a, b) => {
      if (a.isPrimary && !b.isPrimary) return -1;
      if (!a.isPrimary && b.isPrimary) return 1;
      const aScore = (a.lastActiveAt ? 10 : 0) + (a.adminCount || 0);
      const bScore = (b.lastActiveAt ? 10 : 0) + (b.adminCount || 0);
      if (bScore !== aScore) return bScore - aScore;
      return 0;
    });
  }, [superAdmins]);

  // Ensure selectedSuperAdminId is never left empty
  useEffect(() => {
    if (!selectedSuperAdminId) {
      setSelectedSuperAdminId('ALL');
    }
  }, [selectedSuperAdminId]);

  const effectiveSaId = selectedSuperAdminId || 'ALL';

  // 2. Fetch selected Super Admin's activity (with real-time polling every 4 seconds)
  const fromIso = dateFrom ? `${dateFrom}T00:00:00Z` : undefined;
  const toIso = dateTo ? `${dateTo}T23:59:59Z` : undefined;

  const {
    data: activityData,
    isLoading: loadingActivity,
    isFetching: isFetchingActivity,
    refetch: refetchActivity,
  } = useQuery({
    queryKey: [
      'owner',
      'super-admin-activity',
      effectiveSaId,
      { actionFilter, fromIso, toIso, page, pageSize },
    ],
    queryFn: () =>
      api.owner.superAdmins.activity(effectiveSaId, {
        action: actionFilter || undefined,
        from: fromIso,
        to: toIso,
        page,
        size: pageSize,
      }),
    enabled: true,
    refetchInterval: 4000,
    refetchOnWindowFocus: true,
  });

  const currentSa = useMemo(() => {
    if (effectiveSaId === 'ALL') {
      return { id: 'ALL', name: 'All Super Admins', email: 'platform-wide', status: 'ACTIVE' };
    }
    return (
      sortedSuperAdmins.find((sa) => sa.id === effectiveSaId) || {
        id: effectiveSaId,
        name: activityData?.name || 'Super Admin',
        email: activityData?.email || '—',
        status: activityData?.status || 'ACTIVE',
      }
    );
  }, [effectiveSaId, sortedSuperAdmins, activityData]);

  const actionsPage = activityData?.actions;
  const actionsList = actionsPage?.content || [];
  const deniedRequests = activityData?.deniedRequests || [];

  const displayedList = activeTab === 'denied' ? deniedRequests : actionsList;
  const totalElements =
    activeTab === 'denied'
      ? deniedRequests.length
      : actionsPage?.totalElements ?? actionsList.length;
  const totalPages =
    activeTab === 'denied' ? 1 : actionsPage?.totalPages ?? Math.ceil(totalElements / pageSize);

  // Copy helper
  const copyToClipboard = (text, fieldKey) => {
    if (!text) return;
    navigator.clipboard?.writeText(typeof text === 'string' ? text : JSON.stringify(text, null, 2));
    setCopiedField(fieldKey);
    setTimeout(() => {
      setCopiedField((cur) => (cur === fieldKey ? null : cur));
    }, 2000);
  };

  // Date Presets
  const applyDatePreset = (preset) => {
    const now = new Date();
    const formatDate = (d) => d.toISOString().split('T')[0];
    setPage(0);

    if (preset === 'ALL') {
      setDateFrom('');
      setDateTo('');
    } else if (preset === 'TODAY') {
      const todayStr = formatDate(now);
      setDateFrom(todayStr);
      setDateTo(todayStr);
    } else if (preset === '7D') {
      const past = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      setDateFrom(formatDate(past));
      setDateTo(formatDate(now));
    } else if (preset === '30D') {
      const past = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      setDateFrom(formatDate(past));
      setDateTo(formatDate(now));
    }
  };

  // Export CSV handler
  const handleExportCsv = () => {
    if (!displayedList || displayedList.length === 0) return;
    const headers = ['Timestamp', 'Action', 'Result', 'TargetType', 'TargetId', 'IP', 'Reason'];
    const rows = displayedList.map((entry) => [
      entry.createdAt || '',
      `"${(entry.action || '').replace(/"/g, '""')}"`,
      entry.result || (entry.action === 'PERMISSION_DENIED' ? 'DENIED' : 'SUCCESS'),
      `"${(entry.targetType || 'SYSTEM').replace(/"/g, '""')}"`,
      `"${(entry.targetId || '').replace(/"/g, '""')}"`,
      formatIp(entry.ip),
      `"${(entry.reason || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `super_admin_activity_${currentSa?.email || 'sa'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header & Super Admin Picker */}
      <PageSectionHeader
        icon={Activity}
        title="Super Admin Activity & Audit Trail"
        description="Track individual Super Admin operations, customer creations, and permission-denied security events."
        actions={<>
          <label className="text-xs font-bold text-slate-600">Inspect Super Admin:</label>
          <div className="relative">
            <select
              value={effectiveSaId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedSuperAdminId(nextId);
                setPage(0);
                if (nextId === 'ALL') {
                  searchParams.delete('superAdminId');
                  searchParams.delete('id');
                } else {
                  searchParams.set('superAdminId', nextId);
                }
                setSearchParams(searchParams, { replace: true });
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white text-slate-800 font-semibold shadow-xs outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] max-w-xs md:max-w-md truncate"
            >
              <option value="ALL">All Super Admins (Combined Live Trail)</option>
              {loadingSuperAdmins && sortedSuperAdmins.length === 0 ? (
                <option value="" disabled>Loading Super Admins...</option>
              ) : null}
              {sortedSuperAdmins.map((sa) => (
                <option key={sa.id} value={sa.id}>
                  {sa.name || sa.fullName || sa.username || sa.email} ({sa.email}) - {sa.status || 'ACTIVE'}
                  {sa.isPrimary ? ' ★ [Primary]' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Real-time Live Badge */}
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold shadow-2xs"
            title="Real-time live audit trail with automatic background updates"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Live Logs</span>
          </div>

          {/* Manual Refresh */}
          <button
            type="button"
            onClick={() => {
              refetchActivity();
              refetchSuperAdmins();
            }}
            disabled={loadingActivity || isFetchingActivity}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-2xs disabled:opacity-50"
            title="Refresh live activity feed"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                isFetchingActivity ? 'animate-spin text-[#753C8D]' : 'text-slate-500'
              }`}
            />
            <span>Refresh</span>
          </button>
        </>}
      />

      {/* Feedback Banner */}
      {feedback && (
        <div className="p-3.5 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-500 hover:text-emerald-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400" /> Last Login
          </div>
          <div className="text-sm font-black text-slate-900 mt-1 truncate">
            {activityData?.lastLoginAt
              ? new Date(activityData.lastLoginAt).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : effectiveSaId === 'ALL'
              ? 'Multi-Account Live Trail'
              : 'Never Logged In'}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Account Status: {effectiveSaId === 'ALL' ? 'PLATFORM LIVE' : (activityData?.status || currentSa?.status || 'ACTIVE')}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5 text-[#753C8D]" /> Admins Created
          </div>
          <div className="text-xl font-black text-[#753C8D] mt-1">
            {activityData?.adminsCreated ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Historical created accounts</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-emerald-500" /> Currently Owned
          </div>
          <div className="text-xl font-black text-slate-900 mt-1">
            {activityData?.adminsCurrentlyOwned ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Assigned customer accounts</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-slate-400" /> Actions Taken
          </div>
          <div className="text-xl font-black text-slate-900 mt-1">
            {activityData?.actions?.totalElements ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Audit log entries recorded</div>
        </div>

        <div
          className={`border rounded-2xl p-4 shadow-xs ${
            (activityData?.deniedCount ?? 0) > 0
              ? 'bg-rose-50/50 border-rose-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="text-[11px] font-bold uppercase flex items-center gap-1.5 text-rose-600">
            <ShieldAlert className="w-3.5 h-3.5" /> Denied Requests
          </div>
          <div
            className={`text-xl font-black mt-1 ${
              (activityData?.deniedCount ?? 0) > 0 ? 'text-rose-700' : 'text-slate-400'
            }`}
          >
            {activityData?.deniedCount ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Missing permission attempts</div>
        </div>
      </div>

      {/* Tabs and Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
          {/* Tabs */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-[#753C8D] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Actions ({activityData?.actions?.totalElements ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('denied')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'denied'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Denied Requests ({activityData?.deniedCount ?? 0})
            </button>
          </div>

          {/* Action, Date Presets, and Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'all' && (
              <>
                {/* Action Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filter by action..."
                    value={actionFilter}
                    onChange={(e) => {
                      setActionFilter(e.target.value);
                      setPage(0);
                    }}
                    className="pl-8 pr-2.5 py-1 rounded-xl border border-slate-200 text-xs w-36 outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]"
                  />
                </div>

                {/* Quick Date Chips */}
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl">
                  {[
                    { label: 'All Time', val: 'ALL' },
                    { label: 'Today', val: 'TODAY' },
                    { label: '7D', val: '7D' },
                    { label: '30D', val: '30D' },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => applyDatePreset(p.val)}
                      className="px-2 py-0.5 text-[11px] font-semibold rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 transition cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {/* Date From */}
                <div className="flex items-center gap-1 text-xs text-slate-500">
                  <span>From:</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setPage(0);
                    }}
                    className="px-2 py-1 rounded-xl border border-slate-200 text-xs bg-white text-slate-700 outline-none"
                  />
                </div>

                {/* Date To */}
                <div className="flex items-center gap-1 text-xs text-slate-500">
                  <span>To:</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setPage(0);
                    }}
                    className="px-2 py-1 rounded-xl border border-slate-200 text-xs bg-white text-slate-700 outline-none"
                  />
                </div>

                {(actionFilter || dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActionFilter('');
                      setDateFrom('');
                      setDateTo('');
                      setPage(0);
                    }}
                    className="text-xs text-slate-400 hover:text-slate-600 underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </>
            )}

            {displayedList.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-2.5 py-1 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ml-auto"
                title="Export visible activity logs to CSV"
              >
                <Download className="w-3 h-3" />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* Activity Table with Fixed Column Clamping */}
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs table-fixed">
            <colgroup>
              <col className="w-40" />
              <col className="w-48" />
              <col className="w-28" />
              <col className="w-44" />
              <col className="w-32" />
              <col className="w-auto" />
              <col className="w-20" />
            </colgroup>
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Result</th>
                <th className="px-4 py-2.5">Target</th>
                <th className="px-4 py-2.5">IP Address</th>
                <th className="px-4 py-2.5">Reason / Details</th>
                <th className="px-4 py-2.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingActivity ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 text-[#753C8D] animate-spin" />
                      <span>Loading activity logs...</span>
                    </div>
                  </td>
                </tr>
              ) : displayedList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <div className="max-w-md mx-auto space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center mx-auto">
                        <Activity className="w-6 h-6" />
                      </div>
                      <div className="text-slate-800 font-bold text-sm">
                        {activeTab === 'denied'
                          ? 'No permission denied events found for this Super Admin.'
                          : 'No activity logs found for the selected criteria.'}
                      </div>
                      <p className="text-xs text-slate-500">
                        {activeTab === 'denied'
                          ? 'This Super Admin has not triggered any unauthorized access or security violations.'
                          : `No actions recorded yet for ${currentSa?.name || 'this Super Admin'}. Live administrative events will appear here in real time.`}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                displayedList.map((entry, idx) => {
                  const isDenied =
                    entry.result === 'DENIED' || entry.action === 'PERMISSION_DENIED';
                  const targetInfo = extractTargetDisplay(entry);
                  const formattedIp = formatIp(entry.ip);

                  return (
                    <tr
                      key={entry.id || idx}
                      onClick={() => setSelectedLog(entry)}
                      className={`cursor-pointer transition-colors group ${
                        isDenied
                          ? 'bg-rose-50/30 hover:bg-rose-100/40'
                          : 'hover:bg-[#753C8D]/5'
                      }`}
                      title="Click to view full audit log details"
                    >
                      <td className="px-4 py-3 text-slate-500 font-mono text-[11px] whitespace-nowrap truncate">
                        {entry.createdAt
                          ? new Date(entry.createdAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })
                          : '—'}
                      </td>

                      <td className="px-4 py-3 truncate" title={entry.action}>
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-mono text-[11px] font-bold ${getActionBadgeStyle(
                            entry.action,
                            isDenied
                          )}`}
                        >
                          {entry.action}
                        </span>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isDenied
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isDenied ? (
                            <XCircle className="w-3 h-3 text-rose-600" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          )}
                          {entry.result || (isDenied ? 'DENIED' : 'SUCCESS')}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-slate-700 truncate max-w-[220px]">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 truncate">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-mono font-bold shrink-0">
                            {targetInfo.type}
                          </span>
                          {targetInfo.email && (
                            <span className="text-xs text-slate-700 font-medium truncate" title={targetInfo.email}>
                              {targetInfo.email}
                            </span>
                          )}
                        </div>
                        {targetInfo.id && (!targetInfo.email || targetInfo.id !== targetInfo.email) && (
                          <div className="text-[10px] text-slate-400 font-mono truncate" title={targetInfo.id}>
                            {targetInfo.id}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500 truncate" title={entry.ip}>
                        {formattedIp}
                      </td>

                      <td className="px-4 py-3 text-slate-600 truncate" title={entry.reason || '—'}>
                        {entry.reason || '—'}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <span className="text-[11px] font-bold text-[#753C8D] group-hover:underline flex items-center justify-end gap-0.5">
                          Inspect
                          <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {/* Pagination Footer */}
          {activeTab === 'all' && (
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <div>
                Showing <span className="font-bold text-slate-700">{displayedList.length}</span> of{' '}
                <span className="font-bold text-slate-700">{totalElements}</span> audit entries
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 0 || loadingActivity}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span>
                  Page {page + 1} of {Math.max(1, totalPages)}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages - 1 || loadingActivity}
                  onClick={() => setPage((p) => p + 1)}
                  className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Comprehensive Log Detail Modal (Click any row/field to inspect) */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setSelectedLog(null)}
          role="dialog"
          aria-modal="true"
          data-testid="log-detail-modal"
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(ev) => ev.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center shrink-0">
                  <Terminal className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-black text-slate-900">
                      Super Admin Activity Log Details
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        (selectedLog.result || 'SUCCESS') === 'SUCCESS' &&
                        selectedLog.action !== 'PERMISSION_DENIED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {selectedLog.result ||
                        (selectedLog.action === 'PERMISSION_DENIED' ? 'DENIED' : 'SUCCESS')}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-500 mt-0.5">
                    Action:{' '}
                    <span className="font-bold text-slate-700">{selectedLog.action}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition cursor-pointer"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700">
              {/* Structured Metadata Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Super Admin Info */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#753C8D]" /> Super Admin / Actor
                  </div>
                  <div className="font-semibold text-slate-900 break-all text-xs">
                    {currentSa?.name || 'Super Admin'} ({currentSa?.email || selectedLog.actorEmail || 'alice@example.com'})
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-2">
                    <span>
                      Role: <strong className="text-slate-700">SUPER_ADMIN</strong> (Level 2)
                    </span>
                  </div>
                  {selectedLog.ip && (
                    <div className="text-[11px] font-mono text-slate-500 flex items-center justify-between">
                      <span>IP: {formatIp(selectedLog.ip)}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(formatIp(selectedLog.ip), 'ip')}
                        className="text-[10px] text-[#753C8D] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        {copiedField === 'ip' ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedField === 'ip' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Target & Scope */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#85C041]" /> Target & Scope
                  </div>
                  <div className="font-semibold text-slate-900 break-all text-xs font-mono">
                    {selectedLog.targetType || 'SYSTEM'}
                  </div>
                  {selectedLog.targetId && (
                    <div className="text-[11px] font-mono text-slate-500 flex items-center justify-between">
                      <span className="truncate max-w-[180px]" title={selectedLog.targetId}>
                        ID: {selectedLog.targetId}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(selectedLog.targetId, 'targetId')}
                        className="text-[10px] text-[#753C8D] hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
                      >
                        {copiedField === 'targetId' ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedField === 'targetId' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Timestamp & Timing */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5 md:col-span-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-500" /> Timestamp
                  </div>
                  <div className="font-semibold text-slate-900 text-xs">
                    {selectedLog.createdAt
                      ? new Date(selectedLog.createdAt).toLocaleString([], {
                          dateStyle: 'full',
                          timeStyle: 'medium',
                        })
                      : '—'}
                  </div>
                  {selectedLog.createdAt && (
                    <div className="text-[10px] font-mono text-slate-400">
                      ISO: {selectedLog.createdAt}
                    </div>
                  )}
                </div>
              </div>

              {/* Full Reason / Details Console */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#753C8D]" /> Full Reason / Details
                  </label>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(selectedLog.reason || '—', 'reason')}
                    className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                  >
                    {copiedField === 'reason' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy Reason</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="bg-slate-950 text-slate-200 font-mono text-[11px] p-4 rounded-xl border border-slate-800 break-all whitespace-pre-wrap select-text leading-relaxed max-h-56 overflow-y-auto shadow-inner">
                  {selectedLog.reason || (
                    <span className="text-slate-500 italic">
                      No additional reason or description recorded for this entry.
                    </span>
                  )}
                </div>
              </div>

              {/* Metadata JSON if available */}
              {(selectedLog.metadata || selectedLog.metadataJson) && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-[#85C041]" /> Extended Metadata
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard(
                          selectedLog.metadata || selectedLog.metadataJson,
                          'metadata'
                        )
                      }
                      className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      {copiedField === 'metadata' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-700">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Metadata</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="bg-slate-900 text-amber-200 font-mono text-[11px] p-3 rounded-xl border border-slate-800 break-all whitespace-pre-wrap select-text overflow-x-auto max-h-40">
                    {(() => {
                      const raw = selectedLog.metadata || selectedLog.metadataJson;
                      try {
                        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
                        return JSON.stringify(parsed, null, 2);
                      } catch {
                        return String(raw);
                      }
                    })()}
                  </pre>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => copyToClipboard(JSON.stringify(selectedLog, null, 2), 'full')}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                {copiedField === 'full' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied Full JSON</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Full Log (JSON)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
