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
import { Users } from 'lucide-react';
import { WidgetCard } from '../shared/WidgetCard';
import { useDashboardQuery } from '../../hooks/useDashboardQuery';
import { dashboardApi } from '../../api/dashboardApi';
import { formatCurrency, formatCompactCurrency } from '../../utils/formatCurrency';

const CUSTOMER_COLORS = ['#0284C7', '#0EA5E9', '#38BDF8', '#7DD3FC', '#BAE6FD'];

function CustomTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0].payload;
  return (
    <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-md text-xs">
      <div className="font-bold text-slate-800 mb-0.5">{entry.name}</div>
      <div className="text-[11px] font-bold text-sky-700 mt-1">
        Purchased: {formatCurrency(entry.amount)}
      </div>
    </div>
  );
}

export default function TopCustomers({ range, from, to, className = '' }) {
  const navigate = useNavigate();
  const query = useDashboardQuery({
    widget: 'chart_topCustomers',
    range,
    from,
    to,
    queryKey: ['dashboard', 'chart', 'topCustomers', range, from, to],
    queryFn: () => dashboardApi.getTopCustomers({ range, from, to, limit: 5 }),
  });

  const { data, isLoading } = query;
  const customers = Array.isArray(data) ? data : [];
  const isEmpty = !isLoading && customers.length === 0;

  const chartData = customers.map((c) => ({
    name: (c.name && c.name.trim()) ? c.name.trim() : (c.partyId ? 'Customer' : 'Cash / Walk-in Sale'),
    amount: Number(c.amount || 0),
  }));

  return (
    <WidgetCard
      title="Top 5 Customers"
      subtitle="Highest spending clients"
      icon={Users}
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
            <title>Top Customers Bar Chart</title>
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
            <Bar dataKey="amount" fill={CUSTOMER_COLORS[0]} barSize={20} radius={[0, 6, 6, 0]}>
              {chartData.map((_, index) => (
                <Cell key={`cust-cell-${index}`} fill={CUSTOMER_COLORS[index % CUSTOMER_COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </WidgetCard>
  );
}
