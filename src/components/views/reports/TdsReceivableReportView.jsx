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

export default function TdsReceivableReportView() {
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

  // TDS Receivable dataset - default empty  
  const [tdsData, setTdsData] = useState([]);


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
    return tdsData.filter((row) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchParty = row.partyName?.toLowerCase().includes(q);
        const matchInv = row.invoiceNo?.toLowerCase().includes(q);
        const matchSec = row.taxSection?.toLowerCase().includes(q);
        const matchType = row.transactionType?.toLowerCase().includes(q);
        if (!matchParty && !matchInv && !matchSec && !matchType) return false;
      }

      if (fromDate && toDate && !isDateInRange(row.dateOfDeduction || row.date, fromDate, toDate)) {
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
  }, [tdsData, searchQuery, colFilters, fromDate, toDate]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('partyName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 45,
      partyName: 220,
      transactionType: 140,
      invoiceNo: 130,
      totalAmount: 140,
      taxableAmount: 140,
      tdsReceivable: 140,
      dateOfDeduction: 140,
      taxName: 180,
      taxSection: 130,
      deductionCode: 130,
      tdsRate: 110,
    },
    'tds_receivable_report_col_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        totalSaleWithTds: acc.totalSaleWithTds + (Number(r.totalAmount) || 0),
        totalTds: acc.totalTds + (Number(r.tdsReceivable) || 0),
      }),
      { totalSaleWithTds: 0, totalTds: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'TDS Receivable Report (TDS Deducted by Customers on Sales)\n';
    csv += `Period: ${period} (${fromDate} To ${toDate}), Firm: ${selectedFirm}\n\n`;
    csv += '#,PARTY NAME,TRANSACTION TYPE,INVOICE NO,TOTAL AMOUNT,TAXABLE AMOUNT,TDS RECEIVABLE,DATE OF DEDUCTION,TAX NAME,TAX SECTION,COLLECTION CODE,TDS RATE\n';

    sortedData.forEach((row, idx) => {
      csv += `${idx + 1},"${row.partyName}","${row.transactionType}","${row.invoiceNo}",${row.totalAmount},${row.taxableAmount},${row.tdsReceivable},"${row.dateOfDeduction}","${row.taxName}","${row.taxSection}","${row.deductionCode}","${row.tdsRate}"\n`;
    });

    csv += `\nTotal Sale With TDS: ₹ ${totals.totalSaleWithTds.toFixed(2)},Total TDS: ₹ ${totals.totalTds.toFixed(2)}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `TDS_Receivable_${fromDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported TDS Receivable Report to Excel/CSV!');
  };

  // Print
  const handlePrint = () => {
    showToast('Preparing TDS Receivable Report for print...');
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

      {/* SUB-HEADER: SEARCH BAR   */}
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

              {/* TRANSACTION TYPE */}
              <th
                style={{
                  width: colWidths.transactionType ? `${colWidths.transactionType}px` : undefined,
                  minWidth: colWidths.transactionType ? `${colWidths.transactionType}px` : '140px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('transactionType')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>TRANSACTION TYPE</span>
                    <TableSortIcon columnKey="transactionType" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'transactionType' ? null : 'transactionType')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.transactionType ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'transactionType' && (
                  <CommonTableColumnFilter
                    columnKey="transactionType"
                    title="Transaction Type"
                    filterType="text"
                    currentFilter={colFilters.transactionType}
                    onApply={(f) => setColFilters({ ...colFilters, transactionType: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.transactionType;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('transactionType', e, 110)} />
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

              {/* TOTAL AMOUNT */}
              <th
                style={{
                  width: colWidths.totalAmount ? `${colWidths.totalAmount}px` : undefined,
                  minWidth: colWidths.totalAmount ? `${colWidths.totalAmount}px` : '140px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('totalAmount')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>TOTAL AMOUNT</span>
                    <TableSortIcon columnKey="totalAmount" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'totalAmount' ? null : 'totalAmount')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.totalAmount ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'totalAmount' && (
                  <CommonTableColumnFilter
                    columnKey="totalAmount"
                    title="Total Amount"
                    filterType="number"
                    currentFilter={colFilters.totalAmount}
                    onApply={(f) => setColFilters({ ...colFilters, totalAmount: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.totalAmount;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('totalAmount', e, 110)} />
              </th>

              {/* TAXABLE AMOUNT */}
              <th
                style={{
                  width: colWidths.taxableAmount ? `${colWidths.taxableAmount}px` : undefined,
                  minWidth: colWidths.taxableAmount ? `${colWidths.taxableAmount}px` : '140px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('taxableAmount')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>TAXABLE AMOUNT</span>
                    <TableSortIcon columnKey="taxableAmount" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'taxableAmount' ? null : 'taxableAmount')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.taxableAmount ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'taxableAmount' && (
                  <CommonTableColumnFilter
                    columnKey="taxableAmount"
                    title="Taxable Amount"
                    filterType="number"
                    currentFilter={colFilters.taxableAmount}
                    onApply={(f) => setColFilters({ ...colFilters, taxableAmount: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.taxableAmount;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('taxableAmount', e, 110)} />
              </th>

              {/* TDS RECEIVABLE */}
              <th
                style={{
                  width: colWidths.tdsReceivable ? `${colWidths.tdsReceivable}px` : undefined,
                  minWidth: colWidths.tdsReceivable ? `${colWidths.tdsReceivable}px` : '140px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('tdsReceivable')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>TDS RECEIVABLE</span>
                    <TableSortIcon columnKey="tdsReceivable" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'tdsReceivable' ? null : 'tdsReceivable')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.tdsReceivable ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'tdsReceivable' && (
                  <CommonTableColumnFilter
                    columnKey="tdsReceivable"
                    title="TDS Receivable"
                    filterType="number"
                    currentFilter={colFilters.tdsReceivable}
                    onApply={(f) => setColFilters({ ...colFilters, tdsReceivable: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.tdsReceivable;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('tdsReceivable', e, 110)} />
              </th>

              {/* DATE OF DEDUCTION */}
              <th
                style={{
                  width: colWidths.dateOfDeduction ? `${colWidths.dateOfDeduction}px` : undefined,
                  minWidth: colWidths.dateOfDeduction ? `${colWidths.dateOfDeduction}px` : '140px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('dateOfDeduction')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>DATE OF DEDUCTION</span>
                    <TableSortIcon columnKey="dateOfDeduction" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'dateOfDeduction' ? null : 'dateOfDeduction')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.dateOfDeduction ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'dateOfDeduction' && (
                  <CommonTableColumnFilter
                    columnKey="dateOfDeduction"
                    title="Date of Deduction"
                    filterType="text"
                    currentFilter={colFilters.dateOfDeduction}
                    onApply={(f) => setColFilters({ ...colFilters, dateOfDeduction: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.dateOfDeduction;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('dateOfDeduction', e, 110)} />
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

              {/* DEDUCTION CODE */}
              <th
                style={{
                  width: colWidths.deductionCode ? `${colWidths.deductionCode}px` : undefined,
                  minWidth: colWidths.deductionCode ? `${colWidths.deductionCode}px` : '130px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 relative group text-center"
              >
                <div className="flex items-center justify-center gap-1">
                  <div
                    onClick={() => handleSort('deductionCode')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>COLLECTION CODE</span>
                    <TableSortIcon columnKey="deductionCode" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'deductionCode' ? null : 'deductionCode')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.deductionCode ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'deductionCode' && (
                  <CommonTableColumnFilter
                    columnKey="deductionCode"
                    title="Deduction Code"
                    filterType="text"
                    currentFilter={colFilters.deductionCode}
                    onApply={(f) => setColFilters({ ...colFilters, deductionCode: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.deductionCode;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('deductionCode', e, 100)} />
              </th>

              {/* TDS RATE */}
              <th
                style={{
                  width: colWidths.tdsRate ? `${colWidths.tdsRate}px` : undefined,
                  minWidth: colWidths.tdsRate ? `${colWidths.tdsRate}px` : '110px',
                }}
                className="py-2.5 px-3 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('rateNum')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span className='text-nowrap'>TDS RATE (%)  </span>
                    <TableSortIcon columnKey="rateNum" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'tdsRate' ? null : 'tdsRate')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.tdsRate ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'tdsRate' && (
                  <CommonTableColumnFilter
                    columnKey="tdsRate"
                    title="TDS Rate"
                    filterType="text"
                    currentFilter={colFilters.tdsRate}
                    onApply={(f) => setColFilters({ ...colFilters, tdsRate: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.tdsRate;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('tdsRate', e, 90)} />
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length === 0 ? (
              /* EMPTY STATE  */
              <tr>
                <td colSpan={12} className="py-28 text-center">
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

                    <p className="text-slate-800 text-sm font-bold leading-relaxed">
                      No Data Available!
                    </p>
                    <p className="text-slate-400 text-xs mt-1">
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
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-700">
                    {row.transactionType}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700">
                    {row.invoiceNo}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    ₹ {row.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    ₹ {row.taxableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono font-bold text-slate-900">
                    ₹ {row.tdsReceivable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.dateOfDeduction}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-800">
                    {row.taxName}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700">
                    {row.taxSection}
                  </td>
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 font-bold text-slate-700">
                    {row.deductionCode}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-900 font-semibold">
                    {row.tdsRate}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER BAR  */}
      <div className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-xs font-semibold text-slate-800 select-none">
        <div>
          <span>Total Sale With TDS: </span>
          <span className="font-bold text-emerald-600">₹ {totals.totalSaleWithTds.toFixed(2)}</span>
        </div>
        <div>
          <span>Total TDS: </span>
          <span className="font-bold">₹ {totals.totalTds.toFixed(2)}</span>
        </div>
      </div>

      {/* TDS Entry Details Modal */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              TDS Receivable Details (Form 16A Credit)
            </h3>
            <p className="text-xs text-slate-500 mb-4">{selectedEntry.partyName}</p>

            <div className="space-y-2 text-xs border-y border-slate-100 py-3 mb-4">
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice:</span>
                <span className="font-mono font-medium text-slate-800">{selectedEntry.invoiceNo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Deductor TAN:</span>
                <span className="font-mono text-slate-800">{selectedEntry.deductorTan || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">TDS Section:</span>
                <span className="font-medium text-slate-800">{selectedEntry.taxSection} ({selectedEntry.taxName})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Rate of Deduction:</span>
                <span className="font-bold text-slate-900">{selectedEntry.tdsRate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Deduction Date:</span>
                <span className="text-slate-800">{selectedEntry.dateOfDeduction}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice Taxable Amount:</span>
                <span className="font-mono text-slate-800">₹ {selectedEntry.taxableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 font-bold">
                <span className="text-slate-900">TDS Receivable (Credit):</span>
                <span className="text-emerald-700 font-mono">₹ {selectedEntry.tdsReceivable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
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
