import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Building,
  CheckCircle2,
  ChevronRight,
  FileText,
  Megaphone,
  PlusCircle,
  ShieldCheck,
  TrendingUp,
  Users
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../../services/api';
import HierarchyBusinessOverview from './HierarchyBusinessOverview';
import PageSectionHeader from '../../common/PageSectionHeader';
import { CustomizeMenu, useWidgetPreferences } from '../../../features/dashboard/components/CustomizeMenu';

const SUPER_ADMIN_WIDGET_CATALOG = [
  {
    category: 'Platform KPIs',
    items: [
      { id: 'saActiveAdminsKpi', label: 'Active Admins' },
      { id: 'saExpiringFourteenKpi', label: 'Expiring in 14d' },
      { id: 'saUsersFirmsKpi', label: 'Users & Firms' },
      { id: 'saGmvThirtyKpi', label: '30-Day GMV' },
    ],
  },
  {
    category: 'Overview & Governance',
    items: [
      { id: 'saHierarchyOverview', label: 'Hierarchy Business Overview' },
      { id: 'saThroughputTrend', label: 'Platform Throughput Trend' },
      { id: 'saTopOrganizations', label: 'Top Organizations by 30-Day Sales' },
      { id: 'saExpiringTenancies', label: 'Tenancies Expiring Within 14 Days' },
      { id: 'saRecentAuditLogs', label: 'Recent Security & Governance Events' },
    ],
  },
];

const isoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const formatTime = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

/**
 * Super Admin dashboard. Every figure and status on this page comes from the backend; nothing is hardcoded.
 */
