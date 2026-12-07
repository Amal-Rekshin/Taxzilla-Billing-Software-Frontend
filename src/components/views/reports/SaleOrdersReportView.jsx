import {
  Check,
  Filter
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import useGodowns from '../../../hooks/useGodowns';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import salesStorage from '../../../utils/salesStorage';
import { ReportSubtitleFilters, ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function SaleOrdersReportView() {
  const { godownNames } = useGodowns();
  const godownOptions = useMemo(() => ['All Godown', ...godownNames], [godownNames]);

  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [partyFilter, setPartyFilter] = useState('');

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };
  const [orderType, setOrderType] = useState('SALE ORDER');
  const [orderStatus, setOrderStatus] = useState('All Orders');
  const [godown, setGodown] = useState('All Godown');

  const [isTypeOpen, setIsTypeOpen] = useState(false);
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [isGodownOpen, setIsGodownOpen] = useState(false);

  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);

  const mapOrder = (o) => {
    const total = Number(o?.total ?? o?.totalAmount ?? 0) || 0;
    const advance = Number(o?.advance ?? o?.advanceAmount ?? 0) || 0;
    const balance = Number(o?.balance ?? (total - advance)) || 0;
    return {
      ...o,
      name: o?.partyName || o?.customerName || o?.billingName || o?.party || 'Cash Sale',
      type: o?.type || 'Sale Order',
      items: o?.items || o?.rows || [],
      godown: o?.godown || 'Main Godown',
      dueDate: o?.dueDate || o?.date || '',
      status: o?.status || 'Open',
      total,
      advance,
      balance,
    };
  };

  const [ordersData, setOrdersData] = useState(() => {
    return (salesStorage.getSaleOrders ? salesStorage.getSaleOrders() : []).map(mapOrder);
  });

  const availableParties = useMemo(() => {
    const set = new Set();
    ordersData.forEach((ord) => {
      const p = ord.partyName || ord.party;
      if (p) set.add(p);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [ordersData]);

  useEffect(() => {
    const handleUpdate = () => {
      setOrdersData(salesStorage.getSaleOrders().map(mapOrder));
    };
    window.addEventListener('taxzilla_sales_data_updated', handleUpdate);
    return () => window.removeEventListener('taxzilla_sales_data_updated', handleUpdate);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleRefresh = async () => {
    await salesStorage.syncFromBackend();
    setOrdersData(salesStorage.getSaleOrders().map(mapOrder));
    showToast('Orders refreshed from backend');
  };

  // Columns defined 
  const columns = useMemo(
    () => [
      { id: 'date', label: 'DATE', minWidth: 90, defaultWidth: 100 },
      { id: 'orderNo', label: 'Order No.', minWidth: 100, defaultWidth: 110 },
      { id: 'name', label: 'NAME', minWidth: 180, defaultWidth: 220 },
      { id: 'dueDate', label: 'Due Date', minWidth: 95, defaultWidth: 105 },
      { id: 'status', label: 'Status', minWidth: 90, defaultWidth: 100, align: 'center' },
      { id: 'type', label: 'TYPE', minWidth: 100, defaultWidth: 110 },
      { id: 'total', label: 'TOTAL', minWidth: 110, defaultWidth: 120, align: 'right' },
      { id: 'advance', label: 'ADVANCE', minWidth: 100, defaultWidth: 110, align: 'right' },
      { id: 'balance', label: 'BALANCE', minWidth: 100, defaultWidth: 110, align: 'right' },
    ],
    []
  );

  // Column Resizing Hook - UNBOUNDED RESIZING
  const initialColWidths = {
    date: 100,
    orderNo: 110,
    name: 220,
    dueDate: 105,
    status: 100,
    type: 110,
    total: 120,
    advance: 110,
    balance: 110,
  };
  const { colWidths, handleResizeStart } = useTableResize(initialColWidths, 'sale_orders_report_widths');

  // Filtering
  const filteredData = useMemo(() => {
    return ordersData.filter((item) => {
      // Date range filter
      if (fromDate && toDate && !isDateInRange(item.date || item.dueDate || item.createdAt, fromDate, toDate)) {
        return false;
      }

      // Party filter input
      if (partyFilter.trim()) {
        const q = partyFilter.toLowerCase();
        if (!item.name.toLowerCase().includes(q)) return false;
      }

      // Order type dropdown
      if (orderType !== 'All Orders' && orderType !== 'SALE ORDER') {
        if (item.type.toLowerCase() !== orderType.toLowerCase()) return false;
      }

      // Order status dropdown
      if (orderStatus !== 'All Orders') {
        if (item.status.toLowerCase() !== orderStatus.toLowerCase()) return false;
      }

      // Godown dropdown
      if (godown !== 'All Godown') {
        if (item.godown && item.godown !== godown) return false;
      }

      // Multi-column filter popovers
      for (const [colId, selectedValues] of Object.entries(colFilters)) {
        if (!selectedValues || selectedValues.length === 0) continue;
        const val = String(item[colId] ?? '');
        if (!selectedValues.includes(val)) return false;
      }

      return true;
    });
  }, [ordersData, partyFilter, orderType, orderStatus, godown, colFilters, fromDate, toDate]);

  // Column Sorting Hook (3-way sorting)
  const { sortConfig, handleSort, sortItems } = useTableSort('date', 'desc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Summary Totals
  const totalAmount = useMemo(() => {
    return sortedData.reduce((sum, r) => sum + (Number(r.total) || 0), 0);
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    if (ordersData.length === 0) {
      showToast('No orders to export.');
      return;
    }
    const headers = ['Date', 'Order No', 'Name', 'Due Date', 'Status', 'Type', 'Total (₹)', 'Advance (₹)', 'Balance (₹)'];
    const rows = sortedData.map((r) => [
      r.date || '',
      r.orderNo || '',
      r.name || '',
      r.dueDate || '',
      r.status || '',
      r.type || '',
      (Number(r.total) || 0).toFixed(2),
      (Number(r.advance) || 0).toFixed(2),
      (Number(r.balance) || 0).toFixed(2),
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((row) => row.map((cell) => `"${cell}"`).join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Sale_Orders_${fromDate.replace(/\//g, '-')}_to_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Sale orders exported to CSV!');
  };

  // Print Report
  const handlePrint = () => {
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden font-sans select-none relative">
      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. TOP FILTERS BAR */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        onRefresh={handleRefresh}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* 2. SUB-BAR: FILTERS ROW */}
      <ReportSubtitleFilters
        partyFilter={partyFilter}
        onPartyFilterChange={setPartyFilter}
        partyOptions={availableParties}
        selectedGodown={godown}
        onGodownChange={setGodown}
        godownOptions={godownOptions}
        customFilters={[
          {
            value: orderType,
            onChange: setOrderType,
            options: ['SALE ORDER', 'Estimate/Quotation', 'Proforma Invoice', 'All Types'],
            title: 'Order Type',
          },
          {
            value: orderStatus,
            onChange: setOrderStatus,
            options: ['All Orders', 'Open', 'Completed', 'Pending', 'Closed'],
            title: 'Order Status',
          },
        ]}
        hasActiveFilters={Boolean(
          partyFilter.trim() ||
          orderType !== 'SALE ORDER' ||
          orderStatus !== 'All Orders' ||
          godown !== 'All Godown'
        )}
        onResetFilters={() => {
          setPartyFilter('');
          setOrderType('SALE ORDER');
          setOrderStatus('All Orders');
          setGodown('All Godown');
        }}
        showingCount={sortedData.length}
        totalCount={ordersData.length}
        countLabel="orders"
      />

      {/* 3. TABLE SECTION  */}
      <div className="flex-1 overflow-auto relative">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="bg-[#f8fafc] text-slate-600 font-bold border-b border-slate-200 uppercase select-none sticky top-0 z-10 shadow-2xs">
            <tr>
              {columns.map((col) => {
                const width = colWidths[col.id] || col.defaultWidth;
                return (
                  <th
                    key={col.id}
                    style={{ width: `${width}px`, minWidth: `${col.minWidth}px` }}
                    className={`py-2.5 px-3 border-r border-slate-200 relative group font-semibold text-slate-700 ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-1.5 cursor-pointer ${
                        col.align === 'right'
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
                          className="text-slate-400 w-3  h-3 group-hover:text-slate-600"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveFilterCol(activeFilterCol === col.id ? null : col.id);
                          }}
                          className={`p-0.5 rounded hover:bg-slate-200  transition ${
                            colFilters[col.id]?.length ? 'text-blue-600 font-bold' : 'text-slate-400'
                          }`}
                          title={`Filter ${col.label}`}
                        >
                          <Filter className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Filter Popover */}
                    {activeFilterCol === col.id && (
                      <div className="absolute left-0  top-full mt-1 z-30 font-normal">
                        <CommonTableColumnFilter
                          columnId={col.id}
                          columnLabel={col.label}
                          dataset={ordersData}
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
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-800">
            {sortedData.length > 0 ? (
              sortedData.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => setSelectedOrder(row)}
                  className="hover:bg-blue-50/40 transition-colors cursor-pointer group"
                >
                  <td className="py-2.5 px-3 border-r border-slate-100 whitespace-nowrap text-slate-700">
                    {row.date}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono font-medium text-blue-600">
                    {row.orderNo}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.name}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.dueDate}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                        row.status === 'Completed' || row.status === 'Closed'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : row.status === 'Open'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.type}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-right font-mono font-medium text-slate-900">
                    ₹ {(Number(row.total) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-right font-mono text-emerald-600 font-medium">
                    ₹ {(Number(row.advance) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-right font-mono font-semibold text-rose-600">
                    ₹ {(Number(row.balance) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))
            ) : (
              /* Empty Table rows  */
              <tr>
                <td colSpan={columns.length} className="py-24 text-center text-slate-400 font-medium">
                  No sale orders found in selected period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 4. FOOTER: Total Amount: ₹ 0.00 */}
      <div className="px-6 py-3 bg-[#f8fafc] border-t border-slate-200 flex items-center justify-between text-xs select-none shrink-0">
        <div className="text-slate-500 font-medium">
          {sortedData.length > 0 ? (
            <span>
              Total Orders: <strong className="text-slate-800">{sortedData.length}</strong>
            </span>
          ) : null}
        </div>
        <div className="text-right">
          <span className="text-slate-700 font-medium mr-2">Total Amount:</span>
          <span className="font-mono font-bold text-slate-900 text-sm">
            ₹ {(Number(totalAmount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>

      {/* DETAIL MODAL */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">{selectedOrder.orderNo} - {selectedOrder.name}</h3>
                <p className="text-[11px] text-slate-400">Order Date: {selectedOrder.date} | Due: {selectedOrder.dueDate}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-700">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-100">
                <div>
                  <span className="text-slate-400 block text-[10px]">STATUS</span>
                  <span className="font-semibold text-slate-800">{selectedOrder.status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">GODOWN</span>
                  <span className="font-semibold text-slate-800">{selectedOrder.godown || 'Main Godown'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">TOTAL AMOUNT</span>
                  <span className="font-mono font-bold text-slate-900">₹ {(Number(selectedOrder.total) || 0).toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">REMAINING BALANCE</span>
                  <span className="font-mono font-bold text-rose-600">₹ {(Number(selectedOrder.balance) || 0).toFixed(2)}</span>
                </div>
              </div>

              <div>
                <h4 className="text-[11px] font-bold text-slate-600 uppercase mb-2">Order Line Items</h4>
                <table className="w-full text-left text-xs border border-slate-200">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="p-2">Item</th>
                      <th className="p-2 text-right">Qty</th>
                      <th className="p-2 text-right">Rate</th>
                      <th className="p-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedOrder.items?.map((it, idx) => (
                      <tr key={idx}>
                        <td className="p-2 font-medium">{it.item || it.itemName || it.name || '-'}</td>
                        <td className="p-2 text-right font-mono">{Number(it.qty ?? it.quantity ?? 0) || 0}</td>
                        <td className="p-2 text-right font-mono">₹ {(Number(it.rate ?? it.pricePerUnit ?? it.price ?? 0) || 0).toFixed(2)}</td>
                        <td className="p-2 text-right font-mono font-semibold">₹ {(Number(it.amount ?? it.total ?? 0) || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="bg-slate-50 px-5 py-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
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
