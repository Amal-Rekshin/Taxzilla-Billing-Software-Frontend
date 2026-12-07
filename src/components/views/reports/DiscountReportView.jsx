import {
  Check,
  Filter,
  Search
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';

import { documentDiscount } from '../../../utils/documentTax';
import salesStorage from '../../../utils/salesStorage';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function DiscountReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [selectedParty, setSelectedParty] = useState(null);

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  const getDynamicDiscountData = (start = fromDate, end = toDate) => {
    const invoices = salesStorage.getSaleInvoices() || [];
    const purchases = salesStorage.getPurchaseBills() || [];
    const partyMap = new Map();

    invoices.forEach((inv) => {
      if (start && end && !isDateInRange(inv.date || inv.invoiceDate || inv.createdAt, start, end)) {
        return;
      }
      const pName = inv.party || inv.partyName || inv.customerName || 'Cash Sale';
      if (!partyMap.has(pName)) {
        partyMap.set(pName, { id: pName, partyName: pName, saleDiscount: 0, purchaseDiscount: 0, bills: [] });
      }
      const entry = partyMap.get(pName);
      const disc = documentDiscount(inv);
      entry.saleDiscount += disc;
      entry.bills.push({
        billNo: inv.docNo || inv.billNo || 'INV',
        date: inv.date || '',
        type: 'Sale',
        amount: parseFloat(String(inv.total || 0).replace(/[^0-9.]/g, '')) || 0,
        discount: disc
      });
    });

    purchases.forEach((bill) => {
      if (start && end && !isDateInRange(bill.date || bill.billDate || bill.createdAt, start, end)) {
        return;
      }
      const pName = bill.party || bill.partyName || 'Cash Purchase';
      if (!partyMap.has(pName)) {
        partyMap.set(pName, { id: pName, partyName: pName, saleDiscount: 0, purchaseDiscount: 0, bills: [] });
      }
      const entry = partyMap.get(pName);
      const disc = documentDiscount(bill);
      entry.purchaseDiscount += disc;
      entry.bills.push({
        billNo: bill.docNo || bill.billNo || 'BILL',
        date: bill.date || '',
        type: 'Purchase',
        amount: parseFloat(String(bill.total || 0).replace(/[^0-9.]/g, '')) || 0,
        discount: disc
      });
    });

    return Array.from(partyMap.values());
  };

  const [discountData, setDiscountData] = useState(() => getDynamicDiscountData(fromDate, toDate));

  useEffect(() => {
    const handleUpdate = () => {
      setDiscountData(getDynamicDiscountData(fromDate, toDate));
    };
    handleUpdate();
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
  }, [fromDate, toDate]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Filtered Data
  const filteredData = useMemo(() => {
    return discountData.filter((row) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!row.partyName.toLowerCase().includes(q)) return false;
      }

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
  }, [discountData, searchQuery, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('partyName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      partyName: 480,
      saleDiscount: 360,
      purchaseDiscount: 360,
    },
    'discount_report_col_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        saleDiscount: acc.saleDiscount + (Number(r.saleDiscount) || 0),
        purchaseDiscount: acc.purchaseDiscount + (Number(r.purchaseDiscount) || 0),
      }),
      { saleDiscount: 0, purchaseDiscount: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'DISCOUNT REPORT\n';
    csv += `Period: ${fromDate} to ${toDate}\n\n`;
    csv += 'Party Name,Sale Discount,Purchase / Expense Discount\n';

    sortedData.forEach((row) => {
      csv += `"${row.partyName}",${row.saleDiscount.toFixed(2)},${row.purchaseDiscount.toFixed(2)}\n`;
    });

    csv += `\nTotal,${totals.saleDiscount.toFixed(2)},${totals.purchaseDiscount.toFixed(2)}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Discount_Report_${fromDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Discount Report to Excel/CSV!');
  };

  // Print
  const handlePrint = () => {
    showToast('Preparing Discount Report for print...');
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
      />

      {/* TITLE BAR */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between">
        <h2 className="text-xs font-bold text-slate-800 tracking-wider uppercase">
          DISCOUNT REPORT
        </h2>
        {discountData.length > 1 && (
          <div className="relative w-48">
            <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search party..."
              className="w-full pl-7 pr-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>
        )}
      </div>

      {/* TABLE CONTAINER WITH UNBOUNDED RESIZING */}
      <div className="flex-1 overflow-auto bg-white relative">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="bg-[#f8fafc] text-slate-600 font-medium sticky top-0 z-20 border-b border-slate-200 select-none">
            <tr>
              {/* Party Name */}
              <th
                style={{
                  width: colWidths.partyName ? `${colWidths.partyName}px` : undefined,
                  minWidth: colWidths.partyName ? `${colWidths.partyName}px` : '300px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group font-normal text-slate-600"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('partyName')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Party Name</span>
                    <TableSortIcon columnKey="partyName" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'partyName' ? null : 'partyName')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.partyName ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'partyName' && (
                  <CommonTableColumnFilter
                    columnKey="partyName"
                    title="Party Name"
                    filterType="text"
                    currentFilter={colFilters.partyName}
                    onApply={(f) => setColFilters({ ...colFilters, partyName: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.partyName;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('partyName', e, 200)} />
              </th>

              {/* Sale Discount */}
              <th
                style={{
                  width: colWidths.saleDiscount ? `${colWidths.saleDiscount}px` : undefined,
                  minWidth: colWidths.saleDiscount ? `${colWidths.saleDiscount}px` : '220px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('saleDiscount')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Sale Discount</span>
                    <TableSortIcon columnKey="saleDiscount" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'saleDiscount' ? null : 'saleDiscount')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.saleDiscount ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'saleDiscount' && (
                  <CommonTableColumnFilter
                    columnKey="saleDiscount"
                    title="Sale Discount"
                    filterType="number"
                    currentFilter={colFilters.saleDiscount}
                    onApply={(f) => setColFilters({ ...colFilters, saleDiscount: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.saleDiscount;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('saleDiscount', e, 150)} />
              </th>

              {/* Purchase / Expense Discount */}
              <th
                style={{
                  width: colWidths.purchaseDiscount ? `${colWidths.purchaseDiscount}px` : undefined,
                  minWidth: colWidths.purchaseDiscount ? `${colWidths.purchaseDiscount}px` : '240px',
                }}
                className="py-2.5 px-6 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('purchaseDiscount')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Purchase / Expense Discount</span>
                    <TableSortIcon columnKey="purchaseDiscount" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'purchaseDiscount' ? null : 'purchaseDiscount')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.purchaseDiscount ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'purchaseDiscount' && (
                  <CommonTableColumnFilter
                    columnKey="purchaseDiscount"
                    title="Purchase / Expense Discount"
                    filterType="number"
                    currentFilter={colFilters.purchaseDiscount}
                    onApply={(f) => setColFilters({ ...colFilters, purchaseDiscount: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.purchaseDiscount;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('purchaseDiscount', e, 150)} />
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length > 0 ? (
              <tr>
                <td colSpan={3} className="py-20 text-center text-slate-400 text-xs">
                  No discount records found for the selected period
                </td>
              </tr>
            ) : (
              sortedData.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => setSelectedParty(row)}
                  className="hover:bg-slate-50/80 transition text-xs cursor-pointer group"
                >
                  <td className="py-2 px-6 border-r border-slate-100 font-medium text-slate-800">
                    <span className="group-hover:text-blue-600 transition">{row.partyName}</span>
                  </td>
                  <td className="py-2 px-6 border-r border-slate-100 text-right font-mono text-slate-700">
                    ₹ {row.saleDiscount.toFixed(2)}
                  </td>
                  <td className="py-2 px-6 text-right font-mono text-slate-700">
                    ₹ {row.purchaseDiscount.toFixed(2)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER BAR WITH COLORED TOTALS */}
      <div className="px-8 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between text-xs select-none">
        <div className="flex-1 text-center">
          <span className="text-emerald-600 font-bold text-xs">
            Total Sale Discount: ₹ {totals.saleDiscount.toFixed(2)}
          </span>
        </div>
        <div className="text-right">
          <span className="text-rose-600 font-bold text-xs">
            Total Purchase Discount: ₹ {totals.purchaseDiscount.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Party Breakdown Modal */}
      {selectedParty && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Discount Details: {selectedParty.partyName}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Breakdown of discounts given or received
            </p>

            <div className="border border-slate-200 rounded-lg overflow-hidden mb-4">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 text-left">Bill / Ref</th>
                    <th className="py-2 px-3 text-left">Date</th>
                    <th className="py-2 px-3 text-left">Type</th>
                    <th className="py-2 px-3 text-right">Discount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedParty.bills?.map((b, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-medium text-slate-800">{b.billNo}</td>
                      <td className="py-2 px-3 text-slate-600">{b.date}</td>
                      <td className="py-2 px-3">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${b.type === 'Sale' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'
                          }`}>
                          {b.type}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                        ₹ {b.discount.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center text-xs border-t border-slate-100 pt-3">
              <div className="space-y-0.5">
                <div className="text-emerald-600 font-semibold">Sale Disc: ₹ {selectedParty.saleDiscount.toFixed(2)}</div>
                <div className="text-rose-600 font-semibold">Purchase Disc: ₹ {selectedParty.purchaseDiscount.toFixed(2)}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedParty(null)}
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
