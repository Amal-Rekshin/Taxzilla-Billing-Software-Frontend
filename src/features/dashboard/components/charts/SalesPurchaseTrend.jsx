import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { WidgetCard } from '../shared/WidgetCard';
import { useDashboardQuery } from '../../hooks/useDashboardQuery';
import { dashboardApi } from '../../api/dashboardApi';
import { formatCurrency, formatCompactCurrency } from '../../utils/formatCurrency';

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-md text-xs">
      <div className="font-bold text-slate-800 mb-1">{label}</div>
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-3 text-[11px]">
          <span style={{ color: entry.color }} className="font-semibold">
            {entry.name}:
          </span>
          <span className="font-mono font-bold text-slate-900">
            {formatCurrency(entry.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function SalesPurchaseTrend({ range, from, to, className = '' }) {
  const query = useDashboardQuery({
    widget: 'chart_trend',
    range,
    from,
    to,
    queryKey: ['dashboard', 'chart', 'trend', range, from, to],
    queryFn: () => dashboardApi.getSalesPurchaseTrend({ range, from, to }),
  });

  const { data, isLoading } = query;
  const points = data?.points || [];
  const isEmpty = !isLoading && (points.length === 0 || points.every((p) => Number(p.sales) === 0 && Number(p.purchases) === 0));

  const chartData = points.map((p) => ({
    label: p.label || p.date,
    date: p.date,
    Sales: Number(p.sales || 0),
    Purchases: Number(p.purchases || 0),
  }));

  return (
    <WidgetCard
      title="Sales vs Purchases Trend"
      subtitle="Period performance comparison"
      icon={TrendingUp}
      query={query}
      isEmpty={isEmpty}
      emptyMessage="Not enough data for this period"
      className={className}
    >
      <div className="h-64 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
            <title>Sales versus Purchases Trend Chart</title>
            <defs>
              <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#753C8D" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#753C8D" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="purcGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10B981" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} tickLine={false} axisLine={false} />
            <YAxis tickFormatter={formatCompactCurrency} tick={{ fontSize: 10, fill: '#64748B' }} tickLine={false} axisLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Legend verticalAlign="top" align="right" height={36} iconType="circle" />
            <Area type="monotone" dataKey="Sales" stroke="#753C8D" strokeWidth={2} fillOpacity={1} fill="url(#salesGrad)" dot={{ r: 3, fill: '#753C8D' }} activeDot={{ r: 5 }} />
            <Area type="monotone" dataKey="Purchases" stroke="#10B981" strokeWidth={2} fillOpacity={1} fill="url(#purcGrad)" dot={{ r: 3, fill: '#10B981' }} activeDot={{ r: 5 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </WidgetCard>
  );
}
