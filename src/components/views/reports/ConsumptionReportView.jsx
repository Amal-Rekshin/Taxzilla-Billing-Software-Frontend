import {
  Check,
  Eye,
  Filter,
  RefreshCw,
  Search
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import api from '../../../services/api';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import { fetchAllPages } from '../../../utils/paginationUtils';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';
import { warnUnlessExpected } from '../../../utils/logger';

export default function ConsumptionReportView() {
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
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [selectedItemDetail, setSelectedItemDetail] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [storageTick, setStorageTick] = useState(0);

  // Stored Job Work Outs state (persisted in database, synced in salesStorage)
  const [dbJobWorkOuts, setDbJobWorkOuts] = useState(() => {
    return salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : [];
  });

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

  // Load live consumption data from PostgreSQL database via Spring Boot backend API
  const fetchDbRecords = useCallback(async (showToastNotice = false) => {
    try {
      setIsLoading(true);
      if (api?.jobWorkOut?.list) {
        const list = await fetchAllPages((q) => api.jobWorkOut.list(q));
        if (Array.isArray(list) && list.length > 0) {
          if (salesStorage.setJobWorkOuts) {
            salesStorage.setJobWorkOuts(list);
          }
          setDbJobWorkOuts(list);
          if (showToastNotice) {
            showToast(`Retrieved ${list.length} record(s) from database`);
          }
          return;
        }
      }
      // Fallback to in-memory salesStorage cached items
      const cached = salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : [];
      setDbJobWorkOuts(cached);
      if (showToastNotice) {
        showToast('Synced data from local storage');
      }
    } catch (err) {
      warnUnlessExpected('[ConsumptionReportView] Failed to fetch live data from database:', err);
      const cached = salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : [];
      setDbJobWorkOuts(cached);
      if (showToastNotice) {
        showToast('Synced from local storage');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial load on mount
  useEffect(() => {
    fetchDbRecords();
  }, [fetchDbRecords]);

  // Reactive listener: automatically updates when job work challans / raw materials are added or edited
  useEffect(() => {
    const handleUpdate = () => {
      const latest = salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : [];
      setDbJobWorkOuts(latest);
      setStorageTick((t) => t + 1);
    };

    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener('taxzilla_sales_data_updated', handleUpdate);
    window.addEventListener('taxzilla_items_data_updated', handleUpdate);

    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener('taxzilla_sales_data_updated', handleUpdate);
      window.removeEventListener('taxzilla_items_data_updated', handleUpdate);
    };
  }, []);

  // Transform Job Work Out challans into consumption report rows
  const liveConsumptionData = useMemo(() => {
    const list = Array.isArray(dbJobWorkOuts) && dbJobWorkOuts.length > 0
      ? dbJobWorkOuts
      : (salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : []);

    const records = [];

    list.forEach((jw, jwIdx) => {
      const rawDate = jw.invoiceDate || jw.date || (jw.createdAt ? formatDateDisplay(jw.createdAt) : formatDateDisplay(new Date()));
      const displayDate = formatDateDisplay(rawDate);
      const challanNo = jw.jobNo || `JOB-${String(jw.id || jwIdx + 1).padStart(3, '0')}`;
      const consumer = jw.partyName || jw.billingName || 'Production Unit';
      const usedForDesc = jw.finishedGood
        ? `${jw.finishedGood} (${challanNo})`
        : (jw.description || challanNo || 'Production');

      const rawMaterials = Array.isArray(jw.rawMaterials) ? jw.rawMaterials : [];

      rawMaterials.forEach((rm, rmIdx) => {
        const qty = parseFloat(rm.qty) || 0;
        const price = parseFloat(rm.price) || 0;
        const amount = qty * price;
        const unit = (rm.unit && rm.unit !== 'None') ? rm.unit : 'PCS';

        records.push({
          id: `jw-${jw.id || jwIdx}-${rm.id || rmIdx}`,
          itemName: rm.name || 'Raw Material',
          date: displayDate,
          rawDate: rawDate,
          qtyConsumed: qty,
          unit: unit,
          rate: price,
          amount: amount,
          usedFor: usedForDesc,
          consumedBy: consumer,
          godown: jw.godown || 'Main Godown',
          challanNo: challanNo,
          status: jw.status || 'Consumed',
          isFromDb: true,
        });
      });
    });

    return records;
  }, [dbJobWorkOuts, storageTick]);

  // Active dataset: Live database records
  const activeDataset = liveConsumptionData;

  // Filtering: Date range + Global search + Column filters
  const filteredData = useMemo(() => {
    return activeDataset.filter((row) => {
      // 1. Date range filter
      if (fromDate && toDate) {
        if (!isDateInRange(row.date, fromDate, toDate)) return false;
      }

      // 2. Global search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = row.itemName?.toLowerCase().includes(q);
        const matchDate = row.date?.toLowerCase().includes(q);
        const matchUsed = row.usedFor?.toLowerCase().includes(q);
        const matchBy = row.consumedBy?.toLowerCase().includes(q);
        const matchChallan = row.challanNo?.toLowerCase().includes(q);
        if (!matchName && !matchDate && !matchUsed && !matchBy && !matchChallan) return false;
      }

      // 3. Column filters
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
  }, [activeDataset, fromDate, toDate, searchQuery, colFilters]);

  // Sort hook - Default sorted by date descending
  const { sortConfig, handleSort, sortItems } = useTableSort('date', 'desc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 50,
      itemName: 320,
      date: 180,
      qtyConsumed: 200,
      amount: 180,
      details: 140,
    },
    'consumption_report_col_widths'
  );

  // Totals calculation
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        qty: acc.qty + (Number(r.qtyConsumed) || 0),
        amount: acc.amount + (Number(r.amount) || 0),
      }),
      { qty: 0, amount: 0 }
    );
  }, [sortedData]);

  // Excel / CSV Export
  const handleExportExcel = () => {
    let csv = 'Consumption Report\n';
    csv += `Period: ${period} (${fromDate} To ${toDate})\n`;
    csv += 'Source: Taxzilla Database\n\n';
    csv += '#,ITEM NAME,DATE,QTY CONSUMED,UNIT,RATE (₹),AMOUNT (₹),CONSUMED IN / FINISHED GOOD,CONSUMED BY,GODOWN\n';

    sortedData.forEach((row, idx) => {
      csv += `${idx + 1},"${row.itemName}","${row.date}",${row.qtyConsumed},"${row.unit || 'PCS'}",${row.rate || 0},${row.amount},"${row.usedFor || '-'}","${row.consumedBy || '-'}","${row.godown || '-'}"\n`;
    });

    csv += `\nTotal Qty Consumed: ${totals.qty},Total Amount: ₹ ${totals.amount.toFixed(2)}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Consumption_Report_${fromDate.replace(/\//g, '-')}_to_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Consumption Report to Excel/CSV!');
  };

  // Print Report
  const handlePrint = () => {
    showToast('Preparing Consumption Report for print...');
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
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
        extraActions={
          <button
            type="button"
            onClick={() => fetchDbRecords(true)}
            title="Refresh consumption data from database"
            disabled={isLoading}
            className="text-[11px] text-slate-700 hover:text-slate-900 font-medium flex items-center gap-1 px-2.5 py-1.5 rounded-md hover:bg-slate-100 transition cursor-pointer border border-slate-200 disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin text-blue-600' : 'text-slate-500'}`} />
            <span>{isLoading ? 'Fetching...' : 'Refresh'}</span>
          </button>
        }
      />

      {/* SUB-HEADER: SEARCH BAR & DATA SOURCE INDICATOR */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search consumption..."
            className="w-full pl-8 pr-3 py-1 bg-white border border-slate-300 rounded text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Database indicator tag */}
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            {`Live Database Data (${liveConsumptionData.length} entries)`}
          </span>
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

              {/* ITEM NAME */}
              <th
                style={{
                  width: colWidths.itemName ? `${colWidths.itemName}px` : undefined,
                  minWidth: colWidths.itemName ? `${colWidths.itemName}px` : '200px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('itemName')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>ITEM NAME</span>
                    <TableSortIcon columnKey="itemName" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'itemName' ? null : 'itemName')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${
                      colFilters.itemName ? 'text-blue-600 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'itemName' && (
                  <CommonTableColumnFilter
                    columnKey="itemName"
                    title="Item Name"
                    filterType="text"
                    currentFilter={colFilters.itemName}
                    onApply={(f) => setColFilters({ ...colFilters, itemName: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.itemName;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('itemName', e, 150)} />
              </th>

              {/* DATE */}
              <th
                style={{
                  width: colWidths.date ? `${colWidths.date}px` : undefined,
                  minWidth: colWidths.date ? `${colWidths.date}px` : '140px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('date')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>DATE</span>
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
                    title="Date"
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
                <ResizeHandle onMouseDown={(e) => handleResizeStart('date', e, 120)} />
              </th>

              {/* QTY CONSUMED */}
              <th
                style={{
                  width: colWidths.qtyConsumed ? `${colWidths.qtyConsumed}px` : undefined,
                  minWidth: colWidths.qtyConsumed ? `${colWidths.qtyConsumed}px` : '160px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('qtyConsumed')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>QTY CONSUMED</span>
                    <TableSortIcon columnKey="qtyConsumed" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'qtyConsumed' ? null : 'qtyConsumed')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${
                      colFilters.qtyConsumed ? 'text-blue-600 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'qtyConsumed' && (
                  <CommonTableColumnFilter
                    columnKey="qtyConsumed"
                    title="Qty Consumed"
                    filterType="number"
                    currentFilter={colFilters.qtyConsumed}
                    onApply={(f) => setColFilters({ ...colFilters, qtyConsumed: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.qtyConsumed;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('qtyConsumed', e, 120)} />
              </th>

              {/* AMOUNT */}
              <th
                style={{
                  width: colWidths.amount ? `${colWidths.amount}px` : undefined,
                  minWidth: colWidths.amount ? `${colWidths.amount}px` : '140px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('amount')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>AMOUNT</span>
                    <TableSortIcon columnKey="amount" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'amount' ? null : 'amount')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${
                      colFilters.amount ? 'text-blue-600 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'amount' && (
                  <CommonTableColumnFilter
                    columnKey="amount"
                    title="Amount"
                    filterType="number"
                    currentFilter={colFilters.amount}
                    onApply={(f) => setColFilters({ ...colFilters, amount: f })}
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

              {/* DETAILS */}
              <th
                style={{
                  width: colWidths.details ? `${colWidths.details}px` : undefined,
                  minWidth: colWidths.details ? `${colWidths.details}px` : '100px',
                }}
                className="py-2.5 px-3 text-center relative group"
              >
                <span>DETAILS</span>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('details', e, 90)} />
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length === 0 ? (
              /* EMPTY STATE */
              <tr>
                <td colSpan={6} className="py-24 text-center">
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

                    <p className="text-slate-700 text-xs font-semibold leading-relaxed">
                      No raw material consumption data found.
                    </p>
                    <p className="text-slate-400 text-[11px] mt-1 max-w-xs">
                      Consumption records are generated automatically from Job Work Out challans and manufacturing orders.
                    </p>

                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fetchDbRecords(true)}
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
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    <div className="flex flex-col">
                      <span>{row.itemName}</span>
                      {row.challanNo && (
                        <span className="text-[10px] text-slate-400 font-mono">
                          {`Ref: ${row.challanNo}`}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.date}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-800 font-mono font-medium">
                    {`${row.qtyConsumed} ${row.unit || 'PCS'}`}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-900 font-mono font-bold">
                    {`₹ ${Number(row.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => setSelectedItemDetail(row)}
                      className="text-blue-600 hover:text-blue-800 text-[11px] font-medium hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>View</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER BAR */}
      <div data-report-summary className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-xs font-semibold text-slate-800 select-none">
        <div>
          <span>Total Qty Consumed: </span>
          <span className="font-bold">{totals.qty}</span>
        </div>
        <div>
          <span>Total Amount: </span>
          <span className="font-bold">{`₹ ${totals.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}</span>
        </div>
      </div>

      {/* Consumption Detail Modal */}
      {selectedItemDetail && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Raw Material Consumption Details
            </h3>
            <p className="text-xs text-slate-500 mb-4">{selectedItemDetail.itemName}</p>

            <div className="space-y-2.5 text-xs border-y border-slate-100 py-3 mb-4">
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span className="font-medium text-slate-800">{selectedItemDetail.date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Consumed In / Finished Good:</span>
                <span className="font-semibold text-slate-900">{selectedItemDetail.usedFor || 'Production'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Quantity Consumed:</span>
                <span className="font-bold text-slate-900">{selectedItemDetail.qtyConsumed} {selectedItemDetail.unit}</span>
              </div>
              {selectedItemDetail.rate > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Rate / Unit Cost:</span>
                  <span className="font-medium text-slate-800">₹ {Number(selectedItemDetail.rate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Department / Line / Handled By:</span>
                <span className="font-medium text-slate-800">{selectedItemDetail.consumedBy || 'Main Plant'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Reference / Job Challan:</span>
                <span className="font-mono text-slate-800">{selectedItemDetail.challanNo || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Storage Godown:</span>
                <span className="font-medium text-slate-800">{selectedItemDetail.godown || 'Main Godown'}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 font-bold">
                <span className="text-slate-900">Total Material Cost:</span>
                <span className="text-emerald-700 font-mono text-sm">₹ {Number(selectedItemDetail.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedItemDetail(null)}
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
