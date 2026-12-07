import {
  Check,
  Filter,
  Search
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import api from '../../../services/api';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import itemsStorage, { mapBackendItemToFrontend } from '../../../utils/itemsStorage';
import { fetchAllPages } from '../../../utils/paginationUtils';
import salesStorage, { mapBackendTransactionToFrontend } from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function SacReportView() {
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

  // Database & live sync states
  const [dbInvoices, setDbInvoices] = useState([]);
  const [dbProducts, setDbProducts] = useState([]);
  const [storageTick, setStorageTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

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

  // Sync with live changes in salesStorage & itemsStorage
  useEffect(() => {
    const handleUpdate = () => setStorageTick((t) => t + 1);
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    };
  }, []);

  // Fetch real database records from backend API
  useEffect(() => {
    let active = true;
    const fetchBackendData = async () => {
      try {
        setIsLoading(true);
        const [invRes, itemsRes] = await Promise.allSettled([
          api.sales ? fetchAllPages((q) => api.sales.listInvoices(q), { includeLines: true }) : Promise.resolve([]),
          api.items ? fetchAllPages((q) => api.items.list(q)) : Promise.resolve([]),
        ]);

        if (active) {
          if (invRes.status === 'fulfilled' && Array.isArray(invRes.value)) {
            setDbInvoices(invRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (itemsRes.status === 'fulfilled' && Array.isArray(itemsRes.value)) {
            setDbProducts(itemsRes.value.map(mapBackendItemToFrontend).filter(Boolean));
          }
        }
      } catch (err) {
        console.warn('Failed to load backend SAC data, using storage fallback:', err);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    fetchBackendData();
    return () => {
      active = false;
    };
  }, [storageTick]);

  // Combine DB & Local Storage Invoices
  const allInvoices = useMemo(() => {
    const map = new Map();
    const localInvoices = salesStorage.getSaleInvoices ? salesStorage.getSaleInvoices() : [];
    (localInvoices || []).forEach((inv) => {
      if (inv) map.set(inv.id || inv.invoiceNo || `inv-${Math.random()}`, inv);
    });
    (dbInvoices || []).forEach((inv) => {
      if (inv) {
        const key = inv.id || inv.invoiceNo || `db-inv-${Math.random()}`;
        map.set(key, { ...map.get(key), ...inv });
      }
    });
    return Array.from(map.values());
  }, [dbInvoices, storageTick]);

  // Dynamic SAC Data computation
  const data = useMemo(() => {
    const sacMap = {};

    allInvoices.forEach((inv) => {
      if (!isDateInRange(inv.date, fromDate, toDate)) return;

      const invoiceType = inv.invoiceType || (inv.gstin ? 'B2B Invoice' : 'Sales Invoice');
      const rows = inv.items || inv.rows || [];

      rows.forEach((r, idx) => {
        // SAC is identified by starting with '99' or explicit sac field or service item
        const rawCode = String(r.sac || r.hsnSac || r.hsn || '').trim();
        const isExplicitSac = rawCode.startsWith('99') || r.sac || r.isService;
        const sacCode = isExplicitSac ? (rawCode || '998311') : (rawCode.length === 6 && rawCode.startsWith('99') ? rawCode : null);

        // If not explicit SAC, but item is in invoice, include it under its SAC/HSN code if it represents a service or user has entered it
        const finalSac = sacCode || (rawCode ? rawCode : null);
        if (!finalSac) return;

        const groupKey = `${finalSac}:::${invoiceType}`;
        if (!sacMap[groupKey]) {
          sacMap[groupKey] = {
            id: groupKey,
            sac: finalSac,
            invoiceType,
            totalValue: 0,
            taxableValue: 0,
            igst: 0,
            cgst: 0,
            sgst: 0,
            cess: 0,
          };
        }

        const qty = Number(r.quantity || r.qty || 1);
        const rate = Number(r.pricePerUnit || r.rate || r.unitPrice || 0);
        const taxable = Number(r.taxableAmount || (qty * rate) || 0);
        const total = Number(r.total || r.amount || taxable);

        const taxStr = String(r.taxPercent || r.taxRate || r.gstRate || '0%');
        const taxPct = parseFloat(taxStr.replace(/[^0-9.]/g, '')) || 0;
        // The split the server stored on the line; only rows saved without one are split here.
        const stored = Number(r.igst || 0) + Number(r.cgst || 0) + Number(r.sgst || 0);
        const taxAmt = stored > 0 ? 0 : Number(r.taxAmount || (taxable * taxPct) / 100);
        const isInterstate = Number(inv.igst || 0) > 0;
        const igstVal = Number(r.igst || 0) + (isInterstate ? taxAmt : 0);
        const cgstVal = Number(r.cgst || 0) + (isInterstate ? 0 : taxAmt / 2);
        const sgstVal = Number(r.sgst || 0) + (isInterstate ? 0 : taxAmt / 2);
        const cessVal = Number(r.cess || 0);

        sacMap[groupKey].totalValue += total;
        sacMap[groupKey].taxableValue += taxable;
        sacMap[groupKey].igst += igstVal;
        sacMap[groupKey].cgst += cgstVal;
        sacMap[groupKey].sgst += sgstVal;
        sacMap[groupKey].cess += cessVal;
      });
    });

    return Object.values(sacMap);
  }, [allInvoices, fromDate, toDate]);

  // Filtering
  const filteredData = useMemo(() => {
    return data.filter((row) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesSac = row.sac && row.sac.toLowerCase().includes(q);
        const matchesType = row.invoiceType && row.invoiceType.toLowerCase().includes(q);
        if (!matchesSac && !matchesType) return false;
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
  }, [data, searchQuery, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('sac', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 50,
      sac: 140,
      invoiceType: 160,
      totalValue: 170,
      taxableValue: 170,
      igst: 140,
      cgst: 140,
      sgst: 140,
      cess: 130,
    },
    'sac_report_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        totalValue: acc.totalValue + (Number(r.totalValue) || 0),
        taxableValue: acc.taxableValue + (Number(r.taxableValue) || 0),
        igst: acc.igst + (Number(r.igst) || 0),
        cgst: acc.cgst + (Number(r.cgst) || 0),
        sgst: acc.sgst + (Number(r.sgst) || 0),
        cess: acc.cess + (Number(r.cess) || 0),
      }),
      { totalValue: 0, taxableValue: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 }
    );
  }, [sortedData]);

  const totalValueSum = totals.totalValue;

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'SAC Wise Summary Report\n';
    csv += `Period: ${period} (${fromDate} to ${toDate}), Firm: ${selectedFirm}\n\n`;
    csv += '#,SAC,INVOICE TYPE,TOTAL VALUE,TAXABLE VALUE,IGST AMOUNT,CGST AMOUNT,SGST AMOUNT,ADD. CESS\n';

    sortedData.forEach((row, idx) => {
      csv += `${idx + 1},"${row.sac}","${row.invoiceType}",${row.totalValue},${row.taxableValue},${row.igst ?? 0},${row.cgst ?? 0},${row.sgst ?? 0},${row.cess ?? 0}\n`;
    });

    csv += `\nTotal Value: ₹ ${totalValueSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}, Total Items: ${sortedData.length}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `SAC_Report_${fromDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported SAC Report to Excel/CSV!');
  };

  // Print
  const handlePrint = () => {
    showToast('Preparing SAC report for print...');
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

      {/* TOP FILTERS BAR   */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        onRefresh={() => {
          setStorageTick((t) => t + 1);
          showToast('Refreshed SAC Report data from database');
        }}
        isLoading={isLoading}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUB-BAR: TITLE ON LEFT + SEARCH ON RIGHT   */}
      <div className="px-6 py-3 border-b border-slate-200 flex items-center justify-between bg-white select-none">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          SAC REPORT
        </h2>

        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder=""
            className="w-full pl-8 pr-2 py-1 text-xs bg-white border border-slate-200 rounded outline-none focus:border-blue-400 text-slate-700"
          />
        </div>
      </div>

      {/* 4 KPI SUMMARY CARDS */}
      <div data-report-summary className="px-6 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 bg-white border-b border-slate-200">
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total SAC Entries</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              {sortedData.length}
            </span>
            <span className="text-[10px] text-slate-400">
              In selected period
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Service Turnover</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              ₹ {totals.totalValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-[10px] text-slate-400">
              Gross Value
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Taxable Value</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              ₹ {totals.taxableValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-[10px] text-slate-400">
              Taxable Turnover
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Service Tax</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-emerald-700">
              ₹ {(totals.igst + totals.cgst + totals.sgst + totals.cess).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
              IGST + CGST + SGST
            </span>
          </div>
        </div>
      </div>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider select-none shadow-2xs">
            <tr>
              {/* # Column */}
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

              {/* Columns  */}
              {[
                { key: 'sac', label: 'SAC', type: 'text', minWidth: 140 },
                { key: 'invoiceType', label: 'INVOICE TYPE', type: 'text', minWidth: 160 },
                { key: 'totalValue', label: 'TOTAL VALUE', type: 'number', minWidth: 170, align: 'text-right' },
                { key: 'taxableValue', label: 'TAXABLE VALUE', type: 'number', minWidth: 170, align: 'text-right' },
                { key: 'igst', label: 'IGST AMOUNT', type: 'number', minWidth: 140, align: 'text-right' },
                { key: 'cgst', label: 'CGST AMOUNT', type: 'number', minWidth: 140, align: 'text-right' },
                { key: 'sgst', label: 'SGST AMOUNT', type: 'number', minWidth: 140, align: 'text-right' },
                { key: 'cess', label: 'ADD. CESS', type: 'number', minWidth: 130, align: 'text-right' },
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
                      filterType={col.type}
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
              /* EMPTY STATE MATCHING */
              <tr>
                <td colSpan={9} className="py-32 text-center">
                  <div className="flex flex-col items-center justify-center max-w-md mx-auto text-center px-4">
                    {/* SVG Illustration of documents */}
                    <div className="relative mb-5 w-24 h-24 flex items-center justify-center">
                      <div className="w-16 h-20 bg-slate-50 border-2 border-slate-200 rounded-sm shadow-xs -rotate-6 absolute left-2 top-1" />
                      <div className="w-16 h-20 bg-white border-2 border-slate-300 rounded-sm shadow-sm rotate-3 absolute right-2 top-2 flex flex-col p-2 space-y-1.5">
                        <div className="w-full h-1 bg-slate-200 rounded" />
                        <div className="w-3/4 h-1 bg-slate-200 rounded" />
                        <div className="w-1/2 h-1 bg-blue-500 rounded mt-2" />
                      </div>
                    </div>

                    <p className="text-slate-600 text-xs font-medium leading-relaxed">
                      No data is available for SAC Wise Summary Report.
                    </p>
                    <p className="text-slate-400 text-[11px] mt-0.5">
                      Please try again after making relevant changes.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 font-mono text-slate-600">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono font-medium text-slate-800">
                    {row.sac}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-700">
                    {row.invoiceType}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-900 font-medium">
                    ₹ {row.totalValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-900 font-medium">
                    ₹ {row.taxableValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-500">
                    {row.igst !== null ? `₹ ${row.igst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-500">
                    {row.cgst !== null ? `₹ ${row.cgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-500">
                    {row.sgst !== null ? `₹ ${row.sgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-500">
                    {row.cess !== null ? `₹ ${row.cess.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* BOTTOM SUMMARY FOOTER   */}
      <div className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-xs font-semibold select-none shadow-sm">
        <div className="text-emerald-600">
          Total Value: <span className="font-mono">₹ {totalValueSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
        </div>

        <div className="text-slate-700">
          Total Items: <span className="font-mono">{sortedData.length}</span>
        </div>
      </div>
    </div>
  );
}
