import {
  Check,
  Filter
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets } from '../../../utils/dateUtils';
import useDocumentsWithLines, { itemMovements, movementsByProduct } from '../../../utils/documentLines';
import itemsStorage from '../../../utils/itemsStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function SalePurchaseReportByItemCategoryReportView() {
  const [period, setPeriod] = useState('This Month');
  const [partyNameFilter, setPartyNameFilter] = useState('');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  const [storageVersion, setStorageVersion] = useState(0);

  const docs = useDocumentsWithLines(['invoices', 'purchaseBills']);
  const movementsOf = useMemo(() => movementsByProduct(itemMovements(docs)), [docs]);

  const categoryData = useMemo(() => {
    return itemsStorage.getCategoryWiseSalePurchaseSummary(partyNameFilter, fromDate, toDate, movementsOf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partyNameFilter, storageVersion, fromDate, toDate, movementsOf]);

  useEffect(() => {
    const handleUpdate = () => {
      setStorageVersion((v) => v + 1);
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
    return categoryData.filter((row) => {
      if (partyNameFilter.trim() && row.party !== 'All Parties' && !row.party.toLowerCase().includes(partyNameFilter.toLowerCase())) {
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
  }, [categoryData, partyNameFilter, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('category', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      category: 380,
      saleQty: 180,
      totalSaleAmount: 200,
      purchaseQty: 180,
      totalPurchaseAmount: 200,
    },
    'sale_purchase_by_category_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        saleQty: acc.saleQty + r.saleQty,
        totalSaleAmount: acc.totalSaleAmount + r.totalSaleAmount,
        purchaseQty: acc.purchaseQty + r.purchaseQty,
        totalPurchaseAmount: acc.totalPurchaseAmount + r.totalPurchaseAmount,
      }),
      { saleQty: 0, totalSaleAmount: 0, purchaseQty: 0, totalPurchaseAmount: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Sale/Purchase Report By Item Category\n';
    csv += `Party: ${partyNameFilter || 'All'}, From: ${fromDate} To: ${toDate}\n\n`;
    csv += 'Item Category,Sale Quantity,Total Sale Amount,Purchase Quantity,Total Purchase Amount\n';

    sortedData.forEach((row) => {
      csv += `"${row.category}",${row.saleQty},${row.totalSaleAmount},${row.purchaseQty},${row.totalPurchaseAmount}\n`;
    });

    if (sortedData.length > 0) {
      csv += `Total,${totals.saleQty},${totals.totalSaleAmount},${totals.purchaseQty},${totals.totalPurchaseAmount}\n`;
    }

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Sale_Purchase_By_Category_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Sale/Purchase Report By Item Category to Excel/CSV!');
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

      {/* TOP FILTERS BAR  */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      >
        <div className="flex items-center gap-1.5 bg-[#f7effa] border border-[#753c8d]/30 rounded-full px-3 py-1 shadow-2xs">
          <span className="text-slate-600 font-semibold text-xs">Party name:</span>
          <input
            type="text"
            value={partyNameFilter}
            onChange={(e) => setPartyNameFilter(e.target.value)}
            placeholder="Search party"
            className="w-28 text-xs font-medium text-slate-800 bg-transparent outline-none placeholder:text-slate-400"
          />
        </div>
      </ReportTopBarFilters>

      {/* SUB-HEADER: TITLE  */}
      <div className="px-6 py-2.5 border-b border-slate-200 bg-white select-none">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          SALE/PURCHASE REPORT BY ITEM CATEGORY
        </h2>
      </div>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
            <tr>
              {[
                { key: 'category', label: 'Item Category', minWidth: 380 },
                { key: 'saleQty', label: 'Sale Quantity', type: 'number', minWidth: 180, align: 'text-right' },
                { key: 'totalSaleAmount', label: 'Total Sale Amount', type: 'number', minWidth: 200, align: 'text-right' },
                { key: 'purchaseQty', label: 'Purchase Quantity', type: 'number', minWidth: 180, align: 'text-right' },
                { key: 'totalPurchaseAmount', label: 'Total Purchase Amount', type: 'number', minWidth: 200, align: 'text-right' },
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
              /* Clean blank row space */
              <tr>
                <td colSpan={5} className="py-28 text-center text-slate-400 font-medium">
                  {partyNameFilter ? 'No categories found for this party' : 'No sales or purchases recorded for any category'}
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr key={row.id != null ? `${row.id}-${idx}` : `cat-${idx}`} className="hover:bg-slate-50/80 transition text-xs">
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.category}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    {row.saleQty}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-900 font-medium">
                    ₹ {row.totalSaleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono ${row.purchaseQty < 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                    {row.purchaseQty}
                  </td>
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono ${row.totalPurchaseAmount < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                    {row.totalPurchaseAmount < 0 ? `- ₹ ${Math.abs(row.totalPurchaseAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : `₹ ${row.totalPurchaseAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                  </td>
                </tr>
              ))
            )}
          </tbody>

          {sortedData.length > 0 && (
            <tfoot className="sticky bottom-0 z-10 bg-white border-t border-slate-300 font-semibold text-xs text-slate-900 shadow-sm">
              <tr>
                <td className="py-2.5 px-3 border-r border-slate-200 font-bold">Total</td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                  {totals.saleQty}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                  ₹ {totals.totalSaleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                  {totals.purchaseQty}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                  ₹ {totals.totalPurchaseAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
