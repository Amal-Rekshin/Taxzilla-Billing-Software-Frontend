import { AlertTriangle, Check, CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useIsSharedViewOnly } from '../../../features/reports/ReportAccessContext';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import api from '../../../services/api';
import { formatDateDisplay, formatDateInput, getLiveDatePresets } from '../../../utils/dateUtils';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import { printPageReport } from '../../../features/reports/actions/pageReport';

/**
 * Reports -> Loan Statement. Real data of the active firm (GET /api/reports/loan-statements): the firm's loan
 * accounts, and for the chosen loan and period the statement computed by the server from the general ledger:
 * balance brought forward, opening / repayments / reversals with the running balance, and the closing balance.
 */

const TYPE_LABELS = {
  OPENING: 'Opening Balance',
  OPENING_CORRECTION: 'Opening Balance Corrected',
  REPAYMENT: 'Repayment / EMI',
  REPAYMENT_REVERSAL: 'Repayment Reversed',
};

const money = (v) => `₹ ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export default function LoanStatementReportView() {
  const navigate = useNavigate();
  const isSharedViewOnly = useIsSharedViewOnly();
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => getLiveDatePresets()['This Month']?.startDisplay || formatDateDisplay(new Date()));
  const [toDate, setToDate] = useState(() => getLiveDatePresets()['This Month']?.endDisplay || formatDateDisplay(new Date()));
  const [toastMessage, setToastMessage] = useState('');

  const [loans, setLoans] = useState([]);
  const [loansState, setLoansState] = useState({ loading: true, error: null });
  const [selectedLoanId, setSelectedLoanId] = useState('');
  const [statement, setStatement] = useState(null);
  const [statementState, setStatementState] = useState({ loading: false, error: null });

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const preset = getLiveDatePresets()[val];
    if (preset) {
      setFromDate(preset.startDisplay);
      setToDate(preset.endDisplay);
    }
  };

  // The firm's loan accounts.
  const loadLoans = () => {
    setLoansState({ loading: true, error: null });
    api.loanStatements.list()
      .then((list) => {
        const arr = Array.isArray(list) ? list : [];
        setLoans(arr);
        setSelectedLoanId((cur) => (cur && arr.some((l) => l.id === cur) ? cur : arr[0]?.id || ''));
        setLoansState({ loading: false, error: null });
      })
      .catch((err) => setLoansState({ loading: false, error: err?.message || 'Could not load loan accounts' }));
  };
  useEffect(() => {
    loadLoans();
    window.addEventListener('taxzilla_active_firm_changed', loadLoans);
    return () => window.removeEventListener('taxzilla_active_firm_changed', loadLoans);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The statement of the chosen loan for the period.
  const isoFrom = formatDateInput(fromDate);
  const isoTo = formatDateInput(toDate);
  const loadStatement = () => {
    if (!selectedLoanId) {
      setStatement(null);
      return;
    }
    setStatementState({ loading: true, error: null });
    api.loanStatements.get(selectedLoanId, { from: isoFrom || undefined, to: isoTo || undefined })
      .then((s) => {
        setStatement(s);
        setStatementState({ loading: false, error: null });
      })
      .catch((err) => {
        setStatement(null);
        setStatementState({ loading: false, error: err?.message || 'Could not load the statement' });
      });
  };
  useEffect(loadStatement, [selectedLoanId, isoFrom, isoTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => (statement?.entries || []).map((e, i) => ({
    key: `${e.date}-${i}`,
    date: formatDateDisplay(e.date),
    type: TYPE_LABELS[e.type] || e.type,
    description: e.description,
    reference: e.referenceNo || '',
    paidFrom: e.paidFromAccountName || '',
    increase: Number(e.increase || 0),
    decrease: Number(e.decrease || 0),
    balance: Number(e.balance || 0),
    reversed: e.postingStatus === 'REVERSED',
  })), [statement]);

  const { colWidths, handleResizeStart } = useTableResize(
    // Date..Balance fit the report pane on a 1440px screen (~890px); Paid From comes last.
    { date: 100, type: 130, description: 190, reference: 110, increase: 110, decrease: 110, balance: 120, paidFrom: 150 },
    'loan_statement_report_col_widths_v3'
  );

  const selectedLoan = loans.find((l) => l.id === selectedLoanId);

  const handleExportExcel = () => {
    if (!statement) {
      showToast('Choose a loan account first');
      return;
    }
    const lines = [
      ['Loan Statement Report'],
      ['Loan', statement.loanName, 'Lender', statement.lender || '', 'Account No', statement.accountNumber || ''],
      ['Period', fromDate, 'to', toDate],
      [],
      ['Date', 'Type', 'Description', 'Reference', 'Paid From', 'Increase', 'Decrease', 'Balance'],
      ...rows.map((r) => [r.date, r.type, r.description, r.reference, r.paidFrom, r.increase.toFixed(2), r.decrease.toFixed(2), r.balance.toFixed(2)]),
      [],
      ['Opening Balance', Number(statement.openingBalance).toFixed(2)],
      ['Total Repaid', Number(statement.totalRepaid).toFixed(2)],
      ['Repayments Reversed', Number(statement.totalRepaymentsReversed).toFixed(2)],
      ['Closing Balance', Number(statement.closingBalance).toFixed(2)],
    ];
    const csv = lines.map((l) => l.map(csvCell).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `Loan_Statement_${(statement.loanName || 'loan').replace(/[^A-Za-z0-9_-]+/g, '_')}_${isoFrom}_${isoTo}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('Exported the loan statement');
  };

  const handlePrint = () => printPageReport();

  const th = (key, label, align = 'left', min = 120) => (
    <th
      style={{ width: colWidths[key] ? `${colWidths[key]}px` : undefined, minWidth: `${min}px` }}
      className={`py-2.5 px-4 border-r border-slate-200 relative font-normal text-slate-600 ${align === 'right' ? 'text-right' : ''}`}
    >
      {label}
      <ResizeHandle onMouseDown={(e) => handleResizeStart(key, e, min)} />
    </th>
  );

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden font-sans text-slate-800" data-testid="loan-statement-report">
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
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      >
        <div className="flex items-center gap-1.5 bg-[#f7effa] border border-[#753c8d]/30 rounded-full px-3 py-1 shadow-2xs">
          <span className="text-slate-600 font-semibold text-xs">Account:</span>
          <select
            aria-label="Loan account"
            value={selectedLoanId}
            onChange={(e) => setSelectedLoanId(e.target.value)}
            disabled={loans.length === 0}
            className="bg-transparent text-xs text-slate-800 font-semibold outline-none cursor-pointer max-w-[240px] truncate"
          >
            {loans.length === 0 && <option value="">{loansState.loading ? 'Loading…' : 'No loan accounts'}</option>}
            {loans.map((l) => (
              <option key={l.id} value={l.id}>
                {l.lender ? `${l.lender} - ` : ''}{l.name}{l.accountNumber ? ` #${l.accountNumber}` : ''}
              </option>
            ))}
          </select>
        </div>
      </ReportTopBarFilters>

      <div className="px-6 py-2.5 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between text-xs">
        <div className="text-slate-500">
          {selectedLoan
            ? <>Sanctioned {money(selectedLoan.sanctionedAmount)} · {selectedLoan.status === 'CLOSED' ? 'Closed' : 'Active'}{selectedLoan.interestRate != null ? ` · ${Number(selectedLoan.interestRate)}% p.a.` : ''}</>
            : 'Loan statements are built from the recorded loans, repayments and reversals.'}
        </div>
        {!isSharedViewOnly && (
          <button
            type="button"
            onClick={() => navigate('/loan-accounts')}
            className="text-[#753c8d] font-bold flex items-center gap-1 hover:underline cursor-pointer"
          >
            Manage Loan Accounts <ExternalLink className="w-3 h-3" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-auto bg-white relative">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="bg-[#f8fafc] text-slate-600 font-medium sticky top-0 z-20 border-b border-slate-200 select-none">
            <tr>
              {th('date', 'DATE', 'left', 90)}
              {th('type', 'TYPE', 'left', 110)}
              {th('description', 'DESCRIPTION', 'left', 140)}
              {th('reference', 'REFERENCE', 'left', 90)}
              {th('increase', 'Increase', 'right', 100)}
              {th('decrease', 'Repaid / Decrease', 'right', 100)}
              {th('balance', 'Balance', 'right', 110)}
              {th('paidFrom', 'PAID FROM', 'left', 120)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {(loansState.error || statementState.error) && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-rose-600 text-xs" role="alert">
                  <AlertTriangle className="w-4 h-4 inline mr-1" />
                  {loansState.error || statementState.error}{' '}
                  <button type="button" className="underline font-bold cursor-pointer" onClick={loansState.error ? loadLoans : loadStatement}>Retry</button>
                </td>
              </tr>
            )}
            {!loansState.error && !statementState.error && statement && (
              <tr className="bg-slate-50/70 text-slate-600" data-testid="loan-statement-opening">
                <td className="py-2 px-4 border-r border-slate-100">{fromDate}</td>
                <td className="py-2 px-4 border-r border-slate-100 font-semibold" colSpan={5}>Balance brought forward</td>
                <td className="py-2 px-4 border-r border-slate-100 text-right font-mono font-bold">{money(statement.openingBalance)}</td>
                <td className="py-2 px-4" />
              </tr>
            )}
            {(loansState.loading || statementState.loading) ? (
              <tr>
                <td colSpan={8} className="py-24 text-center text-slate-500 text-xs" role="status">
                  <Loader2 className="w-4 h-4 inline animate-spin mr-1" /> Loading…
                </td>
              </tr>
            ) : !loansState.error && !statementState.error && rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-24 text-center text-slate-500 text-xs">
                  {loans.length === 0 ? 'No loan accounts in this firm yet.' : 'No transactions in this period'}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.key} className={`hover:bg-slate-50/80 text-xs ${r.reversed ? 'text-slate-400' : ''}`} data-testid="loan-statement-row">
                  <td className="py-2.5 px-4 border-r border-slate-100">{r.date}</td>
                  <td className="py-2.5 px-4 border-r border-slate-100 font-medium text-slate-800">{r.type}</td>
                  <td className="py-2.5 px-4 border-r border-slate-100">{r.description}</td>
                  <td className="py-2.5 px-4 border-r border-slate-100 font-mono">{r.reference || '—'}</td>
                  <td className="py-2.5 px-4 border-r border-slate-100 text-right font-mono">{r.increase ? money(r.increase) : '—'}</td>
                  <td className="py-2.5 px-4 border-r border-slate-100 text-right font-mono">{r.decrease ? money(r.decrease) : '—'}</td>
                  <td className="py-2.5 px-4 border-r border-slate-100 text-right font-mono font-bold text-slate-900">{money(r.balance)}</td>
                  <td className="py-2.5 px-4">{r.paidFrom || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-slate-200 bg-slate-50/90 px-8 py-3 flex flex-wrap items-start justify-between gap-4 text-xs select-none" data-testid="loan-statement-summary">
        <div data-report-summary className="space-y-0.5 text-[11px] text-slate-600">
          <div className="font-bold text-slate-800 text-xs">Loan Account Summary</div>
          <div>Opening Balance: <span className="font-semibold text-slate-800">{money(statement?.openingBalance)}</span></div>
          <div>Closing Balance: <span className="font-semibold text-slate-800">{money(statement?.closingBalance)}</span></div>
        </div>
        <div data-report-summary className="space-y-0.5 text-[11px] text-slate-600 text-right">
          <div>Total Repaid: <span className="font-semibold text-slate-800">{money(statement?.totalRepaid)}</span></div>
          <div>Repayments Reversed: <span className="font-semibold text-slate-800">{money(statement?.totalRepaymentsReversed)}</span></div>
          {statement && statement.reconciled !== null && statement.reconciled !== undefined && (
            <div className={statement.reconciled ? 'text-emerald-700' : 'text-rose-700'}>
              {statement.reconciled
                ? <><CheckCircle2 className="w-3 h-3 inline mr-1" />Matches the recorded outstanding balance ({money(statement.outstandingBalance)})</>
                : <><AlertTriangle className="w-3 h-3 inline mr-1" />Differs from the recorded outstanding balance ({money(statement.outstandingBalance)})</>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
