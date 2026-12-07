import {
  Check,
  Search,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useReportAccessOverride } from '../../../features/reports/ReportAccessContext';
import { useTableResize } from '../../../hooks/useTableResize';
import { useTableSort } from '../../../hooks/useTableSort';
import api from '../../../services/api';
import { accountsStorage } from '../../../utils/accountsStorage';
import { fetchAllPages } from '../../../utils/paginationUtils';
import {
  formatDateDisplay,
  getLiveDatePresets,
  isDateInRange,
} from '../../../utils/dateUtils';
import salesStorage from '../../../utils/salesStorage';
import { applyColumnFilters } from '../../../utils/tableFilterUtils';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import ReportRowActions from '../../../features/reports/actions/ReportRowActions';
import ResizableTh from '../../common/ResizableTh';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function CashFlowReportView() {
  const reportAccess = useReportAccessOverride();
  const isSharedViewOnly = Boolean(reportAccess?.readOnly);
  const canExport = !isSharedViewOnly || Boolean(reportAccess?.canExport);
  const showActionsColumn = !isSharedViewOnly || canExport;
  const [datePreset, setDatePreset] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? formatDateDisplay(presets['This Month'].start) : '';
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? formatDateDisplay(presets['This Month'].end) : '';
  });
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const [showZeroAmount, setShowZeroAmount] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // Database & sync states
  const [dbInvoices, setDbInvoices] = useState([]);
  const [dbBills, setDbBills] = useState([]);
  const [dbPayments, setDbPayments] = useState([]);
  const [dbExpenses, setDbExpenses] = useState([]);
  const [storageTick, setStorageTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Sync with live changes in salesStorage & accountsStorage
  useEffect(() => {
    const handleUpdate = () => setStorageTick((t) => t + 1);
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(accountsStorage.EVENT_NAME, handleUpdate);
    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(accountsStorage.EVENT_NAME, handleUpdate);
    };
  }, []);

  // Fetch real database records from backend
  useEffect(() => {
    let active = true;
    const fetchBackendData = async () => {
      try {
        setIsLoading(true);
        const [invRes, billRes, payRes, expRes] = await Promise.allSettled([
          fetchAllPages((q) => api.sales.listInvoices(q)),
          fetchAllPages((q) => api.purchases.listBills(q)),
          fetchAllPages((q) => api.payments.list(q)),
          fetchAllPages((q) => api.expenses.list(q)),
        ]);

        if (active) {
          if (invRes.status === 'fulfilled' && invRes.value) {
            setDbInvoices(invRes.value.content || (Array.isArray(invRes.value) ? invRes.value : []));
          }
          if (billRes.status === 'fulfilled' && billRes.value) {
            setDbBills(billRes.value.content || (Array.isArray(billRes.value) ? billRes.value : []));
          }
          if (payRes.status === 'fulfilled' && payRes.value) {
            setDbPayments(payRes.value.content || (Array.isArray(payRes.value) ? payRes.value : []));
          }
          if (expRes.status === 'fulfilled' && expRes.value) {
            setDbExpenses(expRes.value.content || (Array.isArray(expRes.value) ? expRes.value : []));
          }
        }
      } catch (e) {
        // Fallback to local storage
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchBackendData();
    return () => { active = false; };
  }, [storageTick]);

  const handlePresetChange = (val) => {
    setDatePreset(val);
    const presets = getLiveDatePresets();
    if (presets[val]) {
      if (presets[val].start) setFromDate(formatDateDisplay(presets[val].start));
      if (presets[val].end) setToDate(formatDateDisplay(presets[val].end));
    }
  };

  // Column filter state
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});

  // Universal Sorting & Resizing
  const { sortConfig, handleSort, sortItems } = useTableSort();
  const { colWidths, handleResizeStart } = useTableResize(
    {
      date: 160,
      refNo: 90,
      name: 160,
      category: 110,
      type: 120,
      cashIn: 120,
      cashOut: 120,
      runningCash: 130,
      actions: 110,
    },
    'cash_flow_table'
  );

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Base Data dynamically extracted from database and storage
  const allCashTransactions = useMemo(() => {
    const txns = [];
    const seenKeys = new Set();

    const isUuid = (id) => /^[0-9a-fA-F-]{36}$/.test(String(id || ''));
    // The local cache is a mirror of the backend, so the same record arrives twice (once per source):
    // de-duplicate by backend id first, then by content for local-only records.
    const addTxn = (t) => {
      const key = isUuid(t.id)
        ? `${t.type}-id:${t.id}`
        : `${t.type}-${t.refNo || ''}-${formatDateDisplay(t.dateRaw || t.date)}-${t.cashIn}-${t.cashOut}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      txns.push(t);
    };
    // When a saved invoice/bill has a party, the backend records the money received/paid as a Payment
    // (listed under Payment-In / Payment-Out), so counting the document's paid amount too would double it.
    const settledThroughPayments = (doc) => isUuid(doc.id) && Boolean(doc.partyId);

    // 1. Sale Invoices (Cash sales)
    const localInvoices = salesStorage.getSaleInvoices ? salesStorage.getSaleInvoices() : [];
    const mergedInvoices = [...localInvoices, ...dbInvoices];
    mergedInvoices.forEach((inv, idx) => {
      if (settledThroughPayments(inv)) return;
      const isCash = !inv.paymentType || inv.paymentType.toLowerCase().includes('cash') || inv.paymentMode === 'Cash' || inv.isCashSale || Number(inv.paidAmount || 0) > 0;
      const amt = Number(inv.paidAmount ?? inv.total ?? inv.grandTotal ?? 0);
      if (isCash && amt > 0) {
        const d = inv.date || inv.invoiceDate || inv.createdAt;
        addTxn({
          id: inv.id || `sale-${idx}`,
          date: formatDateDisplay(d),
          dateRaw: d,
          refNo: String(inv.invoiceNo || inv.number || inv.refNo || `INV-${idx + 1}`),
          name: inv.party || inv.partyName || inv.customerName || 'Cash Sale',
          category: 'Sales',
          type: 'Sale',
          cashIn: amt,
          cashOut: 0,
        });
      }
    });

    // 2. Payments In
    const localPaymentsIn = salesStorage.getPaymentsIn ? salesStorage.getPaymentsIn() : [];
    const backendPaymentsIn = dbPayments.filter((p) => p.direction === 'IN');
    const mergedPaymentsIn = [...localPaymentsIn, ...backendPaymentsIn];
    mergedPaymentsIn.forEach((p, idx) => {
      const amt = Number(p.amount ?? p.total ?? 0);
      if (amt > 0) {
        const d = p.date || p.createdAt;
        addTxn({
          id: p.id || `payin-${idx}`,
          date: formatDateDisplay(d),
          dateRaw: d,
          refNo: String(p.receiptNo || p.reference || p.refNo || `REC-${idx + 1}`),
          name: p.partyName || p.party || 'Customer Payment',
          category: 'Receipt',
          type: 'Payment-In',
          cashIn: amt,
          cashOut: 0,
        });
      }
    });

    // 3. Purchase Bills (Cash purchases)
    const localBills = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
    const mergedBills = [...localBills, ...dbBills];
    mergedBills.forEach((b, idx) => {
      if (settledThroughPayments(b)) return;
      const isCash = !b.paymentType || b.paymentType.toLowerCase().includes('cash') || b.paymentMode === 'Cash' || Number(b.paidAmount || 0) > 0;
      const amt = Number(b.paidAmount ?? b.total ?? b.grandTotal ?? 0);
      if (isCash && amt > 0) {
        const d = b.date || b.billDate || b.createdAt;
        addTxn({
          id: b.id || `bill-${idx}`,
          date: formatDateDisplay(d),
          dateRaw: d,
          refNo: String(b.billNo || b.number || b.refNo || `PUR-${idx + 1}`),
          name: b.party || b.partyName || b.supplierName || 'Cash Purchase',
          category: 'Purchases',
          type: 'Purchase',
          cashIn: 0,
          cashOut: amt,
        });
      }
    });

    // 4. Payments Out
    const localPaymentsOut = salesStorage.getPaymentsOut ? salesStorage.getPaymentsOut() : [];
    const backendPaymentsOut = dbPayments.filter((p) => p.direction === 'OUT');
    const mergedPaymentsOut = [...localPaymentsOut, ...backendPaymentsOut];
    mergedPaymentsOut.forEach((p, idx) => {
      const amt = Number(p.amount ?? p.total ?? 0);
      if (amt > 0) {
        const d = p.date || p.createdAt;
        addTxn({
          id: p.id || `payout-${idx}`,
          date: formatDateDisplay(d),
          dateRaw: d,
          refNo: String(p.receiptNo || p.reference || p.refNo || `PAY-${idx + 1}`),
          name: p.partyName || p.party || 'Supplier Payment',
          category: 'Payment',
          type: 'Payment-Out',
          cashIn: 0,
          cashOut: amt,
        });
      }
    });

    // 5. Expenses
    const localExpenses = salesStorage.getExpenses ? salesStorage.getExpenses() : [];
    const mergedExpenses = [...localExpenses, ...dbExpenses];
    mergedExpenses.forEach((e, idx) => {
      const amt = Number(e.amount ?? e.total ?? 0);
      if (amt > 0) {
        const d = e.date || e.createdAt;
        addTxn({
          id: e.id || `exp-${idx}`,
          date: formatDateDisplay(d),
          dateRaw: d,
          refNo: String(e.expenseNo || e.voucherNo || `EXP-${idx + 1}`),
          name: e.partyName || e.categoryName || e.category || 'Operating Expense',
          category: e.categoryName || e.category || 'Expense',
          type: 'Expense',
          cashIn: 0,
          cashOut: amt,
        });
      }
    });

    // 6. Credit Notes (Sale Returns refunded)
    const localSaleReturns = salesStorage.getSaleReturns ? salesStorage.getSaleReturns() : [];
    localSaleReturns.forEach((r, idx) => {
      const amt = Number(r.total ?? 0);
      if (amt > 0) {
        const d = r.date || r.createdAt;
        addTxn({
          id: r.id || `sr-${idx}`,
          date: formatDateDisplay(d),
          dateRaw: d,
          refNo: String(r.returnNo || `RET-${idx + 1}`),
          name: r.partyName || r.party || 'Customer Return',
          category: 'Returns',
          type: 'Credit Note',
          cashIn: 0,
          cashOut: amt,
        });
      }
    });

    // 7. Debit Notes (Purchase Returns refund received)
    const localPurchaseReturns = salesStorage.getPurchaseReturns ? salesStorage.getPurchaseReturns() : [];
    localPurchaseReturns.forEach((pr, idx) => {
      const amt = Number(pr.total ?? 0);
      if (amt > 0) {
        const d = pr.date || pr.createdAt;
        addTxn({
          id: pr.id || `pr-${idx}`,
          date: formatDateDisplay(d),
          dateRaw: d,
          refNo: String(pr.returnNo || `DN-${idx + 1}`),
          name: pr.partyName || pr.party || 'Supplier Refund',
          category: 'Returns',
          type: 'Debit Note',
          cashIn: amt,
          cashOut: 0,
        });
      }
    });

    // 8. Bank & Cash account transfers
    const cashAccounts = accountsStorage.getCashAccounts ? accountsStorage.getCashAccounts() : [];
    const baseOpeningCash = cashAccounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);

    // Sort chronologically ascending
    txns.sort((a, b) => {
      const da = new Date(a.dateRaw || a.date).getTime() || 0;
      const db = new Date(b.dateRaw || b.date).getTime() || 0;
      return da - db;
    });

    return { txns, baseOpeningCash };
  }, [dbInvoices, dbBills, dbPayments, dbExpenses, storageTick]);

  // Filtered Data and cumulative running cash calculation
  const { filteredData, openingCashInHand, totalCashIn, totalCashOut, closingCashInHand } = useMemo(() => {
    const { txns, baseOpeningCash } = allCashTransactions;

    // Filter by date
    let priorCashNet = 0;
    const inRangeTxns = [];

    txns.forEach((txn) => {
      if (fromDate && toDate && datePreset !== 'All Dates') {
        const inRange = isDateInRange(txn.date || txn.dateRaw, fromDate, toDate);
        if (inRange) {
          inRangeTxns.push(txn);
        } else {
          const txnDate = new Date(txn.dateRaw || txn.date);
          const start = new Date(fromDate);
          if (txnDate < start) {
            priorCashNet += (txn.cashIn - txn.cashOut);
          }
        }
      } else {
        inRangeTxns.push(txn);
      }
    });

    let result = inRangeTxns;

    if (!showZeroAmount) {
      result = result.filter((txn) => txn.cashIn > 0 || txn.cashOut > 0);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (txn) =>
          txn.name.toLowerCase().includes(query) ||
          txn.refNo.toLowerCase().includes(query) ||
          txn.type.toLowerCase().includes(query) ||
          (txn.category && txn.category.toLowerCase().includes(query))
      );
    }

    result = applyColumnFilters(result, colFilters);
    const sorted = sortItems(result);

    // Compute running balance
    const periodOpening = baseOpeningCash + priorCashNet;
    let running = periodOpening;
    const computedData = sorted.map((txn) => {
      running += (txn.cashIn || 0) - (txn.cashOut || 0);
      return {
        ...txn,
        runningCash: running,
      };
    });

    const cIn = computedData.reduce((acc, curr) => acc + (curr.cashIn || 0), 0);
    const cOut = computedData.reduce((acc, curr) => acc + (curr.cashOut || 0), 0);
    const cClosing = periodOpening + cIn - cOut;

    return {
      filteredData: computedData,
      openingCashInHand: periodOpening,
      totalCashIn: cIn,
      totalCashOut: cOut,
      closingCashInHand: cClosing,
    };
  }, [allCashTransactions, fromDate, toDate, datePreset, showZeroAmount, searchQuery, colFilters, sortItems]);

  const formatAmount = (val) => {
    if (val === undefined || val === null || val === 0) return '';
    return `₹ ${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatZeroAmount = (val) => {
    if (val === undefined || val === null) return '₹ 0.00';
    return `₹ ${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const handleExportCSV = () => {
    const rows = [
      ['CASH FLOW REPORT'],
      [`Period: ${fromDate} to ${toDate} | Firm: ${selectedFirm}`],
      [],
      ['Opening Cash-in Hand', openingCashInHand.toFixed(2)],
      [],
      ['DATE', 'REF NO.', 'NAME', 'CATEGORY', 'TYPE', 'CASH IN', 'CASH OUT', 'RUNNING CASH'],
      ...filteredData.map((t) => [
        t.date,
        t.refNo,
        t.name,
        t.category,
        t.type,
        t.cashIn ? t.cashIn.toFixed(2) : '',
        t.cashOut ? t.cashOut.toFixed(2) : '',
        t.runningCash.toFixed(2),
      ]),
      [],
      ['Total Cash-in', totalCashIn.toFixed(2)],
      ['Total Cash-out', totalCashOut.toFixed(2)],
      ['Closing Cash-in Hand', closingCashInHand.toFixed(2)],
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
      `Cash_Flow_Report_${fromDate.replace(/\//g, '-')}_to_${toDate.replace(/\//g, '-')}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Cash Flow Report to Excel/CSV!');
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

      {/* 1. TOP HEADER TOOLBAR: DATE PRESET, RANGE, FIRM & EXPORT */}
      <ReportTopBarFilters
        period={datePreset}
        onPeriodChange={handlePresetChange}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        onRefresh={() => {
          setStorageTick((t) => t + 1);
          showToast('Refreshed Cash Flow data from database');
        }}
        isLoading={isLoading}
        onExportExcel={handleExportCSV}
        onPrint={handlePrint}
      />

      {/* KPI Overview Cards */}
      <div data-report-summary className="px-6 py-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Opening Cash-in Hand</div>
          <div className="mt-1">
            <span className={`text-base font-bold font-mono ${openingCashInHand >= 0 ? 'text-[#0fa958]' : 'text-[#e62e2d]'}`}>
              {formatZeroAmount(openingCashInHand)}
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Cash-In (Inflows)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-[#0fa958]">
              {formatZeroAmount(totalCashIn)}
            </span>
            <span className="text-[10px] text-slate-400">
              {filteredData.filter((t) => t.cashIn > 0).length} entries
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Cash-Out (Outflows)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-[#e62e2d]">
              {formatZeroAmount(totalCashOut)}
            </span>
            <span className="text-[10px] text-slate-400">
              {filteredData.filter((t) => t.cashOut > 0).length} entries
            </span>
          </div>
        </div>

        <div className={`border rounded-lg p-3 flex flex-col justify-between transition-colors ${closingCashInHand >= 0
            ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900'
            : 'bg-rose-50/50 border-rose-200 text-rose-900'
          }`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider">Closing Cash-in Hand</span>
            <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${closingCashInHand >= openingCashInHand ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
              }`}>
              {closingCashInHand >= openingCashInHand ? (
                <TrendingUp className="w-3 h-3 text-emerald-600" />
              ) : (
                <TrendingDown className="w-3 h-3 text-rose-600" />
              )}
              {totalCashIn >= totalCashOut ? 'Net Inflow' : 'Net Outflow'}
            </span>
          </div>
          <div className="mt-1">
            <span className={`text-base font-bold font-mono ${closingCashInHand >= 0 ? 'text-[#0fa958]' : 'text-[#e62e2d]'
              }`}>
              {formatZeroAmount(closingCashInHand)}
            </span>
          </div>
        </div>
      </div>

      {/* 2. SUB-BAR: OPENING CASH & ZERO AMOUNT CHECKBOX */}
      <div className="px-6 py-2.5 flex items-center justify-between gap-4 text-xs border-b border-slate-100">
        <div className="text-slate-800 font-medium">
          Opening Cash-in Hand:{' '}
          <span className="text-[#0fa958] font-bold font-mono">
            {formatZeroAmount(openingCashInHand)}
          </span>
        </div>
        <label className="flex items-center gap-2 cursor-pointer select-none text-slate-700">
          <input
            type="checkbox"
            checked={showZeroAmount}
            onChange={(e) => setShowZeroAmount(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 accent-blue-600 cursor-pointer"
          />
          <span className="text-xs">Show zero amount transaction</span>
        </label>
      </div>

      {/* 3. SEARCH BAR */}
      <div className="px-6 pt-3 pb-2">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder=""
            className="border border-slate-300 rounded pl-8 pr-3 py-1 text-xs text-slate-800 w-full bg-white focus:outline-blue-500"
          />
        </div>
      </div>

      {/* 4. TRANSACTION TABLE (RESIZABLE, SORTABLE, FILTERABLE) */}
      <div className="px-6 pb-20 flex-1">
        <div className="border border-slate-200 rounded overflow-x-auto bg-white shadow-2xs">
          <table className="w-full text-left text-xs border-collapse" style={{ minWidth: '1050px' }}>
            {/* Table Header with ResizableTh */}
            <thead>
              <tr className="bg-[#f8f9fa] border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none">
                <ResizableTh
                  colKey="date"
                  width={colWidths.date}
                  minWidth={130}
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
                  colKey="refNo"
                  width={colWidths.refNo}
                  minWidth={80}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="text"
                  currentFilter={colFilters.refNo}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, refNo: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.refNo;
                      return next;
                    })
                  }
                >
                  REF NO.
                </ResizableTh>

                <ResizableTh
                  colKey="name"
                  width={colWidths.name}
                  minWidth={140}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="text"
                  currentFilter={colFilters.name}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, name: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.name;
                      return next;
                    })
                  }
                >
                  NAME
                </ResizableTh>

                <ResizableTh
                  colKey="category"
                  width={colWidths.category}
                  minWidth={100}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="text"
                  currentFilter={colFilters.category}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, category: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.category;
                      return next;
                    })
                  }
                >
                  CATEGORY
                </ResizableTh>

                <ResizableTh
                  colKey="type"
                  width={colWidths.type}
                  minWidth={110}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="text"
                  currentFilter={colFilters.type}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, type: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.type;
                      return next;
                    })
                  }
                >
                  TYPE
                </ResizableTh>

                <ResizableTh
                  colKey="cashIn"
                  width={colWidths.cashIn}
                  minWidth={110}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.cashIn}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, cashIn: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.cashIn;
                      return next;
                    })
                  }
                >
                  CASH IN
                </ResizableTh>

                <ResizableTh
                  colKey="cashOut"
                  width={colWidths.cashOut}
                  minWidth={110}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.cashOut}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, cashOut: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.cashOut;
                      return next;
                    })
                  }
                >
                  CASH OUT
                </ResizableTh>

                <ResizableTh
                  colKey="runningCash"
                  width={colWidths.runningCash}
                  minWidth={130}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.runningCash}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, runningCash: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.runningCash;
                      return next;
                    })
                  }
                >
                  RUNNING CASH...
                </ResizableTh>

                {showActionsColumn && (
                  <ResizableTh
                    colKey="actions"
                    width={colWidths.actions}
                    minWidth={100}
                    onResizeStart={handleResizeStart}
                    align="center"
                    disableResize={false}
                  >
                    {isSharedViewOnly ? 'PRINT' : 'PRINT / SHARE'}
                  </ResizableTh>
                )}
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredData.map((txn) => (
                <tr key={txn.id} className="hover:bg-slate-50/70 transition">
                  <td
                    style={{ width: colWidths.date ? `${colWidths.date}px` : undefined }}
                    className="py-2.5 px-3 border-r border-slate-100 text-slate-800 font-medium"
                  >
                    {txn.date}
                  </td>
                  <td
                    style={{ width: colWidths.refNo ? `${colWidths.refNo}px` : undefined }}
                    className="py-2.5 px-3 border-r border-slate-100 text-slate-700"
                  >
                    {txn.refNo}
                  </td>
                  <td
                    style={{ width: colWidths.name ? `${colWidths.name}px` : undefined }}
                    className="py-2.5 px-3 border-r border-slate-100 text-slate-800 font-medium"
                  >
                    {txn.name}
                  </td>
                  <td
                    style={{ width: colWidths.category ? `${colWidths.category}px` : undefined }}
                    className="py-2.5 px-3 border-r border-slate-100 text-slate-600"
                  >
                    {txn.category}
                  </td>
                  <td
                    style={{ width: colWidths.type ? `${colWidths.type}px` : undefined }}
                    className="py-2.5 px-3 border-r border-slate-100 text-slate-700"
                  >
                    {txn.type}
                  </td>
                  <td
                    style={{ width: colWidths.cashIn ? `${colWidths.cashIn}px` : undefined }}
                    className="py-2.5 px-3 border-r border-slate-100 text-right font-mono text-slate-800 font-medium"
                  >
                    {formatAmount(txn.cashIn)}
                  </td>
                  <td
                    style={{ width: colWidths.cashOut ? `${colWidths.cashOut}px` : undefined }}
                    className="py-2.5 px-3 border-r border-slate-100 text-right font-mono text-slate-800 font-medium"
                  >
                    {formatAmount(txn.cashOut)}
                  </td>
                  <td
                    style={{ width: colWidths.runningCash ? `${colWidths.runningCash}px` : undefined }}
                    className={`py-2.5 px-3 border-r border-slate-100 text-right font-mono font-semibold ${txn.runningCash >= 0 ? 'text-[#0fa958]' : 'text-[#e62e2d]'
                      }`}
                  >
                    {formatZeroAmount(txn.runningCash)}
                  </td>
                  {showActionsColumn && (
                    <td
                      style={{ width: colWidths.actions ? `${colWidths.actions}px` : undefined }}
                      className="py-2.5 px-3 text-center"
                    >
                      <ReportRowActions row={{ ...txn, partyName: txn.partyName || txn.name, total: txn.cashIn || txn.cashOut || 0 }} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. FIXED BOTTOM BAR (TOTAL CASH-IN, CASH-OUT, CLOSING CASH-IN HAND) */}
      <div data-report-summary className="border-t border-slate-200 bg-white px-8 py-3 flex items-center justify-between text-xs font-medium fixed bottom-0 left-64 right-0 z-20 shadow-xs">
        <div className="text-slate-700">
          Total Cash-in:{' '}
          <span className="text-[#0fa958] font-bold font-mono">
            {formatZeroAmount(totalCashIn)}
          </span>
        </div>
        <div className="text-slate-700">
          Total Cash-out:{' '}
          <span className="text-[#e62e2d] font-bold font-mono">
            {formatZeroAmount(totalCashOut)}
          </span>
        </div>
        <div className="text-slate-700">
          Closing Cash-in Hand:{' '}
          <span className={`font-bold font-mono ${closingCashInHand >= 0 ? 'text-[#0fa958]' : 'text-[#e62e2d]'}`}>
            {formatZeroAmount(closingCashInHand)}
          </span>
        </div>
      </div>
    </div>
  );
}
