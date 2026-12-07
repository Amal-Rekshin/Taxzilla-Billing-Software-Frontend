import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  FileSpreadsheet,
  Filter,
  Plus,
  Printer,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import TableSkeletonRows from '../../common/TableSkeletonRows';
import { sortSalesRecords } from '../../../hooks/useSalesCollection';
import useFirmScopedCollection from '../../../hooks/useFirmScopedCollection';
import FirmFilter, { FirmFilterStatus } from '../../common/FirmFilter';
import useOtherFirmGuard from '../../../hooks/useOtherFirmGuard';
import {
  getLiveDatePresets,
  isDateInRange,
} from '../../../utils/dateUtils';
import salesStorage from '../../../utils/salesStorage';
import CommonTableRowActions from '../../common/CommonTableRowActions';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import DatePeriodFilter from '../../common/DatePeriodFilter';
import DataPagination from '../../common/DataPagination';
import TablePrintOptionsModal from '../../common/TablePrintOptionsModal';
import { printDocument } from '../../../documents/documentService';
import TopNavbar from '../../common/TopNavbar';
import CreatePaymentOutModal from './CreatePaymentOutModal';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function PaymentOutView({ onNavigateToCreatePaymentOut }) {
  // Loads on open, follows every update (incl. the consolidated sync / firm switch) and refreshes on tab return.
  // Firm filter: the active firm (default) reads salesStorage; All Firms / another firm loads that scope from the server.
  const [storedRecords, setRecords, isLoadingRecords, syncError, firmFilter] = useFirmScopedCollection(
    () => salesStorage.getPaymentsOut(),
    [salesStorage.KEYS.PAYMENTS_OUT],
    null,
    'purchase',
  );
  // "Unused / Balance" is the part of the payment not settled against any bill.
  const records = useMemo(() => storedRecords.map((r) => ({ ...r, balance: r.unusedAmount ?? r.balance })), [storedRecords]);
  // Rows of another firm (All Firms / other-firm view) open only after switching the active firm to it.
  const { guard: guardFirm, dialog: firmSwitchDialog } = useOtherFirmGuard();
  const handleViewEdit = (row = null) => guardFirm(row, () => openHandleViewEditInActiveFirm(row));
  // Skeleton rows until the first backend response arrives (cached rows show at once instead).
  const showSkeleton = isLoadingRecords && records.length === 0;
  const [showPaymentOutModal, setShowPaymentOutModal] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const handleDeletePayment = (id) => {
    if (window.confirm('Are you sure you want to delete this payment-out voucher?')) {
      const updated = salesStorage.deletePaymentOut(id);
      setRecords(updated);
    }
  };

  const openHandleViewEditInActiveFirm = (row) => {
    if (onNavigateToCreatePaymentOut) {
      onNavigateToCreatePaymentOut(row);
    } else {
      setEditingPayment(row);
      setShowPaymentOutModal(true);
    }
  };
  const [searchTerm, setSearchTerm] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('All Suppliers');
  const [modeFilter, setModeFilter] = useState('All Modes');
  const [isTablePrintModalOpen, setIsTablePrintModalOpen] = useState(false);

  // Filters State
  const initialPresets = useMemo(() => getLiveDatePresets(), []);
  const [periodFilter, setPeriodFilter] = useState('This Month');
  const [startDate, setStartDate] = useState(initialPresets['This Month'].start);
  const [endDate, setEndDate] = useState(initialPresets['This Month'].end);
  const [dateRangeStr, setDateRangeStr] = useState(initialPresets['This Month'].range);

  // Column Filters & Sorting State
  const [colFilters, setColFilters] = useState({});
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [filterText, setFilterText] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  // Column Resizing State
  const [colWidths, setColWidths] = useState({
    idx: 45,
    date: 110,
    receiptNo: 110,
    partyName: 200,
    categoryName: 140,
    type: 120,
    total: 120,
    receivedPaid: 130,
    balance: 120,
    status: 110,
    actions: 140,
  });

  const resizingCol = useRef(null);
  const startX = useRef(0);
  const startWidth = useRef(0);

  const [editingCell, setEditingCell] = useState(null);
  const [editValue, setEditValue] = useState('');

  const handleMouseDownResize = (e, colKey) => {
    e.preventDefault();
    e.stopPropagation();
    resizingCol.current = colKey;
    startX.current = e.clientX;
    startWidth.current = colWidths[colKey] || 100;

    const handleMouseMove = (moveEvent) => {
      if (!resizingCol.current) return;
      const delta = moveEvent.clientX - startX.current;
      const newWidth = Math.max(50, startWidth.current + delta);
      setColWidths((prev) => ({
        ...prev,
        [resizingCol.current]: newWidth,
      }));
    };

    const handleMouseUp = () => {
      resizingCol.current = null;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleSort = (key) => {
    if (sortConfig.key !== key) {
      setSortConfig({ key, direction: 'asc' });
    } else if (sortConfig.direction === 'asc') {
      setSortConfig({ key, direction: 'desc' });
    } else if (sortConfig.direction === 'desc') {
      setSortConfig({ key: null, direction: null });
    } else {
      setSortConfig({ key, direction: 'asc' });
    }
  };

  const activeRecords = records || [];

  const supplierOptions = useMemo(() => {
    return Array.from(
      new Set(activeRecords.map((r) => String(r?.partyName || r?.party || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [activeRecords]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    periodFilter !== 'All Payment Out' ||
    supplierFilter !== 'All Suppliers' ||
    modeFilter !== 'All Modes' ||
    Object.keys(colFilters).length > 0;

  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const handleClearFilters = () => {
    setSearchTerm('');
    setPeriodFilter('All Payment Out');
    setStartDate(null);
    setEndDate(null);
    setDateRangeStr('All Dates');
    setSupplierFilter('All Suppliers');
    setModeFilter('All Modes');
    setColFilters({});
    setCurrentPage(1);
  };

  const filteredRecords = useMemo(() => {
    return activeRecords.filter((rec) => {
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        const matchGlobal =
          String(rec.partyName || '').toLowerCase().includes(query) ||
          String(rec.receiptNo || '').toLowerCase().includes(query) ||
          String(rec.categoryName || '').toLowerCase().includes(query) ||
          String(rec.firmName || rec.businessName || '').toLowerCase().includes(query) ||
          String(rec.status || '').toLowerCase().includes(query);
        if (!matchGlobal) return false;
      }

      // Real Date Range Filter
      if (rec.date && (startDate || endDate) && periodFilter !== 'All Payment Out') {
        if (!isDateInRange(rec.date, startDate, endDate)) {
          return false;
        }
      }

      if (supplierFilter !== 'All Suppliers') {
        if (String(rec.partyName || rec.party || '').trim() !== supplierFilter) return false;
      }

      if (modeFilter !== 'All Modes') {
        const modeVal = String(rec.paymentMode || rec.paymentType || rec.mode || rec.categoryName || 'Cash').toLowerCase();
        if (!modeVal.includes(modeFilter.toLowerCase())) return false;
      }

      for (const [col, filterData] of Object.entries(colFilters)) {
        if (!filterData) continue;

        const filterObj =
          typeof filterData === 'object'
            ? filterData
            : { category: 'Contains', value: String(filterData) };

        const { category, value, toValue, selectedValues } = filterObj;
        if (!value && (!selectedValues || selectedValues.length === 0)) continue;

        const cellRaw = rec[col];
        const cellStr = String(cellRaw || '').toLowerCase();
        const searchVal = String(value || '').toLowerCase();

        if (category === 'In' && (selectedValues || value)) {
          const allowed = selectedValues || String(value).split(',').map((s) => s.trim().toLowerCase());
          if (!allowed.some((v) => cellStr.includes(String(v).toLowerCase()))) {
            return false;
          }
        } else if (col === 'date') {
          const cellDateParts = String(cellRaw || '').split(/[-/]/);
          let cellIso = '';
          if (cellDateParts.length === 3) {
            cellIso = `${cellDateParts[2]}-${cellDateParts[1].padStart(2, '0')}-${cellDateParts[0].padStart(2, '0')}`;
          }

          if (category === 'Equal To') {
            if (cellIso && value) {
              if (cellIso !== value) return false;
            } else if (!cellStr.includes(searchVal)) {
              return false;
            }
          } else if (category === 'Less Than') {
            if (cellIso && value && cellIso >= value) return false;
          } else if (category === 'Greater Than') {
            if (cellIso && value && cellIso <= value) return false;
          } else if (category === 'Range') {
            if (cellIso && value && toValue) {
              if (cellIso < value || cellIso > toValue) return false;
            }
          }
        } else {
          if (category === 'Exact match') {
            if (cellStr !== searchVal) return false;
          } else {
            if (!cellStr.includes(searchVal)) return false;
          }
        }
      }
      return true;
    });
  }, [activeRecords, searchTerm, supplierFilter, modeFilter, colFilters, startDate, endDate, periodFilter]);

  const sortedRecords = useMemo(() => {
    return sortSalesRecords(filteredRecords, sortConfig);
  }, [filteredRecords, sortConfig]);

  const totalAmountSum = sortedRecords.reduce(
    (sum, r) => sum + Number(r.total !== undefined ? r.total : (r.receivedPaid || 0)),
    0
  );
  const cashAmountSum = sortedRecords.reduce((sum, r) => {
    const mode = String(r.paymentMode || r.paymentType || r.mode || r.categoryName || 'Cash').toLowerCase();
    return mode.includes('cash')
      ? sum + Number(r.total !== undefined ? r.total : (r.receivedPaid || 0))
      : sum;
  }, 0);
  const nonCashAmountSum = Math.max(0, totalAmountSum - cashAmountSum);

  const totalItemsCount = sortedRecords.length;
  const sizeNum = pageSize === 'all' ? (totalItemsCount || 1) : Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItemsCount / sizeNum));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);
  const startRow = (validPage - 1) * sizeNum;
  const endRow = Math.min(startRow + sizeNum, totalItemsCount);
  const pagedRecords = totalItemsCount > 0 ? sortedRecords.slice(startRow, endRow) : [];

  const handleExportCSV = () => {
    const headers = ['#', 'DATE', 'RECEIPT NO.', 'PARTY NAME', 'CATEGORY NAME', 'TYPE', 'AMOUNT PAID', 'BALANCE', 'STATUS'];
    const rows = sortedRecords.map((r, i) => [
      i + 1,
      r.date,
      r.receiptNo,
      `"${r.partyName}"`,
      r.categoryName,
      r.type,
      r.total,
      r.balance,
      r.status,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'Payment_Out_Report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = (row) => printDocument(row, 'payment-out');

  const handleCellSave = (id, field) => {
    setRecords((prev) =>
      prev.map((r) => {
        if (r.id === id) {
          let val = editValue;
          if (['total', 'receivedPaid', 'balance'].includes(field)) {
            val = parseFloat(editValue) || 0;
          }
          return { ...r, [field]: val };
        }
        return r;
      })
    );
    setEditingCell(null);
  };

  const renderHeaderCell = (colKey, title, width, filterable = true) => {
    const isSorted = sortConfig.key === colKey;
    const hasFilter = Boolean(colFilters[colKey]);

    return (
      <th
        key={colKey}
        style={{ width: `${width}px`, minWidth: `${width}px` }}
        className="relative px-3 py-2.5 bg-slate-50 border-r border-b border-slate-200 text-slate-600 font-bold text-[11px] tracking-wider text-left select-none uppercase group"
      >
        <div className="flex items-center justify-between gap-1 overflow-hidden">
          <span
            onClick={() => handleSort(colKey)}
            className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1"
          >
            {title}
            {isSorted && (
              <span className="text-[#753c8d]">
                {sortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3 inline" /> : <ArrowDown className="w-3 h-3 inline" />}
              </span>
            )}
          </span>

          {filterable && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveFilterCol(activeFilterCol === colKey ? null : colKey);
                  setFilterText(colFilters[colKey] || '');
                }}
                className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                  hasFilter ? 'text-[#753c8d]' : 'text-slate-400 opacity-60 group-hover:opacity-100'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
              </button>

              {/* Header Filter Popup Menu */}
              {activeFilterCol === colKey && (
                <TableColumnFilterPopover
                  columnKey={colKey}
                  title={title}
                  filterType={colKey === 'date' ? 'date' : colKey === 'type' ? 'multiselect' : ['total', 'amount', 'balance', 'amountPaid'].includes(colKey) ? 'number' : 'text'}
                  currentFilter={
                    typeof colFilters[colKey] === 'object'
                      ? colFilters[colKey]
                      : { category: 'Contains', value: colFilters[colKey] || '' }
                  }
                  onApply={(filterObj) => {
                    setColFilters({ ...colFilters, [colKey]: filterObj });
                  }}
                  onClear={() => {
                    const newFilters = { ...colFilters };
                    delete newFilters[colKey];
                    setColFilters(newFilters);
                  }}
                  onClose={() => setActiveFilterCol(null)}
                />
              )}
            </div>
          )}
        </div>

        <div
          onMouseDown={(e) => handleMouseDownResize(e, colKey)}
          className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-[#753c8d]/50 z-10"
        />
      </th>
    );
  };

  return (
    <div className="flex-1 bg-[#F4F6F9] flex flex-col font-sans overflow-hidden">
      {/* 1. TOP APP HEADER BAR */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => {
          setSearchTerm(e.target.value);
          setCurrentPage(1);
        }}
        onNavigateToPurchase={onNavigateToCreatePaymentOut}
      />

      {/* 2. SCROLLABLE CONTENT SHELL MATCHING PAYMENT-IN DESIGN */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        <PageSectionHeader
          icon={ArrowUpRight}
          title="Payment-Out"
          description="Record payments made to suppliers and settle their open bills."
          actions={(
            <button
              type="button"
              onClick={() => {
                if (onNavigateToCreatePaymentOut) {
                  onNavigateToCreatePaymentOut();
                } else {
                  setEditingPayment(null);
                  setShowPaymentOutModal(true);
                }
              }}
              className="flex items-center gap-1.5 bg-[#753c8d] hover:bg-[#5e2f73] text-white font-bold text-xs px-4 py-2 rounded-full shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add Payment-Out</span>
            </button>
          )}
        />

        {/* 3. FILTER TOOLBAR CARD */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4 shadow-2xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <DatePeriodFilter
                filterPeriod={periodFilter}
                setFilterPeriod={(p) => {
                  setPeriodFilter(p);
                  setCurrentPage(1);
                }}
                dateRange={dateRangeStr}
                setDateRange={setDateRangeStr}
                startDate={startDate}
                setStartDate={setStartDate}
                endDate={endDate}
                setEndDate={setEndDate}
                allPeriodLabel="All Payment Out"
              />

              {firmSwitchDialog}

              <select
                aria-label="Filter by supplier"
                value={supplierFilter}
                onChange={(e) => {
                  setSupplierFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 font-semibold text-xs outline-none focus:border-[#753c8d] cursor-pointer shadow-2xs max-w-[180px]"
              >
                <option value="All Suppliers">All Suppliers</option>
                {supplierOptions.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>

              <select
                aria-label="Filter by payment mode"
                value={modeFilter}
                onChange={(e) => {
                  setModeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 font-semibold text-xs outline-none focus:border-[#753c8d] cursor-pointer shadow-2xs"
              >
                <option value="All Modes">All Payment Modes</option>
                <option value="Cash">Cash</option>
                <option value="Bank">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-[#753c8d] bg-[#f7effa] hover:bg-purple-100 border border-purple-200 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>

          <FirmFilterStatus loading={isLoadingRecords && !showSkeleton} error={firmFilter.scope ? syncError : null} />
        </div>

        {/* 4. MAIN DATA CARD */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          {/* KPI SUMMARY CARD MATCHING PAYMENT-IN */}
          <div className="p-4 pb-2">
            <div className="bg-purple-50/40 border border-purple-100 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Payments Made ({totalItemsCount} {totalItemsCount === 1 ? 'voucher' : 'vouchers'})
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  ₹ {totalAmountSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div className="bg-white/90 border border-purple-100 rounded-lg px-3.5 py-2 min-w-[130px]">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Cash</div>
                  <div className="text-sm font-bold text-emerald-700 mt-0.5">
                    ₹ {cashAmountSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div className="bg-white/90 border border-purple-100 rounded-lg px-3.5 py-2 min-w-[130px]">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Bank / UPI / Cheque</div>
                  <div className="text-sm font-bold text-[#753c8d] mt-0.5">
                    ₹ {nonCashAmountSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* SEARCH & EXPORT TOOLBAR */}
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search receipt no, supplier, mode..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full border border-slate-300 rounded-full pl-9 pr-4 py-1.5 text-xs outline-none focus:border-[#753c8d] focus:ring-2 focus:ring-purple-100 bg-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCSV}
                className="flex items-center gap-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 font-semibold text-xs px-3 py-1.5 rounded-full transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Excel Report</span>
              </button>

              <button
                type="button"
                onClick={() => setIsTablePrintModalOpen(true)}
                className="flex items-center gap-1.5 text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 font-semibold text-xs px-3 py-1.5 rounded-full transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Print</span>
              </button>
            </div>
          </div>

          {syncError && records.length === 0 && !isLoadingRecords && (
            <div role="alert" className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center justify-between">
              <span>Could not load payment-out records: {syncError}</span>
              <button type="button" onClick={() => salesStorage.syncFromBackend(true)} className="font-bold underline cursor-pointer">Retry</button>
            </div>
          )}

          {sortedRecords?.length === 0 && !showSkeleton ? (
            <div className="flex flex-col items-center justify-center p-12 text-center my-auto min-h-[360px]">
              <div className="relative mb-4 flex items-center justify-center">
                <div className="w-24 h-24 rounded-full bg-purple-50 border border-purple-100 flex items-center justify-center">
                  <ArrowUpRight className="w-10 h-10 text-[#753c8d]" />
                </div>
              </div>

              <h2 className="text-sm font-bold text-slate-800 tracking-tight">
                {hasActiveFilters ? 'No matching payments found' : 'No Transactions to show'}
              </h2>
              <p className="text-xs text-slate-400 mt-1 mb-5">
                {hasActiveFilters
                  ? 'Try adjusting your filters, date range, or search term.'
                  : "You haven't recorded any supplier payments yet."}
              </p>

              <div className="flex items-center gap-3">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="text-xs text-[#753c8d] hover:underline font-semibold cursor-pointer"
                  >
                    Reset All Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (onNavigateToCreatePaymentOut) {
                      onNavigateToCreatePaymentOut();
                    } else {
                      setEditingPayment(null);
                      setShowPaymentOutModal(true);
                    }
                  }}
                  className="flex items-center gap-1.5 bg-[#753c8d] hover:bg-[#5e2f73] text-white font-bold text-xs px-6 py-2.5 rounded-full shadow-md transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Add Payment-Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto relative">
              <table className="w-full text-left text-xs border-collapse table-fixed">
                <thead className="sticky top-0 z-20 bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th
                      style={{ width: `${colWidths.idx}px`, minWidth: `${colWidths.idx}px` }}
                      className="px-2 py-2.5 bg-slate-50 border-r border-b border-slate-200 text-slate-600 font-bold text-[11px] text-center select-none"
                    >
                      #
                    </th>
                    {renderHeaderCell('date', 'Date', colWidths.date)}
                    {renderHeaderCell('receiptNo', 'Receipt No.', colWidths.receiptNo)}
                    {renderHeaderCell('partyName', 'Party Name', colWidths.partyName)}
                    {renderHeaderCell('categoryName', 'CATEGORY NAME', colWidths.categoryName)}
                    {renderHeaderCell('type', 'Type', colWidths.type)}
                    {renderHeaderCell('total', 'Amount Paid', colWidths.total)}
                    {renderHeaderCell('balance', 'Unused / Balance', colWidths.balance)}
                    {renderHeaderCell('status', 'Status', colWidths.status)}
                    {renderHeaderCell('actions', 'Actions', colWidths.actions, false)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {showSkeleton ? (
                    <TableSkeletonRows columns={10} label="Loading payment-out vouchers" />
                  ) : pagedRecords.map((row, idx) => (
                    <tr
                      key={row.id || idx}
                      onDoubleClick={() => handleViewEdit(row)}
                      className="hover:bg-purple-50/50 transition-colors group cursor-pointer select-none"
                      title="Double-click to view and edit this payment-out"
                    >
                      <td className="px-2 py-2.5 border-r border-slate-100 text-center text-slate-400 font-mono text-[11px]">
                        {startRow + idx + 1}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                        {row.date}
                      </td>
                      <td
                        onClick={() => handleViewEdit(row)}
                        className="px-3 py-2.5 border-r border-slate-100 text-[#753c8d] font-bold font-mono truncate hover:underline cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{row.receiptNo}</span>
                          {(row.firmName || row.businessName) && (
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-purple-50 text-purple-700 border border-purple-200 font-sans"
                              title={`Firm: ${row.firmName || row.businessName}`}
                            >
                              {row.firmName || row.businessName}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-slate-800 font-bold truncate">
                        {row.partyName}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                        <span>{row.categoryName || 'Vendor Payment'}</span>
                        {(row.paymentMode || row.paymentType) && (
                          <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-slate-100 text-slate-600">
                            {row.paymentMode || row.paymentType}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                        {row.type || 'Payment-Out'}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-right font-bold text-slate-900 truncate">
                        ₹ {Number(row.total !== undefined ? row.total : (row.receivedPaid || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-right text-slate-500 font-medium truncate">
                        ₹ {Number(row.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-center truncate">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                          {row.status || 'Paid'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center" onDoubleClick={(e) => e.stopPropagation()}>
                        <CommonTableRowActions
                          row={row}
                          docType="payment-out"
                          onPrint={() => handlePrint(row)}
                          onViewEdit={() => handleViewEdit(row)}
                          onDelete={() => handleDeletePayment(row.id)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalItemsCount > 0 && (
            <DataPagination
              currentPage={validPage}
              totalPages={totalPages}
              pageSize={pageSize}
              totalItems={totalItemsCount}
              onPageChange={setCurrentPage}
              onPageSizeChange={(sz) => {
                setPageSize(sz);
                setCurrentPage(1);
              }}
              itemName="vouchers"
              isLoading={isLoadingRecords}
            />
          )}
        </div>
      </div>

      <TablePrintOptionsModal
        isOpen={isTablePrintModalOpen}
        onClose={() => setIsTablePrintModalOpen(false)}
        reportTitle="Payment-Out Report"
        records={sortedRecords}
        totalAmount={totalAmountSum}
      />

      {/* Create / Edit Payment-Out Modal */}
      {showPaymentOutModal && (
        <CreatePaymentOutModal
          editData={editingPayment}
          onClose={() => {
            setShowPaymentOutModal(false);
            setEditingPayment(null);
          }}
          onSave={() => {
            setRecords(salesStorage.getPaymentsOut());
            setShowPaymentOutModal(false);
            setEditingPayment(null);
          }}
        />
      )}
    </div>
  );
}
