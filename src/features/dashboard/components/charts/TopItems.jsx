import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { Package } from 'lucide-react';
import { WidgetCard } from '../shared/WidgetCard';
import { useDashboardQuery } from '../../hooks/useDashboardQuery';
import { dashboardApi } from '../../api/dashboardApi';
import { formatCurrency, formatCompactCurrency } from '../../utils/formatCurrency';

const BAR_COLORS = ['#753C8D', '#8C4EA7', '#A360C0', '#BA73D9', '#D187F2'];

function CustomTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0].payload;
  return (
    <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-md text-xs">
      <div className="font-bold text-slate-800 mb-0.5">{entry.name}</div>
      <div className="text-[11px] text-slate-500">Qty Sold: {entry.quantity}</div>
      <div className="text-[11px] font-bold text-brand-purple mt-1">
        Revenue: {formatCurrency(entry.amount)}
      </div>
    </div>
  );
}

export default function TopItems({ range, from, to, className = '' }) {
  const navigate = useNavigate();
  const query = useDashboardQuery({
    widget: 'chart_topItems',
    range,
    from,
    to,
    queryKey: ['dashboard', 'chart', 'topItems', range, from, to],
    queryFn: () => dashboardApi.getTopItems({ range, from, to, limit: 5 }),
  });

  const { data, isLoading } = query;
  const items = Array.isArray(data) ? data : [];
  const isEmpty = !isLoading && items.length === 0;

  const chartData = items.map((item) => ({
    name: (item.name && item.name.trim()) ? item.name.trim() : 'Unnamed Item',
    amount: Number(item.amount || 0),
    quantity: item.quantity,
  }));

  return (
    <WidgetCard
      title="Top 5 Items"
      subtitle="Highest revenue generators"
      icon={Package}
      query={query}
      isEmpty={isEmpty}
      emptyMessage="Make a sale to see this"
      emptyActionText="New Sale"
      onEmptyAction={() => navigate('/sales/create-sale')}
      className={className}
    >
      <div className="h-64 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            layout="vertical"
            data={chartData}
            margin={{ top: 10, right: 25, left: 10, bottom: 5 }}
          >
            <title>Top Selling Items Bar Chart</title>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#F1F5F9" />
            <XAxis
              type="number"
              tickFormatter={formatCompactCurrency}
              tick={{ fontSize: 10, fill: '#64748B' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={100}
              interval={0}
              tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="amount" fill={BAR_COLORS[0]} barSize={20} radius={[0, 6, 6, 0]}>
              {chartData.map((_, index) => (
                <Cell key={`cell-${index}`} fill={BAR_COLORS[index % BAR_COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </WidgetCard>
  );
}
