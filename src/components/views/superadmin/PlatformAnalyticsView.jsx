import {
  AlertTriangle,
  BarChart3,
  Building,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  IndianRupee,
  RefreshCw,
  TrendingUp,
  Users
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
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
import PageSectionHeader from '../../common/PageSectionHeader';
import { warnUnlessExpected } from '../../../utils/logger';

const REPORTS = [
  { id: 'admin-growth', label: 'Admin Growth', icon: TrendingUp },
  { id: 'user-growth', label: 'User Growth', icon: Users },
  { id: 'firm-growth', label: 'Firm Growth', icon: Building2 },
  { id: 'account-status', label: 'Account Status', icon: Building },
  { id: 'active-vs-inactive', label: 'Active vs Inactive', icon: Clock },
  { id: 'validity', label: 'Validity Horizons', icon: Calendar },
  { id: 'module-activity', label: 'Module Activity', icon: FileText },
  { id: 'invoices-and-sales', label: 'Invoices & Sales', icon: BarChart3 },
  { id: 'revenue-by-plan', label: 'Plan Revenue', icon: IndianRupee },
  { id: 'mrr-and-arr', label: 'MRR & ARR', icon: TrendingUp },
];

const CURRENCY_REPORTS = new Set(['invoices-and-sales', 'revenue-by-plan', 'mrr-and-arr']);

const REPORT_SERIES_META = {
  'admin-growth': { name: 'New Admins' },
  'user-growth': { name: 'New Users' },
  'firm-growth': { name: 'New Firms' },
  'account-status': { name: 'Active Admins' },
  'active-vs-inactive': { name: 'Active Orgs (30d)' },
  validity: { name: 'Organizations' },
  'module-activity': { name: 'Total Events' },
  'invoices-and-sales': { name: 'Tenant Sales (₹)' },
  'revenue-by-plan': { name: 'Platform Plan Revenue (₹)' },
  'mrr-and-arr': { name: 'Monthly Recurring Revenue (₹)' },
};

function formatMetricLabel(key) {
  if (!key) return '';
  const known = {
    currentTotalAdmins: 'Current Total Admins',
    totalNewAdminsInPeriod: 'New Admins in Period',
    currentTotalUsers: 'Current Total Users',
    totalNewUsersInPeriod: 'New Users in Period',
    currentTotalFirms: 'Current Total Firms',
    totalNewFirmsInPeriod: 'New Firms in Period',
    runningTotal: 'Running Total',
    newAdmins: 'New Admins',
    newUsers: 'New Users',
    newFirms: 'New Firms',
    activeAdmins: 'Active Admins',
    suspendedAdmins: 'Suspended Admins',
    expiredAdmins: 'Expired Admins',
    activeLast30d: 'Active (30d)',
    inactiveLast30d: 'Inactive (30d)',
    orgName: 'Organization',
    userPct: 'User Quota %',
    firmPct: 'Firm Quota %',
    userCount: 'Users Count',
    maxUsers: 'Max Users',
    firmCount: 'Firms Count',
    maxFirms: 'Max Firms',
    invoices: 'Invoices Issued',
    sales: 'Sales Total',
    totalSales: 'Total Sales',
    totalInvoices: 'Total Invoices',
    totalSalesInPeriod: 'Tenant Sales in Period',
    totalInvoicesInPeriod: 'Tenant Invoices in Period',
    totalPlatformRevenue: 'Platform Plan Revenue',
    paymentSuccessRate: 'Payment Success Rate',
    churnRate: 'Churn Rate',
    conversionRate: 'Conversion Rate',
    expiring7Days: 'Expiring in 7d',
    expiring14Days: 'Expiring in 14d',
    expiring30Days: 'Expiring in 30d',
    expiredNotRenewed: 'Expired & Not Renewed',
    mrr: 'MRR',
    arr: 'ARR',
    revenue: 'Revenue',
    active: 'Active',
    suspended: 'Suspended',
    expired: 'Expired',
    count: 'Count',
  };
  if (known[key]) return known[key];
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, (s) => s.toUpperCase())
    .trim();
}

