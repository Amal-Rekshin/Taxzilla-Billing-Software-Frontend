import {
  Check,
  Filter
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import itemsStorage from '../../../utils/itemsStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function StockSummaryReportByItemCategoryReportView() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');

  const [categoryStockData, setCategoryStockData] = useState(() => {
    if (typeof itemsStorage.getStockSummaryByCategory === 'function') {
      return itemsStorage.getStockSummaryByCategory();
    }
    if (typeof itemsStorage.getCategoryWiseSummary === 'function') {
      return itemsStorage.getCategoryWiseSummary();
    }
    return [];
  });

  useEffect(() => {
    const handleUpdate = () => {
      const fn = itemsStorage.getStockSummaryByCategory || itemsStorage.getCategoryWiseSummary;
      if (typeof fn === 'function') {
        setCategoryStockData(fn.call(itemsStorage));
      }
    };
    window.addEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(itemsStorage.EVENT_NAME, handleUpdate);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Filtering
  const filteredData = useMemo(() => {
    return categoryStockData.filter((row) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!row.category.toLowerCase().includes(q)) return false;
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
  }, [categoryStockData, searchQuery, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('category', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      category: 480,
      stockQty: 220,
      stockValue: 220,
    },
    'stock_summary_by_category_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        stockQty: acc.stockQty + r.stockQty,
        stockValue: acc.stockValue + r.stockValue,
      }),
      { stockQty: 0, stockValue: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Stock Summary By Item Category Report\n\n';
    csv += 'Item Category,Stock Quantity,Stock Value\n';

    sortedData.forEach((row) => {
      csv += `"${row.category}",${row.stockQty},${row.stockValue}\n`;
    });

    csv += `Total,${totals.stockQty},${totals.stockValue}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Stock_Summary_By_Category_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Stock Summary By Item Category to Excel/CSV!');
  };

  const handlePrint = () => {
    showToast('Preparing report for print...');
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
        onRefresh={() => {
          const fn = itemsStorage.getStockSummaryByCategory || itemsStorage.getCategoryWiseSummary;
          if (typeof fn === 'function') {
            setCategoryStockData(fn.call(itemsStorage));
          }
          showToast('Refreshed Category Stock data');
        }}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUB-HEADER TITLE */}
      <div className="px-6 py-2.5 bg-slate-50/70 border-b border-slate-200">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          STOCK SUMMARY BY ITEM CATEGORY
        </h2>
      </div>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
            <tr>
              {[
                { key: 'category', label: 'Item Category', minWidth: 480 },
                { key: 'stockQty', label: 'Stock Quantity', type: 'number', minWidth: 220, align: 'text-right' },
                { key: 'stockValue', label: 'Stock Value', type: 'number', minWidth: 220, align: 'text-right' },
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
              <tr>
                <td colSpan={3} className="py-24 text-center text-slate-400 font-medium">
                  No categories to display
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr key={row.id != null ? `${row.id}-${idx}` : `cat-${idx}`} className="hover:bg-slate-50/80 transition text-xs">
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.category}
                  </td>
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono font-medium ${row.stockQty < 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                    {row.stockQty}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    ₹ {row.stockValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))
            )}
          </tbody>

          {sortedData.length > 0 && (
            <tfoot className="sticky bottom-0 z-10 bg-white border-t border-slate-300 font-semibold text-xs text-slate-900 shadow-sm">
              <tr>
                <td className="py-2.5 px-3 border-r border-slate-200 font-bold">Total</td>
                <td className={`py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold ${totals.stockQty < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {totals.stockQty}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                  ₹ {totals.stockValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