export default function SuperAdminDashboardView() {
  const [trendMetric, setTrendMetric] = useState('sales');
  const [trendDays, setTrendDays] = useState(30);
  const { hiddenWidgets, isHidden, toggleWidget, resetWidgets } = useWidgetPreferences('taxzilla_super_admin_hidden_widgets');

  // 1. KPI Cards Query
  const { data: dashboardData, isLoading: kpisLoading } = useQuery({
    queryKey: ['superAdminDashboard'],
    queryFn: () => api.super.dashboard.get(),
    staleTime: 30000,
  });

  // 2. Trend Chart Query
  const { data: trendData, isLoading: trendLoading, dataUpdatedAt: trendUpdatedAt } = useQuery({
    queryKey: ['superAdminTrend', trendMetric, trendDays],
    queryFn: () => api.super.dashboard.getTrend({ metric: trendMetric, days: trendDays }),
    staleTime: 60000,
  });

  // 3. Recent Audit Logs (Latest 10 rows)
  const { data: auditLogsData, isLoading: logsLoading } = useQuery({
    queryKey: ['superAdminRecentLogs'],
    queryFn: () => api.super.auditLogs.list({ limit: 10 }),
    staleTime: 30000,
  });

  const kpis = dashboardData?.kpis;
  const topAdmins = dashboardData?.topAdmins || [];
  const expiringAdmins = dashboardData?.expiringAdmins || [];
  const recentLogs = auditLogsData?.logs || auditLogsData?.items || auditLogsData?.content || [];

  // Share of the Super Admin's Admins in good standing (active vs. suspended/expired), from the backend counts.
  const adminTotal = (kpis?.activeAdmins ?? 0) + (kpis?.suspendedAdmins ?? 0) + (kpis?.expiredAdmins ?? 0);
  const adminHealthyPct = adminTotal > 0 ? Math.round(((kpis?.activeAdmins ?? 0) * 100) / adminTotal) : null;
  const kpisRefreshedAt = formatTime(kpis?.refreshedAt);
  const trendRefreshedAt = formatTime(trendUpdatedAt || null);

  // The backend returns only days that have activity; show every day of the selected window, 0 where nothing happened.
  const chartPoints = useMemo(() => {
    const byDay = new Map();
    (trendData || []).forEach((d) => {
      if (d?.date) byDay.set(String(d.date).slice(0, 10), Number(d.value ?? d.count ?? 0));
    });
    const points = [];
    const today = new Date();
    for (let i = trendDays; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const iso = isoDay(d);
      points.push({ date: iso.slice(5), fullDate: iso, value: byDay.get(iso) ?? 0 });
    }
    return points;
  }, [trendData, trendDays]);

  const totalSalesThroughput = useMemo(
    () => chartPoints.reduce((acc, p) => acc + p.value, 0),
    [chartPoints],
  );

  return (
    <div className="max-w-full space-y-5 font-sans">
      {/* 1. TOP HEADER & QUICK ACTION COMMAND STRIP (platform health is shown by the status pill in the bar above) */}
      <PageSectionHeader
        icon={ShieldCheck}
        title="Platform Executive Overview"
        description="Multi-tenant infrastructure health, cross-organization throughput, license validities, and platform governance."
        actions={<>
          <Link
            to="/super-admin/admins"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-semibold text-xs shadow-xs transition cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>New Admin & User</span>
          </Link>
          <Link
            to="/super-admin/communications"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs border border-slate-200 transition"
          >
            <Megaphone className="w-3.5 h-3.5 text-slate-500" />
            <span>Broadcast</span>
          </Link>
          <Link
            to="/super-admin/system"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs border border-slate-200 transition"
          >
            <Activity className="w-3.5 h-3.5 text-slate-500" />
            <span>System Health</span>
          </Link>
          <Link
            to="/super-admin/audit-logs"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs border border-slate-200 transition"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>Audit Trail</span>
          </Link>
          <CustomizeMenu
            catalog={SUPER_ADMIN_WIDGET_CATALOG}
            title="Customize Super Admin"
            subtitle="Show or hide executive widgets"
            hiddenWidgets={hiddenWidgets}
            onToggleWidget={toggleWidget}
            onReset={resetWidgets}
          />
        </>}
      />

      {/* 2. PRIMARY PLATFORM KPIS (SHARPENED 4-CARD GRID) */}
      {(!isHidden('saActiveAdminsKpi') || !isHidden('saExpiringFourteenKpi') || !isHidden('saUsersFirmsKpi') || !isHidden('saGmvThirtyKpi')) && (
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Card 1: Active Admins & Organizations */}
        {!isHidden('saActiveAdminsKpi') && (
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Active Admins</span>
            <Building className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 tracking-tight">
            {kpisLoading ? <div className="h-7 w-12 bg-slate-200 animate-pulse rounded" /> : (kpis?.activeAdmins ?? 0)}
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[10px]">
            <span className="text-slate-500 font-medium">
              <b className="text-slate-800">{kpis?.suspendedAdmins ?? 0}</b> susp · <b className="text-slate-800">{kpis?.expiredAdmins ?? 0}</b> exp
            </span>
            {adminHealthyPct !== null && (
              <span
                title="Active Admins as a share of all your Admins (active, suspended and expired)"
                className={`font-bold px-1.5 py-0.2 rounded border ${
                  adminHealthyPct === 100
                    ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                    : 'text-amber-700 bg-amber-50 border-amber-200'
                }`}
              >
                {adminHealthyPct}% active
              </span>
            )}
          </div>
        </div>
        )}

        {/* Card 2: Tenancy Renewal Radar */}
        {!isHidden('saExpiringFourteenKpi') && (
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Expiring in 14d</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 tracking-tight">
            {kpisLoading ? <div className="h-7 w-12 bg-slate-200 animate-pulse rounded" /> : (kpis?.expiring14d ?? 0)}
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[10px]">
            <span className="text-slate-500 font-medium">
              <b className="text-rose-600">{kpis?.expiring7d ?? 0}</b> critical (&lt;7d)
            </span>
          </div>
        </div>
        )}

        {/* Card 3: Users & Registered Firms */}
        {!isHidden('saUsersFirmsKpi') && (
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Users & Firms</span>
            <Users className="w-4 h-4 text-[#753C8D]" />
          </div>
          <div className="text-2xl font-black text-slate-900 tracking-tight">
            {kpisLoading ? <div className="h-7 w-12 bg-slate-200 animate-pulse rounded" /> : (kpis?.totalUsers ?? 0)}
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[10px]">
            <span className="text-slate-500 font-medium truncate">
              across <b className="text-slate-800">{kpis?.totalFirms ?? 0}</b> firms
            </span>
            <Link
              to="/super-admin/admins"
              className="font-bold text-[#753C8D] bg-purple-50 hover:bg-purple-100 px-1.5 py-0.2 rounded border border-purple-200"
            >
              Directory
            </Link>
          </div>
        </div>
        )}

        {/* Card 4: 30-Day Sales Volume */}
        {!isHidden('saGmvThirtyKpi') && (
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">30-Day GMV</span>
            <TrendingUp className="w-4 h-4 text-[#568127]" />
          </div>
          <div className="text-2xl font-black text-[#466723] tracking-tight">
            {kpisLoading ? (
              <div className="h-7 w-20 bg-slate-200 animate-pulse rounded" />
            ) : (
              `₹${Number(kpis?.sales30d || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
            )}
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[10px]">
            <span className="text-slate-500 font-medium">
              <b className="text-slate-800">{kpis?.invoicesToday ?? 0}</b> inv today
            </span>
            {kpisRefreshedAt && (
              <span
                title="Time the backend computed these figures"
                className="font-bold text-[#466723] bg-[#85C041]/15 px-1.5 py-0.2 rounded border border-[#85C041]/30"
              >
                as of {kpisRefreshedAt}
              </span>
            )}
          </div>
        </div>
        )}
      </div>
      )}

      {/* 2b. COMBINED BUSINESS DATA OF THE SUPER ADMIN'S HIERARCHY (backend-authorized, read-only) */}
      {!isHidden('saHierarchyOverview') && <HierarchyBusinessOverview />}

      {/* 3. PLATFORM THROUGHPUT TREND + PLATFORM HEALTH RADAR (SHARPENED GRID) */}
      {(!isHidden('saThroughputTrend') || !isHidden('saTopOrganizations')) && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left (8 Cols): Platform Throughput Trend Chart */}
        {!isHidden('saThroughputTrend') && (
        <div className={`${isHidden('saTopOrganizations') ? 'lg:col-span-12' : 'lg:col-span-8'} bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between`}>
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-purple-600" /> Platform Throughput Trend
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Daily totals across your Admins' organizations
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={trendMetric}
                  onChange={(e) => setTrendMetric(e.target.value)}
                  className="text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg bg-slate-50/80 font-bold text-slate-700 focus:outline-none focus:ring-1 focus:ring-purple-500 cursor-pointer"
                >
                  <option value="sales">Sales Volume (₹)</option>
                  <option value="invoices">Invoice Count</option>
                  <option value="newAdmins">New Admins Provisioned</option>
                </select>

                <select
                  value={trendDays}
                  onChange={(e) => setTrendDays(Number(e.target.value))}
                  className="text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg bg-slate-50/80 font-bold text-slate-700 focus:outline-none focus:ring-1 focus:ring-purple-500 cursor-pointer"
                >
                  <option value={7}>7 Days</option>
                  <option value={30}>30 Days</option>
                  <option value={90}>90 Days</option>
                  <option value={365}>1 Year</option>
                </select>
              </div>
            </div>

            {/* Chart Area with Baseline Rendering (Never Blank Void) */}
            <div className="h-64 w-full relative">
              {trendLoading ? (
                <div className="h-full w-full flex items-center justify-center bg-slate-50 rounded-lg">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <div className="w-4 h-4 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
                    <span>Computing daily aggregates...</span>
                  </div>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartPoints} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <defs>
                      <linearGradient id="purpleGradSharp" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#9333ea" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#9333ea" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(val) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val)}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderRadius: '8px',
                        border: 'none',
                        color: '#fff',
                        fontSize: '11px',
                        padding: '6px 10px',
                      }}
                      formatter={(val) => [
                        trendMetric === 'sales' ? `₹${Number(val).toLocaleString('en-IN')}` : val,
                        trendMetric === 'sales' ? 'Sales Volume' : 'Count',
                      ]}
                      labelFormatter={(label) => `Date: ${label}`}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#9333ea"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#purpleGradSharp)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Quick Metrics Strip below Chart */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 mt-3 border-t border-slate-100 text-xs">
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Period Total</span>
              <span className="font-black text-slate-800">
                {trendMetric === 'sales'
                  ? `₹${Number(totalSalesThroughput).toLocaleString('en-IN')}`
                  : `${totalSalesThroughput} events`}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Active Tenants</span>
              <span className="font-black text-slate-800">{kpis?.activeAdmins ?? 0} Organizations</span>
            </div>
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Aggregation Window</span>
              <span className="font-black text-slate-800">{trendDays} Days</span>
            </div>
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Last Refreshed</span>
              <span className="font-black text-slate-800">{trendRefreshedAt ?? '—'}</span>
            </div>
          </div>
        </div>
        )}


        {/* Top 10 Organizations by 30-Day Sales Volume */}

        {!isHidden('saTopOrganizations') && (
        <div className={`${isHidden('saThroughputTrend') ? 'lg:col-span-12' : 'lg:col-span-4'} bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between`}>
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-purple-600" /> Top Organizations by 30-Day Sales
              </h2>
              <Link to="/super-admin/admins" className="text-xs text-purple-600 font-bold hover:underline flex items-center gap-1">
                View all admins <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {topAdmins.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 bg-slate-50/60 rounded-lg border border-dashed border-slate-200">
                No active organization billing activity recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {topAdmins.map((item, idx) => (
                  <div key={item.orgId} className="py-2.5 flex items-center justify-between text-xs hover:bg-slate-50/80 px-2 rounded-lg transition">
                    <div className="flex items-center gap-3">
                      <span className="w-5 font-mono text-[11px] font-black text-slate-400">#{idx + 1}</span>
                      <div>
                        <Link to={`/super-admin/admins/${item.orgId}`} className="font-bold text-slate-900 hover:text-purple-600">
                          {item.orgName}
                        </Link>
                        <div className="text-[10px] text-slate-400 font-mono">
                          <span className="text-purple-700 font-semibold">{item.orgCode}</span> • Admin: {item.adminName}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-slate-900">
                        ₹{Number(item.sales30d || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </div>
                      <div className="text-[10px] text-slate-400">{item.invoiceCount30d} invoices</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        )}

      </div>
      )}

      {/* 4. TWO-COLUMN TENANCY RADAR: Top Organizations & Expiring Tenancies */}
      {!isHidden('saExpiringTenancies') && (
      <div className="grid lg:col-span-4 grid-cols-1 lg:grid-cols-2 gap-5">


        {/* Tenancies Expiring Within 14 Days */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" /> Tenancies Expiring Within 14 Days
              </h2>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                expiringAdmins.length > 0 ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}>
                {expiringAdmins.length} Organizations
              </span>
            </div>

            {expiringAdmins.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 bg-emerald-50/40 rounded-lg border border-emerald-200/60 flex flex-col items-center justify-center gap-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                <span className="font-bold text-slate-800">All customer spaces are in good standing</span>
                <span className="text-[11px] text-slate-400">Zero active organizations require renewal intervention within the next 14 days.</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {expiringAdmins.map((item) => (
                  <div key={item.orgId} className="py-2.5 flex items-center justify-between text-xs hover:bg-slate-50/80 px-2 rounded-lg transition">
                    <div>
                      <Link to={`/super-admin/admins/${item.orgId}`} className="font-bold text-slate-900 hover:text-purple-600">
                        {item.orgName}
                      </Link>
                      <div className="text-[10px] text-slate-400 font-mono">{item.adminEmail}</div>
                    </div>
                    <div className="text-right">
                      <span className="font-mono font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[10px]">
                        {item.daysRemaining} days left
                      </span>
                      <div className="text-[10px] text-slate-400 mt-0.5">{item.validUntil}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* 5. RECENT PLATFORM SECURITY & GOVERNANCE AUDIT TRAIL */}
      {!isHidden('saRecentAuditLogs') && (
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
          <div>
            <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <FileText className="w-4 h-4 text-purple-600" /> Recent Security & Governance Events
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Immutable audit trail records for compliance, tenant configuration mutations, and privilege actions.
            </p>
          </div>
          <Link to="/super-admin/audit-logs" className="text-xs text-purple-600 font-bold hover:underline flex items-center gap-1">
            Full Audit Trail <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {logsLoading ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading audit trail records...</div>
        ) : recentLogs.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No recent security or mutation events recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px] font-bold">
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Action</th>
                  <th className="py-2 px-3">Actor</th>
                  <th className="py-2 px-3">Result</th>
                  <th className="py-2 px-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 text-slate-700">
                {recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 transition">
                    <td className="py-2 px-3 font-mono text-[10px] text-slate-400 whitespace-nowrap">
                      {new Date(log.occurredAt).toLocaleTimeString()}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-slate-900">{log.action}</td>
                    <td className="py-2 px-3 font-medium text-slate-600">{log.actorEmail || 'System'}</td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        log.result === 'SUCCESS'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {log.result}
                      </span>
                    </td>
                    <td className="py-2 px-3 truncate max-w-sm text-slate-500 font-mono text-[11px]">{log.description || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
