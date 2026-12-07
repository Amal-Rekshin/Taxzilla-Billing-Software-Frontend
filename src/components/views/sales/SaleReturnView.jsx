import {
  ArrowDown,
  ArrowUp,
  FileSpreadsheet,
  Filter,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Undo2,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import TableSkeletonRows from '../../common/TableSkeletonRows';
import { sortSalesRecords } from '../../../hooks/useSalesCollection';
import useFirmScopedCollection from '../../../hooks/useFirmScopedCollection';
import FirmFilter, { FirmFilterStatus } from '../../common/FirmFilter';
import useOtherFirmGuard from '../../../hooks/useOtherFirmGuard';
import { isDateInRange } from '../../../utils/dateUtils';
import salesStorage from '../../../utils/salesStorage';
import CommonTableRowActions from '../../common/CommonTableRowActions';
import DataPagination from '../../common/DataPagination';
import DatePeriodFilter from '../../common/DatePeriodFilter';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import TablePrintOptionsModal from '../../common/TablePrintOptionsModal';
import { openDocumentPdf, printDocument } from '../../../documents/documentService';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';


export default function SaleReturnView({
  mode = 'sale-return',
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToCreateCreditNote,
  onNavigateToCreateDebitNote,
}) {
  const isPurchaseReturn = mode === 'purchase-return';
  const loadReturnRecords = () => (isPurchaseReturn ? salesStorage.getPurchaseReturns() : salesStorage.getSaleReturns());
  const openOpenCreateOrEditInActiveFirm = (row = null) => {
    if (isPurchaseReturn) {
      if (onNavigateToCreateDebitNote) return onNavigateToCreateDebitNote(row);
      if (onNavigateToCreatePurchase) return onNavigateToCreatePurchase(row);
    } else {
      if (onNavigateToCreateCreditNote) return onNavigateToCreateCreditNote(row);
      if (onNavigateToCreateSale) return onNavigateToCreateSale(row);
    }
  };
  // Loads on open, follows every update (incl. the consolidated sync / firm switch) and refreshes on tab return.
  // Firm filter: the active firm (default) reads salesStorage; All Firms / another firm loads that scope from the server.
  const [records, setRecords, isLoadingRecords, syncError, firmFilter] = useFirmScopedCollection(
    loadReturnRecords,
    [isPurchaseReturn ? salesStorage.KEYS.PURCHASE_RETURNS : salesStorage.KEYS.SALE_RETURNS],
    isPurchaseReturn,
    isPurchaseReturn ? 'purchase' : 'sales',
  );
  // Rows of another firm (All Firms / other-firm view) open only after switching the active firm to it.
  const { guard: guardFirm, dialog: firmSwitchDialog } = useOtherFirmGuard();
  const openCreateOrEdit = (row = null) => guardFirm(row, () => openOpenCreateOrEditInActiveFirm(row));
  // Skeleton rows until the first backend response arrives (cached rows show at once instead).
  const showSkeleton = isLoadingRecords && records.length === 0;
  const [searchTerm, setSearchTerm] = useState('');
  const [partyFilter, setPartyFilter] = useState('All Parties');
  const [isTablePrintModalOpen, setIsTablePrintModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Filters State. Returns are infrequent, so the page opens on every return (not "This Month", which hid all
  // earlier ones and looked like the page had not loaded).
  const allPeriodLabel = isPurchaseReturn ? 'All Purchase Returns' : 'All Sale Returns';
  const [periodFilter, setPeriodFilter] = useState(allPeriodLabel);
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [dateRangeStr, setDateRangeStr] = useState('All Dates');

  const [typeFilter, setTypeFilter] = useState('All Transaction');
  const [paymentFilter, setPaymentFilter] = useState('All Payment');

  // Column Filters & Sorting State
  const [colFilters, setColFilters] = useState({});
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [filterText, setFilterText] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  // Column Resizing State
  const [colWidths, setColWidths] = useState({
    // Sums to ~1170px so every column, including Print / Share, fits beside the sidebar on a 1440px screen.
    idx: 40,
    date: 95,
    refNo: 95,
    partyName: 130,
    categoryName: 120,
    type: 115,
    total: 125,
    receivedPaid: 125,
    balance: 125,
    status: 90,
    actions: 110,
  });

  const resizingCol = useRef(null);
  const startX = useRef(0);
  const startWidth = useRef(0);

  // Inline Editing State
  const [editingCell, setEditingCell] = useState(null); // { id, field }
  const [editValue, setEditValue] = useState('');

  // --- 2. COLUMN RESIZING HANDLERS ---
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

  // --- 3. SORTING HANDLER (Ascending -> Descending -> Normal) ---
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

  // Type options are the types these records actually have (a fixed catalog of every voucher type never matched).
  const typeOptions = useMemo(() => {
    const types = new Set([isPurchaseReturn ? 'Purchase Return' : 'Sale Return']);
    records.forEach((r) => { if (r?.type) types.add(r.type); });
    return ['All Transaction', ...types];
  }, [records, isPurchaseReturn]);

  // --- 4. FILTERING & SORTING COMPUTED DATA ---
  const activeRecords = records || [];

  const partyOptions = useMemo(() => {
    return Array.from(
      new Set(activeRecords.map((r) => String(r?.partyName || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [activeRecords]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    periodFilter !== allPeriodLabel ||
    partyFilter !== 'All Parties' ||
    typeFilter !== 'All Transaction' ||
    paymentFilter !== 'All Payment' ||
    Object.keys(colFilters).length > 0;

  const handleClearFilters = () => {
    setSearchTerm('');
    setPeriodFilter(allPeriodLabel);
    setStartDate(null);
    setEndDate(null);
    setDateRangeStr('All Dates');
    setPartyFilter('All Parties');
    setTypeFilter('All Transaction');
    setPaymentFilter('All Payment');
    setColFilters({});
    setCurrentPage(1);
  };

  const filteredRecords = useMemo(() => {
    return activeRecords.filter((rec) => {
      // Global Search
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        const matchGlobal =
          String(rec.partyName || '').toLowerCase().includes(query) ||
          String(rec.refNo || rec.returnNo || '').toLowerCase().includes(query) ||
          String(rec.categoryName || '').toLowerCase().includes(query) ||
          String(rec.firmName || rec.businessName || '').toLowerCase().includes(query) ||
          String(rec.status || '').toLowerCase().includes(query);
        if (!matchGlobal) return false;
      }

      // Real Date Range Filter
      if (rec.date && (startDate || endDate) && periodFilter !== allPeriodLabel) {
        if (!isDateInRange(rec.date, startDate, endDate)) {
          return false;
        }
      }

      if (partyFilter !== 'All Parties') {
        if (String(rec.partyName || '').trim() !== partyFilter) return false;
      }

      // Payment Status Filter
      if (paymentFilter !== 'All Payment') {
        if (paymentFilter === 'Unpaid/ Unused' && rec.status !== 'Unpaid') return false;
        if (paymentFilter === 'Partial' && rec.status !== 'Partial') return false;
        if (paymentFilter === 'Paid/ Used' && rec.status !== 'Paid') return false;
        if (paymentFilter === 'Cancelled' && rec.status !== 'Cancelled') return false;
      }

      // Type Filter
      if (typeFilter !== 'All Transaction' && rec.type) {
        if (rec.type !== typeFilter) return false;
      }

      // Column Filters
      for (const [col, filterData] of Object.entries(colFilters)) {
        if (!filterData) continue;

        const filterObj =
          typeof filterData === 'object'
            ? filterData
            : { category: 'Contains', value: String(filterData) };

        const { category, value, toValue, selectedValues } = filterObj;
        const hasValue = value !== undefined && value !== null && String(value).trim() !== '';
        const hasToValue = toValue !== undefined && toValue !== null && String(toValue).trim() !== '';
        const hasMin = filterObj.min !== undefined && filterObj.min !== null && String(filterObj.min).trim() !== '';
        const hasMax = filterObj.max !== undefined && filterObj.max !== null && String(filterObj.max).trim() !== '';
        const hasSelected = Array.isArray(selectedValues) && selectedValues.length > 0;

        if (!hasValue && !hasToValue && !hasMin && !hasMax && !hasSelected) continue;

        const cellRaw = rec[col];
        const cellStr = String(cellRaw || '').toLowerCase();
        const searchVal = String(value || '').toLowerCase();
        const catLower = String(category || '').toLowerCase();

        if (catLower === 'in' || hasSelected) {
          const allowed = selectedValues || String(value).split(',').map((s) => s.trim().toLowerCase());
          if (!allowed.some((v) => cellStr.includes(String(v).toLowerCase()))) {
            return false;
          }
        } else if (col === 'date' || col === 'dueDate') {
          const parseToIso = (vStr) => {
            if (!vStr || vStr === '-') return '';
            const clean = String(vStr).trim().split(/[, ]/)[0];
            const p = clean.split(/[-/]/);
            if (p.length === 3) {
              if (p[0].length === 4) return `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`;
              if (p[2].length === 4) return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
            }
            return '';
          };

          const cellIso = parseToIso(cellRaw);
          const targetIso = parseToIso(value);
          const targetToIso = parseToIso(toValue);

          if (targetIso || targetToIso) {
            if (!cellIso) return false;
          }

          if (catLower === 'equal to') {
            if (targetIso && cellIso !== targetIso) return false;
          } else if (catLower === 'less than') {
            if (targetIso && cellIso >= targetIso) return false;
          } else if (catLower === 'greater than') {
            if (targetIso && cellIso <= targetIso) return false;
          } else if (catLower === 'range') {
            if (targetIso && cellIso < targetIso) return false;
            if (targetToIso && cellIso > targetToIso) return false;
          }
        } else if (['total', 'balance', 'receivedPaid', 'amount'].includes(col)) {
          const parseNum = (v) => {
            if (typeof v === 'number') return v;
            const parsed = parseFloat(String(v || 0).replace(/[^\d.-]/g, ''));
            return isNaN(parsed) ? 0 : parsed;
          };

          const numCell = parseNum(cellRaw);
          const minBound = hasMin ? parseNum(filterObj.min) : (hasValue ? parseNum(value) : -Infinity);
          const maxBound = hasMax ? parseNum(filterObj.max) : (hasToValue ? parseNum(toValue) : Infinity);

          if (catLower === 'range') {
            if (numCell < minBound || numCell > maxBound) return false;
          } else if (catLower === 'equal to') {
            if (numCell !== minBound) return false;
          } else if (catLower === 'less than') {
            if (numCell >= minBound) return false;
          } else if (catLower === 'greater than') {
            if (numCell <= minBound) return false;
          }
        } else {
          if (catLower === 'exact match') {
            if (cellStr !== searchVal) return false;
          } else {
            if (!cellStr.includes(searchVal)) return false;
          }
        }
      }
      return true;
    });
  }, [activeRecords, searchTerm, partyFilter, colFilters, typeFilter, paymentFilter, startDate, endDate, periodFilter, allPeriodLabel]);

  const sortedRecords = useMemo(() => {
    return sortSalesRecords(filteredRecords, sortConfig);
  }, [filteredRecords, sortConfig]);

  const totalItemsCount = sortedRecords.length;
  const totalPages = pageSize === 'all' ? 1 : Math.ceil(totalItemsCount / Number(pageSize)) || 1;
  const validPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedRecords = useMemo(() => {
    if (pageSize === 'all') return sortedRecords;
    const start = (validPage - 1) * Number(pageSize);
    return sortedRecords.slice(start, start + Number(pageSize));
  }, [sortedRecords, validPage, pageSize]);

  // Aggregates
  const totalAmountSum = sortedRecords.reduce((sum, r) => sum + Number(r.total || 0), 0);
  const totalReceivedPaidSum = sortedRecords.reduce((sum, r) => sum + Number(r.receivedPaid || 0), 0);
  const totalBalanceSum = sortedRecords.reduce((sum, r) => sum + Number(r.balance || 0), 0);

  const printType = isPurchaseReturn ? 'purchase-return' : 'sale-return';
  const handleOpenPdf = (row) => openDocumentPdf(row, printType);
  const handlePrint = (row) => printDocument(row, printType);

  // --- 5. EXPORT TO CSV / EXCEL HANDLER ---
  const handleExportCSV = () => {
    const headers = ['#', 'DATE', 'REF NO.', 'PARTY NAME', 'CATEGORY NAME', 'TYPE', 'TOTAL', 'RECEIVED/PAID', 'BALANCE', 'STATUS'];
    const rows = sortedRecords.map((r, i) => [
      i + 1,
      r.date,
      r.refNo,
      `"${r.partyName}"`,
      r.categoryName,
      r.type,
      r.total,
      r.receivedPaid,
      r.balance,
      r.status,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', isPurchaseReturn ? 'Debit_Notes_Report.csv' : 'Credit_Notes_Report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- 6. INLINE EDITING HANDLER ---
  const handleCellSave = (id, field) => {
    setRecords((prev) => {
      const updated = prev.map((r) => {
        if (r.id === id) {
          let val = editValue;
          if (['total', 'receivedPaid', 'balance'].includes(field)) {
            val = parseFloat(editValue) || 0;
          }
          const mod = { ...r, [field]: val };
          salesStorage.saveSaleReturn(mod);
          return mod;
        }
        return r;
      });
      return updated;
    });
    setEditingCell(null);
  };

  // Render Column Header helper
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
            title={title}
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
                className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${hasFilter ? 'text-[#753c8d]' : 'text-slate-400 opacity-60 group-hover:opacity-100'
                  }`}
              >
                <Filter className="w-3.5 h-3.5" />
              </button>

              {/* Header Filter Popup Menu */}
              {activeFilterCol === colKey && (
                <TableColumnFilterPopover
                  columnKey={colKey}
                  title={title}
                  filterType={colKey === 'date' ? 'date' : colKey === 'type' ? 'multiselect' : ['total', 'balance', 'receivedPaid'].includes(colKey) ? 'number' : 'text'}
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

        {/* Resizing Drag Handle */}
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
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      {/* 2. SCROLLABLE CONTENT SHELL */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        <PageSectionHeader
          icon={Undo2}
          title={isPurchaseReturn ? 'Purchase Return / Dr. Note' : 'Sale Return / Credit Note'}
          description={
            isPurchaseReturn
              ? 'Issue debit notes for goods returned to suppliers against purchase bills.'
              : 'Issue credit notes for goods returned by customers against their invoices.'
          }
          actions={(
            <button
              type="button"
              onClick={() => openCreateOrEdit(null)}
              className="flex items-center gap-1.5 bg-[#753c8d] hover:bg-[#5e2f73] text-white font-bold text-xs px-4 py-2 rounded-full shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>{isPurchaseReturn ? 'Add Debit Note' : 'Add Credit Note'}</span>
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
                allPeriodLabel={allPeriodLabel}
              />

              {firmSwitchDialog}

              {/* Keep typeFilter first <select> for filter order compatibility */}
              <select
                aria-label="Filter by return type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 font-semibold text-xs outline-none focus:border-[#753c8d] cursor-pointer shadow-2xs"
              >
                {typeOptions.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>

              <select
                aria-label="Filter by payment status"
                value={paymentFilter}
                onChange={(e) => {
                  setPaymentFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 font-semibold text-xs outline-none focus:border-[#753c8d] cursor-pointer shadow-2xs"
              >
                <option value="All Payment">All Payment</option>
                <option value="Unpaid/ Unused">Unpaid/ Unused</option>
                <option value="Partial">Partial</option>
                <option value="Paid/ Used">Paid/ Used</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                aria-label={isPurchaseReturn ? 'Filter by supplier' : 'Filter by party'}
                value={partyFilter}
                onChange={(e) => {
                  setPartyFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 font-semibold text-xs outline-none focus:border-[#753c8d] cursor-pointer shadow-2xs max-w-[170px]"
              >
                <option value="All Parties">{isPurchaseReturn ? 'All Suppliers' : 'All Parties'}</option>
                {partyOptions.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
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
          {/* KPI SUMMARY STRIP */}
          <div className="p-4 pb-2">
            <div className="bg-purple-50/40 border border-purple-100 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total {isPurchaseReturn ? 'Debit Notes' : 'Credit Notes'} ({totalItemsCount} {totalItemsCount === 1 ? 'note' : 'notes'})
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  ₹ {totalAmountSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div className="bg-white/90 border border-purple-100 rounded-lg px-3.5 py-2 min-w-[130px]">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    {isPurchaseReturn ? 'Settled / Received' : 'Refunded / Paid'}
                  </div>
                  <div className="text-sm font-bold text-emerald-700 mt-0.5">
                    ₹ {totalReceivedPaidSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div className="bg-white/90 border border-purple-100 rounded-lg px-3.5 py-2 min-w-[130px]">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Balance</div>
                  <div className="text-sm font-bold text-amber-600 mt-0.5">
                    ₹ {totalBalanceSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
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
                placeholder={isPurchaseReturn ? 'Search debit note no, supplier...' : 'Search credit note no, party...'}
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
              <span>Could not load {isPurchaseReturn ? 'purchase returns' : 'sale returns'}: {syncError}</span>
              <button type="button" onClick={() => salesStorage.syncFromBackend(true)} className="font-bold underline cursor-pointer">Retry</button>
            </div>
          )}

          {/* MAIN DATA GRID TABLE */}
          <div className="overflow-x-auto relative">
            <table className="w-full text-left text-xs border-collapse table-fixed">
              <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th
                    style={{ width: `${colWidths.idx}px`, minWidth: `${colWidths.idx}px` }}
                    className="px-2 py-2.5 bg-slate-50 border-r border-b border-slate-200 text-slate-600 font-bold text-[11px] text-center select-none"
                  >
                    #
                  </th>
                  {renderHeaderCell('date', 'Date', colWidths.date)}
                  {renderHeaderCell('refNo', 'Ref No.', colWidths.refNo)}
                  {renderHeaderCell('partyName', 'Party Name', colWidths.partyName)}
                  {renderHeaderCell('categoryName', 'Category Name', colWidths.categoryName)}
                  {renderHeaderCell('type', 'Type', colWidths.type)}
                  {renderHeaderCell('total', 'Total', colWidths.total)}
                  {renderHeaderCell('receivedPaid', 'Received/Paid', colWidths.receivedPaid)}
                  {renderHeaderCell('balance', 'Balance', colWidths.balance)}
                  {renderHeaderCell('status', 'Status', colWidths.status)}
                  {renderHeaderCell('actions', 'Actions', colWidths.actions, false)}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {showSkeleton ? (
                  <TableSkeletonRows columns={11} label="Loading returns" />
                ) : paginatedRecords.length > 0 ? (
                  paginatedRecords.map((row, idx) => {
                    const rowNum = pageSize === 'all' ? idx + 1 : (validPage - 1) * Number(pageSize) + idx + 1;
                    return (
                      <tr
                        key={row.id || idx}
                        onDoubleClick={() => openCreateOrEdit(row)}
                        className="hover:bg-purple-50/50 transition-colors group cursor-pointer"
                        title={`Double-click to view and edit this ${isPurchaseReturn ? 'debit note' : 'credit note'}`}
                      >
                        <td className="px-2 py-2.5 border-r border-slate-100 text-center text-slate-400 font-mono text-[11px]">
                          {rowNum}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                          {row.date}
                        </td>
                        <td
                          onClick={() => openCreateOrEdit(row)}
                          className="px-3 py-2.5 border-r border-slate-100 text-[#753c8d] font-bold font-mono truncate hover:underline cursor-pointer"
                        >
                          {row.refNo}
                        </td>
                        <td title={row.partyName} className="px-3 py-2.5 border-r border-slate-100 text-slate-800 font-bold truncate">
                          {row.partyName}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{row.categoryName}</span>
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
                        <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                          {row.type}
                        </td>
                        <td title={`₹ ${Number(row.total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`} className="px-3 py-2.5 border-r border-slate-100 text-right font-bold text-slate-900 truncate">
                          ₹ {Number(row.total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td title={`₹ ${Number(row.receivedPaid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`} className="px-3 py-2.5 border-r border-slate-100 text-right text-emerald-600 font-semibold truncate">
                          ₹ {Number(row.receivedPaid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td title={`₹ ${Number(row.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`} className="px-3 py-2.5 border-r border-slate-100 text-right text-amber-600 font-bold truncate">
                          ₹ {Number(row.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-100 text-center truncate">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${row.status === 'Paid'
                              ? 'bg-emerald-100 text-emerald-700'
                              : row.status === 'Partial'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-rose-100 text-rose-700'
                              }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                          <CommonTableRowActions
                            row={row}
                            docType={isPurchaseReturn ? 'purchase-return' : 'sale-return'}
                            onPrint={() => handlePrint(row)}
                            onOpenPdf={() => handleOpenPdf(row)}
                            onViewEdit={() => openCreateOrEdit(row)}
                            onDelete={() => {
                              if (window.confirm(`Are you sure you want to delete ${row.refNo}?`)) {
                                const updated = isPurchaseReturn
                                  ? salesStorage.deletePurchaseReturn(row.id)
                                  : salesStorage.deleteSaleReturn(row.id);
                                setRecords(updated);
                              }
                            }}
                          />
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={11} className="py-20 text-center bg-white">
                      <div className="flex flex-col items-center justify-center my-auto space-y-3">
                        <div className="w-20 h-20 rounded-full bg-purple-50 border border-purple-100 flex items-center justify-center">
                          <Undo2 className="w-8 h-8 text-[#753c8d]" />
                        </div>
                        <h3 className="text-xs font-bold text-slate-700 tracking-tight">
                          {isPurchaseReturn ? 'No data is available for Debit Note.' : 'No data is available for Credit Note.'}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          {hasActiveFilters
                            ? 'Try adjusting your filters, date range, or search term.'
                            : 'Please try again after making relevant changes.'}
                        </p>
                        <div className="flex items-center gap-3 pt-1">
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
                            onClick={() => openCreateOrEdit(null)}
                            className="flex items-center gap-1.5 bg-[#753c8d] hover:bg-[#5e2f73] text-white font-bold text-xs px-4 py-2 rounded-full shadow-sm transition cursor-pointer"
                          >
                            <Plus className="w-4 h-4 stroke-[2.5]" />
                            <span>{isPurchaseReturn ? 'Add Debit Note' : 'Add Credit Note'}</span>
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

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
            itemName={isPurchaseReturn ? 'debit notes' : 'credit notes'}
            pageTotalSum={totalAmountSum}
          />
        </div>
      </div>

      <TablePrintOptionsModal
        isOpen={isTablePrintModalOpen}
        onClose={() => setIsTablePrintModalOpen(false)}
        reportTitle={isPurchaseReturn ? 'Debit Notes Report' : 'Credit Notes Report'}
        records={sortedRecords}
        totalAmount={totalAmountSum}
      />
    </div>
  );
}
