import { Check, ChevronDown, Filter, Play, Search, X, FileSpreadsheet } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  formatDateDisplay,
  formatDateInput,
  getLiveDatePresets,
  isDateInRange,
} from '../../../utils/dateUtils';
import { salesStorage } from '../../../utils/salesStorage';
import { applyColumnFilters } from '../../../utils/tableFilterUtils';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function ExportsToTallyView({ onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const todayDateInput = formatDateInput(new Date());

  // Date range preset state: Default to 'Today' matching the screenshot
  const [dateRange, setDateRange] = useState('Today');
  const [startDate, setStartDate] = useState(todayDateInput);
  const [endDate, setEndDate] = useState(todayDateInput);

  // Checkbox filters state
  const [filters, setFilters] = useState({
    sale: true,
    creditNote: true,
    purchase: true,
    debitNote: true,
    saleCancelled: true,
  });

  // Search queries
  const [searchQuery, setSearchQuery] = useState('');
  const [tableSearchQuery, setTableSearchQuery] = useState('');

  // Modals & Messages
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [exportSuccessMsg, setExportSuccessMsg] = useState('');

  // Column Filters State
  const [colFilters, setColFilters] = useState({});
  const [activeFilterCol, setActiveFilterCol] = useState(null);

  const getLiveTallyTransactions = () => {
    const today = formatDateDisplay(new Date());
    const realInvoices = (salesStorage.getSaleInvoices ? salesStorage.getSaleInvoices() : (salesStorage.getInvoices ? salesStorage.getInvoices() : [])) || [];
    const realPurchases = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
    const realTxns = [];

    (realInvoices || []).forEach((inv) => {
      realTxns.push({
        id: `inv-${inv.id}`,
        date: inv.date || today,
        invoiceNo: inv.invoiceNo || inv.docNo || `INV-${inv.id}`,
        partyName: inv.partyName || inv.party || 'Cash Sale',
        transactionType: 'Sale',
        paymentType: inv.paymentType || inv.paymentMode || 'Cash',
        amount: String(inv.total ?? inv.grandTotal ?? '0'),
        balance: String(inv.balance ?? '0'),
      });
    });

    (realPurchases || []).forEach((pur) => {
      realTxns.push({
        id: `pur-${pur.id}`,
        date: pur.date || today,
        invoiceNo: pur.billNo || pur.docNo || `PB-${pur.id}`,
        partyName: pur.partyName || pur.party || 'Supplier',
        transactionType: 'Purchase',
        paymentType: pur.paymentType || 'Cash',
        amount: String(pur.total ?? '0'),
        balance: String(pur.balance ?? '0'),
      });
    });

    return realTxns;
  };

  // Load transactions directly from live salesStorage
  const [transactions, setTransactions] = useState(getLiveTallyTransactions);

  useEffect(() => {
    const handleUpdate = () => setTransactions(getLiveTallyTransactions());
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
  }, []);

  // Handle date preset change with full live Date conversion
  const handleDateRangeChange = (val) => {
    setDateRange(val);
    const presets = getLiveDatePresets();
    if (presets[val] && presets[val].start && presets[val].end) {
      setStartDate(formatDateInput(presets[val].start));
      setEndDate(formatDateInput(presets[val].end));
    } else if (val === 'All Time' || val === 'All Dates') {
      setStartDate('');
      setEndDate('');
    } else if (val === 'Custom') {
      if (!startDate) setStartDate(todayDateInput);
      if (!endDate) setEndDate(todayDateInput);
    }
  };

  const toggleFilter = (key) => {
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Reset all filters to default state
  const handleResetAllFilters = () => {
    setColFilters({});
    setSearchQuery('');
    setTableSearchQuery('');
    setFilters({
      sale: true,
      creditNote: true,
      purchase: true,
      debitNote: true,
      saleCancelled: true,
    });
    handleDateRangeChange('Today');
    setActiveFilterCol(null);
  };

  // Active filters count
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (dateRange !== 'All Time' && (startDate || endDate)) count++;
    if (searchQuery.trim() || tableSearchQuery.trim()) count++;
    if (!filters.sale || !filters.creditNote || !filters.purchase || !filters.debitNote || !filters.saleCancelled) {
      count++;
    }
    count += Object.keys(colFilters).length;
    return count;
  }, [dateRange, startDate, endDate, searchQuery, tableSearchQuery, filters, colFilters]);

  // Filter transactions with complete multi-tier evaluation
  const filteredTransactions = useMemo(() => {
    // 1. Base filter: checkboxes, date range, search query
    const baseList = transactions.filter((t) => {
      const tType = String(t.transactionType || '').trim();

      // Checkbox filters
      if (tType === 'Sale' && !filters.sale) return false;
      if (tType === 'Purchase' && !filters.purchase) return false;
      if (tType === 'Credit Note' && !filters.creditNote) return false;
      if (tType === 'Debit Note' && !filters.debitNote) return false;
      if (
        (tType === 'Sale [Cancelled]' ||
          tType === 'Sale Cancelled' ||
          tType.toLowerCase().includes('cancelled')) &&
        !filters.saleCancelled
      ) {
        return false;
      }

      // Date Range Filter
      if (startDate || endDate) {
        if (!isDateInRange(t.date, startDate, endDate)) return false;
      }

      // Search Query Filter (unified across top navbar and table search)
      const q = (tableSearchQuery || searchQuery || '').trim().toLowerCase();
      if (q) {
        const matchSearch =
          (t.partyName && t.partyName.toLowerCase().includes(q)) ||
          (t.invoiceNo && t.invoiceNo.toLowerCase().includes(q)) ||
          (t.transactionType && t.transactionType.toLowerCase().includes(q)) ||
          (t.paymentType && t.paymentType.toLowerCase().includes(q)) ||
          (t.amount && String(t.amount).toLowerCase().includes(q)) ||
          (t.balance && String(t.balance).toLowerCase().includes(q)) ||
          (t.date && String(t.date).toLowerCase().includes(q));
        if (!matchSearch) return false;
      }

      return true;
    });

    // 2. Apply Column Header Filters
    return applyColumnFilters(baseList, colFilters);
  }, [transactions, filters, startDate, endDate, searchQuery, tableSearchQuery, colFilters]);

  // Totals of filtered list
  const { totalAmount, totalBalance } = useMemo(() => {
    return filteredTransactions.reduce(
      (acc, t) => {
        acc.totalAmount += parseFloat(t.amount || 0) || 0;
        acc.totalBalance += parseFloat(t.balance || 0) || 0;
        return acc;
      },
      { totalAmount: 0, totalBalance: 0 }
    );
  }, [filteredTransactions]);

  // Export to Tally XML action
  const handleExportToTally = () => {
    if (filteredTransactions.length === 0) {
      setExportSuccessMsg('No transactions match the selected filters to export.');
      setTimeout(() => setExportSuccessMsg(''), 4000);
      return;
    }

    const tallyXmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
      </REQUESTDESC>
      <REQUESTDATA>
        ${filteredTransactions
          .map(
            (t) => `
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${t.transactionType}" ACTION="Create">
            <DATE>${(t.date || '').split('/').reverse().join('')}</DATE>
            <VOUCHERNUMBER>${t.invoiceNo}</VOUCHERNUMBER>
            <PARTYLEDGERNAME>${t.partyName}</PARTYLEDGERNAME>
            <AMOUNT>${t.amount}</AMOUNT>
          </VOUCHER>
        </TALLYMESSAGE>`
          )
          .join('')}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

    const blob = new Blob([tallyXmlContent], { type: 'application/xml;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Tally_Taxzilla_Export_${new Date().toISOString().slice(0, 10)}.xml`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setExportSuccessMsg(`Successfully exported ${filteredTransactions.length} transaction(s) to Tally XML!`);
    setTimeout(() => setExportSuccessMsg(''), 4500);
  };

  return (
    <div className="flex-1 bg-white flex flex-col font-sans min-h-screen">
      {/* Top Header Controls */}
      <TopNavbar
        searchValue={searchQuery}
        onSearchChange={(e) => setSearchQuery(e.target.value)}
        searchPlaceholder="Search Transactions by Party, Invoice..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      <div className="px-3 sm:px-6 pt-3 shrink-0">
        <PageSectionHeader
          icon={FileSpreadsheet}
          title="Export to Tally"
          description="Export transactions for a period in a format Tally can import."
        />
      </div>

      {/* Main Container */}
      <div className="flex-1 flex flex-col p-6 bg-slate-100/60 overflow-hidden">
        {/* Date Filter & Export Button Bar */}
        <div className="bg-white p-4 rounded-t-lg border border-slate-200 flex justify-between items-center shadow-2xs">
          <div className="flex items-center gap-3 flex-wrap">
            {/* Date Preset Dropdown */}
            <div className="relative">
              <select
                value={dateRange}
                onChange={(e) => handleDateRangeChange(e.target.value)}
                className="appearance-none bg-slate-50 border border-slate-300 font-bold text-slate-800 text-sm py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer hover:bg-slate-100 transition"
              >
                {Object.keys(getLiveDatePresets()).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
                <option value="All Time">All Time</option>
                <option value="Custom">Custom</option>
              </select>
              <ChevronDown className="w-4 h-4 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
            </div>

            {/* Date Range Display or Custom Inputs */}
            {dateRange === 'Custom' ? (
              <div className="flex items-center bg-white border border-slate-300 rounded-md text-xs overflow-hidden font-medium text-slate-700 shadow-2xs">
                <span className="bg-slate-100 px-2.5 py-1.5 text-slate-600 font-bold border-r border-slate-200">
                  From
                </span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:bg-sky-50"
                />
                <span className="bg-slate-100 px-2.5 py-1.5 text-slate-600 font-bold border-x border-slate-200">
                  To
                </span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:bg-sky-50"
                />
              </div>
            ) : (
              <div className="flex items-center bg-slate-100 border border-slate-200 rounded-md text-xs overflow-hidden font-medium text-slate-600">
                <span className="bg-slate-300/60 px-3 py-1.5 text-slate-700 font-bold">
                  Between
                </span>
                <span className="px-3 py-1.5 font-bold text-slate-800">
                  {startDate ? formatDateDisplay(startDate) : 'Start'}
                </span>
                <span className="px-2 text-slate-400">To</span>
                <span className="px-3 py-1.5 font-bold text-slate-800">
                  {endDate ? formatDateDisplay(endDate) : 'Present'}
                </span>
              </div>
            )}

            {/* Active Filters Chip with Reset */}
            {activeFiltersCount > 0 && (
              <div className="flex items-center gap-1.5 bg-sky-50 border border-sky-200 px-3 py-1 rounded-full text-xs text-sky-800 font-semibold shadow-2xs">
                Filter(s)
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="text-rose-600 hover:text-rose-800 font-bold text-xs underline ml-1 cursor-pointer"
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* Tally Pill Export Button */}
          <button
            onClick={handleExportToTally}
            className="px-4 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-xs rounded-full shadow-md transition flex items-center gap-2 cursor-pointer active:scale-95 shrink-0"
          >
            <span className="bg-white text-[#753c8d] text-[10px] px-1.5 py-0.5 rounded font-black italic">
              Tally
            </span>
            <span>Export To Tally</span>
          </button>
        </div>

        {/* Success / Alert Toast Banner */}
        {exportSuccessMsg && (
          <div className="bg-emerald-50 border-x border-b border-emerald-200 px-4 py-2 text-xs font-bold text-emerald-700 flex items-center gap-2 animate-in fade-in duration-150">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{exportSuccessMsg}</span>
          </div>
        )}

        {/* Transactions Checkbox Filters & Search Bar */}
        <div className="bg-white px-4 py-3 border-x border-b border-slate-200 flex justify-between items-center flex-wrap gap-3">
          <div className="flex items-center gap-4 text-xs font-bold text-slate-700 flex-wrap">
            <span className="text-slate-500 font-extrabold tracking-wider">
              TRANSACTIONS
            </span>
            <label className="flex items-center gap-1.5 cursor-pointer hover:text-slate-900 transition">
              <input
                type="checkbox"
                checked={filters.sale}
                onChange={() => toggleFilter('sale')}
                className="rounded text-sky-600 accent-sky-600 w-3.5 h-3.5 cursor-pointer"
              />
              <span>Sale</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer hover:text-slate-900 transition">
              <input
                type="checkbox"
                checked={filters.creditNote}
                onChange={() => toggleFilter('creditNote')}
                className="rounded text-sky-600 accent-sky-600 w-3.5 h-3.5 cursor-pointer"
              />
              <span>Credit Note</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer hover:text-slate-900 transition">
              <input
                type="checkbox"
                checked={filters.purchase}
                onChange={() => toggleFilter('purchase')}
                className="rounded text-sky-600 accent-sky-600 w-3.5 h-3.5 cursor-pointer"
              />
              <span>Purchase</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer hover:text-slate-900 transition">
              <input
                type="checkbox"
                checked={filters.debitNote}
                onChange={() => toggleFilter('debitNote')}
                className="rounded text-sky-600 accent-sky-600 w-3.5 h-3.5 cursor-pointer"
              />
              <span>Debit Note</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer hover:text-slate-900 transition">
              <input
                type="checkbox"
                checked={filters.saleCancelled}
                onChange={() => toggleFilter('saleCancelled')}
                className="rounded text-sky-600 accent-sky-600 w-3.5 h-3.5 cursor-pointer"
              />
              <span>Sale[Cancelled]</span>
            </label>
          </div>

          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
            <input
              type="text"
              placeholder="Search..."
              value={tableSearchQuery}
              onChange={(e) => setTableSearchQuery(e.target.value)}
              className="w-full pl-8 pr-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:border-sky-500 font-medium"
            />
          </div>
        </div>

        {/* Transactions Table */}
        <div className="bg-white border-x border-b border-slate-200 flex-1 overflow-auto relative max-h-[calc(100vh-320px)]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-slate-100 text-slate-700 font-bold border-b border-slate-300 uppercase text-[11px] tracking-wider select-none shadow-2xs">
              <tr>
                {/* DATE */}
                <th className="p-3 relative font-semibold min-w-[120px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>DATE</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'date' ? null : 'date');
                      }}
                      className={`p-1 rounded hover:bg-slate-200 transition cursor-pointer ${
                        colFilters.date ? 'text-sky-600 font-extrabold bg-sky-100' : 'text-slate-400 hover:text-slate-600'
                      }`}
                      title="Filter Date"
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'date' && (
                    <CommonTableColumnFilter
                      columnKey="date"
                      title="Date"
                      filterType="date"
                      currentFilter={colFilters.date}
                      onApply={(f) => setColFilters((prev) => ({ ...prev, date: f }))}
                      onClear={() => {
                        setColFilters((prev) => {
                          const next = { ...prev };
                          delete next.date;
                          return next;
                        });
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                </th>

                {/* INVOICE NO. */}
                <th className="p-3 relative font-semibold min-w-[130px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>INVOICE NO.</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'invoiceNo' ? null : 'invoiceNo');
                      }}
                      className={`p-1 rounded hover:bg-slate-200 transition cursor-pointer ${
                        colFilters.invoiceNo ? 'text-sky-600 font-extrabold bg-sky-100' : 'text-slate-400 hover:text-slate-600'
                      }`}
                      title="Filter Invoice No."
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'invoiceNo' && (
                    <CommonTableColumnFilter
                      columnKey="invoiceNo"
                      title="Invoice No."
                      filterType="text"
                      currentFilter={colFilters.invoiceNo}
                      onApply={(f) => setColFilters((prev) => ({ ...prev, invoiceNo: f }))}
                      onClear={() => {
                        setColFilters((prev) => {
                          const next = { ...prev };
                          delete next.invoiceNo;
                          return next;
                        });
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                </th>

                {/* PARTY NAME */}
                <th className="p-3 relative font-semibold min-w-[180px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>PARTY NAME</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'partyName' ? null : 'partyName');
                      }}
                      className={`p-1 rounded hover:bg-slate-200 transition cursor-pointer ${
                        colFilters.partyName ? 'text-sky-600 font-extrabold bg-sky-100' : 'text-slate-400 hover:text-slate-600'
                      }`}
                      title="Filter Party Name"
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
                      onApply={(f) => setColFilters((prev) => ({ ...prev, partyName: f }))}
                      onClear={() => {
                        setColFilters((prev) => {
                          const next = { ...prev };
                          delete next.partyName;
                          return next;
                        });
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                </th>

                {/* TRANSACTION TYPE */}
                <th className="p-3 relative font-semibold min-w-[160px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>TRANSACTION TYPE</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'transactionType' ? null : 'transactionType');
                      }}
                      className={`p-1 rounded hover:bg-slate-200 transition cursor-pointer ${
                        colFilters.transactionType ? 'text-sky-600 font-extrabold bg-sky-100' : 'text-slate-400 hover:text-slate-600'
                      }`}
                      title="Filter Transaction Type"
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'transactionType' && (
                    <CommonTableColumnFilter
                      columnKey="transactionType"
                      title="Transaction Type"
                      filterType="multiselect"
                      options={['Sale', 'Purchase', 'Credit Note', 'Debit Note', 'Sale [Cancelled]']}
                      currentFilter={colFilters.transactionType}
                      onApply={(f) => setColFilters((prev) => ({ ...prev, transactionType: f }))}
                      onClear={() => {
                        setColFilters((prev) => {
                          const next = { ...prev };
                          delete next.transactionType;
                          return next;
                        });
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                </th>

                {/* PAYMENT TYPE */}
                <th className="p-3 relative font-semibold min-w-[150px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>PAYMENT TYPE</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'paymentType' ? null : 'paymentType');
                      }}
                      className={`p-1 rounded hover:bg-slate-200 transition cursor-pointer ${
                        colFilters.paymentType ? 'text-sky-600 font-extrabold bg-sky-100' : 'text-slate-400 hover:text-slate-600'
                      }`}
                      title="Filter Payment Type"
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'paymentType' && (
                    <CommonTableColumnFilter
                      columnKey="paymentType"
                      title="Payment Type"
                      filterType="multiselect"
                      options={['Cash', 'UPI / Online', 'Bank Transfer', 'Adjusted', 'Cancelled']}
                      currentFilter={colFilters.paymentType}
                      onApply={(f) => setColFilters((prev) => ({ ...prev, paymentType: f }))}
                      onClear={() => {
                        setColFilters((prev) => {
                          const next = { ...prev };
                          delete next.paymentType;
                          return next;
                        });
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                </th>

                {/* AMOUNT */}
                <th className="p-3 relative font-semibold min-w-[120px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>AMOUNT</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'amount' ? null : 'amount');
                      }}
                      className={`p-1 rounded hover:bg-slate-200 transition cursor-pointer ${
                        colFilters.amount ? 'text-sky-600 font-extrabold bg-sky-100' : 'text-slate-400 hover:text-slate-600'
                      }`}
                      title="Filter Amount"
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'amount' && (
                    <CommonTableColumnFilter
                      columnKey="amount"
                      title="Amount"
                      filterType="number"
                      currentFilter={colFilters.amount}
                      onApply={(f) => setColFilters((prev) => ({ ...prev, amount: f }))}
                      onClear={() => {
                        setColFilters((prev) => {
                          const next = { ...prev };
                          delete next.amount;
                          return next;
                        });
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                </th>

                {/* BALANCE */}
                <th className="p-3 relative font-semibold min-w-[120px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>BALANCE</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === 'balance' ? null : 'balance');
                      }}
                      className={`p-1 rounded hover:bg-slate-200 transition cursor-pointer ${
                        colFilters.balance ? 'text-sky-600 font-extrabold bg-sky-100' : 'text-slate-400 hover:text-slate-600'
                      }`}
                      title="Filter Balance"
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  {activeFilterCol === 'balance' && (
                    <CommonTableColumnFilter
                      columnKey="balance"
                      title="Balance"
                      filterType="number"
                      currentFilter={colFilters.balance}
                      onApply={(f) => setColFilters((prev) => ({ ...prev, balance: f }))}
                      onClear={() => {
                        setColFilters((prev) => {
                          const next = { ...prev };
                          delete next.balance;
                          return next;
                        });
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-150 bg-white">
              {filteredTransactions.length > 0 ? (
                filteredTransactions.map((row, idx) => (
                  <tr
                    key={`${row.id != null ? row.id : 'row'}-${idx}`}
                    className="hover:bg-slate-50/80 font-medium text-slate-800 transition"
                  >
                    <td className="p-3 text-slate-700">{row.date}</td>
                    <td className="p-3 font-semibold text-slate-900">{row.invoiceNo}</td>
                    <td className="p-3 font-semibold text-slate-900">{row.partyName}</td>
                    <td className="p-3 text-slate-700">{row.transactionType}</td>
                    <td className="p-3 text-slate-700">{row.paymentType}</td>
                    <td className="p-3 text-slate-800 font-semibold">{row.amount}</td>
                    <td className="p-3 text-slate-800 font-semibold">{row.balance}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <Filter className="w-8 h-8 text-slate-300" />
                      <p className="text-xs font-semibold text-slate-600">
                        No transactions match the selected filters
                      </p>
                      <button
                        type="button"
                        onClick={handleResetAllFilters}
                        className="text-xs text-[#753c8d] hover:text-[#5e2d72] font-bold underline cursor-pointer"
                      >
                        Reset All Filters
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
            {/* Table Footer with Summary */}
            {filteredTransactions.length > 0 && (
              <tfoot className="bg-slate-50 border-t border-slate-200 text-xs font-bold text-slate-700">
                <tr>
                  <td colSpan={5} className="p-3 text-right text-slate-500 uppercase tracking-wider text-[11px]">
                    Showing {filteredTransactions.length} of {transactions.length} Transactions | Total:
                  </td>
                  <td className="p-3 text-slate-900 font-extrabold">
                    {totalAmount.toLocaleString('en-IN')}
                  </td>
                  <td className="p-3 text-slate-900 font-extrabold">
                    {totalBalance.toLocaleString('en-IN')}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Bottom Learn Tally Banner */}
        <div className="bg-[#753c8d]/5 border border-[#753c8d]/20 rounded-b-lg p-3 px-6 flex justify-between items-center mt-2 shadow-2xs">
          <span className="text-xs font-semibold text-[#753c8d]">
            Learn how to export Taxzilla data to Tally.
          </span>
          <button
            onClick={() => setShowVideoModal(true)}
            className="px-4 py-1.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-sm transition flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" /> Watch Video
          </button>
        </div>
      </div>

      {/* Video Guide Modal */}
      {showVideoModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-purple-100 text-[#753c8d] flex items-center justify-center">
                  <Play className="w-3.5 h-3.5 fill-[#753c8d]" />
                </div>
                <h3 className="font-extrabold text-slate-900 text-sm">
                  Export to Tally Tutorial &amp; Guide
                </h3>
              </div>
              <button
                onClick={() => setShowVideoModal(false)}
                className="text-slate-400 hover:text-slate-700 font-bold p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs font-sans text-slate-700">
              {/* Graphic Banner */}
              <div className="rounded-xl bg-gradient-to-br from-slate-900 to-[#472257] text-white p-5 space-y-2">
                <span className="bg-[#753c8d] text-white text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-wider">
                  Tally XML Import
                </span>
                <h4 className="text-base font-extrabold text-white">
                  Seamlessly import your sales and purchases into TallyPrime
                </h4>
                <p className="text-[11px] text-purple-200">
                  Exported XML is 100% compliant with Tally standard Voucher import schema.
                </p>
              </div>

              {/* 4 Steps */}
              <div className="space-y-2.5">
                <h5 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">
                  How To Import Into Tally:
                </h5>
                <ol className="space-y-2 text-xs text-slate-600 list-decimal list-inside font-medium">
                  <li>
                    Select your desired <strong>Date Range</strong> and transaction types above, then click <strong>Export To Tally</strong> to download the XML file.
                  </li>
                  <li>
                    Open <strong>TallyPrime</strong> or <strong>Tally.ERP 9</strong> with your active company selected.
                  </li>
                  <li>
                    Navigate to <strong>Gateway of Tally</strong> &gt; <strong>Import Data</strong> (or press Alt+O) &gt; <strong>Vouchers</strong>.
                  </li>
                  <li>
                    Choose the downloaded <strong>.xml</strong> file from your Downloads folder. All invoices and vouchers will be created automatically in Tally!
                  </li>
                </ol>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowVideoModal(false)}
                  className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg shadow-sm cursor-pointer"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
