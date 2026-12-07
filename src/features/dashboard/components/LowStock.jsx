import React from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { WidgetCard } from './shared/WidgetCard';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { dashboardApi } from '../api/dashboardApi';

export function LowStock({ className = '' }) {
  const { data = [], isLoading, isError, error, refetch } = useDashboardQuery({
    widget: 'low-stock',
    queryFn: () => dashboardApi.getLowStock(5),
  });

  return (
    <WidgetCard
      title="Low Stock Alert"
      subtitle="Items at or below reorder level"
      icon={AlertTriangle}
      isLoading={isLoading}
      isError={isError}
      error={error}
      onRetry={refetch}
      isEmpty={!isLoading && !isError && data.length === 0}
      emptyMessage="All items are well stocked"
      emptyDescription="No products are currently below their minimum threshold."
      emptyIcon={ShieldCheck}
      skeletonVariant="table"
      skeletonRows={5}
      className={className}
    >
      <div className="overflow-x-auto -mx-4 -my-4">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">
            <tr>
              <th className="py-2.5 pl-4 pr-3">Item</th>
              <th className="py-2.5 px-3 text-right">In Stock</th>
              <th className="py-2.5 px-3 text-right">Reorder Level</th>
              <th className="py-2.5 pr-4 pl-3">Location / Godown</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/50 transition">
                <td className="py-2.5 pl-4 pr-3">
                  <div className="font-medium text-slate-900 max-w-[140px] truncate" title={item.name}>
                    {item.name}
                  </div>
                  {item.itemCode && <div className="text-[10px] text-slate-400 font-mono">{item.itemCode}</div>}
                </td>
                <td className="py-2.5 px-3 text-right">
                  <span className="font-bold text-rose-600 px-1.5 py-0.5 rounded bg-rose-50 text-[11px]">
                    {Number(item.currentStock || 0).toLocaleString('en-IN')} {item.unit || ''}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right font-medium text-slate-500">
                  {Number(item.lowStockAlert || 0).toLocaleString('en-IN')}
                </td>
                <td className="py-2.5 pr-4 pl-3 text-slate-500 text-[11px] max-w-[100px] truncate" title={item.godown}>
                  {item.godown || 'Main Store'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WidgetCard>
  );
}
