import React from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from 'recharts';
import { PieChart as PieChartIcon } from 'lucide-react';
import { WidgetCard } from '../shared/WidgetCard';
import { useDashboardQuery } from '../../hooks/useDashboardQuery';
import { dashboardApi } from '../../api/dashboardApi';
import { formatCurrency } from '../../utils/formatCurrency';

const CATEGORY_COLORS = ['#753C8D', '#0EA5E9', '#F59E0B', '#10B981', '#8B5CF6', '#EC4899', '#64748B'];

function CustomTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0];
  return (
    <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-md text-xs">
      <div className="font-bold text-slate-800 mb-0.5">{entry.name}</div>
      <div className="text-[11px] text-slate-600">
        Sales: <span className="font-bold text-slate-900">{formatCurrency(entry.value)}</span>
      </div>
      <div className="text-[11px] font-semibold text-brand-purple mt-0.5">
        Share: {entry.payload.percentage}%
      </div>
    </div>
  );
}

export default function CategorySales({ range, from, to, className = '' }) {
  const query = useDashboardQuery({
    widget: 'chart_categorySales',
    range,
    from,
    to,
    queryKey: ['dashboard', 'chart', 'categorySales', range, from, to],
    queryFn: () => dashboardApi.getCategorySales({ range, from, to }),
  });

  const { data, isLoading } = query;
  const categories = Array.isArray(data) ? data : [];
  const isEmpty = !isLoading && (categories.length === 0 || categories.every((c) => Number(c.amount) === 0));

  const chartData = categories.map((c) => ({
    name: c.category,
    value: Number(c.amount || 0),
    percentage: c.percentage,
  }));

  return (
    <WidgetCard
      title="Category Sales"
      subtitle="Sales distribution by product category"
      icon={PieChartIcon}
      query={query}
      isEmpty={isEmpty}
      emptyMessage="No category data for this period"
      className={className}
    >
      <div className="h-64 w-full flex-1 flex items-center justify-center pt-1 min-h-[256px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <title>Category-wise Sales Distribution Chart</title>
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
                <Cell key={`cat-cell-${index}`} fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} />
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
