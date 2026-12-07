import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  IndianRupee,
  LayoutDashboard,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import api, { authStore } from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerDashboardView() {
  const auth = useAuth();
  const [adminsPage, setAdminsPage] = useState(0);
  const [adminsPageSize, setAdminsPageSize] = useState(10);
  const [adminsSearch, setAdminsSearch] = useState('');

  const [expiringPage, setExpiringPage] = useState(0);
  const [expiringPageSize, setExpiringPageSize] = useState(10);

  const isOwnerOrDev = Boolean(
    auth?.isOwner ||
    authStore.isOwner?.() ||
    authStore.getAccountType?.() === 'OWNER' ||
    authStore.getUser()?.accountType === 'OWNER' ||
    auth?.isDeveloper ||
    authStore.isDeveloper?.()
  );
  const user = auth?.user || authStore?.getUser?.();
  const accType = user?.accountType || authStore?.getAccountType?.();
  const isBlocked = !isOwnerOrDev && (accType === 'SUPER_ADMIN' || accType === 'ADMIN' || accType === 'USER' || auth?.isSuperAdmin);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['owner', 'dashboard'],
    queryFn: () => api.owner.dashboard(),
    enabled: !isBlocked,
    staleTime: 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse p-1" data-testid="owner-dashboard-loading">
        <div className="flex items-center justify-between">
          <div>
            <div className="h-6 w-56 bg-slate-200 rounded-md mb-2"></div>
            <div className="h-4 w-96 bg-slate-100 rounded-md"></div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="h-4 w-28 bg-slate-200 rounded"></div>
              <div className="h-8 w-20 bg-slate-300 rounded"></div>
              <div className="h-4 w-36 bg-slate-100 rounded"></div>
            </div>
          ))}
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-6 h-48"></div>
        <div className="bg-white border border-slate-200 rounded-2xl p-6 h-64"></div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl space-y-4" data-testid="owner-dashboard-error">
        <div className="flex items-center gap-3 text-rose-700">
          <AlertCircle className="w-6 h-6 shrink-0" />
          <div>
            <h2 className="text-base font-bold">Failed to load Owner Dashboard</h2>
            <p className="text-xs text-rose-600 mt-0.5">
              {error?.message || 'A network or server error occurred while retrieving business metrics.'}
            </p>
          </div>
        </div>
        <button
          onClick={() => refetch()}
          className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const activeAdmins = data?.adminCounts?.active ?? data?.activeAdmins ?? 0;
  const suspendedAdmins = data?.adminCounts?.suspended ?? data?.suspendedAdmins ?? 0;
  const expiredAdmins = data?.adminCounts?.expired ?? data?.expiredAdmins ?? 0;
  const superAdminCount = data?.superAdminCount ?? 0;
  const revenue30d = Number(data?.revenue30d ?? 0);
  const expiringSoonCount = data?.expiringSoonCount ?? data?.expiringIn30Days ?? 0;

  const statCards = [
    {
      label: 'Active Admins',
      value: activeAdmins,
      statusWord: 'Status: Active',
      statusClass: 'text-emerald-700 bg-emerald-100/70 border-emerald-200',
      icon: ShieldCheck,
      tone: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    },
    {
      label: 'Suspended Admins',
      value: suspendedAdmins,
      statusWord: 'Status: Suspended',
      statusClass: 'text-rose-700 bg-rose-100/70 border-rose-200',
      icon: ShieldAlert,
      tone: 'text-rose-600 bg-rose-50 border-rose-100',
    },
    {
      label: 'Expired Admins',
      value: expiredAdmins,
      statusWord: 'Status: Expired',
      statusClass: 'text-amber-800 bg-amber-100/70 border-amber-200',
      icon: AlertTriangle,
      tone: 'text-amber-600 bg-amber-50 border-amber-100',
    },
    {
      label: 'Super Admins',
      value: superAdminCount,
      statusWord: 'Role: Super Admin',
      statusClass: 'text-[#753C8D] bg-purple-100/70 border-purple-200',
      icon: Users,
      tone: 'text-[#753C8D] bg-purple-50 border-purple-100',
    },
    {
      label: '30-Day Platform Revenue',
      value: `₹${revenue30d.toLocaleString('en-IN')}`,
      statusWord: 'Period: Last 30 Days',
      statusClass: 'text-[#568127] bg-[#85C041]/15 border-[#85C041]/30',
      icon: IndianRupee,
      tone: 'text-[#85C041] bg-[#85C041]/10 border-[#85C041]/20',
    },
    {
      label: 'Expiring Soon (30 Days)',
      value: expiringSoonCount,
      statusWord: 'Status: Renewal Due',
      statusClass: 'text-orange-800 bg-orange-100/70 border-orange-200',
      icon: Clock,
      tone: 'text-orange-600 bg-orange-50 border-orange-100',
    },
  ];

  // Attention list: rows with a count of zero are strictly hidden
  const rawAttention = data?.attention || [];
  const activeAttention = rawAttention.filter((item) => Number(item?.count) > 0);

  const adminsPerSuperAdmin = data?.adminsPerSuperAdmin || [];
  const expiringSoonList = data?.expiringSoonList || [];

  // Filter & paginate Admins per Super Admin
  const filteredAdmins = adminsPerSuperAdmin.filter((sa) => {
    if (!adminsSearch.trim()) return true;
    const term = adminsSearch.toLowerCase();
    return (
      (sa.name && sa.name.toLowerCase().includes(term)) ||
      (sa.email && sa.email.toLowerCase().includes(term))
    );
  });
  const adminsTotalPages = Math.max(1, Math.ceil(filteredAdmins.length / adminsPageSize));
  const paginatedAdmins = filteredAdmins.slice(
    adminsPage * adminsPageSize,
    (adminsPage + 1) * adminsPageSize
  );

  // Paginate Expiring Soon Subscriptions
  const expiringTotalPages = Math.max(1, Math.ceil(expiringSoonList.length / expiringPageSize));
  const paginatedExpiring = expiringSoonList.slice(
    expiringPage * expiringPageSize,
    (expiringPage + 1) * expiringPageSize
  );

  return (
    <div className="space-y-6" data-testid="owner-dashboard-view">
      {/* Header */}
      <PageSectionHeader
        icon={LayoutDashboard}
        title="Owner Business Dashboard"
        description="Real-time platform business metrics, Super Admin workload distribution, and action-required items."
        actions={<>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-lg shadow-xs transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#753C8D]' : ''}`} />
          {isFetching ? 'Refreshing...' : 'Refresh'}
        </button>
        </>}
      />

      {/* Primary Business KPIs (Stat Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-4" data-testid="owner-stat-cards">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white border border-slate-200 rounded-2xl p-4.5 flex flex-col justify-between shadow-xs hover:border-slate-300 transition-colors"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{card.label}</div>
                  <div className="text-2xl font-black text-slate-900 mt-1">{card.value}</div>
                </div>
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${card.tone}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>

              {/* Status word next to every colour */}
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${card.statusClass}`}
                >
                  {card.statusWord}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Attention Section */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs" data-testid="owner-attention-section">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Items Requiring Attention
            </h2>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            {activeAttention.length > 0
              ? `${activeAttention.length} active issue${activeAttention.length > 1 ? 's' : ''}`
              : 'All clear'}
          </span>
        </div>

        {activeAttention.length === 0 ? (
          <div className="p-6 text-center" data-testid="owner-attention-empty">
            <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-2 border border-emerald-100">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-slate-700">All Clear — No Items Require Action</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Status: Operational. Super Admins, assignments, support tickets, and payments are healthy.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100" data-testid="owner-attention-list">
            {activeAttention.map((item) => (
              <div
                key={item.type}
                className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">{item.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                      <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        Status: Attention Required
                      </span>
                      <span>•</span>
                      <span className="font-semibold text-slate-700">{item.count} flagged</span>
                    </div>
                  </div>
                </div>
              
                <Link
                  to={item.link}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-[#753C8D] text-xs font-bold rounded-lg border border-purple-200 transition-colors shrink-0"
                >
                  <span>Resolve</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Two Column Layout: Admins per Super Admin & Expiring Soon Subscriptions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Admins per Super Admin */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs flex flex-col justify-between">
          <div>
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#753C8D]" />
                <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Admins per Super Admin
                </h2>
              </div>
            </div>

            {/* Optional search when there are more than 5 super admins */}
            {adminsPerSuperAdmin.length > 5 && (
              <div className="px-5 py-2 border-b border-slate-100 bg-slate-50/50 flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  placeholder="Filter super admins by name or email..."
                  value={adminsSearch}
                  onChange={(e) => {
                    setAdminsSearch(e.target.value);
                    setAdminsPage(0);
                  }}
                  className="w-full text-xs bg-transparent border-none outline-none text-slate-700 placeholder-slate-400"
                />
                {adminsSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setAdminsSearch('');
                      setAdminsPage(0);
                    }}
                    className="text-[10px] font-semibold text-slate-400 hover:text-slate-600 px-1 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3">Super Admin</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3 text-right">Managed Admins</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedAdmins.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                        {adminsSearch ? 'No Super Admins match your filter.' : 'No Super Admins registered yet.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedAdmins.map((sa) => (
                      <tr key={sa.superAdminId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3 font-bold text-slate-900">{sa.name}</td>
                        <td className="px-4 py-3 text-slate-600">{sa.email}</td>
                        <td className="px-4 py-3 text-right">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-[#753C8D] border border-purple-100">
                            {sa.adminCount} Admin{sa.adminCount === 1 ? '' : 's'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination Footer */}
          {filteredAdmins.length > 0 && (
            <div className="px-4 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
              <div className="text-[11px]">
                Showing{' '}
                <span className="font-semibold text-slate-800">
                  {adminsPage * adminsPageSize + 1}–{Math.min((adminsPage + 1) * adminsPageSize, filteredAdmins.length)}
                </span>{' '}
                of <span className="font-semibold text-slate-800">{filteredAdmins.length}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500">Show:</span>
                <select
                  aria-label="Set page limit for Admins per Super Admin"
                  value={adminsPageSize}
                  onChange={(e) => {
                    setAdminsPageSize(Number(e.target.value));
                    setAdminsPage(0);
                  }}
                  className="mr-2 px-2 py-1 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700 outline-none focus:ring-1 focus:ring-[#753C8D] focus:border-[#753C8D] cursor-pointer"
                >
                  <option value={5}>5 / page</option>
                  <option value={10}>10 / page</option>
                  <option value={20}>20 / page</option>
                  <option value={50}>50 / page</option>
                </select>
                <button
                  type="button"
                  disabled={adminsPage <= 0}
                  onClick={() => setAdminsPage((p) => Math.max(0, p - 1))}
                  className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  title="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-semibold text-slate-700 px-1">
                  Page {adminsPage + 1} of {adminsTotalPages}
                </span>
                <button
                  type="button"
                  disabled={adminsPage + 1 >= adminsTotalPages}
                  onClick={() => setAdminsPage((p) => p + 1)}
                  className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  title="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Expiring Soon Subscriptions (Next 30 Days) */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs flex flex-col justify-between">
          <div>
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-orange-600" />
                <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Subscriptions Expiring Soon
                </h2>
              </div>

              <div className="flex items-center gap-3">
                {/* Page limit selector */}
                {expiringSoonList.length > 5 && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-600">
                    <span className="text-[11px] font-medium text-slate-500">Show:</span>
                    <select
                      aria-label="Set page limit for Expiring Soon Subscriptions"
                      value={expiringPageSize}
                      onChange={(e) => {
                        setExpiringPageSize(Number(e.target.value));
                        setExpiringPage(0);
                      }}
                      className="px-2 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 outline-none focus:ring-1 focus:ring-[#753C8D] focus:border-[#753C8D] cursor-pointer"
                    >
                      <option value={5}>5 / page</option>
                      <option value={10}>10 / page</option>
                      <option value={20}>20 / page</option>
                      <option value={50}>50 / page</option>
                    </select>
                  </div>
                )}

                <span className="text-[11px] font-semibold text-slate-500">
                  Next 30 Days ({expiringSoonCount})
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3">Admin / Organization</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Expiry Date</th>
                    <th className="px-4 py-3 text-right">Days Left</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedExpiring.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-1">
                          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                          <span className="font-semibold text-slate-600">Status: Clear</span>
                          <span className="text-[11px] text-slate-400">No subscriptions expiring within the next 30 days.</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedExpiring.map((item) => (
                      <tr key={item.orgId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{item.adminName}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Building2 className="w-3 h-3 text-slate-400" />
                            <span>{item.orgName}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                            {item.plan}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 font-mono text-[11px]">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            <span>{item.validUntil}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
                            Status: {item.daysRemaining}d left
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination Footer */}
          {expiringSoonList.length > expiringPageSize && (
            <div className="px-4 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
              <div className="text-[11px]">
                Showing{' '}
                <span className="font-semibold text-slate-800">
                  {expiringPage * expiringPageSize + 1}–{Math.min((expiringPage + 1) * expiringPageSize, expiringSoonList.length)}
                </span>{' '}
                of <span className="font-semibold text-slate-800">{expiringSoonList.length}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={expiringPage <= 0}
                  onClick={() => setExpiringPage((p) => Math.max(0, p - 1))}
                  className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  title="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-semibold text-slate-700 px-1">
                  Page {expiringPage + 1} of {expiringTotalPages}
                </span>
                <button
                  type="button"
                  disabled={expiringPage + 1 >= expiringTotalPages}
                  onClick={() => setExpiringPage((p) => p + 1)}
                  className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  title="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
