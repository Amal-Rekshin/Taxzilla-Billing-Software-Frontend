import {
  Check,
  ChevronDown,
  Filter
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import useGodowns from '../../../hooks/useGodowns';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import useDocumentsWithLines, { itemMovements, movementsByProduct } from '../../../utils/documentLines';
import itemsStorage from '../../../utils/itemsStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function StockDetailReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [selectedCategory, setSelectedCategory] = useState('All Categories');

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };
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

  // Products with the quantities bought, sold and returned in the period (from the document lines)
  const docs = useDocumentsWithLines(['invoices', 'saleReturns', 'purchaseBills', 'purchaseReturns']);
  const initialData = useMemo(() => {
    const movementsOf = movementsByProduct(itemMovements(docs));
    return products.map((p, idx) => {
      const catName = Array.isArray(p.categories) && p.categories.length > 0
        ? p.categories[0]
        : (p.category || 'General');

      let qtyIn = 0;
      let purchaseAmount = 0;
      let qtyOut = 0;
      let saleAmount = 0;
      movementsOf(p).forEach((m) => {
        if (fromDate && toDate && !isDateInRange(m.date, fromDate, toDate)) return;
        if (m.direction === 'in') qtyIn += m.qty;
        else qtyOut += m.qty;
        if (m.type === 'Purchase') purchaseAmount += m.amount;
        if (m.type === 'Sale') saleAmount += m.amount;
      });

      const closingQty = Number(p.qty) || 0;
      const beginningQty = Math.max(0, closingQty - qtyIn + qtyOut);

      return {
        id: p.id || idx + 1,
        itemName: p.name,
        category: catName,
        categories: Array.isArray(p.categories) && p.categories.length > 0 ? p.categories : [catName],
        beginningQty,
        qtyIn,
        purchaseAmount,
        qtyOut,
        saleAmount,
        closingQty,
      };
    });
  }, [products, docs, fromDate, toDate]);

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
  }, [initialData, selectedCategory, searchQuery, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('itemName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      itemName: 400,
      beginningQty: 150,
      qtyIn: 130,
      purchaseAmount: 170,
      qtyOut: 130,
      saleAmount: 170,
      closingQty: 150,
    },
    'stock_detail_report_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        beginningQty: acc.beginningQty + r.beginningQty,
        qtyIn: acc.qtyIn + r.qtyIn,
        purchaseAmount: acc.purchaseAmount + r.purchaseAmount,
        qtyOut: acc.qtyOut + r.qtyOut,
        saleAmount: acc.saleAmount + r.saleAmount,
        closingQty: acc.closingQty + r.closingQty,
      }),
      { beginningQty: 0, qtyIn: 0, purchaseAmount: 0, qtyOut: 0, saleAmount: 0, closingQty: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Stock Detail Report\n';
    csv += `From: ${fromDate} To: ${toDate}, Category: ${selectedCategory}, Godown: ${selectedGodown}\n\n`;
    csv += 'Item Name,Beginning Quantity,Quantity In,Purchase Amount,Quantity Out,Sale Amount,Closing Quantity\n';

    sortedData.forEach((row) => {
      csv += `"${row.itemName}",${row.beginningQty},${row.qtyIn},${row.purchaseAmount},${row.qtyOut},${row.saleAmount},${row.closingQty}\n`;
    });

    csv += `Total,${totals.beginningQty},${totals.qtyIn},${totals.purchaseAmount},${totals.qtyOut},${totals.saleAmount},${totals.closingQty}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Stock_Detail_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Stock Detail to Excel/CSV!');
  };

  const handlePrint = () => {
    showToast('Preparing Stock Detail for print...');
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
          setCategories(itemsStorage.getCategories());
          setProducts(itemsStorage.getProducts());
          showToast('Refreshed Stock Detail data');
        }}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUB-HEADER: TITLE & CATEGORY/GODOWN DROPDOWNS   */}
      <div className="px-6 py-2.5 border-b border-slate-200 bg-white select-none space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          DETAILS
        </h2>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 text-[11px] font-medium">Filter by Item Category</span>
            <div className="relative inline-block">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="appearance-none bg-white border border-slate-300 rounded px-3 py-1 pr-7 text-xs font-medium text-slate-700 outline-none hover:border-slate-400 shadow-2xs cursor-pointer"
              >
                <option value="All Categories">All Categories</option>
                {categories
                  .filter((c) => c.id !== 'not_in_any' && c.name !== 'Items not in any Category')
                  .map((cat, idx) => (
                    <option key={cat.id != null ? `${cat.id}-${idx}` : `cat-${idx}`} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                <option value="Items not in any Category">Items not in any Category</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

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
                { key: 'itemName', label: 'Item Name', minWidth: 400 },
                { key: 'beginningQty', label: 'Begining Quantity', type: 'number', minWidth: 150, align: 'text-right' },
                { key: 'qtyIn', label: 'Quantity In', type: 'number', minWidth: 130, align: 'text-right' },
                { key: 'purchaseAmount', label: 'Purchase Amount', type: 'number', minWidth: 170, align: 'text-right' },
                { key: 'qtyOut', label: 'Quantity Out', type: 'number', minWidth: 130, align: 'text-right' },
                { key: 'saleAmount', label: 'Sale Amount', type: 'number', minWidth: 170, align: 'text-right' },
                { key: 'closingQty', label: 'Closing Quantity', type: 'number', minWidth: 150, align: 'text-right' },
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
                <td colSpan={7} className="py-24 text-center text-slate-400 font-medium">
                  No records to display
                </td>
              </tr>
            ) : (
              sortedData.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  {/* Item Name */}
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.itemName}
                  </td>

                  {/* Beginning Quantity */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                    {row.beginningQty}
                  </td>

                  {/* Quantity In */}
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono ${row.qtyIn < 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                    {row.qtyIn}
                  </td>

                  {/* Purchase Amount */}
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono ${row.purchaseAmount < 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                    {row.purchaseAmount < 0 ? `- ₹ ${Math.abs(row.purchaseAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : `₹ ${row.purchaseAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                  </td>

                  {/* Quantity Out */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    {row.qtyOut}
                  </td>

                  {/* Sale Amount */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-900 font-medium">
                    ₹ {row.saleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>

                  {/* Closing Quantity */}
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono font-medium ${row.closingQty < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                    {row.closingQty}
                  </td>
                </tr>
              ))
            )}
          </tbody>

          {/* TOTAL FOOTER   */}
          {sortedData.length > 0 && (
            <tfoot className="sticky bottom-0 z-10 bg-white border-t border-slate-300 font-semibold text-xs text-slate-900 shadow-sm">
              <tr>
                <td className="py-2.5 px-3 border-r border-slate-200 font-bold">Total</td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                  {totals.beginningQty}
                </td>
                <td className={`py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold ${totals.qtyIn < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {totals.qtyIn}
                </td>
                <td className={`py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold ${totals.purchaseAmount < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {totals.purchaseAmount < 0 ? `- ₹ ${Math.abs(totals.purchaseAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : `₹ ${totals.purchaseAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                  {totals.qtyOut}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                  ₹ {totals.saleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className={`py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold ${totals.closingQty < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {totals.closingQty}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}