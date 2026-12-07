import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Settings,
  Sparkles,
  TrendingUp,
  X,
  HandCoins
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import useClickOutside from '../../../hooks/useClickOutside';
import {
  getLiveDatePresets,
  isDateInRange,
  parseDate,
} from '../../../utils/dateUtils';
import salesStorage from '../../../utils/salesStorage';
import useFirmScopedCollection from '../../../hooks/useFirmScopedCollection';
import useOtherFirmGuard from '../../../hooks/useOtherFirmGuard';
import FirmFilter, { FirmFilterStatus } from '../../common/FirmFilter';
import settingsStorage from '../../../utils/settingsStorage';
import CommonTableRowActions from '../../common/CommonTableRowActions';
import DataPagination from '../../common/DataPagination';
import TopNavbar from '../../common/TopNavbar';
import CreatePaymentInModal from './CreatePaymentInModal';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function PaymentInView({
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToSettings,
}) {
  const location = useLocation();
  // Firm filter: the active firm (default) reads salesStorage; All Firms / another firm loads that scope from the server.
  const [paymentList, setPaymentList, isLoading, paymentsError, firmFilter] = useFirmScopedCollection(
    () => salesStorage.getPaymentsIn() || [],
    [salesStorage.KEYS.PAYMENTS_IN],
    null,
    'sales',
  );
  // Rows of another firm (All Firms / other-firm view) open only after switching the active firm to it.
  const { guard: guardFirm, dialog: firmSwitchDialog } = useOtherFirmGuard();
  const [editingPayment, setEditingPayment] = useState(null);
  const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState(false);
  const [paymentInSettings, setPaymentInSettings] = useState(() => {
    const s = settingsStorage.getSettings();
    let saved = null;
    try {
      saved = JSON.parse(sessionStorage.getItem('taxzilla_payment_in_settings') || 'null');
    } catch { }
    return {
      discountDuringPayments: saved?.discountDuringPayments ?? s.discountDuringPayments ?? true,
      linkPaymentsToInvoices: saved?.linkPaymentsToInvoices ?? (s.linkPaymentsInvoices ?? s.linkPaymentsToInvoices) ?? true,
    };
  });

  const togglePaymentInSetting = (key) => {
    setPaymentInSettings((prev) => {
      const nextVal = !prev[key];
      const updated = { ...prev, [key]: nextVal };
      try {
        sessionStorage.setItem('taxzilla_payment_in_settings', JSON.stringify(updated));
      } catch { }
      if (key === 'discountDuringPayments') {
        settingsStorage.updateSetting('discountDuringPayments', nextVal);
      } else if (key === 'linkPaymentsToInvoices') {
        settingsStorage.updateSetting('linkPaymentsInvoices', nextVal);
      }
      return updated;
    });
  };

  // Subscribe to central settings updates
  useEffect(() => {
    const unsub = settingsStorage.subscribe((updated) => {
      if (updated.discountDuringPayments !== undefined || updated.linkPaymentsInvoices !== undefined) {
        setPaymentInSettings((prev) => ({
          discountDuringPayments: updated.discountDuringPayments ?? prev.discountDuringPayments,
          linkPaymentsToInvoices: (updated.linkPaymentsInvoices ?? updated.linkPaymentsToInvoices) ?? prev.linkPaymentsToInvoices,
        }));
      }
    });
    return unsub;
  }, []);

  // Payments are fetched fresh from the database each time the page opens (not the 15 s sync throttle); the
  // collection hook above re-reads them when the sync finishes.
  useEffect(() => {
    salesStorage.syncFromBackend(true).catch((err) => {
      console.warn('[PaymentInView] Backend sync notice:', err?.message || err);
    });
  }, []);

  // Listen for create query parameter or direct open event
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('create') === 'true' || location.state?.openCreate) {
      setEditingPayment(null);
      setShowPaymentInModal(true);
    }
  }, [location.search, location.state]);

  useEffect(() => {
    const handleOpenEvent = () => {
      setEditingPayment(null);
      setShowPaymentInModal(true);
    };
    window.addEventListener('taxzilla_open_create_payment_in', handleOpenEvent);
    return () => window.removeEventListener('taxzilla_open_create_payment_in', handleOpenEvent);
  }, []);

  const handleDeletePayment = (id, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (window.confirm('Are you sure you want to delete this payment record?')) {
      salesStorage.deletePaymentIn(id);
      setPaymentList(salesStorage.getPaymentsIn() || []);
    }
  };
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPeriod, setFilterPeriod] = useState('This Month');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [isPeriodDropdownOpen, setIsPeriodDropdownOpen] = useState(false);
  const [isFirmDropdownOpen, setIsFirmDropdownOpen] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [showPaymentInModal, setShowPaymentInModal] = useState(false);

  // Close dropdowns/calendar when clicking outside
  const dateFilterRef = useClickOutside(() => {
    setIsCalendarOpen(false);
    setIsPeriodDropdownOpen(false);
  }, isCalendarOpen || isPeriodDropdownOpen);


  // Real Date Calculation Helpers
  const today = new Date();
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [calYear, setCalYear] = useState(today.getFullYear());

  const currentMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const currentMonthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);

  const formatDateDisplay = (d) => {
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const formatDateInput = (d) => {
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  };

  const [startDate, setStartDate] = useState(currentMonthStart);
  const [endDate, setEndDate] = useState(currentMonthEnd);
  const [fromDateStr, setFromDateStr] = useState(formatDateInput(currentMonthStart));
  const [toDateStr, setToDateStr] = useState(formatDateInput(currentMonthEnd));
  const [dateRange, setDateRange] = useState(`${formatDateDisplay(currentMonthStart)} To ${formatDateDisplay(currentMonthEnd)}`);

  const monthsList = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  // Dynamic Period Options with Real Dates
  const periodOptions = useMemo(() => {
    const presets = getLiveDatePresets();

    return [
      { label: 'Today', start: presets['Today'].start, end: presets['Today'].end, range: presets['Today'].range },
      { label: 'Yesterday', start: presets['Yesterday'].start, end: presets['Yesterday'].end, range: presets['Yesterday'].range },
      { label: 'This Week', start: presets['This Week'].start, end: presets['This Week'].end, range: presets['This Week'].range },
      { label: 'Last 7 Days', start: presets['Last 7 Days'].start, end: presets['Last 7 Days'].end, range: presets['Last 7 Days'].range },
      { label: 'This Month', start: presets['This Month'].start, end: presets['This Month'].end, range: presets['This Month'].range },
      { label: 'Last Month', start: presets['Last Month'].start, end: presets['Last Month'].end, range: presets['Last Month'].range },
      { label: 'Last 30 Days', start: presets['Last 30 Days'].start, end: presets['Last 30 Days'].end, range: presets['Last 30 Days'].range },
      { label: 'This Quarter', start: presets['This Quarter'].start, end: presets['This Quarter'].end, range: presets['This Quarter'].range },
      { label: 'Previous Quarter', start: presets['Previous Quarter'].start, end: presets['Previous Quarter'].end, range: presets['Previous Quarter'].range },
      { label: 'This Financial Year', start: presets['This Financial Year'].start, end: presets['This Financial Year'].end, range: presets['This Financial Year'].range },
      { label: 'Previous Financial Year', start: presets['Previous Financial Year'].start, end: presets['Previous Financial Year'].end, range: presets['Previous Financial Year'].range },
      { label: 'This Year', start: presets['This Year'].start, end: presets['This Year'].end, range: presets['This Year'].range },
      { label: 'All Payments', start: null, end: null, range: 'All Dates' },
      { label: 'Custom', start: startDate, end: endDate, range: dateRange },
    ];
  }, [startDate, endDate, dateRange]);


  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  // Calendar Days calculation for real month
  const calendarGrid = useMemo(() => {
    const firstDayIndex = new Date(calYear, calMonth, 1).getDay(); // 0 is Sunday
    const daysInCurrentMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calYear, calMonth, 0).getDate();

    const prevDays = [];
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      prevDays.push({ day: daysInPrevMonth - i, isCurrent: false });
    }

    const currentDays = [];
    for (let i = 1; i <= daysInCurrentMonth; i++) {
      currentDays.push({ day: i, isCurrent: true, date: new Date(calYear, calMonth, i) });
    }

    return { prevDays, currentDays };
  }, [calYear, calMonth]);

  const handleSelectDay = (selectedDate) => {
    if (!startDate || (startDate && endDate)) {
      setStartDate(selectedDate);
      setEndDate(null);
      setFromDateStr(formatDateInput(selectedDate));
      setToDateStr('');
    } else {
      let s = startDate;
      let e = selectedDate;
      if (selectedDate < startDate) {
        s = selectedDate;
        e = startDate;
      }
      setStartDate(s);
      setEndDate(e);
      setFromDateStr(formatDateInput(s));
      setToDateStr(formatDateInput(e));
      setDateRange(`${formatDateDisplay(s)} To ${formatDateDisplay(e)}`);
      setFilterPeriod('Custom');
    }
  };

  const filteredTransactions = useMemo(() => {
    const rawList = Array.isArray(paymentList) ? paymentList : (salesStorage.getPaymentsIn() || []);
    const seenReceipts = new Set();
    const seenIds = new Set();
    const list = rawList.filter((p) => {
      const idKey = String(p.id);
      const receiptKey = p.receiptNo ? String(p.receiptNo).trim().toLowerCase() : '';
      if (seenIds.has(idKey)) return false;
      if (receiptKey && seenReceipts.has(receiptKey)) return false;
      seenIds.add(idKey);
      if (receiptKey) seenReceipts.add(receiptKey);
      return true;
    });

    return list.filter((t) => {
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matches =
          t.party?.toLowerCase().includes(term) ||
          t.partyName?.toLowerCase().includes(term) ||
          t.receiptNo?.toString().includes(term) ||
          t.referenceNo?.toString().includes(term) ||
          t.paymentType?.toLowerCase().includes(term);
        if (!matches) return false;
      }


      // Real Date Range Filter
      if (t.date && (startDate || endDate || filterPeriod !== 'All Payments')) {
        if (!isDateInRange(t.date, startDate, endDate)) {
          return false;
        }
      }

      return true;
    });
  }, [paymentList, searchTerm, startDate, endDate, filterPeriod]);

  const totalItemsCount = filteredTransactions.length;
  const totalPages = pageSize === 'all' ? 1 : Math.ceil(totalItemsCount / Number(pageSize)) || 1;

  const paginatedTransactions = useMemo(() => {
    if (pageSize === 'all') return filteredTransactions;
    const start = (currentPage - 1) * Number(pageSize);
    return filteredTransactions.slice(start, start + Number(pageSize));
  }, [filteredTransactions, currentPage, pageSize]);

  return (
    <div className="flex-1 bg-slate-50/50 flex flex-col font-sans overflow-y-auto">
      {/* 1. Top App Header Bar */}
      <TopNavbar
        showSearch={false}
        searchValue={searchTerm}
        onSearchChange={(e) => {
          setSearchTerm(e.target.value);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search Payments In..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      <div className="p-3 sm:p-4 md:p-6 space-y-4 max-w-[1920px] w-full mx-auto">
        {/* 2. Main Title Row */}
        <PageSectionHeader
          icon={HandCoins}
          title="Payment-In"
          description="Record payments received from customers and settle their open invoices."
          actions={<>
            <button
              onClick={() => setShowPaymentInModal(true)}
              className="flex items-center gap-1.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-4 py-2 rounded-full shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Add Payment-In</span>
            </button>
            <button
              type="button"
              onClick={() => setIsSettingsDrawerOpen(true)}
              title="Payment-In Settings"
              className="p-1.5 text-slate-500 hover:text-slate-800 transition cursor-pointer rounded-full hover:bg-slate-100"
            >
              <Settings className="w-4 h-4" />
            </button>
          </>}
        />

        {showPaymentInModal && (
          <CreatePaymentInModal
            editData={editingPayment}
            paymentInSettings={paymentInSettings}
            onOpenSettings={() => setIsSettingsDrawerOpen(true)}
            onClose={() => {
              setShowPaymentInModal(false);
              setEditingPayment(null);
            }}
            onSave={(record, keepOpen = false) => {
              setPaymentList(salesStorage.getPaymentsIn() || []);
              if (!keepOpen) {
                setShowPaymentInModal(false);
                setEditingPayment(null);
              }
            }}
          />
        )}

        {/* 3. Filter Bar Container */}
        <div className={`bg-white border border-slate-200 rounded-lg p-3 shadow-2xs flex items-center gap-3 text-xs relative ${isCalendarOpen || isPeriodDropdownOpen || isFirmDropdownOpen ? 'z-40' : 'z-20'}`}>
          <span className="text-slate-500 font-semibold">Filter by :</span>

          <div ref={dateFilterRef} className={`relative inline-flex items-center bg-[#f7effa] border border-[#753c8d]/30 rounded-full ${isCalendarOpen || isPeriodDropdownOpen ? 'z-50' : ''}`}>
            <button
              type="button"
              onClick={() => {
                setIsPeriodDropdownOpen(!isPeriodDropdownOpen);
                setIsCalendarOpen(false);
              }}
              className="flex items-center gap-1.5 font-semibold text-slate-700 px-3.5 py-1 hover:bg-[#ede0f2] rounded-l-full transition cursor-pointer"
            >
              <span>{filterPeriod}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isPeriodDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            <div className="w-[1px] h-4 bg-[#753c8d]/30"></div>

            <button
              type="button"
              onClick={() => {
                setIsCalendarOpen(!isCalendarOpen);
                setIsPeriodDropdownOpen(false);
              }}
              className="flex items-center gap-2 font-semibold text-slate-700 px-3.5 py-1 hover:bg-[#ede0f2] rounded-r-full transition cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-[#753c8d]" />
              <span>{dateRange}</span>
            </button>

            {isPeriodDropdownOpen && (
              <div className="absolute top-10 left-0 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5 w-60 text-xs font-sans space-y-0.5 animate-in fade-in slide-in-from-top-2 duration-150">
                {periodOptions.map((opt) => {
                  const isSelected = filterPeriod === opt.label;
                  return (
                    <div
                      key={opt.label}
                      onClick={() => {
                        setFilterPeriod(opt.label);
                        setDateRange(opt.range);
                        setStartDate(opt.start);
                        setEndDate(opt.end);
                        if (opt.start) setFromDateStr(formatDateInput(opt.start));
                        if (opt.end) setToDateStr(formatDateInput(opt.end));
                        setIsPeriodDropdownOpen(false);
                        if (opt.label === 'Custom') {
                          setIsCalendarOpen(true);
                        }
                      }}
                      className={`px-4 py-2 flex items-center justify-between font-medium cursor-pointer transition-colors ${isSelected
                          ? 'text-slate-900 font-semibold bg-slate-50/80'
                          : 'text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      <span>{opt.label}</span>
                      {isSelected && (
                        <Check className="w-4 h-4 text-blue-600 stroke-[2.5]" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {isCalendarOpen && (
              <div className="absolute top-10 left-16 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-4 w-80 text-xs font-sans space-y-4 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 font-medium mb-1">
                      From
                    </label>
                    <input
                      type="text"
                      value={fromDateStr}
                      placeholder="DD-MM-YYYY"
                      onChange={(e) => {
                        const val = e.target.value;
                        setFromDateStr(val);
                        setDateRange(`${val.replace(/-/g, '/')} To ${toDateStr.replace(/-/g, '/')}`);
                        setFilterPeriod('Custom');
                        const parsed = parseDate(val);
                        if (parsed) {
                          setStartDate(parsed);
                        }
                      }}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 font-medium mb-1">
                      To
                    </label>
                    <input
                      type="text"
                      value={toDateStr}
                      placeholder="DD-MM-YYYY"
                      onChange={(e) => {
                        const val = e.target.value;
                        setToDateStr(val);
                        setDateRange(`${fromDateStr.replace(/-/g, '/')} To ${val.replace(/-/g, '/')}`);
                        setFilterPeriod('Custom');
                        const parsed = parseDate(val);
                        if (parsed) {
                          setEndDate(parsed);
                        }
                      }}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 bg-white"
                    />
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-2">
                  <div className="flex items-center justify-between mb-3 px-1">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      className="p-1 hover:bg-slate-100 rounded text-blue-600 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                    </button>

                    <div className="border border-slate-200 rounded-lg px-4 py-1 text-xs font-bold text-slate-800 shadow-2xs">
                      {monthsList[calMonth]} {calYear}
                    </div>

                    <button
                      type="button"
                      onClick={handleNextMonth}
                      className="p-1 hover:bg-slate-100 rounded text-blue-600 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>

                  <div className="grid grid-cols-7 text-center font-bold text-slate-600 text-[11px] mb-1">
                    <span>Su</span>
                    <span>Mo</span>
                    <span>Tu</span>
                    <span>We</span>
                    <span>Th</span>
                    <span>Fr</span>
                    <span>Sa</span>
                  </div>

                  {/* Calendar Days Grid */}
                  <div className="grid grid-cols-7 gap-y-1 text-center font-sans text-xs">
                    {/* Previous Month Filler Days */}
                    {calendarGrid.prevDays.map((item, idx) => (
                      <span key={`prev-${idx}`} className="text-slate-300 py-1 font-medium select-none flex items-center justify-center">
                        {item.day}
                      </span>
                    ))}

                    {/* Current Month Days with Real Selection and Range */}
                    {calendarGrid.currentDays.map((item, idx) => {
                      const itemTime = new Date(item.date.getFullYear(), item.date.getMonth(), item.date.getDate()).getTime();
                      const startTime = startDate ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime() : null;
                      const endTime = endDate ? new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime() : null;

                      const isStart = startTime !== null && itemTime === startTime;
                      const isEnd = endTime !== null && itemTime === endTime;
                      const isInRange = startTime !== null && endTime !== null && itemTime > startTime && itemTime < endTime;

                      if (isStart || isEnd) {
                        return (
                          <div
                            key={`curr-${item.day}-${idx}`}
                            onClick={() => handleSelectDay(item.date)}
                            className={`flex items-center justify-center cursor-pointer ${isInRange || (startTime && endTime) ? (isStart ? 'rounded-l-full bg-sky-100' : 'rounded-r-full bg-sky-100') : ''
                              }`}
                          >
                            <span className="w-7 h-7 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center shadow-xs">
                              {item.day}
                            </span>
                          </div>
                        );
                      }

                      if (isInRange) {
                        return (
                          <div
                            key={`curr-${item.day}-${idx}`}
                            onClick={() => handleSelectDay(item.date)}
                            className="bg-sky-100 text-slate-900 font-semibold py-1 flex items-center justify-center cursor-pointer hover:bg-sky-200 transition-colors"
                          >
                            {item.day}
                          </div>
                        );
                      }

                      return (
                        <div
                          key={`curr-${item.day}-${idx}`}
                          onClick={() => handleSelectDay(item.date)}
                          className="flex items-center justify-center cursor-pointer"
                        >
                          <span className="w-7 h-7 rounded-full text-slate-700 hover:bg-slate-100 font-medium text-xs flex items-center justify-center transition-colors">
                            {item.day}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setIsCalendarOpen(false)}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-1.5 rounded-lg shadow-xs cursor-pointer"
                  >
                    Apply Filter
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Firm filter (searchable; shared by the Sales pages) */}
          {firmSwitchDialog}
          <FirmFilterStatus loading={isLoading} error={paymentsError} />
        </div>



        {/* 4. Main Panel Body */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden flex flex-col min-h-[500px]">
          {/* Metric Card */}
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="bg-purple-50/40 border border-purple-100 rounded-lg p-3 w-full sm:w-72 shadow-2xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">
                  Total Payments Received ({filteredTransactions.length})
                </span>
                <span className="bg-white border border-slate-200 text-slate-500 text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5 shadow-2xs">
                  <TrendingUp className="w-2.5 h-2.5 text-purple-600" />
                  <span className="text-[9px] font-semibold text-purple-600">Active</span>
                </span>
              </div>
              <p className="text-xl font-bold text-slate-900">
                ₹ {filteredTransactions.reduce((acc, t) => acc + (parseFloat(t.receivedAmount || t.total) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </p>
              <div className="flex items-center gap-2 pt-1 text-[11px] font-medium text-slate-600">
                <span>Cash: <strong className="text-emerald-700">₹ {filteredTransactions.filter(t => t.paymentType === 'Cash').reduce((acc, t) => acc + (parseFloat(t.receivedAmount || t.total) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>
                <span className="text-slate-300">|</span>
                <span>Bank/UPI: <strong className="text-sky-700">₹ {filteredTransactions.filter(t => t.paymentType !== 'Cash').reduce((acc, t) => acc + (parseFloat(t.receivedAmount || t.total) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>
              </div>
            </div>

            {/* Dedicated Responsive Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search Payments In by Party, Receipt No, Payment Type..."
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 placeholder:text-slate-400 shadow-2xs focus:border-[#753c8d] focus:ring-1 focus:ring-[#753c8d]/20 transition outline-none"
              />
            </div>
          </div>

          {isLoading && (!paymentList || paymentList.length === 0) ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center my-auto">
              <div className="w-8 h-8 border-3 border-[#753c8d] border-t-transparent rounded-full animate-spin mb-3" />
              <span className="text-xs font-semibold text-slate-600">Loading Payments from Database...</span>
            </div>
          ) : filteredTransactions.length > 0 ? (
            <>
              <div className="overflow-x-auto flex-1 min-w-0">
                <table className="w-full min-w-[760px] text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4">Date &amp; Time</th>
                      <th className="py-3 px-4">Receipt No</th>
                      <th className="py-3 px-4">Party Name</th>
                      <th className="py-3 px-4">Payment Type</th>
                      <th className="py-3 px-4">Reference No</th>
                      <th className="py-3 px-4 text-right">Received Amount</th>
                      <th className="py-3 px-4 text-center">PRINT / SHARE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedTransactions.map((row) => (
                      <tr
                        key={row.id}
                        onDoubleClick={() => guardFirm(row, () => {
                          setEditingPayment(row);
                          setShowPaymentInModal(true);
                        })}
                        className="hover:bg-purple-50/50 transition cursor-pointer select-none group"
                        title="Double-click to view and edit this payment"
                      >
                        <td className="py-3.5 px-4 text-slate-600 font-medium">
                          <div>{row.date}</div>
                          <div className="text-[10px] text-slate-400">{row.time || ''}</div>
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-[#753c8d] group-hover:underline">
                          {row.receiptNo || `PAY-${row.id}`}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-800">
                          {row.partyName || row.party}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                            {row.paymentType || 'Cash'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 font-mono">{row.referenceNo || '-'}</td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="font-bold text-emerald-700 block">
                            ₹ {Number(row.receivedAmount || row.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                          {Number(row.discountAmount || 0) > 0 && (
                            <span className="text-[10px] text-amber-600 font-medium block">
                              +₹{Number(row.discountAmount).toFixed(2)} Disc
                            </span>
                          )}
                          {((Array.isArray(row.linkedInvoices) && row.linkedInvoices.length > 0) || (Array.isArray(row.allocations) && row.allocations.length > 0)) && (
                            <span className="text-[10px] text-blue-600 font-medium block">
                              {(row.linkedInvoices?.length || row.allocations?.length || 0)} inv linked
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                          <CommonTableRowActions
                            row={row}
                            docType="payment-in"
                            onViewEdit={() => {
                              setEditingPayment(row);
                              setShowPaymentInModal(true);
                            }}
                            onDelete={() => handleDeletePayment(row.id)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Standard Taxzilla Responsive DataPagination */}
              <DataPagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={totalItemsCount}
                onPageChange={setCurrentPage}
                onPageSizeChange={(sz) => {
                  setPageSize(sz);
                  setCurrentPage(1);
                }}
                itemName="payment receipts"
                pageTotalSum={filteredTransactions.reduce((acc, t) => acc + (parseFloat(t.receivedAmount || t.total) || 0), 0)}
              />
            </>
          ) : (
            /* Center Illustration & Content */
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center my-auto">
              <div className="relative mb-4 flex items-center justify-center">
                <div className="w-28 h-28 rounded-full bg-sky-100/70 flex items-center justify-center relative">
                  <Sparkles className="w-4 h-4 text-sky-400 absolute -top-1 left-2 animate-pulse" />
                  <Sparkles className="w-3 h-3 text-sky-400 absolute bottom-1 right-1" />
                  <Sparkles className="w-3.5 h-3.5 text-sky-400 absolute top-4 right-0" />

                  <div className="w-16 h-12 bg-white rounded-lg border-2 border-sky-400 shadow-md flex flex-col p-2 space-y-1 justify-center relative z-10">
                    <div className="w-full h-1.5 bg-blue-500 rounded-xs flex items-center px-1">
                      <div className="w-1 h-1 bg-white rounded-full"></div>
                    </div>
                    <div className="w-3/4 h-1.5 bg-blue-500 rounded-xs"></div>
                    <div className="w-1/2 h-1 bg-sky-200 rounded-xs"></div>
                  </div>
                </div>
              </div>

              <h2 className="text-sm font-bold text-slate-800 tracking-tight">
                No Transactions to show
              </h2>
              <p className="text-xs text-slate-400 mt-1 mb-5">
                You haven't added any transactions yet.
              </p>

              <button
                type="button"
                onClick={() => {
                  setEditingPayment(null);
                  setShowPaymentInModal(true);
                }}
                className="flex items-center gap-1.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-6 py-2.5 rounded-full shadow-md hover:shadow-lg transition-all transform active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Add Payment-In</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Side Drawer: Payment-In Settings Panel  */}
      {isSettingsDrawerOpen && (
        <div className="fixed inset-0 z-[99999] flex justify-end">
          {/* Backdrop with realistic greyed tint */}
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] transition-opacity"
            onClick={() => setIsSettingsDrawerOpen(false)}
          />

          {/* Right Sliding Drawer */}
          <div className="relative w-full max-w-sm bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-200 border-l border-slate-200 font-sans">
            {/* Drawer Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-[15px] font-bold text-slate-800">
                Payment-In Settings
              </h2>
              <button
                type="button"
                onClick={() => setIsSettingsDrawerOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 font-sans">
              {/* General Category Header Pill */}
              <div className="bg-[#f8f9fa] rounded-md px-3.5 py-2 text-xs font-semibold text-slate-800">
                General
              </div>

              {/* Setting 1: Discount during Payments */}
              <div
                onClick={() => togglePaymentInSetting('discountDuringPayments')}
                className="flex items-center gap-2.5 py-1.5 cursor-pointer select-none group"
              >
                <div
                  className={`w-4 h-4 rounded flex items-center justify-center transition-colors ${paymentInSettings.discountDuringPayments
                      ? 'bg-[#0070e0] text-white border border-[#0070e0]'
                      : 'bg-white border border-slate-300 group-hover:border-slate-400'
                    }`}
                >
                  {paymentInSettings.discountDuringPayments && (
                    <Check className="w-3 h-3 stroke-[3]" />
                  )}
                </div>
                <span className="text-xs text-slate-800 font-normal">
                  Discount during Payments
                </span>
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative group/info cursor-pointer inline-flex items-center text-slate-400 hover:text-slate-600"
                >
                  <span className="w-3.5 h-3.5 rounded-full border border-slate-400 text-slate-500 text-[9px] flex items-center justify-center font-bold">
                    i
                  </span>
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover/info:flex flex-col items-center z-50 w-52 p-2 bg-slate-800 text-white text-[10px] rounded shadow-lg pointer-events-none">
                    Allow recording discount during payment collection
                  </div>
                </div>
              </div>

              {/* Setting 2: Link Payments to Invoices */}
              <div
                onClick={() => togglePaymentInSetting('linkPaymentsToInvoices')}
                className="flex items-center gap-2.5 py-1.5 cursor-pointer select-none group"
              >
                <div
                  className={`w-4 h-4 rounded flex items-center justify-center transition-colors ${paymentInSettings.linkPaymentsToInvoices
                      ? 'bg-[#0070e0] text-white border border-[#0070e0]'
                      : 'bg-white border border-slate-300 group-hover:border-slate-400'
                    }`}
                >
                  {paymentInSettings.linkPaymentsToInvoices && (
                    <Check className="w-3 h-3 stroke-[3]" />
                  )}
                </div>
                <span className="text-xs text-slate-800 font-normal">
                  Link Payments to Invoices
                </span>
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative group/info cursor-pointer inline-flex items-center text-slate-400 hover:text-slate-600"
                >
                  <span className="w-3.5 h-3.5 rounded-full border border-slate-400 text-slate-500 text-[9px] flex items-center justify-center font-bold">
                    i
                  </span>
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover/info:flex flex-col items-center z-50 w-52 p-2 bg-slate-800 text-white text-[10px] rounded shadow-lg pointer-events-none">
                    Enable linking payment receipts directly to unpaid sale invoices
                  </div>
                </div>
              </div>
            </div>

            {/* Drawer Footer with 'More Settings' button */}
            <div className="p-4 border-t border-slate-100 bg-[#fbfbfb] flex items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  setIsSettingsDrawerOpen(false);
                  if (onNavigateToSettings) {
                    onNavigateToSettings('transaction');
                  }
                }}
                className="flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-slate-900 transition cursor-pointer py-1.5 px-3 rounded hover:bg-slate-100"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500" />
                <span>More Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
