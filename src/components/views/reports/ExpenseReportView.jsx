import {
  Check,
  Eye,
  Filter,
  Plus,
  Search,
  Tag,
  Trash2
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useIsSharedViewOnly } from '../../../features/reports/ReportAccessContext';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import AddExpenseFullPage from './AddExpenseFullPage';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function ExpenseReportView() {
  const isSharedViewOnly = useIsSharedViewOnly();
  // Navigation & Add Expense state
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    if (presets[val]) {
      setFromDate(presets[val].startDisplay);
      setToDate(presets[val].endDisplay);
    }
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [selectedExpense, setSelectedExpense] = useState(null);

  const loadExpenses = () => {
    return salesStorage.getExpenses().map((e) => ({
      id: e.id,
      date: e.date,
      expenseNo: e.expenseNo,
      category: e.categoryName || 'General Expense',
      party: e.partyName || 'Cash',
      paymentType: e.paymentType || 'Cash',
      amount: Number(e.total !== undefined ? e.total : e.amount) || 0,
      // Input tax credit the ledger posted (Input CGST / SGST / IGST); a blocked credit (section 17(5)) stays in cost.
      itcCgst: Number(e.itcCgst || 0),
      itcSgst: Number(e.itcSgst || 0),
      itcIgst: Number(e.itcIgst || 0),
      itc: (Math.round(Number(e.itcCgst || 0) * 100) + Math.round(Number(e.itcSgst || 0) * 100) + Math.round(Number(e.itcIgst || 0) * 100)) / 100,
      blockedItc: e.itcEligible === false ? Number(e.taxAmount || 0) : 0,
      balance: Number(e.balance || 0),
      status: e.status || 'Paid',
      isGst: Boolean(e.isGst),
      notes: e.description || '',
    }));
  };

  // Expenses dataset - real data
  const [expensesList, setExpensesList] = useState(loadExpenses);

  useEffect(() => {
    const handleUpdate = () => {
      setExpensesList(loadExpenses());
    };
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Refresh from backend
  const handleRefresh = async () => {
    await salesStorage.syncFromBackend();
    setExpensesList(loadExpenses());
    showToast('Expenses refreshed from backend');
  };

  // Handle saving new expense from AddExpenseFullPage
  const handleSaveExpense = (newRecord) => {
    const expenseEntry = {
      id: newRecord.id || Date.now(),
      date: newRecord.date || formatDateDisplay(new Date()),
      expenseNo: newRecord.expenseNo || `EXP-${Date.now().toString().slice(-4)}`,
      categoryName: newRecord.categoryName || 'General Expense',
      partyName: newRecord.partyName || 'Cash',
      paymentType: newRecord.paymentType || 'Cash',
      total: Number(newRecord.total) || 0,
      amount: Number(newRecord.total) || 0,
      balance: 0.0,
      status: newRecord.status || 'Paid',
      isGst: newRecord.isGst || false,
      description: newRecord.items?.map((it) => it.item).filter(Boolean).join(', ') || 'Direct Expense'
    };

    salesStorage.saveExpense(expenseEntry);
    setIsAddExpenseOpen(false);
    showToast(`Expense ${expenseEntry.expenseNo} recorded successfully!`);
  };

  // Table Column Definitions
  const columns = useMemo(
    () => [
      { id: 'date', label: 'DATE', minWidth: 100, defaultWidth: 110 },
      { id: 'expenseNo', label: 'EXPENSE NO', minWidth: 110, defaultWidth: 120 },
      { id: 'category', label: 'EXPENSE CATEGORY', minWidth: 160, defaultWidth: 190 },
      { id: 'party', label: 'PARTY / SUPPLIER', minWidth: 150, defaultWidth: 180 },
      { id: 'paymentType', label: 'PAYMENT TYPE', minWidth: 110, defaultWidth: 130 },
      { id: 'amount', label: 'AMOUNT', minWidth: 110, defaultWidth: 130, align: 'right' },
      { id: 'itc', label: 'ITC CLAIMED', minWidth: 100, defaultWidth: 120, align: 'right' },
      { id: 'balance', label: 'BALANCE', minWidth: 100, defaultWidth: 110, align: 'right' },
      { id: 'status', label: 'STATUS', minWidth: 90, defaultWidth: 100, align: 'center' },
    ],
    []
  );

  // Column Resizing Hook - UNBOUNDED RESIZING
  const initialColWidths = {
    date: 110,
    expenseNo: 120,
    category: 190,
    party: 180,
    paymentType: 130,
    amount: 130,
    itc: 120,
    balance: 110,
    status: 100,
  };
  const { colWidths, handleResizeStart } = useTableResize(initialColWidths, 'expense_report_widths');

  // Multi-column filter & global search
  const filteredData = useMemo(() => {
    return expensesList.filter((item) => {
      // Date range filter
      if (fromDate && toDate && !isDateInRange(item.date, fromDate, toDate)) {
        return false;
      }

      // Global search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesQuery =
          item.expenseNo.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.party.toLowerCase().includes(q) ||
          item.paymentType.toLowerCase().includes(q) ||
          item.amount.toString().includes(q);
        if (!matchesQuery) return false;
      }

      // Column filters
      for (const [colId, selectedValues] of Object.entries(colFilters)) {
        if (!selectedValues || selectedValues.length === 0) continue;
        const val = String(item[colId] ?? '');
        if (!selectedValues.includes(val)) return false;
      }

      return true;
    });
  }, [expensesList, searchQuery, colFilters, fromDate, toDate]);

  // Column Sorting Hook (3-way sorting)
  const { sortConfig, handleSort, sortItems } = useTableSort('date', 'desc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Summary totals
  const totalAmount = useMemo(() => {
    return sortedData.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  }, [sortedData]);
  // Summed in paise: equals the ledger's Input GST from expenses and GSTR-3B Table 4(C) to the paisa.
  const totalItc = useMemo(() => sortedData.reduce((sum, r) => sum + Math.round((Number(r.itc) || 0) * 100), 0) / 100, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    if (expensesList.length === 0) {
      showToast('No expense records to export.');
      return;
    }
    const headers = ['Date', 'Expense No', 'Category', 'Party', 'Payment Type', 'Amount (₹)', 'ITC CGST (₹)', 'ITC SGST (₹)', 'ITC IGST (₹)', 'Blocked ITC (₹)', 'Balance (₹)', 'Status'];
    const rows = sortedData.map((r) => [
      r.date || '',
      r.expenseNo || '',
      r.category || '',
      r.party || '',
      r.paymentType || '',
      (Number(r.amount) || 0).toFixed(2),
      (Number(r.itcCgst) || 0).toFixed(2),
      (Number(r.itcSgst) || 0).toFixed(2),
      (Number(r.itcIgst) || 0).toFixed(2),
      (Number(r.blockedItc) || 0).toFixed(2),
      (Number(r.balance) || 0).toFixed(2),
      r.status || '',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((row) => row.map((cell) => `"${cell}"`).join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Expense_Report_${fromDate.replace(/\//g, '-')}_to_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Expense report exported successfully!');
  };

  // Print Handler
  const handlePrint = () => {
    printPageReport();
  };

  // Delete Expense
  const handleDeleteExpense = (id) => {
    if (isSharedViewOnly) return;
    setExpensesList((prev) => prev.filter((item) => item.id !== id));
    if (selectedExpense?.id === id) setSelectedExpense(null);
    showToast('Expense record deleted.');
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden font-sans relative">
      {/* FULL-PAGE OVERLAY: ADD EXPENSE */}
      {!isSharedViewOnly && isAddExpenseOpen && (
        <AddExpenseFullPage
          onClose={() => setIsAddExpenseOpen(false)}
          onSave={handleSaveExpense}
        />
      )}

      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP FILTERS BAR */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onRefresh={handleRefresh}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
        extraActions={
          !isSharedViewOnly ? (
            <button
              type="button"
              onClick={() => setIsAddExpenseOpen(true)}
              className="bg-[#70308d] hover:bg-[#5d2376] text-white font-bold text-xs px-3.5 py-1.5 rounded-full shadow-sm flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Add Expense</span>
            </button>
          ) : null
        }
      />

      {/* MAIN BODY: EMPTY STATE OR POPULATED TABLE */}
      {expensesList.length === 0 ? (
        /* ================= EMPTY STATE  ================= */
        <div className="flex-1 flex flex-col items-center justify-center p-8 bg-white select-none">
          {/* Wallet + Rupee Coin + Pencil SVG Illustration */}
          <div className="mb-6 flex items-center justify-center">
            <svg
              width="140"
              height="140"
              viewBox="0 0 100 100"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="text-slate-400/90"
            >
              {/* Rupee Coin circle at top right */}
              <circle
                cx="68"
                cy="26"
                r="15"
                stroke="currentColor"
                strokeWidth="1.8"
                fill="white"
              />
              <text
                x="68"
                y="32"
                textAnchor="middle"
                fontSize="15"
                fontWeight="500"
                fill="currentColor"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                ₹
              </text>

              {/* Wallet Main Body */}
              <rect
                x="20"
                y="34"
                width="48"
                height="34"
                rx="4"
                stroke="currentColor"
                strokeWidth="1.8"
                fill="white"
              />

              {/* Cards peaking out of top of wallet */}
              <path
                d="M26 34v-7a2 2 0 0 1 2 -2h24a2 2 0 0 1 2 2v7"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <path
                d="M32 25v-3a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v3"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />

              {/* Wallet flap & clasp */}
              <path
                d="M52 45h16v12h-16a3 3 0 0 1 -3 -3v-6a3 3 0 0 1 3 -3z"
                stroke="currentColor"
                strokeWidth="1.8"
                fill="white"
              />
              <circle cx="61" cy="51" r="1.5" fill="currentColor" />

              {/* Pencil pointing down-left at bottom left of wallet */}
              <path
                d="M22 66l-7 11l2 2l11 -7"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
                fill="white"
              />
              <path
                d="M15 77l-3 4l4 -2.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
                fill="currentColor"
              />
              <path
                d="M22 66l2 2"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Heading */}
          <h2 className="text-xl font-bold text-slate-800 tracking-tight mb-2">
            {isSharedViewOnly ? 'No Expenses Recorded' : 'Add your 1st Expense'}
          </h2>

          {/* Subtitle */}
          <p className="text-sm text-slate-500 font-normal mb-7 text-center max-w-sm">
            {isSharedViewOnly
              ? 'No business expenses were recorded in this shared snapshot.'
              : 'Record your business expenses & know your real profits.'}
          </p>

          {/* Purple Pill Button: + Add Expenses */}
          {!isSharedViewOnly && (
            <button
              type="button"
              onClick={() => setIsAddExpenseOpen(true)}
              className="bg-[#70308d] hover:bg-[#5d2376] active:scale-[0.99] text-white font-semibold text-sm px-9 py-3 rounded-full shadow-md hover:shadow-lg flex items-center gap-2.5 transition-all duration-150 cursor-pointer"
            >
              <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center">
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
              </div>
              <span>Add Expenses</span>
            </button>
          )}
        </div>
      ) : (
        /* ================= POPULATED EXPENSE LEDGER TABLE ================= */
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Sub Search & Filter row */}
          <div className="px-6 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="relative w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by expense no, category, party..."
                className="w-full text-xs pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-md text-slate-800 placeholder-slate-400 outline-none focus:border-blue-500"
              />
            </div>

            <div className="text-xs text-slate-500 font-medium">
              Showing <span className="font-semibold text-slate-800">{sortedData.length}</span> of {expensesList.length} expenses
            </div>
          </div>

          {/* Table Container with Unbounded Resizing */}
          <div className="flex-1 overflow-auto relative">
            <table className="min-w-full w-max text-left text-xs border-collapse">
              <thead className="bg-[#f8fafc] text-slate-600 font-bold border-b border-slate-200 uppercase select-none sticky top-0 z-10 shadow-2xs">
                <tr>
                  <th className="py-2.5 px-3 w-12 text-center border-r border-slate-200 bg-[#f8fafc]">#</th>
                  {columns.map((col) => {
                    const width = colWidths[col.id] || col.defaultWidth;
                    return (
                      <th
                        key={col.id}
                        style={{ width: `${width}px`, minWidth: `${col.minWidth}px` }}
                        className={`py-2.5 px-3 border-r border-slate-200 relative group font-semibold text-slate-700 ${col.align === 'right'
                            ? 'text-right'
                            : col.align === 'center'
                              ? 'text-center'
                              : 'text-left'
                          }`}
                      >
                        <div
                          className={`flex items-center gap-1.5 cursor-pointer ${col.align === 'right'
                              ? 'justify-end'
                              : col.align === 'center'
                                ? 'justify-center'
                                : 'justify-between'
                            }`}
                          onClick={() => handleSort(col.id)}
                        >
                          <span className="truncate">{col.label}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <TableSortIcon
                              sortConfig={sortConfig}
                              columnKey={col.id}
                              className="text-slate-400 group-hover:text-slate-600"
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFilterCol(activeFilterCol === col.id ? null : col.id);
                              }}
                              className={`p-0.5 rounded hover:bg-slate-200 transition ${colFilters[col.id]?.length ? 'text-blue-600 font-bold' : 'text-slate-400'
                                }`}
                              title={`Filter ${col.label}`}
                            >
                              <Filter className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Column Filter Popover */}
                        {activeFilterCol === col.id && (
                          <div className="absolute left-0 top-full mt-1 z-30 font-normal">
                            <CommonTableColumnFilter
                              columnId={col.id}
                              columnLabel={col.label}
                              dataset={expensesList}
                              selectedValues={colFilters[col.id] || []}
                              onChange={(vals) => setColFilters({ ...colFilters, [col.id]: vals })}
                              onClose={() => setActiveFilterCol(null)}
                            />
                          </div>
                        )}

                        {/* Unbounded Resize Handle */}
                        <ResizeHandle onMouseDown={(e) => handleResizeStart(col.id, e)} />
                      </th>
                    );
                  })}
                  <th className="py-2.5 px-3 w-16 text-center border-b border-slate-200 bg-[#f8fafc]">
                    ACTIONS
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-slate-800">
                {sortedData.map((row, idx) => (
                  <tr
                    key={`${row.id != null ? row.id : 'exp'}-${idx}`}
                    onClick={() => setSelectedExpense(row)}
                    className="hover:bg-blue-50/40 transition-colors cursor-pointer group"
                  >
                    <td className="py-2.5 px-3 text-center border-r border-slate-100 font-mono text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 whitespace-nowrap text-slate-700">
                      {row.date}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 font-mono font-medium text-blue-600">
                      {row.expenseNo}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                      <div className="flex items-center gap-1.5">
                        <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{row.category}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 text-slate-700">
                      {row.party}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                        {row.paymentType}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 text-right font-mono font-semibold text-rose-600">
                      ₹ {(Number(row.amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td
                      className="py-2.5 px-3 border-r border-slate-100 text-right font-mono text-emerald-700"
                      title={row.blockedItc ? `ITC blocked (section 17(5)): ₹ ${row.blockedItc.toFixed(2)} kept in the expense cost` : undefined}
                    >
                      ₹ {(Number(row.itc) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      {row.blockedItc > 0 && <span className="ml-1 text-[9px] font-bold text-amber-600">BLOCKED</span>}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 text-right font-mono text-slate-500">
                      ₹ {(Number(row.balance) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-100 text-center">
                      <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {row.status}
                      </span>
                    </td>
                    <td
                      className="py-2.5 px-3 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedExpense(row)}
                          title="View Details"
                          className="p-1 text-slate-400 hover:text-blue-600 rounded transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {!isSharedViewOnly && (
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(row.id)}
                            title="Delete Expense"
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* BOTTOM SUMMARY FOOTER */}
          <div className="px-6 py-3 bg-[#f8fafc] border-t border-slate-200 flex items-center justify-between text-xs select-none shrink-0">
            <div className="text-slate-600 font-medium">
              Total Vouchers: <span className="font-bold text-slate-900">{sortedData.length}</span>
            </div>
            <div className="flex items-center gap-6">
              <div className="text-slate-600">
                Total Expenses:{' '}
                <span className="font-mono font-bold text-sm text-rose-600 ml-1">
                  ₹ {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="text-slate-600">
                ITC Claimed:{' '}
                <span data-testid="expense-total-itc" className="font-mono font-bold text-sm text-emerald-700 ml-1">
                  ₹ {totalItc.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DETAIL MODAL */}
      {selectedExpense && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">{selectedExpense.expenseNo}</h3>
                <p className="text-[11px] text-slate-400">{selectedExpense.date}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExpense(null)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs text-slate-700">
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">Expense Category:</span>
                <span className="font-semibold text-slate-900">{selectedExpense.category}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">Party / Supplier:</span>
                <span className="font-medium text-slate-800">{selectedExpense.party}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">Payment Mode:</span>
                <span className="font-medium text-slate-800">{selectedExpense.paymentType}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">GST Invoice:</span>
                <span className="font-medium text-slate-800">{selectedExpense.isGst ? 'Yes (Registered)' : 'No'}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">Status:</span>
                <span className="font-semibold text-emerald-600">{selectedExpense.status}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">Description / Items:</span>
                <span className="font-medium text-slate-800 text-right max-w-[200px]">{selectedExpense.notes}</span>
              </div>
              <div className="flex justify-between pt-1 text-sm font-bold">
                <span>Total Amount:</span>
                <span className="font-mono text-rose-600">
                  ₹ {(Number(selectedExpense.amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
            <div className="bg-slate-50 px-5 py-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedExpense(null)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-md font-medium text-xs transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
