import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, Clock, Phone } from 'lucide-react';
import { WidgetCard } from './shared/WidgetCard';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { dashboardApi } from '../api/dashboardApi';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate } from '../utils/formatDate';

export function BillsToPay({ days = 7, className = '' }) {
  const navigate = useNavigate();
  const query = useDashboardQuery({
    queryKey: ['dashboard', 'billsToPay', days],
    queryFn: () => dashboardApi.getBillsToPay(days),
  });

  const { data } = query;
  const bills = Array.isArray(data) ? data : [];
  const isEmpty = bills.length === 0;

  const handlePay = (bill) => {
    navigate('/create-payment-out', {
      state: {
        editData: {
          billId: bill.id,
          partyId: bill.partyId,
          partyName: bill.partyName,
          amount: bill.balance,
        },
      },
    });
  };

  return (
    <WidgetCard
      title="Bills to Pay"
      subtitle={`Purchase bills due in the next ${days} days`}
      icon={CreditCard}
      query={query}
      isEmpty={isEmpty}
      emptyMessage={`No bills due in the next ${days} days`}
      className={className}
    >
      <div className="overflow-x-auto -mx-4 -mb-4">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/50 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
              <th className="py-2.5 px-4">Supplier</th>
              <th className="py-2.5 px-3">Bill No.</th>
              <th className="py-2.5 px-3">Due Date</th>
              <th className="py-2.5 px-3 text-right">Balance Due</th>
              <th className="py-2.5 px-3 text-center">Urgency</th>
              <th className="py-2.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {bills.map((bill) => {
              const isDueToday = bill.daysLeft === 0;
              const isUrgent = bill.daysLeft <= 3;

              return (
                <tr key={bill.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-slate-900">{bill.partyName || 'Unknown Supplier'}</div>
                    {bill.partyPhone && (
                      <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-0.5">
                        <Phone className="w-3 h-3" />
                        <span>{bill.partyPhone}</span>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                    {bill.billNumber || '—'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {formatDate(bill.dueDate)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-red-600">
                    {formatCurrency(bill.balance)}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isDueToday
                          ? 'bg-red-50 text-red-700 border border-red-200/60'
                          : isUrgent
                          ? 'bg-amber-50 text-amber-700 border border-amber-200/60'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Clock className="w-2.5 h-2.5" />
                      <span>{isDueToday ? 'Due Today' : `${bill.daysLeft}d left`}</span>
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handlePay(bill)}
                      className="px-2.5 py-1 text-xs font-semibold text-brand-purple bg-purple-50 hover:bg-purple-100 border border-purple-200/60 rounded-lg transition-colors cursor-pointer"
                    >
                      Record Payment
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </WidgetCard>
  );
}
