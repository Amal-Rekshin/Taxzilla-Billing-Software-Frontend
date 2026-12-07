import {
  Check,
  Filter,
  Search
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useReportAccessOverride } from '../../../features/reports/ReportAccessContext';
import useGodowns from '../../../hooks/useGodowns';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import { isCancelledDoc, linkPayments } from '../../../utils/moneyMovements';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import ReportRowActions from '../../../features/reports/actions/ReportRowActions';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function DayBookReportView() {
  const reportAccess = useReportAccessOverride();
  const isSharedViewOnly = Boolean(reportAccess?.readOnly);
  const canExport = !isSharedViewOnly || Boolean(reportAccess?.canExport);
  const showActionsColumn = !isSharedViewOnly || canExport;
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [selectedDate, setSelectedDate] = useState(() => formatDateDisplay(new Date()));

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      if (p.startDisplay) setFromDate(p.startDisplay);
      if (p.endDisplay) setToDate(p.endDisplay);
      setSelectedDate(p.endDisplay || p.startDisplay);
    }
  };
  const getInitialDayBook = () => {
    const list = (fn) => (salesStorage[fn] ? salesStorage[fn]() : []) || [];
    const sales = list('getSaleInvoices').filter((d) => !isCancelledDoc(d));
    const purchases = list('getPurchaseBills').filter((d) => !isCancelledDoc(d));
    const saleReturns = list('getSaleReturns').filter((d) => !isCancelledDoc(d));
    const purchaseReturns = list('getPurchaseReturns').filter((d) => !isCancelledDoc(d));
    const paymentsIn = list('getPaymentsIn');
    const paymentsOut = list('getPaymentsOut');
    const links = linkPayments([...sales, ...purchases, ...saleReturns, ...purchaseReturns], [...paymentsIn, ...paymentsOut]);

    const base = (doc, type, refNo, name) => ({
      id: doc.id || `${type}-${refNo}`,
      date: doc.date,
      name,
      partyId: doc.partyId,
      phone: doc.phone || doc.partyPhone || '',
      email: doc.email || doc.partyEmail || '',
      refNo: String(refNo || '-'),
      type,
      paymentType: doc.paymentType || doc.paymentMode || 'Cash',
      total: Number(doc.total ?? doc.grandTotal ?? doc.amount ?? 0),
      moneyIn: null,
      moneyOut: null,
      godown: doc.godown || 'All Godown',
    });
    // Money paid on the document's own day is shown on its row; money paid on another day has its own payment row.
    const document = (type, side, fallbackName) => (doc) => {
      const money = links.sameDay(doc);
      return {
        ...base(doc, type, doc.billNo || doc.invoiceNo || doc.docNo, doc.partyName || doc.party || fallbackName),
        [side]: money > 0 ? money : null,
      };
    };
    const payment = (type, side) => (p) => {
      const money = links.leftover(p);
      return money > 0 ? [{ ...base(p, type, p.receiptNo, p.partyName || p.party || '-'), total: money, [side]: money }] : [];
    };
    return [
      ...sales.map(document('Sale', 'moneyIn', 'Cash Sale')),
      ...purchases.map(document('Purchase', 'moneyOut', 'Cash Purchase')),
      ...saleReturns.map(document('Sale Return', 'moneyOut', 'Cash Sale')),
      ...purchaseReturns.map(document('Purchase Return', 'moneyIn', 'Cash Purchase')),
      ...paymentsIn.flatMap(payment('Payment In', 'moneyIn')),
      ...paymentsOut.flatMap(payment('Payment Out', 'moneyOut')),
      ...list('getExpenses').map((e) => ({
        ...base(e, 'Expense', e.expenseNo || e.docNo, e.partyName || e.categoryName || 'Expense'),
        moneyOut: Number(e.total ?? e.amount ?? 0) || null,
      })),
    ];
  };

  const [records, setRecords] = useState(getInitialDayBook);

  useEffect(() => {
    const handleUpdate = () => {
      setRecords(getInitialDayBook());
    };
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
  }, []);
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const { godownNames } = useGodowns();
  const [selectedGodown, setSelectedGodown] = useState('All Godown');
  const [tableSearch, setTableSearch] = useState('');

  // Column Filters
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});

  // UI Modals & Actions
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Filter logic
  const filteredRecords = useMemo(() => {
    let result = records;


    if (selectedGodown !== 'All Godown') {
      result = result.filter(r => r.godown === selectedGodown || r.godown === 'All Godown');
    }

    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase();
      result = result.filter(r =>
        (r.name && r.name.toLowerCase().includes(q)) ||
        (r.refNo && r.refNo.toLowerCase().includes(q)) ||
        (r.type && r.type.toLowerCase().includes(q)) ||
        (r.paymentType && r.paymentType.toLowerCase().includes(q))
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

        if (['total', 'moneyIn', 'moneyOut'].includes(col)) {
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

    if (fromDate && toDate) {
      result = result.filter(r => isDateInRange(r.date, fromDate, toDate));
    } else if (selectedDate) {
      result = result.filter(r => isDateInRange(r.date, selectedDate, selectedDate));
    }

    return result;
  }, [records, selectedGodown, tableSearch, colFilters, fromDate, toDate, selectedDate]);

  // Sort logic
  const { sortConfig, handleSort, sortItems } = useTableSort();
  const sortedRecords = sortItems(filteredRecords);

  // Column resizing
  const { colWidths, handleResizeStart } = useTableResize(
    {
      name: 240,
      refNo: 100,
      type: 140,
      paymentType: 130,
      total: 130,
      moneyIn: 130,
      moneyOut: 130,
      actions: 120,
    },
    'day_book_report_table'
  );

  // Footer Totals Calculation
  const totals = useMemo(() => {
    let moneyInTotal = 0;
    let moneyOutTotal = 0;

    filteredRecords.forEach((r) => {
      if (r.moneyIn !== null && r.moneyIn !== undefined) {
        moneyInTotal += Number(r.moneyIn) || 0;
      }
      if (r.moneyOut !== null && r.moneyOut !== undefined) {
        moneyOutTotal += Number(r.moneyOut) || 0;
      }
    });

    const net = moneyInTotal - moneyOutTotal;
    return {
      moneyIn: moneyInTotal,
      moneyOut: moneyOutTotal,
      net
    };
  }, [filteredRecords]);

  // Export to Excel / CSV
  const handleExportCSV = () => {
    const headers = ['NAME', 'REF NO.', 'TYPE', 'PAYMENT TYPE', 'TOTAL', 'MONEY IN', 'MONEY OUT'];
    const rows = sortedRecords.map(r => [
      `"${r.name}"`,
      `"${r.refNo}"`,
      `"${r.type}"`,
      `"${r.paymentType}"`,
      r.total,
      r.moneyIn ?? '',
      r.moneyOut ?? ''
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Day_Book_${fromDate ? fromDate.replace(/\//g, '-') + '_to_' + toDate.replace(/\//g, '-') : selectedDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Day Book to Excel/CSV!');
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

      {/* 1. FILTER BAR */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={(d) => {
          setFromDate(d);
          setSelectedDate(d);
        }}
        toDate={toDate}
        onToDateChange={(d) => {
          setToDate(d);
          setSelectedDate(d);
        }}
        asOfDate={selectedDate}
        onAsOfDateChange={(d) => {
          setSelectedDate(d);
          setFromDate(d);
          setToDate(d);
        }}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        selectedGodown={selectedGodown}
        onGodownChange={setSelectedGodown}
        godownOptions={['All Godown', ...godownNames]}
        onRefresh={() => {
          setRecords(getInitialDayBook());
          showToast('Refreshed Day Book');
        }}
        onExportExcel={handleExportCSV}
        onPrint={handlePrint}
      />

      {/* 2. SEARCH BOX & TABLE */}
      <div className="flex-1 flex flex-col px-6 pt-3 pb-2 overflow-hidden">
        {/* Search Input Box */}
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
          <table className="min-w-full w-max text-left text-xs border-collapse" style={{ minWidth: '1020px' }}>
            <thead className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 shadow-2xs">
              <tr className="text-slate-600 font-bold select-none text-[11px] uppercase tracking-wider">
                {[
                  { key: 'name', label: 'NAME', type: 'text', minWidth: 140 },
                  { key: 'refNo', label: 'REF NO.', type: 'text', minWidth: 80, align: 'text-right' },
                  { key: 'type', label: 'TYPE', type: 'text', minWidth: 100 },
                  { key: 'paymentType', label: 'PAYMENT TYPE', type: 'text', minWidth: 100 },
                  { key: 'total', label: 'TOTAL', type: 'number', minWidth: 100, align: 'text-right' },
                  { key: 'moneyIn', label: 'MONEY IN', type: 'number', minWidth: 100, align: 'text-right' },
                  { key: 'moneyOut', label: 'MONEY OUT', type: 'number', minWidth: 100, align: 'text-right' },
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
                      minWidth: '100px',
                    }}
                    className="py-2.5 px-3 text-center text-[11px] font-bold text-slate-600 relative group"
                  >
                    {isSharedViewOnly ? 'PRINT' : 'PRINT / SHARE'}
                    <ResizeHandle onMouseDown={(e) => handleResizeStart('actions', e, 100)} />
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedRecords.length === 0 ? (
                <tr>
                  <td colSpan={showActionsColumn ? 8 : 7} className="py-12 text-center text-slate-400 text-xs">
                    No records found in Day Book for the selected date
                  </td>
                </tr>
              ) : (
                sortedRecords.map((row, idx) => (
                  <tr key={`${row.id != null ? row.id : 'day'}-${row.type || 'tx'}-${idx}`} className="hover:bg-slate-50/80 transition">
                    <td
                      style={{ width: colWidths.name ? `${colWidths.name}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-semibold text-slate-800"
                    >
                      {row.name}
                    </td>
                    <td
                      style={{ width: colWidths.refNo ? `${colWidths.refNo}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-right text-slate-800 font-medium"
                    >
                      {row.refNo}
                    </td>
                    <td
                      style={{ width: colWidths.type ? `${colWidths.type}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-600"
                    >
                      {row.type}
                    </td>
                    <td
                      style={{ width: colWidths.paymentType ? `${colWidths.paymentType}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-600"
                    >
                      {row.paymentType}
                    </td>
                    <td
                      style={{ width: colWidths.total ? `${colWidths.total}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-right font-bold text-slate-900"
                    >
                      ₹ {Number(row.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td
                      style={{ width: colWidths.moneyIn ? `${colWidths.moneyIn}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-right font-bold text-emerald-600"
                    >
                      {row.moneyIn !== null ? `₹ ${Number(row.moneyIn).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                    </td>
                    <td
                      style={{ width: colWidths.moneyOut ? `${colWidths.moneyOut}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-right font-bold text-slate-800"
                    >
                      {row.moneyOut !== null ? `₹ ${Number(row.moneyOut).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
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

      {/* 3. BOTTOM FOOTER BAR */}
      <div data-report-summary className="px-6 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs font-bold shrink-0">
        <span className="text-emerald-600">
          Total Money-In: ₹ {totals.moneyIn.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
        <span className="text-rose-600">
          Total Money-Out: ₹ {totals.moneyOut.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
        <span className="text-teal-700">
          Total Money In - Total Money Out: ₹ {totals.net.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
      </div>
    </div>
  );
}
