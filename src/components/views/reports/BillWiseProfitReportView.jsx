import {
  Check,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTableResize } from '../../../hooks/useTableResize';
import { useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import api from '../../../services/api';
import itemsStorage from '../../../utils/itemsStorage';
import { fetchAllPages } from '../../../utils/paginationUtils';
import salesStorage, { mapBackendTransactionToFrontend } from '../../../utils/salesStorage';
import { applyColumnFilters } from '../../../utils/tableFilterUtils';
import { ReportSubtitleFilters, ReportTopBarFilters } from '../../common/CommonReportFilters';
import ResizableTh from '../../common/ResizableTh';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function BillWiseProfitReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [partyFilter, setPartyFilter] = useState('');

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [toastMessage, setToastMessage] = useState('');
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const datePickerRef = useRef(null);

  // Database & live storage states
  const [dbInvoices, setDbInvoices] = useState([]);
  const [storageTick, setStorageTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Column filter state
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});

  // Sorting state using universal hook
  const { sortConfig, handleSort, sortItems } = useTableSort();

  // Column resizing state using universal hook
  const { colWidths, handleResizeStart } = useTableResize(
    {
      date: 130,
      invoiceNo: 150,
      party: 220,
      totalSaleAmount: 180,
      profit: 180,
      details: 100,
    },
    'bill_wise_profit_table'
  );

  // Close datepicker popover on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (datePickerRef.current && !datePickerRef.current.contains(event.target)) {
        setIsDatePickerOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Listen to live sales & product storage events
  useEffect(() => {
    const handleUpdate = () => setStorageTick((t) => t + 1);
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
  }, []);

  // Fetch real database invoices
  useEffect(() => {
    let active = true;
    const fetchInvoices = async () => {
      try {
        setIsLoading(true);
        const list = await fetchAllPages((q) => api.sales.listInvoices(q), { includeLines: true });
        if (active) {
          setDbInvoices(list.map(mapBackendTransactionToFrontend).filter(Boolean));
        }
      } catch (e) {
        // Fallback gracefully to live local storage
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchInvoices();
    return () => { active = false; };
  }, [storageTick]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Base Data computed from database and storage
  const invoicesData = useMemo(() => {
    const localInvoices = salesStorage.getSaleInvoices ? salesStorage.getSaleInvoices() : [];
    const products = itemsStorage.getProducts ? itemsStorage.getProducts() : [];

    // Map of product purchase prices
    const productPriceMap = new Map();
    products.forEach((p) => {
      const pPrice = Number(p.purchasePrice || p.pricePerUnit || p.rate || 0);
      if (p.id) productPriceMap.set(String(p.id), pPrice);
      if (p.name) productPriceMap.set(p.name.trim().toLowerCase(), pPrice);
      if (p.itemName) productPriceMap.set(p.itemName.trim().toLowerCase(), pPrice);
    });

    // Merge database invoices and local storage invoices (dedup by invoice number)
    const invoiceMap = new Map();

    const normalizeInv = (inv, src = 'local') => {
      const invNo = String(inv.invoiceNo || inv.number || inv.refNo || inv.id || 'INV');
      const date = inv.date || inv.invoiceDate || inv.createdAt;
      const dateDisplay = formatDateDisplay(date);
      const party = inv.party || inv.partyName || inv.customerName || 'Cash Sale';
      const totalSaleAmount = Number(inv.total ?? inv.grandTotal ?? 0);
      const taxPayable = Number(inv.totalTax ?? inv.tax ?? ((Number(inv.cgst) || 0) + (Number(inv.sgst) || 0) + (Number(inv.igst) || 0)));
      const tdsReceivable = Number(inv.tdsReceivable || 0);

      // Process line items
      const rawItems = inv.items || inv.lines || [];
      const items = rawItems.map((it) => {
        const name = it.item || it.name || it.itemName || 'Product';
        const quantity = Number(it.qty ?? it.quantity ?? 1);
        let purchasePrice = Number(it.purchasePrice || 0);
        if (purchasePrice === 0) {
          const keyId = it.itemId || it.id ? String(it.itemId || it.id) : null;
          const keyName = name.trim().toLowerCase();
          purchasePrice = (keyId && productPriceMap.get(keyId)) || productPriceMap.get(keyName) || 0;
        }
        if (purchasePrice === 0 && (it.pricePerUnit || it.rate)) {
          purchasePrice = Number(it.pricePerUnit || it.rate) * 0.7;
        }
        const totalCost = quantity * purchasePrice;
        return {
          name,
          quantity,
          purchasePrice,
          totalCost,
        };
      });

      let totalCost = items.reduce((sum, it) => sum + it.totalCost, 0);
      if (items.length === 0 && totalSaleAmount > 0) {
        totalCost = totalSaleAmount * 0.7;
      }

      const profitFormula = totalSaleAmount - totalCost - taxPayable + tdsReceivable;
      const profitExcludingAddCharges = totalSaleAmount - totalCost;
      const profit = profitFormula;

      return {
        id: inv.id || `${src}-${invNo}`,
        invoiceNo: invNo,
        date: dateDisplay,
        dateRaw: date,
        party,
        totalSaleAmount,
        totalCost,
        profit,
        items,
        costDetails: {
          saleAmount: totalSaleAmount,
          totalCost,
          taxPayable,
          tdsReceivable,
          profitFormula,
          profitExcludingAddCharges,
        },
      };
    };

    localInvoices.forEach((inv) => {
      const item = normalizeInv(inv, 'local');
      invoiceMap.set(item.invoiceNo, item);
    });

    dbInvoices.forEach((inv) => {
      const item = normalizeInv(inv, 'db');
      if (!invoiceMap.has(item.invoiceNo)) {
        invoiceMap.set(item.invoiceNo, item);
      }
    });

    return Array.from(invoiceMap.values());
  }, [dbInvoices, storageTick]);

  const availableParties = useMemo(() => {
    const set = new Set();
    invoicesData.forEach((inv) => {
      if (inv.party) set.add(inv.party);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [invoicesData]);

  // Filter and Sort Data using universal filtering & sorting
  const filteredData = useMemo(() => {
    let result = invoicesData;

    if (fromDate && toDate) {
      result = result.filter((inv) => isDateInRange(inv.date || inv.dateRaw, fromDate, toDate));
    }

    if (partyFilter.trim()) {
      const q = partyFilter.toLowerCase();
      result = result.filter((inv) => inv.party.toLowerCase().includes(q));
    }

    result = applyColumnFilters(result, colFilters);
    return sortItems(result);
  }, [invoicesData, fromDate, toDate, partyFilter, colFilters, sortItems]);

  // Totals
  const totalSaleAmount = useMemo(() => {
    return filteredData.reduce((acc, curr) => acc + curr.totalSaleAmount, 0);
  }, [filteredData]);

  const totalProfit = useMemo(() => {
    return filteredData.reduce((acc, curr) => acc + curr.profit, 0);
  }, [filteredData]);

  const formatAmount = (val) => {
    if (val === undefined || val === null) return '₹ 0.00';
    return `₹ ${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const handleExportCSV = () => {
    const rows = [
      ['BILL WISE PROFIT REPORT'],
      [`Period: ${fromDate} to ${toDate}`],
      [],
      ['DATE', 'INVOICE NO', 'PARTY', 'TOTAL SALE AMOUNT', 'PROFIT (+) / LOSS (-)'],
      ...filteredData.map((row) => [
        row.date,
        row.invoiceNo,
        row.party,
        row.totalSaleAmount.toFixed(2),
        row.profit.toFixed(2),
      ]),
      [],
      ['Total Sale Amount', totalSaleAmount.toFixed(2)],
      ['Total Profit(+)/Loss(-)', totalProfit.toFixed(2)],
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      rows
        .map((e) =>
          e
            .map((cell) => {
              const str = String(cell);
              if (str.includes(',') || str.includes('"')) {
                return `"${str.replace(/"/g, '""')}"`;
              }
              return str;
            })
            .join(',')
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Bill_Wise_Profit_Report_${fromDate.replace(/\//g, '-')}_to_${toDate.replace(/\//g, '-')}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Bill Wise Profit Report to Excel/CSV!');
  };

  const handlePrint = () => {
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-y-auto font-sans text-slate-800">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. TOP FILTERS BAR */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        onRefresh={() => {
          setStorageTick((t) => t + 1);
          showToast('Refreshed Bill Wise Profit data');
        }}
        isLoading={isLoading}
        onExportExcel={handleExportCSV}
        onPrint={handlePrint}
      />

      {/* 2. REPORT TITLE & PARTY FILTER */}
      <ReportSubtitleFilters
        title="PROFIT ON SALE INVOICES"
        subtitle={`Period: ${fromDate} to ${toDate}`}
        partyFilter={partyFilter}
        onPartyFilterChange={setPartyFilter}
        partyOptions={availableParties}
        hasActiveFilters={Boolean(partyFilter.trim())}
        onResetFilters={() => setPartyFilter('')}
        showingCount={filteredData.length}
        totalCount={invoicesData.length}
        countLabel="invoices"
      />

      {/* KPI Overview Cards */}
      <div data-report-summary className="px-6 py-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Invoices</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              {filteredData.length}
            </span>
            <span className="text-[10px] text-slate-400">
              In selected period
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Sales (Revenue)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              {formatAmount(totalSaleAmount)}
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Estimated Total Cost</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              {formatAmount(filteredData.reduce((acc, curr) => acc + (curr.totalCost || 0), 0))}
            </span>
          </div>
        </div>

        <div className={`border rounded-lg p-3 flex flex-col justify-between transition-colors ${
          totalProfit >= 0
            ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900'
            : 'bg-rose-50/50 border-rose-200 text-rose-900'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider">
              {totalProfit >= 0 ? 'Total Profit' : 'Total Loss'}
            </span>
            <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
              totalProfit >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
            }`}>
              {totalProfit >= 0 ? (
                <TrendingUp className="w-3 h-3 text-emerald-600" />
              ) : (
                <TrendingDown className="w-3 h-3 text-rose-600" />
              )}
              {totalSaleAmount > 0
                ? `${Math.abs((totalProfit / totalSaleAmount) * 100).toFixed(1)}% margin`
                : '0.0% margin'}
            </span>
          </div>
          <div className="mt-1">
            <span className={`text-base font-bold font-mono ${
              totalProfit >= 0 ? 'text-[#0fa958]' : 'text-[#e62e2d]'
            }`}>
              {formatAmount(totalProfit)}
            </span>
          </div>
        </div>
      </div>

      {/* 3. TABLE CONTAINER (RESIZABLE, SORTABLE, FILTERABLE) */}
      <div className="px-6 pb-6 flex-1">
        <div className="border border-slate-200 rounded overflow-x-auto bg-white shadow-2xs">
          <table className="min-w-full w-max text-left text-xs border-collapse" style={{ minWidth: '850px' }}>
            {/* Table Header with ResizableTh */}
            <thead>
              <tr className="bg-[#f8f9fa] border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider select-none">
                <ResizableTh
                  colKey="date"
                  width={colWidths.date}
                  minWidth={110}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="date"
                  currentFilter={colFilters.date}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, date: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.date;
                      return next;
                    })
                  }
                >
                  DATE
                </ResizableTh>

                <ResizableTh
                  colKey="invoiceNo"
                  width={colWidths.invoiceNo}
                  minWidth={120}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="text"
                  currentFilter={colFilters.invoiceNo}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, invoiceNo: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.invoiceNo;
                      return next;
                    })
                  }
                >
                  INVOICE NO
                </ResizableTh>

                <ResizableTh
                  colKey="party"
                  width={colWidths.party}
                  minWidth={160}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="text"
                  currentFilter={colFilters.party}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, party: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.party;
                      return next;
                    })
                  }
                >
                  PARTY
                </ResizableTh>

                <ResizableTh
                  colKey="totalSaleAmount"
                  width={colWidths.totalSaleAmount}
                  minWidth={140}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.totalSaleAmount}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, totalSaleAmount: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.totalSaleAmount;
                      return next;
                    })
                  }
                >
                  TOTAL SALE AMOUNT
                </ResizableTh>

                <ResizableTh
                  colKey="profit"
                  width={colWidths.profit}
                  minWidth={140}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.profit}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, profit: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.profit;
                      return next;
                    })
                  }
                >
                  PROFIT (+) / LOSS (-)
                </ResizableTh>

                <ResizableTh
                  colKey="details"
                  width={colWidths.details}
                  minWidth={80}
                  onResizeStart={handleResizeStart}
                  align="center"
                  disableResize={false}
                >
                  DETAILS
                </ResizableTh>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredData.length > 0 ? (
                filteredData.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70 transition">
                    <td
                      style={{ width: colWidths.date ? `${colWidths.date}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-700 font-medium"
                    >
                      {inv.date}
                    </td>
                    <td
                      style={{ width: colWidths.invoiceNo ? `${colWidths.invoiceNo}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-700 font-medium"
                    >
                      {inv.invoiceNo}
                    </td>
                    <td
                      style={{ width: colWidths.party ? `${colWidths.party}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-700 font-medium"
                    >
                      {inv.party}
                    </td>
                    <td
                      style={{ width: colWidths.totalSaleAmount ? `${colWidths.totalSaleAmount}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-800 text-right"
                    >
                      {formatAmount(inv.totalSaleAmount)}
                    </td>
                    <td
                      style={{ width: colWidths.profit ? `${colWidths.profit}px` : undefined }}
                      className={`py-2.5 px-3 border-r border-slate-100 font-mono font-semibold text-right ${
                        inv.profit >= 0 ? 'text-[#0fa958]' : 'text-[#e62e2d]'
                      }`}
                    >
                      {formatAmount(inv.profit)}
                    </td>
                    <td
                      style={{ width: colWidths.details ? `${colWidths.details}px` : undefined }}
                      className="py-2.5 px-3 text-center"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedInvoice(inv)}
                        className="text-[#1877f2] hover:text-blue-700 font-medium text-xs hover:underline cursor-pointer flex items-center gap-0.5"
                      >
                        <span>Show</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                    No invoices found matching current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* 4. SUMMARY SECTION (BOTTOM LEFT) */}
        <div className="mt-6 text-xs text-slate-800 space-y-1">
          <div className="font-bold text-slate-900">Summary</div>
          <div className="text-slate-700">
            Total Sale Amount: <span className="font-semibold font-mono">{formatAmount(totalSaleAmount)}</span>
          </div>
          <div className="text-slate-700">
            Total Profit(+)/Loss(-):{' '}
            <span className={`font-bold font-mono ${totalProfit >= 0 ? 'text-[#0fa958]' : 'text-[#e62e2d]'}`}>
              {formatAmount(totalProfit)}
            </span>
          </div>
        </div>
      </div>

      {/* 5. INVOICE COST CALCULATION MODAL  */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-lg shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Invoice #{selectedInvoice.invoiceNo} - {selectedInvoice.party}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 text-xs text-slate-800">
              <h3 className="font-bold text-slate-900 mb-2">Cost Calculation</h3>

              {/* Items Cost Table */}
              <div className="border border-slate-200 rounded overflow-hidden mb-4 bg-white">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f8f9fa] border-b border-slate-200 text-slate-500 font-semibold text-[11px] uppercase">
                      <th className="py-2 px-3">ITEM NAME</th>
                      <th className="py-2 px-3">QUANTITY</th>
                      <th className="py-2 px-3">PURCHASE PRICE</th>
                      <th className="py-2 px-3 text-right">TOTAL COST</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {selectedInvoice.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 text-slate-800 font-medium">{it.name}</td>
                        <td className="py-2 px-3">{it.quantity}</td>
                        <td className="py-2 px-3 font-mono">{formatAmount(it.purchasePrice)}</td>
                        <td className="py-2 px-3 text-right font-mono">{formatAmount(it.totalCost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Breakdown List */}
              <div className="space-y-2 text-xs">
                <div className="flex justify-between items-center py-0.5">
                  <span className="text-slate-600">Sale Amount</span>
                  <span className="font-semibold font-mono text-slate-800">
                    {formatAmount(selectedInvoice.costDetails.saleAmount)}
                  </span>
                </div>
                <div className="flex justify-between items-center py-0.5">
                  <span className="text-slate-600">Total Cost</span>
                  <span className="font-semibold font-mono text-slate-800">
                    {formatAmount(selectedInvoice.costDetails.totalCost)}
                  </span>
                </div>
                <div className="flex justify-between items-center py-0.5">
                  <span className="text-slate-600">Tax Payable</span>
                  <span className="font-semibold font-mono text-slate-800">
                    {formatAmount(selectedInvoice.costDetails.taxPayable)}
                  </span>
                </div>
                <div className="flex justify-between items-center py-0.5">
                  <span className="text-slate-600">TDS Receivable</span>
                  <span className="font-semibold font-mono text-slate-800">
                    {formatAmount(selectedInvoice.costDetails.tdsReceivable)}
                  </span>
                </div>

                <div className="border-t border-slate-200 my-1"></div>

                <div className="flex justify-between items-center py-1 font-semibold text-slate-900">
                  <span>Profit (Sale Amount - Total Cost - Tax Payable + TDS Receivable)</span>
                  <span className="font-bold font-mono text-slate-900">
                    {formatAmount(selectedInvoice.costDetails.profitFormula)}
                  </span>
                </div>

                <div className="border-t border-slate-200 my-1"></div>

                <div className="flex justify-between items-center py-1 font-semibold text-slate-900">
                  <span>Profit (Excluding Additional Charges)</span>
                  <span className="font-bold font-mono text-slate-900">
                    {formatAmount(selectedInvoice.costDetails.profitExcludingAddCharges)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
