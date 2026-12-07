import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  Filter,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { EINVOICE_DISABLED_REASON } from '../../../config/featureFlags';
import { createPortal } from 'react-dom';
import TableSkeletonRows from '../../common/TableSkeletonRows';
import { sortSalesRecords } from '../../../hooks/useSalesCollection';
import useFirmScopedCollection from '../../../hooks/useFirmScopedCollection';
import FirmFilter, { FirmFilterStatus } from '../../common/FirmFilter';
import useOtherFirmGuard from '../../../hooks/useOtherFirmGuard';
import { DocumentPreviewModal } from '../../../context/PreviewContext';
import useBankAccounts from '../../../hooks/useBankAccounts';
import { encodeBankAccountMode, formatBankAccountLabel, pickAccountForMode, toPaymentCode } from '../../../utils/paymentModes';
import {
  getLiveDatePresets,
  isDateInRange,
} from '../../../utils/dateUtils';
import api from '../../../services/api';
import accountsStorage from '../../../utils/accountsStorage';
import salesStorage from '../../../utils/salesStorage';
import CommonTableRowActions from '../../common/CommonTableRowActions';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import DatePeriodFilter from '../../common/DatePeriodFilter';
import DataPagination from '../../common/DataPagination';
import { challanOf, openDocumentPdf, printDocument } from '../../../documents/documentService';
import TablePrintOptionsModal from '../../common/TablePrintOptionsModal';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

const isUuid = (val) => /^[0-9a-fA-F-]{36}$/.test(String(val || ''));

const formatDateInput = (d) => {
  if (!d) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
};

