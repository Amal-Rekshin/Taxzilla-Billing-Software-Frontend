import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BarChart3, Building, Receipt, ShoppingCart, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../../services/api';
import { CustomizeMenu, useWidgetPreferences } from '../../../features/dashboard/components/CustomizeMenu';

const HIERARCHY_WIDGET_CATALOG = [
  {
    category: 'Business KPIs',
    items: [
      { id: 'hbSalesKpi', label: 'Total Sales' },
      { id: 'hbPurchasesKpi', label: 'Total Purchases' },
      { id: 'hbExpensesKpi', label: 'Expenses' },
      { id: 'hbNetKpi', label: 'Net Profit' },
      { id: 'hbReceivablesKpi', label: 'Receivables' },
      { id: 'hbPayablesKpi', label: 'Payables' },
    ],
  },
  {
    category: 'Charts & Breakdown',
    items: [
      { id: 'hbMonthlyChart', label: 'Monthly Sales, Purchases & Expenses' },
      { id: 'hbTopCustomers', label: 'Top Customers' },
      { id: 'hbTopSuppliers', label: 'Top Suppliers' },
      { id: 'hbBySegment', label: 'By Admin / By Firm' },
      { id: 'hbRecentTransactions', label: 'Recent Transactions' },
      { id: 'hbLowStock', label: 'Low Stock Alerts' },
    ],
  },
];

/**
 * Combined business figures across the caller's hierarchy (GET /api/hierarchy/business-overview).
 * Every number is computed and authorized by the backend; this component only renders it.
 *   Super Admin: their own and every Admin's organization, with a row per Admin.
 *   Admin: their organization's firms, own records + their Users'.
 *   User: their assigned firms, own records only.
 */

const RANGES = [
  { id: '12m', label: 'Last 12 months', months: 12 },
  { id: '6m', label: 'Last 6 months', months: 6 },
  { id: '3m', label: 'Last 3 months', months: 3 },
];

