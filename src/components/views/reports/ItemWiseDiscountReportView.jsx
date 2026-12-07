import {
  Check,
  ChevronDown,
  Filter
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import useDocumentsWithLines, { itemMovements, movementsByProduct } from '../../../utils/documentLines';
import itemsStorage from '../../../utils/itemsStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function ItemWiseDiscountReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const [itemNameFilter, setItemNameFilter] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [partyFilter, setPartyFilter] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    if (presets[val]) {
      setFromDate(presets[val].startDisplay);
      setToDate(presets[val].endDisplay);
    }
  };

  const [categories, setCategories] = useState(() => itemsStorage.getCategories());

  const docs = useDocumentsWithLines(['invoices']);
  const itemsVersion = useStorageVersion(itemsStorage);

  useEffect(() => {
    setCategories(itemsStorage.getCategories());
  }, [itemsVersion]);

  // Quantity, sale amount and the discount really given, from the invoice lines.
  const itemsData = useMemo(() => {
    const movementsOf = movementsByProduct(itemMovements(docs));
    return (itemsStorage.getProducts() || []).map((prod) => {
      const sales = movementsOf(prod).filter((m) => m.type === 'Sale' && (!fromDate || !toDate || isDateInRange(m.date, fromDate, toDate)));
      const sum = (k) => sales.reduce((t, m) => t + m[k], 0);
      const totalDiscAmount = sum('discount');
      const gross = sales.reduce((t, m) => t + m.qty * m.price, 0);
      return {
        id: prod.id,
        itemName: prod.name,
        category: prod.category || 'General',
        party: Array.from(new Set(sales.map((m) => m.party).filter(Boolean))).join(', '),
        totalQtySold: sum('qty'),
        totalSaleAmount: sum('amount'),
        totalDiscAmount,
        avgDisc: gross > 0 ? Math.round((totalDiscAmount / gross) * 10000) / 100 : 0,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docs, itemsVersion, fromDate, toDate]);

  // Filtering
  const filteredData = useMemo(() => {
    return itemsData.filter((row) => {
      if (itemNameFilter.trim() && !row.itemName.toLowerCase().includes(itemNameFilter.toLowerCase())) {
        return false;
      }
      if (selectedCategory !== 'All Categories' && row.category !== selectedCategory) {
        return false;
      }
      if (partyFilter.trim() && !row.party?.toLowerCase().includes(partyFilter.toLowerCase())) {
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
  }, [itemsData, itemNameFilter, selectedCategory, partyFilter, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('itemName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 50,
      itemName: 260,
      totalQtySold: 160,
      totalSaleAmount: 180,
      totalDiscAmount: 180,
      avgDisc: 140,
      details: 120,
    },
    'item_wise_discount_widths'
  );

  // Totals
  const totalSaleAmount = useMemo(() => {
    return sortedData.reduce((acc, r) => acc + (Number(r.totalSaleAmount) || 0), 0);
  }, [sortedData]);

  const totalDiscountAmount = useMemo(() => {
    return sortedData.reduce((acc, r) => acc + (Number(r.totalDiscAmount) || 0), 0);
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Item Wise Discount Report\n';
    csv += `Period: ${period} (${fromDate} to ${toDate}), Firm: ${selectedFirm}\n\n`;
    csv += '#,ITEM NAME,TOTAL QTY SOLD,TOTAL SALE AMOUNT,TOTAL DISC. AMOUNT,AVG. DISC. (%)\n';

    sortedData.forEach((row, idx) => {
      csv += `${idx + 1},"${row.itemName}",${row.totalQtySold},${row.totalSaleAmount},${row.totalDiscAmount},${row.avgDisc}%\n`;
    });

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Item_Wise_Discount_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Item Wise Discount to Excel/CSV!');
  };

  const handlePrint = () => {
    showToast('Preparing Item Wise Discount for print...');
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
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUB-HEADER: TITLE & 3 FILTER INPUTS */}
      <div className="px-6 py-3 border-b border-slate-200 bg-white select-none space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          Item Wise Discount
        </h2>

        <div className="flex flex-wrap items-center gap-6 text-xs">
          {/* ITEM NAME */}
          <div className="flex items-center gap-2">
            <span className="text-slate-500 uppercase font-semibold text-[10px] tracking-wider">ITEM NAME</span>
            <input
              type="text"
              value={itemNameFilter}
              onChange={(e) => setItemNameFilter(e.target.value)}
              placeholder=""
              className="w-36 px-2.5 py-1 text-xs border border-slate-300 rounded outline-none focus:border-blue-400 text-slate-800"
            />
          </div>

          {/* All Categories Dropdown */}
          <div className="relative inline-block">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="appearance-none bg-white border border-slate-300 rounded px-3 py-1 pr-7 text-xs font-medium text-slate-700 outline-none hover:border-slate-400 shadow-2xs cursor-pointer"
            >
              <option value="All Categories">All Categories</option>
              {categories.map((c, idx) => (
                <option key={c.id != null ? `${c.id}-${idx}` : `cat-${idx}`} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Party filter */}
          <input
            type="text"
            value={partyFilter}
            onChange={(e) => setPartyFilter(e.target.value)}
            placeholder="Party filter"
            className="w-36 px-2.5 py-1 text-xs border border-slate-300 rounded outline-none focus:border-blue-400 text-slate-800 placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase select-none shadow-2xs">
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
                { key: 'itemName', label: 'ITEM NAME', minWidth: 260 },
                { key: 'totalQtySold', label: 'TOTAL QTY SOLD', type: 'number', minWidth: 160, align: 'text-right' },
                { key: 'totalSaleAmount', label: 'TOTAL SALE AMOUNT', type: 'number', minWidth: 180, align: 'text-right' },
                { key: 'totalDiscAmount', label: 'TOTAL DISC. AMOUNT', type: 'number', minWidth: 180, align: 'text-right' },
                { key: 'avgDisc', label: 'AVG. DISC. (%)', type: 'number', minWidth: 140, align: 'text-right' },
                { key: 'details', label: 'Details', minWidth: 120, align: 'text-center' },
              ].map((col) => (
                <th
                  key={col.key}
                  style={{
                    width: colWidths[col.key] ? `${colWidths[col.key]}px` : undefined,
                    minWidth: colWidths[col.key] ? `${colWidths[col.key]}px` : `${col.minWidth}px`,
                  }}
                  className={`py-2.5 px-3 border-r border-slate-200 relative group ${col.align || 'text-left'}`}
                >
                  <div className={`flex items-center gap-1.5 ${col.align === 'text-right' ? 'justify-end' : col.align === 'text-center' ? 'justify-center' : 'justify-between'}`}>
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSort(col.key)}
                    >
                      {col.label}
                      <TableSortIcon sortConfig={sortConfig} colKey={col.key} />
                    </span>

                    {col.key !== 'details' && (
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
                    )}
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
              /* Centered 'No items'*/
              <tr>
                <td colSpan={7} className="py-36 text-center text-slate-500 font-medium text-xs">
                  No items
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
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    {row.totalQtySold}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-900 font-medium">
                    ₹ {row.totalSaleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    ₹ {row.totalDiscAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                    {row.avgDisc}%
                  </td>
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 text-blue-600 font-medium cursor-pointer hover:underline">
                    View
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* BOTTOM SUMMARY FOOTER */}
      <div className="px-6 py-3 border-t border-slate-200 bg-white select-none space-y-0.5 text-xs text-slate-700 shadow-sm">
        <div className="font-semibold text-slate-900 text-xs">Summary</div>
        <div>
          Total Sale Amount: <span className="font-mono">{sortedData.length > 0 ? `₹ ${totalSaleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}</span>
        </div>
        <div>
          Total Discount amount: <span className="font-mono">{sortedData.length > 0 ? `₹ ${totalDiscountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}</span>
        </div>
      </div>
    </div>
  );
}
