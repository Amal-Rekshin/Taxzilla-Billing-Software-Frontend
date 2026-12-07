import {
  ArrowDown,
  ArrowUp,
  FileSpreadsheet,
  Filter,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  Sparkles,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { openDocumentPdf, printDocument } from '../../../documents/documentService';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';


export default function PurchaseOrderView({ onNavigateToCreatePO, onNavigateToCreatePurchase }) {
  const handleCreate = () => {
    if (onNavigateToCreatePO) {
      onNavigateToCreatePO();
    } else {
      window.dispatchEvent(
        new CustomEvent('taxzilla_navigate', { detail: { route: 'create-purchase-order' } })
      );
    }
  };

  const openHandleViewEditInActiveFirm = (row) => {
    const poNum = row.poNo || row.orderNo || row.docNo || '';
    const pName = row.partyName || row.party || '';
    const editPayload = {
      ...row,
      id: row.id,
      docNo: poNum,
      poNo: poNum,
      orderNo: poNum,
      party: pName,
      partyName: pName,
      total: row.total,
      date: row.date,
      dueDate: row.dueDate,
      stateOfSupply: row.stateOfSupply,
      selectedGodown: row.selectedGodown || row.godown,
      categoryName: row.categoryName || row.category,
      rows: row.rows || row.items || [],
      items: row.rows || row.items || [],
      terms: row.terms,
      description: row.description || row.notes,
    };
    if (onNavigateToCreatePO) {
      onNavigateToCreatePO(editPayload);
    } else {
      window.dispatchEvent(
        new CustomEvent('taxzilla_navigate', {
          detail: { route: 'create-purchase-order', data: editPayload },
        })
      );
    }
  };

  const handleConvertToBill = (row) => {
    const poNum = row.poNo || row.orderNo || row.docNo || '';
    const pName = row.partyName || row.party || '';
    const conversionData = {
      partyName: pName,
      party: pName,
      poNo: poNum,
      total: row.total,
      date: row.date,
      sourceDocType: 'purchase-order',
      sourceDocId: row.id,
      rows: row.rows || row.items || [],
      items: row.rows || row.items || [],
      isFromPO: true,
      isConversion: true,
    };
    if (onNavigateToCreatePurchase) {
      onNavigateToCreatePurchase(conversionData);
    } else {
      window.dispatchEvent(
        new CustomEvent('taxzilla_navigate', {
          detail: { route: 'create-purchase', data: conversionData },
        })
      );
    }
  };

  // Loads on open, follows every update (incl. the consolidated sync / firm switch) and refreshes on tab return.
  // Firm filter: the active firm (default) reads salesStorage; All Firms / another firm loads that scope from the server.
  const [records, setRecords, isLoadingRecords, syncError, firmFilter] = useFirmScopedCollection(
    () => salesStorage.getPurchaseOrders(),
    [salesStorage.KEYS.PURCHASE_ORDERS],
    null,
    'purchase',
  );
  // Rows of another firm (All Firms / other-firm view) open only after switching the active firm to it.
  const { guard: guardFirm, dialog: firmSwitchDialog } = useOtherFirmGuard();
  const handleViewEdit = (row = null) => guardFirm(row, () => openHandleViewEditInActiveFirm(row));
  // Skeleton rows until the first backend response arrives (cached rows show at once instead).
  const showSkeleton = isLoadingRecords && records.length === 0;

  const [searchTerm, setSearchTerm] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('All Suppliers');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [isTablePrintModalOpen, setIsTablePrintModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const initialPresets = useMemo(() => getLiveDatePresets(), []);
  const [periodFilter, setPeriodFilter] = useState('This Month');
  const [startDate, setStartDate] = useState(initialPresets['This Month'].start);
  const [endDate, setEndDate] = useState(initialPresets['This Month'].end);
  const [dateRangeStr, setDateRangeStr] = useState(initialPresets['This Month'].range);

  const [colFilters, setColFilters] = useState({});
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [filterText, setFilterText] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  const [colWidths, setColWidths] = useState({
    idx: 45,
    date: 110,
    poNo: 120,
    partyName: 200,
    categoryName: 140,
    type: 120,
    total: 120,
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
    periodFilter !== 'All Purchase Orders' ||
    supplierFilter !== 'All Suppliers' ||
    statusFilter !== 'All Status' ||
    Object.keys(colFilters).length > 0;

  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const handleClearFilters = () => {
    setSearchTerm('');
    setPeriodFilter('All Purchase Orders');
    setStartDate(null);
    setEndDate(null);
    setDateRangeStr('All Dates');
    setSupplierFilter('All Suppliers');
    setStatusFilter('All Status');
    setColFilters({});
    setCurrentPage(1);
  };

  const filteredRecords = useMemo(() => {
    return activeRecords.filter((rec) => {
      if (!rec) return false;
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        const pName = String(rec.partyName || rec.party || '').toLowerCase();
        const poNum = String(rec.poNo || rec.orderNo || rec.docNo || '').toLowerCase();
        const cName = String(rec.categoryName || rec.category || '').toLowerCase();
        const statusStr = String(rec.status || '').toLowerCase();
        const fName = String(rec.firmName || rec.businessName || '').toLowerCase();
        const matchGlobal =
          pName.includes(query) ||
          poNum.includes(query) ||
          cName.includes(query) ||
          fName.includes(query) ||
          statusStr.includes(query);
        if (!matchGlobal) return false;
      }

      // Real Date Range Filter
      if (rec.date && (startDate || endDate) && periodFilter !== 'All Purchase Orders') {
        if (!isDateInRange(rec.date, startDate, endDate)) {
          return false;
        }
      }

      if (supplierFilter !== 'All Suppliers') {
        const pName = String(rec.partyName || rec.party || '').trim();
        if (pName !== supplierFilter) return false;
      }

      if (statusFilter !== 'All Status') {
        const st = String(rec.status || 'Open').trim();
        if (st.toLowerCase() !== statusFilter.toLowerCase()) return false;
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
  }, [activeRecords, searchTerm, supplierFilter, statusFilter, colFilters, startDate, endDate, periodFilter]);

  const sortedRecords = useMemo(() => {
    return sortSalesRecords(filteredRecords, sortConfig);
  }, [filteredRecords, sortConfig]);

  const totalPOSum = sortedRecords.reduce((sum, r) => sum + Number(r.total || 0), 0);
  const openOrdersCount = sortedRecords.filter((r) => (r.status || 'Open') === 'Open').length;
  const convertedOrdersCount = sortedRecords.filter((r) => r.status === 'Converted').length;

  const totalItemsCount = sortedRecords.length;
  const sizeNum = pageSize === 'all' ? (totalItemsCount || 1) : Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItemsCount / sizeNum));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);
  const startRow = (validPage - 1) * sizeNum;
  const endRow = Math.min(startRow + sizeNum, totalItemsCount);
  const pagedRecords = totalItemsCount > 0 ? sortedRecords.slice(startRow, endRow) : [];

  const handleOpenPdf = (row) => openDocumentPdf(row, 'purchase-order');

  const handleExportCSV = () => {
    const headers = ['#', 'DATE', 'PO NO.', 'PARTY NAME', 'CATEGORY NAME', 'TYPE', 'TOTAL', 'STATUS'];
    const rows = sortedRecords.map((r, i) => [
      i + 1,
      r.date,
      r.poNo,
      `"${r.partyName}"`,
      r.categoryName,
      r.type,
      r.total,
      r.status,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'Purchase_Orders_Report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = (row) => printDocument(row, 'purchase-order');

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
                  filterType={colKey === 'date' ? 'date' : colKey === 'type' ? 'multiselect' : ['total', 'amount', 'balance'].includes(colKey) ? 'number' : 'text'}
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
        onNavigateToPurchase={handleCreate}
      />

      {/* 2. SCROLLABLE CONTENT SHELL MATCHING SALES DESIGN */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        <PageSectionHeader
          icon={ShoppingCart}
          title="Purchase Orders"
          description="Place orders with suppliers and convert them into purchase bills when goods arrive."
          actions={(
            <button
              type="button"
              onClick={handleCreate}
              className="bg-[#753c8d] hover:bg-[#5e2f73] text-white text-xs font-bold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add Purchase Order</span>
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
                allPeriodLabel="All Purchase Orders"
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
                aria-label="Filter by order status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 font-semibold text-xs outline-none focus:border-[#753c8d] cursor-pointer shadow-2xs"
              >
                <option value="All Status">All Order Status</option>
                <option value="Open">Open</option>
                <option value="Converted">Converted</option>
                <option value="Cancelled">Cancelled</option>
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
          {/* KPI SUMMARY STRIP MATCHING SALE ORDER VIEW */}
          <div className="p-4 pb-2">
            <div className="bg-purple-50/40 border border-purple-100 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Purchase Orders ({totalItemsCount} {totalItemsCount === 1 ? 'order' : 'orders'})
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  ₹ {totalPOSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div className="bg-white/90 border border-purple-100 rounded-lg px-3.5 py-2 min-w-[120px]">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Open Orders</div>
                  <div className="text-sm font-bold text-[#753c8d] mt-0.5">{openOrdersCount}</div>
                </div>
                <div className="bg-white/90 border border-purple-100 rounded-lg px-3.5 py-2 min-w-[120px]">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Converted to Bill</div>
                  <div className="text-sm font-bold text-emerald-700 mt-0.5">{convertedOrdersCount}</div>
                </div>
              </div>
            </div>
          </div>

          {/* TABLE SEARCH & ACTION BAR */}
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search PO no, supplier, category..."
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
              <span>Could not load purchase orders: {syncError}</span>
              <button type="button" onClick={() => salesStorage.syncFromBackend(true)} className="font-bold underline cursor-pointer">Retry</button>
            </div>
          )}

          {(!records || records.length === 0) && !showSkeleton ? (
            <div className="flex flex-col items-center justify-center p-12 text-center my-auto min-h-[360px] space-y-4">
              <div className="relative w-44 h-32 flex items-center justify-center">
                <div className="w-36 h-36 bg-purple-100/70 rounded-full absolute -top-2" />
                <div className="relative z-10 flex items-center gap-2">
                  <div className="w-16 h-14 bg-[#753c8d] rounded-lg shadow-md flex items-center justify-center text-white">
                    <ShoppingCart className="w-8 h-8" />
                  </div>
                  <div className="w-10 h-16 bg-white border-2 border-purple-200 rounded p-1 space-y-1 shadow-sm">
                    <div className="w-full h-1 bg-purple-300 rounded" />
                    <div className="w-3/4 h-1 bg-purple-200 rounded" />
                    <div className="w-full h-1 bg-purple-200 rounded" />
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-500 font-medium max-w-sm">
                Make &amp; share purchase orders with your suppliers &amp; convert them to purchase bill instantly.
              </p>

              <button
                type="button"
                onClick={handleCreate}
                className="bg-[#753c8d] hover:bg-[#5e2f73] text-white font-bold text-xs px-6 py-2.5 rounded-full shadow-md transition cursor-pointer"
              >
                Add Your First Purchase Order
              </button>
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
                    {renderHeaderCell('poNo', 'PO NO.', colWidths.poNo)}
                    {renderHeaderCell('partyName', 'Party Name', colWidths.partyName)}
                    {renderHeaderCell('categoryName', 'Category Name', colWidths.categoryName)}
                    {renderHeaderCell('type', 'Type', colWidths.type)}
                    {renderHeaderCell('total', 'Total Amount', colWidths.total)}
                    {renderHeaderCell('status', 'Status', colWidths.status)}
                    {renderHeaderCell('actions', 'Actions', colWidths.actions, false)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {showSkeleton ? (
                    <TableSkeletonRows columns={9} label="Loading purchase orders" />
                  ) : pagedRecords.length > 0 ? (
                    pagedRecords.map((row, idx) => (
                      <tr
                        key={row.id || idx}
                        onDoubleClick={() => handleViewEdit(row)}
                        className="hover:bg-purple-50/50 transition-colors group cursor-pointer select-none"
                        title="Double-click to view and edit this purchase order"
                      >
                        <td className="px-2 py-2.5 border-r border-slate-100 text-center text-slate-400 font-mono text-[11px]">
                          {startRow + idx + 1}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                          {row.date || '—'}
                        </td>
                        <td
                          onClick={() => handleViewEdit(row)}
                          className="px-3 py-2.5 border-r border-slate-100 text-[#753c8d] font-bold font-mono truncate hover:underline cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{row.poNo || row.orderNo || row.docNo || '—'}</span>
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
                          {row.partyName || row.party || '—'}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                          {row.categoryName || row.category || 'Purchase Order'}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                          {row.type || 'Purchase Order'}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-100 text-right font-bold text-slate-900 truncate">
                          ₹ {Number(row.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-100 text-center truncate">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              row.status === 'Converted'
                                ? 'bg-emerald-100 text-emerald-700'
                                : row.status === 'Cancelled'
                                ? 'bg-slate-200 text-slate-600'
                                : 'bg-purple-100 text-[#753c8d]'
                            }`}
                          >
                            {row.status || 'Open'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center" onDoubleClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleConvertToBill(row)}
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                row.status === 'Converted'
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'bg-purple-50 hover:bg-purple-100 text-[#753c8d] border border-purple-200'
                              }`}
                              title={row.status === 'Converted' ? 'Already converted' : 'Convert to Purchase Bill'}
                            >
                              <Sparkles className="w-3 h-3 text-[#753c8d]" />
                              <span>{row.status === 'Converted' ? 'Converted' : 'Convert'}</span>
                            </button>
                            <CommonTableRowActions
                              row={row}
                              docType="purchase-order"
                              onConvertToBill={() => handleConvertToBill(row)}
                              onPrint={() => handlePrint(row)}
                              onOpenPdf={() => handleOpenPdf(row)}
                              onViewEdit={() => handleViewEdit(row)}
                              onDelete={() => {
                                if (window.confirm(`Delete Purchase Order ${row.poNo}?`)) {
                                  salesStorage.deletePurchaseOrder(row.id);
                                }
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9} className="py-16 text-center bg-white">
                        <div className="flex flex-col items-center justify-center space-y-2.5">
                          <h3 className="text-sm font-bold text-slate-700">No matching purchase orders found</h3>
                          <p className="text-xs text-slate-400">
                            Try adjusting your filters, date range, or search term.
                          </p>
                          <button
                            type="button"
                            onClick={handleClearFilters}
                            className="text-xs text-[#753c8d] hover:underline font-semibold cursor-pointer"
                          >
                            Reset All Filters
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {records && records.length > 0 && (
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
              itemName="orders"
              isLoading={isLoadingRecords}
            />
          )}
        </div>
      </div>

      <TablePrintOptionsModal
        isOpen={isTablePrintModalOpen}
        onClose={() => setIsTablePrintModalOpen(false)}
        reportTitle="Purchase Orders Report"
        records={sortedRecords}
        totalAmount={totalPOSum}
      />

      {toastMessage &&
        createPortal(
          <div className="fixed bottom-6 right-6 z-999999 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
            <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping" />
            <span>{toastMessage}</span>
          </div>,
          document.body
        )}
    </div>
  );
}
