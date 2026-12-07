import {
  Check,
  Filter,
  Search
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function Form27EQReportView() {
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
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [isFirmOpen, setIsFirmOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState(null);

  // TCS Form 27EQ transactions dataset - default empty 
  const [tcsData, setTcsData] = useState([]);


  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handlePeriodSelect = (val) => {
    setPeriod(val);
    setIsPeriodOpen(false);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  // Filtered Data
  const filteredData = useMemo(() => {
    return tcsData.filter((row) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchParty = row.partyName?.toLowerCase().includes(q);
        const matchInv = row.invoiceNo?.toLowerCase().includes(q);
        const matchSec = row.taxSection?.toLowerCase().includes(q);
        if (!matchParty && !matchInv && !matchSec) return false;
      }

      if (fromDate && toDate && !isDateInRange(row.dateOfCollection || row.date, fromDate, toDate)) {
        return false;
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
  }, [tcsData, searchQuery, colFilters, fromDate, toDate]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('partyName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 45,
      partyName: 240,
      invoiceNo: 150,
      totalValue: 150,
      amountReceived: 160,
      totalTaxCollected: 180,
      dateOfCollection: 160,
      taxName: 180,
      taxSection: 150,
      collectionCode: 150,
      tcsRate: 120,
    },
    'form_27eq_report_col_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        totalSaleWithTcs: acc.totalSaleWithTcs + (Number(r.totalValue) || 0),
        totalTcs: acc.totalTcs + (Number(r.totalTaxCollected) || 0),
      }),
      { totalSaleWithTcs: 0, totalTcs: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Form No. 27EQ (Quarterly Statement of TCS Collection)\n';
    csv += `Period: ${period} (${fromDate} To ${toDate}), Firm: ${selectedFirm}\n\n`;
    csv += '#,PARTY NAME,INVOICE NO,TOTAL VALUE,AMOUNT RECEIVED,TOTAL TAX COLLECTED,DATE OF COLLECTION,TAX NAME,TAX SECTION,COLLECTION CODE,TCS RATE\n';

    sortedData.forEach((row, idx) => {
      csv += `${idx + 1},"${row.partyName}","${row.invoiceNo}",${row.totalValue},${row.amountReceived},${row.totalTaxCollected},"${row.dateOfCollection}","${row.taxName}","${row.taxSection}","${row.collectionCode}","${row.tcsRate}"\n`;
    });

    csv += `\nTotal Sale With TCS: ₹ ${totals.totalSaleWithTcs.toFixed(2)},Total TCS: ₹ ${totals.totalTcs.toFixed(2)}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Form_27EQ_${fromDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Form No. 27EQ to Excel/CSV!');
  };

  // Print
  const handlePrint = () => {
    showToast('Preparing Form No. 27EQ for print...');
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
        onPeriodChange={handlePeriodSelect}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUB-HEADER: SEARCH BAR  */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-200 flex items-center">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder=""
            className="w-full pl-8 pr-3 py-1 bg-white border border-slate-300 rounded text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* TABLE CONTAINER WITH UNBOUNDED RESIZING */}
      <div className="flex-1 overflow-auto bg-white relative">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="bg-[#f8fafc] text-slate-700 font-bold sticky top-0 z-20 border-b border-slate-200 select-none">
            <tr>
              {/* # */}
              <th
                style={{
                  width: colWidths.idx ? `${colWidths.idx}px` : undefined,
                  minWidth: colWidths.idx ? `${colWidths.idx}px` : '45px',
                }}
                className="py-2.5 px-3 text-center border-r border-slate-200 text-slate-500 relative group font-semibold"
              >
                <span>#</span>
                <ResizeHandle onMouseDown={(e) => handleResizeStart('idx', e, 35)} />
              </th>

              {/* PARTY NAME */}
              <th
                style={{
                  width: colWidths.partyName ? `${colWidths.partyName}px` : undefined,
                  minWidth: colWidths.partyName ? `${colWidths.partyName}px` : '180px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('partyName')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>PARTY NAME</span>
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
                <ResizeHandle onMouseDown={(e) => handleResizeStart('partyName', e, 140)} />
              </th>

              {/* INVOICE NO */}
              <th
                style={{
                  width: colWidths.invoiceNo ? `${colWidths.invoiceNo}px` : undefined,
                  minWidth: colWidths.invoiceNo ? `${colWidths.invoiceNo}px` : '130px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('invoiceNo')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>INVOICE NO</span>
                    <TableSortIcon columnKey="invoiceNo" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'invoiceNo' ? null : 'invoiceNo')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.invoiceNo ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'invoiceNo' && (
                  <CommonTableColumnFilter
                    columnKey="invoiceNo"
                    title="Invoice No"
                    filterType="text"
                    currentFilter={colFilters.invoiceNo}
                    onApply={(f) => setColFilters({ ...colFilters, invoiceNo: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.invoiceNo;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('invoiceNo', e, 100)} />
              </th>

              {/* TOTAL VALUE */}
              <th
                style={{
                  width: colWidths.totalValue ? `${colWidths.totalValue}px` : undefined,
                  minWidth: colWidths.totalValue ? `${colWidths.totalValue}px` : '130px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('totalValue')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>TOTAL VALUE</span>
                    <TableSortIcon columnKey="totalValue" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'totalValue' ? null : 'totalValue')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.totalValue ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'totalValue' && (
                  <CommonTableColumnFilter
                    columnKey="totalValue"
                    title="Total Value"
                    filterType="number"
                    currentFilter={colFilters.totalValue}
                    onApply={(f) => setColFilters({ ...colFilters, totalValue: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.totalValue;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('totalValue', e, 100)} />
              </th>

              {/* AMOUNT RECEIVED */}
              <th
                style={{
                  width: colWidths.amountReceived ? `${colWidths.amountReceived}px` : undefined,
                  minWidth: colWidths.amountReceived ? `${colWidths.amountReceived}px` : '140px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('amountReceived')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>AMOUNT RECEIVED</span>
                    <TableSortIcon columnKey="amountReceived" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'amountReceived' ? null : 'amountReceived')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.amountReceived ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'amountReceived' && (
                  <CommonTableColumnFilter
                    columnKey="amountReceived"
                    title="Amount Received"
                    filterType="number"
                    currentFilter={colFilters.amountReceived}
                    onApply={(f) => setColFilters({ ...colFilters, amountReceived: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.amountReceived;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('amountReceived', e, 110)} />
              </th>

              {/* TOTAL TAX COLLECTED */}
              <th
                style={{
                  width: colWidths.totalTaxCollected ? `${colWidths.totalTaxCollected}px` : undefined,
                  minWidth: colWidths.totalTaxCollected ? `${colWidths.totalTaxCollected}px` : '160px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('totalTaxCollected')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>TOTAL TAX COLLECTION</span>
                    <TableSortIcon columnKey="totalTaxCollected" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'totalTaxCollected' ? null : 'totalTaxCollected')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.totalTaxCollected ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'totalTaxCollected' && (
                  <CommonTableColumnFilter
                    columnKey="totalTaxCollected"
                    title="Total Tax Collected"
                    filterType="number"
                    currentFilter={colFilters.totalTaxCollected}
                    onApply={(f) => setColFilters({ ...colFilters, totalTaxCollected: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.totalTaxCollected;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('totalTaxCollected', e, 120)} />
              </th>

              {/* DATE OF COLLECTION */}
              <th
                style={{
                  width: colWidths.dateOfCollection ? `${colWidths.dateOfCollection}px` : undefined,
                  minWidth: colWidths.dateOfCollection ? `${colWidths.dateOfCollection}px` : '140px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('dateOfCollection')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>DATE OF COLL...</span>
                    <TableSortIcon columnKey="dateOfCollection" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'dateOfCollection' ? null : 'dateOfCollection')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.dateOfCollection ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'dateOfCollection' && (
                  <CommonTableColumnFilter
                    columnKey="dateOfCollection"
                    title="Date of Collection"
                    filterType="text"
                    currentFilter={colFilters.dateOfCollection}
                    onApply={(f) => setColFilters({ ...colFilters, dateOfCollection: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.dateOfCollection;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('dateOfCollection', e, 110)} />
              </th>

              {/* TAX NAME */}
              <th
                style={{
                  width: colWidths.taxName ? `${colWidths.taxName}px` : undefined,
                  minWidth: colWidths.taxName ? `${colWidths.taxName}px` : '150px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('taxName')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>TAX NAME</span>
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
                <ResizeHandle onMouseDown={(e) => handleResizeStart('taxName', e, 110)} />
              </th>

              {/* TAX SECTION */}
              <th
                style={{
                  width: colWidths.taxSection ? `${colWidths.taxSection}px` : undefined,
                  minWidth: colWidths.taxSection ? `${colWidths.taxSection}px` : '130px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('taxSection')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>TAX SECTION</span>
                    <TableSortIcon columnKey="taxSection" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'taxSection' ? null : 'taxSection')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.taxSection ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'taxSection' && (
                  <CommonTableColumnFilter
                    columnKey="taxSection"
                    title="Tax Section"
                    filterType="text"
                    currentFilter={colFilters.taxSection}
                    onApply={(f) => setColFilters({ ...colFilters, taxSection: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.taxSection;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('taxSection', e, 100)} />
              </th>

              {/* COLLECTION CODE */}
              <th
                style={{
                  width: colWidths.collectionCode ? `${colWidths.collectionCode}px` : undefined,
                  minWidth: colWidths.collectionCode ? `${colWidths.collectionCode}px` : '130px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group text-center"
              >
                <div className="flex items-center justify-center gap-1">
                  <div
                    onClick={() => handleSort('collectionCode')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>COLLECTION CODE</span>
                    <TableSortIcon columnKey="collectionCode" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'collectionCode' ? null : 'collectionCode')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.collectionCode ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'collectionCode' && (
                  <CommonTableColumnFilter
                    columnKey="collectionCode"
                    title="Collection Code"
                    filterType="text"
                    currentFilter={colFilters.collectionCode}
                    onApply={(f) => setColFilters({ ...colFilters, collectionCode: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.collectionCode;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('collectionCode', e, 100)} />
              </th>

              {/* TCS RATE */}
              <th
                style={{
                  width: colWidths.tcsRate ? `${colWidths.tcsRate}px` : undefined,
                  minWidth: colWidths.tcsRate ? `${colWidths.tcsRate}px` : '110px',
                }}
                className="py-2.5 px-3 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('rateNum')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap' >TCS RATE (%)</span>
                    <TableSortIcon columnKey="rateNum" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'tcsRate' ? null : 'tcsRate')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.tcsRate ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'tcsRate' && (
                  <CommonTableColumnFilter
                    columnKey="tcsRate"
                    title="TCS Rate"
                    filterType="text"
                    currentFilter={colFilters.tcsRate}
                    onApply={(f) => setColFilters({ ...colFilters, tcsRate: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.tcsRate;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('tcsRate', e, 90)} />
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length === 0 ? (
              /* EMPTY STATE */
              <tr>
                <td colSpan={11} className="py-28 text-center">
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
                      No data is available for Form No. 27EQ.
                    </p>
                    <p className="text-slate-400 text-[11px] mt-0.5">
                      Please try again after making relevant changes.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr
                  key={row.id}
                  onClick={() => setSelectedEntry(row)}
                  className="hover:bg-slate-50/80 transition text-xs cursor-pointer"
                >
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 font-mono text-slate-600">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.partyName}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700">
                    {row.invoiceNo}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    ₹ {row.totalValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    ₹ {row.amountReceived.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono font-bold text-slate-900">
                    ₹ {row.totalTaxCollected.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.dateOfCollection}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-800">
                    {row.taxName}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700">
                    {row.taxSection}
                  </td>
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 font-bold text-slate-700">
                    {row.collectionCode}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-900 font-semibold">
                    {row.tcsRate}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER BAR  */}
      <div data-report-summary className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-xs font-semibold text-slate-800 select-none">
        <div>
          <span>Total Sale With TCS: </span>
          <span className="font-bold text-emerald-600">₹ {totals.totalSaleWithTcs.toFixed(2)}</span>
        </div>
        <div>
          <span>Total TCS: </span>
          <span className="font-bold">₹ {totals.totalTcs.toFixed(2)}</span>
        </div>
      </div>

      {/* TCS Entry Details Modal */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Form 27EQ TCS Details
            </h3>
            <p className="text-xs text-slate-500 mb-4">{selectedEntry.partyName}</p>

            <div className="space-y-2 text-xs border-y border-slate-100 py-3 mb-4">
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice No:</span>
                <span className="font-mono font-medium text-slate-800">{selectedEntry.invoiceNo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Party PAN:</span>
                <span className="font-mono text-slate-800">{selectedEntry.pan || 'PANNOTREQ'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Section:</span>
                <span className="font-medium text-slate-800">{selectedEntry.taxSection}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">TCS Rate:</span>
                <span className="font-bold text-slate-900">{selectedEntry.tcsRate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date of Collection:</span>
                <span className="text-slate-800">{selectedEntry.dateOfCollection}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Invoice Amount:</span>
                <span className="font-mono text-slate-800">₹ {selectedEntry.totalValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 font-bold">
                <span className="text-slate-900">TCS Collected:</span>
                <span className="text-emerald-700 font-mono">₹ {selectedEntry.totalTaxCollected.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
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
