import React, { useState } from 'react';
import { AlertCircle, CreditCard, Clock, MessageSquare, Phone } from 'lucide-react';
import { WidgetCard } from './shared/WidgetCard';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { dashboardApi } from '../api/dashboardApi';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDate } from '../utils/formatDate';
import { PaymentReminderModal } from './PaymentReminderModal';

export function OverdueInvoices({ onNavigate, className = '' }) {
  const { data = [], isLoading, isError, error, refetch } = useDashboardQuery({
    widget: 'overdue-invoices',
    queryFn: () => dashboardApi.getOverdueInvoices(5),
  });

  const [reminderInvoice, setReminderInvoice] = useState(null);

  const handleRecordPayment = (row) => {
    if (typeof onNavigate === 'function') {
      onNavigate(`/payment-in?partyId=${row.partyId || ''}&invoiceId=${row.id}&balance=${row.balance}`);
    }
  };

  const handleAddPhone = (row) => {
    if (typeof onNavigate === 'function') {
      onNavigate(`/parties?edit=${row.partyId || ''}`);
    }
  };

  return (
    <>
      <WidgetCard
        title="Overdue Invoices"
        subtitle="Top receivables pending payment"
        icon={AlertCircle}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={refetch}
        isEmpty={!isLoading && !isError && data.length === 0}
        emptyMessage="No overdue invoices"
        emptyDescription="All customer invoices are settled on time."
        skeletonVariant="table"
        skeletonRows={5}
        className={className}
      >
        <div className="overflow-x-auto -mx-4 -my-4">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="py-2.5 pl-4 pr-3">Party</th>
                <th className="py-2.5 px-3">Invoice No.</th>
                <th className="py-2.5 px-3">Due Date</th>
                <th className="py-2.5 px-3 text-right">Balance</th>
                <th className="py-2.5 pr-4 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/50 transition">
                  <td className="py-2.5 pl-4 pr-3 font-medium text-slate-900 max-w-[140px] truncate" title={row.partyName}>
                    {row.partyName}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 font-mono text-[11px]">{row.number}</td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5">
                      <span>{formatDate(row.dueDate)}</span>
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700">
                        <Clock className="w-2.5 h-2.5" />
                        {row.daysOverdue}d
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                    {formatCurrency(row.balance)}
                  </td>
                  <td className="py-2.5 pr-4 pl-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {/* Remind or Add Phone Action */}
                      {row.partyPhone ? (
                        <button
                          type="button"
                          onClick={() => setReminderInvoice(row)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition cursor-pointer"
                          title={`Send WhatsApp reminder to ${row.partyName}`}
                        >
                          <MessageSquare className="w-3 h-3 text-emerald-600" />
                          <span>Remind</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAddPhone(row)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100 transition cursor-pointer"
                          title="Party has no phone number. Click to add phone number."
                        >
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>Add phone</span>
                        </button>
                      )}

                      {/* Pay Action */}
                      <button
                        type="button"
                        onClick={() => handleRecordPayment(row)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition cursor-pointer"
                        title={`Record payment for ${row.number}`}
                      >
                        <CreditCard className="w-3 h-3 text-indigo-600" />
                        <span>Pay</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </WidgetCard>

      {/* Reminder Modal */}
      {reminderInvoice && (
        <PaymentReminderModal
          isOpen={Boolean(reminderInvoice)}
          onClose={() => setReminderInvoice(null)}
          invoice={reminderInvoice}
          onSuccess={() => refetch()}
        />
      )}
    </>
  );
}
