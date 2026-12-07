import {
  ArrowDownLeft,
  Calculator,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eye,
  FileText,
  Mail,
  MessageCircle,
  Plus,
  PlusCircle,
  Printer,
  Settings,
  Share2,
  Trash2,
  X
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePreview } from '../../../context/PreviewContext';
import api, { authStore } from '../../../services/api';
import { accountsStorage } from '../../../utils/accountsStorage';
import partiesStorage from '../../../utils/partiesStorage';
import { encodeBankAccountMode, formatBankAccountLabel, pickAccountForMode, toPaymentCode } from '../../../utils/paymentModes';
import useBankAccounts from '../../../hooks/useBankAccounts';
import salesStorage from '../../../utils/salesStorage';
import { PARTY_MESSAGES, notifyPartyError, requireParty } from '../../../utils/partyValidation';
import settingsStorage from '../../../utils/settingsStorage';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import QuickCalculatorModal from '../../common/QuickCalculatorModal';
import { printDocument } from '../../../documents/documentService';
import PartyModalDialog from '../parties/PartyModalDialog';

const printPaymentReceipt = (r) => printDocument({ ...r, linesLoaded: true }, 'payment-in');

export default function CreatePaymentInModal({
  onClose,
  onSave,
  editData = null,
  onOpenSettings = null,
  paymentInSettings = null,
}) {
  const { openPreview } = usePreview();
  const bankAccounts = useBankAccounts();

  // Parties from centralized storage with live reactive subscription
  const [partiesList, setPartiesList] = useState(() => {
    try {
      return (partiesStorage && typeof partiesStorage.getParties === 'function')
        ? (partiesStorage.getParties() || [])
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (partiesStorage && typeof partiesStorage.subscribe === 'function') {
      return partiesStorage.subscribe((parties) => {
        setPartiesList(parties || []);
      });
    }
    const handler = () => {
      setPartiesList(partiesStorage?.getParties?.() || []);
    };
    if (typeof window !== 'undefined' && partiesStorage?.EVENT_NAME) {
      window.addEventListener(partiesStorage.EVENT_NAME, handler);
      return () => window.removeEventListener(partiesStorage.EVENT_NAME, handler);
    }
  }, []);

  // Form State: Party & Dropdown
  const [partyName, setPartyName] = useState(editData?.partyName || editData?.party || '');
  const [isPartyDropdownOpen, setIsPartyDropdownOpen] = useState(false);
  const [partySearchQuery, setPartySearchQuery] = useState('');
  const [showAddPartyModal, setShowAddPartyModal] = useState(false);
  const [addPartyForm, setAddPartyForm] = useState({
    name: '',
    phone: '',
    email: '',
    gstin: '',
    state: '',
    stateCode: '',
    billingAddress: '',
    shippingAddress: '',
    balance: '0',
    openingBalance: 0,
    type: 'CUSTOMER',
  });

  // Form State: Receipt Information
  const [receiptNo, setReceiptNo] = useState(() => {
    if (editData?.receiptNo) {
      return String(editData.receiptNo).replace(/^[A-Za-z]+-0*/i, '');
    }
    return salesStorage.getNextPaymentInRawNumber ? salesStorage.getNextPaymentInRawNumber() : '1';
  });

  const [paymentDate, setPaymentDate] = useState(() => {
    const d = editData?.date;
    if (!d) return new Date().toLocaleDateString('en-GB');
    // If already ISO (YYYY-MM-DD), convert to DD/MM/YYYY for display
    if (d.includes('-') && d.split('-')[0].length === 4) {
      const [y, m, day] = d.split('-');
      return `${day}/${m}/${y}`;
    }
    return d;
  });
  const [paymentTime, setPaymentTime] = useState(
    editData?.time ||
      new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
  );

  // Form State: Payment Splits
  const [paymentRows, setPaymentRows] = useState(() => {
    if (editData?.paymentSplits && Array.isArray(editData.paymentSplits) && editData.paymentSplits.length > 0) {
      return editData.paymentSplits;
    }
    if (editData?.receivedAmount || editData?.total) {
      return [
        {
          id: 1,
          type: editData.paymentType || 'Cash',
          amount: String(editData.receivedAmount || editData.total || ''),
        },
      ];
    }
    return [];
  });

  // Calculate total payment amount from rows
  const totalPaymentAmount = useMemo(() => {
    return paymentRows.reduce((acc, r) => acc + (parseFloat(r.amount) || 0), 0);
  }, [paymentRows]);

  // Settings sync (from prop or settingsStorage)
  const [activeSettings, setActiveSettings] = useState(() => {
    if (paymentInSettings) return paymentInSettings;
    const s = settingsStorage.getSettings();
    return {
      discountDuringPayments: s.discountDuringPayments ?? true,
      linkPaymentsToInvoices: (s.linkPaymentsInvoices ?? s.linkPaymentsToInvoices) ?? true,
    };
  });

  useEffect(() => {
    if (paymentInSettings) {
      setActiveSettings(paymentInSettings);
    }
  }, [paymentInSettings]);

  useEffect(() => {
    const unsub = settingsStorage.subscribe((s) => {
      setActiveSettings((prev) => ({
        discountDuringPayments: s.discountDuringPayments ?? prev.discountDuringPayments,
        linkPaymentsToInvoices: (s.linkPaymentsInvoices ?? s.linkPaymentsToInvoices) ?? prev.linkPaymentsToInvoices,
      }));
    });
    return unsub;
  }, []);

  // Form State: Right Column Received Amount
  const [receivedAmount, setReceivedAmount] = useState(() => {
    if (editData?.receivedAmount) return String(editData.receivedAmount);
    if (editData?.total) return String(editData.total);
    return '';
  });

  // Form State: Discount during Payments
  const [discountAmount, setDiscountAmount] = useState(() => {
    if (editData?.discountAmount !== undefined) return String(editData.discountAmount);
    if (editData?.discount !== undefined) return String(editData.discount);
    return '';
  });

  const effectiveDiscount = activeSettings.discountDuringPayments ? (parseFloat(discountAmount) || 0) : 0;
  const numReceived = paymentRows.length > 0 ? totalPaymentAmount : (parseFloat(receivedAmount) || 0);
  const totalSettledAmount = numReceived + effectiveDiscount;

  // Unpaid Invoices & Link Payments to Invoices
  const [unpaidInvoices, setUnpaidInvoices] = useState([]);
  const [invoiceAllocations, setInvoiceAllocations] = useState(() => editData?.allocations || {});

  useEffect(() => {
    if (!partyName || !activeSettings.linkPaymentsToInvoices) {
      setUnpaidInvoices([]);
      return;
    }
    const refreshUnpaid = () => {
      const allInvoices = salesStorage.getAllSaleInvoices() || [];
      const targetParty = partyName.trim().toLowerCase();
      const matched = allInvoices.filter((inv) => {
        const pName = (inv.partyName || inv.party || '').trim().toLowerCase();
        if (pName !== targetParty) return false;
        const bal = Number(inv.balance !== undefined ? inv.balance : (inv.total || 0));
        return bal > 0.01;
      });
      setUnpaidInvoices(matched);
    };
    refreshUnpaid();
    if (authStore.getToken()) {
      salesStorage.syncFromBackend?.().catch(() => {});
    }
    const onUpdated = () => refreshUnpaid();
    window.addEventListener('taxzilla_sales_data_updated', onUpdated);
    return () => window.removeEventListener('taxzilla_sales_data_updated', onUpdated);
  }, [partyName, activeSettings.linkPaymentsToInvoices]);

  const handleAutoAllocate = () => {
    let remaining = totalSettledAmount;
    const newAlloc = {};
    for (const inv of unpaidInvoices) {
      if (remaining <= 0) break;
      const bal = Number(inv.balance !== undefined ? inv.balance : (inv.total || 0));
      const allocateForThis = Math.min(remaining, bal);
      newAlloc[inv.id] = allocateForThis;
      remaining -= allocateForThis;
    }
    setInvoiceAllocations(newAlloc);
    showToast('Auto-allocated payment against unpaid invoices');
  };

  const handleToggleInvoiceAllocation = (inv) => {
    const invId = inv.id;
    const curAlloc = parseFloat(invoiceAllocations[invId]) || 0;
    const bal = Number(inv.balance !== undefined ? inv.balance : (inv.total || 0));
    if (curAlloc > 0) {
      setInvoiceAllocations((prev) => {
        const copy = { ...prev };
        delete copy[invId];
        return copy;
      });
    } else {
      const alreadyAllocated = Object.entries(invoiceAllocations)
        .filter(([k]) => String(k) !== String(invId))
        .reduce((sum, [_, v]) => sum + (parseFloat(v) || 0), 0);
      if (totalSettledAmount <= 0) {
        // User checked an invoice before entering Received Amount: populate Received Amount cleanly so allocation never exceeds payment.
        const nextReceived = Math.max(0, alreadyAllocated + bal - effectiveDiscount);
        if (nextReceived > 0) {
          if (paymentRows.length === 1) {
            updatePaymentRow(0, 'amount', String(nextReceived));
          } else {
            setReceivedAmount(String(nextReceived));
          }
        }
        setInvoiceAllocations((prev) => ({
          ...prev,
          [invId]: bal,
        }));
        return;
      }
      const available = Math.max(0, totalSettledAmount - alreadyAllocated);
      const toAllocate = Math.min(bal, available);
      if (toAllocate <= 0) {
        showToast('Entered received amount is already allocated across invoices.');
        return;
      }
      setInvoiceAllocations((prev) => ({
        ...prev,
        [invId]: toAllocate,
      }));
    }
  };

  const handleInvoiceAmountChange = (invId, val) => {
    const num = parseFloat(val);
    setInvoiceAllocations((prev) => {
      if (isNaN(num) || num <= 0) {
        const copy = { ...prev };
        delete copy[invId];
        return copy;
      }
      return { ...prev, [invId]: num };
    });
  };

  const totalAllocated = useMemo(() => {
    return Object.values(invoiceAllocations).reduce((sum, v) => sum + (parseFloat(v) || 0), 0);
  }, [invoiceAllocations]);

  const unallocatedCredit = Math.max(0, totalSettledAmount - totalAllocated);

  // Reference No.
  const [referenceNo, setReferenceNo] = useState(editData?.referenceNo || '');

  // Description / Remarks
  const [showDescription, setShowDescription] = useState(Boolean(editData?.description));
  const [description, setDescription] = useState(editData?.description || '');

  // File / Photo Attachment
  const [attachedFileName, setAttachedFileName] = useState('');
  const [attachedFile, setAttachedFile] = useState(null);

  // Menus, Modals & Toast State
  const [showCalculator, setShowCalculator] = useState(false);
  const [showPrintMenu, setShowPrintMenu] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [customSharePhone, setCustomSharePhone] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [isCopied, setIsCopied] = useState(false);

  // Refs
  const partyDropdownRef = useRef(null);
  const partyInputRef = useRef(null);
  const printMenuRef = useRef(null);
  const calculatorBtnRef = useRef(null);
  const modalRef = useRef(null);
  const fileInputRef = useRef(null);

  // Resolve selected party details
  const selectedParty = useMemo(() => {
    if (!partyName) return null;
    return partiesList.find((p) => p.name?.toLowerCase() === partyName.toLowerCase()) || null;
  }, [partyName, partiesList]);

  const selectedPartyBalance = useMemo(() => {
    if (!selectedParty) return '0';
    const val = selectedParty.currentBalance ?? selectedParty.balance ?? 0;
    return String(val);
  }, [selectedParty]);

  // Filter parties for search dropdown
  const filteredParties = useMemo(() => {
    const q = (partySearchQuery || '').trim().toLowerCase();
    if (!q) return partiesList;
    return partiesList.filter(
      (p) =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.phone && p.phone.includes(q))
    );
  }, [partiesList, partySearchQuery]);

  // Sync receivedAmount with paymentRows sum when paymentRows changes
  useEffect(() => {
    if (paymentRows.length > 0) {
      setReceivedAmount(totalPaymentAmount > 0 ? String(totalPaymentAmount) : '');
    }
  }, [totalPaymentAmount, paymentRows.length]);

  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (partyDropdownRef.current && !partyDropdownRef.current.contains(e.target)) {
        setIsPartyDropdownOpen(false);
      }
      if (printMenuRef.current && !printMenuRef.current.contains(e.target)) {
        setShowPrintMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 2800);
  };

  // Payment Row Operations
  const addPaymentRow = () => {
    if (paymentRows.length === 0) {
      setPaymentRows([
        {
          id: 1,
          type: 'Cash',
          amount: receivedAmount || '',
        },
      ]);
    } else {
      const nextType = paymentRows.some((r) => r.type === 'Cheque')
        ? 'Bank Transfer'
        : 'Cheque';
      setPaymentRows((prev) => [
        ...prev,
        {
          id: Date.now(),
          type: nextType,
          amount: '',
        },
      ]);
    }
  };

  const updatePaymentRow = (index, field, value) => {
    setPaymentRows((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const removePaymentRow = (index) => {
    setPaymentRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleReceivedAmountDirectChange = (val) => {
    setReceivedAmount(val);
    if (paymentRows.length === 1) {
      updatePaymentRow(0, 'amount', val);
    }
  };

  // Date conversion helpers
  const getIsoDate = (dStr) => {
    if (!dStr) return new Date().toISOString().split('T')[0];
    const parts = dStr.split('/');
    if (parts.length === 3) {
      const [d, m, y] = parts;
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return new Date().toISOString().split('T')[0];
  };

  const handleIsoDateChange = (isoDate) => {
    if (!isoDate) return;
    const [y, m, d] = isoDate.split('-');
    setPaymentDate(`${d}/${m}/${y}`);
  };

  // Select Party from Dropdown
  const handleSelectParty = (p) => {
    setPartyName(p.name);
    setPartySearchQuery('');
    setIsPartyDropdownOpen(false);
    if (p.phone && p.phone !== '-') {
      setCustomSharePhone(p.phone);
    }
    // Auto initialize payment rows if empty and party has receivable balance
    const balNum = Number(p.currentBalance ?? p.balance ?? 0);
    if (paymentRows.length === 0 && balNum > 0 && !receivedAmount) {
      setReceivedAmount(String(balNum));
    }
  };

  // Handle Save New Party from Modal
  const handleSaveNewParty = (createdParty) => {
    if (createdParty?.name) {
      setPartyName(createdParty.name);
      setPartySearchQuery('');
      setIsPartyDropdownOpen(false);
      showToast(`Party "${createdParty.name}" added and selected!`);
    }
    setShowAddPartyModal(false);
  };

  // Image / File attachment
  const handleFileAttach = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setAttachedFile(file);
      setAttachedFileName(file.name);
      showToast(`Attached: ${file.name}`);
    }
  };

  // Normalizes record with full fields
  const getPaymentRecord = () => {
    const finalReceived = paymentRows.length > 0 ? totalPaymentAmount : (parseFloat(receivedAmount) || 0);
    const cleanReceiptNo = String(receiptNo).trim();
    const configuredPrefix = settingsStorage.getSetting('prefixes', {})?.paymentIn || 'RCPT';
    const formattedReceiptNo = cleanReceiptNo.startsWith(`${configuredPrefix}-`) || cleanReceiptNo.startsWith('PAY-') || cleanReceiptNo.startsWith('RCPT-')
      ? cleanReceiptNo
      : `${configuredPrefix}-${String(cleanReceiptNo || '1').padStart(3, '0')}`;

    const matchedParty = selectedParty || partiesList.find(
      (p) => p.name?.toLowerCase() === (partyName || '').toLowerCase()
    );
    const partyPhone = matchedParty?.phone && matchedParty.phone !== '-' ? matchedParty.phone : '';
    const partyEmail = matchedParty?.email && matchedParty.email !== '-' ? matchedParty.email : '';

    const activeSplitRows = paymentRows.filter((row) => (parseFloat(row.amount) || 0) > 0);
    const effectiveRows = activeSplitRows.length > 0 ? activeSplitRows : paymentRows;
    const primaryMode = effectiveRows.length > 0 ? effectiveRows[0].type : 'Cash';
    const splitSummary = effectiveRows.map((row) => `${row.type}: ₹${row.amount}`).join(', ');

    const linkedInvoicesList = Object.entries(invoiceAllocations)
      .filter(([_, amt]) => (parseFloat(amt) || 0) > 0)
      .map(([invId, amt]) => {
        const inv = unpaidInvoices.find((x) => String(x.id) === String(invId));
        return {
          invoiceId: invId,
          invoiceNo: inv?.docNo || inv?.invoiceNo || invId,
          amount: parseFloat(amt) || 0,
        };
      });

    return {
      id: editData?.id || Date.now(),
      receiptNo: formattedReceiptNo,
      date: paymentDate,
      time: paymentTime,
      partyName: partyName || '',
      party: partyName || '',
      partyId: matchedParty?.id || null,
      phone: partyPhone,
      email: partyEmail,
      paymentType: effectiveRows.length > 1 ? 'Split' : primaryMode,
      paymentMode: primaryMode,
      paymentSplits: paymentRows,
      splitSummary,
      referenceNo: referenceNo || '',
      description: description || '',
      receivedAmount: finalReceived,
      discountAmount: effectiveDiscount,
      discount: effectiveDiscount,
      totalSettled: totalSettledAmount,
      total: finalReceived,
      allocations: invoiceAllocations,
      linkedInvoices: linkedInvoicesList,
      attachedFileName: attachedFileName || '',
      status: 'Received',
    };
  };

  // Receipt Share Text for WhatsApp/Email/Clipboard
  const getReceiptShareText = (record) => {
    const r = record || getPaymentRecord();
    const amtFormatted = Number(r.receivedAmount || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const discFormatted = Number(r.discountAmount || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    return (
      `🧾 *PAYMENT RECEIPT*\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `*Receipt No:* ${r.receiptNo}\n` +
      `*Date:* ${r.date} ${r.time ? `(${r.time})` : ''}\n` +
      `*Received From:* ${r.partyName}\n` +
      (r.phone ? `*Phone:* ${r.phone}\n` : '') +
      `*Payment Mode:* ${r.paymentType} ${r.splitSummary ? `(${r.splitSummary})` : ''}\n` +
      (r.referenceNo ? `*Ref / Cheque No:* ${r.referenceNo}\n` : '') +
      `*Amount Received:* ₹ ${amtFormatted}\n` +
      (r.discountAmount > 0 ? `*Settlement Discount:* ₹ ${discFormatted}\n*Total Settled:* ₹ ${Number(r.totalSettled || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` : '') +
      (r.linkedInvoices?.length > 0 ? `*Linked Invoices:* ${r.linkedInvoices.map((x) => `${x.invoiceNo} (₹${x.amount})`).join(', ')}\n` : '') +
      (r.description ? `*Note:* ${r.description}\n` : '') +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `Thank you for your payment!\n` +
      `_Taxzilla Accounts Solutions_`
    );
  };

  // Save Handlers
  const persistPayment = async () => {
    const finalAmt = paymentRows.length > 0 ? totalPaymentAmount : (parseFloat(receivedAmount) || 0);
    // A party is mandatory. Text typed in the search box (not picked) must be an existing party of this firm; a
    // previously picked party is never reused for different text. A picked/just-added party not yet on the server is
    // created below, as before.
    const typedParty = (partySearchQuery || '').trim();
    const partyCheck = requireParty({
      partyId: typedParty ? null : selectedParty?.id,
      partyName: typedParty || partyName,
      kind: 'party',
      allowNewName: !typedParty && Boolean(partyName.trim()),
    }, modalRef.current);
    if (!partyCheck.ok) return null;
    if (finalAmt <= 0) {
      showToast('Please enter received amount.');
      return null;
    }
    const r = getPaymentRecord();
    const checkedParty = partyCheck.partyId
      ? partiesList.find((p) => String(p.id) === String(partyCheck.partyId)) || { id: partyCheck.partyId, name: partyCheck.partyName }
      : null;
    r.partyName = partyCheck.partyName;
    r.party = partyCheck.partyName;
    r.partyId = checkedParty?.id || null;

    const isUuid = (id) => /^[0-9a-fA-F-]{36}$/.test(String(id || ''));
    const isEditingBackendPayment = Boolean(editData?.id && isUuid(editData.id));
    const previousAllocations = (editData?.allocations && typeof editData.allocations === 'object') ? editData.allocations : {};

    let targetParty = checkedParty;
    if (!targetParty || !isUuid(targetParty.id)) {
      if (partyCheck.partyName) {
        try {
          const created = await partiesStorage.addParty({
            name: partyCheck.partyName,
            billingAddress: '',
            shippingAddress: '',
            state: '',
          });
          if (created?.id && isUuid(created.id)) {
            targetParty = created;
          }
        } catch (pErr) {
          console.warn('[PaymentIn] Party auto-save notice:', pErr);
        }
      }
    }
    if (!targetParty?.id) {
      // Never save a receipt without a real party.
      notifyPartyError(PARTY_MESSAGES.partyInvalid, modalRef.current);
      return null;
    }
    r.partyId = targetParty.id;

    const willPersistToBackend = Boolean(authStore.getToken() && isUuid(targetParty?.id));

    if (activeSettings.linkPaymentsToInvoices && totalAllocated > totalSettledAmount + 0.005) {
      const msg = `Linked invoice amount (₹${totalAllocated.toFixed(2)}) cannot exceed received + discount amount (₹${totalSettledAmount.toFixed(2)}). Please adjust the linked amount or received amount.`;
      showToast(msg);
      if (typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert(msg);
      }
      return null;
    }

    // Update Party Current Balance locally only when offline / non-backend; when authenticated,
    // POST/PUT /payments adjusts party balance atomically on the server and re-syncs below.
    if (targetParty && !willPersistToBackend) {
      const previousSettled = editData
        ? Number(editData.totalSettled ?? editData.receivedAmount ?? editData.total ?? 0)
        : 0;
      const curBal = Number(targetParty.currentBalance ?? targetParty.balance ?? 0);
      const nextBal = curBal - (totalSettledAmount - previousSettled);
      partiesStorage.updateParty(targetParty.id, {
        currentBalance: nextBal,
        balance: nextBal.toFixed(2),
      });
    }

    // Update Linked Invoices balances and statuses in salesStorage (applying only the change vs the previous allocation)
    const backendAllocations = [];
    if (activeSettings.linkPaymentsToInvoices) {
      const invIds = new Set([...Object.keys(invoiceAllocations), ...Object.keys(previousAllocations)]);
      let localInvoices = salesStorage.getAllSaleInvoices() || [];
      let localChanged = false;
      for (const invId of invIds) {
        const numAlloc = parseFloat(invoiceAllocations[invId]) || 0;
        const delta = numAlloc - (parseFloat(previousAllocations[invId]) || 0);
        if (numAlloc > 0 && isUuid(invId)) {
          backendAllocations.push({ transactionId: invId, amount: numAlloc });
        }
        if (Math.abs(delta) < 0.005) continue;
        const inv = localInvoices.find((x) => String(x.id) === String(invId));
        if (!inv) continue;
        const total = Number(inv.total || 0);
        const curBal = Number(inv.balance !== undefined ? inv.balance : total);
        const newBal = Math.min(total || Infinity, Math.max(0, curBal - delta));
        const newPaid = Math.max(0, Number(inv.paidAmount ?? inv.received ?? 0) + delta);
        const updatedInv = {
          ...inv,
          balance: newBal,
          paidAmount: newPaid,
          received: newPaid,
          receivedPaid: newPaid,
          status: newBal <= 0.01 ? 'Paid' : (newPaid > 0 ? 'Partial' : 'Unpaid'),
        };
        if (willPersistToBackend && isUuid(inv.id)) {
          // Backend invoice balances are updated by the payment allocations; only refresh the local cache here.
          localInvoices = localInvoices.map((x) => (String(x.id) === String(inv.id) ? updatedInv : x));
          localChanged = true;
        } else {
          salesStorage.saveSaleInvoice(updatedInv);
        }
      }
      if (localChanged) salesStorage.saveSaleInvoices(localInvoices);
    } else {
      // Linking is off: keep any allocations the payment already has (e.g. direct invoice settlements).
      for (const [invId, amt] of Object.entries(previousAllocations)) {
        if (isUuid(invId) && Number(amt) > 0) backendAllocations.push({ transactionId: invId, amount: Number(amt) });
      }
    }

    let finalRecord = r;
    const savedSplitRecords = [];

    // Persist to backend if token exists
    if (willPersistToBackend) {
      const isoDate = getIsoDate(paymentDate);
      try {
        let accounts = accountsStorage.getAccounts();
        if (!accounts || accounts.length === 0) {
          accounts = await accountsStorage.syncFromBackend();
        }

        const backendRef = r.receiptNo && r.referenceNo
          ? `${r.receiptNo} | ${r.referenceNo}`
          : (r.receiptNo || r.referenceNo || '');

        const activeSplitRows = paymentRows.filter((row) => (parseFloat(row.amount) || 0) > 0);

        if (!isEditingBackendPayment && activeSplitRows.length > 1) {
          const remainingAllocs = backendAllocations.map((a) => ({ ...a }));
          for (let i = 0; i < activeSplitRows.length; i++) {
            const split = activeSplitRows[i];
            const splitAmt = parseFloat(split.amount) || 0;
            const splitDiscount = i === 0 && effectiveDiscount > 0 ? effectiveDiscount : 0;
            let budget = splitAmt + splitDiscount;
            const splitAllocs = [];
            for (const alloc of remainingAllocs) {
              if (budget <= 0) break;
              if (alloc.amount <= 0) continue;
              const take = Math.min(budget, alloc.amount);
              splitAllocs.push({ transactionId: alloc.transactionId, amount: take });
              alloc.amount -= take;
              budget -= take;
            }
            const splitAccId = pickAccountForMode(accounts, split.type)?.id || null;
            const splitPayload = {
              direction: 'IN',
              partyId: targetParty.id,
              accountId: splitAccId,
              date: isoDate,
              amount: splitAmt,
              mode: toPaymentCode(split.type),
              reference: backendRef,
              notes: (r.description || '').trim(),
              discountAmount: splitDiscount,
              allocations: splitAllocs,
            };
            const createdSplit = await api.payments.create(splitPayload);
            savedSplitRecords.push({
              ...r,
              id: createdSplit?.id || `${r.id}-${i + 1}`,
              accountId: createdSplit?.accountId || splitAccId,
              paymentType: split.type,
              paymentMode: split.type,
              receivedAmount: splitAmt,
              total: splitAmt,
              discountAmount: splitDiscount,
              discount: splitDiscount,
              totalSettled: splitAmt + splitDiscount,
            });
          }
          if (savedSplitRecords.length > 0) {
            finalRecord = savedSplitRecords[0];
          }
        } else {
          // UPI / Card / Cheque / Bank Transfer / Net Banking settle into a bank account, Cash into cash-in-hand.
          const targetAccountId = pickAccountForMode(accounts, r.paymentMode)?.id || null;
          const payload = {
            direction: 'IN',
            partyId: targetParty.id,
            accountId: targetAccountId,
            date: isoDate,
            amount: finalAmt,
            mode: toPaymentCode(r.paymentMode),
            reference: backendRef,
            notes: (r.description || '').trim(),
            // Structured field since V5 (payments.discount_amount).
            discountAmount: effectiveDiscount > 0 ? effectiveDiscount : 0,
            allocations: backendAllocations,
          };

          // Editing must update the existing backend payment; creating a new one would double the party/account balances.
          const savedBackendPayment = isEditingBackendPayment
            ? await api.payments.update(editData.id, payload)
            : await api.payments.create(payload);

          if (savedBackendPayment?.id) {
            finalRecord = {
              ...r,
              id: savedBackendPayment.id,
              accountId: savedBackendPayment.accountId || targetAccountId,
            };
          }
        }
        accountsStorage.syncFromBackend().catch(() => {});
        partiesStorage.syncFromBackend?.().catch(() => {});
        salesStorage.syncFromBackend?.(true).catch(() => {});
      } catch (e) {
        const errMsg = e?.message || 'Unable to save payment on server.';
        console.warn('[PaymentIn] Backend payment save failed:', errMsg, e);
        showToast(`Payment not saved: ${errMsg}`);
        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
          window.alert(`Payment-In not saved.\n\n${errMsg}`);
        }
        return null;
      }
    }

    // Save EXACTLY ONCE to salesStorage with final ID after backend confirmation
    if (savedSplitRecords.length > 1) {
      for (const splitRec of savedSplitRecords) {
        salesStorage.savePaymentIn(splitRec);
      }
    } else {
      salesStorage.savePaymentIn(finalRecord);
    }

    return finalRecord;
  };

  const handleSave = async () => {
    const r = await persistPayment();
    if (r) {
      if (onSave) onSave(r, false);
      onClose();
    }
  };

  const handleSaveAndNew = async () => {
    const r = await persistPayment();
    if (r) {
      if (onSave) onSave(r, true);
      const nextNum = salesStorage.getNextPaymentInRawNumber ? salesStorage.getNextPaymentInRawNumber() : ((parseInt(String(receiptNo).replace(/\D+/g, ''), 10) || 1) + 1);
      setReceiptNo(String(nextNum));
      setPartyName('');
      setPartySearchQuery('');
      setPaymentRows([]);
      setReceivedAmount('');
      setReferenceNo('');
      setDescription('');
      setShowDescription(false);
      setAttachedFileName('');
      setAttachedFile(null);
      showToast(`Receipt ${r.receiptNo} saved! Ready for #${nextNum}.`);
    }
  };

  const handlePrint = () => {
    setShowPrintMenu(false);
    const r = getPaymentRecord();
    printPaymentReceipt(r);
  };

  const handleSaveAndPrint = async () => {
    setShowPrintMenu(false);
    const r = await persistPayment();
    if (r) {
      if (onSave) onSave(r, false);
      printPaymentReceipt(r);
      onClose();
    }
  };

  // WhatsApp Share
  const handleWhatsAppShare = (phoneOverride) => {
    const r = getPaymentRecord();
    const text = encodeURIComponent(getReceiptShareText(r));
    const targetPhone = (phoneOverride !== undefined ? phoneOverride : customSharePhone || r.phone || '').replace(
      /[^0-9]/g,
      ''
    );
    const url = targetPhone
      ? `https://api.whatsapp.com/send?phone=${targetPhone}&text=${text}`
      : `https://api.whatsapp.com/send?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    showToast(`Opening WhatsApp for ${r.partyName}...`);
    setShowShareModal(false);
  };

  // Email Share
  const handleEmailShare = () => {
    const r = getPaymentRecord();
    const subject = encodeURIComponent(`Payment Receipt ${r.receiptNo} - ${r.partyName}`);
    const body = encodeURIComponent(getReceiptShareText(r));
    window.open(`mailto:${r.email || ''}?subject=${subject}&body=${body}`, '_blank');
    showToast(`Opening Email composer for ${r.receiptNo}...`);
    setShowShareModal(false);
  };

  // Copy share text
  const handleCopyShareText = () => {
    const r = getPaymentRecord();
    const shareText = getReceiptShareText(r);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareText).then(() => {
        setIsCopied(true);
        showToast('Receipt details copied to clipboard!');
        setTimeout(() => setIsCopied(false), 2000);
      });
    } else {
      showToast('Receipt details copied!');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 md:p-5 font-sans select-none">
      <div
        ref={modalRef}
        className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150 relative"
      >
        {/* TOAST NOTIFICATION */}
        {toastMessage && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-60 bg-slate-900/95 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-150 backdrop-blur-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* 1. TOP HEADER */}
        <div className="px-4 sm:px-6 py-4 flex items-center justify-between border-b border-slate-100 bg-white shrink-0">
          <h2 className="text-xl font-bold text-slate-800 tracking-tight">Payment-In</h2>
          <div className="flex items-center gap-3">
            {/* Calculator Icon */}
            <button
              ref={calculatorBtnRef}
              type="button"
              onClick={() => setShowCalculator((prev) => !prev)}
              className="p-1.5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition cursor-pointer"
              title="Calculator"
            >
              <Calculator className="w-5 h-5 stroke-[1.8]" />
            </button>

            {/* Settings Icon */}
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-1.5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition cursor-pointer"
              title="Payment-In Settings"
            >
              <Settings className="w-5 h-5 stroke-[1.8]" />
            </button>

            {/* Circular Close Icon */}
            <button
              type="button"
              onClick={onClose}
              className="w-6 h-6 rounded-full bg-slate-300 hover:bg-slate-400 text-white flex items-center justify-center transition cursor-pointer ml-1"
              title="Close"
            >
              <X className="w-3.5 h-3.5 stroke-[2.8]" />
            </button>
          </div>
        </div>

        {/* 2. MODAL BODY */}
        <div className="p-4 sm:p-6 bg-white flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-start">
            
            {/* LEFT COLUMN */}
            <div className="col-span-1 md:col-span-7 space-y-4">
              
              {/* Party Select Input with Floating Label */}
              <div className="relative" ref={partyDropdownRef}>
                <label className="absolute -top-2 left-2.5 bg-white px-1 text-[11px] font-medium text-blue-600 z-10 pointer-events-none">
                  Party <span className="text-rose-500">*</span>
                </label>
                
                <div
                  onClick={() => {
                    setIsPartyDropdownOpen(true);
                    partyInputRef.current?.focus();
                  }}
                  className="w-full border border-blue-500 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 bg-white flex items-center justify-between cursor-pointer focus-within:ring-2 focus-within:ring-blue-500/10 transition"
                >
                  <input
                    ref={partyInputRef}
                    type="text"
                    data-party-field="party"
                    aria-required="true"
                    value={partySearchQuery !== '' ? partySearchQuery : partyName}
                    onChange={(e) => {
                      setPartySearchQuery(e.target.value);
                      setIsPartyDropdownOpen(true);
                    }}
                    onFocus={() => setIsPartyDropdownOpen(true)}
                    placeholder=""
                    className="w-full outline-none bg-transparent font-semibold text-slate-800 text-xs"
                  />
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 ml-1.5 pointer-events-none" />
                </div>

                {/* Balance Display below Party Field */}
                {partyName && (
                  <div className="text-[11px] font-bold text-rose-500 mt-1 pl-1">
                    BAL: {selectedPartyBalance}
                  </div>
                )}

                {/* Party Search Dropdown Menu */}
                {isPartyDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-lg shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    {/* Header Row */}
                    <div className="flex items-center justify-between px-3.5 py-2.5 bg-sky-50/60 border-b border-slate-100 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setIsPartyDropdownOpen(false);
                          setAddPartyForm({
                            name: partySearchQuery || '',
                            phone: '',
                            email: '',
                            gstin: '',
                            state: '',
                            stateCode: '',
                            billingAddress: '',
                            shippingAddress: '',
                            balance: '0',
                            openingBalance: 0,
                            type: 'CUSTOMER',
                          });
                          setShowAddPartyModal(true);
                        }}
                        className="text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1.5 cursor-pointer hover:underline"
                      >
                        <PlusCircle className="w-4 h-4 text-blue-600" />
                        <span>Add Party</span>
                      </button>
                      <span className="text-slate-400 font-medium text-[11px]">Party Balance</span>
                    </div>

                    {/* Parties List */}
                    <div className="max-h-52 overflow-y-auto divide-y divide-slate-50">
                      {filteredParties.length > 0 ? (
                        filteredParties.map((p) => {
                          const bal = p.currentBalance ?? p.balance ?? 0;
                          return (
                            <div
                              key={p.id || p.name}
                              onClick={() => handleSelectParty(p)}
                              className="flex items-center justify-between px-3.5 py-2.5 hover:bg-sky-50/70 cursor-pointer transition text-xs"
                            >
                              <span className="font-semibold text-slate-800">{p.name}</span>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-700">{bal}</span>
                                <div className="w-4 h-4 rounded-xs bg-emerald-500 text-white flex items-center justify-center shrink-0">
                                  <ArrowDownLeft className="w-3 h-3 stroke-[3]" />
                                </div>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="px-4 py-3 text-center text-xs text-slate-400">
                          No party found matching &ldquo;{partySearchQuery}&rdquo;
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Payment Types Container / Card */}
              {paymentRows.length > 0 ? (
                <div className="border border-slate-200 rounded-xl p-3.5 bg-white shadow-2xs space-y-3 mt-3">
                  {paymentRows.map((row, idx) => (
                    <div key={row.id || idx} className="flex items-center gap-3">
                      {/* Payment Type */}
                      <div className="relative flex-1">
                        <label className="absolute -top-2 left-2.5 bg-white px-1 text-[10px] font-medium text-slate-500 z-10 pointer-events-none">
                          Payment Type
                        </label>
                        <div className="relative">
                          <select
                            value={row.type}
                            onChange={(e) => updatePaymentRow(idx, 'type', e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 bg-white appearance-none cursor-pointer pr-8"
                          >
                            <option value="Cash">Cash</option>
                            <option value="Cheque">Cheque</option>
                            <option value="Bank Transfer">Bank Transfer</option>
                            <option value="UPI">UPI</option>
                            <option value="Card">Card</option>
                            <option value="Net Banking">Net Banking</option>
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
                          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                        </div>
                      </div>

                      {/* Amount */}
                      <div className="relative flex-1">
                        <label className="absolute -top-2 left-2.5 bg-white px-1 text-[10px] font-medium text-slate-500 z-10 pointer-events-none">
                          Amount
                        </label>
                        <input
                          type="number"
                          placeholder="0"
                          value={row.amount}
                          onChange={(e) => updatePaymentRow(idx, 'amount', e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 bg-white"
                        />
                      </div>

                      {/* Trash Delete */}
                      <button
                        type="button"
                        onClick={() => removePaymentRow(idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                        title="Remove Payment Type"
                      >
                        <Trash2 className="w-4 h-4 stroke-[1.8]" />
                      </button>
                    </div>
                  ))}

                  {/* Reference No. input */}
                  <div className="pt-1">
                    <input
                      type="text"
                      placeholder="Reference No."
                      value={referenceNo}
                      onChange={(e) => setReferenceNo(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 bg-white"
                    />
                  </div>

                  {/* Footer inside Card */}
                  <div className="flex items-center justify-between pt-1 text-xs">
                    <button
                      type="button"
                      onClick={addPaymentRow}
                      className="text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Payment type</span>
                    </button>
                    <div className="font-bold text-slate-800 text-xs">
                      Total payment: {totalPaymentAmount}
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={addPaymentRow}
                  className="text-blue-600 hover:text-blue-700 font-semibold text-xs flex items-center gap-1.5 cursor-pointer my-2.5 py-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Payment type</span>
                </button>
              )}

              {/* Description Button & Textarea */}
              <div className="space-y-2 mt-4">
                <button
                  type="button"
                  onClick={() => setShowDescription((prev) => !prev)}
                  className="flex items-center gap-2 px-3.5 py-2 border border-slate-300 rounded-lg text-slate-500 hover:text-slate-700 hover:border-slate-400 text-xs font-bold transition cursor-pointer bg-white"
                >
                  <FileText className="w-4 h-4 text-slate-400" />
                  <span>+ ADD DESCRIPTION</span>
                </button>

                {showDescription && (
                  <textarea
                    rows={3}
                    placeholder="Description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-3 text-xs text-slate-700 outline-none focus:border-blue-500 bg-white resize-none placeholder:text-slate-400 animate-in fade-in duration-150"
                  />
                )}
              </div>

              {/* Camera Attachment Button */}
              <div className="mt-3 flex items-center gap-3">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileAttach}
                  accept="image/*"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-100 transition cursor-pointer relative"
                  title="Attach Receipt Photo"
                >
                  <Camera className="w-5 h-5 stroke-[1.8]" />
                  <span className="absolute -top-0.5 -right-0.5 text-[11px] font-bold text-slate-500 leading-none">+</span>
                </button>
                {attachedFileName && (
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    <Check className="w-3 h-3 stroke-[3]" />
                    <span>{attachedFileName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachedFileName('');
                        setAttachedFile(null);
                      }}
                      className="text-slate-400 hover:text-rose-500 ml-1 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              {/* Link Payments to Invoices Section */}
              {activeSettings.linkPaymentsToInvoices && partyName && (
                <div className="mt-4 border border-blue-100 rounded-xl bg-blue-50/20 p-3.5 space-y-2.5 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <FileText className="w-4 h-4 text-blue-600" />
                      <span>Link to Invoices ({unpaidInvoices.length})</span>
                    </div>
                    {unpaidInvoices.length > 0 && (
                      <button
                        type="button"
                        onClick={handleAutoAllocate}
                        className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 bg-white border border-blue-200 rounded-md px-2 py-0.5 shadow-2xs hover:bg-blue-50 transition cursor-pointer"
                      >
                        Auto Link
                      </button>
                    )}
                  </div>

                  {unpaidInvoices.length > 0 ? (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {unpaidInvoices.map((inv) => {
                        const bal = Number(inv.balance !== undefined ? inv.balance : (inv.total || 0));
                        const isAllocated = (parseFloat(invoiceAllocations[inv.id]) || 0) > 0;
                        const allocValue = invoiceAllocations[inv.id] !== undefined ? invoiceAllocations[inv.id] : '';
                        return (
                          <div
                            key={inv.id}
                            className={`flex items-center justify-between p-2 rounded-lg border text-xs transition ${
                              isAllocated
                                ? 'bg-white border-blue-300 shadow-2xs'
                                : 'bg-white/60 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={isAllocated}
                                onChange={() => handleToggleInvoiceAllocation(inv)}
                                className="w-3.5 h-3.5 rounded text-blue-600 border-slate-300 cursor-pointer"
                              />
                              <div>
                                <span className="font-bold text-slate-800 block">
                                  {inv.docNo || inv.invoiceNo || 'INV-?'}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {inv.date || '—'} • Total: ₹{Number(inv.total || 0).toFixed(2)}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="text-right">
                                <span className="text-[10px] text-slate-400 block">Due</span>
                                <span className="text-xs font-semibold text-rose-600">
                                  ₹{bal.toFixed(2)}
                                </span>
                              </div>
                              <input
                                type="number"
                                placeholder="0.00"
                                value={allocValue}
                                onChange={(e) => handleInvoiceAmountChange(inv.id, e.target.value)}
                                className="w-20 border border-slate-200 rounded px-2 py-1 text-right text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 bg-white"
                              />
                            </div>
                          </div>
                        );
                      })}
                      <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 font-medium">
                        <span>Total Linked: ₹{totalAllocated.toFixed(2)}</span>
                        {unallocatedCredit > 0 && (
                          <span className="text-emerald-600 font-semibold">
                            Advance: ₹{unallocatedCredit.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 italic py-1">
                      No unpaid invoices found for this party. Payment will be credited directly to account balance.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN */}
            <div className="col-span-1 md:col-span-5 space-y-4 pt-1 text-xs font-medium text-slate-600">
              {/* Receipt No */}
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Receipt No</span>
                <input
                  type="text"
                  value={receiptNo}
                  onChange={(e) => setReceiptNo(e.target.value)}
                  className="w-20 border-b border-slate-300 text-right font-bold text-slate-800 outline-none focus:border-blue-500 bg-transparent py-0.5"
                />
              </div>

              {/* Date */}
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Date</span>
                <div className="relative">
                  <input
                    type="text"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-32 border border-slate-200 rounded px-2.5 py-1 text-xs outline-none focus:border-blue-500 bg-white text-right font-semibold text-slate-800 pr-7"
                  />
                  <label className="absolute right-2 top-1.5 text-slate-400 hover:text-blue-600 cursor-pointer">
                    <Calendar className="w-3.5 h-3.5" />
                    <input
                      type="date"
                      value={getIsoDate(paymentDate)}
                      onChange={(e) => handleIsoDateChange(e.target.value)}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {/* Received */}
              <div className="pt-16 flex items-center justify-between">
                <span className="text-slate-500 font-medium">Received</span>
                <input
                  type="number"
                  placeholder="0.00"
                  value={receivedAmount}
                  onChange={(e) => handleReceivedAmountDirectChange(e.target.value)}
                  className="w-36 border border-slate-300 rounded-lg px-3 py-1.5 text-right text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 bg-white"
                />
              </div>

              {/* Discount during Payments */}
              {activeSettings.discountDuringPayments && (
                <div className="flex items-center justify-between animate-in fade-in duration-150">
                  <span className="text-slate-500 font-medium">Discount</span>
                  <input
                    type="number"
                    placeholder="0.00"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-36 border border-slate-300 rounded-lg px-3 py-1.5 text-right text-xs font-semibold text-amber-700 outline-none focus:border-amber-500 bg-amber-50/30"
                  />
                </div>
              )}

              {/* Total Settled */}
              {activeSettings.discountDuringPayments && effectiveDiscount > 0 && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <span className="text-slate-700 font-bold">Total Settled</span>
                  <span className="font-extrabold text-slate-900 text-sm">
                    ₹ {totalSettledAmount.toFixed(2)}
                  </span>
                </div>
              )}
            </div>

          </div>
        </div>

        {/* 3. MODAL FOOTER */}
        <div className="px-6 py-4 bg-white border-t border-slate-100 flex items-center justify-end gap-3 relative">
          
          {/* Print Split Dropdown Button */}
          <div className="relative" ref={printMenuRef}>
            <div className="inline-flex rounded-md shadow-2xs border border-blue-400 bg-white">
              <button
                type="button"
                onClick={handlePrint}
                className="px-4 py-1.5 text-blue-600 hover:bg-blue-50 font-semibold text-xs sm:text-sm rounded-l-md transition cursor-pointer"
              >
                Print
              </button>
              <div className="w-px bg-blue-300 self-stretch my-1" />
              <button
                type="button"
                onClick={() => setShowPrintMenu((prev) => !prev)}
                className="px-2 py-1.5 text-blue-600 hover:bg-blue-50 rounded-r-md transition cursor-pointer"
                title="More Print / Share Options"
              >
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showPrintMenu ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {/* Dropdown Menu */}
            {showPrintMenu && (
              <div className="absolute right-0 bottom-11 w-48 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5 text-xs text-slate-700 animate-in fade-in duration-150 space-y-0.5">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 text-left font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveAndPrint}
                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 text-left font-semibold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-slate-500" />
                  <span>Save &amp; Print</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveAndNew}
                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 text-left font-semibold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500" />
                  <span>Save &amp; New</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPrintMenu(false);
                    openPreview({ ...getPaymentRecord(), linesLoaded: true }, 'payment-in');
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 text-left font-semibold cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-slate-500" />
                  <span>Full Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPrintMenu(false);
                    setShowShareModal(true);
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 text-left font-semibold cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Share (WhatsApp/Email)</span>
                </button>
              </div>
            )}
          </div>

          {/* Primary Save Button */}
          <button
            type="button"
            onClick={handleSave}
            className="bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs sm:text-sm px-8 py-2 rounded-md shadow-xs transition cursor-pointer"
          >
            Save
          </button>
        </div>

        {/* 4. SHARE MODAL DIALOG */}
        {showShareModal && (
          <div className="fixed inset-0 z-60 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                    <Share2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-800">Share Payment Receipt</h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Receipt <span className="font-mono font-bold text-blue-600">{getPaymentRecord().receiptNo}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowShareModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">Customer / Party:</span>
                    <span className="font-bold text-slate-800">{getPaymentRecord().partyName}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">Payment Mode:</span>
                    <span className="font-semibold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                      {getPaymentRecord().paymentType}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-200/60">
                    <span className="font-bold text-slate-700">Amount Received:</span>
                    <span className="font-extrabold text-blue-600 text-sm">
                      ₹{' '}
                      {Number(getPaymentRecord().receivedAmount || 0).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-bold text-slate-600">
                      Recipient WhatsApp / Mobile Number
                    </label>
                    <span className="text-[10px] text-slate-400">
                      {customSharePhone ? `${customSharePhone.replace(/\D/g, '').slice(0, 10).length}/10 digits` : '10 digits limit'}
                    </span>
                  </div>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="e.g. 9812345678 or +919812345678"
                    value={customSharePhone}
                    maxLength={getPhoneMaxLength(customSharePhone)}
                    onChange={(e) => setCustomSharePhone(formatPhoneInput(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500 font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleWhatsAppShare(customSharePhone)}
                    className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleEmailShare}
                    className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Email</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyShareText}
                    className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                        <span className="text-emerald-600 font-bold">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                        <span>Copy Summary</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const r = getPaymentRecord();
                      setShowShareModal(false);
                      openPreview({ ...r, linesLoaded: true }, 'payment-in');
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-purple-200 bg-purple-50/60 hover:bg-purple-100 text-[#753c8d] font-bold text-xs transition cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Full Preview</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. ADD PARTY MODAL DIALOG */}
        {showAddPartyModal && (
          <PartyModalDialog
            isOpen={showAddPartyModal}
            mode="add"
            formData={addPartyForm}
            setFormData={setAddPartyForm}
            onClose={() => setShowAddPartyModal(false)}
            onSave={handleSaveNewParty}
            onOpenSettings={() => setShowAddPartyModal(false)}
          />
        )}

        {/* 6. QUICK CALCULATOR MODAL */}
        {showCalculator && (
          <QuickCalculatorModal
            isOpen={showCalculator}
            anchorRef={calculatorBtnRef}
            modalRef={modalRef}
            onClose={() => setShowCalculator(false)}
            onApply={(val) => {
              const numVal = parseFloat(val) || 0;
              if (paymentRows.length > 0) {
                updatePaymentRow(0, 'amount', String(numVal));
              } else {
                setReceivedAmount(String(numVal));
              }
              setShowCalculator(false);
            }}
          />
        )}

      </div>
    </div>
  );
}