function formatMetricValue(key, val) {
  if (val === null || val === undefined) return '-';
  if (typeof val === 'number') {
    if (/sales|revenue|mrr|arr/i.test(key)) {
      return `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (/pct|percent|rate/i.test(key)) {
      return `${val}%`;
    }
    return val.toLocaleString('en-IN');
  }
  if (typeof val === 'boolean') {
    return val ? 'Yes' : 'No';
  }
  return String(val);
}

function formatDateLabel(str) {
  if (!str) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    try {
      const parts = str.split('-');
      const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
      return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
    } catch {
      return str;
    }
  }
  return str;
}

function renderBreakdownPills(breakdown) {
  if (!breakdown) return <span className="text-slate-400 italic">No additional breakdown</span>;
  let obj = breakdown;
  if (typeof breakdown === 'string') {
    try {
      obj = JSON.parse(breakdown);
    } catch {
      return <span className="font-mono text-slate-600">{breakdown}</span>;
    }
  }
  if (!obj || typeof obj !== 'object' || Object.keys(obj).length === 0) {
    return <span className="text-slate-400 italic">No additional breakdown</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 py-0.5">
      {Object.entries(obj).map(([key, rawVal]) => {
        const label = formatMetricLabel(key);
        const formattedVal = formatMetricValue(key, rawVal);

        let badgeStyle = 'bg-slate-100 text-slate-700 border-slate-200';
        if (/running|total/i.test(key)) badgeStyle = 'bg-purple-50 text-[#753C8D] border-purple-200';
        else if (/new|growth|add/i.test(key)) badgeStyle = 'bg-purple-50 text-purple-700 border-purple-200';
        else if (/active/i.test(key)) badgeStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
        else if (/suspended|warning/i.test(key)) badgeStyle = 'bg-amber-50 text-amber-700 border-amber-200';
        else if (/expired|inactive/i.test(key)) badgeStyle = 'bg-rose-50 text-rose-700 border-rose-200';
        else if (/sales|revenue|mrr|arr/i.test(key)) badgeStyle = 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold';
        else if (/firm/i.test(key)) badgeStyle = 'bg-sky-50 text-sky-700 border-sky-200';
        else if (/user/i.test(key)) badgeStyle = 'bg-blue-50 text-blue-700 border-blue-200';

        return (
          <span
            key={key}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border font-medium transition shadow-2xs ${badgeStyle}`}
          >
            <span className="opacity-75 font-normal">{label}:</span>
            <span className="font-bold">{formattedVal}</span>
          </span>
        );
      })}
    </div>
  );
}

