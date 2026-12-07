import {
  Check,
  ChevronDown,
  Filter,
  Search
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useReportAccessOverride } from '../../../features/reports/ReportAccessContext';
import useGodowns from '../../../hooks/useGodowns';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import {
  formatDateDisplay,
  getLiveDatePresets,
  isDateInRange,
} from '../../../utils/dateUtils';
import useDocumentsWithLines from '../../../utils/documentLines';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import ReportRowActions from '../../../features/reports/actions/ReportRowActions';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function AllTransactionsReportView({ onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const reportAccess = useReportAccessOverride();
  const isSharedViewOnly = Boolean(reportAccess?.readOnly);
  const canExport = !isSharedViewOnly || Boolean(reportAccess?.canExport);
  const showActionsColumn = !isSharedViewOnly || canExport;
  const docs = useDocumentsWithLines(['invoices', 'purchaseBills']); // with lines: the category comes from the items
  const dataVersion = useStorageVersion(salesStorage);
  const records = useMemo(() => {
    const list = (fn) => (salesStorage[fn] ? salesStorage[fn]() : []) || [];
    const document = (type, fallbackName) => (doc, idx) => {
      const total = Number(doc.total ?? doc.grandTotal ?? 0);
      const paid = Number(doc.paidAmount ?? doc.received ?? 0);
      const bal = Number(doc.balance ?? total - paid);
      const refNo = String(doc.billNo || doc.invoiceNo || doc.docNo || doc.id || idx + 1);
      return {
        id: doc.id || `${type}-${idx + 1}`,
        date: doc.date || '',
        refNo,
        partyId: doc.partyId,
        partyName: doc.partyName || doc.party || fallbackName,
        phone: doc.phone || doc.partyPhone || '',
        email: doc.email || doc.partyEmail || '',
        categoryName: doc.categoryName || '-',
        type: type === 'Sale' && /^POS-/i.test(refNo) ? 'POS Sale' : type,
        rawType: doc.rawType,
        total,
        receivedPaid: paid,
        balance: bal,
        dueDate: doc.dueDate || '-',
        status: doc.status || (bal <= 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid'),
        paymentType: doc.paymentType || 'Cash',
        godown: doc.godown || 'All Godown',
      };
    };
    const payment = (type) => (p, idx) => ({
      id: p.id || `${type}-${idx + 1}`,
      date: p.date || '',
      refNo: p.receiptNo || '-',
      partyId: p.partyId,
      partyName: p.partyName || p.party || '-',
      phone: p.phone || '',
      email: p.email || '',
      categoryName: p.categoryName || '-',
      type,
      total: Number(p.total ?? p.amount ?? 0),
      receivedPaid: Number(p.total ?? p.amount ?? 0),
      balance: Number(p.unusedAmount || 0),
      dueDate: '-',
      status: p.status || 'Paid',
      paymentType: p.paymentType || p.paymentMode || 'Cash',
      godown: 'All Godown',
    });
    const jobWorkOuts = (salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : []).map((jw, idx) => {
      const total = Number(jw.totalCost ?? jw.grandTotalCost ?? jw.total ?? 0);
      return {
        id: jw.id || `jw-${idx + 1}`,
        date: jw.invoiceDate || 'Today',
        refNo: jw.jobNo || `JOB-${String(jw.id || idx + 1).padStart(3, '0')}`,
        partyName: jw.partyName || jw.party || 'Job Employee',
        categoryName: jw.finishedGood || 'Job Work',
        type: 'Job Work Out',
        total: total,
        receivedPaid: 0,
        balance: 0,
        dueDate: jw.deliveryDate || '-',
        status: jw.status || 'In Progress',
        paymentType: '-',
        firm: jw.firm || 'ALL FIRMS',
        godown: jw.godown || 'All Godown',
      };
    });

    return [
      ...docs.invoices.map(document('Sale', 'Cash Sale')),
      ...docs.purchaseBills.map(document('Purchase', 'Cash Purchase')),
      ...list('getSaleReturns').map(document('Credit Note', 'Cash Sale')),
      ...list('getPurchaseReturns').map(document('Debit Note', 'Cash Purchase')),
      ...list('getPaymentsIn').map(payment('Payment-In')),
      ...list('getPaymentsOut').map(payment('Payment-Out')),
      ...jobWorkOuts,
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docs, dataVersion]);

  const [periodFilter, setPeriodFilter] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? formatDateDisplay(presets['This Month'].start) : '';
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? formatDateDisplay(presets['This Month'].end) : '';
  });
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');

  // Second row filters
  const [typeFilter, setTypeFilter] = useState('All Transaction');
  const { godownNames } = useGodowns();
  const [godownFilter, setGodownFilter] = useState('All Godown');
  const [paymentFilter, setPaymentFilter] = useState('All Payment');

  const [tableSearch, setTableSearch] = useState('');

  // Column Filters
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});

  // Feedback & modals
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handlePeriodChange = (val) => {
    setPeriodFilter(val);
    const presets = getLiveDatePresets();
    if (presets[val]) {
      if (presets[val].start) setFromDate(formatDateDisplay(presets[val].start));
      if (presets[val].end) setToDate(formatDateDisplay(presets[val].end));
    }
  };

  // Filtered rows
  const filteredRecords = useMemo(() => {
    let result = records;

    // Date Range Filter
    if (fromDate && toDate && periodFilter !== 'All Dates') {
      result = result.filter((r) => isDateInRange(r.date, fromDate, toDate));
    }


    if (typeFilter !== 'All Transaction') {
      result = result.filter(r => r.type.toLowerCase().includes(typeFilter.toLowerCase()));
    }

    if (godownFilter !== 'All Godown') {
      result = result.filter(r => r.godown === godownFilter || r.godown === 'All Godown');
    }

    if (paymentFilter !== 'All Payment') {
      result = result.filter(r => r.paymentType.toLowerCase().includes(paymentFilter.toLowerCase()));
    }

    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase();
      result = result.filter(r =>
        (r.partyName && r.partyName.toLowerCase().includes(q)) ||
        (r.refNo && r.refNo.toLowerCase().includes(q)) ||
        (r.type && r.type.toLowerCase().includes(q)) ||
        (r.status && r.status.toLowerCase().includes(q))
      );
    }

    // Column Filters
    for (const [col, filterData] of Object.entries(colFilters)) {
      if (!filterData) continue;
      const filterObj = typeof filterData === 'object' ? filterData : { category: 'Contains', value: String(filterData) };
      const { category, value, toValue, selectedValues } = filterObj;
      if (!value && (!selectedValues || selectedValues.length === 0)) continue;

      const searchVal = String(value || '').toLowerCase();

      result = result.filter((r) => {
        const cellRaw = r[col];
        const cellStr = String(cellRaw ?? '').toLowerCase();

        if (category === 'In' && (selectedValues || value)) {
          const allowed = selectedValues || String(value).split(',').map((s) => s.trim().toLowerCase());
          return allowed.some((v) => cellStr.includes(String(v).toLowerCase()));
        }

        if (['total', 'receivedPaid', 'balance'].includes(col)) {
          const num = Number(cellRaw) || 0;
          const valNum = Number(value) || 0;
          const toNum = Number(toValue) || 0;
          if (category === 'Equal To') return num === valNum;
          if (category === 'Greater Than') return num > valNum;
          if (category === 'Less Than') return num < valNum;
          if (category === 'Range') return num >= valNum && num <= toNum;
        }

        if (category === 'Exact match') return cellStr === searchVal;
        return cellStr.includes(searchVal);
      });
    }

    return result;
  }, [records, typeFilter, godownFilter, paymentFilter, tableSearch, colFilters, fromDate, toDate, periodFilter]);

  // Sorting
  const { sortConfig, handleSort, sortItems } = useTableSort();
  const sortedRecords = sortItems(filteredRecords);

  // Column Resizing
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 44,
      date: 160,
      refNo: 90,
      partyName: 180,
      categoryName: 130,
      type: 120,
      total: 120,
      receivedPaid: 130,
      balance: 120,
      dueDate: 110,
      status: 130,
      actions: 110,
    },
    'all_transactions_report_table'
  );

  // CSV Export
  const handleExportCSV = () => {
    const headers = ['#', 'DATE', 'REF NO.', 'PARTY NAME', 'CATEGORY NAME', 'TYPE', 'TOTAL', 'RECEIVED/PAID', 'BALANCE', 'DUE DATE', 'STATUS'];
    const rows = sortedRecords.map((r, i) => [
      i + 1,
      `"${r.date}"`,
      `"${r.refNo}"`,
      `"${r.partyName}"`,
      `"${r.categoryName}"`,
      `"${r.type}"`,
      r.total ?? '--',
      r.receivedPaid ?? '--',
      r.balance ?? '--',
      `"${r.dueDate}"`,
      `"${r.status}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `All_Transactions_${fromDate.replace(/\//g, '-')}_to_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported All Transactions to Excel/CSV!');
  };

  const handlePrint = () => {
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. TOP FILTERS BAR */}
      <ReportTopBarFilters
        period={periodFilter}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        selectedGodown={godownFilter}
        onGodownChange={setGodownFilter}
        godownOptions={['All Godown', ...godownNames]}
        onRefresh={() => {
          salesStorage.syncFromBackend?.();
          showToast('Refreshed All Transactions');
        }}
        onExportExcel={handleExportCSV}
        onPrint={handlePrint}
      />

      {/* Secondary Transaction & Payment Type Filters */}
      <div className="px-6 py-2 border-b border-slate-100 flex items-center gap-3 text-xs bg-slate-50/50">
        {/* All Transaction Dropdown */}
        <div className="relative inline-flex items-center">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="appearance-none bg-white border border-slate-300 rounded px-2.5 py-1 pr-6 text-xs font-semibold text-slate-700 outline-none cursor-pointer hover:border-slate-400"
          >
            <option value="All Transaction">All Transaction</option>
            <option value="Sale">Sale</option>
            <option value="POS Sale">POS Sale</option>
            <option value="Purchase">Purchase</option>
            <option value="Debit Note">Debit Note</option>
            <option value="Credit Note">Credit Note</option>
            <option value="Payment-In">Payment-In</option>
            <option value="Payment-Out">Payment-Out</option>
            <option value="Job Work Out">Job Work Out</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 pointer-events-none -ml-4" />
        </div>

        {/* All Payment Dropdown */}
        <div className="relative inline-flex items-center">
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="appearance-none bg-white border border-slate-300 rounded px-2.5 py-1 pr-6 text-xs font-semibold text-slate-700 outline-none cursor-pointer hover:border-slate-400"
          >
            <option value="All Payment">All Payment</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank Transfer</option>
            <option value="UPI">UPI</option>
            <option value="Credit">Credit</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 pointer-events-none -ml-4" />
        </div>
      </div>

      {/* 2. SEARCH & TRANSACTIONS TABLE */}
      <div className="flex-1 flex flex-col px-6 pt-3 pb-6 overflow-hidden">
        {/* Search input */}
        <div className="relative w-64 mb-3">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
          <input
            type="text"
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
            placeholder="Search..."
            className="w-full bg-white border border-slate-300 rounded pl-8 pr-3 py-1 text-xs text-slate-800 outline-none focus:border-blue-500"
          />
        </div>

        {/* Table Container */}
        <div className="flex-1 overflow-x-auto overflow-y-auto border border-slate-200 rounded-lg shadow-2xs bg-white">
          <table className="min-w-full w-max text-left text-xs border-collapse" style={{ minWidth: '1350px' }}>
            <thead className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 shadow-2xs">
              <tr className="text-slate-600 font-bold select-none text-[11px] uppercase tracking-wider">
                <th
                  style={{
                    width: colWidths.idx ? `${colWidths.idx}px` : undefined,
                    minWidth: colWidths.idx ? `${colWidths.idx}px` : '36px',
                  }}
                  className="py-2.5 px-3 border-r border-slate-200 text-center relative group"
                >
                  #
                  <ResizeHandle onMouseDown={(e) => handleResizeStart('idx', e, 36)} />
                </th>

                {[
                  { key: 'date', label: 'DATE', type: 'date', minWidth: 120 },
                  { key: 'refNo', label: 'REF NO.', type: 'text', minWidth: 70, align: 'text-right' },
                  { key: 'partyName', label: 'PARTY NAME', type: 'text', minWidth: 140 },
                  { key: 'categoryName', label: 'CATEGORY NAME', type: 'text', minWidth: 100 },
                  { key: 'type', label: 'TYPE', type: 'text', minWidth: 90 },
                  { key: 'total', label: 'TOTAL', type: 'number', minWidth: 90, align: 'text-right' },
                  { key: 'receivedPaid', label: 'RECEIVED/PAID', type: 'number', minWidth: 100, align: 'text-right' },
                  { key: 'balance', label: 'BALANCE', type: 'number', minWidth: 90, align: 'text-right' },
                  { key: 'dueDate', label: 'DUE DATE', type: 'date', minWidth: 90 },
                  { key: 'status', label: 'STATUS', type: 'text', minWidth: 100 },
                ].map((col) => (
                  <th
                    key={col.key}
                    style={{
                      width: colWidths[col.key] ? `${colWidths[col.key]}px` : undefined,
                      minWidth: colWidths[col.key] ? `${colWidths[col.key]}px` : `${col.minWidth}px`,
                    }}
                    className={`py-2.5 px-3 border-r border-slate-200 ${col.align || ''} relative group`}
                  >
                    <div className={`flex items-center ${col.align === 'text-right' ? 'justify-end' : 'justify-between'} gap-1`}>
                      <span
                        onClick={() => handleSort(col.key)}
                        className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1"
                        title={`Sort by ${col.label}`}
                      >
                        {col.label}
                        <TableSortIcon sortConfig={sortConfig} colKey={col.key} />
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterCol(activeFilterCol === col.key ? null : col.key);
                        }}
                        className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${colFilters[col.key] ? 'text-blue-600' : 'text-slate-400'
                          }`}
                      >
                        <Filter className="w-3 h-3" />
                      </button>
                    </div>

                    {activeFilterCol === col.key && (
                      <TableColumnFilterPopover
                        columnKey={col.key}
                        title={col.label}
                        filterType={col.type}
                        currentFilter={
                          typeof colFilters[col.key] === 'object'
                            ? colFilters[col.key]
                            : { category: col.type === 'number' ? 'Range' : 'Contains', value: colFilters[col.key] || '' }
                        }
                        onApply={(filterObj) => setColFilters({ ...colFilters, [col.key]: filterObj })}
                        onClear={() => {
                          const next = { ...colFilters };
                          delete next[col.key];
                          setColFilters(next);
                        }}
                        onClose={() => setActiveFilterCol(null)}
                      />
                    )}
                    <ResizeHandle onMouseDown={(e) => handleResizeStart(col.key, e, col.minWidth)} />
                  </th>
                ))}
                {showActionsColumn && (
                  <th
                    style={{
                      width: colWidths.actions ? `${colWidths.actions}px` : undefined,
                      minWidth: '90px',
                    }}
                    className="py-2.5 px-3 text-center text-[11px] font-bold text-slate-600 relative group"
                  >
                    {isSharedViewOnly ? 'PRINT' : 'PRINT / SHARE'}
                    <ResizeHandle onMouseDown={(e) => handleResizeStart('actions', e, 90)} />
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedRecords.length === 0 ? (
                <tr>
                  <td colSpan={showActionsColumn ? 12 : 11} className="py-12 text-center text-slate-400 text-xs">
                    No transactions found for the selected filters
                  </td>
                </tr>
              ) : (
                sortedRecords.map((row, idx) => (
                  <tr key={`${row.id != null ? row.id : 'tx'}-${row.type || 'entry'}-${idx}`} className="hover:bg-slate-50/80 transition">
                    <td
                      style={{ width: colWidths.idx ? `${colWidths.idx}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-center font-bold text-slate-400"
                    >
                      {idx + 1}
                    </td>
                    <td
                      style={{ width: colWidths.date ? `${colWidths.date}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-700 whitespace-nowrap"
                    >
                      {row.date}
                    </td>
                    <td
                      style={{ width: colWidths.refNo ? `${colWidths.refNo}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-right font-medium text-slate-800"
                    >
                      {row.refNo}
                    </td>
                    <td
                      style={{ width: colWidths.partyName ? `${colWidths.partyName}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-semibold text-slate-800"
                    >
                      {row.partyName}
                    </td>
                    <td
                      style={{ width: colWidths.categoryName ? `${colWidths.categoryName}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-500"
                    >
                      {row.categoryName}
                    </td>
                    <td
                      style={{ width: colWidths.type ? `${colWidths.type}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-700"
                    >
                      {row.type}
                    </td>
                    <td
                      style={{ width: colWidths.total ? `${colWidths.total}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-right font-bold text-slate-900"
                    >
                      {row.total !== null ? `₹ ${Number(row.total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '--'}
                    </td>
                    <td
                      style={{ width: colWidths.receivedPaid ? `${colWidths.receivedPaid}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-right font-semibold text-slate-700"
                    >
                      {row.receivedPaid !== null ? `₹ ${Number(row.receivedPaid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '--'}
                    </td>
                    <td
                      style={{ width: colWidths.balance ? `${colWidths.balance}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-right font-semibold text-slate-700"
                    >
                      {row.balance !== null ? `₹ ${Number(row.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '--'}
                    </td>
                    <td
                      style={{ width: colWidths.dueDate ? `${colWidths.dueDate}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-500"
                    >
                      {row.dueDate}
                    </td>
                    <td
                      style={{ width: colWidths.status ? `${colWidths.status}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 whitespace-nowrap"
                    >
                      <span
                        className={`font-bold text-xs ${String(row.status).toLowerCase().includes('overdue') || row.status === 'Cancelled'
                            ? 'text-rose-600'
                            : row.status === 'Paid'
                              ? 'text-emerald-600'
                              : 'text-blue-600'
                          }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    {showActionsColumn && (
                      <td
                        style={{ width: colWidths.actions ? `${colWidths.actions}px` : undefined }}
                        className="py-2.5 px-3 text-center"
                      >
                        <ReportRowActions row={row} />
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
