import {
  Check,
  Eye,
  FileText,
  Filter,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useReportAccessOverride } from '../../../features/reports/ReportAccessContext';
import { useReportActions } from '../../../features/reports/actions/ReportActionsContext';
import { reportFileBase } from '../../../features/reports/actions/reportDocument';
import { printReport } from '../../../documents/documentService';
import useGodowns from '../../../hooks/useGodowns';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import api from '../../../services/api';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';
import { warnUnlessExpected } from '../../../utils/logger';

function mapStorageTransferToReport(t) {
  const items = Array.isArray(t.items) ? t.items : [];
  const itemsSummary = items.map((i) => i.name || i.itemName).filter(Boolean).join(', ');
  const itemDetails = items.map((i) => ({
    name: i.name || i.itemName || 'Item',
    qty: Number(i.transferQty || i.quantity || 0),
    unit: i.unit || 'PCS',
  }));
  const totalQty = items.reduce((sum, i) => sum + Number(i.transferQty || i.quantity || 0), 0) || Number(t.quantity || 0);

  return {
    id: t.id || t.transferNo || Math.random(),
    date: t.date ? formatDateDisplay(t.date) : formatDateDisplay(new Date()),
    rawDate: t.date,
    fromGodown: t.fromGodown || t.fromGodownName || 'Main Godown',
    toGodown: t.toGodown || t.toGodownName || 'Warehouse',
    itemsSummary: itemsSummary || t.notes || 'Stock items',
    itemDetails: itemDetails,
    noOfItems: items.length || Number(t.totalItems) || 1,
    qtyTransferred: totalQty,
    unit: items[0]?.unit || t.unit || 'PCS',
    challanNo: t.transferNo || (t.id ? `TRF-${String(t.id).slice(-4)}` : 'TRF-001'),
    vehicleNo: t.vehicleNo || 'Internal Transit',
    notes: t.notes || '',
    status: t.status || 'Completed',
    isFromDb: true,
  };
}

/** Print document of one transfer note (the detail popup), from the transfer's own data. */
function transferChallanDocument(transfer, company, foreignFirm) {
  const unit = transfer.unit || 'PCS';
  const items = transfer.itemDetails && transfer.itemDetails.length > 0
    ? transfer.itemDetails.map((it) => [{ text: it.name }, { text: `${it.qty} ${it.unit || unit}`, align: 'right' }])
    : [[{ text: transfer.itemsSummary || 'General Stock' }, { text: `${transfer.qtyTransferred} ${unit}`, align: 'right' }]];
  const number = transfer.challanNo || transfer.id;
  return {
    title: `Stock Transfer Note #${number}`,
    documentKey: 'stock_transfer',
    foreignFirm,
    company: company || {},
    filters: [
      ['Date', transfer.date],
      ['Source godown', transfer.fromGodown],
      ['Destination godown', transfer.toGodown],
      ['Vehicle / Transport', transfer.vehicleNo || 'Internal Transit'],
    ],
    summary: [{ label: 'Total transferred', value: `${transfer.qtyTransferred} ${unit}` }],
    sections: [{
      heading: 'Transferred items',
      columns: [{ label: 'Item Name', align: 'left' }, { label: 'Quantity', align: 'right' }],
      rows: items,
      footRows: [],
    }],
    fileBase: reportFileBase(`Stock Transfer Note ${number}`),
  };
}