export default function PurchaseBillsView({ onNavigateToCreatePurchase }) {
  const bankAccounts = useBankAccounts();
  // Loads on open, follows every update (incl. the consolidated sync / firm switch) and refreshes on tab return.
  // Firm filter: the active firm (default) reads salesStorage; All Firms / another firm loads that scope from the server.
  const [records, setRecords, isLoadingRecords, syncError, firmFilter] = useFirmScopedCollection(
    () => salesStorage.getPurchaseBills(),
    [salesStorage.KEYS.PURCHASE_BILLS],
    null,
    'purchase',
  );
  // Rows of another firm (All Firms / other-firm view) open only after switching the active firm to it.
  const { guard: guardFirm, dialog: firmSwitchDialog } = useOtherFirmGuard();
  const handleViewEdit = (row = null) => guardFirm(row, () => openHandleViewEditInActiveFirm(row));
  // Skeleton rows until the first backend response arrives (cached rows show at once instead).
  const showSkeleton = isLoadingRecords && records.length === 0;

  // Modals & Action State
  const [activeModal, setActiveModal] = useState(null); // 'einvoice' | 'payment' | 'challan' | 'history' | 'preview'
  const [isTablePrintModalOpen, setIsTablePrintModalOpen] = useState(false);
  const [selectedBill, setSelectedBill] = useState(null);
  const [toastMessage, setToastMessage] = useState('');
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [paymentModeInput, setPaymentModeInput] = useState('Cash');
  const [paymentChequeRefNo, setPaymentChequeRefNo] = useState('');
  const [paymentDateInput, setPaymentDateInput] = useState('');
  const [paymentNotesInput, setPaymentNotesInput] = useState('');
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [historyList, setHistoryList] = useState([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyNewNote, setHistoryNewNote] = useState('');

  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // 1. View / Edit
  const openHandleViewEditInActiveFirm = (row) => {
    salesStorage.setActiveEditPurchase(row);
    if (onNavigateToCreatePurchase) {
      onNavigateToCreatePurchase(row);
    }
  };

  // 2. View e-Invoice. Never invents an IRN: there is no government portal connection yet.
  const handleGenerateEInvoice = (row) => {
    if (!row?.irn && !salesStorage.getEInvoice(row?.id)) {
      triggerToast(EINVOICE_DISABLED_REASON);
      return;
    }
    setSelectedBill(row);
    setActiveModal('einvoice');
  };

  // 3. Receive Payment / Record Payment
  const handleReceivePayment = (row) => {
    setSelectedBill(row);
    setPaymentAmountInput(String(row?.balance ?? row?.total ?? '0'));
    setPaymentModeInput('Cash');
    setPaymentChequeRefNo('');
    setPaymentDateInput(formatDateInput(new Date()));
    setPaymentNotesInput('');
    setActiveModal('payment');
  };

  const handleConfirmPayment = async () => {
    if (!selectedBill || isSavingPayment) return;
    const paidAmt = parseFloat(paymentAmountInput) || 0;
    if (paidAmt <= 0) {
      alert('Please enter a valid payment amount greater than zero.');
      return;
    }

    const billTotal = Number(selectedBill.total || 0);
    const currentRec = Number(selectedBill.receivedPaid ?? selectedBill.paidAmount ?? 0);
    const balanceDue = Number(selectedBill.balance ?? Math.max(0, billTotal - currentRec));
    const isUuid = (val) => /^[0-9a-fA-F-]{36}$/.test(String(val || ''));

const formatDateInput = (d) => {
  if (!d) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
};
    const billIsServerBacked = isUuid(selectedBill.id);

    if (billIsServerBacked && paidAmt > balanceDue + 0.005) {
      alert(`Amount cannot exceed the balance due (₹ ${balanceDue.toLocaleString('en-IN')}).`);
      return;
    }
    if (billIsServerBacked && !isUuid(selectedBill.partyId)) {
      alert('Link a vendor/party to this bill to record a payment against it.');
      return;
    }

    const docLabel = selectedBill.billNumber || selectedBill.billNo || selectedBill.docNo || selectedBill.id;
    setIsSavingPayment(true);
    try {
      if (billIsServerBacked) {
        const toIsoDate = (raw) => {
          const s = String(raw || '').trim();
          const parts = s.split(/[-/]/);
          if (parts.length === 3) {
            if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
            return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
          }
          return new Date().toISOString().slice(0, 10);
        };
        const accounts = accountsStorage.getAccounts() || [];
        const targetAcc = pickAccountForMode(accounts, paymentModeInput);
        const nextPayNo = salesStorage.getNextPaymentOutRawNumber ? salesStorage.getNextPaymentOutRawNumber() : '1';
        const modeCode = toPaymentCode(paymentModeInput);
        await api.payments.create({
          direction: 'OUT',
          partyId: selectedBill.partyId,
          accountId: targetAcc?.id || null,
          date: toIsoDate(paymentDateInput),
          amount: paidAmt,
          mode: modeCode,
          reference: `${nextPayNo} | ${docLabel}${paymentModeInput === 'Cheque' && paymentChequeRefNo ? ` | Chq ${paymentChequeRefNo}` : ''}`,
          notes: (paymentNotesInput || '').trim() || `Payment made against purchase bill ${docLabel}`,
          allocations: [{ transactionId: selectedBill.id, amount: paidAmt }],
        });
        accountsStorage.syncFromBackend().catch(() => {});
        await salesStorage.syncFromBackend(true);
        setRecords(salesStorage.getPurchaseBills());
      } else {
        const newRec = currentRec + paidAmt;
        const newBal = Math.max(0, billTotal - newRec);
        const newStatus = newBal === 0 ? 'Paid' : newRec > 0 ? 'Partial' : 'Unpaid';
        const updatedBill = {
          ...selectedBill,
          receivedPaid: newRec,
          paidAmount: newRec,
          received: newRec,
          balance: newBal,
          status: newStatus,
          paymentType: paymentModeInput,
          paymentMode: paymentModeInput,
          chequeRefNo: paymentModeInput === 'Cheque' ? paymentChequeRefNo : selectedBill.chequeRefNo,
        };
        await salesStorage.savePurchaseBill(updatedBill);
        setRecords(salesStorage.getPurchaseBills());
      }

      salesStorage.addHistory(selectedBill.id, {
        action: 'Payment Recorded',
        description: `Payment of ₹ ${paidAmt.toLocaleString('en-IN')} via ${paymentModeInput} ${paymentModeInput === 'Cheque' && paymentChequeRefNo ? `(Cheque: ${paymentChequeRefNo})` : ''}`,
      });

      triggerToast(`Payment of ₹ ${paidAmt.toLocaleString('en-IN')} recorded successfully!`);
      setActiveModal(null);
      setSelectedBill(null);
    } catch (err) {
      console.error('[PurchaseBillsView] Confirm payment failed:', err);
      alert(`Payment was NOT recorded: ${err?.message || 'Unable to record payment on server.'}`);
    } finally {
      setIsSavingPayment(false);
    }
  };

  // 4. Convert To Return
  const handleConvertToReturn = (row) => {
    const returnRecord = {
      id: Date.now(),
      refNo: `PR-${row.billNumber || row.billNo || Math.floor(100 + Math.random() * 900)}`,
      originalBillNo: row.billNumber || row.billNo,
      partyName: row.partyName || 'Vendor',
      party: row.partyName || 'Vendor',
      date: new Date().toLocaleDateString('en-GB'),
      categoryName: 'Purchase Return',
      type: 'Debit Note',
      total: row.total,
      receivedPaid: 0,
      balance: row.total,
      status: 'Unpaid',
      rows: row.rows || [],
    };
    try {
      sessionStorage.setItem('taxzilla_latest_purchase_return', JSON.stringify(returnRecord));
      const existingReturns = JSON.parse(sessionStorage.getItem('taxzilla_sale_returns') || '[]');
      sessionStorage.setItem('taxzilla_sale_returns', JSON.stringify([returnRecord, ...existingReturns]));
    } catch (e) {}
    salesStorage.addHistory(row.id, {
      action: 'Converted to Return',
      description: `Purchase Return ${returnRecord.refNo} drafted in SessionStorage`,
    });
    triggerToast(`Purchase Return / Debit Note ${returnRecord.refNo} generated and stored!`);
  };

  // 5. Preview Delivery Challan
  const handlePreviewDeliveryChallan = (row) => {
    setSelectedBill(row);
    try {
      sessionStorage.setItem(`taxzilla_challan_${row.id}`, JSON.stringify({
        challanNo: `DC-${row.billNumber || row.billNo || row.id}`,
        bill: row,
        date: row.date || new Date().toLocaleDateString('en-GB'),
        vehicleNo: row.vehicleNo || '',
      }));
    } catch (e) {}
    setActiveModal('challan');
  };

  // 6. Cancel Invoice
  const handleCancelBill = (row) => {
    const label = row.billNumber || row.billNo || row.id;
    if (window.confirm(`Are you sure you want to cancel purchase bill ${label}? Its number and record are kept; stock and supplier balance are reversed.`)) {
      const updated = salesStorage.cancelPurchaseBill(row.id);
      setRecords(updated);
      salesStorage.addHistory(row.id, {
        action: 'Bill Cancelled',
        description: 'Purchase bill marked as Cancelled',
      });
      triggerToast(`Purchase bill ${label} has been marked as Cancelled.`);
    }
  };

  // 7. Delete
  const handleDeletePurchase = (id) => {
    const itemToDelete = records.find((r) => r.id === id);
    const label = itemToDelete?.billNumber || itemToDelete?.billNo || id;
    if (window.confirm(`Are you sure you want to delete purchase bill ${label}?`)) {
      const updated = salesStorage.deletePurchaseBill(id);
      setRecords(updated);
      triggerToast('Purchase bill deleted successfully');
    }
  };

  // 8. Duplicate
  const handleDuplicate = async (row) => {
    // List rows carry no line items: copy the complete saved bill, never the row (that would save an empty bill).
    let source = row;
    if (salesStorage.needsFullDocument(row)) {
      try {
        source = { ...row, ...(await salesStorage.fetchFullDocument(salesStorage.resolveDocumentType(row) || 'PURCHASE_BILL', row.id)) };
      } catch (err) {
        triggerToast(`Could not load the bill to duplicate: ${err?.message || 'unknown error'}`);
        return;
      }
    }
    const nextId = Date.now();
    const newDocNum = salesStorage.getNextPurchaseBillNumber ? salesStorage.getNextPurchaseBillNumber() : `PUR-${Math.floor(1000 + Math.random() * 9000)}`;
    const duplicated = {
      ...source,
      linesLoaded: undefined,
      id: nextId,
      billNumber: newDocNum,
      billNo: newDocNum,
      date: new Date().toLocaleDateString('en-GB'),
      status: 'Unpaid',
      balance: row.total,
      receivedPaid: 0,
    };
    const updated = [duplicated, ...records];
    setRecords(updated);
    salesStorage.savePurchaseBill(duplicated);
    salesStorage.addHistory(nextId, {
      action: 'Bill Duplicated',
      description: `Duplicated from original bill ${row.billNumber || row.billNo || row.id}`,
    });
    triggerToast(`Duplicated purchase bill created as ${newDocNum}`);
  };

  // 9. Open PDF
  const handleOpenPdf = async (row) => {
    const result = await openDocumentPdf(row, 'purchase');
    if (result?.ok) salesStorage.addHistory(row.id, { action: 'PDF Exported', description: 'Opened the PDF' });
  };

  // 10. Preview
  const handlePreview = (row) => {
    setSelectedBill(row);
    setActiveModal('preview');
  };

  // 11. Print
  const handlePrintRow = (row) => printDocument(row, 'purchase');

  // 12. View History
  const handleViewHistory = async (row) => {
    setSelectedBill(row);
    setHistoryNewNote('');
    setActiveModal('history');
    const localHist = salesStorage.getHistory(row.id) || [];

    if (isUuid(row?.id)) {
      setIsHistoryLoading(true);
      setHistoryList(localHist);
      try {
        const serverEntries = await api.purchases.getBillHistory(row.id);
        const mappedServer = (Array.isArray(serverEntries) ? serverEntries : []).map((ev) => {
          const ts = ev.at || ev.timestamp;
          const desc = ev.details && typeof ev.details === 'object'
            ? Object.entries(ev.details).map(([k, v]) => `${k}: ${v}`).join(', ')
            : (ev.details || '');
          return {
            action: ev.action || ev.title || ev.eventType || 'Bill Event',
            timestamp: ts ? new Date(ts).toLocaleString('en-IN') : '',
            user: ev.actorName || ev.actor || 'System',
            description: desc,
          };
        });
        const merged = [...mappedServer, ...localHist];
        if (merged.length > 0) {
          setHistoryList(merged);
          setIsHistoryLoading(false);
          return;
        }
      } catch (err) {
        console.warn('[PurchaseBillsView] history API fallback:', err);
      }
      setIsHistoryLoading(false);
    }

    let hist = localHist;
    if (!hist || hist.length === 0) {
      hist = salesStorage.addHistory(row.id, {
        action: 'Bill Created',
        description: `Purchase Bill ${row.billNumber || row.billNo || row.id} created for ${row.partyName || 'Cash Purchase'}`,
      });
    }
    setHistoryList(hist);
  };

  const handleAddHistoryNote = () => {
    if (!selectedBill || !historyNewNote.trim()) return;
    const updated = salesStorage.addHistory(selectedBill.id, {
      action: 'User Note Added',
      description: historyNewNote.trim(),
    });
    setHistoryList((prev) => [updated[0], ...prev.filter((item) => !updated.some((u) => u === item))]);
    setHistoryNewNote('');
    triggerToast('Audit note saved');
  };
  const [searchTerm, setSearchTerm] = useState('');

  // Filters State
  const initialPresets = useMemo(() => getLiveDatePresets(), []);
  const [periodFilter, setPeriodFilter] = useState('This Month');
  const [startDate, setStartDate] = useState(initialPresets['This Month'].start);
  const [endDate, setEndDate] = useState(initialPresets['This Month'].end);
  const [dateRangeStr, setDateRangeStr] = useState(initialPresets['This Month'].range);

  const [supplierFilter, setSupplierFilter] = useState('All Suppliers');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [typeFilter, setTypeFilter] = useState('All Transaction');
  const [paymentFilter, setPaymentFilter] = useState('All Payment');

  // Column Filters & Sorting State
  const [colFilters, setColFilters] = useState({});
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [filterText, setFilterText] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  // Column Resizing State
  const [colWidths, setColWidths] = useState({
    idx: 45,
    date: 110,
    billNo: 110,
    partyName: 200,
    categoryName: 140,
    type: 120,
    total: 120,
    receivedPaid: 130,
    balance: 120,
    status: 110,
    actions: 140,
  });

  const resizingCol = useRef(null);
  const startX = useRef(0);
  const startWidth = useRef(0);

  // Inline Editing State
  const [editingCell, setEditingCell] = useState(null);
  const [editValue, setEditValue] = useState('');

  // --- 2. COLUMN RESIZING HANDLERS ---
  const handleMouseDownResize = (e, colKey) => {
    e.preventDefault();
    e.stopPropagation();
    resizingCol.current = colKey;
    startX.current = e.clientX;
    startWidth.current = colWidths[colKey] || 100;

    const handleMouseMove = (moveEvent) => {
      if (!resizingCol.current) return;
      const delta = moveEvent.clientX - startX.current;
      const newWidth = Math.max(50, startWidth.current + delta);
      setColWidths((prev) => ({
        ...prev,
        [resizingCol.current]: newWidth,
      }));
    };

    const handleMouseUp = () => {
      resizingCol.current = null;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  // --- 3. SORTING HANDLER (Ascending -> Descending -> Normal) ---
  const handleSort = (key) => {
    if (sortConfig.key !== key) {
      setSortConfig({ key, direction: 'asc' });
    } else if (sortConfig.direction === 'asc') {
      setSortConfig({ key, direction: 'desc' });
    } else if (sortConfig.direction === 'desc') {
      setSortConfig({ key: null, direction: null });
    } else {
      setSortConfig({ key, direction: 'asc' });
    }
  };

  // --- 4. FILTERING & SORTING COMPUTED DATA ---
  const activeRecords = records;

  const supplierOptions = useMemo(() => {
    return Array.from(
      new Set(records.map((r) => String(r.partyName || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const categoryOptions = useMemo(() => {
    return Array.from(
      new Set(records.map((r) => String(r.categoryName || r.category || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    periodFilter !== 'All Purchase Bills' ||
    supplierFilter !== 'All Suppliers' ||
    categoryFilter !== 'All Categories' ||
    typeFilter !== 'All Transaction' ||
    paymentFilter !== 'All Payment' ||
    Object.keys(colFilters).length > 0;

  const handleClearFilters = () => {
    setSearchTerm('');
    setPeriodFilter('All Purchase Bills');
    setStartDate(null);
    setEndDate(null);
    setDateRangeStr('All Dates');
    setSupplierFilter('All Suppliers');
    setCategoryFilter('All Categories');
    setTypeFilter('All Transaction');
    setPaymentFilter('All Payment');
    setColFilters({});
    setCurrentPage(1);
  };

  const filteredRecords = useMemo(() => {
    return activeRecords.filter((rec) => {
      // Global Search
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        const matchGlobal =
          (rec.partyName || '').toLowerCase().includes(query) ||
          (rec.billNo || rec.billNumber || '').toLowerCase().includes(query) ||
          (rec.categoryName || rec.category || 'General Purchase').toLowerCase().includes(query) ||
          (rec.type || 'Purchase Bill').toLowerCase().includes(query) ||
          (rec.firmName || rec.businessName || '').toLowerCase().includes(query) ||
          (rec.status || '').toLowerCase().includes(query);
        if (!matchGlobal) return false;
      }

      // Real Date Range Filter
      if (rec.date && (startDate || endDate) && periodFilter !== 'All Purchase Bills') {
        if (!isDateInRange(rec.date, startDate, endDate)) {
          return false;
        }
      }

      // Supplier Filter
      if (supplierFilter !== 'All Suppliers') {
        if (String(rec.partyName || '').trim() !== supplierFilter) return false;
      }

      // Category Filter
      if (categoryFilter !== 'All Categories') {
        const cat = String(rec.categoryName || rec.category || 'General Purchase').trim();
        if (cat !== categoryFilter) return false;
      }

      // Payment Status Filter
      if (paymentFilter !== 'All Payment') {
        if (paymentFilter === 'Unpaid/ Unused' && rec.status !== 'Unpaid') return false;
        if (paymentFilter === 'Partial' && rec.status !== 'Partial') return false;
        if (paymentFilter === 'Paid/ Used' && rec.status !== 'Paid') return false;
        if (paymentFilter === 'Cancelled' && rec.status !== 'Cancelled') return false;
      }

      // Type Filter
      if (typeFilter !== 'All Transaction' && rec.type) {
        const normalizedType = rec.type === 'PURCHASE_BILL' ? 'Purchase Bill' : rec.type;
        if (rec.type !== typeFilter && normalizedType !== typeFilter) return false;
      }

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

        if (!hasValue && !hasToValue && !hasMin && !hasMax && !hasSelected) continue;

        const cellRaw = col === 'categoryName'
          ? (rec.categoryName || rec.category || 'General Purchase')
          : (col === 'receivedPaid'
              ? (rec.receivedPaid ?? rec.paidAmount ?? rec.received ?? 0)
              : rec[col]);
        const cellStr = String(cellRaw || '').toLowerCase();
        const searchVal = String(value || '').toLowerCase();
        const catLower = String(category || '').toLowerCase();

        if (catLower === 'in' || hasSelected) {
          const allowed = selectedValues || String(value).split(',').map((s) => s.trim().toLowerCase());
          if (!allowed.some((v) => cellStr.includes(String(v).toLowerCase()))) {
            return false;
          }
        } else if (col === 'date' || col === 'dueDate') {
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
        } else if (['total', 'balance', 'paid', 'amount'].includes(col)) {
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
  }, [activeRecords, searchTerm, colFilters, supplierFilter, categoryFilter, typeFilter, paymentFilter, startDate, endDate, periodFilter]);

  const sortedRecords = useMemo(() => {
    return sortSalesRecords(filteredRecords, sortConfig);
  }, [filteredRecords, sortConfig]);

  // Aggregates
  const totalAmountSum = sortedRecords.reduce((sum, r) => sum + Number(r.total || 0), 0);
  const totalPaidSum = sortedRecords.reduce(
    (sum, r) => sum + Number(r.receivedPaid ?? r.paidAmount ?? r.received ?? 0),
    0
  );
  const totalBalanceSum = sortedRecords.reduce((sum, r) => sum + Number(r.balance || 0), 0);

  // Pagination & Range Controls
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const totalItemsCount = sortedRecords.length;
  const sizeNum = pageSize === 'all' ? (totalItemsCount || 1) : Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItemsCount / sizeNum));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);
  const startRow = (validPage - 1) * sizeNum;
  const endRow = Math.min(startRow + sizeNum, totalItemsCount);
  const pagedRecords = totalItemsCount > 0 ? sortedRecords.slice(startRow, endRow) : [];

  // Export & Print
  const handleExportCSV = () => {
    const headers = ['#', 'DATE', 'BILL NO.', 'PARTY NAME', 'CATEGORY NAME', 'TYPE', 'TOTAL', 'PAID', 'BALANCE', 'STATUS'];
    const rows = sortedRecords.map((r, i) => [
      i + 1,
      r.date,
      r.billNo,
      `"${r.partyName}"`,
      r.categoryName || r.category || 'General Purchase',
      r.type === 'PURCHASE_BILL' ? 'Purchase Bill' : (r.type || 'Purchase Bill'),
      r.total ?? 0,
      r.receivedPaid ?? r.paidAmount ?? r.received ?? 0,
      r.balance ?? 0,
      r.status,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'Purchase_Bills_Report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Inline Cell Editing
  const handleCellSave = (id, field) => {
    setRecords((prev) =>
      prev.map((r) => {
        if (r.id === id) {
          let val = editValue;
          if (['total', 'receivedPaid', 'balance'].includes(field)) {
            val = parseFloat(editValue) || 0;
          }
          return { ...r, [field]: val };
        }
        return r;
      })
    );
    setEditingCell(null);
  };

  // Header Cell Renderer
  const renderHeaderCell = (colKey, title, width, filterable = true) => {
    const isSorted = sortConfig.key === colKey;
    const hasFilter = Boolean(colFilters[colKey]);

    return (
      <th
        key={colKey}
        style={{ width: `${width}px`, minWidth: `${width}px` }}
        className="relative px-3 py-2.5 bg-slate-50 border-r border-b border-slate-200 text-slate-600 font-bold text-[11px] tracking-wider text-left select-none uppercase group"
      >
        <div className="flex items-center justify-between gap-1 overflow-hidden">
          <span
            onClick={() => handleSort(colKey)}
            className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1"
          >
            {title}
            {isSorted && (
              <span className="text-[#753c8d]">
                {sortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3 inline" /> : <ArrowDown className="w-3 h-3 inline" />}
              </span>
            )}
          </span>

          {filterable && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveFilterCol(activeFilterCol === colKey ? null : colKey);
                  setFilterText(colFilters[colKey] || '');
                }}
                className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                  hasFilter ? 'text-[#753c8d]' : 'text-slate-400 opacity-60 group-hover:opacity-100'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
              </button>

              {/* Header Filter Popup Menu */}
              {activeFilterCol === colKey && (
                <TableColumnFilterPopover
                  columnKey={colKey}
                  title={title}
                  filterType={colKey === 'date' ? 'date' : colKey === 'type' ? 'multiselect' : ['total', 'balance', 'receivedPaid'].includes(colKey) ? 'number' : 'text'}
                  currentFilter={
                    typeof colFilters[colKey] === 'object'
                      ? colFilters[colKey]
                      : { category: 'Contains', value: colFilters[colKey] || '' }
                  }
                  onApply={(filterObj) => {
                    setColFilters({ ...colFilters, [colKey]: filterObj });
                  }}
                  onClear={() => {
                    const newFilters = { ...colFilters };
                    delete newFilters[colKey];
                    setColFilters(newFilters);
                  }}
                  onClose={() => setActiveFilterCol(null)}
                />
              )}
            </div>
          )}
        </div>

        <div
          onMouseDown={(e) => handleMouseDownResize(e, colKey)}
          className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-[#753c8d]/50 z-10"
        />
      </th>
    );
  };

  return (
    <div className="flex-1 bg-[#F4F6F9] flex flex-col font-sans overflow-hidden">
      {/* 1. TOP APP HEADER BAR */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => {
          setSearchTerm(e.target.value);
          setCurrentPage(1);
        }}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      {/* 2. SCROLLABLE CONTENT SHELL MATCHING SALES DESIGN */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        <PageSectionHeader
          icon={ShoppingCart}
          title="Purchase Bills"
          description="Record purchase bills from suppliers and track what you owe them."
          actions={(
            <button
              type="button"
              onClick={onNavigateToCreatePurchase}
              className="bg-[#753c8d] hover:bg-[#5e2f73] text-white text-xs font-bold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add Purchase Bill</span>
            </button>
          )}
        />

        {/* FILTER TOOLBAR CARD */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4 shadow-2xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <DatePeriodFilter
                filterPeriod={periodFilter}
                setFilterPeriod={(p) => {
                  setPeriodFilter(p);
                  setCurrentPage(1);
                }}
                dateRange={dateRangeStr}
                setDateRange={setDateRangeStr}
                startDate={startDate}
                setStartDate={setStartDate}
                endDate={endDate}
                setEndDate={setEndDate}
                allPeriodLabel="All Purchase Bills"
              />

              {firmSwitchDialog}

              <select
                aria-label="Filter by supplier"
                value={supplierFilter}
                onChange={(e) => {
                  setSupplierFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 font-semibold text-xs outline-none focus:border-[#753c8d] cursor-pointer shadow-2xs max-w-[180px]"
              >
                <option value="All Suppliers">All Suppliers</option>
                {supplierOptions.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>

              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 font-semibold text-xs outline-none focus:border-[#753c8d] cursor-pointer shadow-2xs max-w-[170px]"
              >
                <option value="All Categories">All Categories</option>
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              <select
                aria-label="Filter by payment status"
                value={paymentFilter}
                onChange={(e) => {
                  setPaymentFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 font-semibold text-xs outline-none focus:border-[#753c8d] cursor-pointer shadow-2xs"
              >
                <option value="All Payment">All Payment Status</option>
                <option value="Unpaid/ Unused">Unpaid</option>
                <option value="Partial">Partial</option>
                <option value="Paid/ Used">Paid</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                aria-label="Filter by transaction type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 font-semibold text-xs outline-none focus:border-[#753c8d] cursor-pointer shadow-2xs"
              >
                <option value="All Transaction">All Transactions</option>
                <option value="Purchase Bill">Purchase Bill</option>
                <option value="Purchase">Purchase</option>
                <option value="Debit Note">Debit Note</option>
                <option value="Purchase Order">Purchase Order</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-[#753c8d] bg-[#f7effa] hover:bg-purple-100 border border-purple-200 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>

          <FirmFilterStatus loading={isLoadingRecords && !showSkeleton} error={firmFilter.scope ? syncError : null} />
        </div>

        {/* MAIN CONTENT WHITE CARD */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          {/* KPI SUMMARY STRIP MATCHING SALES */}
          <div className="p-4 pb-2">
            <div className="bg-purple-50/40 border border-purple-100 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Purchases ({totalItemsCount} {totalItemsCount === 1 ? 'bill' : 'bills'})
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  ₹ {totalAmountSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 text-xs">
                <div className="bg-white/90 border border-purple-100 rounded-lg px-3.5 py-2 min-w-[130px]">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Paid</div>
                  <div className="text-sm font-bold text-emerald-700 mt-0.5">
                    ₹ {totalPaidSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div className="bg-white/90 border border-purple-100 rounded-lg px-3.5 py-2 min-w-[130px]">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Payable Balance</div>
                  <div className="text-sm font-bold text-rose-600 mt-0.5">
                    ₹ {totalBalanceSum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* TABLE SEARCH & EXPORT TOOLBAR */}
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search bill no, supplier, category..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full border border-slate-300 rounded-full pl-9 pr-4 py-1.5 text-xs outline-none focus:border-[#753c8d] focus:ring-2 focus:ring-purple-100 bg-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCSV}
                title="Export Excel / CSV Report"
                className="flex items-center gap-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 font-semibold text-xs px-3 py-1.5 rounded-full transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Excel Report</span>
              </button>

              <button
                type="button"
                onClick={() => setIsTablePrintModalOpen(true)}
                title="Print Purchase Bills Report"
                className="flex items-center gap-1.5 text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 font-semibold text-xs px-3 py-1.5 rounded-full transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Print</span>
              </button>
            </div>
          </div>

          {syncError && records.length === 0 && !isLoadingRecords && (
            <div role="alert" className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center justify-between">
              <span>Could not load purchase bills: {syncError}</span>
              <button type="button" onClick={() => salesStorage.syncFromBackend(true)} className="font-bold underline cursor-pointer">Retry</button>
            </div>
          )}

          {/* MAIN DATA TABLE */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse table-fixed">
              <thead className="sticky top-0 z-20 bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th
                    style={{ width: `${colWidths.idx}px`, minWidth: `${colWidths.idx}px` }}
                    className="px-2 py-2.5 bg-slate-50 border-r border-b border-slate-200 text-slate-600 font-bold text-[11px] text-center select-none"
                  >
                    #
                  </th>
                  {renderHeaderCell('date', 'DATE', colWidths.date)}
                  {renderHeaderCell('billNo', 'BILL NO.', colWidths.billNo)}
                  {renderHeaderCell('partyName', 'PARTY NAME', colWidths.partyName)}
                  {renderHeaderCell('categoryName', 'CATEGORY NAME', colWidths.categoryName)}
                  {renderHeaderCell('type', 'TYPE', colWidths.type)}
                  {renderHeaderCell('total', 'TOTAL', colWidths.total)}
                  {renderHeaderCell('receivedPaid', 'PAID', colWidths.receivedPaid)}
                  {renderHeaderCell('balance', 'BALANCE', colWidths.balance)}
                  {renderHeaderCell('status', 'STATUS', colWidths.status)}
                  {renderHeaderCell('actions', 'ACTIONS', colWidths.actions, false)}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {showSkeleton ? (
                  <TableSkeletonRows columns={11} label="Loading purchase bills" />
                ) : pagedRecords.length > 0 ? (
                  pagedRecords.map((row, idx) => (
                    <tr
                      key={row.id || idx}
                      onDoubleClick={() => handleViewEdit(row)}
                      className="hover:bg-purple-50/50 transition-colors group cursor-pointer select-none"
                      title="Double-click to view and edit this purchase bill"
                    >
                      <td className="px-2 py-2.5 border-r border-slate-100 text-center text-slate-400 font-mono text-[11px]">
                        {startRow + idx + 1}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                        {row.date}
                      </td>
                      <td
                        onClick={() => handleViewEdit(row)}
                        className="px-3 py-2.5 border-r border-slate-100 text-[#753c8d] font-bold font-mono truncate hover:underline cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{row.billNo || row.billNumber}</span>
                          {(row.firmName || row.businessName) && (
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-purple-50 text-purple-700 border border-purple-200 font-sans"
                              title={`Firm: ${row.firmName || row.businessName}`}
                            >
                              {row.firmName || row.businessName}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-slate-800 font-bold truncate">
                        {row.partyName}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                        {row.categoryName || row.category || 'General Purchase'}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-slate-600 font-medium truncate">
                        {row.type === 'PURCHASE_BILL' ? 'Purchase Bill' : (row.type || 'Purchase Bill')}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-right font-bold text-slate-900 truncate">
                        ₹ {Number(row.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-right text-emerald-600 font-semibold truncate">
                        ₹ {Number(row.receivedPaid ?? row.paidAmount ?? row.received ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-right text-amber-600 font-bold truncate">
                        ₹ {Number(row.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-center truncate">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            row.status === 'Paid'
                              ? 'bg-emerald-100 text-emerald-700'
                              : row.status === 'Partial'
                              ? 'bg-amber-100 text-amber-700'
                              : row.status === 'Cancelled'
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {row.status || 'Unpaid'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center" onDoubleClick={(e) => e.stopPropagation()}>
                        <CommonTableRowActions
                          row={row}
                          docType="purchase"
                          onPrint={() => handlePrintRow(row)}
                          onViewEdit={() => handleViewEdit(row)}
                          onGenerateEInvoice={() => handleGenerateEInvoice(row)}
                          onReceivePayment={() => handleReceivePayment(row)}
                          onConvertToReturn={() => handleConvertToReturn(row)}
                          onPreviewDeliveryChallan={() => handlePreviewDeliveryChallan(row)}
                          onCancelInvoice={() => handleCancelBill(row)}
                          onDelete={() => handleDeletePurchase(row.id)}
                          onDuplicate={() => handleDuplicate(row)}
                          onOpenPdf={() => handleOpenPdf(row)}
                          onPreview={() => handlePreview(row)}
                          onViewHistory={() => handleViewHistory(row)}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={11} className="py-20 text-center bg-white">
                      <div className="flex flex-col items-center justify-center my-auto space-y-3">
                        <div className="w-20 h-20 rounded-full bg-purple-50 border border-purple-100 flex items-center justify-center">
                          <ShoppingBag className="w-8 h-8 text-[#753c8d]" />
                        </div>
                        <h3 className="text-sm font-bold text-slate-700">
                          {hasActiveFilters ? 'No matching purchase bills found' : 'No purchase bills recorded yet'}
                        </h3>
                        <p className="text-xs text-slate-400 max-w-sm">
                          {hasActiveFilters
                            ? 'Try adjusting your filters, date range, or search term to see results.'
                            : 'Record supplier purchase bills to track inventory inward, GST input credit, and payables.'}
                        </p>
                        <div className="flex items-center gap-3 pt-1">
                          {hasActiveFilters && (
                            <button
                              type="button"
                              onClick={handleClearFilters}
                              className="text-xs text-[#753c8d] hover:underline font-semibold cursor-pointer"
                            >
                              Reset All Filters
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={onNavigateToCreatePurchase}
                            className="bg-[#753c8d] hover:bg-[#5e2f73] text-white font-bold text-xs px-5 py-2 rounded-full shadow-sm transition cursor-pointer flex items-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Purchase Bill</span>
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <DataPagination
            currentPage={validPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={totalItemsCount}
            onPageChange={setCurrentPage}
            onPageSizeChange={(sz) => {
              setPageSize(sz);
              setCurrentPage(1);
            }}
            itemName="bills"
            isLoading={isLoadingRecords}
          />
        </div>
      </div>

      <TablePrintOptionsModal
        isOpen={isTablePrintModalOpen}
        onClose={() => setIsTablePrintModalOpen(false)}
        reportTitle="Purchase Bills Report"
        records={sortedRecords}
        totalAmount={totalAmountSum}
      />

      {/* ============================================================== */}
      {/* ACTION MODALS (ALL DATA STORED IN SESSIONSTORAGE) */}
      {/* ============================================================== */}

      {/* 1. Modal: Generate e-Invoice */}
      {activeModal === 'einvoice' && selectedBill &&
        createPortal(
          <div className="fixed inset-0 z-999999 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>Government e-Invoice System — {selectedBill.billNumber || selectedBill.billNo}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs text-slate-700">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-1.5 font-medium">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Bill Number:</span>
                    <span className="font-bold text-slate-900">{selectedBill.billNumber || selectedBill.billNo}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vendor / Supplier:</span>
                    <span className="font-semibold text-slate-800">{selectedBill.partyName || 'Cash Purchase'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vendor GSTIN:</span>
                    <span className="font-mono text-slate-800">{selectedBill.gstin || 'GSTIN not provided'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Bill Value:</span>
                    <span className="font-bold text-emerald-700">₹ {Number(selectedBill.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>

                {selectedBill.irn || salesStorage.getEInvoice(selectedBill.id) ? (
                  (() => {
                    const einv = salesStorage.getEInvoice(selectedBill.id) || {};
                    const irnVal = einv.irn || selectedBill.irn;
                    const ackVal = einv.ackNo || selectedBill.ackNo || '-';
                    const dateVal = einv.ackDate || '-';

                    return (
                      <div className="space-y-3 animate-in fade-in duration-150">
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-emerald-900">
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold text-xs">e-Invoice</div>
                          </div>
                        </div>

                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">IRN (Invoice Reference Number)</span>
                            <div className="font-mono text-[11px] text-slate-800 bg-white p-2 rounded border border-slate-200 break-all select-all flex items-center justify-between">
                              <span>{irnVal}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(irnVal);
                                  triggerToast('IRN copied to clipboard');
                                }}
                                className="text-sky-600 hover:text-sky-700 font-bold ml-2 text-[10px] shrink-0 cursor-pointer"
                              >
                                COPY
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div>
                              <span className="text-slate-500 block">Ack No:</span>
                              <span className="font-mono font-bold text-slate-800">{ackVal}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block">Ack Date:</span>
                              <span className="font-bold text-slate-800">{dateVal}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              const blob = new Blob([JSON.stringify(einv, null, 2)], { type: 'application/json' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `einvoice-${selectedBill.billNumber || selectedBill.id}.json`;
                              a.click();
                              triggerToast('Signed e-Invoice JSON downloaded');
                            }}
                            className="px-3.5 py-1.5 border border-slate-300 rounded-lg font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download JSON</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveModal(null)}
                            className="px-4 py-1.5 rounded-lg bg-slate-900 text-white font-bold hover:bg-slate-800 cursor-pointer"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    );
                  })()
                ) : null}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 2. Modal: Receive Payment / Record Payment */}
      {activeModal === 'payment' && selectedBill &&
        createPortal(
          <div className="fixed inset-0 z-999999 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className="bg-[#753c8d] text-white px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <CreditCard className="w-4 h-4 text-white" />
                  <span>Record Payment — {selectedBill.billNumber || selectedBill.billNo}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs text-slate-700">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vendor / Supplier:</span>
                    <span className="font-semibold text-slate-900">{selectedBill.partyName || 'Cash Purchase'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Bill Amount:</span>
                    <span className="font-bold text-slate-900">₹ {Number(selectedBill.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Already Paid:</span>
                    <span className="font-semibold text-emerald-700">₹ {Number(selectedBill.receivedPaid || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5">
                    <span className="text-slate-700 font-bold">Remaining Balance Due:</span>
                    <span className="font-bold text-rose-600 text-sm">₹ {Number(selectedBill.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide mb-1">
                    Amount Paid / Received (₹) *
                  </label>
                  <input
                    type="number"
                    value={paymentAmountInput}
                    onChange={(e) => setPaymentAmountInput(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#85c041]/30 focus:border-[#85c041]"
                    placeholder="Enter amount"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide mb-1">
                      Payment Date
                    </label>
                    <input
                      type="text"
                      value={paymentDateInput}
                      onChange={(e) => setPaymentDateInput(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#85c041]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide mb-1">
                      Payment Mode
                    </label>
                    <select
                      value={paymentModeInput}
                      onChange={(e) => setPaymentModeInput(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#85c041]/30 cursor-pointer"
                    >
                      <option value="Cash">Cash</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cheque">Cheque</option>
                      <option value="UPI">UPI / Online</option>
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
                      placeholder="e.g. CHQ-982341"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#85c041]/30 font-mono"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide mb-1">
                    Notes / Remarks
                  </label>
                  <input
                    type="text"
                    value={paymentNotesInput}
                    onChange={(e) => setPaymentNotesInput(e.target.value)}
                    placeholder="e.g. Cleared via vendor counter"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#85c041]/30"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSavingPayment}
                    onClick={handleConfirmPayment}
                    className={`px-5 py-2 rounded-lg text-white font-bold transition shadow-xs flex items-center gap-1.5 ${
                      isSavingPayment ? 'bg-slate-400 cursor-not-allowed' : 'bg-[#753c8d] hover:bg-[#5e2f73] cursor-pointer'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>{isSavingPayment ? 'Recording...' : 'Confirm & Record'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 3. Modal: Preview Delivery Challan / Inward Receipt */}
      {activeModal === 'challan' && selectedBill &&
        createPortal(
          <div className="fixed inset-0 z-999999 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className="bg-[#753c8d] text-white px-5 py-3.5 flex items-center justify-between">
                <div className="font-bold text-sm flex items-center gap-2">
                  <Truck className="w-4 h-4" />
                  <span>Delivery Challan / Goods Inward Note — DC-{selectedBill.billNumber || selectedBill.billNo || selectedBill.id}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs text-slate-700">
                <div className="border border-slate-200 p-4 rounded-xl bg-slate-50/50 space-y-2">
                  <div className="flex justify-between font-bold">
                    <span>Delivered From (Vendor):</span>
                    <span className="text-sky-700 font-mono">DC-{selectedBill.billNumber || selectedBill.id}</span>
                  </div>
                  <div className="text-slate-800 font-bold text-sm">{selectedBill.partyName || 'Cash Supplier'}</div>
                  <div className="text-slate-500 text-[11px]">Destination: {selectedBill.godown || 'Main Godown'}</div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                    <div>Vehicle No: <strong className="text-slate-800 font-mono">{selectedBill.vehicleNo || '-'}</strong></div>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-600 font-bold text-[10px] uppercase">
                      <tr>
                        <th className="p-2">#</th>
                        <th className="p-2">Item Description</th>
                        <th className="p-2 text-center">Count</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-center">Unit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(selectedBill.rows || []).map((itm, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="p-2 text-slate-400">{i + 1}</td>
                          <td className="p-2 font-semibold text-slate-800">{itm.item || 'Item'}</td>
                          <td className="p-2 text-center text-slate-600">{itm.count || '1'}</td>
                          <td className="p-2 text-right font-bold text-slate-900">{itm.qty || '1'}</td>
                          <td className="p-2 text-center text-slate-600">{itm.unit || 'NOS'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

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
                      printDocument(challanOf(selectedBill, { docNo: `DC-${selectedBill.billNumber || selectedBill.billNo || ''}`, docTitle: 'Goods Inward Note' }), 'challan');
                    }}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer transition shadow-xs flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Challan</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 5. Modal: Preview */}
      {activeModal === 'preview' && selectedBill && (
        <DocumentPreviewModal
          data={selectedBill}
          type="purchase"
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* 6. Modal: View History (Audit Trail) */}
      {activeModal === 'history' && selectedBill &&
        createPortal(
          <div className="fixed inset-0 z-999999 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]">
              <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Clock className="w-4 h-4 text-emerald-400" />
                  <span>Audit & Transaction History — {selectedBill.billNumber || selectedBill.billNo}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-700 flex-1">
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 text-[11px] text-slate-600 flex justify-between items-center">
                  <span>Party: <strong className="text-slate-900">{selectedBill.partyName || 'Cash'}</strong></span>
                  <span>Amount: <strong className="text-emerald-700 font-bold">₹ {Number(selectedBill.total || 0).toLocaleString('en-IN')}</strong></span>
                </div>

                {/* Audit Timeline */}
                {isHistoryLoading ? (
                  <div className="py-6 text-center text-xs text-slate-500">Loading audit trail...</div>
                ) : (
                  <div className="relative border-l-2 border-purple-200 pl-4 space-y-4 ml-2">
                    {historyList.map((entry, idx) => (
                      <div key={idx} className="relative">
                        <div className="absolute -left-[23px] top-0.5 w-3.5 h-3.5 rounded-full bg-[#753c8d] border-2 border-white shadow-xs" />
                        <div className="font-bold text-slate-900 text-xs">{entry.action}</div>
                        <div className="text-[11px] text-slate-500">{entry.timestamp} • By {entry.user || 'Admin'}</div>
                        {entry.description && (
                          <div className="text-[11px] text-slate-700 mt-0.5 bg-slate-50 p-2 rounded border border-slate-100 font-medium">{entry.description}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Add Custom Audit Note */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                    Add Internal Audit Note
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={historyNewNote}
                      onChange={(e) => setHistoryNewNote(e.target.value)}
                      placeholder="e.g. Verified goods receipt with warehouse supervisor"
                      className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:border-[#753c8d]"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddHistoryNote();
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleAddHistoryNote}
                      className="px-3 py-1.5 bg-[#753c8d] hover:bg-[#5e2f73] text-white font-bold rounded-lg text-xs cursor-pointer transition"
                    >
                      Add Note
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end p-4 border-t border-slate-100 bg-slate-50/50">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer text-xs"
                >
                  Close History
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Floating Toast Notification */}
      {toastMessage &&
        createPortal(
          <div className="fixed bottom-6 right-6 z-999999 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span>{toastMessage}</span>
          </div>,
          document.body
        )}
    </div>
  );
}