const inr = (v) => {
  const n = Number(v || 0);
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const isoDate = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const TYPE_LABELS = {
  SALE_INVOICE: 'Sale Invoice',
  SALE_RETURN: 'Credit Note',
  SALE_ORDER: 'Sale Order',
  ESTIMATE: 'Estimate',
  PROFORMA: 'Proforma',
  DELIVERY_CHALLAN: 'Delivery Challan',
  PURCHASE_BILL: 'Purchase Bill',
  PURCHASE_ORDER: 'Purchase Order',
  PURCHASE_RETURN: 'Debit Note',
};

function Kpi({ label, value, sub, icon: Icon, tone }) {
  return (
    <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between min-w-0">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">{label}</span>
        <Icon className={`w-4 h-4 shrink-0 ${tone}`} />
      </div>
      <div className="text-xl font-black text-slate-900 tracking-tight truncate">{value}</div>
      {sub && <div className="mt-2 pt-2 border-t border-slate-100 text-[10px] text-slate-500 font-medium truncate">{sub}</div>}
    </div>
  );
}

function PartyList({ title, rows }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-4 min-w-0">
      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-3">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-slate-400">No documents in this period.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.name} className="flex items-center justify-between gap-3 text-xs">
              <span className="truncate text-slate-700 font-semibold">{r.name}</span>
              <span className="shrink-0 font-bold text-slate-900">{inr(r.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function HierarchyBusinessOverview() {
  const [rangeId, setRangeId] = useState('12m');
  const { hiddenWidgets, isHidden, toggleWidget, resetWidgets } = useWidgetPreferences('taxzilla_hierarchy_hidden_widgets');

  const { from, to } = useMemo(() => {
    const months = RANGES.find((r) => r.id === rangeId)?.months || 12;
    const end = new Date();
    const start = new Date(end.getFullYear(), end.getMonth() - (months - 1), 1);
    return { from: isoDate(start), to: isoDate(end) };
  }, [rangeId]);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['hierarchyBusinessOverview', from, to],
    queryFn: () => api.hierarchy.businessOverview({ from, to }),
    staleTime: 60000,
  });

  const totals = data?.totals || {};
  const byAdmin = data?.byAdmin || [];
  const byFirm = data?.byFirm || [];
  const monthly = (data?.monthly || []).map((m) => ({
    month: m.month,
    Sales: Number(m.sales || 0),
    Purchases: Number(m.purchases || 0),
    Expenses: Number(m.expenses || 0),
  }));
  const segments = byAdmin.length > 0 ? byAdmin : byFirm;

  return (
    <section className="space-y-3.5" aria-labelledby="hierarchy-business-overview-title">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="min-w-0">
          <h2 id="hierarchy-business-overview-title" className="text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#753C8D]" />
            Hierarchy Business Overview
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {data?.scope?.visibility || 'Combined sales, purchases and expenses of your hierarchy'}
            {data?.scope ? ` · ${data.scope.firms} firm${data.scope.firms === 1 ? '' : 's'}` : ''}
            {' · read-only'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
          <div className="flex items-center gap-1.5" role="group" aria-label="Period">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRangeId(r.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  rangeId === r.id
                    ? 'bg-[#753C8D] text-white border-[#753C8D]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <CustomizeMenu
            catalog={HIERARCHY_WIDGET_CATALOG}
            title="Customize Business Overview"
            subtitle="Show or hide hierarchy widgets"
            hiddenWidgets={hiddenWidgets}
            onToggleWidget={toggleWidget}
            onReset={resetWidgets}
          />
        </div>
      </div>

      {isError ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl p-4">
          Could not load the hierarchy overview{error?.message ? `: ${error.message}` : ''}.
        </div>
      ) : (
        <>
          {(!isHidden('hbSalesKpi') || !isHidden('hbPurchasesKpi') || !isHidden('hbExpensesKpi') || !isHidden('hbNetKpi') || !isHidden('hbReceivablesKpi') || !isHidden('hbPayablesKpi')) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
            {!isHidden('hbSalesKpi') && (
              <Kpi label="Total Sales" icon={TrendingUp} tone="text-emerald-600"
                value={isLoading ? '…' : inr(totals.sales)} sub={`${totals.salesCount ?? 0} invoices`} />
            )}
            {!isHidden('hbPurchasesKpi') && (
              <Kpi label="Total Purchases" icon={ShoppingCart} tone="text-sky-600"
                value={isLoading ? '…' : inr(totals.purchases)} sub={`${totals.purchaseCount ?? 0} bills`} />
            )}
            {!isHidden('hbExpensesKpi') && (
              <Kpi label="Expenses" icon={Receipt} tone="text-amber-600"
                value={isLoading ? '…' : inr(totals.expenses)} sub="in the period" />
            )}
            {!isHidden('hbNetKpi') && (
              <Kpi label="Net (Sales − Purchases − Expenses)" icon={Wallet} tone="text-[#753C8D]"
                value={isLoading ? '…' : inr(totals.netProfit)} sub="cash-basis estimate" />
            )}
            {!isHidden('hbReceivablesKpi') && (
              <Kpi label="Receivables" icon={TrendingUp} tone="text-emerald-600"
                value={isLoading ? '…' : inr(totals.receivables)} sub={`received ${inr(totals.paymentsIn)}`} />
            )}
            {!isHidden('hbPayablesKpi') && (
              <Kpi label="Payables" icon={TrendingDown} tone="text-rose-600"
                value={isLoading ? '…' : inr(totals.payables)} sub={`paid ${inr(totals.paymentsOut)}`} />
            )}
          </div>
          )}

          {(!isHidden('hbMonthlyChart') || !isHidden('hbTopCustomers') || !isHidden('hbTopSuppliers')) && (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-3.5">
            {!isHidden('hbMonthlyChart') && (
            <div className={`${isHidden('hbTopCustomers') && isHidden('hbTopSuppliers') ? 'xl:col-span-3' : 'xl:col-span-2'} bg-white rounded-xl border border-slate-200/90 shadow-2xs p-4 min-w-0`}>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-3">Monthly Sales, Purchases & Expenses</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthly} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => (v >= 100000 ? `${Math.round(v / 1000)}k` : v)} width={48} />
                    <Tooltip formatter={(v) => inr(v)} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Sales" fill="#85C041" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Purchases" fill="#753C8D" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Expenses" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            )}
            {(!isHidden('hbTopCustomers') || !isHidden('hbTopSuppliers')) && (
            <div className={`grid grid-cols-1 gap-3.5 min-w-0 ${isHidden('hbMonthlyChart') ? 'xl:col-span-3' : ''}`}>
              {!isHidden('hbTopCustomers') && <PartyList title="Top Customers" rows={data?.topCustomers || []} />}
              {!isHidden('hbTopSuppliers') && <PartyList title="Top Suppliers" rows={data?.topSuppliers || []} />}
            </div>
            )}
          </div>
          )}

          {!isHidden('hbBySegment') && (
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-4 min-w-0">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-3 flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5" />
              {byAdmin.length > 0 ? 'By Admin' : 'By Firm'}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[640px]">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                    <th className="py-2 pr-3 font-bold">{byAdmin.length > 0 ? 'Admin / Organization' : 'Firm'}</th>
                    {byAdmin.length > 0 && <th className="py-2 pr-3 font-bold text-right">Firms</th>}
                    <th className="py-2 pr-3 font-bold text-right">Sales</th>
                    <th className="py-2 pr-3 font-bold text-right">Purchases</th>
                    <th className="py-2 pr-3 font-bold text-right">Expenses</th>
                    <th className="py-2 pr-3 font-bold text-right">Receivables</th>
                    <th className="py-2 font-bold text-right">Payables</th>
                  </tr>
                </thead>
                <tbody>
                  {segments.length === 0 ? (
                    <tr><td colSpan={7} className="py-4 text-center text-slate-400">{isLoading ? 'Loading…' : 'No firms in your hierarchy yet.'}</td></tr>
                  ) : segments.map((s) => (
                    <tr key={s.id} className="border-b border-slate-50 last:border-0">
                      <td className="py-2 pr-3">
                        <div className="font-semibold text-slate-800 truncate max-w-[260px]">{s.adminName || s.name}</div>
                        {s.adminName && <div className="text-[10px] text-slate-500 truncate max-w-[260px]">{s.name}</div>}
                      </td>
                      {byAdmin.length > 0 && <td className="py-2 pr-3 text-right text-slate-700">{s.firmCount}</td>}
                      <td className="py-2 pr-3 text-right font-semibold text-slate-900">{inr(s.totals?.sales)}</td>
                      <td className="py-2 pr-3 text-right text-slate-700">{inr(s.totals?.purchases)}</td>
                      <td className="py-2 pr-3 text-right text-slate-700">{inr(s.totals?.expenses)}</td>
                      <td className="py-2 pr-3 text-right text-emerald-700">{inr(s.totals?.receivables)}</td>
                      <td className="py-2 text-right text-rose-700">{inr(s.totals?.payables)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {(!isHidden('hbRecentTransactions') || !isHidden('hbLowStock')) && (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-3.5">
            {!isHidden('hbRecentTransactions') && (
            <div className={`${isHidden('hbLowStock') ? 'xl:col-span-3' : 'xl:col-span-2'} bg-white rounded-xl border border-slate-200/90 shadow-2xs p-4 min-w-0`}>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-3">Recent Transactions</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs min-w-[560px]">
                  <thead>
                    <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                      <th className="py-2 pr-3 font-bold">Date</th>
                      <th className="py-2 pr-3 font-bold">Document</th>
                      <th className="py-2 pr-3 font-bold">Party</th>
                      <th className="py-2 pr-3 font-bold">Firm</th>
                      <th className="py-2 pr-3 font-bold">Owner</th>
                      <th className="py-2 font-bold text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.recentTransactions || []).length === 0 ? (
                      <tr><td colSpan={6} className="py-4 text-center text-slate-400">{isLoading ? 'Loading…' : 'No transactions yet.'}</td></tr>
                    ) : data.recentTransactions.map((t) => (
                      <tr key={t.id} className="border-b border-slate-50 last:border-0">
                        <td className="py-2 pr-3 text-slate-600 whitespace-nowrap">{t.date}</td>
                        <td className="py-2 pr-3">
                          <div className="font-semibold text-slate-800">{t.number}</div>
                          <div className="text-[10px] text-slate-500">{TYPE_LABELS[t.type] || t.type}</div>
                        </td>
                        <td className="py-2 pr-3 text-slate-700 truncate max-w-[160px]">{t.partyName}</td>
                        <td className="py-2 pr-3 text-slate-600 truncate max-w-[140px]">{t.firmName}</td>
                        <td className="py-2 pr-3 text-slate-600 truncate max-w-[120px]">{t.ownerName || '—'}</td>
                        <td className="py-2 text-right font-semibold text-slate-900">{inr(t.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            )}
            {!isHidden('hbLowStock') && (
            <div className={`bg-white rounded-xl border border-slate-200/90 shadow-2xs p-4 min-w-0 ${isHidden('hbRecentTransactions') ? 'xl:col-span-3' : ''}`}>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-3 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                Low Stock Alerts
              </h3>
              {(data?.lowStock || []).length === 0 ? (
                <p className="text-xs text-slate-400">{isLoading ? 'Loading…' : 'No items below their reorder level.'}</p>
              ) : (
                <ul className="space-y-2">
                  {data.lowStock.map((i) => (
                    <li key={`${i.firmId}-${i.itemName}`} className="text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate font-semibold text-slate-800">{i.itemName}</span>
                        <span className="shrink-0 font-bold text-rose-700">{Number(i.currentStock)} / {Number(i.lowStockAlert)}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">{i.firmName}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            )}
          </div>
          )}
        </>
      )}
    </section>
  );
}
