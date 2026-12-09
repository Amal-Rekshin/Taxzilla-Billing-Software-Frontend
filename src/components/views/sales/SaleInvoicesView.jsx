import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileSpreadsheet,
  Filter,
  Plus,
  Printer,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  X,
  ReceiptText
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import useFirmFilter from '../../../hooks/useFirmFilter';
import { useFirmScopedRecords } from '../../../hooks/useFirmScopedCollection';
import useOtherFirmGuard from '../../../hooks/useOtherFirmGuard';
import FirmFilter, { FirmFilterStatus } from '../../common/FirmFilter';
import useClickOutside from '../../../hooks/useClickOutside';
import useDebounce from '../../../hooks/useDebounce';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import api from '../../../services/api';
import {
  getLiveDatePresets,
  isDateInRange,
  parseDate,
} from '../../../utils/dateUtils';
import accountsStorage from '../../../utils/accountsStorage';
import useBankAccounts from '../../../hooks/useBankAccounts';
import { encodeBankAccountMode, formatBankAccountLabel, pickAccountForMode, toPaymentCode } from '../../../utils/paymentModes';
import {
  actionBlockReason,
  actionState,
  compareInvoicesNewestFirst,
  deriveInvoiceStatus,
  displayPaymentType,
  isCancelledInvoice,
  readableError,
  round2,
  rowMenu,
} from '../../../utils/invoiceActionGuards';
import { confirmInvoiceDelete } from '../../../utils/invoiceDeleteConfirm';
import { getCompanyInfo } from '../../../utils/documentDataService';
import partiesStorage from '../../../utils/partiesStorage';
import { buildChannelUrl, buildShareMessage } from '../../../utils/invoiceShare';
import salesStorage from '../../../utils/salesStorage';
import settingsStorage from '../../../utils/settingsStorage';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import InvoicePaymentQrPanel from '../../paymentgateway/InvoicePaymentQrPanel';
import CommonTableRowActions from '../../common/CommonTableRowActions';
import TablePrintOptionsModal from '../../common/TablePrintOptionsModal';
import { DocumentPreviewModal } from '../../../context/PreviewContext';
import { challanOf, createDocumentPdf, openDocumentPdf, printDocument, saveBlob } from '../../../documents/documentService';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

/** Item 11: rows mounted per batch when a page holds many invoices ("All" or a custom range). */
const INVOICE_ROW_BATCH = 200;

const isUuid = (id) => /^[0-9a-fA-F-]{36}$/.test(String(id || ''));

const sellerNameOf = () => {
  try { return getCompanyInfo()?.name || ''; } catch { return ''; }
};

