import { AlertTriangle, Check, ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import api from '../../../services/api';
import { formatDateDisplay, formatDateInput, getLiveDatePresets } from '../../../utils/dateUtils';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import { printPageReport } from '../../../features/reports/actions/pageReport';
import { BasisNote, DifferenceBadge, VirtualRows } from '../../../features/reports/ledgerReport';
import { downloadCsv, groupPartyAccounts, money, num } from '../../../features/reports/ledgerReportUtils';

/**
 * Balance Sheet (item 10): read from the server (GET /reports/balance-sheet), computed from the ledger as of the
 * "to" date. Assets on one side; liabilities, capital and the profit to date on the other. There is no balancing
 * ("owner's equity") plug: the server's difference is shown, and any account it cannot classify is listed.
 */
function presetDates(name) {
  const p = getLiveDatePresets()[name];
  return p ? [p.startDisplay, p.endDisplay] : [formatDateDisplay(new Date()), formatDateDisplay(new Date())];
}

const ROW = 'grid grid-cols-[1fr_150px] gap-2 items-center px-4 text-xs';

function Side({ title, groups, total, totalLabel, expanded, onToggle, testId }) {
  return (
    <section className="border border-slate-200 rounded-xl overflow-hidden" data-testid={testId}>
      <header className={`${ROW} py-2.5 bg-slate-50 border-b border-slate-200 font-bold`}>
        <span>{title}</span>
        <span className="text-right">Amount (₹)</span>
      </header>
      {groups.map((g) => (
        <div key={g.label}>
          <div className={`${ROW} py-1.5 font-bold text-slate-700 bg-slate-50/60`}>
            <span>{g.label}</span>
            <span className="text-right font-mono">{money(g.total)}</span>
          </div>
          {g.items.length === 0 && <p className="px-7 py-1.5 text-xs text-slate-400">None</p>}
          {g.items.map((it) => (it.kind === 'group' ? (
            <div key={it.accountKey}>
              <button type="button" onClick={() => onToggle(it.accountKey)} className={`${ROW} w-full py-1.5 hover:bg-slate-50 cursor-pointer text-left`} data-testid={`bs-group-${it.accountCode}`}>
                <span className="flex items-center gap-1 pl-3">
                  {expanded.has(it.accountKey) ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  {it.accountName} <span className="text-slate-400">({it.children.length.toLocaleString('en-IN')} parties)</span>
                </span>
                <span className="text-right font-mono">{money(it.value)}</span>
              </button>
              {expanded.has(it.accountKey) && (
                <VirtualRows
                  rows={it.children}
                  testId={`bs-group-rows-${it.accountCode}`}
                  renderRow={(r) => (
                    <div className={`${ROW} h-full text-slate-600`}>
                      <span className="pl-10 truncate">{r.accountName}</span>
                      <span className="text-right font-mono">{num(r.amount) < 0 ? `(${money(r.amount)})` : money(r.amount)}</span>
                    </div>
                  )}
                />
              )}
            </div>
          ) : (
            <div key={it.accountKey} className={`${ROW} py-1.5`} data-testid="bs-row">
              <span className="pl-3 truncate">{it.accountName}</span>
              <span className="text-right font-mono">{num(it.amount) < 0 ? `(${money(it.amount)})` : money(it.amount)}</span>
            </div>
          )))}
        </div>
      ))}
      <div className={`${ROW} py-2 border-t border-slate-300 font-bold bg-slate-50`}>
        <span>{totalLabel}</span>
        <span className="text-right font-mono">{money(total)}</span>
      </div>
    </section>
  );
}

const byAmount = (r) => num(r.amount);

export default function BalanceSheetReportView() {
  const [period, setPeriod] = useState('This Financial Year');
  const [fromDate, setFromDate] = useState(() => presetDates('This Financial Year')[0]);
  const [toDate, setToDate] = useState(() => presetDates('This Financial Year')[1]);
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const [expanded, setExpanded] = useState(() => new Set());
  const [toastMessage, setToastMessage] = useState('');
  const [tick, setTick] = useState(0);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const asOf = formatDateInput(toDate) || undefined;

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api.reports.getBalanceSheet({ asOf })
      .then((data) => active && setState({ loading: false, error: null, data }))
      .catch((err) => active && setState({ loading: false, error: err?.message || 'Could not load the Balance Sheet', data: null }));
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

  const toggle = (key) => setExpanded((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const d = state.data;
  const view = useMemo(() => {
    if (!d) return null;
    const equityItems = groupPartyAccounts(d.equity || [], byAmount);
    equityItems.push({ kind: 'account', accountKey: 'profit-to-date', accountName: 'Profit & Loss to date (income - expenses)', amount: num(d.netProfit) });
    return {
      left: [
        { label: 'Capital & Equity', items: equityItems, total: num(d.totalEquity) },
        { label: 'Liabilities', items: groupPartyAccounts(d.liabilities || [], byAmount), total: num(d.totalLiabilities) },
      ],
      right: [{ label: 'Assets', items: groupPartyAccounts(d.assets || [], byAmount), total: num(d.totalAssets) }],
      unclassified: d.unclassifiedAccounts || [],
    };
  }, [d]);

  const handleExport = () => {
    if (!d) return;
    const rows = [['Balance Sheet as on', toDate], []];
    const add = (label, list) => {
      rows.push([label]);
      for (const r of list || []) rows.push(['', r.accountName, num(r.amount).toFixed(2)]);
    };
    add('Capital & Equity', d.equity);
    rows.push(['', 'Profit & Loss to date', num(d.netProfit).toFixed(2)]);
    add('Liabilities', d.liabilities);
    rows.push(['Total Liabilities & Equity', '', num(d.totalLiabilitiesAndEquity).toFixed(2)], []);
    add('Assets', d.assets);
    rows.push(['Total Assets', '', num(d.totalAssets).toFixed(2)], ['Difference', '', num(d.difference).toFixed(2)]);
    if ((d.unclassifiedAccounts || []).length) add('Unclassified accounts', d.unclassifiedAccounts);
    downloadCsv(`Balance_Sheet_${asOf || 'today'}.csv`, rows);
    showToast('Exported Balance Sheet (CSV, opens in Excel)');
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
        onRefresh={() => { setTick((t) => t + 1); showToast('Refreshing Balance Sheet from the server...'); }}
        isLoading={state.loading}
        onExportExcel={handleExport}
        excelTitle="Download Excel"
        onPrint={() => printPageReport()}
        printTitle="Print Report"
      />

      <h2 className="hidden print:block px-6 pt-3 text-base font-bold text-slate-900">Balance Sheet</h2>
      <p className="px-6 pt-3 text-xs text-slate-500">Balance Sheet as on {toDate}</p>
      <BasisNote basis={d?.basis} />

      <div className="mx-4 mt-3 grid grid-cols-2 lg:grid-cols-4 gap-3 min-h-[68px]">
        <div className="border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-[11px] uppercase text-slate-500">Total Assets</p>
          <p className="text-base font-bold font-mono" data-testid="bs-total-assets">₹ {money(d?.totalAssets)}</p>
        </div>
        <div className="border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-[11px] uppercase text-slate-500">Equities &amp; Liabilities</p>
          <p className="text-base font-bold font-mono" data-testid="bs-total-le">₹ {money(d?.totalLiabilitiesAndEquity)}</p>
        </div>
        <div className="border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-[11px] uppercase text-slate-500">Net Profit (P&amp;L)</p>
          <p className={`text-base font-bold font-mono ${num(d?.netProfit) < 0 ? 'text-rose-700' : ''}`} data-testid="bs-net-profit">
            {num(d?.netProfit) < 0 ? '- ' : ''}₹ {money(d?.netProfit)}
          </p>
        </div>
        <div className="border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-[11px] uppercase text-slate-500">Difference</p>
          <p className="text-sm pt-1">{d ? <DifferenceBadge difference={d.difference} testId="bs-difference" /> : '—'}</p>
        </div>
      </div>

      {state.loading ? (
        <p className="px-6 py-6 text-xs text-slate-500" role="status"><Loader2 className="w-3.5 h-3.5 inline animate-spin mr-1" />Loading the Balance Sheet…</p>
      ) : state.error ? (
        <p className="px-6 py-6 text-xs text-rose-600" role="alert">
          {state.error} <button type="button" className="underline font-bold cursor-pointer" onClick={() => setTick((t) => t + 1)}>Retry</button>
        </p>
      ) : view && (
        <>
          {view.unclassified.length > 0 && (
            <section className="mx-4 mt-4 border border-rose-200 bg-rose-50 rounded-xl px-4 py-3 text-xs text-rose-800" data-testid="bs-unclassified">
              <p className="font-bold flex items-center gap-1"><AlertTriangle className="w-4 h-4" />
                {view.unclassified.length} account(s) could not be classified and are not in either side:
              </p>
              <ul className="mt-1 list-disc pl-6">
                {view.unclassified.map((r) => <li key={r.accountKey}>{r.accountName}: ₹ {money(r.amount)}</li>)}
              </ul>
            </section>
          )}
          <div className="mx-4 my-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Side title="Equities & Liabilities" groups={view.left} total={d.totalLiabilitiesAndEquity} totalLabel="Total Equities & Liabilities"
              expanded={expanded} onToggle={toggle} testId="bs-liabilities" />
            <Side title="Assets" groups={view.right} total={d.totalAssets} totalLabel="Total Assets"
              expanded={expanded} onToggle={toggle} testId="bs-assets" />
          </div>
        </>
      )}
    </div>
  );
}
