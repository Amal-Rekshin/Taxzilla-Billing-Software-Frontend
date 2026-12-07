import {
  Check,
  ChevronDown,
  Filter
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import useGodowns from '../../../hooks/useGodowns';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import itemsStorage from '../../../utils/itemsStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function LowStockSummaryReportView() {
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [showItemsInStock, setShowItemsInStock] = useState(false);
  const { godownNames } = useGodowns();
  const [selectedGodown, setSelectedGodown] = useState('All Godown');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');

  const [categories, setCategories] = useState(() => itemsStorage.getCategories());
  const [products, setProducts] = useState(() => itemsStorage.getProducts());

  useEffect(() => {
    const handleUpdate = () => {
      setCategories(itemsStorage.getCategories());
      setProducts(itemsStorage.getProducts());
    };
    window.addEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(itemsStorage.EVENT_NAME, handleUpdate);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Real Low Stock items
  const initialData = useMemo(() => {
    return products
      .filter((p) => {
        const minStockNum = Number(p.minStock) || 5;
        const currentQty = Number(p.qty) || 0;
        return currentQty <= minStockNum || p.status === 'Low Stock' || p.status === 'Out of Stock';
      })
      .map((p, idx) => {
        const catName = Array.isArray(p.categories) && p.categories.length > 0
          ? p.categories[0]
          : (p.category || 'General');
        const price = parseFloat(String(p.purchasePrice || p.salesPrice || 0).replace(/[^0-9.]/g, '')) || 0;
        const qty = Number(p.qty) || 0;
        return {
          id: p.id || idx + 1,
          itemName: p.name,
          category: catName,
          categories: Array.isArray(p.categories) && p.categories.length > 0 ? p.categories : [catName],
          minStockQty: Number(p.minStock) || 5,
          stockQty: qty,
          stockValue: qty * price,
        };
      });
  }, [products]);

  // Filtering
  const filteredData = useMemo(() => {
    return initialData.filter((row) => {
      if (selectedCategory !== 'All Categories') {
        const target = selectedCategory.toLowerCase();
        if (selectedCategory === 'Items not in any Category') {
          const hasCats = Array.isArray(row.categories) && row.categories.length > 0 && row.categories.some(Boolean);
          if (hasCats) return false;
        } else {
          const matches = Array.isArray(row.categories)
            ? row.categories.some((c) => c && c.toLowerCase() === target)
            : (row.category && row.category.toLowerCase() === target);
          if (!matches) return false;
        }
      }

      if (showItemsInStock && row.stockQty <= 0) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!row.itemName.toLowerCase().includes(q)) return false;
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
  }, [initialData, selectedCategory, showItemsInStock, searchQuery, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('itemName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 50,
      itemName: 480,
      minStockQty: 180,
      stockQty: 180,
      stockValue: 180,
    },
    'low_stock_summary_widths'
  );

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Low Stock Summary Report\n';
    csv += `Category: ${selectedCategory}, Godown: ${selectedGodown}\n\n`;
    csv += '#,Item Name,Minimum Stock Qty,Stock Qty,Stock Value\n';

    sortedData.forEach((row, idx) => {
      csv += `${idx + 1},"${row.itemName}",${row.minStockQty},${row.stockQty},${row.stockValue}\n`;
    });

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Low_Stock_Summary_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Low Stock Summary to Excel/CSV!');
  };

  const handlePrint = () => {
    showToast('Preparing Low Stock Summary for print...');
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
        selectedGodown={selectedGodown}
        onGodownChange={setSelectedGodown}
        godownOptions={['All Godown', ...godownNames]}
        onRefresh={() => {
          setCategories(itemsStorage.getCategories());
          setProducts(itemsStorage.getProducts());
          showToast('Refreshed Low Stock Summary data');
        }}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      >
        {/* All Categories Dropdown */}
        <div className="relative inline-block">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="appearance-none bg-white border border-slate-300 rounded-full px-3.5 py-1 pr-7 text-xs font-semibold text-slate-700 outline-none hover:border-slate-400 shadow-2xs cursor-pointer"
          >
            <option value="All Categories">All Categories</option>
            {categories
              .filter((c) => c.id !== 'not_in_any' && c.name !== 'Items not in any Category')
              .map((cat, idx) => (
                <option key={cat.id != null ? `${cat.id}-${idx}` : `cat-${idx}`} value={cat.name}>
                  {cat.name} ({cat.count || 0})
                </option>
              ))}
            <option value="Items not in any Category">Items not in any Category</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Show items in stock checkbox */}
        <label className="flex items-center gap-1.5 text-slate-700 font-medium text-xs cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showItemsInStock}
            onChange={(e) => setShowItemsInStock(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
          />
          <span>Show items in stock</span>
        </label>
      </ReportTopBarFilters>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
            <tr>
              <th
                style={{
                  width: colWidths.idx ? `${colWidths.idx}px` : undefined,
                  minWidth: colWidths.idx ? `${colWidths.idx}px` : '50px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 text-center relative group"
              >
                #
                <ResizeHandle onMouseDown={(e) => handleResizeStart('idx', e, 40)} />
              </th>

              {[
                { key: 'itemName', label: 'Item Name', minWidth: 480 },
                { key: 'minStockQty', label: 'Minimum Stock Qty', type: 'number', minWidth: 180, align: 'text-right' },
                { key: 'stockQty', label: 'Stock Qty', type: 'number', minWidth: 180, align: 'text-right' },
                { key: 'stockValue', label: 'Stock Value', type: 'number', minWidth: 180, align: 'text-right' },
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
                <td colSpan={5} className="py-24 text-center text-slate-400 font-medium">
                  No items under low stock
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 font-mono text-slate-600">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.itemName}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                    {row.minStockQty}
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
        </table>
      </div>
    </div>
  );
}
