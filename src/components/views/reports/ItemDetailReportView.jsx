import {
  Check,
  ChevronDown,
  Filter
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import useGodowns from '../../../hooks/useGodowns';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import api from '../../../services/api';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function ItemDetailReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    if (presets[val]) {
      setFromDate(presets[val].startDisplay);
      setToDate(presets[val].endDisplay);
    }
  };
  const [selectedItemName, setSelectedItemName] = useState('');
  const [itemDropdownOpen, setItemDropdownOpen] = useState(false);
  const [hideInactiveDates, setHideInactiveDates] = useState(false);
  const { godownNames } = useGodowns();
  const [selectedGodown, setSelectedGodown] = useState('All Godown');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const itemsVersion = useStorageVersion(itemsStorage);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const products = useMemo(() => itemsStorage.getProducts() || [], [itemsVersion]);
  const itemNames = useMemo(() => {
    const q = selectedItemName.trim().toLowerCase();
    const names = products.map((p) => p.name).filter(Boolean);
    const exact = names.some((n) => n.toLowerCase() === q);
    return !q || exact ? names : names.filter((n) => n.toLowerCase().includes(q));
  }, [products, selectedItemName]);
  const selectedProduct = useMemo(
    () => products.find((p) => String(p.name || '').trim().toLowerCase() === selectedItemName.trim().toLowerCase()) || null,
    [products, selectedItemName]
  );

  // Stock movements of the selected item (stock ledger)
  const [history, setHistory] = useState({ id: null, rows: [] });
  const [reload, setReload] = useState(0);
  const productId = selectedProduct?.id || null;
  useEffect(() => {
    if (!productId) return undefined;
    let alive = true;
    Promise.resolve()
      .then(() => api.items.getStockHistory(productId))
      .then((rows) => alive && setHistory({ id: productId, rows: Array.isArray(rows) ? rows : [] }))
      .catch((err) => alive && showToast(err?.message || 'Could not load the stock history'));
    return () => { alive = false; };
  }, [productId, reload]);

  // One row per day: what changed, and the stock at the end of that day (worked back from today's stock)
  const masterTimeline = useMemo(() => {
    if (!selectedProduct || history.id !== selectedProduct.id) return [];
    const byDay = new Map();
    history.rows.forEach((m) => {
      const iso = String(m.date || m.createdAt || '').slice(0, 10);
      if (iso) byDay.set(iso, (byDay.get(iso) || 0) + Number(m.quantityChange || 0));
    });
    let closing = Number(selectedProduct.currentStock ?? selectedProduct.qty ?? 0);
    return Array.from(byDay.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([iso, change]) => {
        const row = { id: iso, date: formatDateDisplay(iso), itemName: selectedProduct.name, adjustmentQty: change, closingQty: closing };
        closing -= change;
        return row;
      });
  }, [history, selectedProduct]);

  // Filtering
  const filteredData = useMemo(() => {
    if (!selectedItemName) {
      return []; // when no item is selected
    }

    return masterTimeline.filter((row) => {
      if (!row.itemName.toLowerCase().includes(selectedItemName.toLowerCase())) {
        return false;
      }

      if (hideInactiveDates && row.adjustmentQty === 0) {
        return false;
      }

      if (fromDate && toDate && !isDateInRange(row.date, fromDate, toDate)) {
        return false;
      }

      // Column filters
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
  }, [masterTimeline, selectedItemName, hideInactiveDates, colFilters, fromDate, toDate]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('date', 'desc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      date: 320,
      adjustmentQty: 320,
      closingQty: 320,
    },
    'item_detail_report_widths'
  );

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Item Detail Report\n';
    csv += `Item: ${selectedItemName || 'All'}, From: ${fromDate} To: ${toDate}, Godown: ${selectedGodown}\n\n`;
    csv += 'Date,Adjustment Quantity,Closing Quantity\n';

    sortedData.forEach((row) => {
      csv += `"${row.date}",${row.adjustmentQty},${row.closingQty}\n`;
    });

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Item_Detail_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Item Detail to Excel/CSV!');
  };

  const handlePrint = () => {
    showToast('Preparing Item Detail for print...');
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
        selectedGodown={selectedGodown}
        onGodownChange={setSelectedGodown}
        godownOptions={['All Godown', ...godownNames]}
        onRefresh={() => {
          setReload((n) => n + 1);
          showToast('Refreshed Item Detail data');
        }}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUB-HEADER: DETAILS & INPUT CONTROLS */}
      <div className="px-6 py-2.5 border-b border-slate-200 bg-white select-none space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          DETAILS
        </h2>

        <div className="flex flex-wrap items-center gap-6 text-xs">
          {/* Item Name Autocomplete */}
          <div className="flex items-center gap-2 relative">
            <span className="text-slate-600 font-medium">Item name</span>
            <div className="relative">
              <input
                type="text"
                value={selectedItemName}
                onChange={(e) => setSelectedItemName(e.target.value)}
                onFocus={() => setItemDropdownOpen(true)}
                className="w-44 px-2.5 py-1 text-xs border border-slate-300 rounded outline-none focus:border-blue-400 text-slate-800"
              />
              {itemDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setItemDropdownOpen(false)}
                  />
                  <div className="absolute left-0 top-full mt-1 w-96 bg-white border border-slate-200 rounded shadow-lg z-40 max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedItemName('');
                        setItemDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-blue-50 hover:text-blue-600 text-slate-600 cursor-pointer italic"
                    >
                      -- Clear Selection --
                    </button>
                    {itemNames.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedItemName(item);
                          setItemDropdownOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 hover:text-blue-600 text-slate-800 transition cursor-pointer font-medium"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Hide inactive dates checkbox */}
          <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={hideInactiveDates}
              onChange={(e) => setHideInactiveDates(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
            />
            <span>Hide inactive dates</span>
          </label>

          {/* All Godown Dropdown */}
          <div className="relative inline-block">
            <select
              value={selectedGodown}
              onChange={(e) => setSelectedGodown(e.target.value)}
              className="appearance-none bg-white border border-slate-300 rounded px-3 py-1 pr-7 text-xs font-medium text-slate-700 outline-none hover:border-slate-400 shadow-2xs cursor-pointer"
            >
              <option value="All Godown">All Godown</option>
              {godownNames.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
            <tr>
              {[
                { key: 'date', label: 'Date', minWidth: 320 },
                { key: 'adjustmentQty', label: 'Adjustment Quantity', type: 'number', minWidth: 320, align: 'text-right' },
                { key: 'closingQty', label: 'Closing Quantity', type: 'number', minWidth: 320, align: 'text-right' },
              ].map((col) => (
                <th
                  key={col.key}
                  style={{
                    width: colWidths[col.key] ? `${colWidths[col.key]}px` : undefined,
                    minWidth: colWidths[col.key] ? `${colWidths[col.key]}px` : `${col.minWidth}px`,
                  }}
                  className={`py-2.5 px-3 border-r border-slate-200 relative group ${col.align || 'text-left'}`}
                >
                  <div className={`flex items-center gap-1.5 ${col.align === 'text-right' ? 'justify-end' : 'justify-between'}`}>
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSort(col.key)}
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
                      className={`p-0.5 rounded hover:bg-slate-100 transition cursor-pointer ${colFilters[col.key] ? 'text-blue-600 font-bold' : 'text-slate-400'
                        }`}
                      title="Filter Column"
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>

                  {activeFilterCol === col.key && (
                    <CommonTableColumnFilter
                      columnKey={col.key}
                      title={col.label}
                      filterType={col.type || 'text'}
                      currentFilter={colFilters[col.key]}
                      onApply={(filterVal) => {
                        setColFilters((prev) => ({ ...prev, [col.key]: filterVal }));
                        setActiveFilterCol(null);
                      }}
                      onClear={() => {
                        setColFilters((prev) => {
                          const updated = { ...prev };
                          delete updated[col.key];
                          return updated;
                        });
                        setActiveFilterCol(null);
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}

                  <ResizeHandle onMouseDown={(e) => handleResizeStart(col.key, e, col.minWidth)} />
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length === 0 ? (
              /* Clean blank row space  */
              <tr>
                <td colSpan={3} className="py-28 text-center text-slate-400 font-medium">
                  {selectedItemName ? 'No adjustment records for this period' : ''}
                </td>
              </tr>
            ) : (
              sortedData.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-800">
                    {row.date}
                  </td>
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono font-medium ${row.adjustmentQty < 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                    {row.adjustmentQty}
                  </td>
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono font-medium ${row.closingQty < 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                    {row.closingQty}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
