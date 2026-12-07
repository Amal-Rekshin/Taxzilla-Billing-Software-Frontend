import { AlertTriangle, BookOpen, CheckCircle2, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import api from '../../../services/api';
import { formatDateInput } from '../../../utils/dateUtils';

/**
 * General ledger trial balance (GET /api/ledger/trial-balance): every account posted by journal vouchers and loans
 * (opening balances, repayments, reversals), with its debit or credit balance as of `asOf`, and the totals. The server
 * computes it from the double-entry postings, so the two totals must be equal; a difference is shown, never hidden.
 */
const money = (v) => Number(Math.abs(v || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function LedgerTrialBalancePanel({ asOf }) {
  const isoAsOf = formatDateInput(asOf) || undefined;
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    api.ledger.trialBalance({ asOf: isoAsOf })
      .then((data) => setState({ loading: false, error: null, data }))
      .catch((err) => setState({ loading: false, error: err?.message || 'Could not load the general ledger', data: null }));
  };
  useEffect(load, [isoAsOf]); // eslint-disable-line react-hooks/exhaustive-deps

  const accounts = (state.data?.accounts || []).filter((a) => Math.abs(Number(a.balance || 0)) >= 0.005);
  const totalDr = accounts.reduce((s, a) => s + (Number(a.balance) > 0 ? Number(a.balance) : 0), 0);
  const totalCr = accounts.reduce((s, a) => s + (Number(a.balance) < 0 ? -Number(a.balance) : 0), 0);
  const balanced = Math.abs(totalDr - totalCr) < 0.005;

  return (
    <section className="mx-4 my-4 border border-slate-200 rounded-xl overflow-hidden bg-white" data-testid="ledger-trial-balance">
      <header className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 font-bold text-slate-800">
          <BookOpen className="w-4 h-4 text-[#753c8d]" />
          General Ledger: Journal Vouchers &amp; Loans
          <span className="font-normal text-slate-500">(balances as of {asOf})</span>
        </div>
        {!state.loading && !state.error && accounts.length > 0 && (
          <span className={`font-bold ${balanced ? 'text-emerald-700' : 'text-rose-700'}`} data-testid="ledger-balanced">
            {balanced
              ? <><CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />Debits equal credits</>
              : <><AlertTriangle className="w-3.5 h-3.5 inline mr-1" />Out of balance by ₹ {money(totalDr - totalCr)}</>}
          </span>
        )}
      </header>
      {state.loading ? (
        <p className="px-4 py-6 text-xs text-slate-500" role="status"><Loader2 className="w-3.5 h-3.5 inline animate-spin mr-1" />Loading the general ledger…</p>
      ) : state.error ? (
        <p className="px-4 py-6 text-xs text-rose-600" role="alert">
          {state.error} <button type="button" className="underline font-bold cursor-pointer" onClick={load}>Retry</button>
        </p>
      ) : accounts.length === 0 ? (
        <p className="px-4 py-6 text-xs text-slate-500">No journal vouchers or loan postings up to this date.</p>
      ) : (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
              <th className="py-2 px-4">Account</th>
              <th className="py-2 px-4 w-40 text-right">Debit (₹)</th>
              <th className="py-2 px-4 w-40 text-right">Credit (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {accounts.map((a) => (
              <tr key={a.accountKey} data-testid="ledger-tb-row">
                <td className="py-2 px-4">
                  {a.accountCode ? <span className="font-mono text-slate-400 mr-2">{a.accountCode}</span> : null}
                  {a.accountName}
                  {a.cashBankAccountId ? <span className="ml-2 text-[10px] text-sky-700">(cash / bank)</span> : null}
                </td>
                <td className="py-2 px-4 text-right font-mono">{Number(a.balance) > 0 ? money(a.balance) : ''}</td>
                <td className="py-2 px-4 text-right font-mono">{Number(a.balance) < 0 ? money(a.balance) : ''}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-300 font-bold">
              <td className="py-2 px-4">Total</td>
              <td className="py-2 px-4 text-right font-mono" data-testid="ledger-total-debit">{money(totalDr)}</td>
              <td className="py-2 px-4 text-right font-mono" data-testid="ledger-total-credit">{money(totalCr)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}
