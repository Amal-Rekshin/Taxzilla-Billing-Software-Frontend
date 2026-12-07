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

import { documentTax, rateLabel } from '../../../utils/documentTax';
import salesStorage from '../../../utils/salesStorage';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function GstReportView() {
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
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [selectedParty, setSelectedParty] = useState(null);

  const handlePeriodSelect = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  const getDynamicGstData = (start = fromDate, end = toDate) => {
    const invoices = salesStorage.getSaleInvoices() || [];
    const purchases = salesStorage.getPurchaseBills() || [];
    const partyMap = new Map();

    invoices.forEach((inv) => {
      if (start && end && !isDateInRange(inv.date || inv.invoiceDate || inv.createdAt, start, end)) {
        return;
      }
      const pName = inv.party || inv.partyName || inv.customerName || 'Cash Sale';
      if (!partyMap.has(pName)) {
        partyMap.set(pName, { id: pName, partyName: pName, saleTax: 0, purchaseExpenseTax: 0, invoices: [] });
      }
      const entry = partyMap.get(pName);
      const t = documentTax(inv);
      const taxAmt = t.tax + t.cess;
      entry.saleTax += taxAmt;
      entry.invoices.push({
        invoiceNo: inv.docNo || inv.billNo || 'INV',
        date: inv.date || '',
        type: 'Sale',
        taxable: t.taxable,
        tax: taxAmt,
        gstRate: rateLabel(inv)
      });
    });

    purchases.forEach((bill) => {
      if (start && end && !isDateInRange(bill.date || bill.billDate || bill.createdAt, start, end)) {
        return;
      }
      const pName = bill.party || bill.partyName || 'Cash Purchase';
      if (!partyMap.has(pName)) {
        partyMap.set(pName, { id: pName, partyName: pName, saleTax: 0, purchaseExpenseTax: 0, invoices: [] });
      }
      const entry = partyMap.get(pName);
      const t = documentTax(bill);
      const taxAmt = t.tax + t.cess;
      entry.purchaseExpenseTax += taxAmt;
      entry.invoices.push({
        invoiceNo: bill.docNo || bill.billNo || 'BILL',
        date: bill.date || '',
        type: 'Purchase',
        taxable: t.taxable,
        tax: taxAmt,
        gstRate: rateLabel(bill)
      });
    });

    return Array.from(partyMap.values());
  };

  const [taxData, setTaxData] = useState(() => getDynamicGstData(fromDate, toDate));

  useEffect(() => {
    const handleUpdate = () => {
      setTaxData(getDynamicGstData(fromDate, toDate));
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
    return taxData.filter((row) => {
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
  }, [taxData, searchQuery, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('partyName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      partyName: 480,
      saleTax: 360,
      purchaseExpenseTax: 360,
    },
    'gst_report_col_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        saleTax: acc.saleTax + (Number(r.saleTax) || 0),
        purchaseExpenseTax: acc.purchaseExpenseTax + (Number(r.purchaseExpenseTax) || 0),
      }),
      { saleTax: 0, purchaseExpenseTax: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'GST TAX REPORT\n';
    csv += `Period: ${fromDate} to ${toDate}\n\n`;
    csv += 'Party Name,Sale Tax,Purchase /Expense Tax\n';

    sortedData.forEach((row) => {
      csv += `"${row.partyName}",${row.saleTax.toFixed(2)},${row.purchaseExpenseTax.toFixed(2)}\n`;
    });

    csv += `\nTotal,${totals.saleTax.toFixed(2)},${totals.purchaseExpenseTax.toFixed(2)}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `GST_Tax_Report_${fromDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported GST Tax Report to Excel/CSV!');
  };

  // Print
  const handlePrint = () => {
    showToast('Preparing GST Tax Report for print...');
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
        onPeriodChange={handlePeriodSelect}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* TITLE BAR */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between">
        <h2 className="text-xs font-bold text-slate-800 tracking-wider uppercase">
          GST TAX REPORT
        </h2>
        {taxData.length > 1 && (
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

              {/* Sale Tax */}
              <th
                style={{
                  width: colWidths.saleTax ? `${colWidths.saleTax}px` : undefined,
                  minWidth: colWidths.saleTax ? `${colWidths.saleTax}px` : '220px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('saleTax')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Sale Tax</span>
                    <TableSortIcon columnKey="saleTax" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'saleTax' ? null : 'saleTax')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.saleTax ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'saleTax' && (
                  <CommonTableColumnFilter
                    columnKey="saleTax"
                    title="Sale Tax"
                    filterType="number"
                    currentFilter={colFilters.saleTax}
                    onApply={(f) => setColFilters({ ...colFilters, saleTax: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.saleTax;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('saleTax', e, 150)} />
              </th>

              {/* Purchase /Expense Tax */}
              <th
                style={{
                  width: colWidths.purchaseExpenseTax ? `${colWidths.purchaseExpenseTax}px` : undefined,
                  minWidth: colWidths.purchaseExpenseTax ? `${colWidths.purchaseExpenseTax}px` : '240px',
                }}
                className="py-2.5 px-6 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('purchaseExpenseTax')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Purchase /Expense Tax</span>
                    <TableSortIcon columnKey="purchaseExpenseTax" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'purchaseExpenseTax' ? null : 'purchaseExpenseTax')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.purchaseExpenseTax ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'purchaseExpenseTax' && (
                  <CommonTableColumnFilter
                    columnKey="purchaseExpenseTax"
                    title="Purchase / Expense Tax"
                    filterType="number"
                    currentFilter={colFilters.purchaseExpenseTax}
                    onApply={(f) => setColFilters({ ...colFilters, purchaseExpenseTax: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.purchaseExpenseTax;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('purchaseExpenseTax', e, 150)} />
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-20 text-center text-slate-400 text-xs">
                  No tax records found for the selected period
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
                    ₹ {row.saleTax.toFixed(2)}
                  </td>
                  <td className="py-2 px-6 text-right font-mono text-slate-700">
                    ₹ {row.purchaseExpenseTax.toFixed(2)}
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
            Total Tax In: ₹ {totals.saleTax.toFixed(2)}
          </span>
        </div>
        <div className="text-right">
          <span className="text-rose-600 font-bold text-xs">
            Total Tax Out: ₹ {totals.purchaseExpenseTax.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Party GST Invoice Modal */}
      {selectedParty && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              GST Breakdown: {selectedParty.partyName}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Invoice-wise Tax In (Sales) & Tax Out (Purchases)
            </p>

            <div className="border border-slate-200 rounded-lg overflow-hidden mb-4">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 text-left">Invoice No</th>
                    <th className="py-2 px-3 text-left">Date</th>
                    <th className="py-2 px-3 text-left">Rate</th>
                    <th className="py-2 px-3 text-right">Taxable</th>
                    <th className="py-2 px-3 text-right">Tax Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedParty.invoices?.map((inv, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-medium text-slate-800">{inv.invoiceNo}</td>
                      <td className="py-2 px-3 text-slate-600">{inv.date}</td>
                      <td className="py-2 px-3 font-mono text-slate-700">{inv.gstRate}</td>
                      <td className="py-2 px-3 text-right font-mono text-slate-700">₹ {inv.taxable.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                        ₹ {inv.tax.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center text-xs border-t border-slate-100 pt-3">
              <div className="space-y-0.5">
                <div className="text-emerald-600 font-semibold">Tax In: ₹ {selectedParty.saleTax.toFixed(2)}</div>
                <div className="text-rose-600 font-semibold">Tax Out: ₹ {selectedParty.purchaseExpenseTax.toFixed(2)}</div>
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