export default function PlatformAnalyticsView({ embedded = false } = {}) {
  const [summary, setSummary] = useState({
    totalAdmins: 0,
    activeAdmins: 0,
    expiringIn14Days: 0,
    inactive30Days: 0,
    totalUsers: 0,
    totalFirms: 0,
    invoicesIn30Days: 0,
  });

  const [selectedReport, setSelectedReport] = useState('admin-growth');
  const [reportData, setReportData] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [error, setError] = useState(null);

  // Filters
  const [granularity, setGranularity] = useState('day');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split('T')[0];
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().split('T')[0]);

  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [isExportingXlsx, setIsExportingXlsx] = useState(false);

  const fetchSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const data = await api.super.analytics.getSummary();
      if (data) setSummary(data);
    } catch (err) {
      warnUnlessExpected('[PlatformAnalyticsView] Failed to fetch summary:', err);
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  const fetchReport = useCallback(async () => {
    setLoadingReport(true);
    setError(null);
    try {
      const data = await api.super.analytics.getReport(selectedReport, {
        from: fromDate,
        to: toDate,
        granularity,
      });
      setReportData(data);
    } catch (err) {
      setError(err?.message || 'Failed to load report data');
    } finally {
      setLoadingReport(false);
    }
  }, [selectedReport, fromDate, toDate, granularity]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExport = async (format) => {
    if (format === 'csv') setIsExportingCsv(true);
    else setIsExportingXlsx(true);

    try {
      const blob = await api.super.analytics.exportReport(selectedReport, format, {
        from: fromDate,
        to: toDate,
        granularity,
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedReport}_${fromDate}_${toDate}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Export failed: ' + (err?.message || 'Network error'));
    } finally {
      setIsExportingCsv(false);
      setIsExportingXlsx(false);
    }
  };

  const [tablePage, setTablePage] = useState(0);
  const [tablePageSize, setTablePageSize] = useState(10);

  useEffect(() => {
    setTablePage(0);
  }, [selectedReport, fromDate, toDate, granularity]);

  const chartSeries = reportData?.series || [];
  const isCurrencyReport = CURRENCY_REPORTS.has(selectedReport);
  const seriesMeta = REPORT_SERIES_META[selectedReport] || { name: 'Metric Value' };
  const totalTablePages = Math.ceil(chartSeries.length / tablePageSize) || 1;
  const paginatedSeries = useMemo(() => {
    const start = tablePage * tablePageSize;
    return chartSeries.slice(start, start + tablePageSize);
  }, [chartSeries, tablePage, tablePageSize]);

  return (
    <div className="flex-1 w-full space-y-5 sm:space-y-6">
      {/* Header */}
      {!embedded ? (
        <PageSectionHeader
          icon={BarChart3}
          headingLevel={1}
          title="Platform Analytics"
          badge={<>
                <span className="text-[10px] sm:text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border flex items-center gap-1.5 bg-[#85C041]/15 text-[#548021] border-[#85C041]/30">
                  <span className="w-2 h-2 rounded-full bg-[#85C041]" />
                  <span>Reports &amp; Insights</span>
                </span>
          </>}
          description="High-throughput aggregation from snapshot and summary tables without querying raw transaction logs"
          actions={<>
            <button
              type="button"
              onClick={() => {
                fetchSummary();
                fetchReport();
              }}
              className="p-2 sm:p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer shadow-2xs"
              title="Refresh analytics"
            >
              <RefreshCw className={`w-4 h-4 ${loadingReport || loadingSummary ? 'animate-spin text-[#753C8D]' : ''}`} />
            </button>
          </>}
        />
      ) : (
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-bold text-slate-700">Platform Overview</span>
            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full border bg-[#85C041]/15 text-[#548021] border-[#85C041]/30">
              Reports &amp; Insights
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              fetchSummary();
              fetchReport();
            }}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer shadow-2xs"
            title="Refresh analytics"
          >
            <RefreshCw className={`w-4 h-4 ${loadingReport || loadingSummary ? 'animate-spin text-[#753C8D]' : ''}`} />
          </button>
        </div>
      )}

      {/* SUMMARY TILES */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 sm:gap-4">
        {[
          { label: 'Total Admins', val: summary.totalAdmins, color: 'text-purple-700 bg-purple-50 border-purple-200' },
          { label: 'Active Admins', val: summary.activeAdmins, color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
          { label: 'Expiring in 14d', val: summary.expiringIn14Days, color: 'text-amber-700 bg-amber-50 border-amber-200' },
          { label: 'Inactive (30d)', val: summary.inactive30Days, color: 'text-rose-700 bg-rose-50 border-rose-200' },
          { label: 'Total Users', val: summary.totalUsers, color: 'text-blue-700 bg-blue-50 border-blue-200' },
          { label: 'Total Firms', val: summary.totalFirms, color: 'text-[#753C8D] bg-purple-50 border-purple-200' },
          { label: 'Invoices (30d)', val: summary.invoicesIn30Days, color: 'text-teal-700 bg-teal-50 border-teal-200' },
        ].map((tile) => (
          <div key={tile.label} className={`p-3.5 rounded-xl border shadow-2xs ${tile.color}`}>
            <span className="text-[10px] font-bold uppercase tracking-wider block opacity-75">{tile.label}</span>
            <span className="text-xl sm:text-2xl font-black mt-1 block">{tile.val}</span>
          </div>
        ))}
      </div>

      {/* REPORT SELECTOR TABS */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-1.5 overflow-x-auto scrollbar-none">
        {REPORTS.map((rep) => {
          const Icon = rep.icon;
          const isActive = selectedReport === rep.id;
          return (
            <button
              key={rep.id}
              type="button"
              onClick={() => setSelectedReport(rep.id)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-purple-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{rep.label}</span>
            </button>
          );
        })}
      </div>

      {/* FILTER CONTROLS & EXPORT BUTTONS */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-semibold">From:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="font-semibold">To:</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="font-semibold">Granularity:</span>
            <select
              value={granularity}
              onChange={(e) => setGranularity(e.target.value)}
              className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none"
            >
              <option value="day">Daily</option>
              <option value="week">Weekly</option>
              <option value="month">Monthly</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={isExportingCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExportingCsv ? 'Exporting...' : 'Export CSV'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            disabled={isExportingXlsx}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExportingXlsx ? 'Exporting...' : 'Export Excel'}</span>
          </button>
        </div>
      </div>

      {/* REPORT VISUALIZATION: CHART + TABLE */}
      {loadingReport ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center shadow-xs">
          <div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-slate-500">Generating report analytics...</p>
        </div>
      ) : error ? (
        <div className="bg-rose-50 rounded-2xl border border-rose-200 p-6 text-center text-rose-700 text-xs font-medium">
          <AlertTriangle className="w-6 h-6 mx-auto mb-2 text-rose-500" />
          {error}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Chart Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 capitalize">
                  {selectedReport.replace(/-/g, ' ')} Visualization
                </h2>
                <p className="text-xs text-slate-400">
                  {chartSeries.length} data points across selected period
                </p>
              </div>

              {reportData?.summary && Object.keys(reportData.summary).length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  {Object.entries(reportData.summary)
                    .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
                    .map(([k, v]) => (
                      <div
                        key={k}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50/80 border border-purple-200/80 text-purple-900 shadow-2xs"
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700">
                          {formatMetricLabel(k)}:
                        </span>
                        <span className="text-xs font-black text-slate-900">
                          {formatMetricValue(k, v)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {chartSeries.length > 0 ? (
              <div className="h-72 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  {selectedReport === 'limit-usage' ? (
                    <BarChart data={chartSeries.slice(0, 15)} margin={{ top: 10, right: 20, left: 0, bottom: 25 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis
                        dataKey="orgName"
                        tick={{ fontSize: 10, fill: '#64748b' }}
                        angle={-20}
                        textAnchor="end"
                        interval={0}
                      />
                      <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderRadius: '0.75rem',
                          border: 'none',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                        formatter={(val, name) => [`${val}%`, name]}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="userPct" name="User Quota %" fill="#753C8D" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="firmPct" name="Firm Quota %" fill="#85C041" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  ) : (
                    <AreaChart data={chartSeries} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="purpleGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#9333ea" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#9333ea" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        tickFormatter={isCurrencyReport ? (v) => `₹${Number(v || 0).toLocaleString('en-IN')}` : undefined}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderRadius: '0.75rem',
                          border: 'none',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                        labelFormatter={(label) => formatDateLabel(label)}
                        formatter={(val, name, item) => {
                          const num = Number(val);
                          const formatted = isCurrencyReport && Number.isFinite(num)
                            ? `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : Number.isFinite(num)
                              ? num.toLocaleString('en-IN')
                              : val;
                          const invCount = item?.payload?.breakdown?.invoices;
                          if (selectedReport === 'invoices-and-sales' && invCount !== undefined) {
                            return [`${formatted} (${invCount} invoices)`, name];
                          }
                          return [formatted, name];
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Area
                        type="monotone"
                        dataKey="value"
                        name={seriesMeta.name}
                        stroke="#9333ea"
                        strokeWidth={2}
                        dot={{ r: 3, fill: '#9333ea' }}
                        activeDot={{ r: 5 }}
                        fillOpacity={1}
                        fill="url(#purpleGrad)"
                      />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-slate-400">No data points in selected interval</div>
            )}
          </div>

          {/* Breakdown / Detailed Table Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                  Data Breakdown & Series Metrics
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Detailed timeline points with decomposed metric attributes
                </p>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-200 text-slate-700">
                {chartSeries.length} Interval{chartSeries.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4 w-44">Date / Entity</th>
                    <th className="py-3 px-4 w-32">Metric Value</th>
                    <th className="py-3 px-4">Breakdown & Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedSeries.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-slate-400">
                        No data points found for the selected period.
                      </td>
                    </tr>
                  ) : (
                    paginatedSeries.map((row, idx) => {
                      const isIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(row.date);
                      const formattedDate = formatDateLabel(row.date);
                      const isCurrency = /sales|invoices-and-sales|revenue/i.test(selectedReport);
                      const displayVal = isCurrency && typeof row.value === 'number'
                        ? `₹${row.value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : typeof row.value === 'number'
                        ? row.value.toLocaleString('en-IN')
                        : String(row.value);

                      return (
                        <tr key={idx} className="hover:bg-slate-50 transition">
                          <td className="py-3 px-4">
                            {isIsoDate ? (
                              <div className="flex items-center gap-2">
                                <Calendar className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                                <div>
                                  <span className="font-bold text-slate-900 block leading-tight">{formattedDate}</span>
                                  <span className="font-mono text-[10px] text-slate-400 block">{row.date}</span>
                                </div>
                              </div>
                            ) : (
                              <div>
                                <span className="font-bold text-slate-900 block leading-tight">
                                  {row.orgName || row.date}
                                </span>
                                {row.orgName && (
                                  <span className="font-mono text-[10px] text-slate-400 block">{row.date}</span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-purple-50 border border-purple-200 text-purple-800 font-bold font-mono text-xs shadow-2xs">
                              {selectedReport === 'limit-usage' ? `${row.userPct ?? row.value}% User Quota` : displayVal}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            {renderBreakdownPills(row.breakdown)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {chartSeries.length > 0 && (
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <span>
                    Showing {tablePage * tablePageSize + 1} to{' '}
                    {Math.min((tablePage + 1) * tablePageSize, chartSeries.length)} of {chartSeries.length} records
                  </span>
                  <span className="text-slate-300">•</span>
                  <div className="flex items-center gap-1.5">
                    <span>Show</span>
                    <select
                      value={tablePageSize}
                      onChange={(e) => {
                        setTablePageSize(Number(e.target.value));
                        setTablePage(0);
                      }}
                      className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-semibold focus:outline-none"
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                    <span>per page</span>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={tablePage <= 0}
                    onClick={() => setTablePage((p) => Math.max(0, p - 1))}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold transition cursor-pointer flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <span className="px-3 py-1 font-bold text-slate-800">
                    Page {tablePage + 1} of {totalTablePages}
                  </span>
                  <button
                    type="button"
                    disabled={tablePage >= totalTablePages - 1}
                    onClick={() => setTablePage((p) => p + 1)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold transition cursor-pointer flex items-center gap-1"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

