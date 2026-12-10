import { Check, ChevronDown, RefreshCw, RotateCcw, Search, Trash2, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useAssignedFirms } from '../../../hooks/useAssignedFirms';
import {
  formatDateDisplay,
  formatDateInput,
  getLiveDatePresets,
  isDateInRange,
} from '../../../utils/dateUtils';
import { salesStorage } from '../../../utils/salesStorage';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

const STORAGE_KEY = 'taxzilla_recycle_bin';

const TXN_TYPE_ALIASES = {
  SALE_INVOICE: 'Sale',
  SALE: 'Sale',
  PURCHASE_BILL: 'Purchase',
  PURCHASE: 'Purchase',
  ESTIMATE: 'Estimate',
  QUOTATION: 'Estimate',
  PROFORMA: 'Proforma',
  SALE_ORDER: 'Sale Order',
  DELIVERY_CHALLAN: 'Delivery Challan',
  SALE_RETURN: 'Sale Return',
  CREDIT_NOTE: 'Sale Return',
  PURCHASE_ORDER: 'Purchase Order',
  PURCHASE_RETURN: 'Purchase Return',
  DEBIT_NOTE: 'Purchase Return',
  PAYMENT_IN: 'Payment In',
  PAYMENT_OUT: 'Payment Out',
  JOB_WORK_OUT: 'Job Work Out',
  EXPENSE: 'Expense',
};

function normalizeTxnType(raw) {
  if (!raw) return 'Sale';
  const key = String(raw).trim().toUpperCase().replace(/[\s-]+/g, '_');
  return TXN_TYPE_ALIASES[key] || String(raw).trim();
}

function resolveItemFirm(item) {
  return (
    item?.firm ||
    item?.businessName ||
    item?.firmName ||
    item?.originalData?.firm ||
    item?.originalData?.businessName ||
    'Main Branch'
  ).trim();
}

