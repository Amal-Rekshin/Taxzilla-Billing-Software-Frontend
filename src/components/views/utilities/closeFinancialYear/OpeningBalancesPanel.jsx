import { AlertTriangle, CheckCircle2, Edit3, Lock, RefreshCw, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import api from '../../../../services/api';
import { formatMoney } from './fyUiHelpers';

const CATEGORIES = [
  'ALL',
  'CASH_BANK',
  'RECEIVABLE',
  'PAYABLE',
  'INVENTORY',
  'FIXED_ASSET',
  'LIABILITY',
  'RETAINED_EARNINGS',
  'CAPITAL_EQUITY',
];

export default function OpeningBalancesPanel({
  targetFy,
  summary,
  canAdjust,
  canApprove,
  onCalculate,
  onUpdated,
  busy,
}) {
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [adjustModal, setAdjustModal] = useState(null);
  const [targetBalanceInput, setTargetBalanceInput] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [savingAdjust, setSavingAdjust] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const entries = useMemo(() => {
    const raw = summary?.entries || [];
    if (categoryFilter === 'ALL') return raw;
    return raw.filter((e) => e.category === categoryFilter);
  }, [summary?.entries, categoryFilter]);

  const openAdjust = (row) => {
    setError('');
    setAdjustModal(row);
    setTargetBalanceInput(String(row.finalOpeningBalance ?? row.calculatedOpeningBalance ?? 0));
    setAdjustReason('');
  };

  const handleSaveAdjust = async (e) => {
    e.preventDefault();
    if (!adjustModal || !targetFy?.id) return;
    setError('');
    if (!adjustReason.trim() || adjustReason.trim().length < 3) {
      setError('Enter a written audit reason (at least 3 characters).');
      return;
    }
    setSavingAdjust(true);
    try {
      const res = await api.financialYears.adjustOpeningBalance(targetFy.id, {
        entryId: adjustModal.id,
        accountKey: adjustModal.accountKey,
        targetFinalBalance: Number(targetBalanceInput),
        reason: adjustReason.trim(),
      });
      setAdjustModal(null);
      setNotice('Opening balance adjustment posted to General Ledger cleanly.');
      onUpdated?.(res);
    } catch (err) {
      setError(err?.message || 'Failed to adjust opening balance');
    } finally {
      setSavingAdjust(false);
    }
  };

  const handleApprove = async () => {
    if (!targetFy?.id) return;
    setError('');
    setApproving(true);
    try {
      const res = await api.financialYears.approveOpeningBalances(targetFy.id, {
        notes: `Approved opening balances for ${targetFy.label}`,
      });
      setNotice(`Opening balances approved for ${targetFy.label}.`);
      onUpdated?.(res);
    } catch (err) {
      setError(err?.message || 'Failed to approve opening balances');
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Opening Balance Review & Management ({targetFy?.label || 'Next Financial Year'})
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Balance Sheet accounts, customer/supplier outstanding invoices, stock quantities, and Retained Earnings net profit carry-forward. Revenue & expenses are closed cleanly.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {typeof onCalculate === 'function' && (
            <button
              type="button"
              disabled={busy}
              onClick={onCalculate}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Recalculate Opening Balances
            </button>
          )}
          {canApprove && summary?.entries?.length > 0 && !summary?.approved && (
            <button
              type="button"
              disabled={!summary?.balanced || approving}
              onClick={handleApprove}
              className="px-4 py-2 rounded-lg bg-[#85c041] hover:bg-[#74ac35] text-white font-bold text-xs shadow-xs disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {approving ? 'Approving...' : 'Approve Opening Balances'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Summary Banner */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500 font-semibold">Total Opening Debits</div>
            <div className="text-sm font-extrabold text-slate-900 mt-1">{formatMoney(summary.totalDebit)}</div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500 font-semibold">Total Opening Credits</div>
            <div className="text-sm font-extrabold text-slate-900 mt-1">{formatMoney(summary.totalCredit)}</div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 bg-purple-50/70">
            <div className="text-[11px] text-[#753c8d] font-semibold">Net Profit to Retained Earnings</div>
            <div className="text-sm font-extrabold text-[#753c8d] mt-1">{formatMoney(summary.netProfitTransferred)}</div>
          </div>
          <div className={`p-3 rounded-lg border ${summary.balanced ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'}`}>
            <div className="text-[11px] text-slate-600 font-semibold">Trial Balance Check</div>
            <div className={`text-sm font-extrabold mt-1 ${summary.balanced ? 'text-emerald-700' : 'text-rose-700'}`}>
              {summary.balanced ? 'Balanced (₹0.00 diff)' : `Diff: ${formatMoney(summary.balanceDifference)}`}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 bg-white">
            <div className="text-[11px] text-slate-500 font-semibold">Approval Status</div>
            <div className="text-sm font-extrabold text-slate-900 mt-1">
              {summary.approved ? 'Approved / Posted' : 'Pending Owner Review'}
            </div>
          </div>
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
              categoryFilter === cat
                ? 'bg-[#753c8d] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {cat.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      {/* Table */}
      {!summary || entries.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
          No opening balance entries computed yet for {targetFy?.label || 'next FY'}. Click &ldquo;Recalculate Opening Balances&rdquo; or run Step 5 in the Closing Workflow.
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                <th className="py-2.5 px-3">Account / Item</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-right">Prev Closing</th>
                <th className="py-2.5 px-3 text-right">Calculated</th>
                <th className="py-2.5 px-3 text-right">Adjustment</th>
                <th className="py-2.5 px-3 text-right">Final Opening</th>
                <th className="py-2.5 px-3 text-right">Dr / Cr</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((row) => {
                const isSubledgerStock = row.entityType === 'ITEM_DETAIL';
                const openInvoices = row.metadata?.openInvoices || row.metadata?.openBills || [];
                return (
                  <tr key={row.id || row.accountKey} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-900">{row.accountName}</div>
                      <div className="text-[10px] text-slate-500 flex flex-wrap gap-2 mt-0.5">
                        {row.accountCode && <span className="font-mono">Code: {row.accountCode}</span>}
                        {isSubledgerStock && (
                          <span className="text-[#753c8d] font-semibold">
                            Stock Qty: {row.quantity} @ {formatMoney(row.unitCost)}
                          </span>
                        )}
                        {Array.isArray(openInvoices) && openInvoices.length > 0 && (
                          <span className="text-amber-700 font-semibold">
                            {openInvoices.length} Open Doc Ref(s): {openInvoices.slice(0, 3).map((d) => d.number).join(', ')}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {row.category}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{formatMoney(row.previousClosingBalance)}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatMoney(row.calculatedOpeningBalance)}</td>
                    <td className="py-2 px-3 text-right font-mono text-amber-700">
                      {Number(row.adjustmentAmount || 0) !== 0 ? formatMoney(row.adjustmentAmount) : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                      {formatMoney(row.finalOpeningBalance)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {isSubledgerStock ? (
                        <span className="text-[10px] text-slate-400">Stock Subledger</span>
                      ) : Number(row.openingDebit || 0) > 0 ? (
                        <span className="text-emerald-700 font-bold">Dr {formatMoney(row.openingDebit)}</span>
                      ) : (
                        <span className="text-sky-700 font-bold">Cr {formatMoney(row.openingCredit)}</span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {row.status}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right">
                      {canAdjust && !isSubledgerStock ? (
                        <button
                          type="button"
                          onClick={() => openAdjust(row)}
                          className="px-2.5 py-1 rounded border border-purple-200 bg-purple-50 text-[#753c8d] font-bold text-[11px] hover:bg-purple-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" /> Adjust
                        </button>
                      ) : (
                        <span className="text-slate-300 inline-flex items-center">
                          <Lock className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Controlled Adjustment Modal */}
      {adjustModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Controlled Opening Balance Adjustment</h4>
                <p className="text-[11px] text-slate-500">{adjustModal.accountName}</p>
              </div>
              <button type="button" onClick={() => setAdjustModal(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdjust} className="space-y-3 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between">
                <span>Calculated Closing Carry-Forward:</span>
                <strong>{formatMoney(adjustModal.calculatedOpeningBalance)}</strong>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Adjusted Opening Balance (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={targetBalanceInput}
                  onChange={(e) => setTargetBalanceInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Audit Reason *</label>
                <textarea
                  rows={2}
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Auditor year-end bank reconciliation adjustment"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                  required
                />
              </div>

              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Calculated values are preserved. An auditable double-entry adjustment against Opening Balance Adjustment Equity (3010) keeps Debits = Credits balanced.
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdjust}
                  className="px-4 py-2 rounded-lg bg-[#753c8d] hover:bg-[#632d78] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingAdjust ? 'Posting...' : 'Post Auditable Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
