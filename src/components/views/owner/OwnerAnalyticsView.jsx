import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  HelpCircle,
  IndianRupee,
  TrendingUp,
  Users,
  UserX,
  LineChart
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../../services/api';
import PlatformAnalyticsView from '../superadmin/PlatformAnalyticsView';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerAnalyticsView() {
  const [tab, setTab] = useState('platform'); // 'platform' | 'bySuperAdmin'
  const [metricView, setMetricView] = useState('mrr'); // 'mrr' | 'admins'

  const { data: rowsData, isLoading } = useQuery({
    queryKey: ['owner', 'analytics', 'by-super-admin'],
    queryFn: () => api.owner.analytics.bySuperAdmin(),
    enabled: tab === 'bySuperAdmin',
  });

  const rows = useMemo(() => (Array.isArray(rowsData) ? rowsData : []), [rowsData]);

  const [portfolioPage, setPortfolioPage] = useState(0);
  const [portfolioPageSize, setPortfolioPageSize] = useState(10);

  const totalPortfolioPages = Math.ceil(rows.length / portfolioPageSize) || 1;
  const paginatedRows = useMemo(() => {
    const start = portfolioPage * portfolioPageSize;
    return rows.slice(start, start + portfolioPageSize);
  }, [rows, portfolioPage, portfolioPageSize]);

  // Aggregate totals
  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        activeAdmins: acc.activeAdmins + Number(r.activeAdmins || 0),
        churnedAdmins: acc.churnedAdmins + Number(r.churnedAdmins || 0),
        newAdminsThisMonth: acc.newAdminsThisMonth + Number(r.newAdminsThisMonth || 0),
        mrr: acc.mrr + Number(r.mrr || 0),
        arr: acc.arr + Number(r.arr || 0),
      }),
      { activeAdmins: 0, churnedAdmins: 0, newAdminsThisMonth: 0, mrr: 0, arr: 0 }
    );
  }, [rows]);

  // Chart data
  const chartData = useMemo(() => {
    return rows.map((r) => ({
      name: r.name ? (r.name.length > 12 ? r.name.substring(0, 10) + '...' : r.name) : 'Direct',
      fullName: r.name || 'Unassigned',
      activeAdmins: Number(r.activeAdmins || 0),
      churnedAdmins: Number(r.churnedAdmins || 0),
      mrr: Number(r.mrr || 0),
      arr: Number(r.arr || 0),
    }));
  }, [rows]);

  return (
    <div className="space-y-4">
      <PageSectionHeader
        icon={BarChart3}
        title="Business Analytics"
        description="Platform revenue, growth and churn, overall and broken down by Super Admin."
        tabs={[
          { id: 'platform', label: 'Platform Overview', icon: LineChart },
          { id: 'bySuperAdmin', label: 'By Super Admin', icon: Users },
        ]}
        activeTab={tab}
        onTabChange={setTab}
        tabsLabel="Analytics views"
        actions={tab === 'bySuperAdmin' ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-500 font-medium hidden sm:inline-flex items-center gap-1">
              <Calendar className="w-3 h-3 text-slate-400" /> Past 12 Months
            </span>
            <a
              href={api.owner.analytics.bySuperAdminExportUrl('csv')}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 shadow-xs"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </a>
            <a
              href={api.owner.analytics.bySuperAdminExportUrl('xlsx')}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 shadow-xs"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel
            </a>
          </div>
        ) : null}
      />

      {tab === 'platform' ? (
        <>
          <PlatformAnalyticsView embedded />
          <PlatformMetricDefinitionsFooter />
        </>
      ) : (
        <div className="space-y-4">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider">Total MRR</span>
                <IndianRupee className="w-4 h-4 text-[#753C8D]" />
              </div>
              <div className="text-xl font-black text-slate-900 mt-1">
                ₹{Number(totals.mrr).toLocaleString('en-IN')}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Monthly recurring run rate</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider">Total ARR</span>
                <TrendingUp className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-xl font-black text-slate-900 mt-1">
                ₹{Number(totals.arr).toLocaleString('en-IN')}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Annual recurring run rate</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider">Active Admins</span>
                <Users className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-black text-emerald-700 mt-1">
                {totals.activeAdmins}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Across all Super Admins</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider">Churned Admins</span>
                <UserX className="w-4 h-4 text-rose-500" />
              </div>
              <div className="text-xl font-black text-rose-600 mt-1">
                {totals.churnedAdmins}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Expired / Suspended</div>
            </div>
          </div>

          {/* Comparison Bar Chart */}
          {chartData.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Super Admin Distribution & Performance
                  </h3>
                  <p className="text-[11px] text-slate-500">Compare active portfolio and recurring revenue</p>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setMetricView('mrr')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                      metricView === 'mrr' ? 'bg-white text-[#753C8D] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Revenue (MRR)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMetricView('admins')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                      metricView === 'admins' ? 'bg-white text-[#753C8D] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Admin Count
                  </button>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {metricView === 'mrr' ? (
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v >= 1000 ? `${(v/1000).toFixed(0)}k` : v}`} />
                      <Tooltip formatter={(value) => [`₹${Number(value).toLocaleString('en-IN')}`, 'MRR']} />
                      <Bar dataKey="mrr" fill="#6366f1" radius={[4, 4, 0, 0]} name="MRR (₹)" />
                    </BarChart>
                  ) : (
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="activeAdmins" fill="#10b981" radius={[4, 4, 0, 0]} name="Active Admins" />
                      <Bar dataKey="churnedAdmins" fill="#f43f5e" radius={[4, 4, 0, 0]} name="Churned Admins" />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Exact Value Breakdown Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Super Admin Portfolio Breakdown</span>
              <span className="text-[11px] text-slate-500 font-mono">{rows.length} records</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/50 text-slate-500 uppercase text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Super Admin</th>
                    <th className="px-4 py-3 text-right">Active Admins</th>
                    <th className="px-4 py-3 text-right">Churned Admins</th>
                    <th className="px-4 py-3 text-right">New (Month)</th>
                    <th className="px-4 py-3 text-right">MRR</th>
                    <th className="px-4 py-3 text-right">ARR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading breakdown...</td></tr>
                  ) : paginatedRows.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No Super Admin data.</td></tr>
                  ) : (
                    paginatedRows.map((r, idx) => (
                      <tr key={r.superAdminId || `unassigned-${idx}`} className="hover:bg-slate-50 transition">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{r.name}</div>
                          <div className="text-[11px] text-slate-500">{r.email}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-700">{r.activeAdmins ?? 0}</td>
                        <td className="px-4 py-3 text-right text-rose-600">{r.churnedAdmins ?? 0}</td>
                        <td className="px-4 py-3 text-right text-[#753C8D] font-bold">{r.newAdminsThisMonth ?? 0}</td>
                        <td className="px-4 py-3 text-right font-mono">₹{Number(r.mrr ?? 0).toLocaleString('en-IN')}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">₹{Number(r.arr ?? 0).toLocaleString('en-IN')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                {rows.length > 0 && (
                  <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold text-xs text-slate-900">
                    <tr>
                      <td className="px-4 py-3 uppercase tracking-wider">Platform Total</td>
                      <td className="px-4 py-3 text-right text-emerald-700">{totals.activeAdmins}</td>
                      <td className="px-4 py-3 text-right text-rose-600">{totals.churnedAdmins}</td>
                      <td className="px-4 py-3 text-right text-[#753C8D]">{totals.newAdminsThisMonth}</td>
                      <td className="px-4 py-3 text-right font-mono">₹{Number(totals.mrr).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3 text-right font-mono">₹{Number(totals.arr).toLocaleString('en-IN')}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {rows.length > 0 && (
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <span>
                    Showing {portfolioPage * portfolioPageSize + 1} to{' '}
                    {Math.min((portfolioPage + 1) * portfolioPageSize, rows.length)} of {rows.length} super admins
                  </span>
                  <span className="text-slate-300">•</span>
                  <div className="flex items-center gap-1.5">
                    <span>Show</span>
                    <select
                      value={portfolioPageSize}
                      onChange={(e) => {
                        setPortfolioPageSize(Number(e.target.value));
                        setPortfolioPage(0);
                      }}
                      className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-semibold focus:outline-none"
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                    </select>
                    <span>per page</span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={portfolioPage <= 0}
                    onClick={() => setPortfolioPage((p) => Math.max(0, p - 1))}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold transition cursor-pointer flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <span className="px-3 py-1 font-bold text-slate-800">
                    Page {portfolioPage + 1} of {totalPortfolioPages}
                  </span>
                  <button
                    type="button"
                    disabled={portfolioPage >= totalPortfolioPages - 1}
                    onClick={() => setPortfolioPage((p) => p + 1)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold transition cursor-pointer flex items-center gap-1"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <BySuperAdminMetricDefinitionsFooter />
        </div>
      )}
    </div>
  );
}

function PlatformMetricDefinitionsFooter() {
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-600 space-y-2 mt-4 shadow-xs">
      <div className="flex items-center gap-1.5 font-bold text-slate-800 uppercase text-[10px] tracking-wider">
        <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
        Metric Definitions
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px] leading-relaxed">
        <div>
          <span className="font-semibold text-slate-900">Active Admins:</span>{' '}
          Total administrators with active platform organization and subscription status.
        </div>
        <div>
          <span className="font-semibold text-slate-900">Inactive (30d):</span>{' '}
          Organizations with no login or invoice activity recorded in the trailing 30-day period.
        </div>
        <div>
          <span className="font-semibold text-slate-900">Expiring in 14d:</span>{' '}
          Organizations whose license validity expires within the next 14 calendar days.
        </div>
        <div>
          <span className="font-semibold text-slate-900">Quota Limit Usage:</span>{' '}
          Percentage of allocated maximum users and firms consumed across monitored organizations.
        </div>
        <div>
          <span className="font-semibold text-slate-900">Invoices (30d) &amp; Invoices &amp; Sales:</span>{' '}
          Sales invoices generated by tenant businesses across the trailing 30-day window or selected date range (not Taxzilla subscription fees).
        </div>
        <div>
          <span className="font-semibold text-slate-900">Plan Revenue &amp; MRR / ARR:</span>{' '}
          Taxzilla platform subscription revenue collected from plan purchases and active Admin / Super Admin plans.
        </div>
      </div>
    </div>
  );
}

function BySuperAdminMetricDefinitionsFooter() {
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-600 space-y-2 mt-4 shadow-xs">
      <div className="flex items-center gap-1.5 font-bold text-slate-800 uppercase text-[10px] tracking-wider">
        <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
        Metric Definitions
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px] leading-relaxed">
        <div>
          <span className="font-semibold text-slate-900">MRR (Monthly Recurring Revenue):</span>{' '}
          Monthly plan fee plus yearly plan fee divided by 12 for all active/past-due subscriptions.
        </div>
        <div>
          <span className="font-semibold text-slate-900">ARR (Annual Recurring Revenue):</span>{' '}
          Monthly Recurring Revenue multiplied by 12.
        </div>
        <div>
          <span className="font-semibold text-slate-900">Active Admins:</span>{' '}
          Total administrators with active platform organization and subscription status.
        </div>
        <div>
          <span className="font-semibold text-slate-900">Churned Admins:</span>{' '}
          Administrators whose subscription has expired or cancelled without renewal.
        </div>
        <div className="md:col-span-2">
          <span className="font-semibold text-slate-900">New Admins (This Month):</span>{' '}
          Administrators registered/created within the current calendar month.
        </div>
      </div>
    </div>
  );
}


