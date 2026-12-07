import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Landmark,
  Search,
  TrendingUp
} from 'lucide-react';
import { useMemo, useState } from 'react';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { accountsStorage } from '../../../utils/accountsStorage';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import { buildBankStatement } from '../../../utils/bankLedger';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function BankStatementReportView() {
  const dataVersion = useStorageVersion(salesStorage, accountsStorage);
  const liveAccounts = useMemo(() => {
    return accountsStorage.getBankAccounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataVersion]);

  const accountLabel = (a) => `${a.name}${a.acNo && a.acNo !== 'N/A' ? ` (${a.acNo})` : ''}`;
  const bankAccounts = useMemo(() => [...liveAccounts.map(accountLabel), 'All Bank Accounts'], [liveAccounts]);

  const [selectedAccount, setSelectedAccount] = useState('All Bank Accounts');
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const { colWidths, handleResizeStart } = useTableResize(
    {
      date: 140,
      description: 280,
      type: 140,
      refNo: 150,
      credit: 140,
      debit: 140,
      balance: 150,
      status: 110,
    },
    'bank_statement_widths'
  );

  const liveTransactions = useMemo(
    () => buildBankStatement({
      accounts: liveAccounts,
      account: liveAccounts.find((a) => accountLabel(a) === selectedAccount) || null,
      paymentsIn: salesStorage.getPaymentsIn() || [],
      paymentsOut: salesStorage.getPaymentsOut() || [],
      expenses: salesStorage.getExpenses?.() || [],
      entries: accountsStorage.getTransactions?.() || [],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dataVersion, liveAccounts, selectedAccount]
  );

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  const filteredTransactions = useMemo(() => {
    return liveTransactions.filter((tx) => {
      if (fromDate && toDate && !isDateInRange(tx.date, fromDate, toDate)) return false;
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const mDesc = tx.description.toLowerCase().includes(q);
        const mRef = tx.refNo.toLowerCase().includes(q);
        const mType = tx.type.toLowerCase().includes(q);
        if (!mDesc && !mRef && !mType) return false;
      }
      return true;
    });
  }, [liveTransactions, typeFilter, searchQuery, fromDate, toDate]);

  const { sortConfig, handleSort, sortItems } = useTableSort();
  const sortedTransactions = sortItems(filteredTransactions);

  const totals = useMemo(() => {
    let credit = 0;
    let debit = 0;
    filteredTransactions.forEach((t) => {
      if (t.type !== 'Opening') {
        credit += t.credit || 0;
        debit += t.debit || 0;
      }
    });
    return { credit, debit, net: credit - debit };
  }, [filteredTransactions]);

  const availableBalance = liveAccounts
    .filter((a) => selectedAccount === 'All Bank Accounts' || accountLabel(a) === selectedAccount)
    .reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const fmt = (val) => {
    if (val === null || val === undefined || isNaN(val)) return '₹0.00';
    return `₹ ${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const handleExportCSV = () => {
    const rows = [
      ['TAXZILLA BANK STATEMENT REPORT'],
      [`Account: ${selectedAccount} | Period: ${period} (${fromDate} to ${toDate})`],
      [],
      ['Date', 'Particulars / Description', 'Type', 'Reference No', 'Deposit / Credit (INR)', 'Withdrawal / Debit (INR)', 'Running Balance (INR)', 'Status'],
      ...sortedTransactions.map((t) => [
        t.date,
        t.description,
        t.type,
        t.refNo,
        t.credit,
        t.debit,
        t.balance,
        t.status,
      ]),
      [],
      ['Total Deposits', totals.credit, 'Total Withdrawals', totals.debit, 'Net Movement', totals.net],
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      rows
        .map((e) =>
          e
            .map((cell) => {
              const str = String(cell ?? '');
              return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str;
            })
            .join(',')
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Bank_Statement_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Bank Statement to Excel successfully!');
  };

  const handlePrint = () => {
    showToast('Preparing Bank Statement for print...');
    printPageReport();
  };

  return (
    <div className="flex-1 bg-slate-50 flex flex-col font-sans overflow-hidden">
      {/* Top Filter Bar */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onExportExcel={handleExportCSV}
        onPrint={handlePrint}
        extraActions={
          <div className="relative w-48">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search description..."
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:bg-white focus:border-sky-500"
            />
          </div>
        }
      >
        <div className="flex items-center gap-1.5 bg-[#f7effa] border border-[#753c8d]/30 rounded-full px-3 py-1 shadow-2xs">
          <span className="text-slate-600 font-semibold text-xs">Bank Account:</span>
          <select
            value={selectedAccount}
            onChange={(e) => setSelectedAccount(e.target.value)}
            className="bg-transparent text-xs text-slate-800 font-semibold outline-none cursor-pointer max-w-[180px] truncate"
          >
            {bankAccounts.map((acc) => (
              <option key={acc} value={acc}>
                {acc}
              </option>
            ))}
          </select>
        </div>
      </ReportTopBarFilters>

      <div className="p-6 flex-1 flex flex-col space-y-4 overflow-y-auto">
        {/* KPI Summary Cards */}
        <div data-report-summary className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Total Deposits (Inflows)</span>
              <ArrowDownRight className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-xl font-bold text-emerald-600 tracking-tight">{fmt(totals.credit)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Collections & credit transfers</p>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Total Withdrawals (Outflows)</span>
              <ArrowUpRight className="w-4 h-4 text-rose-600" />
            </div>
            <p className="text-xl font-bold text-rose-600 tracking-tight">{fmt(totals.debit)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Vendor payments, rent & expenses</p>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Net Movement</span>
              <TrendingUp className="w-4 h-4 text-sky-600" />
            </div>
            <p className={`text-xl font-bold tracking-tight ${totals.net >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
              {fmt(totals.net)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Net cash flow for period</p>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Available Balance</span>
              <Landmark className="w-4 h-4 text-purple-600" />
            </div>
            <p className="text-xl font-bold text-purple-700 tracking-tight">{fmt(availableBalance)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Current balance of {selectedAccount}</p>
          </div>
        </div>

        {/* Transactions Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden flex-1 flex flex-col">
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs font-sans">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider border-b border-slate-200 font-bold sticky top-0 z-10">
                <tr>
                  <th
                    style={{ width: colWidths.date }}
                    className="py-3 px-4 relative select-none"
                    onClick={() => handleSort('date')}
                  >
                    <div className="flex items-center gap-1.5 cursor-pointer">
                      <span>Date & Time</span>
                      <TableSortIcon field="date" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('date', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.description }}
                    className="py-3 px-4 relative select-none"
                    onClick={() => handleSort('description')}
                  >
                    <div className="flex items-center gap-1.5 cursor-pointer">
                      <span>Particulars / Description</span>
                      <TableSortIcon field="description" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('description', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.type }}
                    className="py-3 px-4 relative select-none"
                    onClick={() => handleSort('type')}
                  >
                    <div className="flex items-center gap-1.5 cursor-pointer">
                      <span>Txn Type</span>
                      <TableSortIcon field="type" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('type', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.refNo }}
                    className="py-3 px-4 relative select-none"
                    onClick={() => handleSort('refNo')}
                  >
                    <div className="flex items-center gap-1.5 cursor-pointer">
                      <span>Ref / UTR No</span>
                      <TableSortIcon field="refNo" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('refNo', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.credit }}
                    className="py-3 px-4 text-right relative select-none"
                    onClick={() => handleSort('credit')}
                  >
                    <div className="flex items-center justify-end gap-1.5 cursor-pointer">
                      <span>Deposit (+)</span>
                      <TableSortIcon field="credit" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('credit', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.debit }}
                    className="py-3 px-4 text-right relative select-none"
                    onClick={() => handleSort('debit')}
                  >
                    <div className="flex items-center justify-end gap-1.5 cursor-pointer">
                      <span>Withdrawal (-)</span>
                      <TableSortIcon field="debit" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('debit', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.balance }}
                    className="py-3 px-4 text-right relative select-none"
                    onClick={() => handleSort('balance')}
                  >
                    <div className="flex items-center justify-end gap-1.5 cursor-pointer">
                      <span>Balance</span>
                      <TableSortIcon field="balance" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('balance', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.status }}
                    className="py-3 px-4 text-center relative select-none"
                  >
                    <span>Status</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {sortedTransactions.map((row, idx) => (
                  <tr key={`${row.id != null ? row.id : 'bank'}-${idx}`} className="hover:bg-slate-50/70 transition">
                    <td className="py-3 px-4 font-medium text-slate-600 whitespace-nowrap">{row.date}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">{row.description}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${row.type === 'Deposit'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : row.type === 'Withdrawal'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-purple-50 text-purple-700 border border-purple-200'
                          }`}
                      >
                        {row.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{row.refNo}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600">
                      {row.credit > 0 ? fmt(row.credit) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                      {row.debit > 0 ? fmt(row.debit) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                      {fmt(row.balance)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        <Check className="w-3 h-3" />
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {sortedTransactions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No bank transactions found matching your criteria.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-slate-800">
                <tr>
                  <td className="py-3 px-4" colSpan={4}>
                    Total ({sortedTransactions.length} transactions)
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-700">{fmt(totals.credit)}</td>
                  <td className="py-3 px-4 text-right font-mono text-rose-700">{fmt(totals.debit)}</td>
                  <td className="py-3 px-4 text-right font-mono text-sky-700">{fmt(totals.net)}</td>
                  <td className="py-3 px-4 text-center text-slate-400 text-[10px]">RECONCILED</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-[9999] bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 border border-slate-700 animate-in fade-in">
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