// View History: labels and colours of the audit-trail events written by the server (InvoiceAuditRecorder).
const HISTORY_LABEL = {
  INVOICE_CREATED: 'Invoice created',
  INVOICE_EDITED: 'Invoice edited',
  PAYMENT_RECEIVED: 'Payment received',
  PAYMENT_REVERSED: 'Payment reversed',
  RETURN_CREATED: 'Credit note (return) created',
  INVOICE_CANCELLED: 'Invoice cancelled',
  INVOICE_DELETED: 'Invoice deleted',
  INVOICE_RENUMBERED: 'Invoice number changed',
  DOCUMENT_UPDATED: 'Invoice updated',
  CONVERTED_TO_DELIVERY_CHALLAN: 'Delivery challan created',
  CONVERTED_TO_SALE_INVOICE: 'Sale invoice created',
};
const HISTORY_DOT = {
  INVOICE_CREATED: 'bg-emerald-500',
  INVOICE_EDITED: 'bg-sky-500',
  PAYMENT_RECEIVED: 'bg-blue-500',
  PAYMENT_REVERSED: 'bg-amber-500',
  RETURN_CREATED: 'bg-purple-500',
  INVOICE_CANCELLED: 'bg-rose-500',
  INVOICE_DELETED: 'bg-rose-700',
  INVOICE_RENUMBERED: 'bg-amber-500',
};
const inr = (v) => `₹ ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
function historyDetail(e) {
  const d = e?.details || {};
  switch (e?.action) {
    case 'INVOICE_CREATED': return d.total !== undefined ? `Amount ${inr(d.total)}${d.partyName ? ` • ${d.partyName}` : ''}` : '';
    case 'INVOICE_EDITED': return d.oldTotal !== undefined ? `Total ${inr(d.oldTotal)} → ${inr(d.newTotal)}` : '';
    case 'PAYMENT_RECEIVED': return `+ ${inr(d.amount)}${d.mode ? ` (${d.mode})` : ''} • balance ${inr(d.balanceAfter)}`;
    case 'PAYMENT_REVERSED': return `− ${inr(d.amount)} • balance ${inr(d.balanceAfter)}`;
    case 'RETURN_CREATED': return `${d.returnNumber || 'Credit note'} for ${inr(d.returnTotal)}`;
    case 'INVOICE_RENUMBERED': return `${d.oldNumber || ''} → ${d.newNumber || ''}`;
    case 'INVOICE_CANCELLED':
    case 'INVOICE_DELETED': return d.total !== undefined ? `Amount ${inr(d.total)}` : '';
    case 'DOCUMENT_UPDATED': return d.total !== undefined ? `Amount ${inr(d.total)}` : '';
    default: return d.documentNumber ? `${d.documentNumber} for ${inr(d.total)}` : '';
  }
}

function InvoiceTableSkeletonRows({ count = 6 }) {
  return (
    <>
      {Array.from({ length: count }).map((_, rIdx) => (
        <tr
          key={`skel-row-${rIdx}`}
          data-testid="invoice-skeleton-row"
          className="animate-pulse border-b border-slate-100"
        >
          {/* Date */}
          <td className="py-3.5 px-3 border-r border-slate-100">
            <div className="h-3.5 bg-slate-200/80 rounded w-20" />
          </td>
          {/* Invoice no */}
          <td className="py-3.5 px-3 border-r border-slate-100">
            <div className="h-3.5 bg-sky-200/70 rounded w-24" />
          </td>
          {/* Party Name */}
          <td className="py-3.5 px-3 border-r border-slate-100">
            <div
              className="h-3.5 bg-slate-200/80 rounded"
              style={{ width: `${55 + ((rIdx * 17) % 35)}%` }}
            />
          </td>
          {/* Transaction */}
          <td className="py-3.5 px-3 border-r border-slate-100">
            <div className="h-3.5 bg-slate-200/80 rounded w-16" />
          </td>
          {/* Payment Type */}
          <td className="py-3.5 px-3 border-r border-slate-100">
            <div className="h-3.5 bg-slate-200/80 rounded w-14" />
          </td>
          {/* Amount */}
          <td className="py-3.5 px-3 border-r border-slate-100 text-right">
            <div className="h-3.5 bg-slate-200/80 rounded w-20 ml-auto" />
          </td>
          {/* Balance */}
          <td className="py-3.5 px-3 border-r border-slate-100 text-right">
            <div className="h-3.5 bg-amber-200/70 rounded w-20 ml-auto" />
          </td>
          {/* Due date */}
          <td className="py-3.5 px-3 border-r border-slate-100">
            <div className="h-3.5 bg-slate-200/80 rounded w-20" />
          </td>
          {/* Status */}
          <td className="py-3.5 px-3 border-r border-slate-100 text-center">
            <div className="h-4 bg-slate-200/80 rounded-full w-14 mx-auto" />
          </td>
          {/* Actions */}
          <td className="py-2.5 px-3 text-center">
            <div className="h-5 bg-slate-200/70 rounded w-20 mx-auto" />
          </td>
        </tr>
      ))}
    </>
  );
}

export default function SaleInvoicesView({
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToCreateCreditNote,
  onNavigateToCreateDeliveryChallan,
  onNavigateToSettings,
  transactions = []
}) {
  const auth = useAuth();
  const navigate = useNavigate();
  const bankAccounts = useBankAccounts();
  const isReadOnly = Boolean(auth?.isPlanExpired || auth?.isReadOnlyMode);
  const readOnlyTooltip = "Your subscription has expired. Renew your plan to perform this action.";

  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 250);
  const [filterPeriod, setFilterPeriod] = useState('This Month');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});

  const [isPeriodDropdownOpen, setIsPeriodDropdownOpen] = useState(false);
  const [isFirmDropdownOpen, setIsFirmDropdownOpen] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  // Close dropdowns/calendar when clicking outside
  const dateFilterRef = useClickOutside(() => {
    setIsCalendarOpen(false);
    setIsPeriodDropdownOpen(false);
  }, isCalendarOpen || isPeriodDropdownOpen);


  // Table Print Modal & Table Toolbar States
  const [isTablePrintModalOpen, setIsTablePrintModalOpen] = useState(false);
  const [showTableSearch, setShowTableSearch] = useState(false);

  // Export filtered invoices to Excel (.csv)
  const handleExportExcel = () => {
    if (!filteredItems || filteredItems.length === 0) {
      triggerToast('No invoice records to export');
      return;
    }
    const headers = ['Date', 'Invoice No', 'Party Name', 'Transaction', 'Payment Type', 'Amount (INR)', 'Balance (INR)', 'Due Date', 'Status'];
    const rows = filteredItems.map((inv) => [
      `"${inv.date || ''}"`,
      `"${inv.docNo || inv.invoiceNum || inv.id || ''}"`,
      `"${inv.party || inv.customerName || 'Cash Sale'}"`,
      `"${inv.transaction || 'Sale'}"`,
      `"${inv.paymentType || inv.paymentMode || 'Cash'}"`,
      `"${Number(inv.total || 0).toFixed(2)}"`,
      `"${Number(inv.balance || 0).toFixed(2)}"`,
      `"${inv.dueDate || ''}"`,
      `"${inv.status || 'Unpaid'}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Sale_Invoices_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast('Sale Invoices exported to Excel (.csv)');
  };

  // Sale Invoice Settings Drawer state
  const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState(false);
  // Drawer toggles are the same firm settings as Settings ▸ Transaction (no separate copy).
  const SALE_DRAWER_KEYS = {
    dueDatesAndPaymentTerms: 'dueDatesPaymentTerms',
    billingNameOfParties: 'billingNameParties',
    customersPoDetails: 'customersPoDetails',
    ewayBillNo: 'ewayBillNo',
    termsAndConditions: 'termsAndConditions',
    quickEntry: 'quickEntry',
    cashSaleByDefault: 'cashSaleByDefault',
  };
  const readSaleDrawerSettings = () => {
    const app = settingsStorage.getSettings();
    const out = {};
    Object.entries(SALE_DRAWER_KEYS).forEach(([k, appKey]) => {
      out[k] = !!app[appKey];
    });
    return out;
  };
  const [saleInvoiceSettings, setSaleInvoiceSettings] = useState(readSaleDrawerSettings);

  useEffect(() => {
    return settingsStorage.subscribe(() => setSaleInvoiceSettings(readSaleDrawerSettings()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSaleInvoiceSetting = (key) => {
    const appKey = SALE_DRAWER_KEYS[key];
    if (!appKey) return;
    const next = !saleInvoiceSettings[key];
    settingsStorage.updateSetting(appKey, next);
    setSaleInvoiceSettings((prev) => ({ ...prev, [key]: next }));
    triggerToast('Setting updated successfully');
  };

  // Default initial records (empty for fresh dynamic data)
  const defaultInitialRecords = useMemo(() => [], []);

  // Stateful list of invoices to support live delete, duplicate, cancel, payment update
  const [localInvoices, setLocalInvoices] = useState(() => salesStorage.getSaleInvoices());
  const [isActiveLoading, setIsLoading] = useState(() => {
    if (transactions && transactions.length > 0) return false;
    const initial = salesStorage.getSaleInvoices();
    return !initial || initial.length === 0;
  });

  const activeInvoiceList = useMemo(() => {
    if (localInvoices && localInvoices.length > 0) return localInvoices;
    if (transactions && transactions.length > 0) return transactions;
    return salesStorage.getSaleInvoices() || [];
  }, [localInvoices, transactions]);

  // Firm filter: the active firm (default) keeps the rows above; All Firms / another firm loads that scope from the
  // server. Local updates below still change the active firm's rows; a firm-filtered view reloads on the same events.
  const firmFilter = useFirmFilter('sales');
  const scopedInvoices = useFirmScopedRecords(firmFilter.scope, [salesStorage.KEYS.INVOICES]);
  const invoiceList = firmFilter.scope ? scopedInvoices.records : activeInvoiceList;
  const isLoading = firmFilter.scope ? scopedInvoices.loading : isActiveLoading;
  // Rows of another firm open only after switching the active firm to it.
  const { guard: guardFirm, dialog: firmSwitchDialog } = useOtherFirmGuard();

  useEffect(() => {
    if (transactions && transactions.length > 0) {
      setLocalInvoices(transactions);
      setIsLoading(false);
    }
  }, [transactions]);

  useEffect(() => {
    let isMounted = true;
    const existing = salesStorage.getSaleInvoices();
    if (!existing || existing.length === 0) {
      setIsLoading(true);
    }

    salesStorage
      .syncFromBackend()
      .then(() => {
        if (!isMounted) return;
        setLocalInvoices(salesStorage.getSaleInvoices());
      })
      .catch((err) => {
        console.warn('[SaleInvoicesView] Backend sync notice:', err?.message || err);
      })
      .finally(() => {
        if (!isMounted) return;
        setIsLoading(false);
      });

    const handleStorageUpdate = (e) => {
      if (!e.detail || e.detail.key === 'all' || e.detail.key === salesStorage.KEYS.INVOICES) {
        setLocalInvoices(salesStorage.getSaleInvoices());
      }
    };

    const handleFirmChange = () => {
      if (!isMounted) return;
      setIsLoading(true);
      salesStorage
        .syncFromBackend(true)
        .then(() => {
          if (!isMounted) return;
          setLocalInvoices(salesStorage.getSaleInvoices());
        })
        .finally(() => {
          if (!isMounted) return;
          setIsLoading(false);
        });
    };

    window.addEventListener(salesStorage.EVENT_NAME, handleStorageUpdate);
    window.addEventListener('taxzilla_active_firm_changed', handleFirmChange);
    return () => {
      isMounted = false;
      window.removeEventListener(salesStorage.EVENT_NAME, handleStorageUpdate);
      window.removeEventListener('taxzilla_active_firm_changed', handleFirmChange);
    };
  }, []);

  // Modal / Feedback States
  const [activeModal, setActiveModal] = useState(null); // 'einvoice' | 'payment' | 'history' | 'previewChallan' | 'previewInvoice'
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [toastMessage, setToastMessage] = useState('');
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [paymentModeInput, setPaymentModeInput] = useState('Cash');
  const [paymentChequeRefNo, setPaymentChequeRefNo] = useState('');
  const [isSavingPayment, setIsSavingPayment] = useState(false);

  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // View History modal: events of the selected invoice from GET /sales/invoices/{id}/history
  const [historyState, setHistoryState] = useState({ loading: false, error: '', entries: [] });
  // Data-changing row actions in flight (invoice id -> true): a second click while the request runs does nothing.
  const [busyRows, setBusyRows] = useState({});

  // Real Date Calculation Helpers
  const today = new Date();
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [calYear, setCalYear] = useState(today.getFullYear());

  // Default initial range: This Month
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
      { label: 'All Sale Invoices', start: null, end: null, range: 'All Dates' },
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

    // Previous month filler days
    const prevDays = [];
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      prevDays.push({ day: daysInPrevMonth - i, isCurrent: false });
    }

    // Current month days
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

  // ==================== 12 ACTION HANDLERS ====================
  // 1. View / Edit
  // Passcode for edit/delete is verified against this firm's hashed passcode on the server.
  const requireTxnPasscode = async (message) => {
    if (!settingsStorage.getSetting('enablePasscodeTxnEdit', false)) return true;
    if (!settingsStorage.isPasscodeSet()) {
      alert('Passcode for edit/delete is enabled but no passcode is set. Set one in Settings → General → Enable Passcode.');
      return false;
    }
    const pin = window.prompt(message);
    if (!pin) return false;
    let ok = false;
    try {
      ok = await settingsStorage.verifyPasscode(pin.trim());
    } catch {
      ok = false;
    }
    if (!ok) alert('Invalid passcode. Action aborted.');
    return ok;
  };

  const handleViewEdit = (row) => guardFirm(row, () => openInvoiceInActiveFirm(row));
  const openInvoiceInActiveFirm = async (row) => {
    // Cancelled and e-invoiced invoices are view only (server rule): open the read-only preview with the reason.
    const edit = actionState(row, 'EDIT');
    if (edit.state === 'VIEW_ONLY' || isCancelledInvoice(row)) {
      triggerToast(`${edit.reason || 'Cancelled invoices are view only'}. Opening read-only preview.`);
      setSelectedInvoice(row);
      setActiveModal('previewInvoice');
      return;
    }
    if (onNavigateToCreateSale) {
      onNavigateToCreateSale(row);
    } else {
      setSelectedInvoice(row);
      setActiveModal('previewInvoice');
    }
  };

  // 2. Generate e-Invoice. There is no IRP/GSP integration (owner decision O-5): the server shows the item disabled
  // with "e-Invoice integration not configured" for eligible invoices and hides it for the rest, so this only ever
  // explains why. No IRN is ever produced in the browser.
  const handleGenerateEInvoice = (row) => {
    triggerToast(actionBlockReason(row, 'GENERATE_EINVOICE') || 'e-Invoice integration not configured');
  };

  // Menu of a row = the server's allowedActions (hidden / disabled with reason), plus "working" while a
  // data-changing request of that row is in flight.
  const menuPropsFor = (row) => {
    const { hidden, disabled } = rowMenu(row);
    if (busyRows[String(row?.id)]) {
      for (const label of ['Receive Payment', 'Cancel Invoice', 'Delete']) disabled[label] = 'Working…';
    }
    return { hiddenActions: hidden, disabledActions: disabled };
  };

  // IRN stored on the invoice (custom fields JSON), if any. Shown instead of Generate e-Invoice.
  const irnOf = (row) => {
    if (row?.irn) return row.irn;
    try {
      const custom = row?.customFieldsJson ? JSON.parse(row.customFieldsJson) : null;
      return custom?.irn || custom?.IRN || null;
    } catch {
      return null;
    }
  };

  // Marks a row busy while a data-changing request runs, so a double click does the action once.
  const runRowAction = async (row, fn) => {
    const key = String(row?.id);
    if (busyRows[key]) return;
    setBusyRows((b) => ({ ...b, [key]: true }));
    try {
      await fn();
    } finally {
      setBusyRows((b) => {
        const next = { ...b };
        delete next[key];
        return next;
      });
    }
  };

  // 3. Receive Payment
  const handleReceivePayment = (row) => {
    const reason = actionBlockReason(row, 'RECEIVE_PAYMENT');
    if (reason) {
      triggerToast(reason);
      return;
    }
    setSelectedInvoice(row);
    setPaymentAmountInput(String(round2(row?.balance ?? row?.total ?? 0)));
    setPaymentModeInput('Cash');
    setPaymentChequeRefNo('');
    setActiveModal('payment');
  };

  const refreshInvoicesFromStore = () => setLocalInvoices(salesStorage.getSaleInvoices());

  // Confirm payment in modal. The server is the source of truth: the list is only updated once it accepted.
  const handleConfirmPayment = async () => {
    if (!selectedInvoice || isSavingPayment) return;
    const blocked = actionBlockReason(selectedInvoice, 'RECEIVE_PAYMENT');
    if (blocked) {
      alert(blocked);
      return;
    }
    const balance = round2(selectedInvoice.balance);
    const paidAmount = round2(parseFloat(paymentAmountInput));
    if (!(paidAmount > 0)) {
      alert('Please enter a valid amount.');
      return;
    }
    if (paidAmount > balance) {
      alert(`Amount cannot exceed the balance due (₹ ${balance.toLocaleString('en-IN')}).`);
      return;
    }

    const docLabel = selectedInvoice.docNo || selectedInvoice.id;
    setIsSavingPayment(true);
    try {
      const invoiceIsServerBacked = isUuid(selectedInvoice.id);
      // Only the invoice's own party: crediting a name-matched party that was never debited would break its ledger.
      const partyId = selectedInvoice.partyId;
      if (invoiceIsServerBacked && !isUuid(partyId)) {
        throw new Error('Link a party to this invoice to record a payment against it');
      }

      if (invoiceIsServerBacked) {
        // Normal path: the payment (with allocation) updates paid/balance/status and the ledger on the server.
        const isoDate = new Date().toISOString().slice(0, 10);
        const accounts = accountsStorage.getAccounts() || [];
        const targetAcc = pickAccountForMode(accounts, paymentModeInput);
        const nextPayNo = salesStorage.getNextPaymentInRawNumber ? salesStorage.getNextPaymentInRawNumber() : '1';
        const modeCode = toPaymentCode(paymentModeInput);
        const savedPay = await api.payments.create({
          direction: 'IN',
          partyId,
          accountId: targetAcc?.id || null,
          date: isoDate,
          amount: paidAmount,
          mode: modeCode,
          reference: `${nextPayNo} | ${docLabel}${paymentModeInput === 'Cheque' && paymentChequeRefNo ? ` | Chq ${paymentChequeRefNo}` : ''}`,
          notes: `Payment received against invoice ${docLabel}`,
          allocations: [{ transactionId: selectedInvoice.id, amount: paidAmount }],
        });
        accountsStorage.syncFromBackend().catch(() => { });
        if (savedPay?.id) {
          salesStorage.savePaymentIn({
            id: savedPay.id,
            receiptNo: nextPayNo,
            referenceNo: docLabel,
            party: selectedInvoice.party || selectedInvoice.customerName,
            partyName: selectedInvoice.party || selectedInvoice.customerName,
            partyId,
            date: formatDateDisplay(new Date()),
            amount: paidAmount,
            total: paidAmount,
            receivedAmount: paidAmount,
            paymentType: paymentModeInput,
            paymentMode: paymentModeInput,
            status: 'Received',
          });
        }
        await salesStorage.syncFromBackend(true);
        refreshInvoicesFromStore();
      } else {
        // Invoice not saved on the server yet: the amount travels with it as "received" and the server records
        // the payment (with its ledger entries) when the invoice is created there.
        const newRec = round2(Number(selectedInvoice.received || 0) + paidAmount);
        const newBal = Math.max(0, round2(Number(selectedInvoice.total || 0) - newRec));
        await salesStorage.saveSaleInvoice({
          ...selectedInvoice,
          received: newRec,
          paidAmount: newRec,
          balance: newBal,
          status: newBal === 0 ? 'Paid' : 'Partial',
          paymentMode: paymentModeInput,
          paymentType: paymentModeInput,
          chequeRefNo: paymentModeInput === 'Cheque' ? paymentChequeRefNo : selectedInvoice.chequeRefNo,
        });
        refreshInvoicesFromStore();
      }

      triggerToast(`Payment of ₹ ${paidAmount.toLocaleString('en-IN')} received for ${docLabel}`);
      setActiveModal(null);
      setSelectedInvoice(null);
    } catch (err) {
      console.error('[SaleInvoicesView] Receive payment failed:', err);
      alert(`Payment was NOT recorded: ${readableError(err)}`);
      refreshInvoicesFromStore();
    } finally {
      setIsSavingPayment(false);
    }
  };

  // 4. Convert To Return
  const handleConvertToReturn = (row) => {
    // Hidden once everything is returned; the server also caps each item at sold minus earlier returns.
    const reason = actionBlockReason(row, 'CONVERT_TO_RETURN');
    if (reason) {
      triggerToast(reason);
      return;
    }
    if (onNavigateToCreateCreditNote) {
      // A conversion payload: the credit note form must treat this as a NEW return linked to the invoice id.
      onNavigateToCreateCreditNote({
        ...row,
        isConversion: true,
        sourceInvoiceId: row.id,
        sourceInvoiceNo: row.docNo || row.invoiceNo || row.id,
      });
    } else {
      triggerToast('Credit note screen is not available here.');
    }
  };

  // 5. Preview Delivery Challan
  // Always an in-app preview built from the invoice (quantities only, no prices). It must not open the
  // challan *editor* with the invoice as its data: that would treat the invoice as an existing challan.
  const handlePreviewDeliveryChallan = (row) => {
    setSelectedInvoice(row);
    setActiveModal('previewChallan');
  };

  // 6. Cancel Invoice (backend-confirmed)
  const handleCancelInvoice = (row) => runRowAction(row, async () => {
    // Refused (with the reason) while payments or credit notes exist, or when an IRN is active.
    const reason = actionBlockReason(row, 'CANCEL');
    if (reason) {
      triggerToast(reason);
      return;
    }
    const label = row.docNo || row.id;
    if (!window.confirm(`Cancel invoice ${label}? Its number and record are kept; stock and the party balance are reversed.`)) return;

    const res = await salesStorage.cancelSaleInvoiceConfirmed(row.id);
    refreshInvoicesFromStore();
    if (res.ok) triggerToast(`Invoice ${label} has been cancelled`);
    else alert(`Invoice ${label} was NOT cancelled: ${readableError(res.error)}`);
  });

  // 7. Delete (guarded by the server rule + backend-confirmed)
  const handleDelete = (row) => runRowAction(row, async () => {
    const label = row.docNo || row.id;
    const blockReason = actionBlockReason(row, 'DELETE');
    if (blockReason) {
      alert(`Cannot delete ${label}.\n\n${blockReason}`);
      return;
    }
    if (!(await requireTxnPasscode('Supervisor Passcode Required: Enter PIN to delete invoice:'))) return;
    if (!(await confirmInvoiceDelete(row))) return;

    const res = await salesStorage.deleteSaleInvoiceConfirmed(row.id);
    refreshInvoicesFromStore();
    if (res.ok) triggerToast(`Invoice ${label} deleted`);
    else alert(`Invoice ${label} was NOT deleted: ${readableError(res.error)}`);
  });

  // 8. Duplicate: open the create form pre-filled; the number is issued by the server on save.
  const handleDuplicate = (row) => {
    if (!onNavigateToCreateSale) {
      triggerToast('Create-invoice screen is not available here.');
      return;
    }
    const today = formatDateDisplay(new Date());
    onNavigateToCreateSale({
      ...row,
      id: undefined,
      tempId: undefined,
      originalRecordId: undefined,
      isConversion: true,
      isDuplicate: true,
      duplicateOf: row.docNo || row.id,
      // The list row has no line items; the create screen loads them from this saved invoice.
      duplicateSourceId: row.id,
      docNo: undefined,
      invoiceNo: undefined,
      invoiceNum: undefined,
      date: today,
      rawDate: undefined,
      dueDate: today,
      status: 'Unpaid',
      received: 0,
      paidAmount: 0,
      balance: row.total,
      irn: undefined,
      ackNo: undefined,
      ackDate: undefined,
      einvoiceStatus: undefined,
      isEInvoiced: false,
      sourceDocType: null,
      sourceDocId: null,
    });
  };

  // 11. Print
  const handleDirectPrintOrPdf = (row) => printDocument(row, 'sale');

  // 9. Open PDF
  const handleOpenPdf = (row) => openDocumentPdf(row, 'sale');

  // Share icon: WhatsApp / e-mail / SMS with the party's phone / e-mail prefilled and the PDF attached
  const handleShare = async (channel, row) => {
    const name = String(row.party || row.customerName || '').trim().toLowerCase();
    const party = (partiesStorage.getParties() || []).find(
      (p) => (row.partyId && p.id === row.partyId) || (name && (p.name || '').trim().toLowerCase() === name)
    );
    const phone = row.phone || party?.phone || '';
    const email = party?.email || row.email || '';
    const subject = `Invoice ${row.docNo || ''} from ${sellerNameOf() || 'us'}`;

    if (channel === 'taxzilla') {
      try { await navigator.clipboard?.writeText(buildShareMessage(row)); } catch { /* clipboard unavailable */ }
      triggerToast('Invoice details copied to clipboard');
      return;
    }

    let file = null;
    try {
      ({ file } = await createDocumentPdf(row, 'sale'));
    } catch (err) {
      console.warn('[SaleInvoicesView] share: PDF unavailable', err);
    }

    // Best case: the OS share sheet attaches the real PDF (mobile browsers, Safari, recent Chrome)
    if (file && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: subject, text: buildShareMessage(row, { pdf: 'attached' }) });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }

    // Otherwise: web links cannot attach files, so download the PDF and open the channel prefilled
    if (file) {
      saveBlob(file, file.name);
    }
    const text = buildShareMessage(row, { pdf: file ? 'download' : 'none' });
    const target = buildChannelUrl(channel, { phone, email, text, subject });
    if (!target) return;
    if (channel === 'email' || channel === 'sms') window.location.href = target;
    else window.open(target, '_blank', 'noopener,noreferrer');
    triggerToast(file ? 'PDF downloaded — attach it to the message' : 'Opened the message (PDF could not be generated)');
  };

  // 10. Preview
  const handlePreview = (row) => {
    setSelectedInvoice(row);
    setActiveModal('previewInvoice');
  };

  // 12. View History
  const handleViewHistory = async (row) => {
    setSelectedInvoice(row);
    setActiveModal('history');
    if (!isUuid(row?.id)) {
      setHistoryState({ loading: false, error: 'This invoice is not saved on the server yet, so it has no history.', entries: [] });
      return;
    }
    setHistoryState({ loading: true, error: '', entries: [] });
    try {
      const entries = await api.sales.getInvoiceHistory(row.id);
      setHistoryState({ loading: false, error: '', entries: Array.isArray(entries) ? entries : [] });
    } catch (err) {
      setHistoryState({ loading: false, error: `Could not load the history: ${readableError(err)}`, entries: [] });
    }
  };

  // Combined Active Records with guaranteed fields
  const allRecords = useMemo(() => {
    return (invoiceList || []).map((item) => {
      const status = deriveInvoiceStatus(item, parseDate);
      const rawPayment = displayPaymentType({ ...item, status });
      const normPayment = rawPayment === 'Bank Transfer' ? 'Bank' : rawPayment;
      return {
        ...item,
        status,
        transaction: item.transaction || item.type || 'Sale',
        paymentType: normPayment,
        paymentMode: normPayment,
        dueDate: item.dueDate || item.date || '-',
        total: item.total !== undefined ? item.total : (item.totalAmount !== undefined ? item.totalAmount : (item.amount || 0)),
        balance: item.balance !== undefined ? item.balance : (item.balanceAmount || 0),
      };
    });
  }, [invoiceList]);

  // Live Filtered Items
  const filteredItems = useMemo(() => {
    return allRecords.filter((item) => {
      // Global Search (debounced for smooth 60fps typing)
      if (debouncedSearch) {
        const query = debouncedSearch.toLowerCase();
        const party = (item.party || item.customerName || '').toLowerCase();
        const docNo = (item.docNo || item.invoiceNum || '').toLowerCase();
        const status = (item.status || '').toLowerCase();
        if (!party.includes(query) && !docNo.includes(query) && !status.includes(query)) {
          return false;
        }
      }

      // Real Date Range Filter
      if (item.date && (startDate || endDate || filterPeriod !== 'All Sale Invoices')) {
        if (!isDateInRange(item.date, startDate, endDate)) {
          return false;
        }
      }

      // Column Filters (Date, Due Date, Number/Amount/Balance, Text, MultiSelect/Payment Type)
      for (const [col, filterData] of Object.entries(colFilters)) {
        if (!filterData) continue;
        const filterObj =
          typeof filterData === 'object'
            ? filterData
            : { category: 'Contains', value: String(filterData) };

        const { category, value, toValue, selectedValues } = filterObj;

        const hasValue = value !== undefined && value !== null && String(value).trim() !== '';
        const hasToValue = toValue !== undefined && toValue !== null && String(toValue).trim() !== '';
        const hasMin = filterObj.min !== undefined && filterObj.min !== null && String(filterObj.min).trim() !== '';
        const hasMax = filterObj.max !== undefined && filterObj.max !== null && String(filterObj.max).trim() !== '';
        const hasSelected = Array.isArray(selectedValues) && selectedValues.length > 0;

        // Skip if no filter condition is active
        if (!hasValue && !hasToValue && !hasMin && !hasMax && !hasSelected) continue;

        let cellRaw = item[col];
        if (col === 'docNo') cellRaw = item.docNo || item.invoiceNum;
        if (col === 'party') cellRaw = item.party || item.customerName;
        if (col === 'paymentType') cellRaw = item.paymentType || item.paymentMode;
        if (col === 'transaction') cellRaw = item.transaction || item.type;
        if (col === 'dueDate') cellRaw = item.dueDate || item.date;
        if (col === 'total') cellRaw = item.total !== undefined ? item.total : (item.totalAmount !== undefined ? item.totalAmount : item.amount);
        if (col === 'balance') cellRaw = item.balance !== undefined ? item.balance : item.balanceAmount;

        const cellStr = String(cellRaw || '').toLowerCase();
        const searchVal = String(value ?? '').toLowerCase();
        const catLower = String(category || '').toLowerCase();

        if (catLower === 'in' || hasSelected) {
          if (hasSelected) {
            const matches = selectedValues.some((v) => {
              const optStr = String(v).toLowerCase();
              return cellStr === optStr || cellStr.includes(optStr) || optStr.includes(cellStr);
            });
            if (!matches) return false;
          }
        } else if (col === 'date' || col === 'dueDate') {
          // Normalize cell date to YYYY-MM-DD
          const parseToIso = (vStr) => {
            if (!vStr || vStr === '-') return '';
            const clean = String(vStr).trim().split(/[, ]/)[0];
            const p = clean.split(/[-/]/);
            if (p.length === 3) {
              if (p[0].length === 4) return `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`;
              if (p[2].length === 4) return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
            }
            return '';
          };

          const cellIso = parseToIso(cellRaw);
          const targetIso = parseToIso(value);
          const targetToIso = parseToIso(toValue);

          // If a date condition is set, row must have a valid parseable date
          if (targetIso || targetToIso) {
            if (!cellIso) return false;
          }

          if (catLower === 'equal to') {
            if (targetIso && cellIso !== targetIso) return false;
          } else if (catLower === 'less than') {
            if (targetIso && cellIso >= targetIso) return false;
          } else if (catLower === 'greater than') {
            if (targetIso && cellIso <= targetIso) return false;
          } else if (catLower === 'range') {
            if (targetIso && cellIso < targetIso) return false;
            if (targetToIso && cellIso > targetToIso) return false;
          }
        } else if (['total', 'received', 'balance'].includes(col)) {
          const parseNum = (v) => {
            if (typeof v === 'number') return v;
            const parsed = parseFloat(String(v || 0).replace(/[^\d.-]/g, ''));
            return isNaN(parsed) ? 0 : parsed;
          };

          const numCell = parseNum(cellRaw);
          const minBound = hasMin ? parseNum(filterObj.min) : (hasValue ? parseNum(value) : -Infinity);
          const maxBound = hasMax ? parseNum(filterObj.max) : (hasToValue ? parseNum(toValue) : Infinity);

          if (catLower === 'range') {
            if (numCell < minBound || numCell > maxBound) return false;
          } else if (catLower === 'equal to') {
            if (numCell !== minBound) return false;
          } else if (catLower === 'less than') {
            if (numCell >= minBound) return false;
          } else if (catLower === 'greater than') {
            if (numCell <= minBound) return false;
          }
        } else {
          if (catLower === 'exact match') {
            if (cellStr !== searchVal) return false;
          } else {
            if (!cellStr.includes(searchVal)) return false;
          }
        }
      }

      return true;
    });
  }, [allRecords, debouncedSearch, filterPeriod, startDate, endDate, colFilters]);

  // Metrics Calculations
  // Cancelled invoices are excluded from sales / received / balance totals
  const countedItems = useMemo(() => filteredItems.filter((i) => !isCancelledInvoice(i)), [filteredItems]);
  const totalSalesSum = useMemo(() => countedItems.reduce((s, i) => s + Number(i.total || 0), 0), [countedItems]);
  const totalReceivedSum = useMemo(() => countedItems.reduce((s, i) => s + Number(i.received || 0), 0), [countedItems]);
  const totalBalanceSum = useMemo(() => countedItems.reduce((s, i) => s + Number(i.balance || 0), 0), [countedItems]);

  const { sortConfig: invoiceSortConfig, handleSort: handleInvoiceSort, sortItems: sortInvoiceItems } = useTableSort();
  // Default order (no column sort chosen): newest invoice date first, then highest invoice number first
  const defaultOrderedItems = useMemo(
    () => [...filteredItems].sort((a, b) => compareInvoicesNewestFirst(a, b, parseDate)),
    [filteredItems]
  );
  const sortedItems = invoiceSortConfig.key && invoiceSortConfig.direction
    ? sortInvoiceItems(filteredItems)
    : defaultOrderedItems;

  // ─── PAGINATION & RANGE CONTROLS ─────────────────────────────
  const [pageSize, setPageSize] = useState(10); // Limited range default: 10 per page
  const [currentPage, setCurrentPage] = useState(1);
  const [jumpPageInput, setJumpPageInput] = useState('');

  // Custom row range mode state (e.g. from row X to row Y, or custom page size)
  const [isCustomRangeActive, setIsCustomRangeActive] = useState(false);
  const [customRangeFrom, setCustomRangeFrom] = useState(1);
  const [customRangeTo, setCustomRangeTo] = useState(25);
  const [customPageSizeInput, setCustomPageSizeInput] = useState('15');
  const [isCustomRangeModalOpen, setIsCustomRangeModalOpen] = useState(false);
  const [customRangeTab, setCustomRangeTab] = useState('slice'); // 'slice' | 'size'

  // Auto-reset page to 1 when filters or search change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterPeriod, startDate, endDate, colFilters]);

  const totalItemsCount = sortedItems.length;

  const {
    paginatedItems,
    totalPages,
    effectivePageSize,
    displayStartRow,
    displayEndRow,
    pageTotalSum,
    pageBalanceSum
  } = useMemo(() => {
    if (isCustomRangeActive) {
      const from = Math.max(1, parseInt(customRangeFrom, 10) || 1);
      const to = Math.min(totalItemsCount, Math.max(from, parseInt(customRangeTo, 10) || totalItemsCount));
      const slice = totalItemsCount > 0 ? sortedItems.slice(from - 1, to) : [];
      const pageTotal = slice.filter((i) => !isCancelledInvoice(i)).reduce((s, i) => s + Number(i.total || 0), 0);
      const pageBal = slice.filter((i) => !isCancelledInvoice(i)).reduce((s, i) => s + Number(i.balance || 0), 0);

      return {
        paginatedItems: slice,
        totalPages: 1,
        effectivePageSize: slice.length,
        displayStartRow: totalItemsCount === 0 ? 0 : from,
        displayEndRow: totalItemsCount === 0 ? 0 : to,
        pageTotalSum: pageTotal,
        pageBalanceSum: pageBal,
      };
    }

    const size = pageSize === 'all' ? (totalItemsCount || 1) : Number(pageSize);
    const pages = Math.max(1, Math.ceil(totalItemsCount / size));
    const validPage = Math.min(Math.max(1, currentPage), pages);
    const start = (validPage - 1) * size;
    const end = Math.min(start + size, totalItemsCount);
    const slice = totalItemsCount > 0 ? sortedItems.slice(start, end) : [];
    const pageTotal = slice.filter((i) => !isCancelledInvoice(i)).reduce((s, i) => s + Number(i.total || 0), 0);
    const pageBal = slice.filter((i) => !isCancelledInvoice(i)).reduce((s, i) => s + Number(i.balance || 0), 0);

    return {
      paginatedItems: slice,
      totalPages: pages,
      effectivePageSize: size,
      displayStartRow: totalItemsCount === 0 ? 0 : start + 1,
      displayEndRow: end,
      pageTotalSum: pageTotal,
      pageBalanceSum: pageBal,
    };
  }, [sortedItems, pageSize, currentPage, isCustomRangeActive, customRangeFrom, customRangeTo, totalItemsCount]);

  // Item 11: a long page ("All" or a wide custom range) renders in batches as the user scrolls, so 13k invoices never
  // mount at once. Totals above still cover every row of the page.
  const pageKey = `${pageSize}|${currentPage}|${isCustomRangeActive}|${paginatedItems.length}|${paginatedItems[0]?.id ?? ''}`;
  const [rowWindow, setRowWindow] = useState({ key: '', limit: INVOICE_ROW_BATCH });
  const renderLimit = rowWindow.key === pageKey ? rowWindow.limit : INVOICE_ROW_BATCH;
  const visibleRows = paginatedItems.length > renderLimit ? paginatedItems.slice(0, renderLimit) : paginatedItems;
  const hasMoreRows = visibleRows.length < paginatedItems.length;
  const showMoreRows = () => setRowWindow({ key: pageKey, limit: renderLimit + INVOICE_ROW_BATCH });
  const moreRowsRef = useRef(null);
  useEffect(() => {
    const el = moreRowsRef.current;
    if (!hasMoreRows || !el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setRowWindow({ key: pageKey, limit: renderLimit + INVOICE_ROW_BATCH });
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMoreRows, pageKey, renderLimit]);

  const handleJumpPage = (e) => {
    if (e) e.preventDefault();
    const p = parseInt(jumpPageInput, 10);
    if (!isNaN(p) && p >= 1 && p <= totalPages) {
      setCurrentPage(p);
      setJumpPageInput('');
    } else {
      triggerToast(`Please enter a page number between 1 and ${totalPages}`);
    }
  };

  const handleApplyCustomPageSize = () => {
    const s = parseInt(customPageSizeInput, 10);
    if (!isNaN(s) && s > 0) {
      setPageSize(s);
      setIsCustomRangeActive(false);
      setCurrentPage(1);
      setIsCustomRangeModalOpen(false);
      triggerToast(`Page size set to ${s} rows per page`);
    } else {
      triggerToast('Please enter a valid page size (1 or more)');
    }
  };

  const handleApplyCustomRangeSlice = () => {
    const from = parseInt(customRangeFrom, 10) || 1;
    const to = parseInt(customRangeTo, 10) || totalItemsCount;
    if (from > to) {
      triggerToast('"From row" cannot exceed "To row"');
      return;
    }
    setIsCustomRangeActive(true);
    setIsCustomRangeModalOpen(false);
    triggerToast(`Showing custom row range: ${from} to ${to} (${Math.min(to, totalItemsCount) - from + 1} invoices)`);
  };

  const handleResetPagination = () => {
    setIsCustomRangeActive(false);
    setPageSize(10);
    setCurrentPage(1);
    setIsCustomRangeModalOpen(false);
    triggerToast('Reset to standard pagination (10 per page)');
  };

  // Helper to generate smart visible page numbers with ellipses
  const getPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, '...', totalPages];
    }
    if (currentPage >= totalPages - 3) {
      return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }
    return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
  };

  return (
    <div className="flex-1 bg-slate-50/50 flex flex-col font-sans overflow-y-auto">
      {/* 1. Top App Header Bar */}
      <TopNavbar
        showSearch={false}
        onNavigateToSale={() => onNavigateToCreateSale && onNavigateToCreateSale(null)}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      <div className="p-6 space-y-4">
        {/* 2. Main Title Row */}
        <PageSectionHeader
          icon={ReceiptText}
          title="Sale Invoices"
          description="Create sale invoices, track what customers owe and record payments received."
          actions={<>
            <button
              type="button"
              disabled={isReadOnly}
              title={isReadOnly ? readOnlyTooltip : undefined}
              onClick={(e) => {
                if (isReadOnly) {
                  e.preventDefault();
                  e.stopPropagation();
                  window.dispatchEvent(
                    new CustomEvent('taxzilla:show_read_only_alert', {
                      detail: { message: readOnlyTooltip },
                    })
                  );
                  return;
                }
                if (onNavigateToCreateSale) onNavigateToCreateSale(null);
              }}
              className={`flex items-center gap-1.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-4 py-2 rounded-full shadow-sm transition ${isReadOnly
                ? 'opacity-50 cursor-not-allowed hover:bg-[#753c8d] filter grayscale-[25%]'
                : 'cursor-pointer'
                }`}
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Add Sale</span>
            </button>

            <button
              type="button"
              onClick={() => setIsSettingsDrawerOpen(true)}
              title="Sale Invoice Settings"
              className="p-1.5 text-slate-500 hover:text-slate-800 transition cursor-pointer rounded-full hover:bg-slate-100" >
              <Settings className="w-4 h-4" />
            </button>
          </>}
        />

        {/* 3. Filter Bar Container */}
        <div className={`relative ${isCalendarOpen || isPeriodDropdownOpen || isFirmDropdownOpen ? 'z-40' : 'z-20'} bg-white border border-slate-200 rounded-lg p-3 shadow-2xs flex flex-wrap items-center gap-3 text-xs`}>
          <span className="text-slate-500 font-semibold">Filter by :</span>

          {/* Combined Period & Date Range Pill Group */}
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

            {/* Period Selection Dropdown Menu */}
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

            {/* Custom Date Range Calendar Popover */}
            {isCalendarOpen && (
              <div className="absolute top-10 left-0 sm:left-24 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-4 w-80 text-xs font-sans space-y-4 animate-in fade-in slide-in-from-top-2 duration-150">
                {/* From / To Input Boxes */}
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
                  {/* Month Navigation */}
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

                  {/* Day Names Header */}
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
                      <span key={`prev-${idx}`} className="text-slate-300 h-7 font-medium select-none flex items-center justify-center">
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
                            className="bg-sky-100 text-slate-900 font-semibold h-7 flex items-center justify-center cursor-pointer hover:bg-sky-200 transition-colors"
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
          <FirmFilterStatus error={firmFilter.scope ? scopedInvoices.error : null} />
        </div>



        {/* 4. Main Panel Body */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden flex flex-col min-h-[500px]">
          {/* Summary Metric Card (Top Left) & Table Action Toolbar (Top Right) */}
          <div className="p-4 border-b border-slate-300 flex flex-wrap items-end justify-between gap-4">
            <div className="bg-purple-50/40 border border-purple-100 rounded-lg p-3 w-64 shadow-2xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">
                  Total Sales Amount
                </span>
                <span className="bg-white border border-slate-200 text-slate-500 text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5 shadow-2xs">
                  0% <TrendingUp className="w-2.5 h-2.5 text-slate-400" />
                  <span className="text-[9px] font-normal text-slate-400 ml-0.5">vs last month</span>
                </span>
              </div>
              {isLoading ? (
                <div data-testid="kpi-skeleton" className="py-0.5 space-y-1.5 animate-pulse">
                  <div className="h-6 w-32 bg-slate-200/80 rounded my-1" />
                  <div className="h-3.5 w-44 bg-slate-200/70 rounded" />
                </div>
              ) : (
                <>
                  <p className="text-xl font-bold text-slate-900">₹ {totalSalesSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                  <div className="flex items-center gap-2 pt-1 text-[11px] font-medium text-slate-600">
                    <span>Received: <strong className="text-slate-800">₹ {totalReceivedSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>
                    <span className="text-slate-300">|</span>
                    <span>Balance: <strong className="text-slate-800">₹ {totalBalanceSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>
                  </div>
                </>
              )}
            </div>

            {/* Right Table Actions: Search, Graph, Excel (.xls), Print */}
            <div className="flex items-center gap-2.5 pb-1">
            {/* 1. Search Icon */}
              <div className="relative w-full sm:w-80 max-w-md">
                <Search className="w-4 h-4 absolute left-3.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search Transactions"
                  className="w-full bg-white border border-slate-200 rounded-full pl-9 pr-8 py-2 text-xs text-slate-700 outline-none focus:border-[#753c8d] focus:ring-2 focus:ring-[#753c8d]/20 transition shadow-2xs placeholder:text-slate-400"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
             
              {/* 2. Graph Icon */}
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('taxzilla_navigate', { detail: 'sales-graph' }));
                }}
                title="Sales Graph"
                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition cursor-pointer"
              >
                <TrendingUp className="w-4 h-4" />
              </button>

              {/* 3. Range Badge & Custom Range Button */}
              <div className="flex  text-nowrap items-center gap-1.5 border border-slate-200 rounded-md bg-slate-50 px-2 py-1">
                <span className="text-[11px] font-semibold text-slate-600">
                  {isLoading ? (
                    <span className="inline-block text-nowrap w-12 h-3 bg-slate-200/80 rounded animate-pulse" />
                  ) : totalItemsCount === 0 ? '0 of 0' : `${displayStartRow}-${displayEndRow} of ${totalItemsCount}`}
                </span>
                <button
                  type="button"
                  onClick={() => setIsCustomRangeModalOpen(true)}
                  title="Configure Pagination & Custom Range"
                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-1.5 py-0.5 rounded transition cursor-pointer ${isCustomRangeActive
                    ? 'bg-purple-100 text-[#753c8d]'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200'
                    }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{isCustomRangeActive ? 'Custom' : 'Range'}</span>
                </button>
              </div>

              {/* 4. Excel (.xls) Export Button */}
              <button
                type="button"
                onClick={handleExportExcel}
                title="Export to Excel (.xls)"
                className="flex items-center gap-0.5 px-2 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-md text-xs font-semibold transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-[11px] font-bold">xls</span>
              </button>

              {/* 4. Table Print Report Button (Select Print Options) */}
              <button
                type="button"
                onClick={() => setIsTablePrintModalOpen(true)}
                title="Print Report"
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition cursor-pointer"
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 5. Center Illustration & Table Content */}
          <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-320px)] relative">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-300 shadow-2xs">
                <tr>
                  {[
                    { key: 'date', label: 'Date', type: 'date' },
                    { key: 'docNo', label: 'Invoice no', type: 'text' },
                    { key: 'party', label: 'Party Name', type: 'text' },
                    {
                      key: 'transaction',
                      label: 'Transaction',
                      type: 'multiselect',
                      options: [
                        'Sale',
                        'Lite Sale',
                        'Credit Note',
                        'Sale (e-Invoice)',
                        'Credit Note (e-Invoice)',
                        'PoS Sale',
                        'Mobile POS Sale',
                        'Sale[Cancelled]',
                        'Sale (Repeating)'
                      ]
                    },
                    {
                      key: 'paymentType',
                      label: 'Payment Type',
                      type: 'multiselect',
                      options: ['Cash', 'Bank', 'UPI', 'Cheque', 'Credit']
                    },
                  ].map((col) => (
                    <th key={col.key} className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-700 relative group">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          onClick={() => handleInvoiceSort(col.key)}
                          className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1 select-none"
                          title={`Sort by ${col.label}`}
                        >
                          {col.label}
                          <TableSortIcon sortConfig={invoiceSortConfig} colKey={col.key} />
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveFilterCol(activeFilterCol === col.key ? null : col.key);
                          }}
                          className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${colFilters[col.key] ? 'text-sky-600' : 'text-slate-400'
                            }`}
                        >
                          <Filter className="w-3 h-3" />
                        </button>
                      </div>
                      {activeFilterCol === col.key && (
                        <CommonTableColumnFilter
                          columnKey={col.key}
                          title={col.label}
                          filterType={col.type}
                          options={col.options}
                          currentFilter={colFilters[col.key]}
                          onApply={(filterObj) => setColFilters({ ...colFilters, [col.key]: filterObj })}
                          onClear={() => {
                            const next = { ...colFilters };
                            delete next[col.key];
                            setColFilters(next);
                          }}
                          onClose={() => setActiveFilterCol(null)}
                        />
                      )}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-700 text-right relative group">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        onClick={() => handleInvoiceSort('total')}
                        className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1 select-none"
                        title="Sort by Amount"
                      >
                        Amount
                        <TableSortIcon sortConfig={invoiceSortConfig} colKey="total" />
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterCol(activeFilterCol === 'total' ? null : 'total');
                        }}
                        className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${colFilters.total ? 'text-sky-600' : 'text-slate-400'
                          }`}
                      >
                        <Filter className="w-3 h-3" />
                      </button>
                    </div>
                    {activeFilterCol === 'total' && (
                      <CommonTableColumnFilter
                        columnKey="total"
                        title="Amount"
                        filterType="number"
                        currentFilter={colFilters.total}
                        onApply={(filterObj) => setColFilters({ ...colFilters, total: filterObj })}
                        onClear={() => {
                          const next = { ...colFilters };
                          delete next.total;
                          setColFilters(next);
                        }}
                        onClose={() => setActiveFilterCol(null)}
                      />
                    )}
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-700 text-right relative group">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        onClick={() => handleInvoiceSort('balance')}
                        className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1 select-none"
                        title="Sort by Balance"
                      >
                        Balance
                        <TableSortIcon sortConfig={invoiceSortConfig} colKey="balance" />
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterCol(activeFilterCol === 'balance' ? null : 'balance');
                        }}
                        className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${colFilters.balance ? 'text-sky-600' : 'text-slate-400'
                          }`}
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
                        onApply={(filterObj) => setColFilters({ ...colFilters, balance: filterObj })}
                        onClear={() => {
                          const next = { ...colFilters };
                          delete next.balance;
                          setColFilters(next);
                        }}
                        onClose={() => setActiveFilterCol(null)}
                      />
                    )}
                  </th>



                  <th className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-700 relative group">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        onClick={() => handleInvoiceSort('dueDate')}
                        className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1 select-none"
                        title="Sort by Due date"
                      >
                        Due date
                        <TableSortIcon sortConfig={invoiceSortConfig} colKey="dueDate" />
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterCol(activeFilterCol === 'dueDate' ? null : 'dueDate');
                        }}
                        className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${colFilters.dueDate ? 'text-sky-600' : 'text-slate-400'
                          }`}
                      >
                        <Filter className="w-3 h-3" />
                      </button>
                    </div>
                    {activeFilterCol === 'dueDate' && (
                      <CommonTableColumnFilter
                        columnKey="dueDate"
                        title="Due date"
                        filterType="date"
                        currentFilter={colFilters.dueDate}
                        onApply={(filterObj) => setColFilters({ ...colFilters, dueDate: filterObj })}
                        onClear={() => {
                          const next = { ...colFilters };
                          delete next.dueDate;
                          setColFilters(next);
                        }}
                        onClose={() => setActiveFilterCol(null)}
                      />
                    )}
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-700 text-center relative group">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        onClick={() => handleInvoiceSort('status')}
                        className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1 select-none"
                        title="Sort by Status"
                      >
                        Status
                        <TableSortIcon sortConfig={invoiceSortConfig} colKey="status" />
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterCol(activeFilterCol === 'status' ? null : 'status');
                        }}
                        className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${colFilters.status ? 'text-sky-600' : 'text-slate-400'
                          }`}
                      >
                        <Filter className="w-3 h-3" />
                      </button>
                    </div>
                    {activeFilterCol === 'status' && (
                      <CommonTableColumnFilter
                        columnKey="status"
                        title="Status"
                        filterType="multiselect"
                        options={['Paid', 'Unpaid', 'Partial', 'Overdue', 'Cancelled']}
                        currentFilter={colFilters.status}
                        onApply={(filterObj) => setColFilters({ ...colFilters, status: filterObj })}
                        onClear={() => {
                          const next = { ...colFilters };
                          delete next.status;
                          setColFilters(next);
                        }}
                        onClose={() => setActiveFilterCol(null)}
                      />
                    )}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-slate-700 text-center">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <InvoiceTableSkeletonRows count={6} />
                ) : paginatedItems.length > 0 ? (
                  <>
                  {visibleRows.map((row, idx) => (
                    <tr
                      key={`${row.id != null ? row.id : 'inv'}-${idx}`}
                      onDoubleClick={() => handleViewEdit(row)}
                      className="hover:bg-sky-50/60 transition cursor-pointer select-none group"
                      title="Double-click to view and edit this sale invoice"
                    >
                      <td className="py-3 px-3 text-slate-500 border-r border-slate-100">{row.date}</td>
                      <td className="py-3 px-3 font-mono font-bold text-sky-600 border-r border-slate-100">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="group-hover:underline">{row.docNo || row.invoiceNum}</span>
                          {(row.firmName || row.businessName) && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-purple-50 text-purple-700 border border-purple-200"
                              title={`Firm: ${row.firmName || row.businessName}`}
                            >
                              {row.firmName || row.businessName}
                            </span>
                          )}
                          {irnOf(row) && (
                            <span
                              data-testid="irn-chip"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-purple-50 text-[#753c8d] border border-purple-200"
                              title={`e-Invoice IRN: ${irnOf(row)}`}
                            >
                              <Sparkles className="w-2.5 h-2.5 text-purple-600" />
                              <span>e-Invoice (IRN)</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-800 border-r border-slate-100">{row.party || row.customerName}</td>
                      <td className="py-3 px-3 text-slate-600 border-r border-slate-100">{row.transaction || row.type || 'Sale'}</td>
                      <td className="py-3 px-3 text-slate-600 border-r border-slate-100">{row.paymentType || row.paymentMode || 'Cash'}</td>
                      <td className="py-3 px-3 text-right font-bold text-slate-900 border-r border-slate-100">₹ {Number(row.total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      <td className="py-3 px-3 text-right font-bold text-amber-600 border-r border-slate-100">₹ {Number(row.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      <td className="py-3 px-3 text-slate-500 border-r border-slate-100">{row.dueDate || row.date || '-'}</td>
                      <td className="py-3 px-3 text-center border-r border-slate-100">
                        <span
                          data-testid="invoice-status"
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${row.status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-700'
                            : row.status === 'Partial'
                              ? 'bg-amber-100 text-amber-700'
                              : row.status === 'Cancelled'
                                ? 'bg-slate-200 text-slate-600'
                                : row.status === 'Unpaid'
                                  ? 'bg-sky-100 text-sky-700'
                                  : 'bg-rose-100 text-rose-700'
                            }`}
                        >
                          {row.status || 'Unpaid'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center" onDoubleClick={(e) => e.stopPropagation()}>
                        <CommonTableRowActions
                          row={row}
                          {...menuPropsFor(row)}
                          onViewEdit={() => handleViewEdit(row)}
                          onGenerateEInvoice={() => handleGenerateEInvoice(row)}
                          onReceivePayment={() => handleReceivePayment(row)}
                          onConvertToReturn={() => handleConvertToReturn(row)}
                          onPreviewDeliveryChallan={() => handlePreviewDeliveryChallan(row)}
                          onCancelInvoice={() => handleCancelInvoice(row)}
                          onDelete={() => handleDelete(row)}
                          onDuplicate={() => handleDuplicate(row)}
                          onOpenPdf={() => handleOpenPdf(row)}
                          onShare={(channel) => handleShare(channel, row)}
                          onPreview={() => handlePreview(row)}
                          onPrint={() => handleDirectPrintOrPdf(row)}
                          onViewHistory={() => handleViewHistory(row)}
                        />
                      </td>
                    </tr>
                  ))}
                  {hasMoreRows && (
                    <tr ref={moreRowsRef} data-testid="invoice-rows-more">
                      <td colSpan={10} className="py-3 text-center text-xs text-slate-500">
                        Showing {visibleRows.length.toLocaleString('en-IN')} of {paginatedItems.length.toLocaleString('en-IN')} invoices.{' '}
                        <button type="button" onClick={showMoreRows} className="font-semibold text-sky-700 hover:underline cursor-pointer">
                          Show more
                        </button>
                      </td>
                    </tr>
                  )}
                  </>
                ) : (
                  <tr>
                    <td colSpan={10} className="py-20 text-center bg-white">
                      <div className="flex flex-col items-center justify-center space-y-3">
                        <div className="w-20 h-20 rounded-full bg-sky-50 flex items-center justify-center">
                          <Sparkles className="w-8 h-8 text-sky-400" />
                        </div>
                        <h3 className="text-sm font-bold text-slate-700">No matching sale invoices found</h3>
                        <p className="text-xs text-slate-400 max-w-sm">
                          Try adjusting your filters, date range, or search term to see results.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setColFilters({});
                            setSearchTerm('');
                            setFilterPeriod('All Sale Invoices');
                            setStartDate(null);
                            setEndDate(null);
                            setDateRange('All Dates');
                          }}
                          className="text-xs text-blue-600 hover:text-blue-700 font-semibold underline cursor-pointer"
                        >
                          Reset All Filters
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* 6. Dynamic Table Pagination & Range Toolbar */}
          <div className="border-t border-slate-200 bg-slate-50/75 px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs font-sans select-none">
            {/* Left: Summary Count & Custom Range Badge */}
            <div className="flex items-center gap-2.5 flex-wrap">
              {isLoading ? (
                <span className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-36 bg-slate-200/80 rounded animate-pulse inline-block" />
                </span>
              ) : (
                <span className="text-slate-600 font-medium">
                  Showing <strong className="text-slate-900 font-bold">{displayStartRow}</strong> to{' '}
                  <strong className="text-slate-900 font-bold">{displayEndRow}</strong> of{' '}
                  <strong className="text-slate-900 font-bold">{totalItemsCount}</strong> invoices
                </span>
              )}
              {!isLoading && allRecords.length !== totalItemsCount && (
                <span className="text-slate-400 text-[11px]">
                  (filtered from {allRecords.length} total)
                </span>
              )}
              {isCustomRangeActive && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-[#753c8d] border border-purple-200 shadow-2xs">
                  <span>Custom Range: {displayStartRow}-{displayEndRow}</span>
                  <button
                    type="button"
                    onClick={handleResetPagination}
                    className="hover:text-purple-900 p-0.5 rounded-full hover:bg-purple-200 transition cursor-pointer"
                    title="Reset to standard pagination"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {paginatedItems.length > 0 && (
                <span className="hidden xl:inline-flex items-center gap-1.5 pl-3 border-l border-slate-300 text-[11px] text-slate-500">
                  <span>Page Total:</span>
                  <strong className="text-slate-800 font-bold">
                    ₹ {pageTotalSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </strong>
                </span>
              )}
            </div>

            {/* Center: Rows Per Page Selector & Custom Range Button */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-slate-500 font-medium text-[11px]">Rows per page:</span>
              <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs">
                {[10, 25, 50, 100].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      setIsCustomRangeActive(false);
                      setPageSize(sz);
                      setCurrentPage(1);
                    }}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition cursor-pointer ${!isCustomRangeActive && pageSize === sz
                      ? 'bg-[#753c8d] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                  >
                    {sz}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomRangeActive(false);
                    setPageSize('all');
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition cursor-pointer ${!isCustomRangeActive && pageSize === 'all'
                    ? 'bg-[#753c8d] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                >
                  All
                </button>
              </div>

              {/* Custom Range Configure Button */}
              <button
                type="button"
                onClick={() => setIsCustomRangeModalOpen(true)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg border transition cursor-pointer ${isCustomRangeActive
                  ? 'bg-purple-50 text-[#753c8d] border-[#753c8d]/40 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                  }`}
                title="Configure custom range or custom rows per page"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Custom Range</span>
              </button>
            </div>

            {/* Right: Page Navigation Controls & Jump to Page */}
            {!isCustomRangeActive && totalPages > 1 && (
              <div className="flex items-center gap-2 flex-wrap">
                {/* First & Previous Page Buttons */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage(1)}
                    title="First Page"
                    className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    title="Previous Page"
                    className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Numeric Page Buttons */}
                <div className="flex items-center gap-1">
                  {getPageNumbers().map((num, idx) =>
                    num === '...' ? (
                      <span key={`ellipsis-${idx}`} className="px-1 text-slate-400 font-bold">
                        …
                      </span>
                    ) : (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setCurrentPage(num)}
                        className={`min-w-[28px] h-7 px-1.5 text-xs font-bold rounded-md transition cursor-pointer flex items-center justify-center ${currentPage === num
                          ? 'bg-[#753c8d] text-white shadow-xs'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                      >
                        {num}
                      </button>
                    )
                  )}
                </div>

                {/* Next & Last Page Buttons */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    title="Next Page"
                    className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage(totalPages)}
                    title="Last Page"
                    className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Jump To Page Box */}
                <form onSubmit={handleJumpPage} className="flex items-center gap-1 pl-2 border-l border-slate-300">
                  <span className="text-slate-500 text-[11px]">Go to:</span>
                  <input
                    type="number"
                    min="1"
                    max={totalPages}
                    value={jumpPageInput}
                    onChange={(e) => setJumpPageInput(e.target.value)}
                    placeholder={String(currentPage)}
                    className="w-11 text-center bg-white border border-slate-300 rounded px-1 py-1 text-xs font-bold text-slate-800 outline-none focus:border-[#753c8d]"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 text-[11px] font-bold bg-slate-200 hover:bg-slate-300 text-slate-700 rounded transition cursor-pointer"
                  >
                    Go
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Custom Range & Pagination Modal */}
      {isCustomRangeModalOpen && (
        <div className="fixed inset-0 z-99999 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-[#753c8d] to-[#592c6d] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4" />
                <h3 className="font-bold text-sm">Invoice List Range & Pagination</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCustomRangeModalOpen(false)}
                className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Tabs: Custom Row Slice vs Custom Page Size */}
            <div className="p-5 space-y-4">
              <div className="flex border-b border-slate-200">
                <button
                  type="button"
                  onClick={() => setCustomRangeTab('slice')}
                  className={`flex-1 py-2 text-xs font-bold border-b-2 text-center transition cursor-pointer ${customRangeTab === 'slice'
                    ? 'border-[#753c8d] text-[#753c8d]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                  Custom Row Range (Row X to Y)
                </button>
                <button
                  type="button"
                  onClick={() => setCustomRangeTab('size')}
                  className={`flex-1 py-2 text-xs font-bold border-b-2 text-center transition cursor-pointer ${customRangeTab === 'size'
                    ? 'border-[#753c8d] text-[#753c8d]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                  Custom Page Size
                </button>
              </div>

              {customRangeTab === 'slice' ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Display a specific contiguous slice of invoice records (e.g. from row 1 to row 25) directly in the table:
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">From Row #</label>
                      <input
                        type="number"
                        min="1"
                        max={totalItemsCount || 1}
                        value={customRangeFrom}
                        onChange={(e) => setCustomRangeFrom(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#753c8d] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">To Row #</label>
                      <input
                        type="number"
                        min="1"
                        max={totalItemsCount || 1}
                        value={customRangeTo}
                        onChange={(e) => setCustomRangeTo(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#753c8d] focus:bg-white"
                      />
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-500 space-y-1">
                    <div>Total available matching invoices: <strong className="text-slate-800 font-bold">{totalItemsCount}</strong></div>
                    <div>Target display slice: <strong className="text-purple-700 font-bold">{customRangeFrom} - {Math.min(Number(customRangeTo), totalItemsCount)}</strong> ({Math.max(0, Math.min(Number(customRangeTo), totalItemsCount) - Number(customRangeFrom) + 1)} rows)</div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Specify an arbitrary number of rows to show per page:
                  </p>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Invoices Per Page</label>
                    <input
                      type="number"
                      min="1"
                      max={totalItemsCount || 500}
                      value={customPageSizeInput}
                      onChange={(e) => setCustomPageSizeInput(e.target.value)}
                      placeholder="e.g. 15, 30, 75"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#753c8d] focus:bg-white"
                    />
                  </div>
                  <div className="flex gap-2">
                    {[15, 30, 40, 60].map((quick) => (
                      <button
                        key={quick}
                        type="button"
                        onClick={() => setCustomPageSizeInput(String(quick))}
                        className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                      >
                        {quick} rows
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleResetPagination}
                  className="px-3 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                >
                  Reset Defaults
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCustomRangeModalOpen(false)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (customRangeTab === 'slice') {
                        handleApplyCustomRangeSlice();
                      } else {
                        handleApplyCustomPageSize();
                      }
                    }}
                    className="px-4 py-2 text-xs font-bold bg-[#753c8d] hover:bg-[#632d78] text-white rounded-lg shadow-sm transition cursor-pointer"
                  >
                    Apply Range
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Feedback Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-999999 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-150 border border-slate-700">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 2. Modal: Receive Payment */}
      {activeModal === 'payment' && selectedInvoice && (
        <div className="fixed inset-0 z-[99999] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
            <div className="bg-[#753c8d] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <span>Receive Payment for {selectedInvoice.docNo || selectedInvoice.id}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-700">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Party:</span>
                  <span className="font-semibold text-slate-900">{selectedInvoice.party || selectedInvoice.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Invoice Amount:</span>
                  <span className="font-bold text-slate-900">₹ {Number(selectedInvoice.total).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Already Received:</span>
                  <span className="font-semibold text-emerald-700">₹ {Number(selectedInvoice.received || 0).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5">
                  <span className="text-slate-700 font-bold">Outstanding Balance:</span>
                  <span className="font-bold text-amber-600">₹ {Number(selectedInvoice.balance).toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide mb-1.5">
                  Amount Received (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  max={round2(selectedInvoice.balance)}
                  step="0.01"
                  value={paymentAmountInput}
                  onChange={(e) => setPaymentAmountInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#753c8d]/30 focus:border-[#753c8d]"
                  placeholder="Enter received amount"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide mb-1.5">
                  Payment Mode
                </label>
                <select
                  value={paymentModeInput}
                  onChange={(e) => setPaymentModeInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#753c8d]/30"
                >
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer (NEFT/IMPS)</option>
                  <option value="Cheque">Cheque</option>
                  <option value="UPI">UPI / QR</option>
                  {bankAccounts.length > 0 && (
                    <optgroup label="Bank Accounts">
                      {bankAccounts.map((acc) => (
                        <option key={acc.id} value={encodeBankAccountMode(acc.id)}>
                          {formatBankAccountLabel(acc)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {paymentModeInput === 'Cheque' && (
                <div className="space-y-1 animate-in fade-in duration-150">
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                    Cheque Reference No. *
                  </label>
                  <input
                    type="text"
                    value={paymentChequeRefNo}
                    onChange={(e) => setPaymentChequeRefNo(e.target.value)}
                    placeholder="Enter Cheque / Ref No."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#753c8d]/30 font-mono"
                  />
                </div>
              )}

              {/* Collect online: Razorpay UPI QR on the Super Admin's account, for the invoice's balance */}
              <InvoicePaymentQrPanel
                invoice={selectedInvoice}
                compact
                onMessage={triggerToast}
                onPaid={async () => {
                  await salesStorage.syncFromBackend(true);
                  refreshInvoicesFromStore();
                  setActiveModal(null);
                }}
              />

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPayment}
                  disabled={isSavingPayment}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer transition shadow-xs flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Check className="w-4 h-4" />
                  <span>{isSavingPayment ? 'Recording…' : 'Record Payment'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}



      {/* 3. Modal: View History (Audit Trail) */}
      {activeModal === 'history' && selectedInvoice && (
        <div className="fixed inset-0 z-[99999] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Calendar className="w-4 h-4 text-sky-400" />
                <span>Audit & Transaction History — {selectedInvoice.docNo || selectedInvoice.id}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-700">
              {historyState.loading && <div className="text-slate-500" data-testid="history-loading">Loading history…</div>}
              {!historyState.loading && historyState.error && (
                <div className="text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2" data-testid="history-error">{historyState.error}</div>
              )}
              {!historyState.loading && !historyState.error && historyState.entries.length === 0 && (
                <div className="text-slate-500">No events recorded for this invoice yet.</div>
              )}
              {!historyState.loading && historyState.entries.length > 0 && (
                <ol className="relative border-l-2 border-slate-200 pl-4 space-y-4 ml-2 max-h-[55vh] overflow-y-auto" data-testid="history-list">
                  {historyState.entries.map((e, i) => (
                    <li key={`${e.action}-${e.at}-${i}`} className="relative">
                      <div className={`absolute -left-[23px] top-0 w-3.5 h-3.5 rounded-full border-2 border-white ${HISTORY_DOT[e.action] || 'bg-slate-400'}`} />
                      <div className="font-bold text-slate-800">{HISTORY_LABEL[e.action] || e.action}</div>
                      <div className="text-[11px] text-slate-500">
                        {e.at ? new Date(e.at).toLocaleString('en-IN') : 'Time not recorded'} • {e.actorName || 'Unknown user'}
                        {e.derived ? ' • from the invoice record' : ''}
                      </div>
                      {historyDetail(e) && <div className="text-[11px] text-slate-600 mt-0.5">{historyDetail(e)}</div>}
                    </li>
                  ))}
                </ol>
              )}

              <div className="flex items-center justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold cursor-pointer"
                >
                  Close History
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Modal: Invoice Preview */}
      {activeModal === 'previewInvoice' && selectedInvoice && (
        <DocumentPreviewModal
          data={selectedInvoice}
          type="sale"
          onClose={() => setActiveModal(null)}
          aside={!isCancelledInvoice(selectedInvoice) && (
            <InvoicePaymentQrPanel
              invoice={selectedInvoice}
              onMessage={triggerToast}
              onQrImage={(dataUrl, amount) =>
                setSelectedInvoice((prev) => (prev && prev.id === selectedInvoice.id
                  ? { ...prev, paymentQrDataUrl: dataUrl || undefined, paymentQrAmount: dataUrl ? amount : undefined }
                  : prev))
              }
              onPaid={async () => {
                await salesStorage.syncFromBackend(true);
                refreshInvoicesFromStore();
              }}
            />
          )}
        />
      )}

      {/* 5. Modal: Preview Delivery Challan */}
      {activeModal === 'previewChallan' && selectedInvoice && (
        <div className="fixed inset-0 z-[99999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
            <div className="bg-sky-700 text-white px-5 py-3.5 flex items-center justify-between">
              <div className="font-bold text-sm">
                Delivery Challan Preview — against {selectedInvoice.docNo || selectedInvoice.id}
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-700">
              <div className="border border-slate-200 p-4 rounded-xl bg-slate-50/50 space-y-1.5" data-testid="challan-consignee">
                <div className="font-bold text-slate-500 uppercase text-[10px] tracking-wide">Consignee / Delivery Address</div>
                <div className="text-slate-800 font-semibold">{selectedInvoice.party || selectedInvoice.customerName}</div>
                <div className="text-slate-600 text-[11px] whitespace-pre-line">
                  {selectedInvoice.shippingAddress || selectedInvoice.billingAddress || 'Address not provided'}
                </div>
                {selectedInvoice.phone && <div className="text-slate-500 text-[11px]">Phone: {selectedInvoice.phone}</div>}
                <div className="text-slate-500 text-[11px]">Invoice date: {selectedInvoice.date || '-'}</div>
              </div>

              <table className="w-full text-left border border-slate-200 rounded-lg overflow-hidden" data-testid="challan-items">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="px-2.5 py-1.5 font-semibold">#</th>
                    <th className="px-2.5 py-1.5 font-semibold">Item</th>
                    <th className="px-2.5 py-1.5 font-semibold text-right">Qty</th>
                    <th className="px-2.5 py-1.5 font-semibold">Unit</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedInvoice.items || []).filter((it) => (it.item || it.name)).map((it, i) => (
                    <tr key={it.id || i} className="border-t border-slate-100">
                      <td className="px-2.5 py-1.5 text-slate-400">{i + 1}</td>
                      <td className="px-2.5 py-1.5 font-semibold text-slate-800">{it.item || it.name}</td>
                      <td className="px-2.5 py-1.5 text-right">{it.qty}</td>
                      <td className="px-2.5 py-1.5">{it.unit || 'NOS'}</td>
                    </tr>
                  ))}
                  {(selectedInvoice.items || []).length === 0 && (
                    <tr><td colSpan={4} className="px-2.5 py-3 text-center text-slate-400">No items on this invoice</td></tr>
                  )}
                </tbody>
              </table>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    printDocument(challanOf(selectedInvoice), 'challan');
                    setActiveModal(null);
                  }}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer transition shadow-xs flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Challan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. Side Drawer: Sale Invoice Settings Panel (matching  */}
      {isSettingsDrawerOpen && (
        <div className="fixed inset-0 z-[99999] flex justify-end">
          {/* Backdrop with realistic greyed tint */}
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] transition-opacity"
            onClick={() => setIsSettingsDrawerOpen(false)}
          />

          {/* Right Sliding Drawer */}
          <div className="relative w-full max-w-sm md:max-w-md bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-200 border-l border-slate-200">
            {/* Drawer Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-[15px] font-bold text-slate-800">
                Sale Invoice Settings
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

              {/* Setting Row: Due Dates & Payment Terms */}
              <div className="flex items-center justify-between py-2 border-b border-slate-100/80">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                  <span>Due Dates & Payment Terms</span>
                  <div className="relative group cursor-pointer inline-flex items-center">
                    <span className="w-3.5 h-3.5 rounded-full border border-slate-400 text-slate-500 text-[9px] flex items-center justify-center font-bold">
                      i
                    </span>
                    <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover:flex flex-col items-center z-50 w-48 p-2 bg-slate-800 text-white text-[10px] rounded shadow-lg">
                      Enable payment terms and track due dates on sale invoices
                    </div>
                  </div>
                </div>

                {/* iOS / Taxzilla Blue Pill Switch */}
                <button
                  type="button"
                  onClick={() => toggleSaleInvoiceSetting('dueDatesAndPaymentTerms')}
                  className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${saleInvoiceSettings.dueDatesAndPaymentTerms ? 'bg-[#0070e0]' : 'bg-slate-300'
                    }`}
                >
                  <div
                    className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform ${saleInvoiceSettings.dueDatesAndPaymentTerms ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>

              {/* Additional Sale Setting Row: Billing Name of Parties */}
              <div className="flex items-center justify-between py-2 border-b border-slate-100/80">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                  <span>Billing Name of Parties</span>
                  <div className="relative group cursor-pointer inline-flex items-center">
                    <span className="w-3.5 h-3.5 rounded-full border border-slate-400 text-slate-500 text-[9px] flex items-center justify-center font-bold">
                      i
                    </span>
                    <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover:flex flex-col items-center z-50 w-48 p-2 bg-slate-800 text-white text-[10px] rounded shadow-lg">
                      Separate business name and billing name on sale bills
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSaleInvoiceSetting('billingNameOfParties')}
                  className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${saleInvoiceSettings.billingNameOfParties ? 'bg-[#0070e0]' : 'bg-slate-300'
                    }`}
                >
                  <div
                    className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform ${saleInvoiceSettings.billingNameOfParties ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>

              {/* Additional Sale Setting Row: Customer PO Details */}
              <div className="flex items-center justify-between py-2 border-b border-slate-100/80">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                  <span>Customer PO Details</span>
                  <div className="relative group cursor-pointer inline-flex items-center">
                    <span className="w-3.5 h-3.5 rounded-full border border-slate-400 text-slate-500 text-[9px] flex items-center justify-center font-bold">
                      i
                    </span>
                    <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover:flex flex-col items-center z-50 w-48 p-2 bg-slate-800 text-white text-[10px] rounded shadow-lg">
                      Record PO number and date received from buyers
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSaleInvoiceSetting('customersPoDetails')}
                  className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${saleInvoiceSettings.customersPoDetails ? 'bg-[#0070e0]' : 'bg-slate-300'
                    }`}
                >
                  <div
                    className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform ${saleInvoiceSettings.customersPoDetails ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>

              {/* Additional Sale Setting Row: Terms & Conditions */}
              <div className="flex items-center justify-between py-2 border-b border-slate-100/80">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                  <span>Terms & Conditions</span>
                  <div className="relative group cursor-pointer inline-flex items-center">
                    <span className="w-3.5 h-3.5 rounded-full border border-slate-400 text-slate-500 text-[9px] flex items-center justify-center font-bold">
                      i
                    </span>
                    <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover:flex flex-col items-center z-50 w-48 p-2 bg-slate-800 text-white text-[10px] rounded shadow-lg">
                      Print default terms and declaration on invoice footer
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSaleInvoiceSetting('termsAndConditions')}
                  className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${saleInvoiceSettings.termsAndConditions ? 'bg-[#0070e0]' : 'bg-slate-300'
                    }`}
                >
                  <div
                    className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform ${saleInvoiceSettings.termsAndConditions ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>
            </div>

            {/* Drawer Footer with 'More Settings' button */}
            <div className="p-4 border-t border-slate-100 bg-[#fbfbfb] flex items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  setIsSettingsDrawerOpen(false);
                  if (onNavigateToSettings) {
                    onNavigateToSettings();
                  }
                }}
                className="flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-slate-900 transition cursor-pointer py-1 px-3 rounded hover:bg-slate-100"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500" />
                <span>More Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Table Print Options Modal (Select Print Options & Preview PDF Workflow) */}
      <TablePrintOptionsModal
        isOpen={isTablePrintModalOpen}
        onClose={() => setIsTablePrintModalOpen(false)}
        reportTitle="Sale Report"
        records={filteredItems}
        totalAmount={totalSalesSum}
      />
    </div>
  );
}