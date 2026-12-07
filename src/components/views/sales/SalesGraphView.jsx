import {
  ArrowUpRight,
  BarChart2,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  LineChart as LineChartIcon,
  Printer,
  Receipt,
  TrendingUp,
  X,
  BarChart3
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import useFirmFilter from '../../../hooks/useFirmFilter';
import { useFirmScopedRecords } from '../../../hooks/useFirmScopedCollection';
import FirmFilter, { FirmFilterStatus } from '../../common/FirmFilter';
import salesStorage from '../../../utils/salesStorage';
import { printReport, tableDocument } from '../../../documents/documentService';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';
import DataPagination from '../../common/DataPagination';

// Date utility functions
function parseDate(raw) {
  if (!raw) return null;
  if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;
  const str = String(raw).trim();
  const cleanStr = str.split(',')[0].trim();

  // YYYY-MM-DD
  if (/^\d{4}[/-]\d{1,2}[/-]\d{1,2}/.test(cleanStr)) {
    const parts = cleanStr.split(/[/-]/);
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return new Date(year, month, day);
  }
  // DD/MM/YYYY or DD-MM-YYYY
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}/.test(cleanStr)) {
    const parts = cleanStr.split(/[/-]/);
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parseInt(parts[2], 10);
    return new Date(year, month, day);
  }
  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function toInputDate(d) {
  if (!d) return '';
  const dateObj = d instanceof Date ? d : new Date(d);
  if (isNaN(dateObj.getTime())) return '';
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toDisplayDate(d) {
  if (!d) return '';
  const dateObj = typeof d === 'string' ? parseDate(d) : d;
  if (!dateObj || isNaN(dateObj.getTime())) return String(d);
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function parseAmount(val, defaultVal = 0) {
  if (val === null || val === undefined) return defaultVal;
  if (typeof val === 'number') return isNaN(val) ? defaultVal : val;
  const str = String(val).replace(/,/g, '').trim();
  const parsed = parseFloat(str);
  return isNaN(parsed) ? defaultVal : parsed;
}

function formatINR(val, options = {}) {
  if (val === null || val === undefined || isNaN(val)) return '₹ 0';
  const num = Number(val);
  const isNegative = num < 0;
  const absVal = Math.abs(num);
  const hasDecimals = absVal % 1 !== 0;
  const formatted = absVal.toLocaleString('en-IN', {
    minimumFractionDigits: options.minimumFractionDigits ?? (hasDecimals ? 2 : 0),
    maximumFractionDigits: options.maximumFractionDigits ?? (hasDecimals ? 2 : 0),
    ...options,
  });
  return isNegative ? `-₹ ${formatted}` : `₹ ${formatted}`;
}

function formatCompactINR(val) {
  if (!val || val === 0) return '₹ 0';
  const num = Number(val);
  const isNeg = num < 0;
  const abs = Math.abs(num);
  let str = `₹ ${abs}`;
  if (abs >= 10000000) str = `₹ ${(abs / 10000000).toFixed(1)}Cr`;
  else if (abs >= 100000) str = `₹ ${(abs / 100000).toFixed(1)}L`;
  else if (abs >= 1000) str = `₹ ${(abs / 1000).toFixed(0)}k`;
  return isNeg ? `-${str}` : str;
}

function getWeekInfo(d) {
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = target.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(target);
  monday.setDate(target.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const startOfYear = new Date(monday.getFullYear(), 0, 1);
  const pastDays = (monday - startOfYear) / 86400000;
  const weekNum = Math.max(1, Math.ceil((pastDays + startOfYear.getDay() + 1) / 7));

  const yr = monday.getFullYear();
  const key = `${yr}-W${String(weekNum).padStart(2, '0')}`;
  const dateLabel = `Week ${weekNum}`;
  const fullDate = `Week ${weekNum} (${toDisplayDate(monday)} - ${toDisplayDate(sunday)})`;

  return { key, dateLabel, fullDate, monday, sunday, weekNum, year: yr };
}

export default function SalesGraphView({
  onNavigateToSale,
  onNavigateToPurchase,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToInvoice,
  onNavigateToRoute,
  onNavigateToSettings,
}) {
  const handleSale = () => {
    if (typeof onNavigateToCreateSale === 'function') {
      onNavigateToCreateSale(null);
    } else if (typeof onNavigateToSale === 'function') {
      onNavigateToSale(null);
    } else if (typeof onNavigateToRoute === 'function') {
      onNavigateToRoute('create-sale');
    }
  };

  const handlePurchase = () => {
    if (typeof onNavigateToCreatePurchase === 'function') {
      onNavigateToCreatePurchase();
    } else if (typeof onNavigateToPurchase === 'function') {
      onNavigateToPurchase();
    } else if (typeof onNavigateToRoute === 'function') {
      onNavigateToRoute('create-purchase');
    }
  };

  const handleSettings = () => {
    if (typeof onNavigateToSettings === 'function') {
      onNavigateToSettings();
    } else if (typeof onNavigateToRoute === 'function') {
      onNavigateToRoute('settings');
    }
  };

  // Real-time sales transactions from storage
  const [activeInvoices, setInvoices] = useState(() => salesStorage.getSaleInvoices());

  // Firm filter (shared by the Sales pages): the active firm (default) uses the rows above; All Firms / another firm
  // loads that scope's invoices from the server, so the graph and KPIs cover exactly the selected firm(s).
  const firmFilter = useFirmFilter('sales');
  const scopedInvoices = useFirmScopedRecords(firmFilter.scope, [salesStorage.KEYS.INVOICES]);
  const invoices = firmFilter.scope ? scopedInvoices.records : activeInvoices;
  const firmOf = (inv) => firmFilter.firmNameById(inv?.businessId) || inv?.firmName || firmFilter.label;

  // Subscribe to storage updates
  useEffect(() => {
    salesStorage.syncFromBackend().then(() => {
      setInvoices(salesStorage.getSaleInvoices());
    }).catch(() => {});

    const reload = () => {
      setInvoices(salesStorage.getSaleInvoices());
    };
    window.addEventListener(salesStorage.EVENT_NAME, reload);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, reload);
      window.removeEventListener('storage', reload);
    };
  }, []);

  // Time Frequency Tab: Daily, Weekly, Monthly, Yearly
  const [activeTab, setActiveTab] = useState('Daily');

  // Chart type: area or bar
  const [chartType, setChartType] = useState('area');
  const chartRef = useRef(null);

  // Metric to display on chart: 'amount' | 'count' | 'split'
  const [chartMetric, setChartMetric] = useState('amount');

  // Bottom table view tab: 'breakdown' | 'transactions'
  const [bottomTab, setBottomTab] = useState('breakdown');

  // Search filter
  const [searchTerm, setSearchTerm] = useState('');

  // Date Filters initialized with current live month
  const [datePreset, setDatePreset] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const now = new Date();
    return toInputDate(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [toDate, setToDate] = useState(() => {
    const now = new Date();
    return toInputDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  });

  // Handle direct input date changes
  const handleFromDateChange = (val) => {
    setFromDate(val);
    setDatePreset('Custom Range');
    if (toDate && val && val > toDate) {
      setToDate(val);
    }
  };

  const handleToDateChange = (val) => {
    setToDate(val);
    setDatePreset('Custom Range');
    if (fromDate && val && val < fromDate) {
      setFromDate(val);
    }
  };

  // Transactions pagination
  const [txPage, setTxPage] = useState(1);
  const [txPageSize, setTxPageSize] = useState(10);

  // UI popover toggles
  const [isDatePresetOpen, setIsDatePresetOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const presetRef = useRef(null);

  useEffect(() => {
    setTxPage(1);
  }, [searchTerm, firmFilter.value, fromDate, toDate]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Close popovers on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (presetRef.current && !presetRef.current.contains(e.target)) {
        setIsDatePresetOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);


  // Handle Dynamic Live Date Presets
  const handlePresetSelect = (preset) => {
    setDatePreset(preset);
    setIsDatePresetOpen(false);

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const currentDate = now.getDate();

    if (preset === 'Today') {
      const today = new Date(currentYear, currentMonth, currentDate);
      setFromDate(toInputDate(today));
      setToDate(toInputDate(today));
    } else if (preset === 'Yesterday') {
      const y = new Date(currentYear, currentMonth, currentDate - 1);
      setFromDate(toInputDate(y));
      setToDate(toInputDate(y));
    } else if (preset === 'This Week') {
      const day = now.getDay() || 7; // Monday = 1, Sunday = 7
      const start = new Date(currentYear, currentMonth, currentDate - day + 1);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      setFromDate(toInputDate(start));
      setToDate(toInputDate(end));
    } else if (preset === 'Last 7 Days') {
      const start = new Date(currentYear, currentMonth, currentDate - 6);
      setFromDate(toInputDate(start));
      setToDate(toInputDate(now));
    } else if (preset === 'This Month') {
      const start = new Date(currentYear, currentMonth, 1);
      const end = new Date(currentYear, currentMonth + 1, 0);
      setFromDate(toInputDate(start));
      setToDate(toInputDate(end));
    } else if (preset === 'Previous Month') {
      const start = new Date(currentYear, currentMonth - 1, 1);
      const end = new Date(currentYear, currentMonth, 0);
      setFromDate(toInputDate(start));
      setToDate(toInputDate(end));
    } else if (preset === 'Last 30 Days') {
      const start = new Date(currentYear, currentMonth, currentDate - 29);
      setFromDate(toInputDate(start));
      setToDate(toInputDate(now));
    } else if (preset === 'This Quarter') {
      const q = Math.floor(currentMonth / 3);
      const start = new Date(currentYear, q * 3, 1);
      const end = new Date(currentYear, (q + 1) * 3, 0);
      setFromDate(toInputDate(start));
      setToDate(toInputDate(end));
    } else if (preset === 'Previous Quarter') {
      const prevQ = Math.floor(currentMonth / 3) - 1;
      const qYear = prevQ < 0 ? currentYear - 1 : currentYear;
      const normalizedQ = (prevQ + 4) % 4;
      const start = new Date(qYear, normalizedQ * 3, 1);
      const end = new Date(qYear, (normalizedQ + 1) * 3, 0);
      setFromDate(toInputDate(start));
      setToDate(toInputDate(end));
    } else if (preset === 'This Financial Year') {
      const fyStartYear = currentMonth >= 3 ? currentYear : currentYear - 1;
      const start = new Date(fyStartYear, 3, 1);
      const end = new Date(fyStartYear + 1, 2, 31);
      setFromDate(toInputDate(start));
      setToDate(toInputDate(end));
    } else if (preset === 'Previous Financial Year') {
      const fyStartYear = (currentMonth >= 3 ? currentYear : currentYear - 1) - 1;
      const start = new Date(fyStartYear, 3, 1);
      const end = new Date(fyStartYear + 1, 2, 31);
      setFromDate(toInputDate(start));
      setToDate(toInputDate(end));
    } else if (preset === 'This Year') {
      const start = new Date(currentYear, 0, 1);
      const end = new Date(currentYear, 11, 31);
      setFromDate(toInputDate(start));
      setToDate(toInputDate(end));
    } else if (preset === 'All Time') {
      let earliest = new Date(currentYear - 2, 0, 1);
      invoices.forEach((inv) => {
        const d = parseDate(inv.date);
        if (d && d < earliest) earliest = d;
      });
      const end = new Date(currentYear, 11, 31);
      setFromDate(toInputDate(earliest));
      setToDate(toInputDate(end));
    }
    showToast(`Date filter updated to ${preset}`);
  };

  // Filtered invoices matching date range, firm, and search query
  const filteredInvoices = useMemo(() => {
    let start = parseDate(fromDate);
    let end = parseDate(toDate);

    // Normalize in case start > end
    if (start && end && start > end) {
      const temp = start;
      start = end;
      end = temp;
    }

    if (start) start.setHours(0, 0, 0, 0);
    if (end) end.setHours(23, 59, 59, 999);

    const seenKeys = new Set();

    return invoices.filter((inv) => {
      // Deduplicate to avoid double-counting payments or invoices
      const recordKey = inv.id ? `id_${inv.id}` : (inv.docNo || inv.invoiceNo ? `doc_${inv.docNo || inv.invoiceNo}` : null);
      if (recordKey) {
        if (seenKeys.has(recordKey)) return false;
        seenKeys.add(recordKey);
      }

      // Date filter
      const d = parseDate(inv.date);
      if (d) {
        if (start && d < start) return false;
        if (end && d > end) return false;
      }

      // Search term filter
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const partyMatch = (inv.party || inv.partyName || '').toLowerCase().includes(q);
        const docMatch = (inv.docNo || inv.invoiceNo || '').toLowerCase().includes(q);
        const paymentMatch = (inv.paymentType || inv.paymentMode || '').toLowerCase().includes(q);
        const firmMatch = firmOf(inv).toLowerCase().includes(q);
        if (!partyMatch && !docMatch && !paymentMatch && !firmMatch) return false;
      }

      return true;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, fromDate, toDate, searchTerm]);

  // Paginated invoices for transactions table
  const paginatedInvoices = useMemo(() => {
    if (txPageSize === 'all') return filteredInvoices;
    const size = Number(txPageSize);
    const start = (txPage - 1) * size;
    return filteredInvoices.slice(start, start + size);
  }, [filteredInvoices, txPage, txPageSize]);

  // Aggregate KPI metrics from filtered invoices
  const metrics = useMemo(() => {
    let totalSales = 0;
    let totalReceived = 0;

    filteredInvoices.forEach((inv) => {
      const amt = parseAmount(inv.total ?? inv.totalAmount ?? inv.amount ?? 0);
      const rec = parseAmount(
        inv.received !== undefined && inv.received !== null
          ? inv.received
          : inv.receivedAmount !== undefined && inv.receivedAmount !== null
          ? inv.receivedAmount
          : inv.status === 'Paid'
          ? amt
          : 0
      );

      totalSales += amt;
      totalReceived += rec;
    });

    totalSales = Math.round(totalSales * 100) / 100;
    totalReceived = Math.round(totalReceived * 100) / 100;
    // Strictly: Balance Due = Total Sales - Amount Received
    const totalBalance = Math.round((totalSales - totalReceived) * 100) / 100;
    const count = filteredInvoices.length;
    const avgInvoice = count > 0 ? Math.round(totalSales / count) : 0;
    const collectionPercent = totalSales > 0 ? Math.min(100, Math.max(0, Math.round((totalReceived / totalSales) * 100))) : 0;

    return {
      totalSales,
      totalReceived,
      totalBalance,
      count,
      avgInvoice,
      collectionPercent,
    };
  }, [filteredInvoices]);

  // Generate chart data based on active frequency tab
  const chartData = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const rawStart = parseDate(fromDate) || new Date(now.getFullYear(), now.getMonth(), 1);
    const rawEnd = parseDate(toDate) || new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const safeStart = new Date(Math.min(rawStart.getTime(), rawEnd.getTime()));
    const safeEnd = new Date(Math.max(rawStart.getTime(), rawEnd.getTime()));

    if (activeTab === 'Daily') {
      const map = new Map();
      const dayDiff = Math.round((safeEnd.getTime() - safeStart.getTime()) / 86400000);

      // Pre-populate continuous timeline for ranges up to 92 days
      if (dayDiff >= 0 && dayDiff <= 92) {
        const cur = new Date(safeStart);
        while (cur <= safeEnd) {
          const key = toInputDate(cur);
          const dayLabel = `${cur.getDate()} ${cur.toLocaleString('en-US', { month: 'short' })}`;
          map.set(key, {
            key,
            date: dayLabel,
            fullDate: toDisplayDate(cur),
            sortKey: key,
            value: 0,
            received: 0,
            balance: 0,
            count: 0,
          });
          cur.setDate(cur.getDate() + 1);
        }
      }

      // Aggregate invoices
      filteredInvoices.forEach((inv) => {
        const d = parseDate(inv.date);
        if (!d) return;
        const key = toInputDate(d);
        const dayLabel = `${d.getDate()} ${d.toLocaleString('en-US', { month: 'short' })}`;
        const item = map.get(key) || {
          key,
          date: dayLabel,
          fullDate: toDisplayDate(d),
          sortKey: key,
          value: 0,
          received: 0,
          balance: 0,
          count: 0,
        };

        const amt = parseAmount(inv.total ?? inv.totalAmount ?? inv.amount ?? 0);
        const rec = parseAmount(
          inv.received !== undefined && inv.received !== null
            ? inv.received
            : inv.receivedAmount !== undefined && inv.receivedAmount !== null
            ? inv.receivedAmount
            : inv.status === 'Paid'
            ? amt
            : 0
        );

        item.value += amt;
        item.received += rec;
        item.balance = Math.round((item.value - item.received) * 100) / 100;
        item.count += 1;
        map.set(key, item);
      });

      const list = Array.from(map.values())
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((item) => ({
          ...item,
          value: Math.round(item.value * 100) / 100,
          received: Math.round(item.received * 100) / 100,
          balance: Math.round(item.balance * 100) / 100,
          actual: Math.round(item.value * 100) / 100,
        }));

      if (list.length === 0) {
        const todayLabel = `${today.getDate()} ${today.toLocaleString('en-US', { month: 'short' })}`;
        return [
          { key: toInputDate(today), date: todayLabel, fullDate: toDisplayDate(today), value: 0, actual: 0, received: 0, balance: 0, count: 0 },
        ];
      }
      return list;
    } else if (activeTab === 'Weekly') {
      const map = new Map();
      const startWeekInfo = getWeekInfo(safeStart);

      // Pre-populate weeks in range
      const curMonday = new Date(startWeekInfo.monday);
      let weekIters = 0;
      while (curMonday <= safeEnd && weekIters < 104) {
        const info = getWeekInfo(curMonday);
        map.set(info.key, {
          key: info.key,
          date: info.dateLabel,
          fullDate: info.fullDate,
          sortTime: info.monday.getTime(),
          weekNum: info.weekNum,
          year: info.year,
          value: 0,
          received: 0,
          balance: 0,
          count: 0,
        });
        curMonday.setDate(curMonday.getDate() + 7);
        weekIters++;
      }

      filteredInvoices.forEach((inv) => {
        const d = parseDate(inv.date);
        if (!d) return;
        const info = getWeekInfo(d);
        const item = map.get(info.key) || {
          key: info.key,
          date: info.dateLabel,
          fullDate: info.fullDate,
          sortTime: info.monday.getTime(),
          weekNum: info.weekNum,
          year: info.year,
          value: 0,
          received: 0,
          balance: 0,
          count: 0,
        };

        const amt = parseAmount(inv.total ?? inv.totalAmount ?? inv.amount ?? 0);
        const rec = parseAmount(
          inv.received !== undefined && inv.received !== null
            ? inv.received
            : inv.receivedAmount !== undefined && inv.receivedAmount !== null
            ? inv.receivedAmount
            : inv.status === 'Paid'
            ? amt
            : 0
        );

        item.value += amt;
        item.received += rec;
        item.balance = Math.round((item.value - item.received) * 100) / 100;
        item.count += 1;
        map.set(info.key, item);
      });

      return Array.from(map.values())
        .sort((a, b) => a.sortTime - b.sortTime)
        .map((item) => ({
          ...item,
          value: Math.round(item.value * 100) / 100,
          received: Math.round(item.received * 100) / 100,
          balance: Math.round(item.balance * 100) / 100,
          actual: Math.round(item.value * 100) / 100,
        }));
    } else if (activeTab === 'Monthly') {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const map = new Map();

      const startYr = safeStart.getFullYear();
      const startMo = safeStart.getMonth();
      const endYr = safeEnd.getFullYear();
      const endMo = safeEnd.getMonth();
      const monthSpan = (endYr - startYr) * 12 + (endMo - startMo);

      // Pre-populate months in date range
      if (monthSpan >= 0 && monthSpan <= 48) {
        const cur = new Date(startYr, startMo, 1);
        let mIters = 0;
        while ((cur <= safeEnd || (cur.getFullYear() === endYr && cur.getMonth() <= endMo)) && mIters < 48) {
          const y = cur.getFullYear();
          const mIdx = cur.getMonth();
          const mName = months[mIdx];
          const key = `${y}-${String(mIdx + 1).padStart(2, '0')}`;
          map.set(key, {
            key,
            date: monthSpan > 12 ? `${mName} ${y}` : mName,
            fullDate: `${mName} ${y}`,
            monthIndex: mIdx,
            year: y,
            sortKey: key,
            value: 0,
            received: 0,
            balance: 0,
            count: 0,
          });
          cur.setMonth(cur.getMonth() + 1);
          mIters++;
        }
      } else {
        months.forEach((mName, mIdx) => {
          const y = safeStart.getFullYear();
          const key = `${y}-${String(mIdx + 1).padStart(2, '0')}`;
          map.set(key, {
            key,
            date: mName,
            fullDate: `${mName} ${y}`,
            monthIndex: mIdx,
            year: y,
            sortKey: key,
            value: 0,
            received: 0,
            balance: 0,
            count: 0,
          });
        });
      }

      filteredInvoices.forEach((inv) => {
        const d = parseDate(inv.date);
        if (!d) return;
        const y = d.getFullYear();
        const mIdx = d.getMonth();
        const mName = months[mIdx];
        const key = `${y}-${String(mIdx + 1).padStart(2, '0')}`;

        const item = map.get(key) || {
          key,
          date: `${mName} ${y}`,
          fullDate: `${mName} ${y}`,
          monthIndex: mIdx,
          year: y,
          sortKey: key,
          value: 0,
          received: 0,
          balance: 0,
          count: 0,
        };

        const amt = parseAmount(inv.total ?? inv.totalAmount ?? inv.amount ?? 0);
        const rec = parseAmount(
          inv.received !== undefined && inv.received !== null
            ? inv.received
            : inv.receivedAmount !== undefined && inv.receivedAmount !== null
            ? inv.receivedAmount
            : inv.status === 'Paid'
            ? amt
            : 0
        );

        item.value += amt;
        item.received += rec;
        item.balance = Math.round((item.value - item.received) * 100) / 100;
        item.count += 1;
        map.set(key, item);
      });

      return Array.from(map.values())
        .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
        .map((item) => ({
          ...item,
          value: Math.round(item.value * 100) / 100,
          received: Math.round(item.received * 100) / 100,
          balance: Math.round(item.balance * 100) / 100,
          actual: Math.round(item.value * 100) / 100,
        }));
    } else {
      // Yearly
      const map = new Map();
      const curYr = now.getFullYear();
      const startYr = safeStart.getFullYear();
      const endYr = safeEnd.getFullYear();

      const minYr = Math.min(startYr, curYr - 2);
      const maxYr = Math.max(endYr, curYr + 1);

      for (let y = minYr; y <= maxYr; y++) {
        const yStr = String(y);
        map.set(yStr, {
          key: yStr,
          date: yStr,
          fullDate: `Year ${yStr}`,
          yearNum: y,
          value: 0,
          received: 0,
          balance: 0,
          count: 0,
        });
      }

      filteredInvoices.forEach((inv) => {
        const d = parseDate(inv.date);
        if (!d) return;
        const yStr = String(d.getFullYear());
        const item = map.get(yStr) || {
          key: yStr,
          date: yStr,
          fullDate: `Year ${yStr}`,
          yearNum: d.getFullYear(),
          value: 0,
          received: 0,
          balance: 0,
          count: 0,
        };

        const amt = parseAmount(inv.total ?? inv.totalAmount ?? inv.amount ?? 0);
        const rec = parseAmount(
          inv.received !== undefined && inv.received !== null
            ? inv.received
            : inv.receivedAmount !== undefined && inv.receivedAmount !== null
            ? inv.receivedAmount
            : inv.status === 'Paid'
            ? amt
            : 0
        );

        item.value += amt;
        item.received += rec;
        item.balance = Math.round((item.value - item.received) * 100) / 100;
        item.count += 1;
        map.set(yStr, item);
      });

      return Array.from(map.values())
        .sort((a, b) => a.yearNum - b.yearNum)
        .map((item) => ({
          ...item,
          value: Math.round(item.value * 100) / 100,
          received: Math.round(item.received * 100) / 100,
          balance: Math.round(item.balance * 100) / 100,
          actual: Math.round(item.value * 100) / 100,
        }));
    }
  }, [activeTab, fromDate, toDate, filteredInvoices]);

  // Derive rows displayed in the Period Breakdown table
  const displayRows = useMemo(() => {
    if (!chartData || chartData.length === 0) return [];
    if (activeTab === 'Daily') {
      return chartData.filter((d) => (d.count || 0) > 0);
    }
    return chartData;
  }, [chartData, activeTab]);

  // Recalculate summary totals directly from displayed table rows
  const summaryTotals = useMemo(() => {
    let count = 0;
    let totalSales = 0;
    let totalReceived = 0;

    displayRows.forEach((row) => {
      count += row.count || 0;
      totalSales += row.value || 0;
      totalReceived += row.received || 0;
    });

    totalSales = Math.round(totalSales * 100) / 100;
    totalReceived = Math.round(totalReceived * 100) / 100;
    // Strictly: Balance Due = Total Sales - Amount Received
    const totalBalance = Math.round((totalSales - totalReceived) * 100) / 100;

    return {
      entriesCount: displayRows.length,
      count,
      totalSales,
      totalReceived,
      totalBalance,
    };
  }, [displayRows]);

  // Determine peak sales period
  const peakPeriod = useMemo(() => {
    if (!chartData || chartData.length === 0) return null;
    let peak = chartData[0];
    chartData.forEach((item) => {
      if ((item.value || 0) > (peak.value || 0)) {
        peak = item;
      }
    });
    return peak && peak.value > 0 ? peak : null;
  }, [chartData]);

  // Compute dynamic Y-axis maximum
  const maxYAxis = useMemo(() => {
    let max = 0;
    chartData.forEach((d) => {
      const v =
        chartMetric === 'count'
          ? d.count
          : chartMetric === 'split'
          ? Math.max(d.received, Math.max(0, d.balance))
          : Math.max(d.actual || 0, d.value || 0);
      if (v > max) max = v;
    });
    if (max === 0) return chartMetric === 'count' ? 10 : 10000;
    return Math.ceil(max * 1.25);
  }, [chartData, chartMetric]);

  // Export Sales Graph Report to CSV
  const handleExportCSV = () => {
    const rows = [
      ['TAXZILLA BILLING - SALES GRAPH & PERFORMANCE REPORT'],
      [`Period: ${datePreset} (${toDisplayDate(fromDate)} to ${toDisplayDate(toDate)}) | Firm: ${firmFilter.label}`],
      [`Generated On: ${new Date().toLocaleString()}`],
      [],
      ['--- SUMMARY KPI METRICS ---'],
      ['Total Sales (INR)', summaryTotals.totalSales],
      ['Total Invoices', summaryTotals.count],
      ['Total Received (INR)', summaryTotals.totalReceived],
      ['Total Balance Due (INR)', summaryTotals.totalBalance],
      ['Average Invoice Value (INR)', metrics.avgInvoice],
      ['Collection Rate (%)', `${metrics.collectionPercent}%`],
      [],
      ['--- PERIOD BREAKDOWN ---'],
      ['Period', 'Invoices Count', 'Sales Amount (INR)', 'Received (INR)', 'Balance (INR)', '% of Total'],
      ...displayRows.map((d) => [
        d.fullDate || d.date,
        d.count,
        d.value,
        d.received,
        d.balance,
        summaryTotals.totalSales > 0 ? `${((d.value / summaryTotals.totalSales) * 100).toFixed(1)}%` : '0%',
      ]),
      [
        `Total (${summaryTotals.entriesCount} entries)`,
        summaryTotals.count,
        summaryTotals.totalSales,
        summaryTotals.totalReceived,
        summaryTotals.totalBalance,
        summaryTotals.totalSales > 0 ? '100%' : '0%',
      ],
      [],
      ['--- DETAILED INVOICE TRANSACTIONS ---'],
      ['Date', 'Invoice No', 'Party Name', 'Firm', 'Payment Mode', 'Total (INR)', 'Received (INR)', 'Balance (INR)', 'Status'],
      ...filteredInvoices.map((inv) => {
        const amt = parseAmount(inv.total ?? inv.totalAmount ?? inv.amount ?? 0);
        const rec = parseAmount(
          inv.received !== undefined && inv.received !== null
            ? inv.received
            : inv.receivedAmount !== undefined && inv.receivedAmount !== null
            ? inv.receivedAmount
            : inv.status === 'Paid'
            ? amt
            : 0
        );
        const bal = amt - rec;
        return [
          inv.date,
          inv.docNo || inv.invoiceNo || inv.id,
          inv.party || inv.partyName || 'Cash Sale',
          firmOf(inv),
          inv.paymentType || inv.paymentMode || 'Cash',
          amt,
          rec,
          bal,
          inv.status || (bal === 0 ? 'Paid' : rec > 0 ? 'Partial' : 'Unpaid'),
        ];
      }),
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      rows
        .map((e) =>
          e
            .map((cell) => {
              const str = String(cell ?? '');
              return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str;
            })
            .join(',')
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Sales_Graph_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Sales Graph Report to CSV successfully!');
  };

  // Print the chart with its period breakdown
  const handlePrint = () => {
    const money = (v) => ({ text: Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), align: 'right' });
    const count = (v) => ({ text: String(v ?? 0), align: 'right' });
    const share = (v) => ({ text: summaryTotals.totalSales > 0 ? `${((v / summaryTotals.totalSales) * 100).toFixed(1)}%` : '0%', align: 'right' });
    printReport(tableDocument({
      title: 'Sales Graph Report',
      documentKey: 'sales_report',
      filters: [['Period', `${datePreset} (${toDisplayDate(fromDate)} – ${toDisplayDate(toDate)})`], ['Firm', firmFilter.label]],
      summary: [
        { label: 'Total Sales', value: `₹ ${money(summaryTotals.totalSales).text}` },
        { label: 'Received', value: `₹ ${money(summaryTotals.totalReceived).text}` },
        { label: 'Balance Due', value: `₹ ${money(summaryTotals.totalBalance).text}` },
        { label: 'Invoices', value: String(summaryTotals.count) },
      ],
      figureSvg: chartRef.current?.querySelector('svg.recharts-surface')?.outerHTML || '',
      heading: 'Period Breakdown',
      columns: ['Period', { label: 'Invoices', align: 'right' }, { label: 'Sales (₹)', align: 'right' }, { label: 'Received (₹)', align: 'right' }, { label: 'Balance (₹)', align: 'right' }, { label: '% of Total', align: 'right' }],
      rows: displayRows.map((d) => [d.fullDate || d.date, count(d.count), money(d.value), money(d.received), money(d.balance), share(d.value)]),
      footRows: [['Total', count(summaryTotals.count), money(summaryTotals.totalSales), money(summaryTotals.totalReceived), money(summaryTotals.totalBalance), '']],
      emptyMessage: 'No sales in this period.',
    })).catch((err) => showToast(`The report could not be printed: ${err?.message || 'unknown error'}`));
  };

  const tabs = ['Daily', 'Weekly', 'Monthly', 'Yearly'];
  const presetOptions = [
    'Today',
    'Yesterday',
    'This Week',
    'Last 7 Days',
    'This Month',
    'Previous Month',
    'Last 30 Days',
    'This Quarter',
    'Previous Quarter',
    'This Financial Year',
    'Previous Financial Year',
    'This Year',
    'All Time',
    'Custom Range',
  ];

  return (
    <div className="flex-1 bg-slate-50/60 font-sans flex flex-col min-h-full overflow-y-auto print:bg-white">
      {/* 1. Header Top Navbar with Search & Navigation */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => setSearchTerm(e.target.value)}
        searchPlaceholder="Search in Sales Graph (Party, Invoice #, Payment Mode)..."
        onNavigateToSale={handleSale}
        onNavigateToPurchase={handlePurchase}
        onNavigateToSettings={handleSettings}
      />

      <div className="max-w-[1920px] w-full mx-auto flex-1 flex flex-col">
        <div className="px-3 sm:px-6 pt-3 shrink-0 print:hidden">
          <PageSectionHeader
            icon={BarChart3}
            title="Sales Graph"
            description="Visualise sales over time by party, invoice and payment mode."
          />
        </div>

        {/* 2. Secondary Filter Bar: From Date, To Date, Presets, Firm, Actions */}
        <div className="bg-white border-b border-slate-200/90 px-3 sm:px-6 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3 shrink-0 print:border-none">
          <div className="flex flex-wrap items-center gap-3">
            {/* Quick Date Presets Dropdown */}
            <div className="relative" ref={presetRef}>
              <button
                type="button"
                onClick={() => setIsDatePresetOpen(!isDatePresetOpen)}
                className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold text-xs px-3 py-1.5 rounded-lg border border-slate-200 transition cursor-pointer shadow-2xs"
              >
                <Calendar className="w-3.5 h-3.5 text-sky-600" />
                <span>{datePreset}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {isDatePresetOpen && (
                <div className="absolute left-0 top-full mt-1.5 z-50 w-52 bg-white border border-slate-200 rounded-xl shadow-xl py-1 text-xs animate-in fade-in zoom-in-95 duration-100 max-h-80 overflow-y-auto">
                  <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    Select Period
                  </div>
                  {presetOptions.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handlePresetSelect(opt)}
                      className={`w-full flex items-center justify-between px-3 py-2 text-left transition cursor-pointer hover:bg-sky-50/60 ${
                        datePreset === opt ? 'font-bold text-sky-600 bg-sky-50/40' : 'text-slate-700'
                      }`}
                    >
                      <span>{opt}</span>
                      {datePreset === opt && <Check className="w-3.5 h-3.5 text-sky-600" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Quick 1-Click "Today" Button */}
            <button
              type="button"
              onClick={() => handlePresetSelect('Today')}
              className={`text-xs px-2.5 py-1.5 rounded-lg border transition font-semibold cursor-pointer shadow-2xs ${
                datePreset === 'Today'
                  ? 'bg-sky-600 text-white border-sky-600 shadow-sky-100 font-bold'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
              title="Filter by Today's Date"
            >
              Today
            </button>

            {/* From / To Date Inputs */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 bg-white">
              <span className="font-normal text-slate-500">From</span>
              <div className="relative flex items-center border border-slate-300 rounded-lg px-2.5 py-1 text-slate-700 bg-white hover:border-sky-400 focus-within:border-sky-500 transition">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => handleFromDateChange(e.target.value)}
                  className="outline-none text-xs text-slate-800 bg-transparent font-medium cursor-pointer"
                />
              </div>

              <span className="font-normal text-slate-500 ml-0.5">To</span>
              <div className="relative flex items-center border border-slate-300 rounded-lg px-2.5 py-1 text-slate-700 bg-white hover:border-sky-400 focus-within:border-sky-500 transition">
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => handleToDateChange(e.target.value)}
                  className="outline-none text-xs text-slate-800 bg-transparent font-medium cursor-pointer"
                />
              </div>
            </div>

            {/* Firm Filter Selector (searchable; shared by the Sales pages) */}
            <FirmFilterStatus loading={firmFilter.scope ? scopedInvoices.loading : false} error={firmFilter.scope ? scopedInvoices.error : null} />
          </div>

          {/* Action Buttons: Export to CSV, Print, Refresh */}
          <div className="flex items-center gap-2">
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 transition"
                title="Clear search filter"
              >
                <X className="w-3 h-3" />
                <span>Clear Search</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 transition cursor-pointer shadow-2xs bg-white"
              title="Export Sales Graph Report to CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Export Excel</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 transition cursor-pointer shadow-2xs bg-white"
              title="Print Sales Graph Report"
            >
              <Printer className="w-3.5 h-3.5 text-sky-600" />
              <span className="hidden sm:inline">Print</span>
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-4 md:p-6 space-y-4 sm:space-y-6">
        {/* 3. Executive KPI Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Metric 1: Total Sales */}
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs hover:shadow-xs transition">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Total Sales</span>
              <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 tracking-tight">
              {formatINR(summaryTotals.totalSales)}
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1 font-medium">
              <span className="text-sky-600 font-bold">{summaryTotals.count}</span> Invoices in selected period
            </div>
          </div>

          {/* Metric 2: Amount Collected */}
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs hover:shadow-xs transition">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Amount Received</span>
              <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CreditCard className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-bold text-emerald-600 tracking-tight">
              {formatINR(summaryTotals.totalReceived)}
            </p>
            <div className="mt-1 flex items-center gap-2">
              <div className="flex-1 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500"
                  style={{ width: `${metrics.collectionPercent}%` }}
                />
              </div>
              <span className="text-[11px] font-bold text-emerald-700">{metrics.collectionPercent}%</span>
            </div>
          </div>

          {/* Metric 3: Balance Due */}
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs hover:shadow-xs transition">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">
                {summaryTotals.totalBalance < 0 ? 'Customer Credit' : 'Balance Pending'}
              </span>
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                  summaryTotals.totalBalance < 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                }`}
              >
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <p
              className={`text-2xl font-bold tracking-tight ${
                summaryTotals.totalBalance < 0 ? 'text-emerald-600' : 'text-amber-600'
              }`}
            >
              {formatINR(summaryTotals.totalBalance)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 font-medium">
              {summaryTotals.totalBalance < 0
                ? 'Advance payment / customer credit'
                : summaryTotals.totalBalance === 0
                ? 'All accounts fully settled'
                : `Receivable across ${
                    filteredInvoices.filter((i) => {
                      const a = parseAmount(i.total ?? i.totalAmount ?? i.amount ?? 0);
                      const r = parseAmount(i.received ?? (i.status === 'Paid' ? a : 0));
                      return a - r > 0;
                    }).length
                  } pending bills`}
            </p>
          </div>

          {/* Metric 4: Peak Sales Day */}
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs hover:shadow-xs transition">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Peak Period</span>
              <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 tracking-tight truncate">
              {peakPeriod ? formatINR(peakPeriod.value) : '₹ 0'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 font-medium truncate">
              {peakPeriod ? peakPeriod.date : 'No sales recorded'}
            </p>
          </div>
        </div>

        {/* 4. Main Chart Card & Controls */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 flex flex-col">
          {/* Header Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">Sales Graph</h2>
                <span className="text-xs bg-sky-50 text-sky-700 font-semibold px-2.5 py-0.5 rounded-full border border-sky-100">
                  {activeTab} Trend
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Visualizing revenue trend across {datePreset.toLowerCase()} ({toDisplayDate(fromDate)} – {toDisplayDate(toDate)})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {/* Metric View Selector */}
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium text-slate-600">
                <button
                  type="button"
                  onClick={() => setChartMetric('amount')}
                  className={`px-3 py-1 rounded-md transition cursor-pointer ${
                    chartMetric === 'amount' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'hover:text-slate-900'
                  }`}
                >
                  Sales (₹)
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('count')}
                  className={`px-3 py-1 rounded-md transition cursor-pointer ${
                    chartMetric === 'count' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'hover:text-slate-900'
                  }`}
                >
                  Invoices
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('split')}
                  className={`px-3 py-1 rounded-md transition cursor-pointer ${
                    chartMetric === 'split' ? 'bg-white text-slate-900 font-bold shadow-2xs' : 'hover:text-slate-900'
                  }`}
                >
                  Received vs Due
                </button>
              </div>

              {/* Chart Type Toggle: Area vs Bar */}
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-semibold text-slate-600">
                <button
                  type="button"
                  onClick={() => setChartType('area')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition cursor-pointer ${
                    chartType === 'area' ? 'bg-white text-sky-600 font-bold shadow-2xs' : 'hover:text-slate-900'
                  }`}
                  title="Curved Area Chart"
                >
                  <LineChartIcon className="w-3.5 h-3.5" />
                  <span>Area</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartType('bar')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition cursor-pointer ${
                    chartType === 'bar' ? 'bg-white text-sky-600 font-bold shadow-2xs' : 'hover:text-slate-900'
                  }`}
                  title="Bar Columns Chart"
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  <span>Bar</span>
                </button>
              </div>

              {/* Daily | Weekly | Monthly | Yearly Tabs */}
              <div className="flex items-center gap-2 border-l border-slate-200 pl-4 text-xs font-semibold">
                {tabs.map((tab) => {
                  const isActive = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`relative px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                        isActive
                          ? 'bg-sky-50 text-[#0284c7] font-bold border border-sky-200/80 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* High-Fidelity Responsive Chart */}
          <div ref={chartRef} className="w-full h-[400px] pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'area' ? (
                <AreaChart data={chartData} margin={{ top: 20, right: 30, left: 10, bottom: 45 }}>
                  <defs>
                    <linearGradient id="salesViewCurveGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0284c7" stopOpacity={0.35} />
                      <stop offset="60%" stopColor="#38bdf8" stopOpacity={0.08} />
                      <stop offset="100%" stopColor="#ffffff" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="receivedCurveGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#ffffff" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="balanceCurveGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#ffffff" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" vertical={true} horizontal={true} stroke="#f1f5f9" />

                  <XAxis
                    dataKey="date"
                    axisLine={{ stroke: '#cbd5e1', strokeWidth: 1 }}
                    tickLine={true}
                    interval={activeTab === 'Daily' ? (chartData.length > 20 ? 2 : 0) : 0}
                    tick={({ x, y, payload }) => (
                      <g transform={`translate(${x},${y})`}>
                        <text
                          x={0}
                          y={0}
                          dy={14}
                          textAnchor="end"
                          fill="#64748b"
                          fontSize={10}
                          fontWeight={500}
                          transform={chartData.length > 12 ? 'rotate(-40)' : 'rotate(0)'}
                        >
                          {payload.value}
                        </text>
                      </g>
                    )}
                  />

                  <YAxis
                    domain={[0, maxYAxis]}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    tickFormatter={(val) => (chartMetric === 'count' ? `${val} inv` : formatCompactINR(val))}
                    dx={-6}
                  />

                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload;
                        return (
                          <div className="bg-slate-900/95 backdrop-blur-md text-white p-3 rounded-xl shadow-2xl text-xs border border-slate-700 min-w-[190px] space-y-1.5">
                            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                              <span className="text-slate-300 font-bold">{d.fullDate || d.date}</span>
                              <span className="text-[10px] bg-sky-500/20 text-sky-300 font-bold px-2 py-0.5 rounded-full border border-sky-400/30">
                                {d.count || 0} Invoices
                              </span>
                            </div>
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-slate-400 font-medium">Total Sales:</span>
                              <span className="text-sky-400 font-bold font-mono">
                                {formatINR(d.value)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>Received:</span>
                              <span className="text-emerald-400 font-mono">
                                {formatINR(d.received)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>{d.balance < 0 ? 'Credit / Adv:' : 'Balance:'}</span>
                              <span className={`${d.balance < 0 ? 'text-emerald-400' : 'text-amber-400'} font-mono`}>
                                {formatINR(d.balance)}
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />

                  {chartMetric === 'split' ? (
                    <>
                      <Area
                        type="monotone"
                        dataKey="received"
                        name="Received"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        fill="url(#receivedCurveGradient)"
                      />
                      <Area
                        type="monotone"
                        dataKey="balance"
                        name="Balance"
                        stroke="#f59e0b"
                        strokeWidth={2}
                        fill="url(#balanceCurveGradient)"
                      />
                      <Legend />
                    </>
                  ) : (
                    <>
                      <Area
                        type="monotone"
                        dataKey="actual"
                        name={chartMetric === 'count' ? 'Invoices' : 'Actual Sales'}
                        stroke="#0284c7"
                        strokeWidth={2.5}
                        fill="url(#salesViewCurveGradient)"
                        activeDot={{
                          r: 6,
                          fill: '#0284c7',
                          stroke: '#ffffff',
                          strokeWidth: 2,
                        }}
                        dot={{
                          r: 3,
                          fill: '#0284c7',
                          stroke: '#ffffff',
                          strokeWidth: 1.5,
                        }}
                      />
                    </>
                  )}
                </AreaChart>
              ) : (
                <BarChart data={chartData} margin={{ top: 20, right: 30, left: 10, bottom: 45 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} horizontal={true} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="date"
                    axisLine={{ stroke: '#cbd5e1', strokeWidth: 1 }}
                    tickLine={true}
                    interval={activeTab === 'Daily' ? (chartData.length > 20 ? 2 : 0) : 0}
                    tick={({ x, y, payload }) => (
                      <g transform={`translate(${x},${y})`}>
                        <text
                          x={0}
                          y={0}
                          dy={14}
                          textAnchor="end"
                          fill="#64748b"
                          fontSize={10}
                          fontWeight={500}
                          transform={chartData.length > 12 ? 'rotate(-40)' : 'rotate(0)'}
                        >
                          {payload.value}
                        </text>
                      </g>
                    )}
                  />
                  <YAxis
                    domain={[0, maxYAxis]}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    tickFormatter={(val) => (chartMetric === 'count' ? `${val} inv` : formatCompactINR(val))}
                    dx={-6}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload;
                        return (
                          <div className="bg-slate-900/95 backdrop-blur-md text-white p-3 rounded-xl shadow-2xl text-xs border border-slate-700 min-w-[190px] space-y-1.5">
                            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                              <span className="text-slate-300 font-bold">{d.fullDate || d.date}</span>
                              <span className="text-[10px] bg-sky-500/20 text-sky-300 font-bold px-2 py-0.5 rounded-full border border-sky-400/30">
                                {d.count || 0} Invoices
                              </span>
                            </div>
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-slate-400 font-medium">Total Sales:</span>
                              <span className="text-sky-400 font-bold font-mono">
                                {formatINR(d.value)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>Received:</span>
                              <span className="text-emerald-400 font-mono">
                                {formatINR(d.received)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>{d.balance < 0 ? 'Credit / Adv:' : 'Balance:'}</span>
                              <span className={`${d.balance < 0 ? 'text-emerald-400' : 'text-amber-400'} font-mono`}>
                                {formatINR(d.balance)}
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  {chartMetric === 'split' ? (
                    <>
                      <Bar dataKey="received" name="Received" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="balance" name="Balance" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      <Legend />
                    </>
                  ) : (
                    <>
                      <Bar
                        dataKey="actual"
                        name={chartMetric === 'count' ? 'Invoices' : 'Actual Sales'}
                        fill="#0284c7"
                        radius={[4, 4, 0, 0]}
                      />
                    </>
                  )}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Detailed Breakdown & Invoices Table Section */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          {/* Sub Header Navigation Tabs */}
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3 bg-slate-50/50">
            <div className="flex items-center gap-4 text-xs font-bold">
              <button
                type="button"
                onClick={() => setBottomTab('breakdown')}
                className={`py-1 px-3 rounded-lg transition cursor-pointer ${
                  bottomTab === 'breakdown'
                    ? 'bg-white text-sky-700 shadow-2xs border border-slate-200 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Period Breakdown ({chartData.filter((d) => d.count > 0).length} Active)
              </button>

              <button
                type="button"
                onClick={() => setBottomTab('transactions')}
                className={`py-1 px-3 rounded-lg transition cursor-pointer ${
                  bottomTab === 'transactions'
                    ? 'bg-white text-sky-700 shadow-2xs border border-slate-200 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Invoices Included ({filteredInvoices.length})
              </button>
            </div>

            <div className="text-xs text-slate-500 font-medium">
              Showing filtered records for <span className="font-bold text-slate-800">{firmFilter.label}</span>
            </div>
          </div>

          {/* Tab 1: Period Breakdown Table */}
          {bottomTab === 'breakdown' && (
            <div className="overflow-x-auto min-w-0">
              <table className="w-full text-left text-xs font-sans min-w-[700px]">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider border-b border-slate-200 font-bold">
                  <tr>
                    <th className="py-3 px-6">Period / Date</th>
                    <th className="py-3 px-4 text-center">Invoices</th>
                    <th className="py-3 px-4 text-right">Total Sales</th>
                    <th className="py-3 px-4 text-right">Amount Received</th>
                    <th className="py-3 px-4 text-right">Balance Due</th>
                    <th className="py-3 px-4 text-center">% of Total</th>
                    <th className="py-3 px-6 text-center">Activity Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {displayRows.map((row, idx) => {
                    const rowSales = parseAmount(row.value);
                    const grandSales = summaryTotals.totalSales;
                    const sharePercent = grandSales > 0 ? (rowSales / grandSales) * 100 : 0;
                    const shareDisplay =
                      grandSales > 0
                        ? sharePercent === 0
                          ? '0%'
                          : sharePercent % 1 === 0
                          ? `${sharePercent.toFixed(0)}%`
                          : `${Number(sharePercent.toFixed(1))}%`
                        : '0%';

                    const isCredit = row.balance < 0;

                    return (
                      <tr key={row.key || idx} className="hover:bg-sky-50/30 transition">
                        <td className="py-3 px-6 font-bold text-slate-900">
                          {row.fullDate || row.date}
                        </td>
                        <td className="py-3 px-4 text-center font-semibold text-slate-700">
                          {row.count}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900 font-mono">
                          {formatINR(row.value)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-emerald-600 font-mono">
                          {formatINR(row.received)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {row.balance > 0 ? (
                            <span className="font-semibold text-amber-600">
                              {formatINR(row.balance)}
                            </span>
                          ) : isCredit ? (
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <span className="font-semibold text-emerald-600">
                                {formatINR(row.balance)}
                              </span>
                              <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-sans font-medium">
                                Credit / Advance
                              </span>
                            </div>
                          ) : (
                            <span className="font-medium text-slate-400">
                              ₹ 0
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-block bg-slate-100 text-slate-700 font-bold text-[10px] px-2 py-0.5 rounded-full">
                            {shareDisplay}
                          </span>
                        </td>
                        <td className="py-3 px-6 text-center">
                          {row.value > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Sales Recorded
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full">
                              No Activity
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {displayRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center py-10 text-slate-400">
                        No sales transactions found for this period.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-slate-50/90 font-bold border-t border-slate-200 text-slate-800">
                  <tr>
                    <td className="py-3.5 px-6">
                      Total ({summaryTotals.entriesCount} {summaryTotals.entriesCount === 1 ? 'entry' : 'entries'})
                    </td>
                    <td className="py-3.5 px-4 text-center">{summaryTotals.count}</td>
                    <td className="py-3.5 px-4 text-right text-sky-700 font-mono">
                      {formatINR(summaryTotals.totalSales)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-emerald-700 font-mono">
                      {formatINR(summaryTotals.totalReceived)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono">
                      {summaryTotals.totalBalance > 0 ? (
                        <span className="text-amber-700 font-semibold">
                          {formatINR(summaryTotals.totalBalance)}
                        </span>
                      ) : summaryTotals.totalBalance < 0 ? (
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <span className="text-emerald-700 font-semibold">
                            {formatINR(summaryTotals.totalBalance)}
                          </span>
                          <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-sans font-normal">
                            Net Credit / Advance
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-600 font-semibold">
                          ₹ 0
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center font-bold">
                      {summaryTotals.totalSales > 0 ? '100%' : '0%'}
                    </td>
                    <td className="py-3.5 px-6 text-center text-xs text-slate-500 font-normal">
                      Summary Total
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* Tab 2: Invoices Included Transactions Table */}
          {bottomTab === 'transactions' && (
            <div className="overflow-x-auto min-w-0">
              <table className="w-full text-left text-xs font-sans min-w-[760px]">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider border-b border-slate-200 font-bold">
                  <tr>
                    <th className="py-3 px-6">Date</th>
                    <th className="py-3 px-4">Invoice No</th>
                    <th className="py-3 px-6">Party Name</th>
                    <th className="py-3 px-4">Firm</th>
                    <th className="py-3 px-4">Payment Mode</th>
                    <th className="py-3 px-4 text-right">Total Amount</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-6 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {paginatedInvoices.map((inv, idx) => {
                    const invAmt = parseAmount(inv.total ?? inv.totalAmount ?? inv.amount ?? 0);
                    const invRec = parseAmount(
                      inv.received !== undefined && inv.received !== null
                        ? inv.received
                        : inv.receivedAmount !== undefined && inv.receivedAmount !== null
                        ? inv.receivedAmount
                        : inv.status === 'Paid'
                        ? invAmt
                        : 0
                    );
                    const invBal = invAmt - invRec;
                    const status = inv.status || (invBal === 0 ? 'Paid' : invRec > 0 ? 'Partial' : 'Unpaid');

                    return (
                      <tr key={inv.id || idx} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-6 text-slate-600 font-medium whitespace-nowrap">
                          {inv.date}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {inv.docNo || inv.invoiceNo || `#${inv.id}`}
                        </td>
                        <td className="py-3 px-6 font-semibold text-slate-900">
                          {inv.party || inv.partyName || 'Cash Sale'}
                        </td>
                        <td className="py-3 px-4 text-slate-500 truncate max-w-[150px]">
                          {firmOf(inv)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px] font-medium">
                            {inv.paymentType || inv.paymentMode || 'Cash'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900 font-mono">
                          {formatINR(invAmt)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              status === 'Paid'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : status === 'Partial'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {status}
                          </span>
                        </td>
                        <td className="py-3 px-6 text-center">
                          <button
                            type="button"
                            onClick={() => onNavigateToInvoice && onNavigateToInvoice(inv)}
                            className="text-xs font-semibold text-sky-600 hover:text-sky-800 hover:underline flex items-center justify-center gap-1 mx-auto cursor-pointer"
                          >
                            <span>View / Edit</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredInvoices.length === 0 && (
                    <tr>
                      <td colSpan={8} className="text-center py-12 text-slate-400 space-y-2">
                        <Receipt className="w-8 h-8 text-slate-300 mx-auto" />
                        <p className="font-semibold text-slate-700">No sale invoices found</p>
                        <p className="text-xs text-slate-400">
                          Try adjusting the date range or firm filter, or create a new sale invoice.
                        </p>
                        <button
                          type="button"
                          onClick={handleSale}
                          className="mt-2 inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs px-4 py-1.5 rounded-full transition shadow-xs cursor-pointer"
                        >
                          + Create Sale Invoice
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {filteredInvoices.length > 0 && (
                <DataPagination
                  currentPage={txPage}
                  totalPages={txPageSize === 'all' ? 1 : Math.max(1, Math.ceil(filteredInvoices.length / Number(txPageSize)))}
                  pageSize={txPageSize}
                  totalItems={filteredInvoices.length}
                  onPageChange={setTxPage}
                  onPageSizeChange={(newSize) => {
                    setTxPageSize(newSize);
                    setTxPage(1);
                  }}
                  itemName="invoices"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>

      {/* Floating Interactive Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-999999 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-150 border border-slate-700">
          <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