export default function RecycleBinView({ onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const { firmNames, activeFirm } = useAssignedFirms();
  const presets = getLiveDatePresets();
  const thisMonthPreset = presets['This Month'] || presets['Today'];
  const defaultStartInput = thisMonthPreset?.start ? formatDateInput(thisMonthPreset.start) : formatDateInput(new Date());
  const defaultEndInput = thisMonthPreset?.end ? formatDateInput(thisMonthPreset.end) : formatDateInput(new Date());

  // Filter states
  const [filterType, setFilterType] = useState('This Month');
  const [dateField, setDateField] = useState('deletedOn'); // 'deletedOn' | 'date'
  const [startDate, setStartDate] = useState(defaultStartInput);
  const [endDate, setEndDate] = useState(defaultEndInput);
  const [firmFilter, setFirmFilter] = useState('ALL FIRMS');
  const [typeFilter, setTypeFilter] = useState('ALL TYPES');
  const [searchQuery, setSearchQuery] = useState('');
  const [tableSearchQuery, setTableSearchQuery] = useState('');

  // Toast message
  const [toastMessage, setToastMessage] = useState(null);
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Load deleted items from storage
  const [deletedItems, setDeletedItems] = useState(() => {
    try {
      const stored = sessionStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch  {}
    return [];
  });

  // Keep storage in sync whenever deletedItems changes
  const saveDeletedItems = (itemsOrUpdater) => {
    setDeletedItems((prev) => {
      const next = typeof itemsOrUpdater === 'function' ? itemsOrUpdater(prev) : itemsOrUpdater;
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch  {}
      return next;
    });
  };

  // Re-sync items whenever storage or sales data updates
  useEffect(() => {
    const handleSync = () => {
      try {
        const stored = sessionStorage.getItem(STORAGE_KEY);
        if (!stored) {
          setDeletedItems([]);
          return;
        }
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setDeletedItems(parsed);
        }
      } catch  {}
    };

    window.addEventListener('storage', handleSync);
    window.addEventListener(salesStorage.EVENT_NAME, handleSync);
    return () => {
      window.removeEventListener('storage', handleSync);
      window.removeEventListener(salesStorage.EVENT_NAME, handleSync);
    };
  }, []);

  // Handle date preset change
  const handleFilterTypeChange = (val) => {
    setFilterType(val);
    const livePresets = getLiveDatePresets();
    if (livePresets[val] && livePresets[val].start && livePresets[val].end) {
      setStartDate(formatDateInput(livePresets[val].start));
      setEndDate(formatDateInput(livePresets[val].end));
    } else if (val === 'All Time' || val === 'All Dates') {
      setStartDate('');
      setEndDate('');
    } else if (val === 'Custom') {
      if (!startDate) setStartDate(defaultStartInput);
      if (!endDate) setEndDate(defaultEndInput);
    }
  };

  // Restore deleted item back into active system
  const handleRestore = (item) => {
    try {
      const numAmt =
        item.numericAmount ||
        parseFloat(String(item.amount).replace(/[^\d.]/g, '')) ||
        0;

      // Restore to appropriate storage in salesStorage using originalData if present
      const orig = item.originalData || {};
      const type = normalizeTxnType(item.txnType).toLowerCase();

      if (type.includes('jobwork') || type.includes('job-work') || type.includes('job')) {
        salesStorage.saveJobWorkOut({
          ...orig,
          id: orig.id || Date.now(),
          jobNo: orig.jobNo || item.refNo,
          partyName: item.partyName,
          invoiceDate: orig.invoiceDate || item.date,
          totalCost: numAmt,
          grandTotalCost: numAmt,
          total: numAmt,
          status: orig.status || 'In Progress',
        });
      } else if (type.includes('purchase_order') || (type.includes('purchase') && type.includes('order'))) {
        salesStorage.savePurchaseOrder({
          ...orig,
          id: orig.id || Date.now(),
          orderNo: item.refNo,
          partyName: item.partyName,
          date: item.date,
          total: numAmt,
          status: 'Open',
        });
      } else if (type.includes('order')) {
        salesStorage.saveSaleOrder({
          ...orig,
          id: orig.id || Date.now(),
          orderNo: item.refNo,
          partyName: item.partyName,
          date: item.date,
          total: numAmt,
          status: 'Open',
        });
      } else if (type.includes('challan') || type.includes('delivery')) {
        salesStorage.saveDeliveryChallan({
          ...orig,
          id: orig.id || Date.now(),
          challanNo: item.refNo,
          partyName: item.partyName,
          date: item.date,
          total: numAmt,
          status: 'Open',
        });
      } else if ((type.includes('purchase') && type.includes('return')) || type.includes('debit')) {
        salesStorage.savePurchaseReturn?.({
          ...orig,
          id: orig.id || Date.now(),
          returnNo: item.refNo,
          refNo: item.refNo,
          partyName: item.partyName,
          date: item.date,
          total: numAmt,
        });
      } else if (type.includes('return') || type.includes('credit')) {
        salesStorage.saveSaleReturn({
          ...orig,
          id: orig.id || Date.now(),
          returnNo: item.refNo,
          refNo: item.refNo,
          partyName: item.partyName,
          date: item.date,
          total: numAmt,
        });
      } else if (type.includes('proforma')) {
        salesStorage.saveProforma({
          ...orig,
          id: orig.id || Date.now(),
          proformaNo: item.refNo,
          partyName: item.partyName,
          date: item.date,
          total: numAmt,
          status: 'Open',
        });
      } else if (type.includes('estimate') || type.includes('quotation')) {
        salesStorage.saveEstimate({
          ...orig,
          id: orig.id || Date.now(),
          refNo: item.refNo,
          estimateNo: item.refNo,
          partyName: item.partyName,
          party: item.partyName,
          date: item.date,
          total: numAmt,
          totalAmount: numAmt,
          status: 'Open',
        });
      } else if (type.includes('purchase') || type.includes('bill')) {
        salesStorage.savePurchaseBill({
          ...orig,
          id: orig.id || Date.now(),
          billNumber: item.refNo,
          billNo: item.refNo,
          partyName: item.partyName,
          date: item.date,
          total: numAmt,
          receivedPaid: numAmt,
          balance: 0,
          status: 'Paid',
          paymentType: item.paymentType || 'Bank Transfer',
        });
      } else if (type.includes('payment_in') || type.includes('payment in')) {
        salesStorage.savePaymentIn({
          ...orig,
          id: orig.id || Date.now(),
          receiptNo: item.refNo,
          date: item.date,
          partyName: item.partyName,
          total: numAmt,
          receivedAmount: numAmt,
          paymentType: item.paymentType || 'Cash',
        });
      } else if (type.includes('payment_out') || type.includes('payment out')) {
        salesStorage.savePaymentOut({
          ...orig,
          id: orig.id || Date.now(),
          receiptNo: item.refNo,
          date: item.date,
          partyName: item.partyName,
          total: numAmt,
          paidAmount: numAmt,
          paymentType: item.paymentType || 'Bank Transfer',
        });
      } else if (type.includes('expense')) {
        salesStorage.saveExpense({
          ...orig,
          id: orig.id || Date.now(),
          date: item.date,
          amount: numAmt,
          total: numAmt,
          expenseCategory: item.partyName || 'General',
        });
      } else {
        salesStorage.saveSaleInvoice({
          ...orig,
          id: orig.id || Date.now(),
          docNo: item.refNo,
          party: item.partyName,
          partyName: item.partyName,
          date: item.date,
          total: numAmt,
          received: numAmt,
          balance: 0,
          status: 'Paid',
          paymentType: item.paymentType || 'Cash',
          paymentMode: item.paymentType || 'Cash',
          firm: resolveItemFirm(item),
        });
      }
    } catch (err) {
      console.warn('Error saving restored item to active storage:', err);
    }

    saveDeletedItems((prev) => prev.filter((i) => i.id !== item.id));
    showToast(`Restored ${item.refNo} (${item.partyName}) back to ${normalizeTxnType(item.txnType)}s!`);
  };

  // Permanent Delete
  const handlePermanentDelete = (item) => {
    saveDeletedItems((prev) => prev.filter((i) => i.id !== item.id));
    showToast(`Permanently deleted ${item.refNo}.`);
  };

  // Empty entire trash
  const handleEmptyTrash = () => {
    saveDeletedItems([]);
    showToast('Recycle Bin has been completely emptied.');
  };

  // Reset Filters
  const handleResetFilters = () => {
    setFilterType('This Month');
    setDateField('deletedOn');
    setStartDate(defaultStartInput);
    setEndDate(defaultEndInput);
    setFirmFilter('ALL FIRMS');
    setTypeFilter('ALL TYPES');
    setSearchQuery('');
    setTableSearchQuery('');
  };

  // Filtered Items logic
  const filteredDeletedItems = useMemo(() => {
    const topQ = searchQuery.trim().toLowerCase();
    const tableQ = tableSearchQuery.trim().toLowerCase();
    const matchesSearch = (item, q) => {
      if (!q) return true;
      return [
        item.partyName,
        item.refNo,
        item.txnType,
        normalizeTxnType(item.txnType),
        item.paymentType,
        item.amount,
        resolveItemFirm(item),
        item.deletedOn,
        item.date,
      ].some((v) => v != null && String(v).toLowerCase().includes(q));
    };

    return deletedItems.filter((item) => {
      // 1. Firm Filter
      if (firmFilter !== 'ALL FIRMS') {
        const itemFirm = resolveItemFirm(item).toLowerCase();
        if (itemFirm !== firmFilter.trim().toLowerCase()) {
          return false;
        }
      }

      // 2. Transaction Type Filter
      if (typeFilter !== 'ALL TYPES') {
        const itemType = normalizeTxnType(item.txnType).toLowerCase();
        if (itemType !== typeFilter.trim().toLowerCase()) {
          return false;
        }
      }

      // 3. Date Range Filter (supports Deleted On or Transaction Date)
      if (startDate || endDate) {
        const targetDate =
          dateField === 'deletedOn'
            ? item.deletedAtIso || item.deletedOn || item.date
            : item.date || item.deletedAtIso || item.deletedOn;
        if (!isDateInRange(targetDate, startDate, endDate)) {
          return false;
        }
      }

      // 4. Search Queries (Top Navbar and/or Table Search)
      if (!matchesSearch(item, topQ) || !matchesSearch(item, tableQ)) {
        return false;
      }

      return true;
    });
  }, [deletedItems, firmFilter, typeFilter, dateField, startDate, endDate, searchQuery, tableSearchQuery]);

  // Is any filter active
  const isFiltered =
    filterType !== 'This Month' ||
    dateField !== 'deletedOn' ||
    startDate !== defaultStartInput ||
    endDate !== defaultEndInput ||
    firmFilter !== 'ALL FIRMS' ||
    typeFilter !== 'ALL TYPES' ||
    searchQuery.trim() !== '' ||
    tableSearchQuery.trim() !== '';

  // Distinct firms from assigned firms and deleted items
  const availableFirms = useMemo(() => {
    const activeName = activeFirm?.name ? [activeFirm.name.trim()] : [];
    const fromItems = deletedItems.map((i) => resolveItemFirm(i)).filter(Boolean);
    const combined = Array.from(new Set([...(firmNames || []), ...activeName, ...fromItems]));
    return combined.length > 0 ? combined : ['Main Branch'];
  }, [deletedItems, firmNames, activeFirm]);

  // Distinct types from deleted items and standard transaction types
  const availableTypes = useMemo(() => {
    const standardTypes = [
      'Sale',
      'Purchase',
      'Estimate',
      'Proforma',
      'Sale Order',
      'Delivery Challan',
      'Sale Return',
      'Payment In',
      'Payment Out',
      'Purchase Order',
      'Purchase Return',
      'Job Work Out',
      'Expense',
    ];
    const fromItems = deletedItems.map((i) => normalizeTxnType(i.txnType)).filter(Boolean);
    return Array.from(new Set([...standardTypes, ...fromItems]));
  }, [deletedItems]);

  return (
    <div className="flex-1 bg-white flex flex-col font-sans min-h-screen relative">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="absolute top-4 right-8 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-150">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header Bar */}
      <TopNavbar
        searchValue={searchQuery}
        onSearchChange={(e) => setSearchQuery(e.target.value)}
        searchPlaceholder="Search Deleted Items..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      {/* Page Title */}
      <div className="px-3 sm:px-8 pt-3 shrink-0">
      <PageSectionHeader
        icon={Trash2}
        title="Recycle Bin"
        description="Restore deleted transactions, or remove them permanently."
      />
      </div>

      {/* Filter Controls Bar */}
      <div className="px-8 py-3 bg-slate-100/70 border-y border-slate-200 flex flex-wrap items-center gap-3">
        {/* Date Dropdown */}
        <div className="relative">
          <select
            aria-label="Date preset"
            value={filterType}
            onChange={(e) => handleFilterTypeChange(e.target.value)}
            className="appearance-none bg-white border border-slate-300 font-bold text-slate-800 text-xs py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer hover:bg-slate-50 transition"
          >
            {Object.keys(getLiveDatePresets())
              .filter((p) => p !== 'Last Month')
              .map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            <option value="All Time">All Time</option>
            <option value="Custom">Custom</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
        </div>

        {/* Date Field Selector (Deleted On vs Transaction Date) */}
        <div className="relative">
          <select
            aria-label="Date filter field"
            value={dateField}
            onChange={(e) => setDateField(e.target.value)}
            className="appearance-none bg-white border border-slate-300 font-bold text-slate-700 text-xs py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer hover:bg-slate-50 transition"
          >
            <option value="deletedOn">By Deleted Date</option>
            <option value="date">By Txn Date</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
        </div>

        {/* Date inputs or formatted range */}
        {filterType === 'Custom' ? (
          <div className="flex items-center bg-white border border-slate-300 rounded-md text-xs overflow-hidden font-medium text-slate-700 shadow-2xs">
            <span className="bg-slate-100 px-2.5 py-1.5 text-slate-600 font-bold border-r border-slate-200">
              From
            </span>
            <input
              type="date"
              aria-label="From date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:bg-sky-50"
            />
            <span className="bg-slate-100 px-2.5 py-1.5 text-slate-600 font-bold border-x border-slate-200">
              To
            </span>
            <input
              type="date"
              aria-label="To date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:bg-sky-50"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleFilterTypeChange('Custom')}
            className="flex items-center bg-white border border-slate-300 rounded-md text-xs overflow-hidden font-medium text-slate-600 hover:border-slate-400 cursor-pointer transition"
            title="Click to customize date range"
          >
            <span className="bg-slate-200/60 px-3 py-1.5 text-slate-700 font-bold">
              Between
            </span>
            <span className="px-3 py-1.5 font-bold text-slate-800">
              {startDate ? formatDateDisplay(startDate) : 'Start'}
            </span>
            <span className="px-2 text-slate-400">To</span>
            <span className="px-3 py-1.5 font-bold text-slate-800">
              {endDate ? formatDateDisplay(endDate) : 'Present'}
            </span>
          </button>
        )}

        {/* Firm Filter Dropdown */}
        <div className="relative">
          <select
            aria-label="Firm filter"
            value={firmFilter}
            onChange={(e) => setFirmFilter(e.target.value)}
            className="appearance-none bg-white border border-slate-300 font-bold text-slate-800 text-xs py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer hover:bg-slate-50 transition"
          >
            <option value="ALL FIRMS">ALL FIRMS</option>
            {availableFirms.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
        </div>

        {/* Type Filter Dropdown */}
        <div className="relative">
          <select
            aria-label="Transaction type filter"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="appearance-none bg-white border border-slate-300 font-bold text-slate-800 text-xs py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer hover:bg-slate-50 transition"
          >
            <option value="ALL TYPES">ALL TYPES</option>
            {availableTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
        </div>

        {/* Reset Filter Action */}
        {isFiltered && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs text-rose-600 hover:text-rose-700 font-bold underline px-1 cursor-pointer flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Filters</span>
          </button>
        )}
      </div>

      {/* Content Area */}
      <div className="flex-1 flex flex-col p-8 bg-white">
        <div className="border border-slate-200 rounded-md overflow-hidden flex-1 flex flex-col">
          {/* Table Header Controls */}
          <div className="p-3 bg-slate-50 border-b border-slate-200 flex justify-between items-center flex-wrap gap-2">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
              <input
                type="text"
                placeholder="Search..."
                value={tableSearchQuery}
                onChange={(e) => setTableSearchQuery(e.target.value)}
                className="w-full pl-8 pr-7 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:border-sky-500 font-medium bg-white"
              />
              {tableSearchQuery && (
                <button
                  type="button"
                  onClick={() => setTableSearchQuery('')}
                  className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500">
                Showing {filteredDeletedItems.length} of {deletedItems.length}
              </span>
              {deletedItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleEmptyTrash}
                  className="px-3 py-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 font-bold text-[11px] rounded transition cursor-pointer flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Empty Bin</span>
                </button>
              )}
            </div>
          </div>

          {/* Data Table / Empty State */}
          <div className="flex-1 flex flex-col overflow-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200 uppercase text-[11px] tracking-wider sticky top-0 z-10 select-none">
                <tr>
                  <th className="p-3">TRANSACTION DATE</th>
                  <th className="p-3">REF. NO.</th>
                  <th className="p-3">PARTY NAME</th>
                  <th className="p-3">TXN TYPE</th>
                  <th className="p-3">PAYMENT TYPE</th>
                  <th className="p-3 text-right">AMOUNT</th>
                  <th className="p-3 text-center">DELETED ON</th>
                  <th className="p-3 text-center">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150 bg-white">
                {filteredDeletedItems.length > 0 ? (
                  filteredDeletedItems.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50 transition border-b border-slate-150"
                    >
                      <td className="p-3 text-slate-700">{item.date}</td>
                      <td className="p-3 font-semibold text-slate-900">{item.refNo}</td>
                      <td className="p-3 font-bold text-slate-800">{item.partyName}</td>
                      <td className="p-3 text-slate-600">{item.txnType}</td>
                      <td className="p-3 text-slate-600">{item.paymentType}</td>
                      <td className="p-3 text-right font-bold text-slate-900">
                        {item.amount}
                      </td>
                      <td className="p-3 text-center text-slate-500">{item.deletedOn}</td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRestore(item)}
                            className="px-2.5 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold text-[11px] rounded transition flex items-center gap-1 cursor-pointer"
                            title="Restore transaction to active list"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePermanentDelete(item)}
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition cursor-pointer"
                            title="Delete permanently"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      {deletedItems.length === 0 ? (
                        /* Empty Trash Illustration */
                        <div className="flex flex-col items-center justify-center space-y-3">
                          <div className="relative mb-2">
                            <div className="w-16 h-20 bg-slate-100 border border-slate-300 rounded-md shadow-xs transform rotate-[-6deg] absolute -left-3 -top-2 flex flex-col p-2 space-y-1">
                              <div className="w-8 h-1 bg-slate-300 rounded"></div>
                              <div className="w-10 h-1 bg-slate-300 rounded"></div>
                            </div>
                            <div className="w-16 h-20 bg-white border border-slate-300 rounded-md shadow-sm relative flex flex-col p-2 space-y-1">
                              <div className="w-10 h-1 bg-slate-300 rounded"></div>
                              <div className="w-12 h-1 bg-slate-300 rounded"></div>
                              <div className="w-6 h-1 bg-sky-500 rounded mt-auto"></div>
                            </div>
                          </div>
                          <p className="text-xs font-semibold text-slate-600">
                            There are no deleted transactions available
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Deleted sales, purchases, and estimates will appear here for 30 days before automatic purge.
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <p className="text-xs font-semibold text-slate-600">
                            No deleted transactions match your selected filters
                          </p>
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="text-xs text-[#753c8d] font-bold underline cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
              {filteredDeletedItems.length > 0 && (
                <tfoot className="bg-slate-50 border-t border-slate-200 text-xs font-bold text-slate-700">
                  <tr>
                    <td colSpan={5} className="p-3 text-right text-slate-500 uppercase tracking-wider text-[11px]">
                      Showing {filteredDeletedItems.length} of {deletedItems.length} Deleted Items
                    </td>
                    <td className="p-3 text-right text-slate-900 font-extrabold">
                      ₹{' '}
                      {filteredDeletedItems
                        .reduce((sum, it) => {
                          const n =
                            it.numericAmount ||
                            parseFloat(String(it.amount).replace(/[^\d.]/g, '')) ||
                            0;
                          return sum + n;
                        }, 0)
                        .toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                    </td>
                    <td colSpan={2}></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
