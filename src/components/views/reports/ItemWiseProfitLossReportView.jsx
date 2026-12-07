import {
  Check,
  Filter,
  Search
} from 'lucide-react';
import { useMemo, useState } from 'react';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets } from '../../../utils/dateUtils';
import useDocumentsWithLines, { itemMovements } from '../../../utils/documentLines';
import { buildItemProfitLoss } from '../../../utils/itemProfitLoss';
import itemsStorage from '../../../utils/itemsStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function ItemWiseProfitLossReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [itemsHavingSaleOnly, setItemsHavingSaleOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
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
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  // Item P&L from the document lines and the item list
  const docs = useDocumentsWithLines(['invoices', 'saleReturns', 'purchaseBills', 'purchaseReturns']);
  const itemsVersion = useStorageVersion(itemsStorage);
  const liveItemPnL = useMemo(
    () => buildItemProfitLoss(itemsStorage.getProducts() || [], itemMovements(docs), fromDate, toDate),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docs, itemsVersion, fromDate, toDate]
  );

  // Filtering
  const filteredData = useMemo(() => {
    return liveItemPnL.filter((row) => {
      if (itemsHavingSaleOnly && row.sale <= 0) {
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
  }, [liveItemPnL, itemsHavingSaleOnly, searchQuery, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('itemName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      itemName: 360,
      sale: 120,
      saleReturn: 140,
      purchase: 120,
      purchaseReturn: 160,
      openingStock: 120,
      closingStock: 120,
      taxReceivable: 120,
      taxPayable: 120,
      mfgCost: 110,
      consumptionCost: 130,
      netProfitLoss: 140,
    },
    'item_wise_profit_loss_widths'
  );

  // Totals
  const totalNetProfitLoss = useMemo(() => {
    return sortedData.reduce((acc, r) => acc + (Number(r.netProfitLoss) || 0), 0);
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Item Wise Profit And Loss Report\n';
    csv += `From: ${fromDate} To: ${toDate}\n\n`;
    csv += 'Item Name,Sale,Cr. Note / Sale Return,Purchase,Dr. Note / Purchase Return,Opening Stock,Closing Stock,Tax Receivable,Tax Payable,Mfg. Cost,Consumption Cost,Net Profit/Loss\n';

    sortedData.forEach((row) => {
      csv += `"${row.itemName}",${row.sale},${row.saleReturn},${row.purchase},${row.purchaseReturn},${row.openingStock},${row.closingStock},${row.taxReceivable},${row.taxPayable},${row.mfgCost},${row.consumptionCost},${row.netProfitLoss}\n`;
    });

    csv += `\nTotal Amount: ₹ ${totalNetProfitLoss.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Item_Wise_Profit_Loss_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Item Wise Profit & Loss to Excel/CSV!');
  };

  const handlePrint = () => {
    showToast('Preparing Item Wise Profit & Loss for print...');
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
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer bg-[#f7effa] border border-[#753c8d]/30 rounded-full px-3 py-1 shadow-2xs">
          <input
            type="checkbox"
            checked={itemsHavingSaleOnly}
            onChange={(e) => setItemsHavingSaleOnly(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
          />
          <span>Items Having Sale</span>
        </label>
      </ReportTopBarFilters>

      {/* SUB-HEADER: TITLE */}
      <div className="px-6 py-2.5 border-b border-slate-200 flex items-center justify-between bg-white select-none">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          DETAILS
        </h2>

        {/* Search */}
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search items..."
            className="w-full pl-8 pr-2 py-1 text-xs bg-white border border-slate-200 rounded outline-none focus:border-blue-400 text-slate-700"
          />
        </div>
      </div>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
            <tr>
              {[
                { key: 'itemName', label: 'Item Name', minWidth: 360 },
                { key: 'sale', label: 'Sale', type: 'number', minWidth: 120, align: 'text-right' },
                { key: 'saleReturn', label: 'Cr. Note / Sale Return', type: 'number', minWidth: 140, align: 'text-right' },
                { key: 'purchase', label: 'Purchase', type: 'number', minWidth: 120, align: 'text-right' },
                { key: 'purchaseReturn', label: 'Dr. Note / Purchase Return', type: 'number', minWidth: 160, align: 'text-right' },
                { key: 'openingStock', label: 'Opening Stock', type: 'number', minWidth: 120, align: 'text-right' },
                { key: 'closingStock', label: 'Closing Stock', type: 'number', minWidth: 120, align: 'text-right' },
                { key: 'taxReceivable', label: 'Tax Receivable', type: 'number', minWidth: 120, align: 'text-right' },
                { key: 'taxPayable', label: 'Tax Payable', type: 'number', minWidth: 120, align: 'text-right' },
                { key: 'mfgCost', label: 'Mfg. Cost', type: 'number', minWidth: 110, align: 'text-right' },
                { key: 'consumptionCost', label: 'Consumption Cost', type: 'number', minWidth: 130, align: 'text-right' },
                { key: 'netProfitLoss', label: 'Net Profit/Loss', type: 'number', minWidth: 140, align: 'text-right' },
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
                <td colSpan={12} className="py-24 text-center text-slate-400 font-medium">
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

                  {/* Sale */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    {row.sale}
                  </td>

                  {/* Cr. Note / Sale Return */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                    {row.saleReturn}
                  </td>

                  {/* Purchase */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                    {row.purchase}
                  </td>

                  {/* Dr. Note / Purchase Return */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    {row.purchaseReturn}
                  </td>

                  {/* Opening Stock */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                    {row.openingStock}
                  </td>

                  {/* Closing Stock */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                    {row.closingStock}
                  </td>

                  {/* Tax Receivable */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                    {row.taxReceivable}
                  </td>

                  {/* Tax Payable */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                    {row.taxPayable}
                  </td>

                  {/* Mfg. Cost */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                    {row.mfgCost}
                  </td>

                  {/* Consumption Cost */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                    {row.consumptionCost}
                  </td>

                  {/* Net Profit/Loss */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono font-semibold text-emerald-600">
                    ₹ {row.netProfitLoss.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* BOTTOM FOOTER: TOTAL AMOUNT  */}
      <div className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-end text-xs font-semibold select-none shadow-sm">
        <div className="text-slate-800 font-medium">
          Total Amount: <span className="text-emerald-600 font-mono font-bold text-sm">₹ {totalNetProfitLoss.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
        </div>
      </div>
    </div>
  );
}
