import {
  Check,
  Filter,
  RefreshCw,
  Search
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import useDocumentsWithLines from '../../../utils/documentLines';
import { taxByRate } from '../../../utils/documentTax';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function GstRateReportView() {
  const defaultDates = useMemo(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] || { startDisplay: formatDateDisplay(new Date()), endDisplay: formatDateDisplay(new Date()) };
  }, []);

  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => defaultDates.startDisplay);
  const [toDate, setToDate] = useState(() => defaultDates.endDisplay);
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [selectedRate, setSelectedRate] = useState(null);

  const handlePeriodSelect = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  const { invoices, purchaseBills } = useDocumentsWithLines(['invoices', 'purchaseBills']);

  // One row per tax (IGST, CGST, SGST) and rate, from the amounts stored on the lines.
  const rateData = useMemo(() => {
    const taxes = new Map();
    const add = (doc, side) => {
      if (fromDate && toDate && !isDateInRange(doc.date || doc.invoiceDate || doc.billDate || doc.createdAt, fromDate, toDate)) return;
      taxByRate(doc).forEach((g) => {
        const parts = g.igst > 0 ? [['IGST', g.rate, g.igst, 'Integrated']] : [];
        if (g.cgst + g.sgst > 0 || g.igst === 0) {
          parts.push(['SGST', g.rate / 2, g.sgst, 'State'], ['CGST', g.rate / 2, g.cgst, 'Central']);
        }
        parts.forEach(([kind, rate, tax, label]) => {
          const key = `${kind}@${rate}%`;
          const row = taxes.get(key) || {
            id: key, taxName: key, taxPercent: `${rate}%`, percentValue: rate,
            taxableSaleAmount: 0, taxIn: 0, taxablePurchaseAmount: 0, taxOut: 0, description: `${label} GST @ ${rate}%`,
          };
          if (side === 'sale') {
            row.taxableSaleAmount += g.taxable;
            row.taxIn += tax;
          } else {
            row.taxablePurchaseAmount += g.taxable;
            row.taxOut += tax;
          }
          taxes.set(key, row);
        });
      });
    };
    invoices.forEach((d) => add(d, 'sale'));
    purchaseBills.forEach((d) => add(d, 'purchase'));
    return Array.from(taxes.values());
  }, [invoices, purchaseBills, fromDate, toDate]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleToggleSampleData = () => {
    Promise.resolve(salesStorage.syncFromBackend?.())
      .then(() => showToast('Refreshed live GST rate data!'))
      .catch(() => showToast('Could not refresh. Please try again.'));
  };

  // Filtered Data
  const filteredData = useMemo(() => {
    return rateData.filter((row) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!row.taxName.toLowerCase().includes(q)) return false;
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
  }, [rateData, searchQuery, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('taxName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      taxName: 240,
      taxPercent: 140,
      taxableSaleAmount: 220,
      taxIn: 180,
      taxablePurchaseAmount: 260,
      taxOut: 180,
    },
    'gst_rate_report_col_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        taxIn: acc.taxIn + (Number(r.taxIn) || 0),
        taxOut: acc.taxOut + (Number(r.taxOut) || 0),
        saleTaxable: acc.saleTaxable + (Number(r.taxableSaleAmount) || 0),
        purchaseTaxable: acc.purchaseTaxable + (Number(r.taxablePurchaseAmount) || 0),
      }),
      { taxIn: 0, taxOut: 0, saleTaxable: 0, purchaseTaxable: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'GST TAX RATE REPORT\n';
    csv += `Period: ${fromDate} to ${toDate}\n\n`;
    csv += 'Tax Name,Tax Percent,Taxable Sale Amount,Tax In,Taxable Purchase/Expense Amount,Tax Out\n';

    sortedData.forEach((row) => {
      csv += `"${row.taxName}","${row.taxPercent}",${row.taxableSaleAmount.toFixed(2)},${row.taxIn.toFixed(2)},${row.taxablePurchaseAmount.toFixed(2)},${row.taxOut.toFixed(2)}\n`;
    });

    csv += `\nTotal,,${totals.saleTaxable.toFixed(2)},${totals.taxIn.toFixed(2)},${totals.purchaseTaxable.toFixed(2)},${totals.taxOut.toFixed(2)}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `GST_Tax_Rate_Report_${fromDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported GST Tax Rate Report to Excel/CSV!');
  };

  // Print
  const handlePrint = () => {
    showToast('Preparing GST Tax Rate Report for print...');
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
        extraActions={
          <button
            type="button"
            onClick={handleToggleSampleData}
            title="Toggle additional GST rate slabs"
            className="text-[11px] text-[#753c8d] hover:text-[#5a2e6d] font-semibold flex items-center gap-1 px-3 py-1.5 rounded-full hover:bg-purple-50 transition cursor-pointer border border-[#753c8d]/30 shadow-2xs"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{rateData.length > 2 ? 'Reset View' : 'Sample Slabs'}</span>
          </button>
        }
      />

      {/* TITLE BAR  */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between">
        <h2 className="text-xs font-bold text-slate-800 tracking-wider uppercase">
          GST TAX RATE REPORT
        </h2>
        {rateData.length > 2 && (
          <div className="relative w-48">
            <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tax rate..."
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
              {/* Tax Name */}
              <th
                style={{
                  width: colWidths.taxName ? `${colWidths.taxName}px` : undefined,
                  minWidth: colWidths.taxName ? `${colWidths.taxName}px` : '200px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group font-normal text-slate-600"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('taxName')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Tax Name</span>
                    <TableSortIcon columnKey="taxName" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'taxName' ? null : 'taxName')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.taxName ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'taxName' && (
                  <CommonTableColumnFilter
                    columnKey="taxName"
                    title="Tax Name"
                    filterType="text"
                    currentFilter={colFilters.taxName}
                    onApply={(f) => setColFilters({ ...colFilters, taxName: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.taxName;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('taxName', e, 150)} />
              </th>

              {/* Tax Percent */}
              <th
                style={{
                  width: colWidths.taxPercent ? `${colWidths.taxPercent}px` : undefined,
                  minWidth: colWidths.taxPercent ? `${colWidths.taxPercent}px` : '120px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group text-center font-normal text-slate-600"
              >
                <div className="flex items-center justify-center gap-1">
                  <div
                    onClick={() => handleSort('percentValue')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Tax Percent</span>
                    <TableSortIcon columnKey="percentValue" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'percentValue' ? null : 'percentValue')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.percentValue ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'percentValue' && (
                  <CommonTableColumnFilter
                    columnKey="percentValue"
                    title="Tax Percent"
                    filterType="number"
                    currentFilter={colFilters.percentValue}
                    onApply={(f) => setColFilters({ ...colFilters, percentValue: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.percentValue;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('taxPercent', e, 100)} />
              </th>

              {/* Taxable Sale Amount */}
              <th
                style={{
                  width: colWidths.taxableSaleAmount ? `${colWidths.taxableSaleAmount}px` : undefined,
                  minWidth: colWidths.taxableSaleAmount ? `${colWidths.taxableSaleAmount}px` : '200px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('taxableSaleAmount')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Taxable Sale Amount</span>
                    <TableSortIcon columnKey="taxableSaleAmount" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'taxableSaleAmount' ? null : 'taxableSaleAmount')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.taxableSaleAmount ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'taxableSaleAmount' && (
                  <CommonTableColumnFilter
                    columnKey="taxableSaleAmount"
                    title="Taxable Sale Amount"
                    filterType="number"
                    currentFilter={colFilters.taxableSaleAmount}
                    onApply={(f) => setColFilters({ ...colFilters, taxableSaleAmount: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.taxableSaleAmount;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('taxableSaleAmount', e, 150)} />
              </th>

              {/* Tax In */}
              <th
                style={{
                  width: colWidths.taxIn ? `${colWidths.taxIn}px` : undefined,
                  minWidth: colWidths.taxIn ? `${colWidths.taxIn}px` : '150px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('taxIn')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Tax In</span>
                    <TableSortIcon columnKey="taxIn" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'taxIn' ? null : 'taxIn')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.taxIn ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'taxIn' && (
                  <CommonTableColumnFilter
                    columnKey="taxIn"
                    title="Tax In"
                    filterType="number"
                    currentFilter={colFilters.taxIn}
                    onApply={(f) => setColFilters({ ...colFilters, taxIn: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.taxIn;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('taxIn', e, 120)} />
              </th>

              {/* Taxable Purchase/Expense Amount */}
              <th
                style={{
                  width: colWidths.taxablePurchaseAmount ? `${colWidths.taxablePurchaseAmount}px` : undefined,
                  minWidth: colWidths.taxablePurchaseAmount ? `${colWidths.taxablePurchaseAmount}px` : '240px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('taxablePurchaseAmount')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Taxable Purchase/Expense Amount</span>
                    <TableSortIcon columnKey="taxablePurchaseAmount" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'taxablePurchaseAmount' ? null : 'taxablePurchaseAmount')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.taxablePurchaseAmount ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'taxablePurchaseAmount' && (
                  <CommonTableColumnFilter
                    columnKey="taxablePurchaseAmount"
                    title="Taxable Purchase/Expense Amount"
                    filterType="number"
                    currentFilter={colFilters.taxablePurchaseAmount}
                    onApply={(f) => setColFilters({ ...colFilters, taxablePurchaseAmount: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.taxablePurchaseAmount;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('taxablePurchaseAmount', e, 160)} />
              </th>

              {/* Tax Out */}
              <th
                style={{
                  width: colWidths.taxOut ? `${colWidths.taxOut}px` : undefined,
                  minWidth: colWidths.taxOut ? `${colWidths.taxOut}px` : '150px',
                }}
                className="py-2.5 px-6 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('taxOut')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>Tax Out</span>
                    <TableSortIcon columnKey="taxOut" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'taxOut' ? null : 'taxOut')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.taxOut ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'taxOut' && (
                  <CommonTableColumnFilter
                    columnKey="taxOut"
                    title="Tax Out"
                    filterType="number"
                    currentFilter={colFilters.taxOut}
                    onApply={(f) => setColFilters({ ...colFilters, taxOut: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.taxOut;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('taxOut', e, 120)} />
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-20 text-nowrap text-center text-slate-400 text-xs">
                  No GST rate records found for the selected period
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr
                  key={`${row.id != null ? row.id : 'rate'}-${idx}`}
                  onClick={() => setSelectedRate(row)}
                  className="hover:bg-slate-50/80 transition text-xs cursor-pointer group"
                >
                  <td className="py-2 px-6 border-r border-slate-100 font-medium text-slate-800">
                    <span className="group-hover:text-blue-600 transition">{row.taxName}</span>
                  </td>
                  <td className="py-2 px-6 border-r border-slate-100 text-center font-mono text-slate-700">
                    {row.taxPercent}
                  </td>
                  <td className="py-2 px-6 border-r border-slate-100 text-right font-mono text-slate-700">
                    ₹ {row.taxableSaleAmount.toFixed(2)}
                  </td>
                  <td className="py-2 px-6 border-r border-slate-100 text-right font-mono text-slate-700">
                    ₹ {row.taxIn.toFixed(2)}
                  </td>
                  <td className="py-2 px-6 border-r border-slate-100 text-right font-mono text-slate-700">
                    ₹ {row.taxablePurchaseAmount.toFixed(2)}
                  </td>
                  <td className="py-2 px-6 text-right font-mono text-slate-700">
                    ₹ {row.taxOut.toFixed(2)}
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
            Total Tax In: ₹ {totals.taxIn.toFixed(2)}
          </span>
        </div>
        <div className="text-right">
          <span className="text-rose-600 font-bold text-xs">
            Total Tax Out: ₹ {totals.taxOut.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Rate Slabs Info Modal */}
      {selectedRate && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              {selectedRate.taxName} Details
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {selectedRate.description || 'Tax rate slab breakdown'}
            </p>

            <div className="space-y-2 text-xs border-y border-slate-100 py-3 mb-4">
              <div className="flex justify-between">
                <span className="text-slate-500">Applicable Rate:</span>
                <span className="font-bold text-slate-800">{selectedRate.taxPercent}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Taxable Sales:</span>
                <span className="font-mono text-slate-800">₹ {selectedRate.taxableSaleAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Output Tax (Tax In):</span>
                <span className="font-mono font-bold text-emerald-600">₹ {selectedRate.taxIn.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Taxable Purchases:</span>
                <span className="font-mono text-slate-800">₹ {selectedRate.taxablePurchaseAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Input Tax Credit (Tax Out):</span>
                <span className="font-mono font-bold text-rose-600">₹ {selectedRate.taxOut.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 font-bold">
                <span className="text-slate-800">Net Tax Payable:</span>
                <span className={`font-mono ${selectedRate.taxIn - selectedRate.taxOut >= 0 ? 'text-emerald-700' : 'text-blue-600'}`}>
                  ₹ {Math.abs(selectedRate.taxIn - selectedRate.taxOut).toFixed(2)} {selectedRate.taxIn >= selectedRate.taxOut ? '(Payable)' : '(Credit)'}
                </span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedRate(null)}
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