export default function StockTransferReportView() {
  const reportAccess = useReportAccessOverride();
  const reportActions = useReportActions();
  const isSharedViewOnly = Boolean(reportAccess?.readOnly);
  const canExport = !isSharedViewOnly || Boolean(reportAccess?.canExport);
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [selectedGodown, setSelectedGodown] = useState('All Godowns');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [selectedTransfer, setSelectedTransfer] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [storageTick, setStorageTick] = useState(0);

  // Stored stock transfer transactions state (synced with itemsStorage and database)
  const [dbTransfers, setDbTransfers] = useState(() => {
    return itemsStorage.getGodownTransfers ? itemsStorage.getGodownTransfers() : [];
  });

  const { godownNames } = useGodowns();
  const godownOptions = useMemo(() => ['All Godowns', ...godownNames], [godownNames]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handlePeriodSelect = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  // Load live stock transfers from PostgreSQL database via Spring Boot backend API
  const fetchDbTransfers = useCallback(async (showToastNotice = false) => {
    try {
      setIsLoading(true);
      if (api?.godowns?.listTransfers) {
        const res = await api.godowns.listTransfers();
        const list = Array.isArray(res) ? res : (res?.content || []);
        if (Array.isArray(list) && list.length > 0) {
          if (itemsStorage.setGodownTransfers) {
            itemsStorage.setGodownTransfers(list);
          }
          setDbTransfers(list);
          if (showToastNotice) {
            showToast(`Retrieved ${list.length} stock transfer(s) from database`);
          }
          return;
        }
      }
      // Fallback to in-memory cached transfers
      const cached = itemsStorage.getGodownTransfers ? itemsStorage.getGodownTransfers() : [];
      setDbTransfers(cached);
      if (showToastNotice) {
        showToast('Synced data from local storage');
      }
    } catch (err) {
      warnUnlessExpected('[StockTransferReportView] Failed to fetch live data from database:', err);
      const cached = itemsStorage.getGodownTransfers ? itemsStorage.getGodownTransfers() : [];
      setDbTransfers(cached);
      if (showToastNotice) {
        showToast('Synced from local storage');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial fetch on mount
  useEffect(() => {
    fetchDbTransfers();
  }, [fetchDbTransfers]);

  // Reactive listener for storage updates
  useEffect(() => {
    const handleUpdate = () => {
      const latest = itemsStorage.getGodownTransfers ? itemsStorage.getGodownTransfers() : [];
      setDbTransfers(latest);
      setStorageTick((t) => t + 1);
    };

    window.addEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    window.addEventListener('taxzilla_items_data_updated', handleUpdate);

    return () => {
      window.removeEventListener(itemsStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener('taxzilla_items_data_updated', handleUpdate);
    };
  }, []);

  // Map database transfers to report view records
  const liveTransfers = useMemo(() => {
    const raw = Array.isArray(dbTransfers) && dbTransfers.length > 0
      ? dbTransfers
      : (itemsStorage.getGodownTransfers ? itemsStorage.getGodownTransfers() : []);
    return raw.map(mapStorageTransferToReport);
  }, [dbTransfers, storageTick]);

  // Active dataset: Live database records
  const activeDataset = liveTransfers;

  // Filtering: Date Range + Godown + Global Search + Column filters
  const filteredData = useMemo(() => {
    return activeDataset.filter((row) => {
      // 1. Date Range Filter
      if (fromDate && toDate) {
        if (!isDateInRange(row.date, fromDate, toDate)) return false;
      }

      // 2. Godown Filter
      if (selectedGodown !== 'All Godowns') {
        if (row.fromGodown !== selectedGodown && row.toGodown !== selectedGodown) {
          return false;
        }
      }

      // 3. Global Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchItems = row.itemsSummary?.toLowerCase().includes(q);
        const matchFrom = row.fromGodown?.toLowerCase().includes(q);
        const matchTo = row.toGodown?.toLowerCase().includes(q);
        const matchChallan = row.challanNo?.toLowerCase().includes(q);
        const matchDate = row.date?.toLowerCase().includes(q);
        const matchVehicle = row.vehicleNo?.toLowerCase().includes(q);
        if (!matchItems && !matchFrom && !matchTo && !matchChallan && !matchDate && !matchVehicle) {
          return false;
        }
      }

      // 4. Column filters
      for (const [key, filterVal] of Object.entries(colFilters)) {
        if (!filterVal || filterVal.type === 'none') continue;
        const val = row[key];
        if (filterVal.type === 'text') {
          const str = String(val ?? '').toLowerCase();
          const target = String(filterVal.value ?? '').toLowerCase();
          if (filterVal.op === 'equals' && str !== target) return false;
          if (filterVal.op === 'contains' && !str.includes(target)) return false;
        }
        if (filterVal.type === 'number') {
          const num = Number(val);
          const target = Number(filterVal.value);
          if (isNaN(num) || isNaN(target)) continue;
          if (filterVal.op === 'equals' && num !== target) return false;
          if (filterVal.op === 'greater' && num <= target) return false;
          if (filterVal.op === 'less' && num >= target) return false;
        }
      }

      return true;
    });
  }, [activeDataset, fromDate, toDate, selectedGodown, searchQuery, colFilters]);

  // Sort hook - Default sorted by date descending
  const { sortConfig, handleSort, sortItems } = useTableSort('date', 'desc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING (No max clamp)
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 50,
      date: 160,
      fromGodown: 200,
      toGodown: 200,
      itemsSummary: 220,
      noOfItems: 140,
      qtyTransferred: 180,
      actions: 110,
    },
    'stock_transfer_report_col_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        noOfItems: acc.noOfItems + (Number(r.noOfItems) || 0),
        qty: acc.qty + (Number(r.qtyTransferred) || 0),
      }),
      { noOfItems: 0, qty: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Stock Transfer Transactions Report\n';
    csv += `Period: ${period} (${fromDate} TO ${toDate}), Godown: ${selectedGodown}\n`;
    csv += 'Source: Taxzilla Database\n\n';
    csv += '#,TRANSACTION DATE,FROM GODOWN,TO GODOWN,ITEMS,NO OF ITEMS,QUANTITY TRANSFERRED,CHALLAN NO,VEHICLE NO\n';

    sortedData.forEach((row, idx) => {
      csv += `${idx + 1},"${row.date}","${row.fromGodown}","${row.toGodown}","${row.itemsSummary}",${row.noOfItems},${row.qtyTransferred},"${row.challanNo || '-'}","${row.vehicleNo || '-'}"\n`;
    });

    csv += `\nTotal Items Transferred: ${totals.noOfItems},Total Quantity Transferred: ${totals.qty}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Stock_Transfer_Report_${fromDate.replace(/\//g, '-')}_to_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Stock Transfer Report to Excel/CSV!');
  };

  // Print Report
  const handlePrint = () => {
    showToast('Preparing Stock Transfer Report for print...');
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden font-sans text-slate-800">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP FILTERS BAR */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodSelect}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        selectedGodown={selectedGodown}
        onGodownChange={setSelectedGodown}
        godownOptions={godownOptions}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
        extraActions={
          <button
            type="button"
            onClick={() => fetchDbTransfers(true)}
            title="Refresh stock transfers from database"
            disabled={isLoading}
            className="text-[11px] text-slate-700 hover:text-slate-900 font-medium flex items-center gap-1 px-2.5 py-1.5 rounded-md hover:bg-slate-100 transition cursor-pointer border border-slate-200 disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin text-blue-600' : 'text-slate-500'}`} />
            <span>{isLoading ? 'Fetching...' : 'Refresh'}</span>
          </button>
        }
      />

      {/* SUB-HEADER: SEARCH BAR & DATABASE STATUS */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search transfers, items, godowns..."
            className="w-full pl-8 pr-3 py-1 bg-white border border-slate-300 rounded text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Database indicator */}
        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            {`Live Database Data (${liveTransfers.length} transfers)`}
          </span>

          {sortedData.length > 0 && (
            <span className="text-slate-600 font-medium">
              {`Showing ${sortedData.length} record(s)`}
            </span>
          )}
        </div>
      </div>

      {/* TABLE CONTAINER WITH UNBOUNDED RESIZING */}
      <div className="flex-1 overflow-auto bg-white relative">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="bg-[#f8fafc] text-slate-700 font-bold sticky top-0 z-20 border-b border-slate-200 select-none">
            <tr>
              {/* # */}
              <th
                style={{
                  width: colWidths.idx ? `${colWidths.idx}px` : undefined,
                  minWidth: colWidths.idx ? `${colWidths.idx}px` : '50px',
                }}
                className="py-2.5 px-3 text-center border-r border-slate-200 text-slate-500 relative group font-semibold"
              >
                <span>#</span>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('idx', e, 40)} />
              </th>

              {/* TRANSACTION DATE */}
              <th
                style={{
                  width: colWidths.date ? `${colWidths.date}px` : undefined,
                  minWidth: colWidths.date ? `${colWidths.date}px` : '150px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('date')}
                    className="flex text-nowrap items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>TRANSACTION DATE</span>
                    <TableSortIcon columnKey="date" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'date' ? null : 'date')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${
                      colFilters.date ? 'text-blue-600 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'date' && (
                  <CommonTableColumnFilter
                    columnKey="date"
                    title="Transaction Date"
                    filterType="text"
                    currentFilter={colFilters.date}
                    onApply={(f) => setColFilters({ ...colFilters, date: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.date;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('date', e, 130)} />
              </th>

              {/* FROM */}
              <th
                style={{
                  width: colWidths.fromGodown ? `${colWidths.fromGodown}px` : undefined,
                  minWidth: colWidths.fromGodown ? `${colWidths.fromGodown}px` : '160px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('fromGodown')}
                    className="flex items-center gap-1.5 text-nowrap cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>FROM</span>
                    <TableSortIcon columnKey="fromGodown" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'fromGodown' ? null : 'fromGodown')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${
                      colFilters.fromGodown ? 'text-blue-600 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'fromGodown' && (
                  <CommonTableColumnFilter
                    columnKey="fromGodown"
                    title="From Godown"
                    filterType="text"
                    currentFilter={colFilters.fromGodown}
                    onApply={(f) => setColFilters({ ...colFilters, fromGodown: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.fromGodown;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('fromGodown', e, 140)} />
              </th>

              {/* TO */}
              <th
                style={{
                  width: colWidths.toGodown ? `${colWidths.toGodown}px` : undefined,
                  minWidth: colWidths.toGodown ? `${colWidths.toGodown}px` : '160px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('toGodown')}
                    className="flex text-nowrap items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>TO</span>
                    <TableSortIcon columnKey="toGodown" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'toGodown' ? null : 'toGodown')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${
                      colFilters.toGodown ? 'text-blue-600 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'toGodown' && (
                  <CommonTableColumnFilter
                    columnKey="toGodown"
                    title="To Godown"
                    filterType="text"
                    currentFilter={colFilters.toGodown}
                    onApply={(f) => setColFilters({ ...colFilters, toGodown: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.toGodown;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('toGodown', e, 140)} />
              </th>

              {/* ITEMS */}
              <th
                style={{
                  width: colWidths.itemsSummary ? `${colWidths.itemsSummary}px` : undefined,
                  minWidth: colWidths.itemsSummary ? `${colWidths.itemsSummary}px` : '180px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('itemsSummary')}
                    className="flex items-center text-nowrap gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>ITEMS</span>
                    <TableSortIcon columnKey="itemsSummary" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'itemsSummary' ? null : 'itemsSummary')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${
                      colFilters.itemsSummary ? 'text-blue-600 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'itemsSummary' && (
                  <CommonTableColumnFilter
                    columnKey="itemsSummary"
                    title="Items"
                    filterType="text"
                    currentFilter={colFilters.itemsSummary}
                    onApply={(f) => setColFilters({ ...colFilters, itemsSummary: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.itemsSummary;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('itemsSummary', e, 150)} />
              </th>

              {/* NO OF ITEMS */}
              <th
                style={{
                  width: colWidths.noOfItems ? `${colWidths.noOfItems}px` : undefined,
                  minWidth: colWidths.noOfItems ? `${colWidths.noOfItems}px` : '120px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('noOfItems')}
                    className="flex text-nowrap items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>NO OF ITEMS</span>
                    <TableSortIcon columnKey="noOfItems" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'noOfItems' ? null : 'noOfItems')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${
                      colFilters.noOfItems ? 'text-blue-600 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'noOfItems' && (
                  <CommonTableColumnFilter
                    columnKey="noOfItems"
                    title="No of Items"
                    filterType="number"
                    currentFilter={colFilters.noOfItems}
                    onApply={(f) => setColFilters({ ...colFilters, noOfItems: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.noOfItems;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('noOfItems', e, 100)} />
              </th>

              {/* QUANTITY TRANSFERRED */}
              <th
                style={{
                  width: colWidths.qtyTransferred ? `${colWidths.qtyTransferred}px` : undefined,
                  minWidth: colWidths.qtyTransferred ? `${colWidths.qtyTransferred}px` : '160px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('qtyTransferred')}
                    className="flex text-nowrap items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>QUANTITY TRANSFERRED</span>
                    <TableSortIcon columnKey="qtyTransferred" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'qtyTransferred' ? null : 'qtyTransferred')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${
                      colFilters.qtyTransferred ? 'text-blue-600 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'qtyTransferred' && (
                  <CommonTableColumnFilter
                    columnKey="qtyTransferred"
                    title="Quantity Transferred"
                    filterType="number"
                    currentFilter={colFilters.qtyTransferred}
                    onApply={(f) => setColFilters({ ...colFilters, qtyTransferred: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.qtyTransferred;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('qtyTransferred', e, 130)} />
              </th>

              {/* ACTIONS */}
              <th
                style={{
                  width: colWidths.actions ? `${colWidths.actions}px` : undefined,
                  minWidth: colWidths.actions ? `${colWidths.actions}px` : '90px',
                }}
                className="py-2.5 text-nowrap px-3 text-center relative group"
              >
                <span>ACTIONS</span>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('actions', e, 80)} />
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length === 0 ? (
              /* EMPTY STATE */
              <tr>
                <td colSpan={8} className="py-24 text-center">
                  <div className="flex flex-col items-center justify-center max-w-md mx-auto text-center px-4">
                    {/* SVG Illustration */}
                    <div className="relative mb-5 w-24 h-24 flex items-center justify-center">
                      <div className="w-16 h-20 bg-slate-50 border-2 border-slate-200 rounded-sm shadow-xs -rotate-6 absolute left-2 top-1" />
                      <div className="w-16 h-20 bg-white border-2 border-slate-300 rounded-sm shadow-sm rotate-3 absolute right-2 top-2 flex flex-col p-2 space-y-1.5">
                        <div className="w-full h-1 bg-slate-200 rounded" />
                        <div className="w-3/4 h-1 bg-slate-200 rounded" />
                        <div className="w-1/2 h-1 bg-blue-500 rounded mt-2" />
                      </div>
                    </div>

                    <p className="text-slate-800 text-sm font-bold leading-relaxed">
                      No Stock Transfer Transactions Found.
                    </p>
                    <p className="text-slate-400 text-xs mt-1 max-w-xs">
                      Inter-godown stock transfers are recorded through Godown Management when moving inventory between warehouses.
                    </p>

                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fetchDbTransfers(true)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-xs font-medium transition cursor-pointer"
                      >
                        Refresh from DB
                      </button>
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 font-mono text-slate-600">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-700">
                    <div className="flex flex-col">
                      <span>{row.date}</span>
                      {row.challanNo && (
                        <span className="text-[10px] text-slate-400 font-mono">
                          {`Ref: ${row.challanNo}`}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-800">
                    {row.fromGodown}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-800">
                    {row.toGodown}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-700">
                    {row.itemsSummary}
                  </td>
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 font-mono font-medium text-slate-800">
                    {row.noOfItems}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono font-bold text-slate-900">
                    {`${row.qtyTransferred} ${row.unit || 'PCS'}`}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTransfer(row)}
                        title="View Transfer Details"
                        className="p-1 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER BAR WITH TOTALS */}
      <div data-report-summary className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-xs font-semibold text-slate-800 select-none">
        <div>
          <span>Total Items Transferred: </span>
          <span className="font-bold">{totals.noOfItems}</span>
        </div>
        <div>
          <span>Total Quantity Transferred: </span>
          <span className="font-bold">{totals.qty}</span>
        </div>
      </div>

      {/* Detail Modal */}
      {selectedTransfer && (
        <div data-print-exclude className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>{`Stock Transfer Note #${selectedTransfer.challanNo || selectedTransfer.id}`}</span>
              </h3>
              <span className="text-xs text-slate-500">{selectedTransfer.date}</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-lg mb-4 border border-slate-100">
              <div>
                <span className="text-slate-400 text-[11px] block">Source Godown:</span>
                <span className="font-semibold text-slate-800">{selectedTransfer.fromGodown}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Destination Godown:</span>
                <span className="font-semibold text-slate-800">{selectedTransfer.toGodown}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Vehicle / Transport:</span>
                <span className="font-mono text-slate-700">{selectedTransfer.vehicleNo || 'Internal Transit'}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Total Transferred:</span>
                <span className="font-bold text-slate-900">{`${selectedTransfer.qtyTransferred} ${selectedTransfer.unit || 'PCS'}`}</span>
              </div>
            </div>

            <h4 className="text-xs font-bold text-slate-700 mb-2">Transferred Items List:</h4>
            <div className="border border-slate-200 rounded-lg overflow-hidden mb-5">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="py-2 px-3 text-left">Item Name</th>
                    <th className="py-2 px-3 text-right">Quantity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedTransfer.itemDetails && selectedTransfer.itemDetails.length > 0 ? (
                    selectedTransfer.itemDetails.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 text-slate-800">{it.name}</td>
                        <td className="py-2 px-3 text-right font-mono font-medium text-slate-900">{`${it.qty} ${it.unit || 'PCS'}`}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="py-2 px-3 text-slate-800">{selectedTransfer.itemsSummary || 'General Stock'}</td>
                      <td className="py-2 px-3 text-right font-mono font-medium text-slate-900">{`${selectedTransfer.qtyTransferred} ${selectedTransfer.unit || 'PCS'}`}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              {canExport && (
                <button
                  type="button"
                  onClick={() => {
                    reportAccess?.onEvent?.('REPORT_PRINTED', 'print');
                    printReport(transferChallanDocument(selectedTransfer, reportActions?.company, isSharedViewOnly)).catch((err) =>
                      showToast(`The challan could not be printed: ${err?.message || 'unknown error'}`)
                    );
                  }}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium transition cursor-pointer"
                >
                  Print Challan
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedTransfer(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium transition cursor-pointer"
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
