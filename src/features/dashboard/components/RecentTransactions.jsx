import React from 'react';
import { History, Printer, Edit3, CreditCard, Share2, ArrowRight } from 'lucide-react';
import { WidgetCard } from './shared/WidgetCard';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { dashboardApi } from '../api/dashboardApi';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate } from '../utils/formatDate';
import { useCurrencySymbol } from '../../../hooks/useFirmSettings';

export function RecentTransactions({ onNavigate, className = '' }) {
  useCurrencySymbol();
  const { data = [], isLoading, isError, error, refetch } = useDashboardQuery({
    widget: 'recent-transactions',
    queryFn: () => dashboardApi.getRecentTransactions(5),
  });

  const getBadgeStyle = (status) => {
    switch (String(status).toUpperCase()) {
      case 'PAID':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'PARTIAL':
      case 'PARTIALLY_PAID':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'CANCELLED':
        return 'bg-slate-100 text-slate-500 border-slate-200';
      default:
        return 'bg-rose-50 text-rose-700 border-rose-200';
    }
  };

  const formatType = (type) => {
    switch (String(type).toUpperCase()) {
      case 'SALE_INVOICE':
        return 'Sale';
      case 'PURCHASE_BILL':
        return 'Purchase';
      case 'SALE_RETURN':
        return 'Credit Note';
      case 'PURCHASE_RETURN':
        return 'Debit Note';
      case 'ESTIMATE':
        return 'Estimate';
      case 'SALE_ORDER':
        return 'Sale Order';
      case 'DELIVERY_CHALLAN':
        return 'Challan';
      default:
        return type;
    }
  };

  return (
    <WidgetCard
      title="Recent Transactions"
      subtitle="Latest 5 vouchers"
      icon={History}
      isLoading={isLoading}
      isError={isError}
      error={error}
      onRetry={refetch}
      isEmpty={!isLoading && !isError && data.length === 0}
      emptyMessage="No transactions yet"
      emptyDescription="Create your first invoice to view recent voucher activity."
      emptyActionLabel="Create your first invoice"
      onEmptyAction={() => typeof onNavigate === 'function' && onNavigate('/create-sale')}
      // headerAction={
      //   <button
      //     type="button"
      //     onClick={() => typeof onNavigate === 'function' && onNavigate('/sales-invoices')}
      //     className="flex items-center gap-1 text-xs font-semibold text-brand-purple hover:underline cursor-pointer"
      //   >
      //     <span>View All</span>
      //     <ArrowRight className="w-3.5 h-3.5" />
      //   </button>
      // }
      skeletonVariant="table"
      skeletonRows={5}
      className={className}
    >
      <div className="overflow-x-auto -mx-4 -my-4">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">
            <tr>
              <th className="py-3 pl-4 pr-3 text-left">Type</th>
              <th className="py-3 px-3 text-left">Voucher No.</th>
              <th className="py-3 px-3 text-left">Party</th>
              <th className="py-3 px-3 text-left">Date</th>
              <th className="py-3 px-3 text-right">Amount</th>
              <th className="py-3 pl-3 pr-4 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.map((tx) => (
              <tr key={tx.id} className="hover:bg-slate-50/50 transition">
                <td className="py-3 pl-4 pr-3 font-medium text-slate-700">
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                    {formatType(tx.type)}
                  </span>
                </td>
                <td className="py-3 px-3 font-mono text-[11px] font-medium text-slate-900">
                  {tx.number}
                </td>
                <td className="py-3 px-3 font-medium text-slate-900 max-w-[150px] truncate" title={tx.partyName}>
                  {tx.partyName}
                </td>
                <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                  {formatDate(tx.date)}
                </td>
                <td className="py-3 px-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatCurrency(tx.total)}
                </td>
                <td className="py-3 pl-3 pr-4 text-center">
                  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${getBadgeStyle(tx.status)}`}>
                    {tx.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WidgetCard>
  );
}
