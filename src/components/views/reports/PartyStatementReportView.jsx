import {
  Check,
  ChevronDown,
  ChevronUp,
  Filter,
  Search,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useReportAccessOverride } from '../../../features/reports/ReportAccessContext';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import {
  formatDateInput,
  getLiveDatePresets,
  isDateInRange,
} from '../../../utils/dateUtils';
import partiesStorage from '../../../utils/partiesStorage';
import { buildPartyLedger } from '../../../utils/partyLedger';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import ReportRowActions from '../../../features/reports/actions/ReportRowActions';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function PartyStatementReportView() {
  const reportAccess = useReportAccessOverride();
  const isSharedViewOnly = Boolean(reportAccess?.readOnly);
  const canExport = !isSharedViewOnly || Boolean(reportAccess?.canExport);
  const showActionsColumn = !isSharedViewOnly || canExport;
  // 1. Top Filters State
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const p = getLiveDatePresets()['This Month'];
    return p.start ? formatDateInput(p.start) : '';
  });
  const [toDate, setToDate] = useState(() => {
    const p = getLiveDatePresets()['This Month'];
    return p.end ? formatDateInput(p.end) : '';
  });
  const [selectedParty, setSelectedParty] = useState("All Parties"); // Initial empty  
  const [partyDropdownOpen, setPartyDropdownOpen] = useState(false);
  const [partySearchQuery, setPartySearchQuery] = useState('');
  const partyDropdownRef = useRef(null);

  // 2. View Mode: 'Taxzilla' | 'Accounting'
  const [viewMode, setViewMode] = useState('Taxzilla'); // Default 'Taxzilla'

  // 3. Bottom Summary Collapse State
  const [isSummaryOpen, setIsSummaryOpen] = useState(true);

  // 4. Column Filter States
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');

  // Close party dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (partyDropdownRef.current && !partyDropdownRef.current.contains(e.target)) {
        setPartyDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Parties master list from backend storage
  const [parties, setParties] = useState(() => partiesStorage.getParties());
  const salesVersion = useStorageVersion(salesStorage);

  useEffect(() => {
    const handlePartiesUpdate = () => setParties(partiesStorage.getParties());
    window.addEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
    return () => {
      window.removeEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
    };
  }, []);

  const partyList = useMemo(() => {
    return parties.map((p) => {
      const bal = Number(p.currentBalance ?? p.balance ?? 0);
      return {
        id: p.id,
        name: p.name,
        phone: p.phone || '-',
        balance: Math.abs(bal),
        balanceType: bal > 0 ? 'Receivable' : bal < 0 ? 'Payable' : 'Settled',
      };
    });
  }, [parties]);



  // Every transaction of every party, with the running balance of that party (or of all parties together)
  const allPartyTransactions = useMemo(
    () => buildPartyLedger({
      sales: salesStorage.getSaleInvoices?.() || [],
      saleReturns: salesStorage.getSaleReturns?.() || [],
      purchases: salesStorage.getPurchaseBills?.() || [],
      purchaseReturns: salesStorage.getPurchaseReturns?.() || [],
      paymentsIn: salesStorage.getPaymentsIn?.() || [],
      paymentsOut: salesStorage.getPaymentsOut?.() || [],
      expenses: salesStorage.getExpenses?.() || [],
      parties,
      partyName: selectedParty === 'All Parties' ? '' : selectedParty,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [salesVersion, parties, selectedParty]
  );

  // Handle Period Change
  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    if (presets[val]) {
      setFromDate(presets[val].start ? formatDateInput(presets[val].start) : '');
      setToDate(presets[val].end ? formatDateInput(presets[val].end) : '');
    }
  };

  // Filtered transactions based on selected party and date range
  const partyFilteredData = useMemo(() => {
    if (!selectedParty) {
      // When no party is selected, empty dataset as shown
      return [];
    }
    let data = selectedParty === 'All Parties'
      ? allPartyTransactions
      : allPartyTransactions.filter(
        (t) => t.partyName.toLowerCase() === selectedParty.toLowerCase()
      );

    // Date range filter
    if (fromDate || toDate) {
      data = data.filter((t) => isDateInRange(t.date || t.rawDate, fromDate, toDate));
    }

    return data;
  }, [allPartyTransactions, selectedParty, fromDate, toDate]);

  // Apply column filters
  const columnFilteredData = useMemo(() => {
    return partyFilteredData.filter((row) => {
      for (const [key, filterVal] of Object.entries(colFilters)) {
        if (!filterVal || filterVal.type === 'none') continue;
        const val = row[key];

        if (filterVal.type === 'text') {
          const str = String(val ?? '').toLowerCase();
          const query = String(filterVal.value ?? '').toLowerCase();
          if (filterVal.op === 'equals' && str !== query) return false;
          if (filterVal.op === 'contains' && !str.includes(query)) return false;
          if (filterVal.op === 'starts_with' && !str.startsWith(query)) return false;
        }

        if (filterVal.type === 'number') {
          const num = Number(val);
          const target = Number(filterVal.value);
          if (isNaN(num) || isNaN(target)) continue;
          if (filterVal.op === 'equals' && num !== target) return false;
          if (filterVal.op === 'greater' && num <= target) return false;
          if (filterVal.op === 'less' && num >= target) return false;
          if (filterVal.op === 'between') {
            const min = Number(filterVal.min);
            const max = Number(filterVal.max);
            if (!isNaN(min) && num < min) return false;
            if (!isNaN(max) && num > max) return false;
          }
        }
      }
      return true;
    });
  }, [partyFilteredData, colFilters]);

  // Table Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('date', 'desc');

  const sortedData = useMemo(() => {
    return sortItems(columnFilteredData || []);
  }, [columnFilteredData, sortItems]);

  // Table Resize hook for Taxzilla View
  const { colWidths: taxzillaColWidths, handleResizeStart: handleTaxzillaResize } = useTableResize(
    {
      date: 140,
      type: 110,
      refNo: 90,
      paymentType: 125,
      paymentStatus: 125,
      total: 100,
      receivedPaid: 120,
      txnBalance: 110,
      receivableBalance: 155,
      payableBalance: 135,
      actions: 110,
    },
    'party_statement_taxzilla_widths'
  );

  // Table Resize hook for Accounting View
  const { colWidths: accColWidths, handleResizeStart: handleAccResize } = useTableResize(
    {
      date: 140,
      type: 110,
      refNo: 90,
      paymentType: 125,
      paymentStatus: 125,
      debit: 110,
      credit: 110,
      runningBalance: 150,
      actions: 110,
    },
    'party_statement_acc_widths'
  );

  // Calculate summary statistics
  const summary = useMemo(() => {
    let totalSale = 0;
    let totalSaleReturn = 0;
    let totalPurchase = 0;
    let totalPurchaseReturn = 0;
    let totalExpense = 0;
    let totalMoneyIn = 0;
    let totalMoneyOut = 0;
    let totalReceivable = 0;
    let totalDebit = 0;
    let totalCredit = 0;

    (sortedData || []).forEach((txn) => {
      const type = (txn.type || '').toLowerCase();
      const amt = Number(txn.total || 0);

      if (type.includes('sale') && !type.includes('return')) {
        totalSale += amt;
      } else if (type.includes('sale return') || type.includes('credit note')) {
        totalSaleReturn += amt;
      } else if (type.includes('purchase') && !type.includes('return')) {
        totalPurchase += amt;
      } else if (type.includes('purchase return') || type.includes('debit note')) {
        totalPurchaseReturn += amt;
      } else if (type.includes('expense')) {
        totalExpense += amt;
      }

      totalMoneyIn += Number(txn.moneyIn || 0);
      totalMoneyOut += Number(txn.moneyOut || 0);

      totalDebit += Number(txn.debit || 0);
      totalCredit += Number(txn.credit || 0);
      totalReceivable += Number(txn.receivableBalance || 0);
    });

    const netSale = Math.max(0, totalSale - totalSaleReturn);
    const netPurchase = Math.max(0, totalPurchase - totalPurchaseReturn);

    // If a specific party is selected, reflect their active ledger
    const selectedPartyObj = partyList.find((p) => p.name === selectedParty);
    const activeReceivable = selectedPartyObj && selectedPartyObj.balanceType === 'Receivable'
      ? selectedPartyObj.balance
      : totalReceivable;

    return {
      netSale,
      netPurchase,
      totalExpense,
      totalMoneyIn,
      totalMoneyOut,
      totalReceivable: activeReceivable,
      totalDebit,
      totalCredit,
      netRunningBalance: Math.abs(totalDebit - totalCredit),
      netRunningType: totalDebit >= totalCredit ? 'Dr' : 'Cr',
    };
  }, [sortedData, selectedParty, partyList]);

  // Format currency helper
  const fmt = (val) => {
    const num = Number(val || 0);
    return `₹ ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Export to Excel / CSV
  const handleExportExcel = () => {
    const partyTitle = selectedParty || 'All_Parties';
    const isTaxzilla = viewMode === 'Taxzilla';

    let headers = [];
    let rows = [];

    if (isTaxzilla) {
      headers = [
        'DATE',
        'TXN TYPE',
        'REF NO.',
        'PAYMENT TYPE',
        'PAYMENT STATUS',
        'TOTAL',
        'RECEIVED/PAID',
        'TXN BALANCE',
        'RECEIVABLE BALANCE',
        'PAYABLE BALANCE',
      ];
      rows = sortedData.map((r) => [
        r.date,
        r.type,
        r.refNo,
        r.paymentType,
        r.paymentStatus,
        r.total,
        r.receivedPaid,
        r.txnBalance,
        r.receivableBalance,
        r.payableBalance,
      ]);
    } else {
      headers = [
        'DATE',
        'TXN TYPE',
        'REF NO.',
        'PAYMENT TYPE',
        'PAYMENT STATUS',
        'DEBIT',
        'CREDIT',
        'RUNNING BALANCE',
      ];
      rows = sortedData.map((r) => [
        r.date,
        r.type,
        r.refNo,
        r.paymentType,
        r.paymentStatus,
        r.debit,
        r.credit,
        `${r.runningBalance} (${r.runningBalanceType})`,
      ]);
    }

    const fileRows = [
      [`PARTY STATEMENT - ${partyTitle.toUpperCase()}`],
      [`View: ${viewMode} | Period: ${fromDate} To ${toDate}`],
      [],
      headers,
      ...rows,
      [],
      [
        'Total Sale (Sale - Sale Return)',
        summary.netSale,
        'Total Purchase (Purchase - Purchase Return)',
        summary.netPurchase,
      ],
      ['Total Expense', summary.totalExpense, 'Total Receivable', summary.totalReceivable],
      ['Total Money-In', summary.totalMoneyIn, 'Total Money-Out', summary.totalMoneyOut],
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      fileRows
        .map((e) =>
          e
            .map((cell) => {
              const str = String(cell ?? '');
              if (str.includes(',') || str.includes('"')) {
                return `"${str.replace(/"/g, '""')}"`;
              }
              return str;
            })
            .join(',')
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Party_Statement_${partyTitle}_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${viewMode} Party Statement to Excel!`);
  };

  const handlePrint = () => {
    showToast('Preparing Party Statement for Print...');
    printPageReport();
  };

  // Filter parties by search input
  const filteredPartyOptions = partyList.filter((p) =>
    p.name.toLowerCase().includes(partySearchQuery.toLowerCase())
  );

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden font-sans text-slate-800">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP BAR / FILTERS HEADER */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        onRefresh={() => {
          showToast('Refreshed Party Statement data');
        }}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      >
        {/* Select Party Dropdown Input */}
        <div className="relative" ref={partyDropdownRef}>
          <div
            onClick={() => setPartyDropdownOpen(!partyDropdownOpen)}
            className="min-w-[190px] px-3.5 py-1 bg-white border border-slate-300 rounded-full text-xs font-semibold text-slate-700 flex items-center justify-between cursor-pointer hover:border-slate-400 shadow-2xs transition"
          >
            <span className={selectedParty ? 'font-semibold text-slate-900' : 'text-slate-400'}>
              {selectedParty || 'Select Party'}
            </span>
            {selectedParty && selectedParty !== 'All Parties' ? (
              <X
                className="w-3.5 h-3.5 text-slate-400 hover:text-slate-700 cursor-pointer ml-1.5"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedParty('All Parties');
                }}
              />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-1.5" />
            )}
          </div>

          {/* Party Selection Popover */}
          {partyDropdownOpen && (
            <div className="absolute left-0 top-full mt-1 w-64 bg-white border border-slate-200 rounded-xl shadow-xl z-50 p-2 animate-in fade-in zoom-in-95 duration-100">
              <div className="relative mb-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={partySearchQuery}
                  onChange={(e) => setPartySearchQuery(e.target.value)}
                  placeholder="Search party..."
                  className="w-full pl-8 pr-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md outline-none focus:border-blue-500"
                  autoFocus
                />
              </div>
              <div className="max-h-48 overflow-y-auto space-y-0.5 text-xs">
                <div
                  onClick={() => {
                    setSelectedParty('All Parties');
                    setPartyDropdownOpen(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-600 cursor-pointer font-semibold flex items-center justify-between ${
                    selectedParty === 'All Parties' ? 'bg-blue-50 text-blue-600' : 'text-slate-800'
                  }`}
                >
                  <span>All Parties</span>
                  {selectedParty === 'All Parties' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                </div>
                {filteredPartyOptions.map((party) => (
                  <div
                    key={party.id}
                    onClick={() => {
                      setSelectedParty(party.name);
                      setPartyDropdownOpen(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-600 cursor-pointer flex items-center justify-between transition ${
                      selectedParty === party.name ? 'bg-blue-50 text-blue-600 font-semibold' : 'text-slate-700'
                    }`}
                  >
                    <div>
                      <div className="font-medium text-slate-900">{party.name}</div>
                      {party.phone !== '-' && (
                        <div className="text-[10px] text-slate-400">{party.phone}</div>
                      )}
                    </div>
                    <div className="text-right">
                      <div
                        className={`text-[11px] font-mono font-medium ${
                          party.balanceType === 'Receivable'
                            ? 'text-emerald-600'
                            : party.balanceType === 'Payable'
                            ? 'text-rose-600'
                            : 'text-slate-400'
                        }`}
                      >
                        ₹ {party.balance.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </ReportTopBarFilters>

      {/* VIEW SELECTION RADIO SWITCH: View : (●) Taxzilla  (○) Accounting */}
      <div className="px-6 py-2.5 border-b border-slate-200 flex items-center gap-6 text-xs bg-white select-none">
        <span className="font-semibold text-slate-700">View :</span>

        {/* Taxzilla Radio */}
        <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-800">
          <input
            type="radio"
            name="statementView"
            value="Taxzilla"
            checked={viewMode === 'Taxzilla'}
            onChange={() => setViewMode('Taxzilla')}
            className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
          />
          <span>Taxzilla</span>
        </label>

        {/* Accounting Radio */}
        <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-800">
          <input
            type="radio"
            name="statementView"
            value="Accounting"
            checked={viewMode === 'Accounting'}
            onChange={() => setViewMode('Accounting')}
            className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
          />
          <span>Accounting</span>
        </label>
      </div>

      {/* MAIN TABLE CONTAINER */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        {viewMode === 'Taxzilla' ? (
          /* ========================================================================= */
          /*                          TAXZILLA VIEW TABLE                              */
          /* ========================================================================= */
          <table className="min-w-full w-max text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider select-none shadow-2xs">
              <tr>
                {[
                  { key: 'date', label: 'DATE', type: 'date', minWidth: 120 },
                  { key: 'type', label: 'TXN TYPE', type: 'text', minWidth: 110 },
                  { key: 'refNo', label: 'REF NO.', type: 'text', minWidth: 80, align: 'text-right' },
                  { key: 'paymentType', label: 'PAYMENT TYPE', fullLabel: 'PAYMENT TYPE', type: 'text', minWidth: 110 },
                  { key: 'paymentStatus', label: 'PAYMENT STATUS', fullLabel: 'PAYMENT STATUS', type: 'text', minWidth: 110 },
                  { key: 'total', label: 'TOTAL', type: 'number', minWidth: 90, align: 'text-right' },
                  { key: 'receivedPaid', label: 'RECEIVED/PAID', fullLabel: 'RECEIVED/PAID', type: 'number', minWidth: 110, align: 'text-right' },
                  { key: 'txnBalance', label: 'TXN BALANCE', fullLabel: 'TXN BALANCE', type: 'number', minWidth: 110, align: 'text-right' },
                  { key: 'receivableBalance', label: 'RECEIVABLE BALANCE', type: 'number', minWidth: 140, align: 'text-right' },
                  { key: 'payableBalance', label: 'PAYABLE BALANCE', type: 'number', minWidth: 125, align: 'text-right' },
                ].map((col) => (
                  <th
                    key={col.key}
                    style={{
                      width: taxzillaColWidths[col.key] ? `${taxzillaColWidths[col.key]}px` : undefined,
                      minWidth: taxzillaColWidths[col.key] ? `${taxzillaColWidths[col.key]}px` : `${col.minWidth}px`,
                    }}
                    className={`py-2.5 px-3 border-r border-slate-200 relative group ${col.align || 'text-left'}`}
                  >
                    <div className={`flex items-center gap-1 ${col.align === 'text-right' ? 'justify-end' : 'justify-between'}`}>
                      <span
                        className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1"
                        onClick={() => handleSort(col.key)}
                        title={col.fullLabel || col.label}
                      >
                        {col.label}
                        <TableSortIcon sortConfig={sortConfig} colKey={col.key} />
                      </span>

                      {/* Filter Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterCol(activeFilterCol === col.key ? null : col.key);
                        }}
                        className={`p-1 rounded hover:bg-slate-100 transition cursor-pointer ${colFilters[col.key] ? 'text-blue-600 font-bold' : 'text-slate-400'
                          }`}
                        title="Filter Column"
                      >
                        <Filter className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Column Filter Popover */}
                    {activeFilterCol === col.key && (
                      <TableColumnFilterPopover
                        column={col}
                        currentFilter={colFilters[col.key]}
                        onApply={(filterVal) => {
                          setColFilters((prev) => ({ ...prev, [col.key]: filterVal }));
                          setActiveFilterCol(null);
                        }}
                        onClear={() => {
                          setColFilters((prev) => {
                            const updated = { ...prev };
                            delete updated[col.key];
                            return updated;
                          });
                          setActiveFilterCol(null);
                        }}
                        onClose={() => setActiveFilterCol(null)}
                      />
                    )}

                    <ResizeHandle onMouseDown={(e) => handleTaxzillaResize(col.key, e, col.minWidth)} />
                  </th>
                ))}

                {/* PRINT / SHARE COLUMN */}
                {showActionsColumn && (
                  <th
                    style={{
                      width: taxzillaColWidths.actions ? `${taxzillaColWidths.actions}px` : undefined,
                      minWidth: '100px',
                    }}
                    className="py-2.5 px-3 text-center relative group"
                  >
                    <span title={isSharedViewOnly ? 'PRINT' : 'PRINT / SHARE'}>{isSharedViewOnly ? 'PRINT' : 'PRINT / SHARE'}</span>
                    <ResizeHandle onMouseDown={(e) => handleTaxzillaResize('actions', e, 100)} />
                  </th>
                )}
              </tr>
            </thead>



            <tbody className="divide-y divide-slate-100 text-slate-700">
              {sortedData.length === 0 ? (
                <tr>
                  <td colSpan={showActionsColumn ? 11 : 10} className="py-28 text-center">
                    <span className="text-slate-600 text-sm font-medium">
                      No transactions to show
                    </span>
                  </td>
                </tr>
              ) : (
                sortedData.map((row, idx) => (
                  <tr key={`${row.id != null ? row.id : 'party'}-${idx}`} className="hover:bg-slate-50/80 transition text-xs">
                    <td className="py-2.5 px-3 font-medium text-slate-800 border-r border-slate-100">
                      {row.date}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 font-medium">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${row.type === 'Sale'
                          ? 'bg-blue-50 text-blue-700'
                          : row.type === 'Payment In'
                            ? 'bg-emerald-50 text-emerald-700'
                            : row.type === 'Purchase'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                      >
                        {row.type}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono border-r border-slate-100 text-slate-700">
                      {row.refNo}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                      {row.paymentType}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100">
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${row.paymentStatus === 'Paid'
                          ? 'bg-emerald-50 text-emerald-700'
                          : row.paymentStatus === 'Partial'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                          }`}
                      >
                        {row.paymentStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-800 border-r border-slate-100">
                      {fmt(row.total)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-emerald-600 border-r border-slate-100">
                      {fmt(row.receivedPaid)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-rose-600 border-r border-slate-100">
                      {fmt(row.txnBalance)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-emerald-700 border-r border-slate-100">
                      {fmt(row.receivableBalance)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-600 border-r border-slate-100">
                      {fmt(row.payableBalance)}
                    </td>
                    {showActionsColumn && (
                      <td className="py-2.5 px-3 text-center">
                        <ReportRowActions row={{ ...row, partyName: row.partyName || (selectedParty !== 'All Parties' ? selectedParty : 'Party'), total: row.totalAmount ?? row.debit ?? row.credit ?? 0 }} />
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          /* ========================================================================= */
          /*                       ACCOUNTING VIEW TABLE                               */
          /* ========================================================================= */
          <table className="min-w-full w-max text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider select-none shadow-2xs">
              <tr>
                {[
                  { key: 'date', label: 'DATE', type: 'date', minWidth: 120 },
                  { key: 'type', label: 'TXN TYPE', type: 'text', minWidth: 110 },
                  { key: 'refNo', label: 'REF NO.', type: 'text', minWidth: 80, align: 'text-right' },
                  { key: 'paymentType', label: 'PAYMENT...', fullLabel: 'PAYMENT TYPE', type: 'text', minWidth: 110 },
                  { key: 'paymentStatus', label: 'PAYMENT...', fullLabel: 'PAYMENT STATUS', type: 'text', minWidth: 110 },
                  { key: 'debit', label: 'DEBIT', type: 'number', minWidth: 110, align: 'text-right' },
                  { key: 'credit', label: 'CREDIT', type: 'number', minWidth: 110, align: 'text-right' },
                  { key: 'runningBalance', label: 'RUNNING BALANCE', type: 'number', minWidth: 150, align: 'text-right' },
                ].map((col) => (
                  <th
                    key={col.key}
                    style={{
                      width: accColWidths[col.key] ? `${accColWidths[col.key]}px` : undefined,
                      minWidth: accColWidths[col.key] ? `${accColWidths[col.key]}px` : `${col.minWidth}px`,
                    }}
                    className={`py-2.5 px-3 border-r border-slate-200 relative group ${col.align || 'text-left'}`}
                  >
                    <div className={`flex items-center gap-1 ${col.align === 'text-right' ? 'justify-end' : 'justify-between'}`}>
                      <span
                        className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1"
                        onClick={() => handleSort(col.key)}
                        title={col.fullLabel || col.label}
                      >
                        {col.label}
                        <TableSortIcon sortConfig={sortConfig} colKey={col.key} />
                      </span>

                      {/* Filter Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterCol(activeFilterCol === col.key ? null : col.key);
                        }}
                        className={`p-1 rounded hover:bg-slate-100 transition cursor-pointer ${colFilters[col.key] ? 'text-blue-600 font-bold' : 'text-slate-400'
                          }`}
                        title="Filter Column"
                      >
                        <Filter className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Column Filter Popover */}
                    {activeFilterCol === col.key && (
                      <TableColumnFilterPopover
                        column={col}
                        currentFilter={colFilters[col.key]}
                        onApply={(filterVal) => {
                          setColFilters((prev) => ({ ...prev, [col.key]: filterVal }));
                          setActiveFilterCol(null);
                        }}
                        onClear={() => {
                          setColFilters((prev) => {
                            const updated = { ...prev };
                            delete updated[col.key];
                            return updated;
                          });
                          setActiveFilterCol(null);
                        }}
                        onClose={() => setActiveFilterCol(null)}
                      />
                    )}

                    <ResizeHandle onMouseDown={(e) => handleAccResize(col.key, e, col.minWidth)} />
                  </th>
                ))}

                {/* PRINT / SHARE COLUMN */}
                {showActionsColumn && (
                  <th
                    style={{
                      width: accColWidths.actions ? `${accColWidths.actions}px` : undefined,
                      minWidth: '100px',
                    }}
                    className="py-2.5 px-3 text-center relative group"
                  >
                    <span title={isSharedViewOnly ? 'PRINT' : 'PRINT / SHARE'}>{isSharedViewOnly ? 'PRINT' : 'PRINT / S...'}</span>
                    <ResizeHandle onMouseDown={(e) => handleAccResize('actions', e, 100)} />
                  </th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-slate-700">
              {sortedData.length === 0 ? (
                <tr>
                  <td colSpan={showActionsColumn ? 9 : 8} className="py-28 text-center">
                    <span className="text-slate-600 text-sm font-medium">
                      No transactions to show
                    </span>
                  </td>
                </tr>
              ) : (
                sortedData.map((row, idx) => (
                  <tr key={`${row.id != null ? row.id : 'party-acc'}-${idx}`} className="hover:bg-slate-50/80 transition text-xs">
                    <td className="py-2.5 px-3 font-medium text-slate-800 border-r border-slate-100">
                      {row.date}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 font-medium">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${row.type === 'Sale'
                          ? 'bg-blue-50 text-blue-700'
                          : row.type === 'Payment In'
                            ? 'bg-emerald-50 text-emerald-700'
                            : row.type === 'Purchase'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                      >
                        {row.type}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono border-r border-slate-100 text-slate-700">
                      {row.refNo}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                      {row.paymentType}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100">
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${row.paymentStatus === 'Paid'
                          ? 'bg-emerald-50 text-emerald-700'
                          : row.paymentStatus === 'Partial'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                          }`}
                      >
                        {row.paymentStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-800 border-r border-slate-100">
                      {fmt(row.debit)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-800 border-r border-slate-100">
                      {fmt(row.credit)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900 border-r border-slate-100">
                      {fmt(row.runningBalance)} ({row.runningBalanceType})
                    </td>
                    {showActionsColumn && (
                      <td className="py-2.5 px-3 text-center">
                        <ReportRowActions row={{ ...row, partyName: row.partyName || (selectedParty !== 'All Parties' ? selectedParty : 'Party'), total: row.totalAmount ?? row.debit ?? row.credit ?? 0 }} />
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>

            {/* ACCOUNTING VIEW SUMMARY ROW   */}
            <tfoot className="border-t-2 border-slate-200 bg-white font-medium text-xs text-slate-800">
              <tr>
                <td className="py-2.5 px-3 font-bold text-center border-r border-slate-200">
                  Total
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 text-right font-mono font-bold border-r border-slate-200">
                  {fmt(summary.totalDebit)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold border-r border-slate-200">
                  {fmt(summary.totalCredit)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold border-r border-slate-200">
                  {fmt(summary.netRunningBalance)} ({summary.netRunningType})
                </td>
                {showActionsColumn && <td className="py-2.5 px-3"></td>}
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {/* BOTTOM COLLAPSIBLE CARD: "Party Statement Summary" */}
      <div className="border-t border-slate-200 bg-white shadow-xs">
        {/* Summary Bar Header with Chevron */}
        <div
          onClick={() => setIsSummaryOpen(!isSummaryOpen)}
          className="px-6 py-2.5 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition select-none"
        >
          <span className="font-bold text-slate-800 text-xs">
            Party Statement Summary
          </span>
          <button
            type="button"
            className="p-1 text-slate-500 hover:text-slate-800 rounded transition cursor-pointer"
            aria-label="Toggle Summary"
          >
            {isSummaryOpen ? (
              <ChevronDown className="w-4 h-4 text-slate-600" />
            ) : (
              <ChevronUp className="w-4 h-4 text-slate-600" />
            )}
          </button>
        </div>

        {/* Collapsible Content */}
        {isSummaryOpen && (
          <div className="px-6 pb-4 pt-1 border-t border-slate-100 flex flex-wrap items-center justify-between gap-6 text-xs animate-in slide-in-from-top-1 duration-150">
            {/* Left Columns: Sale, Purchase, Expense, Money In, Money Out */}
            <div data-report-summary className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-12 gap-y-2.5">
              {/* Total Sale */}
              <div>
                <div className="text-slate-700 font-medium">
                  Total Sale: <span className="font-mono font-bold text-slate-900">{fmt(summary.netSale)}</span>
                </div>
                <div className="text-[10px] text-slate-400">(Sale - Sale Return)</div>
              </div>

              {/* Total Purchase */}
              <div>
                <div className="text-slate-700 font-medium">
                  Total Purchase: <span className="font-mono font-bold text-slate-900">{fmt(summary.netPurchase)}</span>
                </div>
                <div className="text-[10px] text-slate-400">(Purchase - Purchase Return)</div>
              </div>

              {/* Total Expense */}
              <div>
                <div className="text-slate-700 font-medium">
                  Total Expense: <span className="font-mono font-bold text-slate-900">{fmt(summary.totalExpense)}</span>
                </div>
              </div>

              {/* Total Money-In */}
              <div>
                <div className="text-slate-700 font-medium">
                  Total Money-In: <span className="font-mono font-bold text-slate-900">{fmt(summary.totalMoneyIn)}</span>
                </div>
              </div>

              {/* Total Money-out */}
              <div>
                <div className="text-slate-700 font-medium">
                  Total Money-out: <span className="font-mono font-bold text-slate-900">{fmt(summary.totalMoneyOut)}</span>
                </div>
              </div>
            </div>

            {/* Right Metric: Total Receivable */}
            <div className="text-right pl-6 sm:border-l border-slate-200">
              <div className="text-slate-700 font-bold text-xs mb-0.5">
                Total Receivable
              </div>
              <div className="text-emerald-600 font-mono font-bold text-base">
                {fmt(summary.totalReceivable)}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
