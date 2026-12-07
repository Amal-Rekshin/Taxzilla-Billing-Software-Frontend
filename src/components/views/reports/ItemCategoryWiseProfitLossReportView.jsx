import {
  Check,
  ChevronDown
} from 'lucide-react';
import { useMemo, useState } from 'react';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets } from '../../../utils/dateUtils';
import useDocumentsWithLines, { itemMovements, movementsByProduct } from '../../../utils/documentLines';
import itemsStorage from '../../../utils/itemsStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function ItemCategoryWiseProfitLossReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [activeItemsFilter, setActiveItemsFilter] = useState('Active Items');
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

  // Live category profit loss data
  const docs = useDocumentsWithLines(['invoices', 'purchaseBills']);
  const itemsVersion = useStorageVersion(itemsStorage);
  const categoriesData = useMemo(
    () => itemsStorage.getCategoryWiseProfitLossSummary(fromDate, toDate, movementsByProduct(itemMovements(docs))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docs, fromDate, toDate, itemsVersion]
  );

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      category: 320,
      totalSale: 180,
      totalPurchase: 180,
      grossProfit: 180,
      netProfit: 180,
    },
    'item_cat_profit_loss_widths'
  );

  const { sortConfig, handleSort, sortItems } = useTableSort('category', 'asc');
  const sortedData = useMemo(() => sortItems(categoriesData), [categoriesData, sortItems]);

  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        totalSale: acc.totalSale + (Number(r.totalSale) || 0),
        totalPurchase: acc.totalPurchase + (Number(r.totalPurchase) || 0),
        grossProfit: acc.grossProfit + (Number(r.grossProfit) || 0),
        netProfit: acc.netProfit + (Number(r.netProfit) || 0),
      }),
      { totalSale: 0, totalPurchase: 0, grossProfit: 0, netProfit: 0 }
    );
  }, [sortedData]);

  const handleExportExcel = () => {
    let csv = 'Item Category Wise Profit And Loss Report\n';
    csv += `Period: ${period} (${fromDate} to ${toDate}), Filter: ${activeItemsFilter}\n\n`;
    csv += 'Category,Total Sale,Total Purchase,Gross Profit/Loss,Net Profit/Loss\n';

    sortedData.forEach((row) => {
      csv += `"${row.category}",${row.totalSale},${row.totalPurchase},${row.grossProfit},${row.netProfit}\n`;
    });

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Item_Category_Profit_Loss_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Item Category Wise Profit & Loss to Excel/CSV!');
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
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      >
        <div className="relative inline-block bg-[#f7effa] border border-[#753c8d]/30 rounded-full px-3 py-1 shadow-2xs">
          <select
            value={activeItemsFilter}
            onChange={(e) => setActiveItemsFilter(e.target.value)}
            className="appearance-none bg-transparent pr-5 text-xs font-semibold text-slate-800 outline-none cursor-pointer"
          >
            <option value="Active Items">Active Items</option>
            <option value="All Items">All Items</option>
            <option value="Inactive Items">Inactive Items</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </ReportTopBarFilters>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        {sortedData.length === 0 ? (
          /* EMPTY STATE */
          <div className="flex-1 flex flex-col items-center justify-center p-8 select-none">
            {/* Blue circle illustration with document cards */}
            <div className="relative mb-6">
              <div className="w-24 h-24 rounded-full bg-sky-100 flex items-center justify-center shadow-xs">
                {/* Stacked cards graphic */}
                <div className="w-14 h-12 bg-white rounded-md shadow-sm border border-sky-200 flex flex-col p-1.5 space-y-1 relative">
                  <div className="flex items-center gap-1">
                    <div className="w-2.5 h-2.5 rounded bg-sky-500" />
                    <div className="w-6 h-1 bg-sky-300 rounded" />
                  </div>
                  <div className="w-full h-2.5 bg-sky-500 rounded-sm" />
                  <div className="w-full h-1 bg-sky-200 rounded" />
                </div>
              </div>
            </div>

            <h3 className="text-sm font-bold text-slate-800">
              No Categories to Show
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              You haven't added any categories yet.
            </p>
          </div>
        ) : (
          <table className="min-w-full w-max text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
              <tr>
                {[
                  { key: 'category', label: 'Category', minWidth: 320 },
                  { key: 'totalSale', label: 'Total Sale', type: 'number', minWidth: 180, align: 'text-right' },
                  { key: 'totalPurchase', label: 'Total Purchase', type: 'number', minWidth: 180, align: 'text-right' },
                  { key: 'grossProfit', label: 'Gross Profit/Loss', type: 'number', minWidth: 180, align: 'text-right' },
                  { key: 'netProfit', label: 'Net Profit/Loss', type: 'number', minWidth: 180, align: 'text-right' },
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
                    </div>
                    <ResizeHandle onMouseDown={(e) => handleResizeStart(col.key, e, col.minWidth)} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {sortedData.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/80 transition text-xs">
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.category}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    ₹ {row.totalSale.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    ₹ {row.totalPurchase.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-emerald-600 font-medium">
                    ₹ {row.grossProfit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-emerald-600 font-bold">
                    ₹ {row.netProfit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
            {sortedData.length > 0 && (
              <tfoot className="sticky bottom-0 z-10 bg-white border-t border-slate-300 font-semibold text-xs text-slate-900 shadow-sm">
                <tr>
                  <td className="py-2.5 px-3 border-r border-slate-200 font-bold">Total</td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                    ₹ {totals.totalSale.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                    ₹ {totals.totalPurchase.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className={`py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold ${totals.grossProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    ₹ {totals.grossProfit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className={`py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold ${totals.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    ₹ {totals.netProfit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </div>
    </div>
  );
}
