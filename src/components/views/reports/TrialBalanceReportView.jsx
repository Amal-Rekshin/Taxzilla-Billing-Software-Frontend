import { Check, ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import api from '../../../services/api';
import { formatDateDisplay, formatDateInput, getLiveDatePresets } from '../../../utils/dateUtils';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import { printPageReport } from '../../../features/reports/actions/pageReport';
import { BasisNote, DifferenceBadge, VirtualRows } from '../../../features/reports/ledgerReport';
import { downloadCsv, groupPartyAccounts, money, num } from '../../../features/reports/ledgerReportUtils';

/**
 * Trial Balance (item 10): read from the server (GET /reports/trial-balance), computed from the double-entry ledger.
 * Every account's closing balance as of the "to" date, debit or credit, with the totals and the difference as the
 * server reports them. No client-side accounting and no balancing figure: if debits and credits differ, it shows.
 */
const SECTIONS = [
  ['ASSET', 'Assets'],
  ['LIABILITY', 'Liabilities'],
  ['EQUITY', 'Capital & Equity'],
  ['INCOME', 'Income'],
  ['EXPENSE', 'Expenses'],
];
const KNOWN = new Set(SECTIONS.map(([t]) => t));

function presetDates(name) {
  const p = getLiveDatePresets()[name];
  return p ? [p.startDisplay, p.endDisplay] : [formatDateDisplay(new Date()), formatDateDisplay(new Date())];
}

function Amounts({ balance }) {
  const b = num(balance);
  return (
    <>
      <span className="text-right font-mono">{b > 0.004 ? money(b) : ''}</span>
      <span className="text-right font-mono">{b < -0.004 ? money(b) : ''}</span>
    </>
  );
}

const ROW = 'grid grid-cols-[1fr_160px_160px] gap-2 items-center px-4 text-xs';

export default function TrialBalanceReportView() {
  const [period, setPeriod] = useState('This Financial Year');
  const [fromDate, setFromDate] = useState(() => presetDates('This Financial Year')[0]);
  const [toDate, setToDate] = useState(() => presetDates('This Financial Year')[1]);
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const [showZeroBalances, setShowZeroBalances] = useState(false);
  const [expanded, setExpanded] = useState(() => new Set());
  const [toastMessage, setToastMessage] = useState('');
  const [tick, setTick] = useState(0);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const asOf = formatDateInput(toDate) || undefined;

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api.reports.getTrialBalance({ asOf })
      .then((data) => active && setState({ loading: false, error: null, data }))
      .catch((err) => active && setState({ loading: false, error: err?.message || 'Could not load the Trial Balance', data: null }));
    return () => { active = false; };
  }, [asOf, tick]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handlePeriodChange = (p) => {
    setPeriod(p);
    const preset = getLiveDatePresets()[p];
    if (preset) {
      setFromDate(preset.startDisplay);
      setToDate(preset.endDisplay);
    }
  };

  const data = state.data;
  const sections = useMemo(() => {
    const rows = (data?.accounts || []).filter((r) => showZeroBalances || Math.abs(num(r.balance)) >= 0.005);
    const list = SECTIONS.map(([type, label]) => ({ type, label, items: groupPartyAccounts(rows.filter((r) => r.accountType === type)) }));
    const other = rows.filter((r) => !KNOWN.has(r.accountType));
    if (other.length) list.push({ type: 'OTHER', label: 'Unclassified', items: groupPartyAccounts(other) });
    return list.filter((s) => s.items.length > 0);
  }, [data, showZeroBalances]);

  const totals = useMemo(() => {
    let dr = 0;
    let cr = 0;
    for (const r of data?.accounts || []) {
      const b = num(r.balance);
      if (b > 0) dr += b; else cr -= b;
    }
    return { dr, cr };
  }, [data]);

  const toggle = (key) => setExpanded((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const handleExport = () => {
    const rows = [['Trial Balance as of', toDate], [], ['Code', 'Account', 'Debit (Rs)', 'Credit (Rs)']];
    for (const s of sections) {
      rows.push([s.label]);
      for (const it of s.items) {
        const list = it.kind === 'group' ? it.children : [it];
        for (const r of list) {
          const b = num(r.balance);
          rows.push([r.accountCode || '', r.accountName, b > 0 ? b.toFixed(2) : '', b < 0 ? (-b).toFixed(2) : '']);
        }
      }
    }
    rows.push([], ['', 'Total', totals.dr.toFixed(2), totals.cr.toFixed(2)], ['', 'Difference', num(data?.difference).toFixed(2)]);
    downloadCsv(`Trial_Balance_${asOf || 'today'}.csv`, rows);
    showToast('Exported Trial Balance (CSV, opens in Excel)');
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-y-auto font-sans text-slate-800">
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        onRefresh={() => { setTick((t) => t + 1); showToast('Refreshing Trial Balance from the server...'); }}
        isLoading={state.loading}
        onExportExcel={handleExport}
        excelTitle="Download Excel"
        onPrint={() => printPageReport()}
        printTitle="Print Report"
      >
        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none bg-[#f7effa] border border-[#753c8d]/30 rounded-full px-3 py-1 shadow-2xs">
          <input
            type="checkbox"
            checked={showZeroBalances}
            onChange={(e) => setShowZeroBalances(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-[#753c8d]/40 text-[#753c8d] focus:ring-[#753c8d] cursor-pointer"
          />
          <span className="font-medium">Show 0 balances account</span>
        </label>
      </ReportTopBarFilters>

      <h2 className="hidden print:block px-6 pt-3 text-base font-bold text-slate-900">Trial Balance Report</h2>
      <BasisNote basis={data?.basis} />

      <div className="mx-4 mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 min-h-[68px]">
        <div className="border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-[11px] uppercase text-slate-500">Total Debit</p>
          <p className="text-base font-bold font-mono" data-testid="tb-total-debit">₹ {money(totals.dr)}</p>
        </div>
        <div className="border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-[11px] uppercase text-slate-500">Total Credit</p>
          <p className="text-base font-bold font-mono" data-testid="tb-total-credit">₹ {money(totals.cr)}</p>
        </div>
        <div className="border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-[11px] uppercase text-slate-500">Difference</p>
          <p className="text-sm pt-1">{data ? <DifferenceBadge difference={data.difference} testId="tb-difference" /> : '—'}</p>
        </div>
      </div>

      <section className="mx-4 my-4 border border-slate-200 rounded-xl overflow-hidden" data-testid="trial-balance">
        <header className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold">
          Trial Balance as of {toDate}
        </header>
        <div className={`${ROW} py-2 text-[10px] uppercase text-slate-500 border-b border-slate-200`}>
          <span>Account</span>
          <span className="text-right">Debit (₹)</span>
          <span className="text-right">Credit (₹)</span>
        </div>
        {state.loading ? (
          <p className="px-4 py-6 text-xs text-slate-500" role="status"><Loader2 className="w-3.5 h-3.5 inline animate-spin mr-1" />Loading the Trial Balance…</p>
        ) : state.error ? (
          <p className="px-4 py-6 text-xs text-rose-600" role="alert">
            {state.error} <button type="button" className="underline font-bold cursor-pointer" onClick={() => setTick((t) => t + 1)}>Retry</button>
          </p>
        ) : sections.length === 0 ? (
          <p className="px-4 py-6 text-xs text-slate-500">No ledger postings up to this date.</p>
        ) : (
          sections.map((s) => (
            <div key={s.type}>
              <div className={`${ROW} py-1.5 bg-slate-50/60 font-bold text-slate-700`}><span>{s.label}</span><span /><span /></div>
              {s.items.map((it) => (it.kind === 'group' ? (
                <div key={it.accountKey}>
                  <button type="button" onClick={() => toggle(it.accountKey)} className={`${ROW} w-full py-1.5 hover:bg-slate-50 cursor-pointer text-left`} data-testid={`tb-group-${it.accountCode}`}>
                    <span className="flex items-center gap-1 pl-3">
                      {expanded.has(it.accountKey) ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      {it.accountName} <span className="text-slate-400">({it.children.length.toLocaleString('en-IN')} parties)</span>
                    </span>
                    <Amounts balance={it.value} />
                  </button>
                  {expanded.has(it.accountKey) && (
                    <VirtualRows
                      rows={it.children}
                      testId={`tb-group-rows-${it.accountCode}`}
                      renderRow={(r) => (
                        <div className={`${ROW} h-full text-slate-600`}>
                          <span className="pl-10 truncate">{r.accountName}</span>
                          <Amounts balance={r.balance} />
                        </div>
                      )}
                    />
                  )}
                </div>
              ) : (
                <div key={it.accountKey} className={`${ROW} py-1.5`} data-testid="tb-row">
                  <span className="pl-3 truncate">{it.accountCode ? <span className="text-slate-400 mr-2">{it.accountCode}</span> : null}{it.accountName}</span>
                  <Amounts balance={it.balance} />
                </div>
              )))}
            </div>
          ))
        )}
        {data && (
          <div className={`${ROW} py-2 border-t border-slate-300 font-bold bg-slate-50`}>
            <span>Total</span>
            <span className="text-right font-mono">{money(totals.dr)}</span>
            <span className="text-right font-mono">{money(totals.cr)}</span>
          </div>
        )}
      </section>
    </div>
  );
}
