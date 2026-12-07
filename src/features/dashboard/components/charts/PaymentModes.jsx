import React from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from 'recharts';
import { Wallet } from 'lucide-react';
import { WidgetCard } from '../shared/WidgetCard';
import { useDashboardQuery } from '../../hooks/useDashboardQuery';
import { dashboardApi } from '../../api/dashboardApi';
import { formatCurrency } from '../../utils/formatCurrency';

const MODE_COLORS = ['#10B981', '#753C8D', '#0284C7', '#F59E0B', '#64748B', '#EC4899'];

function CustomTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0];
  return (
    <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-md text-xs">
      <div className="font-bold text-slate-800 mb-0.5">{entry.name}</div>
      <div className="text-[11px] text-slate-600">
        Amount: <span className="font-bold text-slate-900">{formatCurrency(entry.value)}</span>
      </div>
      <div className="text-[11px] font-semibold text-emerald-600 mt-0.5">
        Share: {entry.payload.percentage}%
      </div>
    </div>
  );
}

export default function PaymentModes({ range, from, to, className = '' }) {
  const query = useDashboardQuery({
    widget: 'chart_paymentModes',
    range,
    from,
    to,
    queryKey: ['dashboard', 'chart', 'paymentModes', range, from, to],
    queryFn: () => dashboardApi.getPaymentModes({ range, from, to }),
  });

  const { data, isLoading } = query;
  const modes = Array.isArray(data) ? data : [];
  const isEmpty = !isLoading && (modes.length === 0 || modes.every((m) => Number(m.amount) === 0));

  const chartData = modes.map((m) => ({
    name: m.label || m.mode,
    value: Number(m.amount || 0),
    percentage: m.percentage,
  }));

  return (
    <WidgetCard
      title="Payment Modes"
      subtitle="Collections breakdown by mode"
      icon={Wallet}
      query={query}
      isEmpty={isEmpty}
      emptyMessage="No payment data for this period"
      className={className}
    >
      <div className="h-64 w-full flex-1 flex items-center justify-center pt-1 min-h-[256px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <title>Payment Modes Distribution Chart</title>
            <Pie
              data={chartData}
              cx="50%"
              cy="45%"
              innerRadius={55}
              outerRadius={80}
              paddingAngle={3}
              dataKey="value"
            >
              {chartData.map((_, index) => (
                <Cell key={`mode-cell-${index}`} fill={MODE_COLORS[index % MODE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip content={<CustomTooltip />} />
            <Legend verticalAlign="bottom" height={36} iconType="circle" />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </WidgetCard>
  );
}
