import {
  Check,
  FileJson,
  Filter
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useReportAccessOverride } from '../../../features/reports/ReportAccessContext';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import useDocumentsWithLines from '../../../utils/documentLines';
import { buildGstr1Json } from '../../../utils/gstr1Json';
import partiesStorage from '../../../utils/partiesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function Gstr1ReportView() {
  const reportAccess = useReportAccessOverride();
  const isSharedViewOnly = Boolean(reportAccess?.readOnly);
  const canExport = !isSharedViewOnly || Boolean(reportAccess?.canExport);
  const [activeTab, setActiveTab] = useState('Sale'); // 'Sale' | 'Sale Return'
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
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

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

  const { invoices: storedInvoices, saleReturns: storedReturns } = useDocumentsWithLines(['invoices', 'saleReturns']);
  const { activeFirm } = useAuth() || {};
  const partiesVersion = useStorageVersion(partiesStorage);

  // The GSTIN is saved on the party, not on the invoice.
  const gstinOf = useMemo(() => {
    const byId = new Map();
    const byName = new Map();
    (partiesStorage.getParties?.() || []).forEach((p) => {
      const gstin = p.gstin || p.gstNumber || '';
      if (!gstin) return;
      if (p.id) byId.set(String(p.id), gstin);
      if (p.name) byName.set(p.name.trim().toLowerCase(), gstin);
    });
    return (doc) => doc.gstin || byId.get(String(doc.partyId || '')) || byName.get(String(doc.partyName || doc.party || '').trim().toLowerCase()) || '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partiesVersion]);

  // Live Sale Data mapped from backend
  const initialSaleData = useMemo(() => {
    return storedInvoices.map((inv, idx) => {
      const val = Number(inv.total ?? inv.grandTotal ?? 0);
      const taxable = Number(inv.taxableTotal ?? val);
      const igstAmt = Number(inv.igst ?? inv.igstTotal ?? 0);
      const cgstAmt = Number(inv.cgst ?? inv.cgstTotal ?? 0);
      const sgstAmt = Number(inv.sgst ?? inv.sgstTotal ?? 0);
      const explicitTaxSum = igstAmt + cgstAmt + sgstAmt;
      const totalTax = Number(inv.totalTax ?? (explicitTaxSum > 0 ? explicitTaxSum : Math.max(0, val - taxable)));
      const isIgst = igstAmt > 0;
      const inferredRate = taxable > 0 && totalTax > 0 ? Math.round((totalTax / taxable) * 10000) / 100 : 0;
      const lineRate = Number(inv.items?.[0]?.taxRate ?? inv.lines?.[0]?.taxRate ?? 0);
      const taxRate = Number(inv.taxRate ?? (lineRate > 0 ? lineRate : inferredRate));
      const isoDate = inv.rawDate && String(inv.rawDate).includes('-') ? String(inv.rawDate) : (inv.date && String(inv.date).includes('-') ? String(inv.date) : '');
      return {
        id: inv.id || idx + 1,
        gstin: gstinOf(inv),
        partyName: inv.partyName || inv.party || 'Cash Sale',
        invoiceNo: inv.invoiceNo || inv.docNo || String(inv.id || idx + 1),
        date: inv.date || 'Today',
        monthYear: isoDate ? `${isoDate.split('-')[1]}/${isoDate.split('-')[0]}` : '',
        value: val,
        taxRate: taxRate,
        cessRate: 0,
        taxableValue: taxable,
        igst: explicitTaxSum > 0 ? igstAmt : (isIgst ? totalTax : 0),
        cgst: explicitTaxSum > 0 ? cgstAmt : (!isIgst ? totalTax / 2 : 0),
        sgst: explicitTaxSum > 0 ? sgstAmt : (!isIgst ? totalTax / 2 : 0),
        cess: Number(inv.cessAmount ?? inv.cess ?? 0),
        placeOfSupply: inv.placeOfSupply || inv.stateOfSupply || inv.placeOfSupplyStateCode || '',
        isTaxExempted: taxRate === 0 && totalTax === 0,
      };
    });
  }, [storedInvoices, gstinOf]);

  // Live Sale Return Data mapped from backend
  const initialSaleReturnData = useMemo(() => {
    return storedReturns.map((ret, idx) => {
      const val = Number(ret.total ?? 0);
      const taxable = Number(ret.taxableTotal ?? val);
      const igstAmt = Number(ret.igst ?? ret.igstTotal ?? 0);
      const cgstAmt = Number(ret.cgst ?? ret.cgstTotal ?? 0);
      const sgstAmt = Number(ret.sgst ?? ret.sgstTotal ?? 0);
      const explicitTaxSum = igstAmt + cgstAmt + sgstAmt;
      const totalTax = Number(ret.totalTax ?? (explicitTaxSum > 0 ? explicitTaxSum : Math.max(0, val - taxable)));
      const isIgst = igstAmt > 0;
      const inferredRate = taxable > 0 && totalTax > 0 ? Math.round((totalTax / taxable) * 10000) / 100 : 0;
      const lineRate = Number(ret.items?.[0]?.taxRate ?? ret.lines?.[0]?.taxRate ?? 0);
      const taxRate = Number(ret.taxRate ?? (lineRate > 0 ? lineRate : inferredRate));
      const isoDate = ret.rawDate && String(ret.rawDate).includes('-') ? String(ret.rawDate) : (ret.date && String(ret.date).includes('-') ? String(ret.date) : '');
      return {
        id: ret.id || idx + 101,
        gstin: gstinOf(ret),
        partyName: ret.partyName || ret.party || 'Cash Sale',
        invoiceNo: ret.invoiceNo || ret.docNo || 'INV-01',
        invoiceDate: ret.date || 'Today',
        noteNo: ret.noteNo || ret.refNo || ret.docNo || `CN-${idx + 1}`,
        noteDate: ret.date || 'Today',
        monthYear: isoDate ? `${isoDate.split('-')[1]}/${isoDate.split('-')[0]}` : '',
        value: val,
        taxRate: taxRate,
        cessRate: 0,
        taxableValue: taxable,
        igst: explicitTaxSum > 0 ? igstAmt : (isIgst ? totalTax : 0),
        cgst: explicitTaxSum > 0 ? cgstAmt : (!isIgst ? totalTax / 2 : 0),
        sgst: explicitTaxSum > 0 ? sgstAmt : (!isIgst ? totalTax / 2 : 0),
        cess: Number(ret.cessAmount ?? ret.cess ?? 0),
        placeOfSupply: ret.placeOfSupply || ret.stateOfSupply || ret.placeOfSupplyStateCode || '',
      };
    });
  }, [storedReturns, gstinOf]);

  // Filtered Sale Data
  const filteredSaleData = useMemo(() => {
    return initialSaleData.filter((row) => {
      if (fromDate && toDate && !isDateInRange(row.date || row.invoiceDate || row.createdAt, fromDate, toDate)) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          (row.partyName && row.partyName.toLowerCase().includes(q)) ||
          (row.gstin && row.gstin.toLowerCase().includes(q)) ||
          (row.invoiceNo && row.invoiceNo.toLowerCase().includes(q)) ||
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
  }, [initialSaleData, searchQuery, colFilters, fromDate, toDate]);

  // Filtered Sale Return Data
  const filteredSaleReturnData = useMemo(() => {
    return initialSaleReturnData.filter((row) => {
      if (fromDate && toDate && !isDateInRange(row.invoiceDate || row.noteDate || row.date || row.createdAt, fromDate, toDate)) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          (row.partyName && row.partyName.toLowerCase().includes(q)) ||
          (row.gstin && row.gstin.toLowerCase().includes(q)) ||
          (row.invoiceNo && row.invoiceNo.toLowerCase().includes(q)) ||
          (row.noteNo && row.noteNo.toLowerCase().includes(q)) ||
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
  }, [initialSaleReturnData, searchQuery, colFilters, fromDate, toDate]);

  // Sort hook for Sale tab
  const { sortConfig: saleSortConfig, handleSort: handleSaleSort, sortItems: sortSaleItems } = useTableSort(
    'invoiceNo',
    'asc'
  );
  const sortedSaleData = useMemo(() => sortSaleItems(filteredSaleData), [filteredSaleData, sortSaleItems]);

  // Sort hook for Sale Return tab
  const { sortConfig: returnSortConfig, handleSort: handleReturnSort, sortItems: sortReturnItems } = useTableSort(
    'noteNo',
    'asc'
  );
  const sortedReturnData = useMemo(() => sortReturnItems(filteredSaleReturnData), [filteredSaleReturnData, sortReturnItems]);

  // Table Resize hook for Sale tab - UNBOUNDED RESIZING
  const { colWidths: saleColWidths, handleResizeStart: handleSaleResize } = useTableResize(
    {
      gstin: 130,
      partyName: 200,
      invoiceNo: 110,
      date: 110,
      value: 120,
      taxRate: 90,
      cessRate: 90,
      taxableValue: 125,
      igst: 110,
      cgst: 100,
      sgst: 100,
      cess: 90,
      placeOfSupply: 160,
    },
    'gstr1_sale_widths'
  );

  // Table Resize hook for Sale Return tab - UNBOUNDED RESIZING
  const { colWidths: returnColWidths, handleResizeStart: handleReturnResize } = useTableResize(
    {
      gstin: 130,
      partyName: 190,
      invoiceNo: 110,
      invoiceDate: 110,
      noteNo: 110,
      noteDate: 110,
      value: 120,
      taxRate: 90,
      cessRate: 90,
      taxableValue: 125,
      igst: 110,
      cgst: 100,
      sgst: 100,
      cess: 90,
      placeOfSupply: 160,
    },
    'gstr1_return_widths'
  );

  // Totals for Sale
  const saleTotals = useMemo(() => {
    return sortedSaleData.reduce(
      (acc, r) => ({
        value: acc.value + (Number(r.value) || 0),
        taxableValue: acc.taxableValue + (Number(r.taxableValue) || 0),
        igst: acc.igst + (Number(r.igst) || 0),
        cgst: acc.cgst + (Number(r.cgst) || 0),
        sgst: acc.sgst + (Number(r.sgst) || 0),
        cess: acc.cess + (Number(r.cess) || 0),
      }),
      { value: 0, taxableValue: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 }
    );
  }, [sortedSaleData]);

  // Totals for Sale Return
  const returnTotals = useMemo(() => {
    return sortedReturnData.reduce(
      (acc, r) => ({
        value: acc.value + (Number(r.value) || 0),
        taxableValue: acc.taxableValue + (Number(r.taxableValue) || 0),
        igst: acc.igst + (Number(r.igst) || 0),
        cgst: acc.cgst + (Number(r.cgst) || 0),
        sgst: acc.sgst + (Number(r.sgst) || 0),
        cess: acc.cess + (Number(r.cess) || 0),
      }),
      { value: 0, taxableValue: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 }
    );
  }, [sortedReturnData]);

  // JSON Export (Standard GSTR-1 Schema for GST Portal Filing)
  const handleExportJson = () => {
    const formattedFp = fromMonth.replace('/', '');
    const ids = (rows) => new Set(rows.map((r) => String(r.id)));
    const saleIds = ids(filteredSaleData);
    const returnIds = ids(filteredSaleReturnData);
    let gstr1Payload;
    try {
      gstr1Payload = buildGstr1Json({
        gstin: reportAccess?.firm?.gstin || activeFirm?.gstin || '',
        period: formattedFp,
        invoices: storedInvoices.filter((d) => saleIds.has(String(d.id))),
        returns: storedReturns.filter((d) => returnIds.has(String(d.id))),
        gstinOf,
      });
    } catch (err) {
      showToast(err.message);
      return;
    }

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(gstr1Payload, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `GSTR1_${formattedFp}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Downloaded GSTR-1 JSON. Check it in the GST offline tool before filing.');
  };

  // Excel Export
  const handleExportExcel = () => {
    let csv = '';
    if (activeTab === 'Sale') {
      csv += 'GSTR-1 Outward Supplies (Sale)\n';
      csv += `From Month/Year: ${fromMonth}, To Month/Year: ${toMonth}\n\n`;
      csv += 'GSTIN/UIN,Party Name,Invoice No.,Date,Value,Tax Rate,Cess Rate,Taxable Value,Integrated Tax,Central Tax,State/UT Tax,Cess,Place Of Supply(Name Of State)\n';
      sortedSaleData.forEach((row) => {
        csv += `"${row.gstin}","${row.partyName}","${row.invoiceNo}","${row.date}",${row.value},${row.taxRate}%,${row.cessRate}%,${row.taxableValue},${row.igst},${row.cgst},${row.sgst},${row.cess},"${row.placeOfSupply}"\n`;
      });
      csv += `Total,"",,"",${saleTotals.value},,,"${saleTotals.taxableValue}",${saleTotals.igst},${saleTotals.cgst},${saleTotals.sgst},${saleTotals.cess},""\n`;
    } else {
      csv += 'GSTR-1 Outward Supplies (Sale Return / Credit Notes)\n';
      csv += `From Month/Year: ${fromMonth}, To Month/Year: ${toMonth}\n\n`;
      csv += 'GSTIN/UIN,Party Name,Invoice No.,Invoice Date,Note No.,Note Date,Value,Tax Rate,Cess Rate,Taxable Value,Integrated Tax,Central Tax,State/UT Tax,Cess,Place Of Supply(Name Of State)\n';
      sortedReturnData.forEach((row) => {
        csv += `"${row.gstin}","${row.partyName}","${row.invoiceNo}","${row.invoiceDate}","${row.noteNo}","${row.noteDate}",${row.value},${row.taxRate}%,${row.cessRate}%,${row.taxableValue},${row.igst},${row.cgst},${row.sgst},${row.cess},"${row.placeOfSupply}"\n`;
      });
      csv += `Total,"",,"","","",${returnTotals.value},,,"${returnTotals.taxableValue}",${returnTotals.igst},${returnTotals.cgst},${returnTotals.sgst},${returnTotals.cess},""\n`;
    }

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `GSTR1_${activeTab.replace(' ', '_')}_${fromMonth.replace('/', '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported GSTR-1 ${activeTab} report to Excel/CSV!`);
  };

  const handlePrint = () => {
    showToast('Preparing GSTR-1 report for print...');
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
        onExportExcel={handleExportExcel}
        excelTitle="Export GSTR-1 to Excel"
        onPrint={handlePrint}
        printTitle="Print GSTR-1 Report"
        extraActions={
          canExport ? (
            <button
              type="button"
              onClick={() => {
                reportAccess?.onEvent?.('REPORT_EXPORTED', 'json');
                handleExportJson();
              }}
              title="Download GSTR-1 JSON"
              className="flex items-center gap-1.5 px-3 py-1.5 border border-sky-300 rounded-lg text-sky-700 bg-sky-50/60 hover:bg-sky-100/70 transition cursor-pointer font-medium text-xs shadow-2xs group"
            >
              <FileJson className="w-4 h-4 text-sky-600 group-hover:scale-105 transition-transform" />
              <span className="font-semibold">JSON</span>
              <span className="sr-only">Download GSTR-1 JSON</span>
            </button>
          ) : null
        }
      >
        <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none bg-[#f7effa] border border-[#753c8d]/30 rounded-full px-3 py-1 shadow-2xs">
          <input
            type="checkbox"
            checked={considerNonTaxAsExempted}
            onChange={(e) => setConsiderNonTaxAsExempted(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-[#753c8d]/40 text-[#753c8d] focus:ring-[#753c8d] cursor-pointer"
          />
          <span className="font-medium text-slate-700">Consider non tax as exempted</span>
        </label>
      </ReportTopBarFilters>

      {/* FULL-WIDTH TABS: SALE vs SALE RETURN */}
      <div className="flex border-b border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setActiveTab('Sale')}
          className={`flex-1 py-2.5 text-center text-xs font-semibold transition cursor-pointer relative ${activeTab === 'Sale'
              ? 'text-sky-600 font-bold'
              : 'text-slate-500 hover:text-slate-700'
            }`}
        >
          Sale
          {activeTab === 'Sale' && (
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-sky-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('Sale Return')}
          className={`flex-1 py-2.5 text-center text-xs font-semibold transition cursor-pointer relative ${activeTab === 'Sale Return'
              ? 'text-sky-600 font-bold'
              : 'text-slate-500 hover:text-slate-700'
            }`}
        >
          Sale Return
          {activeTab === 'Sale Return' && (
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-sky-500" />
          )}
        </button>
      </div>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white">
        {activeTab === 'Sale' ? (
          /* ========================================================
             SALE TAB TABLE (TWO-TIERED GROUPED HEADERS)
             ======================================================== */
          <table className="min-w-full w-max text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
              {/* TIER 1 HEADER */}
              <tr className="border-b border-slate-200">
                {/* GSTIN/UIN */}
                <th
                  rowSpan={2}
                  style={{
                    width: saleColWidths.gstin ? `${saleColWidths.gstin}px` : undefined,
                    minWidth: saleColWidths.gstin ? `${saleColWidths.gstin}px` : '130px',
                  }}
                  className="py-2 px-3 border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('gstin')}
                    >
                      GSTIN/UIN
                      <TableSortIcon sortConfig={saleSortConfig} colKey="gstin" />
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
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('gstin', e, 80)} />
                </th>

                {/* Party Name */}
                <th
                  rowSpan={2}
                  style={{
                    width: saleColWidths.partyName ? `${saleColWidths.partyName}px` : undefined,
                    minWidth: saleColWidths.partyName ? `${saleColWidths.partyName}px` : '180px',
                  }}
                  className="py-2 px-3 border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('partyName')}
                    >
                      Party Name
                      <TableSortIcon sortConfig={saleSortConfig} colKey="partyName" />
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
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('partyName', e, 100)} />
                </th>

                {/* Invoice Details Group Header */}
                <th
                  colSpan={3}
                  className="py-1 px-3 text-center border-r text-nowrap border-slate-200 bg-slate-50/50 text-[11px] font-semibold text-slate-600 border-b border-slate-200"
                >
                  Invoice Details
                </th>

                {/* Tax Rate */}
                <th
                  rowSpan={2}
                  style={{
                    width: saleColWidths.taxRate ? `${saleColWidths.taxRate}px` : undefined,
                    minWidth: saleColWidths.taxRate ? `${saleColWidths.taxRate}px` : '85px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('taxRate')}
                    >
                      Tax Rate
                      <TableSortIcon sortConfig={saleSortConfig} colKey="taxRate" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('taxRate', e, 60)} />
                </th>

                {/* Cess Rate */}
                <th
                  rowSpan={2}
                  style={{
                    width: saleColWidths.cessRate ? `${saleColWidths.cessRate}px` : undefined,
                    minWidth: saleColWidths.cessRate ? `${saleColWidths.cessRate}px` : '85px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('cessRate')}
                    >
                      Cess Rate
                      <TableSortIcon sortConfig={saleSortConfig} colKey="cessRate" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('cessRate', e, 60)} />
                </th>

                {/* Taxable Value */}
                <th
                  rowSpan={2}
                  style={{
                    width: saleColWidths.taxableValue ? `${saleColWidths.taxableValue}px` : undefined,
                    minWidth: saleColWidths.taxableValue ? `${saleColWidths.taxableValue}px` : '120px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('taxableValue')}
                    >
                      Taxable Value
                      <TableSortIcon sortConfig={saleSortConfig} colKey="taxableValue" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('taxableValue', e, 80)} />
                </th>

                {/* Amount Group Header */}
                <th
                  colSpan={4}
                  className="py-1 px-3 text-center border-r text-nowrap border-slate-200 bg-slate-50/50 text-[11px] font-semibold text-slate-600 border-b border-slate-200"
                >
                  Amount
                </th>

                {/* Place Of Supply(Name Of State) */}
                <th
                  rowSpan={2}
                  style={{
                    width: saleColWidths.placeOfSupply ? `${saleColWidths.placeOfSupply}px` : undefined,
                    minWidth: saleColWidths.placeOfSupply ? `${saleColWidths.placeOfSupply}px` : '160px',
                  }}
                  className="py-2 px-3 border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="cursor-pointer text-nowrap  hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('placeOfSupply')}
                    >
                      Place Of Supply(Name Of State)
                      <TableSortIcon sortConfig={saleSortConfig} colKey="placeOfSupply" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('placeOfSupply', e, 120)} />
                </th>
              </tr>

              {/* TIER 2 HEADER */}
              <tr>
                {/* Under Invoice Details: Invoice No. */}
                <th
                  style={{
                    width: saleColWidths.invoiceNo ? `${saleColWidths.invoiceNo}px` : undefined,
                    minWidth: saleColWidths.invoiceNo ? `${saleColWidths.invoiceNo}px` : '90px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('invoiceNo')}
                    >
                      Invoice No.
                      <TableSortIcon sortConfig={saleSortConfig} colKey="invoiceNo" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('invoiceNo', e, 60)} />
                </th>

                {/* Under Invoice Details: Date */}
                <th
                  style={{
                    width: saleColWidths.date ? `${saleColWidths.date}px` : undefined,
                    minWidth: saleColWidths.date ? `${saleColWidths.date}px` : '100px',
                  }}
                  className="py-2 px-3 text-center border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-center gap-1">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('date')}
                    >
                      Date
                      <TableSortIcon sortConfig={saleSortConfig} colKey="date" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('date', e, 70)} />
                </th>

                {/* Under Invoice Details: Value */}
                <th
                  style={{
                    width: saleColWidths.value ? `${saleColWidths.value}px` : undefined,
                    minWidth: saleColWidths.value ? `${saleColWidths.value}px` : '100px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('value')}
                    >
                      Value
                      <TableSortIcon sortConfig={saleSortConfig} colKey="value" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('value', e, 70)} />
                </th>

                {/* Under Amount: Integrated Tax */}
                <th
                  style={{
                    width: saleColWidths.igst ? `${saleColWidths.igst}px` : undefined,
                    minWidth: saleColWidths.igst ? `${saleColWidths.igst}px` : '100px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('igst')}
                    >
                      Integrated Tax
                      <TableSortIcon sortConfig={saleSortConfig} colKey="igst" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('igst', e, 70)} />
                </th>

                {/* Under Amount: Central Tax */}
                <th
                  style={{
                    width: saleColWidths.cgst ? `${saleColWidths.cgst}px` : undefined,
                    minWidth: saleColWidths.cgst ? `${saleColWidths.cgst}px` : '90px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('cgst')}
                    >
                      Central Tax
                      <TableSortIcon sortConfig={saleSortConfig} colKey="cgst" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('cgst', e, 65)} />
                </th>

                {/* Under Amount: State/UT Tax */}
                <th
                  style={{
                    width: saleColWidths.sgst ? `${saleColWidths.sgst}px` : undefined,
                    minWidth: saleColWidths.sgst ? `${saleColWidths.sgst}px` : '90px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('sgst')}
                    >
                      State/UT Tax
                      <TableSortIcon sortConfig={saleSortConfig} colKey="sgst" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('sgst', e, 65)} />
                </th>

                {/* Under Amount: Cess */}
                <th
                  style={{
                    width: saleColWidths.cess ? `${saleColWidths.cess}px` : undefined,
                    minWidth: saleColWidths.cess ? `${saleColWidths.cess}px` : '75px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer text-nowrap hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleSaleSort('cess')}
                    >
                      Cess
                      <TableSortIcon sortConfig={saleSortConfig} colKey="cess" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleSaleResize('cess', e, 55)} />
                </th>
              </tr>
            </thead>

            {/* TBODY: SALE DATA */}
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {sortedSaleData.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-24 text-nowrap text-center text-slate-500 font-medium">
                    No transactions to show
                  </td>
                </tr>
              ) : (
                sortedSaleData.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                    {/* GSTIN */}
                    <td className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-600">
                      {row.gstin || ''}
                    </td>

                    {/* Party Name */}
                    <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                      {row.partyName}
                    </td>

                    {/* Invoice No. */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                      {row.invoiceNo}
                    </td>

                    {/* Date */}
                    <td className="py-2.5 px-3 text-center border-r border-slate-100 text-slate-600">
                      {row.date}
                    </td>

                    {/* Value */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                      {row.value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* Tax Rate */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                      {row.taxRate}
                    </td>

                    {/* Cess Rate */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                      {row.cessRate}
                    </td>

                    {/* Taxable Value */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                      {row.taxableValue.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* Integrated Tax */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                      {row.igst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* Central Tax */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                      {row.cgst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* State/UT Tax */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                      {row.sgst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* Cess */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                      {row.cess.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* Place Of Supply */}
                    <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                      {row.placeOfSupply}
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {/* TFOOT: TOTAL ROW */}
            <tfoot className="sticky bottom-0 z-10 bg-white border-t border-slate-300 font-semibold text-xs text-slate-900 shadow-sm">
              <tr>
                <td className="py-2.5 px-3 border-r border-slate-200">Total</td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {saleTotals.value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {saleTotals.taxableValue.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {saleTotals.igst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {saleTotals.cgst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {saleTotals.sgst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {saleTotals.cess.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
              </tr>
            </tfoot>
          </table>
        ) : (
          /* ========================================================
             SALE RETURN TAB TABLE
             ======================================================== */
          <table className="min-w-full w-max text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
              {/* TIER 1 HEADER */}
              <tr className="border-b border-slate-200">
                {/* GSTIN/UIN */}
                <th
                  rowSpan={2}
                  style={{
                    width: returnColWidths.gstin ? `${returnColWidths.gstin}px` : undefined,
                    minWidth: returnColWidths.gstin ? `${returnColWidths.gstin}px` : '130px',
                  }}
                  className="py-2 px-3 border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('gstin')}
                    >
                      GSTIN/UIN
                      <TableSortIcon sortConfig={returnSortConfig} colKey="gstin" />
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'return_gstin' ? null : 'return_gstin');
                      }}
                      className={`p-0.5 rounded hover:bg-slate-100 transition cursor-pointer ${colFilters.return_gstin ? 'text-blue-600 font-bold' : 'text-slate-400'
                        }`}
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'return_gstin' && (
                    <CommonTableColumnFilter
                      columnKey="return_gstin"
                      title="GSTIN/UIN"
                      filterType="text"
                      currentFilter={colFilters.return_gstin}
                      onApply={(filterVal) => {
                        setColFilters((prev) => ({ ...prev, return_gstin: filterVal }));
                        setActiveFilterCol(null);
                      }}
                      onClear={() => {
                        setColFilters((prev) => {
                          const updated = { ...prev };
                          delete updated.return_gstin;
                          return updated;
                        });
                        setActiveFilterCol(null);
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('gstin', e, 80)} />
                </th>

                {/* Party Name */}
                <th
                  rowSpan={2}
                  style={{
                    width: returnColWidths.partyName ? `${returnColWidths.partyName}px` : undefined,
                    minWidth: returnColWidths.partyName ? `${returnColWidths.partyName}px` : '180px',
                  }}
                  className="py-2 px-3 border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('partyName')}
                    >
                      Party Name
                      <TableSortIcon sortConfig={returnSortConfig} colKey="partyName" />
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'return_partyName' ? null : 'return_partyName');
                      }}
                      className={`p-0.5 rounded hover:bg-slate-100 transition cursor-pointer ${colFilters.return_partyName ? 'text-blue-600 font-bold' : 'text-slate-400'
                        }`}
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'return_partyName' && (
                    <CommonTableColumnFilter
                      columnKey="return_partyName"
                      title="Party Name"
                      filterType="text"
                      currentFilter={colFilters.return_partyName}
                      onApply={(filterVal) => {
                        setColFilters((prev) => ({ ...prev, return_partyName: filterVal }));
                        setActiveFilterCol(null);
                      }}
                      onClear={() => {
                        setColFilters((prev) => {
                          const updated = { ...prev };
                          delete updated.return_partyName;
                          return updated;
                        });
                        setActiveFilterCol(null);
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('partyName', e, 100)} />
                </th>

                {/* Cr. Note Details Group Header (Spans 5 columns) */}
                <th
                  colSpan={5}
                  className="py-1 px-3 text-center border-r border-slate-200 bg-slate-50/50 text-[11px] font-semibold text-slate-600 border-b border-slate-200"
                >
                  Cr. Note Details
                </th>

                {/* Tax Rate */}
                <th
                  rowSpan={2}
                  style={{
                    width: returnColWidths.taxRate ? `${returnColWidths.taxRate}px` : undefined,
                    minWidth: returnColWidths.taxRate ? `${returnColWidths.taxRate}px` : '85px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('taxRate')}
                    >
                      Tax Rate
                      <TableSortIcon sortConfig={returnSortConfig} colKey="taxRate" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('taxRate', e, 60)} />
                </th>

                {/* Cess Rate */}
                <th
                  rowSpan={2}
                  style={{
                    width: returnColWidths.cessRate ? `${returnColWidths.cessRate}px` : undefined,
                    minWidth: returnColWidths.cessRate ? `${returnColWidths.cessRate}px` : '85px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('cessRate')}
                    >
                      Cess Rate
                      <TableSortIcon sortConfig={returnSortConfig} colKey="cessRate" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('cessRate', e, 60)} />
                </th>

                {/* Taxable Value */}
                <th
                  rowSpan={2}
                  style={{
                    width: returnColWidths.taxableValue ? `${returnColWidths.taxableValue}px` : undefined,
                    minWidth: returnColWidths.taxableValue ? `${returnColWidths.taxableValue}px` : '120px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('taxableValue')}
                    >
                      Taxable Value
                      <TableSortIcon sortConfig={returnSortConfig} colKey="taxableValue" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('taxableValue', e, 80)} />
                </th>

                {/* Amount Group Header */}
                <th
                  colSpan={4}
                  className="py-1 px-3 text-center border-r border-slate-200 bg-slate-50/50 text-[11px] font-semibold text-slate-600 border-b border-slate-200"
                >
                  Amount
                </th>

                {/* Place Of Supply(Name Of State) */}
                <th
                  rowSpan={2}
                  style={{
                    width: returnColWidths.placeOfSupply ? `${returnColWidths.placeOfSupply}px` : undefined,
                    minWidth: returnColWidths.placeOfSupply ? `${returnColWidths.placeOfSupply}px` : '160px',
                  }}
                  className="py-2 px-3 border-r border-slate-200 align-middle relative group"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('placeOfSupply')}
                    >
                      Place Of Supply(Name Of State)
                      <TableSortIcon sortConfig={returnSortConfig} colKey="placeOfSupply" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('placeOfSupply', e, 120)} />
                </th>
              </tr>

              {/* TIER 2 HEADER */}
              <tr>
                {/* Under Cr. Note Details: Invoice No. */}
                <th
                  style={{
                    width: returnColWidths.invoiceNo ? `${returnColWidths.invoiceNo}px` : undefined,
                    minWidth: returnColWidths.invoiceNo ? `${returnColWidths.invoiceNo}px` : '90px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('invoiceNo')}
                    >
                      Invoice No.
                      <TableSortIcon sortConfig={returnSortConfig} colKey="invoiceNo" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('invoiceNo', e, 60)} />
                </th>

                {/* Under Cr. Note Details: Invoice Date */}
                <th
                  style={{
                    width: returnColWidths.invoiceDate ? `${returnColWidths.invoiceDate}px` : undefined,
                    minWidth: returnColWidths.invoiceDate ? `${returnColWidths.invoiceDate}px` : '100px',
                  }}
                  className="py-2 px-3 text-center border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-center gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('invoiceDate')}
                    >
                      Invoice Date
                      <TableSortIcon sortConfig={returnSortConfig} colKey="invoiceDate" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('invoiceDate', e, 70)} />
                </th>

                {/* Under Cr. Note Details: Note No.  */}
                <th
                  style={{
                    width: returnColWidths.noteNo ? `${returnColWidths.noteNo}px` : undefined,
                    minWidth: returnColWidths.noteNo ? `${returnColWidths.noteNo}px` : '90px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('noteNo')}
                    >
                      Note No.
                      <TableSortIcon sortConfig={returnSortConfig} colKey="noteNo" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('noteNo', e, 60)} />
                </th>

                {/* Under Cr. Note Details: Note Date */}
                <th
                  style={{
                    width: returnColWidths.noteDate ? `${returnColWidths.noteDate}px` : undefined,
                    minWidth: returnColWidths.noteDate ? `${returnColWidths.noteDate}px` : '100px',
                  }}
                  className="py-2 px-3 text-center border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-center gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('noteDate')}
                    >
                      Note Date
                      <TableSortIcon sortConfig={returnSortConfig} colKey="noteDate" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('noteDate', e, 70)} />
                </th>

                {/* Under Cr. Note Details: Value */}
                <th
                  style={{
                    width: returnColWidths.value ? `${returnColWidths.value}px` : undefined,
                    minWidth: returnColWidths.value ? `${returnColWidths.value}px` : '100px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('value')}
                    >
                      Value
                      <TableSortIcon sortConfig={returnSortConfig} colKey="value" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('value', e, 70)} />
                </th>

                {/* Under Amount: Integrated Tax */}
                <th
                  style={{
                    width: returnColWidths.igst ? `${returnColWidths.igst}px` : undefined,
                    minWidth: returnColWidths.igst ? `${returnColWidths.igst}px` : '100px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('igst')}
                    >
                      Integrated Tax
                      <TableSortIcon sortConfig={returnSortConfig} colKey="igst" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('igst', e, 70)} />
                </th>

                {/* Under Amount: Central Tax */}
                <th
                  style={{
                    width: returnColWidths.cgst ? `${returnColWidths.cgst}px` : undefined,
                    minWidth: returnColWidths.cgst ? `${returnColWidths.cgst}px` : '90px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('cgst')}
                    >
                      Central Tax
                      <TableSortIcon sortConfig={returnSortConfig} colKey="cgst" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('cgst', e, 65)} />
                </th>

                {/* Under Amount: State/UT Tax */}
                <th
                  style={{
                    width: returnColWidths.sgst ? `${returnColWidths.sgst}px` : undefined,
                    minWidth: returnColWidths.sgst ? `${returnColWidths.sgst}px` : '90px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('sgst')}
                    >
                      State/UT Tax
                      <TableSortIcon sortConfig={returnSortConfig} colKey="sgst" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('sgst', e, 65)} />
                </th>

                {/* Under Amount: Cess */}
                <th
                  style={{
                    width: returnColWidths.cess ? `${returnColWidths.cess}px` : undefined,
                    minWidth: returnColWidths.cess ? `${returnColWidths.cess}px` : '75px',
                  }}
                  className="py-2 px-3 text-right border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
                      onClick={() => handleReturnSort('cess')}
                    >
                      Cess
                      <TableSortIcon sortConfig={returnSortConfig} colKey="cess" />
                    </span>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleReturnResize('cess', e, 55)} />
                </th>
              </tr>
            </thead>

            {/* TBODY: SALE RETURN DATA */}
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {sortedReturnData.length === 0 ? (
                <tr>
                  <td colSpan={15} className="py-24 text-center text-slate-500 font-medium">
                    No transactions to show
                  </td>
                </tr>
              ) : (
                sortedReturnData.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                    {/* GSTIN */}
                    <td className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-600">
                      {row.gstin || ''}
                    </td>

                    {/* Party Name */}
                    <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                      {row.partyName}
                    </td>

                    {/* Invoice No. */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                      {row.invoiceNo}
                    </td>

                    {/* Invoice Date */}
                    <td className="py-2.5 px-3 text-center border-r border-slate-100 text-slate-600">
                      {row.invoiceDate}
                    </td>

                    {/* Note No. */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono font-medium text-slate-800">
                      {row.noteNo}
                    </td>

                    {/* Note Date */}
                    <td className="py-2.5 px-3 text-center border-r border-slate-100 text-slate-600">
                      {row.noteDate}
                    </td>

                    {/* Value */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                      {row.value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* Tax Rate */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                      {row.taxRate}
                    </td>

                    {/* Cess Rate */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-600">
                      {row.cessRate}
                    </td>

                    {/* Taxable Value */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                      {row.taxableValue.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* Integrated Tax */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                      {row.igst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* Central Tax */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                      {row.cgst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* State/UT Tax */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                      {row.sgst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* Cess */}
                    <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-700">
                      {row.cess.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </td>

                    {/* Place Of Supply */}
                    <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                      {row.placeOfSupply}
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {/* TFOOT: TOTAL ROW FOR RETURN */}
            <tfoot className="sticky bottom-0 z-10 bg-white border-t border-slate-300 font-semibold text-xs text-slate-900 shadow-sm">
              <tr>
                <td className="py-2.5 px-3 border-r border-slate-200">Total</td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {returnTotals.value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {returnTotals.taxableValue.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {returnTotals.igst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {returnTotals.cgst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {returnTotals.sgst.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono">
                  {returnTotals.cess.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200"></td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  );
}
