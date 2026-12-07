import {
  Check,
  Filter
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import api from '../../../services/api';
import { formatDateDisplay, getLiveDatePresets, isDateInRange, parseDate } from '../../../utils/dateUtils';
import { fetchAllPages } from '../../../utils/paginationUtils';
import partiesStorage, { mapBackendPartyToFrontend } from '../../../utils/partiesStorage';
import { documentTax, taxByRate } from '../../../utils/documentTax';
import salesStorage, { mapBackendTransactionToFrontend } from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

// Helper to check if a date falls into MM/YYYY range
function isDateInMonthRange(dateVal, fromMonthStr, toMonthStr) {
  if (!dateVal) return false;
  const d = parseDate(dateVal);
  if (!d) return true;
  const year = d.getFullYear();
  const month = d.getMonth() + 1;

  const parseMonthStr = (str) => {
    if (!str || !str.includes('/')) return null;
    const parts = str.split('/');
    return { month: parseInt(parts[0], 10), year: parseInt(parts[1], 10) };
  };

  const from = parseMonthStr(fromMonthStr);
  const to = parseMonthStr(toMonthStr);

  const currentIdx = year * 12 + month;
  const fromIdx = from && !isNaN(from.year) && !isNaN(from.month) ? from.year * 12 + from.month : -Infinity;
  const toIdx = to && !isNaN(to.year) && !isNaN(to.month) ? to.year * 12 + to.month : Infinity;

  return currentIdx >= fromIdx && currentIdx <= toIdx;
}

export default function Gstr2ReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets ? getLiveDatePresets() : {};
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets ? getLiveDatePresets() : {};
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');

  const [fromMonth, setFromMonth] = useState(() => {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${mm}/${now.getFullYear()}`;
  });
  const [toMonth, setToMonth] = useState(() => {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${mm}/${now.getFullYear()}`;
  });
  const [considerNonTaxAsExempted, setConsiderNonTaxAsExempted] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);

  const handlePeriodSelect = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets ? getLiveDatePresets() : {};
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
      if (p.startDisplay && p.startDisplay.includes('/')) {
        const parts = p.startDisplay.split('/');
        if (parts.length === 3) setFromMonth(`${parts[1]}/${parts[2]}`);
      }
      if (p.endDisplay && p.endDisplay.includes('/')) {
        const parts = p.endDisplay.split('/');
        if (parts.length === 3) setToMonth(`${parts[1]}/${parts[2]}`);
      }
    }
  };

  const handleFromDateChange = (val) => {
    setFromDate(val);
    if (val && val.includes('/')) {
      const parts = val.split('/');
      if (parts.length === 3) setFromMonth(`${parts[1]}/${parts[2]}`);
    }
  };

  const handleToDateChange = (val) => {
    setToDate(val);
    if (val && val.includes('/')) {
      const parts = val.split('/');
      if (parts.length === 3) setToMonth(`${parts[1]}/${parts[2]}`);
    }
  };
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Database & live sync state
  const [dbBills, setDbBills] = useState([]);
  const [dbParties, setDbParties] = useState([]);
  const [storageTick, setStorageTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const [storedPurchases, setStoredPurchases] = useState(() =>
    salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : []
  );

  // Sync with live changes in salesStorage & partiesStorage
  useEffect(() => {
    const handleUpdate = () => {
      if (salesStorage.getPurchaseBills) setStoredPurchases(salesStorage.getPurchaseBills());
      setStorageTick((t) => t + 1);
    };
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    };
  }, []);

  // Fetch real database records from backend API
  useEffect(() => {
    let active = true;
    const fetchBackendData = async () => {
      try {
        setIsLoading(true);
        const [billsRes, partiesRes] = await Promise.allSettled([
          api.purchases ? fetchAllPages((q) => api.purchases.listBills(q), { includeLines: true }) : Promise.resolve([]),
          api.parties ? fetchAllPages((q) => api.parties.list(q)) : Promise.resolve([]),
        ]);

        if (active) {
          if (billsRes.status === 'fulfilled' && Array.isArray(billsRes.value)) {
            setDbBills(billsRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (partiesRes.status === 'fulfilled' && Array.isArray(partiesRes.value)) {
            setDbParties(partiesRes.value.map(mapBackendPartyToFrontend).filter(Boolean));
          }
        }
      } catch (err) {
        console.warn('Failed to load backend GSTR-2 purchase data, using local storage fallback:', err);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    fetchBackendData();
    return () => {
      active = false;
    };
  }, [storageTick]);

  // Combine DB & Local Storage Purchase Bills, deduplicating
  const allPurchases = useMemo(() => {
    const map = new Map();

    // 1. Add local storage purchase bills
    (storedPurchases || []).forEach((b) => {
      if (b) {
        const key = b.id || b.billNo || `bill-${Math.random()}`;
        map.set(key, b);
      }
    });

    // 2. Add or merge backend database purchase bills
    (dbBills || []).forEach((b) => {
      if (b) {
        const key = b.id || b.billNo || `db-bill-${Math.random()}`;
        map.set(key, { ...map.get(key), ...b });
      }
    });

    return Array.from(map.values());
  }, [storedPurchases, dbBills]);

  // Parties lookup for GSTIN / State
  const partiesMap = useMemo(() => {
    const map = {};
    const localParties = partiesStorage.getParties ? partiesStorage.getParties() : [];
    [...localParties, ...(dbParties || [])].forEach((p) => {
      if (p && p.name) {
        map[p.name.trim().toLowerCase()] = p;
      }
    });
    return map;
  }, [dbParties, storageTick]);

  const initialData = useMemo(() => {
    return allPurchases.map((pb, idx) => {
      const val = Number(pb.total ?? pb.grandTotal ?? pb.amount ?? 0);
      const partyName = pb.partyName || pb.party || 'Cash Purchase';
      const partyObj = partiesMap[partyName.trim().toLowerCase()] || {};
      const gstin = pb.gstin || partyObj.gstin || partyObj.gstNumber || '';
      const placeOfSupply = pb.placeOfSupply || pb.stateOfSupply || partyObj.state || '';

      const { taxable: taxableValue, igst: calcIgst, cgst: calcCgst, sgst: calcSgst, cess: calcCess } = documentTax(pb);
      const predominantRate = Math.max(0, ...taxByRate(pb).map((g) => g.rate));
      const isNonTax = predominantRate === 0 && (calcIgst + calcCgst + calcSgst) === 0;

      return {
        id: pb.id || idx + 1,
        gstin,
        partyName,
        billNo: pb.billNo || pb.invoiceNo || String(pb.id || idx + 1),
        date: pb.date || 'Today',
        rawDate: pb.date,
        value: val,
        displayValue: val,
        totalValContribution: val,
        rate: predominantRate,
        cessRate: 0,
        taxableValue,
        displayTaxable: taxableValue,
        totalTaxableContribution: taxableValue,
        reverseCharge: pb.isRcm || pb.reverseCharge ? 'Y' : 'N',
        igst: calcIgst,
        cgst: calcCgst,
        sgst: calcSgst,
        cess: calcCess,
        placeOfSupply,
        isNonTax,
      };
    });
  }, [allPurchases, partiesMap]);

  // Filtered data based on non-tax toggle, search, month range, and column filters
  const filteredData = useMemo(() => {
    return initialData.filter((row) => {
      // Date range filter
      if (fromDate && toDate && !isDateInRange(row.rawDate || row.date, fromDate, toDate)) {
        return false;
      }

      // Month range filter using isDateInMonthRange
      if (fromMonth || toMonth) {
        if (!isDateInMonthRange(row.rawDate || row.date, fromMonth, toMonth)) {
          return false;
        }
      }

      // If considerNonTaxAsExempted is unchecked and row is non-tax, hide it 
      if (!considerNonTaxAsExempted && row.isNonTax) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          (row.partyName && row.partyName.toLowerCase().includes(q)) ||
          (row.gstin && row.gstin.toLowerCase().includes(q)) ||
          (row.billNo && row.billNo.toLowerCase().includes(q)) ||
          (row.placeOfSupply && row.placeOfSupply.toLowerCase().includes(q));
        if (!matches) return false;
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
  }, [initialData, considerNonTaxAsExempted, searchQuery, colFilters, fromMonth, toMonth, fromDate, toDate]);

  // Sort hook - default sort by billNo
  const { sortConfig, handleSort, sortItems } = useTableSort('billNo', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Column Resizing hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      gstin: 130,
      partyName: 200,
      billNo: 110,
      date: 110,
      value: 120,
      rate: 90,
      cessRate: 90,
      taxableValue: 125,
      reverseCharge: 115,
      igst: 110,
      cgst: 100,
      sgst: 100,
      cess: 90,
      placeOfSupply: 160,
    },
    'gstr2_report_widths'
  );

  // Totals Calculation
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        value: acc.value + (r.totalValContribution !== undefined ? r.totalValContribution : (Number(r.value) || 0)),
        taxableValue: acc.taxableValue + (r.totalTaxableContribution !== undefined ? r.totalTaxableContribution : (Number(r.taxableValue) || 0)),
        igst: acc.igst + (Number(r.igst) || 0),
        cgst: acc.cgst + (Number(r.cgst) || 0),
        sgst: acc.sgst + (Number(r.sgst) || 0),
        cess: acc.cess + (Number(r.cess) || 0),
      }),
      { value: 0, taxableValue: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'GSTR-2 Inward Supplies Report\n';
    csv += `From Month/Year: ${fromMonth}, To Month/Year: ${toMonth}\n`;
    csv += `Consider Non-Tax As Exempted: ${considerNonTaxAsExempted ? 'Yes' : 'No'}\n\n`;
    csv += 'GSTIN/UIN,Party Name,Bill No.,Date,Value,Rate,Cess Rate,Taxable Value,Reverse Charge,Integrated Tax,Central Tax,State/UT Tax,Cess,Place Of Supply(Name Of State)\n';

    sortedData.forEach((row) => {
      csv += `"${row.gstin}","${row.partyName}","${row.billNo}","${row.date}",${row.value},${row.rate}%,${row.cessRate}%,${row.taxableValue},"${row.reverseCharge}",${row.igst},${row.cgst},${row.sgst},${row.cess},"${row.placeOfSupply}"\n`;
    });

    if (sortedData.length > 0) {
      csv += `Total,"",,"",${totals.value},,,"${totals.taxableValue}","",${totals.igst},${totals.cgst},${totals.sgst},${totals.cess},""\n`;
    }

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `GSTR2_Report_${fromMonth.replace('/', '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported GSTR-2 Report to Excel/CSV!');
  };

  // Print
  const handlePrint = () => {
    showToast('Preparing GSTR-2 Report for print...');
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
        onFromDateChange={handleFromDateChange}
        toDate={toDate}
        onToDateChange={handleToDateChange}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        onRefresh={() => {
          setStorageTick((t) => t + 1);
          showToast('Refreshed GSTR-2 data from database');
        }}
        isLoading={isLoading}
        onExportExcel={handleExportExcel}
        excelTitle="Export GSTR-2 to Excel"
        onPrint={handlePrint}
        printTitle="Print GSTR-2 Report"
      />

      {/* SUB-HEADER: GSTR2 REPORT TITLE + CONSIDER NON-TAX AS EXEMPTED TOGGLE */}
      <div className="px-6 py-2.5 border-b border-slate-200 flex items-center justify-between bg-white select-none">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          GSTR2 REPORT
        </h2>

        {/* CONSIDER NON-TAX AS EXEMPTED Checkbox */}
        <label className="flex items-center gap-2 text-[11px] font-semibold uppercase text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={considerNonTaxAsExempted}
            onChange={(e) => setConsiderNonTaxAsExempted(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
          />
          <span>CONSIDER NON-TAX AS EXEMPTED</span>
        </label>
      </div>

      {/* 4 KPI OVERVIEW CARDS */}
      <div data-report-summary className="px-6 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 bg-white border-b border-slate-200">
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Inward Invoices</div>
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
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Inward Value</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              ₹ {totals.value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-[10px] text-slate-400">
              Gross Inward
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
              Taxable Inward
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Eligible ITC</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-emerald-700">
              ₹ {(totals.igst + totals.cgst + totals.sgst + totals.cess).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
              ITC Claimable
            </span>
          </div>
        </div>
      </div>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
            {/* TIER 1 HEADER */}
            <tr className="border-b border-slate-200">
              {/* GSTIN/UIN */}
              <th
                rowSpan={2}
                style={{
                  width: colWidths.gstin ? `${colWidths.gstin}px` : undefined,
                  minWidth: colWidths.gstin ? `${colWidths.gstin}px` : '130px',
                }}
                className="py-2 px-3 border-r border-slate-200 align-middle relative group"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('gstin')}
                  >
                    GSTIN/UIN
                    <TableSortIcon sortConfig={sortConfig} colKey="gstin" />
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveFilterCol(activeFilterCol === 'gstin' ? null : 'gstin');
                    }}
                    className={`p-0.5 rounded hover:bg-slate-100 transition cursor-pointer ${colFilters.gstin ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'gstin' && (
                  <CommonTableColumnFilter
                    columnKey="gstin"
                    title="GSTIN/UIN"
                    filterType="text"
                    currentFilter={colFilters.gstin}
                    onApply={(filterVal) => {
                      setColFilters((prev) => ({ ...prev, gstin: filterVal }));
                      setActiveFilterCol(null);
                    }}
                    onClear={() => {
                      setColFilters((prev) => {
                        const updated = { ...prev };
                        delete updated.gstin;
                        return updated;
                      });
                      setActiveFilterCol(null);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('gstin', e, 80)} />
              </th>

              {/* Party Name */}
              <th
                rowSpan={2}
                style={{
                  width: colWidths.partyName ? `${colWidths.partyName}px` : undefined,
                  minWidth: colWidths.partyName ? `${colWidths.partyName}px` : '180px',
                }}
                className="py-2 px-3 border-r border-slate-200 align-middle relative group"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('partyName')}
                  >
                    Party Name
                    <TableSortIcon sortConfig={sortConfig} colKey="partyName" />
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveFilterCol(activeFilterCol === 'partyName' ? null : 'partyName');
                    }}
                    className={`p-0.5 rounded hover:bg-slate-100 transition cursor-pointer ${colFilters.partyName ? 'text-blue-600 font-bold' : 'text-slate-400'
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
                    onApply={(filterVal) => {
                      setColFilters((prev) => ({ ...prev, partyName: filterVal }));
                      setActiveFilterCol(null);
                    }}
                    onClear={() => {
                      setColFilters((prev) => {
                        const updated = { ...prev };
                        delete updated.partyName;
                        return updated;
                      });
                      setActiveFilterCol(null);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('partyName', e, 100)} />
              </th>

              {/* Bill Details Group Header */}
              <th
                colSpan={3}
                className="py-1 px-3 text-center border-r text-nowrap border-slate-200 bg-slate-50/50 text-[11px] font-semibold text-slate-600 border-b border-slate-200"
              >
                Bill Details
              </th>

              {/* Rate */}
              <th
                rowSpan={2}
                style={{
                  width: colWidths.rate ? `${colWidths.rate}px` : undefined,
                  minWidth: colWidths.rate ? `${colWidths.rate}px` : '85px',
                }}
                className="py-2 px-3 text-right border-r border-slate-200 align-middle relative group"
              >
                <div className="flex items-center justify-end gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('rate')}
                  >
                    Rate
                    <TableSortIcon sortConfig={sortConfig} colKey="rate" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('rate', e, 60)} />
              </th>

              {/* Cess Rate */}
              <th
                rowSpan={2}
                style={{
                  width: colWidths.cessRate ? `${colWidths.cessRate}px` : undefined,
                  minWidth: colWidths.cessRate ? `${colWidths.cessRate}px` : '85px',
                }}
                className="py-2 px-3 text-right border-r border-slate-200 align-middle relative group"
              >
                <div className="flex items-center justify-end gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('cessRate')}
                  >
                    Cess Rate
                    <TableSortIcon sortConfig={sortConfig} colKey="cessRate" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('cessRate', e, 60)} />
              </th>

              {/* Taxable Value */}
              <th
                rowSpan={2}
                style={{
                  width: colWidths.taxableValue ? `${colWidths.taxableValue}px` : undefined,
                  minWidth: colWidths.taxableValue ? `${colWidths.taxableValue}px` : '120px',
                }}
                className="py-2 px-3 text-right border-r border-slate-200 align-middle relative group"
              >
                <div className="flex items-center justify-end gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('taxableValue')}
                  >
                    Taxable Value
                    <TableSortIcon sortConfig={sortConfig} colKey="taxableValue" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('taxableValue', e, 80)} />
              </th>

              {/* Reverse Charge */}
              <th
                rowSpan={2}
                style={{
                  width: colWidths.reverseCharge ? `${colWidths.reverseCharge}px` : undefined,
                  minWidth: colWidths.reverseCharge ? `${colWidths.reverseCharge}px` : '110px',
                }}
                className="py-2 px-3 text-center border-r border-slate-200 align-middle relative group"
              >
                <div className="flex items-center justify-center gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('reverseCharge')}
                  >
                    Reverse Charge
                    <TableSortIcon sortConfig={sortConfig} colKey="reverseCharge" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('reverseCharge', e, 70)} />
              </th>

              {/* Amount Group Header */}
              <th
                colSpan={4}
                className="py-1 px-3 text-nowrap text-center border-r border-slate-200 bg-slate-50/50 text-[11px] font-semibold text-slate-600 border-b border-slate-200"
              >
                Amount
              </th>

              {/* Place Of Supply(Name Of State) */}
              <th
                rowSpan={2}
                style={{
                  width: colWidths.placeOfSupply ? `${colWidths.placeOfSupply}px` : undefined,
                  minWidth: colWidths.placeOfSupply ? `${colWidths.placeOfSupply}px` : '160px',
                }}
                className="py-2 px-3 border-r border-slate-200 align-middle relative group"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('placeOfSupply')}
                  >
                    Place Of Supply(Name Of State)
                    <TableSortIcon sortConfig={sortConfig} colKey="placeOfSupply" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('placeOfSupply', e, 120)} />
              </th>
            </tr>

            {/* TIER 2 HEADER */}
            <tr>
              {/* Under Bill Details: No.  */}
              <th
                style={{
                  width: colWidths.billNo ? `${colWidths.billNo}px` : undefined,
                  minWidth: colWidths.billNo ? `${colWidths.billNo}px` : '90px',
                }}
                className="py-2 px-3 text-right border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-end gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('billNo')}
                  >
                    No.
                    <TableSortIcon sortConfig={sortConfig} colKey="billNo" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('billNo', e, 60)} />
              </th>

              {/* Under Bill Details: Date */}
              <th
                style={{
                  width: colWidths.date ? `${colWidths.date}px` : undefined,
                  minWidth: colWidths.date ? `${colWidths.date}px` : '100px',
                }}
                className="py-2 px-3 text-center border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-center gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('date')}
                  >
                    Date
                    <TableSortIcon sortConfig={sortConfig} colKey="date" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('date', e, 70)} />
              </th>

              {/* Under Bill Details: Value */}
              <th
                style={{
                  width: colWidths.value ? `${colWidths.value}px` : undefined,
                  minWidth: colWidths.value ? `${colWidths.value}px` : '100px',
                }}
                className="py-2 px-3 text-right border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-end gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('value')}
                  >
                    Value
                    <TableSortIcon sortConfig={sortConfig} colKey="value" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('value', e, 70)} />
              </th>

              {/* Under Amount: Integrated Tax */}
              <th
                style={{
                  width: colWidths.igst ? `${colWidths.igst}px` : undefined,
                  minWidth: colWidths.igst ? `${colWidths.igst}px` : '100px',
                }}
                className="py-2 px-3 text-right border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-end gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('igst')}
                  >
                    Integrated Tax
                    <TableSortIcon sortConfig={sortConfig} colKey="igst" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('igst', e, 70)} />
              </th>

              {/* Under Amount: Central Tax */}
              <th
                style={{
                  width: colWidths.cgst ? `${colWidths.cgst}px` : undefined,
                  minWidth: colWidths.cgst ? `${colWidths.cgst}px` : '90px',
                }}
                className="py-2 px-3 text-right border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-end gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('cgst')}
                  >
                    Central Tax
                    <TableSortIcon sortConfig={sortConfig} colKey="cgst" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('cgst', e, 65)} />
              </th>

              {/* Under Amount: State/UT Tax */}
              <th
                style={{
                  width: colWidths.sgst ? `${colWidths.sgst}px` : undefined,
                  minWidth: colWidths.sgst ? `${colWidths.sgst}px` : '90px',
                }}
                className="py-2 px-3 text-right border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-end gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('sgst')}
                  >
                    State/UT Tax
                    <TableSortIcon sortConfig={sortConfig} colKey="sgst" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('sgst', e, 65)} />
              </th>

              {/* Under Amount: Cess */}
              <th
                style={{
                  width: colWidths.cess ? `${colWidths.cess}px` : undefined,
                  minWidth: colWidths.cess ? `${colWidths.cess}px` : '75px',
                }}
                className="py-2 px-3 text-right border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-end gap-1">
                  <span
                    className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                    onClick={() => handleSort('cess')}
                  >
                    Cess
                    <TableSortIcon sortConfig={sortConfig} colKey="cess" />
                  </span>
                </div>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('cess', e, 55)} />
              </th>
            </tr>
          </thead>

          {/* TBODY: GSTR-2 ROWS */}
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length === 0 ? (
              /* When empty  */
              <tr>
                <td colSpan={14} className="py-28 text-center text-slate-400 font-medium">
                  {/* Clean empty row space */}
                </td>
              </tr>
            ) : (
              sortedData.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  {/* GSTIN */}
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-600">
                    {row.gstin || ''}
                  </td>

                  {/* Party Name */}
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.partyName}
                  </td>

                  {/* Bill No. */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                    {row.billNo}
                  </td>

                  {/* Date */}
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 text-slate-600">
                    {row.date}
                  </td>

                  {/* Value */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    {row.displayValue ?? row.value}
                  </td>

                  {/* Rate */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                    {row.rate}
                  </td>

                  {/* Cess Rate */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                    {row.cessRate}
                  </td>

                  {/* Taxable Value */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    {row.displayTaxable ?? row.taxableValue}
                  </td>

                  {/* Reverse Charge */}
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 font-mono text-slate-700">
                    {row.reverseCharge}
                  </td>

                  {/* Integrated Tax */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                    {row.igst}
                  </td>

                  {/* Central Tax */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                    {row.cgst}
                  </td>

                  {/* State/UT Tax */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                    {row.sgst}
                  </td>

                  {/* Cess */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                    {row.cess}
                  </td>

                  {/* Place Of Supply */}
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.placeOfSupply}
                  </td>
                </tr>
              ))
            )}
          </tbody>

          {/* TFOOT: TOTAL ROW  */}
          {sortedData.length > 0 && (
            <tfoot className="sticky bottom-0 z-10 bg-white border-t border-slate-300 font-semibold text-xs text-slate-900 shadow-sm">
              <tr>
                <td className="py-2.5 px-3 border-r border-slate-200">Total</td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {totals.value}
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {totals.taxableValue}
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {totals.igst}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {totals.cgst}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {totals.sgst}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {totals.cess}
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
