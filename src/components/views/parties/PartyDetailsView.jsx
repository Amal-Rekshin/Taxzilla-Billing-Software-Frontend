import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  MoreVertical,
  Plus,
  Settings,
  Users
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { EINVOICE_DISABLED_REASON, isEInvoiceEnabled } from '../../../config/featureFlags';
import { useAuth } from '../../../context/AuthContext';
import useDebounce from '../../../hooks/useDebounce';
import useOtherFirmGuard from '../../../hooks/useOtherFirmGuard';
import { useTableSort } from '../../../hooks/useTableSort';
import api from '../../../services/api';
import { challanOf, openDocumentPdf, printDocument, printReport, tableDocument } from '../../../documents/documentService';
import { accountsStorage } from '../../../utils/accountsStorage';
import { getUserFriendlyErrorMessage } from '../../../utils/userFriendlyMessages';
import partiesStorage, { normalizePhoneForComparison } from '../../../utils/partiesStorage';
import {
  buildDuplicatePayload,
  buildPartyRowContext,
  buildPartyRowMenuConfig,
  cancelPartyTransactionApi,
  deletePartyTransactionApi,
  getSaleInvoiceActionBlock,
  isUuid,
  loadFullPartyTransaction,
} from '../../../utils/partyTransactionActions';
import { confirmInvoiceDelete } from '../../../utils/invoiceDeleteConfirm';
import { pickAccountForMode, toPaymentCode } from '../../../utils/paymentModes';
import salesStorage from '../../../utils/salesStorage';
import settingsStorage from '../../../utils/settingsStorage';
import TopNavbar from '../../common/TopNavbar';
import PartyLedgerTransactions from './PartyLedgerTransactions';
import PartyListSidebar from './PartyListSidebar';
import PartyModalDialog from './PartyModalDialog';
import PartySettingsDrawer from './PartySettingsDrawer';
import PartyTransactionModals from './PartyTransactionModals';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function PartyDetailsView({
  onNavigateToImportParties,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToReport,
  onNavigateToSettings,
}) {
  const auth = useAuth();
  const isReadOnly = Boolean(auth?.isPlanExpired || auth?.isReadOnlyMode);
  const readOnlyTooltip = "Your subscription has expired. Renew your plan to perform this action.";
  const { guard: guardFirm, dialog: switchFirmDialog } = useOtherFirmGuard();

  const [partySearchQuery, setPartySearchQuery] = useState('');
  const debouncedPartySearch = useDebounce(partySearchQuery, 250);
  const [txnSearchQuery, setTxnSearchQuery] = useState('');
  const [mobileView, setMobileView] = useState('list'); // 'list' | 'detail' for responsive screens
  const [showAddPartyModal, setShowAddPartyModal] = useState(false);
  const [showEditPartyModal, setShowEditPartyModal] = useState(false);
  const [showPartySettingsDrawer, setShowPartySettingsDrawer] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [showPartyFilterPopover, setShowPartyFilterPopover] = useState(false);
  const [showTxnSearch, setShowTxnSearch] = useState(false);
  const [toastState, setToastState] = useState({ message: '', isError: false });

  // Transaction row-action modal & busy states
  const [busyTxnIds, setBusyTxnIds] = useState({});
  const [activeTxnModal, setActiveTxnModal] = useState(null); // 'payment' | 'challan' | 'history' | null
  const [activeTxnContext, setActiveTxnContext] = useState(null);
  const [previewTxn, setPreviewTxn] = useState(null);
  const [paymentInEditData, setPaymentInEditData] = useState(null);
  const [paymentOutEditData, setPaymentOutEditData] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    amount: '',
    mode: 'Cash',
    reference: '',
  });
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [isChallanLoading, setIsChallanLoading] = useState(false);
  const [historyEvents, setHistoryEvents] = useState([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const showToast = (message, isError = false) => {
    setToastState({ message: String(message || ''), isError });
    setTimeout(() => {
      setToastState((prev) => (prev.message === message ? { message: '', isError: false } : prev));
    }, 3500);
  };
  const setToastMessage = (msg) => showToast(msg, false);

  // Party Settings synchronized with settingsStorage
  const [partySettings, setPartySettings] = useState(() => settingsStorage.getSettings());

  useEffect(() => {
    return settingsStorage.subscribe((updated) => {
      setPartySettings((prev) => ({ ...prev, ...updated }));
    });
  }, []);

  const togglePartySetting = (key) => {
    const nextVal = !partySettings[key];
    const updated = settingsStorage.updateSetting(key, nextVal);
    setPartySettings(updated);
  };

  const [partyFilters, setPartyFilters] = useState({
    all: true,
    active: false,
    inactive: false,
    toReceive: false,
    toPay: false,
  });

  // Initial Form States
  const initialAddPartyState = {
    name: '',
    gstin: '',
    phone: '',
    partyGroup: 'General',
    gstType: 'Unregistered/Consumer',
    state: 'State',
    email: '',
    billingAddress: '',
    shippingAddress: '',
    openingBalance: '',
    asOfDate: new Date().toISOString().split('T')[0],
    creditLimitType: 'no-limit',
    creditLimitValue: '',
    additionalField1_enabled: false,
    additionalField1_value: '',
    additionalField2_enabled: false,
    additionalField2_value: '',
    additionalField3_enabled: false,
    additionalField3_value: '',
    additionalField4_enabled: false,
    additionalField4_value: '',
    additionalField4_date: '',
  };

  const [addPartyForm, setAddPartyForm] = useState(initialAddPartyState);
  const [editPartyForm, setEditPartyForm] = useState({ ...initialAddPartyState, id: null });

  const [parties, setParties] = useState(() => partiesStorage.getParties());

  const [selectedPartyId, setSelectedPartyId] = useState(() => {
    const list = partiesStorage.getParties();
    return list.length > 0 ? list[0].id : null;
  });

  useEffect(() => {
    const handleUpdate = () => {
      const fresh = partiesStorage.getParties();
      setParties(fresh);
      setSelectedPartyId((prev) => {
        if (prev && fresh.some((p) => p.id === prev)) return prev;
        return fresh.length > 0 ? fresh[0].id : null;
      });
    };
    window.addEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    // Initial fetch from backend to ensure latest PostgreSQL state
    partiesStorage.syncFromBackend().then((fresh) => {
      if (Array.isArray(fresh)) {
        setParties(fresh);
        setSelectedPartyId((prev) => {
          if (prev && fresh.some((p) => p.id === prev)) return prev;
          return fresh.length > 0 ? fresh[0].id : null;
        });
      }
    });
    salesStorage.syncFromBackend?.().catch(() => {});
    return () => window.removeEventListener(partiesStorage.EVENT_NAME, handleUpdate);
  }, []);

  const [salesStorageTick, setSalesStorageTick] = useState(0);
  useEffect(() => {
    const handleSalesUpdate = () => {
      setSalesStorageTick((prev) => prev + 1);
    };
    window.addEventListener(salesStorage.EVENT_NAME, handleSalesUpdate);
    return () => window.removeEventListener(salesStorage.EVENT_NAME, handleSalesUpdate);
  }, []);

  const selectedParty = parties.find((p) => p.id === selectedPartyId) || parties[0] || null;

  const allPartyTransactions = useMemo(() => {
    if (!selectedParty) return [];
    const partyNameLower = (selectedParty.name || '').trim().toLowerCase();
    const partyPhoneNorm = normalizePhoneForComparison(selectedParty.phone);

    const matchesParty = (tx) => {
      if (!tx) return false;
      if (tx.partyId && selectedParty.id && String(tx.partyId) === String(selectedParty.id)) return true;
      const txPartyName = (tx.party || tx.partyName || tx.customerName || '').trim().toLowerCase();
      if (txPartyName && partyNameLower && txPartyName === partyNameLower) return true;
      const txPhone = normalizePhoneForComparison(tx.phone || tx.phoneNo);
      if (txPhone && partyPhoneNorm && txPhone === partyPhoneNorm) return true;
      return false;
    };

    const normalizeTxn = (tx, defaultType) => {
      const type = tx.type || tx.transaction || defaultType;
      const num = tx.jobNo || tx.docNo || tx.invoiceNo || tx.invoiceNum || tx.billNumber || tx.billNo || tx.orderNo || tx.poNo || tx.estimateNo || tx.challanNo || tx.proformaNo || tx.returnNo || tx.receiptNo || tx.refNo || tx.number || `TX-${tx.id}`;
      const totalNum = Number(tx.total !== undefined ? tx.total : (tx.totalCost !== undefined ? tx.totalCost : (tx.grandTotalCost !== undefined ? tx.grandTotalCost : (tx.amount || 0))));
      const balNum = Number(tx.balance !== undefined ? tx.balance : (tx.balanceUnused !== undefined ? tx.balanceUnused : (tx.status === 'Paid' ? 0 : totalNum)));
      const normalized = {
        id: tx.id || `txn-${num}-${defaultType}`,
        type,
        rawType: tx.rawType || tx.backendType || defaultType,
        number: num,
        date: tx.date || tx.invoiceDate || '-',
        dueDate: tx.dueDate || tx.deliveryDate || '-',
        total: `₹ ${totalNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        rawTotal: totalNum,
        balanceUnused: `₹ ${balNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        rawBalance: balNum,
        status: tx.status || (balNum === 0 && totalNum > 0 ? 'Paid' : 'Unpaid'),
        rawTxn: tx,
      };
      normalized.rowContext = buildPartyRowContext(normalized, selectedParty);
      return normalized;
    };

    // One row per document: a record held by two stores (or twice in one) is listed once (same type and id).
    const txns = [];
    const seen = new Set();
    const push = (row) => {
      const key = `${row.rowContext?.canonicalType}-${row.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      txns.push(row);
    };
    (salesStorage.getSaleInvoices?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Sale Invoice')));
    (salesStorage.getEstimates?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Estimate')));
    (salesStorage.getSaleOrders?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Sale Order')));
    (salesStorage.getDeliveryChallans?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Delivery Challan')));
    (salesStorage.getJobWorkOuts?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Job Work Out')));
    (salesStorage.getProformas?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Proforma Invoice')));
    (salesStorage.getSaleReturns?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Sale Return')));
    (salesStorage.getPaymentsIn?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Payment In')));
    (salesStorage.getPurchaseBills?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Purchase Bill')));
    (salesStorage.getPurchaseOrders?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Purchase Order')));
    (salesStorage.getPurchaseReturns?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Purchase Return')));
    (salesStorage.getPaymentsOut?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Payment Out')));
    (salesStorage.getExpenses?.() || []).filter(matchesParty).forEach(tx => push(normalizeTxn(tx, 'Expense')));

    // Include any attached party ledger transactions without collapsing distinct document types with the same number
    (selectedParty.txns || []).forEach(tx => {
      const norm = normalizeTxn(tx, tx.type || 'Transaction');
      if (!txns.some(existing =>
        String(existing.id) === String(norm.id) ||
        (existing.rowContext.canonicalType === norm.rowContext.canonicalType && existing.number === norm.number)
      )) {
        push(norm);
      }
    });

    return txns;
  }, [selectedParty, salesStorageTick]);

  const openEditModalForParty = (party) => {
    if (!party) return;
    setEditPartyForm({
      id: party.id,
      name: party.name || '',
      gstin: party.gstin || '',
      phone: party.phone && party.phone !== '-' ? party.phone : '',
      partyGroup: party.partyGroup || 'General',
      gstType: party.gstType || 'Unregistered/Consumer',
      state: party.state || party.city || 'State',
      email: party.email && party.email !== '-' ? party.email : '',
      billingAddress: party.billingAddress || '',
      shippingAddress: party.shippingAddress || '',
      // The saved opening balance only; `balance` is the current balance (opening + every transaction).
      openingBalance: party.openingBalance !== undefined && party.openingBalance !== null ? String(party.openingBalance) : '',
      asOfDate: party.asOfDate ? (party.asOfDate.includes('/') ? party.asOfDate.split('/').reverse().join('-') : party.asOfDate) : new Date().toISOString().split('T')[0],
      creditLimitType: Number(party.creditLimit || 0) > 0 ? 'custom-limit' : (party.creditLimitType || 'no-limit'),
      creditLimitValue: Number(party.creditLimit || 0) > 0 ? String(party.creditLimit) : (party.creditLimitValue || ''),
      additionalField1_enabled: party.additionalField1_enabled || false,
      additionalField1_value: party.additionalField1_value || '',
      additionalField2_enabled: party.additionalField2_enabled || false,
      additionalField2_value: party.additionalField2_value || '',
      additionalField3_enabled: party.additionalField3_enabled || false,
      additionalField3_value: party.additionalField3_value || '',
      additionalField4_enabled: party.additionalField4_enabled || false,
      additionalField4_value: party.additionalField4_value || '',
      additionalField4_date: party.additionalField4_date || '',
    });
    setShowEditPartyModal(true);
  };

  const filteredParties = parties.filter((p) => {
    // 1. Search Query Match (debounced for smooth keystrokes)
    const matchesSearch =
      !debouncedPartySearch.trim() ||
      p.name.toLowerCase().includes(debouncedPartySearch.toLowerCase()) ||
      (p.phone && p.phone.includes(debouncedPartySearch)) ||
      (p.email && p.email.toLowerCase().includes(debouncedPartySearch.toLowerCase()));

    if (!matchesSearch) return false;

    // 2. Filter options (All, Active, Inactive, To Receive, To Pay)
    if (partyFilters.all) return true;

    const bal = parseFloat(p.balance || 0);
    const isReceivable = p.status === 'Receivable' || bal > 0;
    const isPayable = p.status === 'Payable' || bal < 0;
    const hasTxns = (p.txns && p.txns.length > 0) || (salesStorage.getSaleInvoices() || []).some(
      (tx) => (tx.party && tx.party.toLowerCase() === p.name.toLowerCase()) || (tx.partyId && tx.partyId === p.id)
    );
    const isActive = hasTxns || bal !== 0;
    const isInactive = !isActive;

    let matchOption = false;
    if (partyFilters.active && isActive) matchOption = true;
    if (partyFilters.inactive && isInactive) matchOption = true;
    if (partyFilters.toReceive && isReceivable && bal > 0) matchOption = true;
    if (partyFilters.toPay && isPayable && bal !== 0) matchOption = true;

    if (!partyFilters.active && !partyFilters.inactive && !partyFilters.toReceive && !partyFilters.toPay) {
      return true;
    }

    return matchOption;
  });

  const filteredTxns = (allPartyTransactions || []).filter((txn) => {
    if (txnSearchQuery.trim()) {
      const q = txnSearchQuery.toLowerCase();
      const match =
        (txn.type && txn.type.toLowerCase().includes(q)) ||
        (txn.number && txn.number.toLowerCase().includes(q)) ||
        (txn.date && txn.date.toLowerCase().includes(q)) ||
        (txn.total && txn.total.toLowerCase().includes(q)) ||
        (txn.status && txn.status.toLowerCase().includes(q));
      if (!match) return false;
    }

    for (const [col, filterData] of Object.entries(colFilters)) {
      if (!filterData) continue;
      const filterObj =
        typeof filterData === 'object' ? filterData : { category: 'Contains', value: String(filterData) };

      const { category, value, toValue, selectedValues } = filterObj;
      if (!value && (!selectedValues || selectedValues.length === 0)) continue;

      const cellRaw = txn[col];
      const cellStr = String(cellRaw || '').toLowerCase();
      const searchVal = String(value || '').toLowerCase();

      if (category === 'In' && (selectedValues || value)) {
        const allowed = selectedValues || String(value).split(',').map((s) => s.trim().toLowerCase());
        if (!allowed.some((v) => cellStr.includes(String(v).toLowerCase()))) {
          return false;
        }
      } else if (col === 'date' || col === 'dueDate') {
        const cellDateParts = String(cellRaw || '').split(/[-/, ]/)[0].split(/[-/]/);
        let cellIso = '';
        if (cellDateParts.length === 3) {
          cellIso = `${cellDateParts[2]}-${cellDateParts[1].padStart(2, '0')}-${cellDateParts[0].padStart(2, '0')}`;
        }

        if (category === 'Equal To') {
          if (cellIso && value) {
            if (cellIso !== value) return false;
          } else if (!cellStr.includes(searchVal)) {
            return false;
          }
        } else if (category === 'Less Than') {
          if (cellIso && value && cellIso >= value) return false;
        } else if (category === 'Greater Than') {
          if (cellIso && value && cellIso <= value) return false;
        } else if (category === 'Range') {
          if (cellIso && value && toValue) {
            if (cellIso < value || cellIso > toValue) return false;
          }
        }
      } else if (['total', 'balanceUnused'].includes(col)) {
        const numCell = parseFloat(String(cellRaw || '0').replace(/[^\d.-]/g, '')) || 0;
        const numVal = parseFloat(String(value ?? 0).replace(/[^\d.-]/g, '')) || 0;
        const numToVal = parseFloat(String(toValue ?? 5000000).replace(/[^\d.-]/g, '')) || 5000000;

        if (category === 'Range') {
          if (numCell < numVal || numCell > numToVal) return false;
        } else if (category === 'Equal to' || category === 'Equal To') {
          if (numCell !== numVal) return false;
        } else if (category === 'Less Than' || category === 'Less than') {
          if (numCell >= numVal) return false;
        } else if (category === 'Greater Than' || category === 'Greater than') {
          if (numCell <= numVal) return false;
        }
      } else {
        if (category === 'Exact match') {
          if (cellStr !== searchVal) return false;
        } else {
          if (!cellStr.includes(searchVal)) return false;
        }
      }
    }
    return true;
  });

  const { sortConfig: txnSortConfig, handleSort: handleTxnSort, sortItems: sortTxnItems } = useTableSort();
  const sortedTxns = sortTxnItems(filteredTxns);

  const handleSaveAddParty = async (isSaveAndNew = false) => {
    if (!addPartyForm.name || !addPartyForm.name.trim()) {
      alert('Party Name is required.');
      return;
    }

    if (addPartyForm.phone && addPartyForm.phone.trim() && addPartyForm.phone.trim() !== '-') {
      const cleanPhone = normalizePhoneForComparison(addPartyForm.phone);
      if (cleanPhone && cleanPhone.length >= 7) {
        const existing = parties.find(
          (p) => normalizePhoneForComparison(p.phone) === cleanPhone
        );
        if (existing) {
          alert(`A customer with phone number "${addPartyForm.phone}" already exists: "${existing.name}". Duplicate customer cannot be added.`);
          return;
        }
      }
    }

    const opBal = parseFloat(addPartyForm.openingBalance || 0);
    const createdObj = {
      name: addPartyForm.name.trim(),
      phone: addPartyForm.phone && addPartyForm.phone.trim() ? addPartyForm.phone.trim() : '-',
      email: addPartyForm.email && addPartyForm.email.trim() ? addPartyForm.email.trim() : '-',
      city: addPartyForm.state && addPartyForm.state !== 'State' ? addPartyForm.state : '-',
      state: addPartyForm.state && addPartyForm.state !== 'State' ? addPartyForm.state : '',
      gstin: addPartyForm.gstin || '',
      partyGroup: addPartyForm.partyGroup || 'General',
      gstType: addPartyForm.gstType || 'Unregistered/Consumer',
      billingAddress: addPartyForm.billingAddress || '',
      shippingAddress: addPartyForm.shippingAddress || '',
      balance: opBal.toFixed(2),
      openingBalance: addPartyForm.openingBalance || '0',
      asOfDate: addPartyForm.asOfDate ? (addPartyForm.asOfDate.includes('/') ? addPartyForm.asOfDate.split('/').reverse().join('-') : addPartyForm.asOfDate) : new Date().toISOString().split('T')[0],
      creditLimitType: addPartyForm.creditLimitType || 'no-limit',
      creditLimitValue: addPartyForm.creditLimitValue || '',
      status: opBal > 0 ? 'Receivable' : opBal < 0 ? 'Payable' : 'Clear',
      additionalField1_enabled: addPartyForm.additionalField1_enabled,
      additionalField1_value: addPartyForm.additionalField1_value,
      additionalField2_enabled: addPartyForm.additionalField2_enabled,
      additionalField2_value: addPartyForm.additionalField2_value,
      additionalField3_enabled: addPartyForm.additionalField3_enabled,
      additionalField3_value: addPartyForm.additionalField3_value,
      additionalField4_enabled: addPartyForm.additionalField4_enabled,
      additionalField4_value: addPartyForm.additionalField4_value,
      additionalField4_date: addPartyForm.additionalField4_date,
      txns: [],
    };

    try {
      const savedParty = await partiesStorage.addParty(createdObj);
      const updated = partiesStorage.getParties();
      setParties(updated);
      if (savedParty?.id) {
        setSelectedPartyId(savedParty.id);
      }

      if (isSaveAndNew) {
        setAddPartyForm(initialAddPartyState);
        setToastMessage(`Party "${createdObj.name}" created! Ready for next party.`);
        setTimeout(() => setToastMessage(''), 3000);
      } else {
        setShowAddPartyModal(false);
        setAddPartyForm(initialAddPartyState);
        setToastMessage(`Party "${createdObj.name}" added successfully!`);
        setTimeout(() => setToastMessage(''), 3000);
      }
    } catch (err) {
      alert(`Could not save party to backend: ${err?.message || err}`);
    }
  };

  const handleSaveEditParty = async () => {
    if (!editPartyForm.name || !editPartyForm.name.trim()) {
      alert('Party Name is required.');
      return;
    }
    try {
      await partiesStorage.updateParty(editPartyForm.id, {
        name: editPartyForm.name,
        gstin: editPartyForm.gstin,
        phone: editPartyForm.phone,
        partyGroup: editPartyForm.partyGroup,
        gstType: editPartyForm.gstType,
        city: editPartyForm.state,
        state: editPartyForm.state,
        email: editPartyForm.email,
        billingAddress: editPartyForm.billingAddress,
        shippingAddress: editPartyForm.shippingAddress,
        balance: editPartyForm.openingBalance,
        openingBalance: editPartyForm.openingBalance,
        creditLimitType: editPartyForm.creditLimitType,
        creditLimitValue: editPartyForm.creditLimitValue,
        additionalField1_enabled: editPartyForm.additionalField1_enabled,
        additionalField1_value: editPartyForm.additionalField1_value,
        additionalField2_enabled: editPartyForm.additionalField2_enabled,
        additionalField2_value: editPartyForm.additionalField2_value,
        additionalField3_enabled: editPartyForm.additionalField3_enabled,
        additionalField3_value: editPartyForm.additionalField3_value,
        additionalField4_enabled: editPartyForm.additionalField4_enabled,
        additionalField4_value: editPartyForm.additionalField4_value,
        additionalField4_date: editPartyForm.additionalField4_date,
        asOfDate: editPartyForm.asOfDate,
      });
      setParties(partiesStorage.getParties());
      setShowEditPartyModal(false);
      setToastMessage(`Party "${editPartyForm.name}" updated successfully!`);
      setTimeout(() => setToastMessage(''), 3000);
    } catch (err) {
      alert(`Could not update party in backend: ${err?.message || err}`);
    }
  };

  const handleDeleteParty = async (party) => {
    if (window.confirm(`Are you sure you want to delete party "${party.name}"?`)) {
      try {
        await partiesStorage.deleteParty(party.id);
        const remaining = partiesStorage.getParties();
        setParties(remaining);
        if (remaining.length > 0) setSelectedPartyId(remaining[0].id);
        setShowEditPartyModal(false);
        setToastMessage(`Party "${party.name}" deleted.`);
        setTimeout(() => setToastMessage(''), 3000);
      } catch (err) {
        alert(`Could not delete party from backend: ${err?.message || err}`);
      }
    }
  };

  const exportTxnsToExcel = () => {
    if (!selectedParty) return;
    const headers = ['Type', 'Number', 'Date', 'Total', 'Balance/ Unused', 'Due Date', 'Status'];
    const rows = (allPartyTransactions || []).map((t) => [
      t.type,
      t.number,
      t.date,
      t.total,
      t.balanceUnused,
      t.dueDate,
      t.status,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.map((c) => `"${c}"`).join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${selectedParty.name}_transactions.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const refreshPartyAndTransactions = async () => {
    await Promise.allSettled([
      salesStorage.syncFromBackend?.(true),
      partiesStorage.syncFromBackend?.(true),
    ]);
    setParties(partiesStorage.getParties());
    setSalesStorageTick((prev) => prev + 1);
  };

  const runRowAction = async (rowContext, fn) => {
    const key = String(rowContext?.id || '');
    if (key && busyTxnIds[key]) return;
    if (key) setBusyTxnIds((prev) => ({ ...prev, [key]: true }));
    try {
      await fn();
    } finally {
      if (key) {
        setBusyTxnIds((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    }
  };

  const requireTxnPasscode = async (message) => {
    if (!settingsStorage.getSetting('enablePasscodeTxnEdit', false)) return true;
    if (!settingsStorage.isPasscodeSet()) {
      alert('Passcode for edit/delete is enabled but no passcode is set. Set one in Settings → General → Enable Passcode.');
      return false;
    }
    const pin = window.prompt(message);
    if (!pin) return false;
    try {
      const ok = await settingsStorage.verifyPasscode(pin.trim());
      if (!ok) alert('Invalid passcode. Action aborted.');
      return ok;
    } catch {
      alert('Invalid passcode. Action aborted.');
      return false;
    }
  };

  const navigateToDocRoute = (route, data) => {
    if (route === '/create-sale' && onNavigateToCreateSale) {
      onNavigateToCreateSale(data);
      return;
    }
    if (route === '/create-purchase' && onNavigateToCreatePurchase) {
      onNavigateToCreatePurchase(data);
      return;
    }
    if (route === '/create-purchase-order') {
      if (data) salesStorage.setActiveEditPurchaseOrder?.(data);
    }
    window.dispatchEvent(new CustomEvent('taxzilla_navigate', { detail: { route, data } }));
  };

  const openReadOnlyPreview = (rowContext, notice = null) => {
    if (notice) showToast(notice, false);
    setPreviewTxn({ data: rowContext, docType: rowContext.docType });
  };

  // 1. View / Edit (respects permissions, cancelled/e-Invoiced read-only policy, and exact transaction type)
  const handleViewEditTxn = (rowContext) =>
    guardFirm(rowContext, async () => {
      const editState = rowContext?.allowedActions?.EDIT;
      const isCancelled = String(rowContext?.status || '').toLowerCase() === 'cancelled';
      const perms = auth?.activeFirmPermissions;
      const editPerm = rowContext?.meta?.permissions?.edit;
      const hasEditPerm = !(perms instanceof Set) || !editPerm || perms.has(editPerm);

      if (editState?.state === 'VIEW_ONLY' || isCancelled || !hasEditPerm) {
        const reason = editState?.reason || (!hasEditPerm ? 'View-only access: opening read-only preview' : 'Cancelled documents are view only');
        openReadOnlyPreview(rowContext, reason);
        return;
      }

      try {
        const full = await loadFullPartyTransaction(rowContext);
        if (rowContext.canonicalType === 'PAYMENT_IN') {
          setPaymentInEditData(full);
          return;
        }
        if (rowContext.canonicalType === 'PAYMENT_OUT') {
          setPaymentOutEditData(full);
          return;
        }
        if (rowContext.meta?.route) {
          navigateToDocRoute(rowContext.meta.route, full);
          return;
        }
        openReadOnlyPreview(full);
      } catch (err) {
        showToast(getUserFriendlyErrorMessage(err?.message || 'Unable to load transaction details.'), true);
      }
    });

  // 2. Generate e-Invoice (only eligible GSTIN sale invoices; never fakes an IRN)
  const handleGenerateEInvoiceTxn = (rowContext) => {
    const blocked = getSaleInvoiceActionBlock(rowContext, 'GENERATE_EINVOICE');
    if (blocked) {
      showToast(blocked, true);
      return;
    }
    if (!isEInvoiceEnabled()) {
      showToast(EINVOICE_DISABLED_REASON, true);
      return;
    }
    showToast(EINVOICE_DISABLED_REASON, true);
  };

  // 3. Receive Payment (Sale Invoice) / Record Payment (Purchase Bill)
  const handleReceivePaymentTxn = (rowContext) =>
    guardFirm(rowContext, () => {
      if (rowContext.canonicalType === 'SALE_INVOICE') {
        const blocked = getSaleInvoiceActionBlock(rowContext, 'RECEIVE_PAYMENT');
        if (blocked) {
          showToast(blocked, true);
          return;
        }
      } else if (rowContext.canonicalType !== 'PURCHASE_BILL') {
        showToast('Direct payment recording is only available on open invoices and purchase bills.', true);
        return;
      }
      setActiveTxnContext(rowContext);
      setPaymentForm({
        date: new Date().toISOString().slice(0, 10),
        amount: String(Math.round(Number(rowContext.balance || 0) * 100) / 100),
        mode: 'Cash',
        reference: '',
      });
      setActiveTxnModal('payment');
    });

  const handleConfirmTxnPayment = async () => {
    if (!activeTxnContext || isSavingPayment) return;
    const isPurchaseSide = activeTxnContext.canonicalType === 'PURCHASE_BILL';
    const balance = Math.round(Number(activeTxnContext.balance || 0) * 100) / 100;
    const amountNum = Math.round(Number(paymentForm.amount || 0) * 100) / 100;
    if (!(amountNum > 0)) {
      showToast('Please enter a payment amount greater than zero.', true);
      return;
    }
    if (amountNum > balance + 0.005) {
      showToast(`Amount cannot exceed the balance due (₹ ${balance.toLocaleString('en-IN')}).`, true);
      return;
    }
    if (isUuid(activeTxnContext.id) && !isUuid(activeTxnContext.partyId)) {
      showToast('Link a saved party before recording a payment against this document.', true);
      return;
    }

    setIsSavingPayment(true);
    try {
      if (isUuid(activeTxnContext.id)) {
        const accounts = accountsStorage.getAccounts() || [];
        const targetAcc = pickAccountForMode(accounts, paymentForm.mode);
        const docLabel = activeTxnContext.docNo || activeTxnContext.id;
        const paySeq = isPurchaseSide
          ? (salesStorage.getNextPaymentOutRawNumber?.() || '1')
          : (salesStorage.getNextPaymentInRawNumber?.() || '1');
        const refParts = [`${paySeq}`, docLabel];
        if (paymentForm.reference?.trim()) refParts.push(paymentForm.reference.trim());

        await api.payments.create({
          direction: isPurchaseSide ? 'OUT' : 'IN',
          partyId: activeTxnContext.partyId,
          accountId: targetAcc?.id || null,
          date: paymentForm.date || new Date().toISOString().slice(0, 10),
          amount: amountNum,
          mode: toPaymentCode(paymentForm.mode),
          reference: refParts.join(' | '),
          notes: `${isPurchaseSide ? 'Payment made against bill' : 'Payment received against invoice'} ${docLabel}`,
          allocations: [{ transactionId: activeTxnContext.id, amount: amountNum }],
        });
        accountsStorage.syncFromBackend().catch(() => {});
        await refreshPartyAndTransactions();
      } else {
        const nextReceived = Number(activeTxnContext.received || 0) + amountNum;
        const nextBalance = Math.max(0, Number(activeTxnContext.total || 0) - nextReceived);
        const nextStatus = nextBalance === 0 ? 'Paid' : 'Partial';
        if (isPurchaseSide) {
          await salesStorage.savePurchaseBill?.({ ...activeTxnContext, receivedPaid: nextReceived, paidAmount: nextReceived, received: nextReceived, balance: nextBalance, status: nextStatus });
        } else {
          await salesStorage.saveSaleInvoice?.({ ...activeTxnContext, received: nextReceived, paidAmount: nextReceived, balance: nextBalance, status: nextStatus });
        }
        setParties(partiesStorage.getParties());
        setSalesStorageTick((prev) => prev + 1);
      }
      showToast(`Payment of ₹ ${amountNum.toLocaleString('en-IN')} saved for ${activeTxnContext.docNo}.`);
      setActiveTxnModal(null);
      setActiveTxnContext(null);
    } catch (err) {
      showToast(`Payment was NOT recorded: ${getUserFriendlyErrorMessage(err?.message || 'Server error')}`, true);
    } finally {
      setIsSavingPayment(false);
    }
  };

  // 4. Convert To Return (Sale Invoice -> Credit Note) & Convert to Sale Invoice / Purchase Bill
  const handleConvertToReturnTxn = (rowContext) =>
    guardFirm(rowContext, () => {
      if (rowContext.canonicalType !== 'SALE_INVOICE') {
        showToast('Convert To Return is only available for Sale Invoices.', true);
        return;
      }
      const blocked = getSaleInvoiceActionBlock(rowContext, 'CONVERT_TO_RETURN');
      if (blocked) {
        showToast(blocked, true);
        return;
      }
      navigateToDocRoute('/create-credit-note', {
        ...rowContext,
        isConversion: true,
        sourceInvoiceId: rowContext.id,
        sourceInvoiceNo: rowContext.docNo || rowContext.invoiceNo || rowContext.id,
        sourceDocId: rowContext.id,
        sourceDocType: 'SALE_INVOICE',
      });
    });

  const handleConvertToSaleTxn = (rowContext) =>
    guardFirm(rowContext, () => {
      const sourceTypeMap = {
        ESTIMATE: 'estimate',
        SALE_ORDER: 'sale-order',
        DELIVERY_CHALLAN: 'challan',
        PROFORMA: 'proforma',
      };
      const sourceDocType = sourceTypeMap[rowContext.canonicalType];
      if (!sourceDocType) return;
      navigateToDocRoute('/create-sale', {
        ...rowContext,
        id: undefined,
        docNo: undefined,
        invoiceNo: undefined,
        isConversion: true,
        sourceDocType,
        sourceDocId: rowContext.id,
        poNo: rowContext.docNo,
      });
    });

  const handleConvertToBillTxn = (rowContext) =>
    guardFirm(rowContext, () => {
      if (rowContext.canonicalType !== 'PURCHASE_ORDER') return;
      navigateToDocRoute('/create-purchase', {
        ...rowContext,
        id: undefined,
        billNo: undefined,
        billNumber: undefined,
        isConversion: true,
        isFromPO: true,
        sourceDocType: 'purchase-order',
        sourceDocId: rowContext.id,
        poNo: rowContext.poNo || rowContext.docNo,
      });
    });

  // 5. Preview Delivery Challan (hydrates actual items/quantities)
  const handlePreviewChallanTxn = (rowContext) =>
    guardFirm(rowContext, async () => {
      setActiveTxnContext(rowContext);
      setActiveTxnModal('challan');
      if (isUuid(rowContext.id) && salesStorage.needsFullDocument(rowContext)) {
        setIsChallanLoading(true);
        try {
          const full = await loadFullPartyTransaction(rowContext);
          setActiveTxnContext(full);
        } catch (err) {
          showToast(getUserFriendlyErrorMessage(err?.message || 'Unable to load line items.'), true);
        } finally {
          setIsChallanLoading(false);
        }
      }
    });

  // 6. Cancel Invoice / Challan / Proforma / Purchase Bill
  const handleCancelTxn = (rowContext) =>
    guardFirm(rowContext, () =>
      runRowAction(rowContext, async () => {
        if (rowContext.canonicalType === 'SALE_INVOICE') {
          const blocked = getSaleInvoiceActionBlock(rowContext, 'CANCEL');
          if (blocked) {
            showToast(blocked, true);
            return;
          }
        }
        const docLabel = rowContext.docNo || rowContext.number || rowContext.id;
        const confirmed = window.taxzillaConfirm
          ? await window.taxzillaConfirm({
              title: `Cancel ${rowContext.type} ${docLabel}?`,
              description: `${rowContext.type} ${docLabel} will be marked Cancelled and stock/party balance effects reversed.`,
              confirmText: 'Yes, Cancel',
              cancelText: 'Keep Active',
              variant: 'danger',
            })
          : window.confirm(`Cancel ${rowContext.type} ${docLabel}? Its number is kept while stock and party balance are reversed.`);
        if (!confirmed) return;

        try {
          await cancelPartyTransactionApi(rowContext);
          await refreshPartyAndTransactions();
          showToast(`${rowContext.type} ${docLabel} has been cancelled.`);
        } catch (err) {
          showToast(`Unable to cancel ${docLabel}: ${getUserFriendlyErrorMessage(err?.message || 'Action refused by server')}`, true);
        }
      })
    );

  // 7. Delete (permission, dependency & passcode guarded, backend confirmed)
  const handleDeleteTxn = (rowContext) =>
    guardFirm(rowContext, () =>
      runRowAction(rowContext, async () => {
        if (rowContext.canonicalType === 'SALE_INVOICE') {
          const blocked = getSaleInvoiceActionBlock(rowContext, 'DELETE');
          if (blocked) {
            showToast(blocked, true);
            return;
          }
        }
        const docLabel = rowContext.docNo || rowContext.number || rowContext.id;
        if (['SALE_INVOICE', 'PURCHASE_BILL'].includes(rowContext.canonicalType)) {
          if (!(await requireTxnPasscode('Supervisor Passcode Required: Enter PIN to delete transaction:'))) return;
        }
        const confirmed = rowContext.canonicalType === 'SALE_INVOICE'
          ? await confirmInvoiceDelete(rowContext)
          : window.taxzillaConfirm
          ? await window.taxzillaConfirm({
              title: `Delete ${rowContext.type} ${docLabel}?`,
              description: `Are you sure you want to delete ${rowContext.type} ${docLabel}? Related stock, allocations and party balances will be reversed.`,
              confirmText: 'Delete',
              cancelText: 'Cancel',
              variant: 'danger',
            })
          : window.confirm(`Are you sure you want to delete ${rowContext.type} ${docLabel}? Related stock and balance effects will be reversed.`);
        if (!confirmed) return;

        try {
          await deletePartyTransactionApi(rowContext);
          const nextParties = parties.map((p) =>
            p.id === selectedParty?.id
              ? { ...p, txns: (p.txns || []).filter((t) => String(t.id) !== String(rowContext.id)) }
              : p
          );
          setParties(nextParties);
          partiesStorage.saveParties(nextParties);
          await refreshPartyAndTransactions();
          showToast(`${rowContext.type} ${docLabel} deleted successfully.`);
        } catch (err) {
          showToast(`Could not delete ${docLabel}: ${getUserFriendlyErrorMessage(err?.message || 'Delete refused by server')}`, true);
        }
      })
    );

  // 8. Duplicate (opens new creation form populated cleanly without original ID, number, or payments)
  const handleDuplicateTxn = (rowContext) =>
    guardFirm(rowContext, async () => {
      try {
        const fullDoc = await loadFullPartyTransaction(rowContext);
        const dupPayload = buildDuplicatePayload(fullDoc, rowContext.canonicalType);
        if (rowContext.canonicalType === 'PAYMENT_IN') {
          setPaymentInEditData(dupPayload);
          return;
        }
        if (rowContext.canonicalType === 'PAYMENT_OUT') {
          setPaymentOutEditData(dupPayload);
          return;
        }
        if (rowContext.meta?.route) {
          navigateToDocRoute(rowContext.meta.route, dupPayload);
          return;
        }
        showToast(`Duplicate form is not available for ${rowContext.type}.`, true);
      } catch (err) {
        showToast(`Could not prepare duplicate: ${getUserFriendlyErrorMessage(err?.message || 'Unable to load source record')}`, true);
      }
    });

  // 9. Open PDF
  const handleOpenPdfTxn = (rowContext) => guardFirm(rowContext, () => openDocumentPdf(rowContext, rowContext.docType));

  // 10. Preview (read-only)
  const handlePreviewTxn = (rowContext) =>
    guardFirm(rowContext, () => openReadOnlyPreview(rowContext));

  // 11. Print
  const handlePrintTxn = (rowContext) => guardFirm(rowContext, () => printDocument(rowContext, rowContext.docType));

  const handlePrintLedger = () => {
    const supplier = /supplier|vendor/i.test(String(selectedParty?.partyType || selectedParty?.type || ''));
    const doc = tableDocument({
      title: `${selectedParty?.name || 'Party'} - Ledger`,
      documentKey: supplier ? 'supplier_statement' : 'customer_statement',
      columns: ['Type', 'Number', 'Date', { label: 'Total', align: 'right' }, { label: 'Balance / Unused', align: 'right' }, 'Due Date', 'Status'],
      rows: (sortedTxns || []).map((t) => [t.type, t.number, t.date, t.total, t.balanceUnused, t.dueDate, t.status]),
    });
    return printReport(doc).catch((err) => showToast(err?.message || 'The ledger could not be printed.', true));
  };

  // 12. View History (real recorded audit & ledger events from backend)
  const handleViewHistoryTxn = async (rowContext) => {
    setActiveTxnContext(rowContext);
    setHistoryEvents([]);
    setHistoryError('');
    setActiveTxnModal('history');
    if (!isUuid(rowContext.id)) {
      setIsHistoryLoading(false);
      return;
    }
    setIsHistoryLoading(true);
    try {
      const entries = await api.documents.getHistory(rowContext.documentApiType, rowContext.id);
      setHistoryEvents(Array.isArray(entries) ? entries : []);
    } catch (err) {
      setHistoryError(getUserFriendlyErrorMessage(err?.message || 'Could not load activity history.'));
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const getRowMenuProps = (rowContext, handlers) =>
    buildPartyRowMenuConfig({
      rowContext,
      permissions: auth?.activeFirmPermissions,
      handlers,
      isBusy: Boolean(busyTxnIds[String(rowContext?.id || '')]),
      eInvoiceEnabled: isEInvoiceEnabled(),
    });

  return (
    <div className="flex-1 bg-slate-50/70 flex flex-col font-sans h-full min-h-0 overflow-hidden selection:bg-sky-500 selection:text-white">
      {/* 2. Top Header Navbar */}
      <TopNavbar
        searchValue={partySearchQuery}
        onSearchChange={(e) => setPartySearchQuery(e.target.value)}
        searchPlaceholder="Search Parties by Name, Phone..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      {/* 3. Sub Header: Title & Main Action Buttons */}
      <div className="px-3 sm:px-6 pt-3 pb-2.5 sm:pb-3 shrink-0">
      <PageSectionHeader
        icon={Users}
        title="Parties"
        description="Manage customers and suppliers, their balances and transactions."
        actions={<div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {onNavigateToImportParties && (
            <button
              onClick={onNavigateToImportParties}
              className="px-2.5 sm:px-3 py-1.5 bg-[#f4faed] hover:bg-[#e6f4d5] text-[#71a933] border border-[#85c041]/40 font-bold text-xs rounded-md transition flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#85c041]" />
              <span className="hidden xs:inline">Import Excel</span>
              <span className="xs:hidden">Import</span>
            </button>
          )}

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
              setAddPartyForm(initialAddPartyState);
              setShowAddPartyModal(true);
            }}
            className={`px-3.5 sm:px-5 py-1.5 sm:py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-md transition flex items-center gap-1.5 ${
              isReadOnly
                ? 'opacity-50 cursor-not-allowed hover:bg-[#753c8d] filter grayscale-[25%]'
                : 'cursor-pointer active:scale-95'
            }`}
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Add Party
          </button>
          <button
            onClick={() => setShowPartySettingsDrawer(true)}
            className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition cursor-pointer"
            title="Party Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              onClick={() => setShowMoreMenu(!showMoreMenu)}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition cursor-pointer"
              title="More Options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {showMoreMenu && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-transparent"
                  onClick={() => setShowMoreMenu(false)}
                />
                <div className="absolute right-0 top-9 w-60 bg-white rounded-xl shadow-2xl border border-slate-200 py-1.5 z-50 text-xs font-sans text-slate-700 animate-in fade-in zoom-in-95 duration-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onNavigateToImportParties?.();
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition cursor-pointer font-medium text-slate-700 flex items-center justify-between"
                  >
                    <span>Import from Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      alert('Import from Phone: Open Taxzilla mobile app or scan QR code to sync phone contacts directly.');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition cursor-pointer font-medium text-slate-700 flex items-center justify-between"
                  >
                    <span>Import from Phone</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      alert('Import Via Google Contacts: Connecting to Google Contacts API...');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition cursor-pointer font-medium text-slate-700 flex items-center justify-between"
                  >
                    <span>Import Via Google Contacts</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setShowPartySettingsDrawer(true);
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition cursor-pointer font-medium text-slate-700 flex items-center justify-between"
                  >
                    <span>Manage Party Status</span>
                  </button>

                  <div className="h-px bg-slate-100 my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onNavigateToReport?.('party-statement');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition cursor-pointer font-medium text-slate-700 flex items-center justify-between"
                  >
                    <span>Party Statement (Report)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onNavigateToReport?.('all-parties');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition cursor-pointer font-medium text-slate-700 flex items-center justify-between"
                  >
                    <span>All Parties (Report)</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>}
      />
      </div>

      {/* 4. Split 2-Column Responsive Workspace */}
      <div className="flex-1 flex overflow-hidden min-h-0 relative px-0 md:px-6 md:pb-5 md:gap-4">
        {/* Left Column: Parties List */}
        <div className={`h-full min-h-0 ${mobileView === 'list' ? 'flex w-full' : 'hidden'} md:flex md:w-auto shrink-0`}>
          <PartyListSidebar
            partySearchQuery={partySearchQuery}
            setPartySearchQuery={setPartySearchQuery}
            showPartyFilterPopover={showPartyFilterPopover}
            setShowPartyFilterPopover={setShowPartyFilterPopover}
            partyFilters={partyFilters}
            setPartyFilters={setPartyFilters}
            filteredParties={filteredParties}
            selectedPartyId={selectedPartyId}
            setSelectedPartyId={(id) => {
              setSelectedPartyId(id);
              setMobileView('detail');
            }}
            onSelectParty={() => setMobileView('detail')}
          />
        </div>

        {/* Right Column: Selected Party Ledger Details */}
        <div className={`h-full min-h-0 flex-1 min-w-0 ${mobileView === 'detail' ? 'flex w-full' : 'hidden'} md:flex`}>
          <PartyLedgerTransactions
            selectedParty={selectedParty}
            onBackToList={() => setMobileView('list')}
            onEditParty={openEditModalForParty}
            showTxnSearch={showTxnSearch}
            setShowTxnSearch={setShowTxnSearch}
            txnSearchQuery={txnSearchQuery}
            setTxnSearchQuery={setTxnSearchQuery}
            exportTxnsToExcel={exportTxnsToExcel}
            txnSortConfig={txnSortConfig}
            handleTxnSort={handleTxnSort}
            activeFilterCol={activeFilterCol}
            setActiveFilterCol={setActiveFilterCol}
            colFilters={colFilters}
            setColFilters={setColFilters}
            sortedTxns={sortedTxns}
            onPrintLedger={handlePrintLedger}
            onNavigateToCreateSale={onNavigateToCreateSale}
            onNavigateToCreatePurchase={onNavigateToCreatePurchase}
            getRowMenuProps={getRowMenuProps}
            onViewEditTxn={handleViewEditTxn}
            onGenerateEInvoiceTxn={handleGenerateEInvoiceTxn}
            onReceivePaymentTxn={handleReceivePaymentTxn}
            onConvertToReturnTxn={handleConvertToReturnTxn}
            onConvertToSaleTxn={handleConvertToSaleTxn}
            onConvertToBillTxn={handleConvertToBillTxn}
            onPreviewChallanTxn={handlePreviewChallanTxn}
            onDeleteTxn={handleDeleteTxn}
            onCancelTxn={handleCancelTxn}
            onDuplicateTxn={handleDuplicateTxn}
            onOpenPdfTxn={handleOpenPdfTxn}
            onPreviewTxn={handlePreviewTxn}
            onPrintTxn={handlePrintTxn}
            onViewHistoryTxn={handleViewHistoryTxn}
          />
        </div>
      </div>

      {switchFirmDialog}

      {/* Transaction Row Action Modals */}
      <PartyTransactionModals
        activeModal={activeTxnModal}
        selectedTxn={activeTxnContext}
        onCloseModal={() => {
          if (isSavingPayment) return;
          setActiveTxnModal(null);
          setActiveTxnContext(null);
        }}
        paymentForm={paymentForm}
        setPaymentForm={setPaymentForm}
        isSavingPayment={isSavingPayment}
        onConfirmPayment={handleConfirmTxnPayment}
        isChallanLoading={isChallanLoading}
        onPrintChallan={(doc) => {
          printDocument(challanOf(doc), 'challan');
          setActiveTxnModal(null);
        }}
        onOpenChallanPdf={(doc) => openDocumentPdf(challanOf(doc), 'challan')}
        historyEvents={historyEvents}
        isHistoryLoading={isHistoryLoading}
        historyError={historyError}
        previewTxn={previewTxn}
        onClosePreview={() => setPreviewTxn(null)}
        paymentInEditData={paymentInEditData}
        onClosePaymentInModal={() => setPaymentInEditData(null)}
        onSavedPaymentIn={async () => {
          setPaymentInEditData(null);
          await refreshPartyAndTransactions();
          showToast('Payment-In saved and party ledger updated.');
        }}
        paymentOutEditData={paymentOutEditData}
        onClosePaymentOutModal={() => setPaymentOutEditData(null)}
        onSavedPaymentOut={async () => {
          setPaymentOutEditData(null);
          await refreshPartyAndTransactions();
          showToast('Payment-Out saved and party ledger updated.');
        }}
      />

      {/* Modals & Drawers */}
      <PartyModalDialog
        isOpen={showAddPartyModal}
        mode="add"
        formData={addPartyForm}
        setFormData={setAddPartyForm}
        onClose={() => setShowAddPartyModal(false)}
        onSave={handleSaveAddParty}
        onOpenSettings={() => {
          setShowAddPartyModal(false);
          setShowPartySettingsDrawer(true);
        }}
      />

      <PartyModalDialog
        isOpen={showEditPartyModal}
        mode="edit"
        formData={editPartyForm}
        setFormData={setEditPartyForm}
        onClose={() => setShowEditPartyModal(false)}
        onSave={handleSaveEditParty}
        onDelete={handleDeleteParty}
        onOpenSettings={() => {
          setShowEditPartyModal(false);
          setShowPartySettingsDrawer(true);
        }}
      />

      <PartySettingsDrawer
        isOpen={showPartySettingsDrawer}
        onClose={() => setShowPartySettingsDrawer(false)}
        partySettings={partySettings}
        togglePartySetting={togglePartySetting}
        setPartySettings={setPartySettings}
        onNavigateToSettings={onNavigateToSettings}
      />

      {/* Toast Notification */}
      {toastState.message && (
        <div className={`fixed bottom-6 right-6 z-999999 ${toastState.isError ? 'bg-rose-700' : 'bg-slate-900'} text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150`}>
          {toastState.isError ? (
            <AlertCircle className="w-4 h-4 text-rose-200" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          )}
          <span>{toastState.message}</span>
        </div>
      )}
    </div>
  );
}
