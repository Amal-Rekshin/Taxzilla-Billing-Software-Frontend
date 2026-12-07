import {
  Check,
  Filter,
  RefreshCw,
  ShoppingBag
} from 'lucide-react';
import { useMemo, useState } from 'react';
import useGodowns from '../../../hooks/useGodowns';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import useDocumentsWithLines from '../../../utils/documentLines';
import salesStorage from '../../../utils/salesStorage';
import { ReportSubtitleFilters, ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function SaleOrderItemReportView() {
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
  const [orderType, setOrderType] = useState('SALE ORDER');
  const [orderStatus, setOrderStatus] = useState('All Status');
  const [godown, setGodown] = useState('All Godown');

  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const docs = useDocumentsWithLines(['saleOrders', 'estimates', 'deliveryChallans']);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  // Sync / refresh helper
  const handleRefresh = async () => {
    try {
      if (salesStorage.syncFromBackend) {
        await salesStorage.syncFromBackend();
      }
      showToast('Sale order items refreshed from backend');
    } catch {
      showToast('Data refreshed');
    }
  };

  // All source orders collected from salesStorage
  const allOrders = useMemo(() => {
    const saleOrders = docs.saleOrders.map((o) => ({
      ...o,
      type: o.type || 'SALE ORDER',
      godown: o.godown || 'Main Godown',
      status: o.status || 'Open',
      party: o.partyName || o.customerName || o.billingName || o.party || 'Cash Sale',
      date: o.date || o.orderDate || o.invoiceDate || o.createdAt || '',
      orderNo: o.orderNo || o.docNo || o.number || o.orderDocNo || 'SO-001',
      items: o.items || o.rows || [],
    }));

    const estimates = docs.estimates.map((o) => ({
      ...o,
      type: o.type || 'ESTIMATE ORDER',
      godown: o.godown || 'Main Godown',
      status: o.status || 'Open',
      party: o.partyName || o.customerName || o.billingName || o.party || 'Cash Sale',
      date: o.date || o.orderDate || o.invoiceDate || o.createdAt || '',
      orderNo: o.orderNo || o.docNo || o.number || o.estimateNo || 'EST-001',
      items: o.items || o.rows || [],
    }));

    const challans = docs.deliveryChallans.map((o) => ({
      ...o,
      type: o.type || 'DELIVERY CHALLAN',
      godown: o.godown || 'Main Godown',
      status: o.status || 'Open',
      party: o.partyName || o.customerName || o.billingName || o.party || 'Cash Sale',
      date: o.date || o.orderDate || o.invoiceDate || o.createdAt || '',
      orderNo: o.orderNo || o.docNo || o.number || o.challanNo || 'DC-001',
      items: o.items || o.rows || [],
    }));

    return [...saleOrders, ...estimates, ...challans];
  }, [docs]);

  // Extract distinct party names for filter autocomplete / suggestions
  const availableParties = useMemo(() => {
    const set = new Set();
    allOrders.forEach((ord) => {
      if (ord.party && ord.party !== 'Cash Sale') set.add(ord.party);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allOrders]);

  // Aggregated data: items aggregated across filtered orders
  const aggregatedData = useMemo(() => {
    // Filter orders first
    const matchingOrders = allOrders.filter((ord) => {
      // Date filter
      if (fromDate && toDate && ord.date) {
        if (!isDateInRange(ord.date, fromDate, toDate)) return false;
      }

      // Party filter
      if (partyFilter.trim()) {
        const q = partyFilter.toLowerCase();
        if (!ord.party.toLowerCase().includes(q)) return false;
      }

      // Order Type filter
      if (orderType !== 'All Orders' && orderType !== 'All Types') {
        const ot = orderType.toLowerCase();
        const ordType = (ord.type || '').toLowerCase();
        if (ot.includes('sale') && !ordType.includes('sale')) return false;
        if (ot.includes('estimate') && !ordType.includes('estimate')) return false;
        if (ot.includes('challan') && !ordType.includes('challan')) return false;
      }

      // Order Status filter
      if (orderStatus !== 'All Status' && orderStatus !== 'All Orders') {
        if ((ord.status || '').toLowerCase() !== orderStatus.toLowerCase()) return false;
      }

      // Godown filter
      if (godown !== 'All Godown') {
        if ((ord.godown || '').toLowerCase() !== godown.toLowerCase()) return false;
      }

      return true;
    });

    // Aggregate items across matching orders
    const itemMap = new Map();

    matchingOrders.forEach((ord) => {
      const rows = Array.isArray(ord.items) ? ord.items : [];
      rows.forEach((row, idx) => {
        const itemName = String(row.itemName || row.item || row.name || row.description || '').trim();
        if (!itemName) return;

        const qty = Number(row.quantity ?? row.qty ?? row.count ?? 0) || 0;
        const rate =
          Number(row.rate ?? row.pricePerUnit ?? row.price ?? row.unitPrice ?? 0) ||
          (qty > 0 ? (Number(row.amount || row.total || 0) / qty) : 0);
        const amount = Number(row.amount ?? row.total ?? (qty * rate) ?? 0) || 0;

        const key = itemName.toLowerCase();
        if (!itemMap.has(key)) {
          itemMap.set(key, {
            id: `${itemName}-${idx}`,
            itemName: itemName,
            quantity: 0,
            amount: 0,
            orders: [],
          });
        }

        const agg = itemMap.get(key);
        agg.quantity += qty;
        agg.amount += amount;
        agg.orders.push({
          orderNo: ord.orderNo,
          date: ord.date,
          party: ord.party,
          qty: qty,
          rate: rate,
          amount: amount,
          status: ord.status,
          godown: ord.godown,
          type: ord.type,
        });
      });
    });

    return Array.from(itemMap.values());
  }, [allOrders, fromDate, toDate, partyFilter, orderType, orderStatus, godown]);

  // Apply column header popover filters
  const filteredData = useMemo(() => {
    return aggregatedData.filter((row) => {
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
  }, [aggregatedData, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('itemName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      itemName: 520,
      quantity: 260,
      amount: 260,
    },
    'sale_order_item_report_col_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        quantity: acc.quantity + (Number(r.quantity) || 0),
        amount: acc.amount + (Number(r.amount) || 0),
      }),
      { quantity: 0, amount: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Sale Order Item Report\n';
    csv += `Period: ${fromDate} to ${toDate}, Type: ${orderType}, Status: ${orderStatus}, Godown: ${godown}\n\n`;
    csv += 'Item Name,Quantity,Amount\n';

    sortedData.forEach((row) => {
      csv += `"${(row.itemName || '').replace(/"/g, '""')}",${Number(row.quantity) || 0},${(Number(row.amount) || 0).toFixed(2)}\n`;
    });

    csv += `\nTotal,${Number(totals.quantity) || 0},${(Number(totals.amount) || 0).toFixed(2)}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Sale_Order_Item_Report_${fromDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Sale Order Item Report to Excel/CSV!');
  };

  // Print
  const handlePrint = () => {
    showToast('Preparing Sale Order Item Report for print...');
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
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        onRefresh={handleRefresh}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUB-BAR FILTERS */}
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
            options: ['SALE ORDER', 'ESTIMATE ORDER', 'DELIVERY CHALLAN', 'All Types'],
            title: 'Order Type',
          },
          {
            value: orderStatus,
            onChange: setOrderStatus,
            options: ['All Status', 'Open', 'Closed', 'Pending', 'Completed', 'Converted'],
            title: 'Order Status',
          },
        ]}
        hasActiveFilters={Boolean(
          partyFilter.trim() ||
          orderType !== 'SALE ORDER' ||
          orderStatus !== 'All Status' ||
          godown !== 'All Godown' ||
          Object.keys(colFilters).length > 0
        )}
        onResetFilters={() => {
          setPartyFilter('');
          setOrderType('SALE ORDER');
          setOrderStatus('All Status');
          setGodown('All Godown');
          setColFilters({});
        }}
        showingCount={sortedData.length}
        totalCount={aggregatedData.length}
        countLabel="items"
      />

      {/* TABLE CONTAINER WITH UNBOUNDED RESIZING */}
      <div className="flex-1 overflow-auto bg-white relative">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="bg-[#f8fafc] text-slate-600 font-medium sticky top-0 z-20 border-b border-slate-200 select-none">
            <tr>
              {/* Item Name */}
              <th
                style={{
                  width: colWidths.itemName ? `${colWidths.itemName}px` : undefined,
                  minWidth: colWidths.itemName ? `${colWidths.itemName}px` : '320px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group font-normal text-slate-600"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('itemName')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>Item Name</span>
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
                <ResizeHandle onMouseDown={(e) => handleResizeStart('itemName', e, 220)} />
              </th>

              {/* Quantity */}
              <th
                style={{
                  width: colWidths.quantity ? `${colWidths.quantity}px` : undefined,
                  minWidth: colWidths.quantity ? `${colWidths.quantity}px` : '180px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('quantity')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>Quantity</span>
                    <TableSortIcon columnKey="quantity" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'quantity' ? null : 'quantity')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${
                      colFilters.quantity ? 'text-blue-600 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'quantity' && (
                  <CommonTableColumnFilter
                    columnKey="quantity"
                    title="Quantity"
                    filterType="number"
                    currentFilter={colFilters.quantity}
                    onApply={(f) => setColFilters({ ...colFilters, quantity: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.quantity;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('quantity', e, 130)} />
              </th>

              {/* Amount */}
              <th
                style={{
                  width: colWidths.amount ? `${colWidths.amount}px` : undefined,
                  minWidth: colWidths.amount ? `${colWidths.amount}px` : '200px',
                }}
                className="py-2.5 px-6 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('amount')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>Amount</span>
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
                <ResizeHandle onMouseDown={(e) => handleResizeStart('amount', e, 140)} />
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {/* Empty state when 0 rows */}
            {sortedData.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-12 text-center text-slate-400">
                  <ShoppingBag className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm font-medium text-slate-600">No sale order items found</p>
                  <p className="text-xs text-slate-400 mt-0.5">Try adjusting date range or filters</p>
                  <div className="mt-3 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleRefresh}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Refresh Data
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr
                  key={row.id ? `${row.id}-${idx}` : `so-item-${idx}`}
                  onClick={() => setSelectedItem(row)}
                  className="hover:bg-slate-50/80 transition text-xs cursor-pointer group"
                >
                  <td className="py-2 px-6 border-r border-slate-100 font-medium text-slate-800">
                    <span className="group-hover:text-blue-600 transition flex items-center gap-2">
                      <ShoppingBag className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500" />
                      {row.itemName}
                    </span>
                  </td>
                  <td className="py-2 px-6 border-r border-slate-100 text-right font-mono text-slate-800">
                    {Number(row.quantity) || 0}
                  </td>
                  <td className="py-2 px-6 text-right font-mono font-bold text-slate-900">
                    ₹ {(Number(row.amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))
            )}

            {/* TOTAL ROW (EXACTLY: "Total | 0 | ₹ 0.00") */}
            <tr className="bg-white font-bold text-xs border-t border-slate-200">
              <td className="py-2.5 px-6 border-r border-slate-100 text-slate-900">
                Total
              </td>
              <td className="py-2.5 px-6 border-r border-slate-100 text-right font-mono text-slate-900">
                {Number(totals.quantity) || 0}
              </td>
              <td className="py-2.5 px-6 text-right font-mono text-slate-900">
                ₹ {(Number(totals.amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Item Order Details Modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Sale Order Breakdown
            </h3>
            <p className="text-xs text-slate-500 mb-4">{selectedItem.itemName}</p>

            <div className="border border-slate-200 rounded-lg overflow-hidden mb-4 max-h-72 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 sticky top-0">
                  <tr>
                    <th className="py-2 px-3 text-left">Order No</th>
                    <th className="py-2 px-3 text-left">Date</th>
                    <th className="py-2 px-3 text-left">Party</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Rate</th>
                    <th className="py-2 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedItem.orders && selectedItem.orders.length > 0 ? (
                    selectedItem.orders.map((o, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/60">
                        <td className="py-2 px-3 font-mono font-medium text-slate-800">{o.orderNo || '-'}</td>
                        <td className="py-2 px-3 text-slate-600">{o.date || '-'}</td>
                        <td className="py-2 px-3 text-slate-700">{o.party || 'Cash Sale'}</td>
                        <td className="py-2 px-3 text-right font-mono text-slate-800">{Number(o.qty) || 0}</td>
                        <td className="py-2 px-3 text-right font-mono text-slate-700">₹ {(Number(o.rate) || 0).toFixed(2)}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                          ₹ {(Number(o.amount) || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-slate-400">
                        No orders recorded for this item.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center text-xs border-t border-slate-100 pt-3">
              <span className="font-bold text-slate-800">
                Total Ordered: {Number(selectedItem.quantity) || 0} units (₹ {(Number(selectedItem.amount) || 0).toFixed(2)})
              </span>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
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
