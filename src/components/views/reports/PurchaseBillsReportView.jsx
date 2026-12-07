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
import {
  formatDateInput,
  getLiveDatePresets,
  isDateInRange,
} from '../../../utils/dateUtils';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import ReportRowActions from '../../../features/reports/actions/ReportRowActions';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function PurchaseBillsReportView() {
  const reportAccess = useReportAccessOverride();
  const isSharedViewOnly = Boolean(reportAccess?.readOnly);
  const canExport = !isSharedViewOnly || Boolean(reportAccess?.canExport);
  const showActionsColumn = !isSharedViewOnly || canExport;
  // Initial sample records matching the user's exact screen and numbers
  const initialPurchaseRecords = [
    // {
    //   id: 1,
    //   date: '12/10/2026, 05:32 PM',
    //   invoiceNo: '1',
    //   partyName: 'Cash Sale',
    //   transaction: 'Debit Note',
    //   paymentType: 'Cash',
    //   amount: 1999.0,
    //   balanceDue: 999.0,
    //   dueDate: '-',
    //   status: 'Overdue (5 days)',
    //   firm: 'ALL FIRMS',
    //   godown: 'All Godown'
    // },
    // {
    //   id: 2,
    //   date: '10/10/2026, 02:15 PM',
    //   invoiceNo: 'PB-102',
    //   partyName: 'Global Logistics Corp',
    //   transaction: 'Purchase Bill',
    //   paymentType: 'Bank Transfer',
    //   amount: 4500.0,
    //   balanceDue: 0.0,
    //   dueDate: '20/10/2026',
    //   status: 'Paid',
    //   firm: 'Main Branch',
    //   godown: 'Main Godown'
    // },
    // {
    //   id: 3,
    //   date: '08/10/2026, 11:30 AM',
    //   invoiceNo: 'PB-103',
    //   partyName: 'National Wholesalers Ltd',
    //   transaction: 'Purchase Bill',
    //   paymentType: 'Credit',
    //   amount: 8200.0,
    //   balanceDue: 8200.0,
    //   dueDate: '28/10/2026',
    //   status: 'Unpaid',
    //   firm: 'Main Branch',
    //   godown: 'Main Godown'
    // },
    // {
    //   id: 4,
    //   date: '03/10/2026, 04:45 PM',
    //   invoiceNo: 'PB-104',
    //   partyName: 'Sunrise Trading Co',
    //   transaction: 'Purchase Bill',
    //   paymentType: 'Cash',
    //   amount: 3200.0,
    //   balanceDue: 1200.0,
    //   dueDate: '15/10/2026',
    //   status: 'Overdue (5 days)',
    //   firm: 'Secondary Firm',
    //   godown: 'Warehouse B'
    // }
  ];

  const [records, setRecords] = useState(() => {
    const stored = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
    if (stored && stored.length > 0) {
      return stored.map((b, idx) => ({
        id: b.id || idx + 1,
        date: b.date || '12/10/2026',
        invoiceNo: b.billNo || b.invoiceNo || String(b.id || idx + 1),
        partyName: b.partyName || b.party || 'Cash Purchase',
        transaction: b.transaction || 'Purchase Bill',
        paymentType: b.paymentType || b.paymentMode || 'Cash',
        amount: Number(b.total ?? b.amount ?? 0),
        balanceDue: Number(b.balance ?? b.balanceDue ?? 0),
        dueDate: b.dueDate || '-',
        status: b.status || ((b.balance || 0) === 0 ? 'Paid' : 'Unpaid'),
        firm: b.firm || 'ALL FIRMS',
        godown: b.godown || 'All Godown',
      }));
    }
    return [];
  });

  useEffect(() => {
    const handleUpdate = () => {
      const stored = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
      setRecords(
        stored.map((b, idx) => ({
          id: b.id || idx + 1,
          date: b.date || '12/10/2026',
          invoiceNo: b.billNo || b.invoiceNo || String(b.id || idx + 1),
          partyName: b.partyName || b.party || 'Cash Purchase',
          transaction: b.transaction || 'Purchase Bill',
          paymentType: b.paymentType || b.paymentMode || 'Cash',
          amount: Number(b.total ?? b.amount ?? 0),
          balanceDue: Number(b.balance ?? b.balanceDue ?? 0),
          dueDate: b.dueDate || '-',
          status: b.status || ((b.balance || 0) === 0 ? 'Paid' : 'Unpaid'),
          firm: b.firm || 'ALL FIRMS',
          godown: b.godown || 'All Godown',
        }))
      );
    };
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);
  const [tableSearch, setTableSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const p = getLiveDatePresets()['This Month'];
    return p.start ? formatDateInput(p.start) : '';
  });
  const [toDate, setToDate] = useState(() => {
    const p = getLiveDatePresets()['This Month'];
    return p.end ? formatDateInput(p.end) : '';
  });
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const { godownNames } = useGodowns();
  const [selectedGodown, setSelectedGodown] = useState('All Godown');

  // Column Filters state
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});

  // UI Modals / Toast state
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Period filter change handler
  const handlePeriodChange = (val) => {
    setPeriodFilter(val);
    const presets = getLiveDatePresets();
    if (presets[val]) {
      setFromDate(presets[val].start ? formatDateInput(presets[val].start) : '');
      setToDate(presets[val].end ? formatDateInput(presets[val].end) : '');
    }
  };

  // Filtered Records logic
  const filteredRecords = useMemo(() => {
    let result = records;

    // Real Date Range Filter
    if (fromDate || toDate) {
      result = result.filter((r) => isDateInRange(r.date, fromDate, toDate));
    }

    // Firm filter

    // Godown filter
    if (selectedGodown !== 'All Godown') {
      result = result.filter(r => r.godown === selectedGodown || r.godown === 'All Godown');
    }

    // Text search filter
    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase();
      result = result.filter(r =>
        (r.partyName && r.partyName.toLowerCase().includes(q)) ||
        (r.invoiceNo && r.invoiceNo.toLowerCase().includes(q)) ||
        (r.transaction && r.transaction.toLowerCase().includes(q)) ||
        (r.paymentType && r.paymentType.toLowerCase().includes(q)) ||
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
        const cellStr = String(cellRaw || '').toLowerCase();

        if (category === 'In' && (selectedValues || value)) {
          const allowed = selectedValues || String(value).split(',').map((s) => s.trim().toLowerCase());
          return allowed.some((v) => cellStr.includes(String(v).toLowerCase()));
        }

        if (col === 'amount' || col === 'balanceDue') {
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
  }, [records, tableSearch, selectedGodown, colFilters, fromDate, toDate]);

  // Sort logic using hook
  const { sortConfig, handleSort, sortItems } = useTableSort();
  const sortedRecords = sortItems(filteredRecords);

  // Column resizing using hook
  const { colWidths, handleResizeStart } = useTableResize(
    {
      date: 160,
      invoiceNo: 120,
      partyName: 200,
      transaction: 150,
      paymentType: 130,
      amount: 130,
      balanceDue: 130,
      dueDate: 130,
      status: 140,
      actions: 80,
    },
    'purchase_bills_report_table'
  );

  // Dynamic calculations for the 4 pastel summary cards
  const summaryMetrics = useMemo(() => {
    let paidTotal = 0;
    let unpaidTotal = 0;
    let overdueTotal = 0;
    let totalAmt = 0;

    filteredRecords.forEach((r) => {
      const amt = Number(r.amount) || 0;
      const bal = Number(r.balanceDue) || 0;
      const paid = Math.max(0, amt - bal);

      paidTotal += paid;
      totalAmt += amt;

      if (String(r.status).toLowerCase().includes('overdue')) {
        overdueTotal += bal;
      } else {
        unpaidTotal += bal;
      }
    });

    return {
      paid: paidTotal,
      unpaid: unpaidTotal,
      overdue: overdueTotal,
      total: totalAmt
    };
  }, [filteredRecords]);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['DATE', 'INVOICE NO.', 'PARTY NAME', 'TRANSACTION TYPE', 'PAYMENT TYPE', 'AMOUNT', 'BALANCE DUE', 'DUE DATE', 'STATUS'];
    const rows = sortedRecords.map(r => [
      `"${r.date}"`,
      `"${r.invoiceNo}"`,
      `"${r.partyName}"`,
      `"${r.transaction}"`,
      `"${r.paymentType}"`,
      r.amount,
      r.balanceDue,
      `"${r.dueDate}"`,
      `"${r.status}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Purchase_Bills_Report_${fromDate.replace(/\//g, '-')}_to_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Purchase Bills Report to Excel/CSV!');
  };

  // Print Report
  const handlePrint = () => {
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-y-auto">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Report title for print and standalone use; on screen the Reports section header shows it. */}
      <h2 className="hidden print:block px-6 pt-3 text-base font-bold text-slate-900">Purchase Bills</h2>

      {/* 2. FILTER TOOLBAR  */}
      <ReportTopBarFilters
        period={periodFilter}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        selectedGodown={selectedGodown}
        onGodownChange={setSelectedGodown}
        godownOptions={['All Godown', ...godownNames]}
        onRefresh={() => {
          const stored = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
          setRecords(
            stored.map((b, idx) => ({
              id: b.id || idx + 1,
              date: b.date || '12/10/2026',
              invoiceNo: b.billNo || b.invoiceNo || String(b.id || idx + 1),
              partyName: b.partyName || b.party || 'Cash Purchase',
              transaction: b.transaction || 'Purchase Bill',
              paymentType: b.paymentType || b.paymentMode || 'Cash',
              amount: Number(b.total ?? b.amount ?? 0),
              balanceDue: Number(b.balance ?? b.balanceDue ?? 0),
              dueDate: b.dueDate || '-',
              status: b.status || ((b.balance || 0) === 0 ? 'Paid' : 'Unpaid'),
              firm: b.firm || 'ALL FIRMS',
              godown: b.godown || 'All Godown',
            }))
          );
          showToast('Refreshed Purchase Bills');
        }}
        onExportExcel={handleExportCSV}
        onPrint={handlePrint}
      />

      {/* 3. FOUR PASTEL SUMMARY METRIC CARDS WITH MATHEMATICAL SIGNS */}
      <div className="px-6 py-4 flex flex-wrap items-center gap-2 select-none">
        {/* Paid Card (Mint / Light Green) */}
        <div className="bg-[#c8e6c9]/70 border border-emerald-200/80 rounded-xl p-3.5 w-48 shadow-2xs">
          <span className="text-xs font-bold text-slate-700">Paid</span>
          <div className="text-base font-extrabold text-slate-800 tracking-tight mt-1">
            - ₹ {summaryMetrics.paid.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        {/* Plus Symbol */}
        <span className="text-xl font-bold text-slate-400 px-1">+</span>

        {/* Unpaid Card (Pastel Blue) */}
        <div className="bg-[#bbdefb]/70 border border-blue-200/80 rounded-xl p-3.5 w-48 shadow-2xs">
          <span className="text-xs font-bold text-slate-700">Unpaid</span>
          <div className="text-base font-extrabold text-slate-800 tracking-tight mt-1">
            ₹ {summaryMetrics.unpaid.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        {/* Plus Symbol */}
        <span className="text-xl font-bold text-slate-400 px-1">+</span>

        {/* Overdue Card (Pastel Rose / Pink) */}
        <div className="bg-[#ffcdd2]/70 border border-rose-200/80 rounded-xl p-3.5 w-48 shadow-2xs">
          <span className="text-xs font-bold text-slate-700">Overdue</span>
          <div className="text-base font-extrabold text-slate-800 tracking-tight mt-1">
            - ₹ {summaryMetrics.overdue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        {/* Equals Symbol */}
        <span className="text-xl font-bold text-slate-400 px-1">=</span>

        {/* Total Card (Pastel Orange / Amber) */}
        <div className="bg-[#ffe0b2]/85 border border-amber-200/80 rounded-xl p-3.5 w-52 shadow-2xs">
          <span className="text-xs font-bold text-slate-700">Total</span>
          <div className="text-base font-extrabold text-slate-800 tracking-tight mt-1">
            - ₹ {summaryMetrics.total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* 4. TRANSACTIONS SECTION & TABLE */}
      <div className="flex-1 flex flex-col px-6 pb-6">
        <div className="text-xs font-bold text-slate-800 tracking-wider uppercase mb-2">
          TRANSACTIONS
        </div>

        {/* Search Input Box with Search Icon on Left */}
        <div className="relative w-64 mb-3">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
          <input
            type="text"
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
            placeholder="Search..."
            className="w-full bg-white border border-slate-300 rounded pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500 shadow-2xs"
          />
        </div>

        {/* Table Container */}
        <div className="w-full overflow-x-auto overflow-y-auto max-h-[calc(100vh-340px)] border border-slate-200 rounded-lg shadow-2xs bg-white">
          <table className="min-w-full w-max text-left text-xs border-collapse" style={{ minWidth: '1200px' }}>
            <thead className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 shadow-2xs">
              <tr className="text-slate-600 font-bold select-none text-[11px] uppercase tracking-wider">
                {[
                  { key: 'date', label: 'DATE', type: 'date', minWidth: 140 },
                  { key: 'invoiceNo', label: 'INVOICE NO.', type: 'text', minWidth: 100 },
                  { key: 'partyName', label: 'PARTY NAME', type: 'text', minWidth: 160 },
                  { key: 'transaction', label: 'TRANSACTION TYPE', type: 'text', minWidth: 130 },
                  { key: 'paymentType', label: 'PAYMENT TYPE', type: 'text', minWidth: 110 },
                ].map((col) => (
                  <th
                    key={col.key}
                    style={{
                      width: colWidths[col.key] ? `${colWidths[col.key]}px` : undefined,
                      minWidth: colWidths[col.key] ? `${colWidths[col.key]}px` : `${col.minWidth}px`,
                    }}
                    className="py-2.5 px-3 border-r border-slate-200 relative group"
                  >
                    <div className="flex items-center justify-between gap-1">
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
                            : { category: col.type === 'date' ? 'Equal To' : 'Contains', value: colFilters[col.key] || '' }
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

                {/* Amount Column */}
                <th
                  style={{
                    width: colWidths.amount ? `${colWidths.amount}px` : undefined,
                    minWidth: colWidths.amount ? `${colWidths.amount}px` : '110px',
                  }}
                  className="py-2.5 px-3 border-r border-slate-200 text-right relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      onClick={() => handleSort('amount')}
                      className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1"
                      title="Sort by AMOUNT"
                    >
                      AMOUNT
                      <TableSortIcon sortConfig={sortConfig} colKey="amount" />
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'amount' ? null : 'amount');
                      }}
                      className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${colFilters.amount ? 'text-blue-600' : 'text-slate-400'
                        }`}
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'amount' && (
                    <TableColumnFilterPopover
                      columnKey="amount"
                      title="AMOUNT"
                      filterType="number"
                      currentFilter={
                        typeof colFilters.amount === 'object'
                          ? colFilters.amount
                          : { category: 'Range', value: colFilters.amount || 0 }
                      }
                      onApply={(filterObj) => setColFilters({ ...colFilters, amount: filterObj })}
                      onClear={() => {
                        const next = { ...colFilters };
                        delete next.amount;
                        setColFilters(next);
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                  <ResizeHandle onMouseDown={(e) => handleResizeStart('amount', e, 110)} />
                </th>

                {/* Balance Due Column */}
                <th
                  style={{
                    width: colWidths.balanceDue ? `${colWidths.balanceDue}px` : undefined,
                    minWidth: colWidths.balanceDue ? `${colWidths.balanceDue}px` : '110px',
                  }}
                  className="py-2.5 px-3 border-r border-slate-200 text-right relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      onClick={() => handleSort('balanceDue')}
                      className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1"
                      title="Sort by BALANCE DUE"
                    >
                      BALANCE DUE
                      <TableSortIcon sortConfig={sortConfig} colKey="balanceDue" />
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'balanceDue' ? null : 'balanceDue');
                      }}
                      className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${colFilters.balanceDue ? 'text-blue-600' : 'text-slate-400'
                        }`}
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'balanceDue' && (
                    <TableColumnFilterPopover
                      columnKey="balanceDue"
                      title="BALANCE DUE"
                      filterType="number"
                      currentFilter={
                        typeof colFilters.balanceDue === 'object'
                          ? colFilters.balanceDue
                          : { category: 'Range', value: colFilters.balanceDue || 0 }
                      }
                      onApply={(filterObj) => setColFilters({ ...colFilters, balanceDue: filterObj })}
                      onClear={() => {
                        const next = { ...colFilters };
                        delete next.balanceDue;
                        setColFilters(next);
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                  <ResizeHandle onMouseDown={(e) => handleResizeStart('balanceDue', e, 110)} />
                </th>

                {/* Due Date Column */}
                <th
                  style={{
                    width: colWidths.dueDate ? `${colWidths.dueDate}px` : undefined,
                    minWidth: colWidths.dueDate ? `${colWidths.dueDate}px` : '110px',
                  }}
                  className="py-2.5 px-3 border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      onClick={() => handleSort('dueDate')}
                      className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1"
                      title="Sort by DUE DATE"
                    >
                      DUE DATE
                      <TableSortIcon sortConfig={sortConfig} colKey="dueDate" />
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'dueDate' ? null : 'dueDate');
                      }}
                      className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${colFilters.dueDate ? 'text-blue-600' : 'text-slate-400'
                        }`}
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'dueDate' && (
                    <TableColumnFilterPopover
                      columnKey="dueDate"
                      title="DUE DATE"
                      filterType="date"
                      currentFilter={
                        typeof colFilters.dueDate === 'object'
                          ? colFilters.dueDate
                          : { category: 'Equal To', value: colFilters.dueDate || '' }
                      }
                      onApply={(filterObj) => setColFilters({ ...colFilters, dueDate: filterObj })}
                      onClear={() => {
                        const next = { ...colFilters };
                        delete next.dueDate;
                        setColFilters(next);
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                  <ResizeHandle onMouseDown={(e) => handleResizeStart('dueDate', e, 110)} />
                </th>

                {/* Status Column */}
                <th
                  style={{
                    width: colWidths.status ? `${colWidths.status}px` : undefined,
                    minWidth: colWidths.status ? `${colWidths.status}px` : '120px',
                  }}
                  className="py-2.5 px-3 border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      onClick={() => handleSort('status')}
                      className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1"
                      title="Sort by STATUS"
                    >
                      STATUS
                      <TableSortIcon sortConfig={sortConfig} colKey="status" />
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'status' ? null : 'status');
                      }}
                      className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${colFilters.status ? 'text-blue-600' : 'text-slate-400'
                        }`}
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'status' && (
                    <TableColumnFilterPopover
                      columnKey="status"
                      title="STATUS"
                      filterType="text"
                      currentFilter={
                        typeof colFilters.status === 'object'
                          ? colFilters.status
                          : { category: 'Contains', value: colFilters.status || '' }
                      }
                      onApply={(filterObj) => setColFilters({ ...colFilters, status: filterObj })}
                      onClear={() => {
                        const next = { ...colFilters };
                        delete next.status;
                        setColFilters(next);
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                  <ResizeHandle onMouseDown={(e) => handleResizeStart('status', e, 120)} />
                </th>

                {/* Actions Column */}
                {showActionsColumn && (
                  <th
                    style={{ width: colWidths.actions ? `${colWidths.actions}px` : undefined }}
                    className="py-2.5 px-3 w-24 text-center"
                  >Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedRecords.length === 0 ? (
                <tr>
                  <td colSpan={showActionsColumn ? 10 : 9} className="py-12 text-center text-slate-400 text-xs">
                    No transactions found for the selected period or filters
                  </td>
                </tr>
              ) : (
                sortedRecords.map((row, idx) => (
                  <tr key={`${row.id != null ? row.id : 'bill'}-${idx}`} className="hover:bg-slate-50/80 transition group">
                    <td
                      style={{ width: colWidths.date ? `${colWidths.date}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-700 whitespace-nowrap"
                    >
                      {row.date}
                    </td>
                    <td
                      style={{ width: colWidths.invoiceNo ? `${colWidths.invoiceNo}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-bold text-slate-900"
                    >
                      {row.invoiceNo}
                    </td>
                    <td
                      style={{ width: colWidths.partyName ? `${colWidths.partyName}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-semibold text-slate-800"
                    >
                      {row.partyName}
                    </td>
                    <td
                      style={{ width: colWidths.transaction ? `${colWidths.transaction}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-600"
                    >
                      {row.transaction}
                    </td>
                    <td
                      style={{ width: colWidths.paymentType ? `${colWidths.paymentType}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-600"
                    >
                      {row.paymentType}
                    </td>
                    <td
                      style={{ width: colWidths.amount ? `${colWidths.amount}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-right font-bold text-slate-900"
                    >
                      {row.amount}
                    </td>
                    <td
                      style={{ width: colWidths.balanceDue ? `${colWidths.balanceDue}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-right font-semibold text-slate-800"
                    >
                      {row.balanceDue}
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
                        className={`font-bold text-xs ${String(row.status).toLowerCase().includes('overdue')
                            ? 'text-rose-600'
                            : row.status === 'Paid'
                              ? 'text-emerald-600'
                              : 'text-amber-600'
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
                        <ReportRowActions
                          row={{ ...row, refNo: row.invoiceNo, type: row.transaction || 'Purchase Bill', total: row.amount, balance: row.balanceDue }}
                        />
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
