import {
  AlertTriangle,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit2,
  Eye,
  FileText,
  Layers,
  Plus,
  Printer,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
  NotebookPen
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { DocumentPreviewModal } from '../../../context/PreviewContext';
import { printDocument, printReport, tableDocument } from '../../../documents/documentService';
import accountsStorage from '../../../utils/accountsStorage';
import { DEFAULT_PROFILE } from '../../../utils/businessProfile';
import { formatDateInput, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import journalStorage, { ACCOUNT_NUMBERS_MAP } from '../../../utils/journalStorage';
import partiesStorage from '../../../utils/partiesStorage';
import settingsStorage from '../../../utils/settingsStorage';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';
import { useRowWindow, MoreRowsRow } from '../../../hooks/useRowWindow';

function getTodayDisplayDate() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

const STANDARD_VOUCHER_TYPES = [
  { value: 'General', label: 'General Journal', desc: 'Standard GL adjustment entry' },
  { value: 'Adjustment', label: 'Adjustment', desc: 'Period-end accruals & provisions' },
  { value: 'Contra', label: 'Contra Voucher', desc: 'Bank to cash or bank to bank transfer' },
  { value: 'Payment', label: 'Payment Voucher', desc: 'Vendor or expense settlement' },
  { value: 'Receipt', label: 'Receipt Voucher', desc: 'Customer collection or income' },
  { value: 'Opening Balance', label: 'Opening Balance', desc: 'Initial ledger balance migration' },
  { value: 'Closing Entry', label: 'Closing Entry', desc: 'Year-end P&L closing to equity' },
  { value: 'Depreciation', label: 'Depreciation', desc: 'Fixed asset depreciation provision' },
  { value: 'Accrual', label: 'Accrual Provision', desc: 'Outstanding liability or accrued income' },
  { value: 'Rectification', label: 'Rectification', desc: 'Correction of accounting errors' },
  { value: 'Reversal', label: 'Reversing Entry', desc: 'Prior period reversal' },
  { value: 'Transfer', label: 'Branch Transfer', desc: 'Inter-unit or department transfer' },
];

export default function JournalEntriesView({ onNavigateToCreateSale }) {
  const authContext = useAuth?.() || {};
  const activeFirm = authContext.activeFirm;
  const firms = authContext.firms || [];

  const [searchTerm, setSearchTerm] = useState('');
  const [journalEntries, setJournalEntries] = useState(() => journalStorage.getJournalEntries());
  const [selectedAccountFilter, setSelectedAccountFilter] = useState('All Accounts');
  const [isAccountFilterOpen, setIsAccountFilterOpen] = useState(false);

  // Line Items View Mode (Compact vs Detailed)
  const [isCompactMode, setIsCompactMode] = useState(true);
  const [expandedRowIds, setExpandedRowIds] = useState(new Set());

  const toggleRowExpand = (id) => {
    setExpandedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Date Filter State
  const [datePreset, setDatePreset] = useState('All Time');
  const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Modal States
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [viewingEntry, setViewingEntry] = useState(null);

  // Form State (Aligned with sample journal voucher fields)
  const [voucherNo, setVoucherNo] = useState('');
  const [batch, setBatch] = useState('');
  const [batchLine, setBatchLine] = useState('');
  const [voucherType, setVoucherType] = useState('');
  const [isTypeDropdownOpen, setIsTypeDropdownOpen] = useState(false);
  const typeDropdownRef = useRef(null);

  const [description, setDescription] = useState('');
  const [entryDate, setEntryDate] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [accountingCompany, setAccountingCompany] = useState('');
  const [isCompanyDropdownOpen, setIsCompanyDropdownOpen] = useState(false);
  const companyDropdownRef = useRef(null);

  const [narration, setNarration] = useState('');
  const [rows, setRows] = useState([
    
  ]);

  // Printable Reference

  const [storageTick, setStorageTick] = useState(0);
  const [syncError, setSyncError] = useState(null);
  const [migrationIssues, setMigrationIssues] = useState([]);
  const [isSaving, setIsSaving] = useState(false);

  // Synchronize with journal storage & active firm changes
  useEffect(() => {
    const handleUpdate = () => {
      setJournalEntries(journalStorage.getJournalEntries());
      setStorageTick((t) => t + 1);
    };

    window.addEventListener(journalStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(accountsStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener('taxzilla_active_firm_changed', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    window.addEventListener('focus', handleUpdate);

    // Initial sync: vouchers live on the server (per firm); also uploads this browser's pre-server vouchers once.
    handleUpdate();
    journalStorage.syncFromServer()
      .then(() => {
        setJournalEntries(journalStorage.getJournalEntries());
        setSyncError(null);
        setMigrationIssues(journalStorage.getMigrationIssues());
      })
      .catch((err) => setSyncError(err?.message || 'Could not load journal entries'));

    return () => {
      window.removeEventListener(journalStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(accountsStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(partiesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener('taxzilla_active_firm_changed', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
      window.removeEventListener('focus', handleUpdate);
    };
  }, []);

  // Available Chart of Accounts list
  const availableAccounts = useMemo(() => {
    void storageTick;
    return journalStorage.getAllAvailableAccounts();
  }, [storageTick]);

  // Handle Preset Change
  const handleDatePresetSelect = (preset) => {
    setDatePreset(preset);
    setIsDateDropdownOpen(false);
    const presets = getLiveDatePresets();
    if (presets[preset]) {
      setFromDate(presets[preset].startDisplay);
      setToDate(presets[preset].endDisplay);
    }
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.dropdown-container')) {
        setIsAccountFilterOpen(false);
        setIsDateDropdownOpen(false);
      }
      if (typeDropdownRef.current && !typeDropdownRef.current.contains(e.target)) {
        setIsTypeDropdownOpen(false);
      }
      if (companyDropdownRef.current && !companyDropdownRef.current.contains(e.target)) {
        setIsCompanyDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filtered voucher type suggestions based on input
  const filteredTypeSuggestions = useMemo(() => {
    const customTypes = (journalEntries || [])
      .map((e) => (typeof e?.type === 'string' ? e.type.trim() : ''))
      .filter((t) => t && !STANDARD_VOUCHER_TYPES.some((s) => s.value.toLowerCase() === t.toLowerCase()));
    const uniqueCustom = Array.from(new Set(customTypes)).map((t) => ({
      value: t,
      label: t,
      desc: 'Previously used in vouchers',
      isCustom: true,
    }));

    const all = [...STANDARD_VOUCHER_TYPES, ...uniqueCustom];
    if (!voucherType.trim()) return all;
    const q = voucherType.trim().toLowerCase();
    return all.filter(
      (item) => item.value.toLowerCase().includes(q) || item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q)
    );
  }, [journalEntries, voucherType]);

  // Suggestions for Accounting Company
  const accountingCompanySuggestions = useMemo(() => {
    const list = [];
    const seen = new Set();

    const addCompany = (name, code, type) => {
      if (!name) return;
      const key = name.trim().toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push({ name: name.trim(), code: code || '', type: type || 'Firm' });
    };

    if (activeFirm?.name) {
      addCompany(activeFirm.name, 'ACTIVE', 'Active Firm');
    }
    if (DEFAULT_PROFILE?.businessName) {
      addCompany(DEFAULT_PROFILE.businessName, 'HQ', 'Headquarters');
    }
    (firms || []).forEach((f) => {
      if (f?.name) addCompany(f.name, f.stateCode ? `GST-${f.stateCode}` : 'BRANCH', 'Assigned Firm');
    });

    addCompany('10 - CORPORATE', '10', 'Primary Entity');
    addCompany('20 - BRANCH OFFICE', '20', 'Operating Unit');
    addCompany('30 - MANUFACTURING UNIT', '30', 'Plant / Factory');
    addCompany('40 - RETAIL DIVISION', '40', 'Store Outlet');
    addCompany('50 - HEAD OFFICE', '50', 'Corporate HQ');

    (journalEntries || []).forEach((e) => {
      if (e?.accountingCompany && typeof e.accountingCompany === 'string' && e.accountingCompany.trim()) {
        addCompany(e.accountingCompany.trim(), 'SAVED', 'Historical Record');
      }
    });

    return list;
  }, [activeFirm, firms, journalEntries]);

  const filteredCompanySuggestions = useMemo(() => {
    if (!accountingCompany.trim()) return accountingCompanySuggestions;
    const q = accountingCompany.trim().toLowerCase();
    return accountingCompanySuggestions.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.code && c.code.toLowerCase().includes(q)) || (c.type && c.type.toLowerCase().includes(q))
    );
  }, [accountingCompany, accountingCompanySuggestions]);

  // Filtered Journal Entries
  const filteredJournalEntries = useMemo(() => {
    return journalEntries.filter((e) => {
      // 1. Search Query Filter across all header and line item fields
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesVoucher = e.voucherNo && e.voucherNo.toLowerCase().includes(q);
        const matchesBatch = e.batch && String(e.batch).toLowerCase().includes(q);
        const matchesBatchLine = e.batchLine && String(e.batchLine).toLowerCase().includes(q);
        const matchesDesc = e.description && e.description.toLowerCase().includes(q);
        const matchesCompany = e.accountingCompany && e.accountingCompany.toLowerCase().includes(q);
        const matchesType = e.type && e.type.toLowerCase().includes(q);
        const matchesNarration = e.narration && e.narration.toLowerCase().includes(q);
        const matchesRef = e.referenceNo && e.referenceNo.toLowerCase().includes(q);
        const matchesAmount = String(e.totalAmount || '').includes(q);

        const rowsMatch = (e.rows || []).some((r) => {
          const accMatch = r.account && r.account.toLowerCase().includes(q);
          const descMatch = r.description && r.description.toLowerCase().includes(q);
          const numMatch = r.accountNumber && r.accountNumber.toLowerCase().includes(q);
          const seqMatch = r.seq && String(r.seq).toLowerCase().includes(q);
          return accMatch || descMatch || numMatch || seqMatch;
        });

        if (
          !matchesVoucher &&
          !matchesBatch &&
          !matchesBatchLine &&
          !matchesDesc &&
          !matchesCompany &&
          !matchesType &&
          !matchesNarration &&
          !matchesRef &&
          !matchesAmount &&
          !rowsMatch
        ) {
          return false;
        }
      }

      // 2. Account Filter
      if (selectedAccountFilter !== 'All Accounts') {
        const hasAccount = (e.rows || []).some(
          (r) =>
            (r.account && r.account.toLowerCase() === selectedAccountFilter.toLowerCase()) ||
            (r.description && r.description.toLowerCase() === selectedAccountFilter.toLowerCase())
        );
        if (!hasAccount) return false;
      }

      // 3. Date Range Filter
      if (datePreset !== 'All Time' && fromDate && toDate) {
        const checkDate = e.effectiveDate || e.entryDate;
        if (!isDateInRange(checkDate, fromDate, toDate)) {
          return false;
        }
      }

      return true;
    });
  }, [journalEntries, searchTerm, selectedAccountFilter, datePreset, fromDate, toDate]);

  // Summary Metrics
  const summaryMetrics = useMemo(() => {
    let totalDebitSum = 0;
    let totalCreditSum = 0;

    filteredJournalEntries.forEach((entry) => {
      (entry.rows || []).forEach((r) => {
        const dAmt = parseFloat(r.debitAmount) || (r.type === 'Debit' ? parseFloat(r.amount) || 0 : 0);
        const cAmt = parseFloat(r.creditAmount) || (r.type === 'Credit' ? parseFloat(r.amount) || 0 : 0);
        totalDebitSum += dAmt;
        totalCreditSum += cAmt;
      });
    });

    return {
      voucherCount: filteredJournalEntries.length,
      totalDebitSum,
      totalCreditSum,
      isLedgerBalanced: Math.abs(totalDebitSum - totalCreditSum) < 0.01,
    };
  }, [filteredJournalEntries]);

  // Busy firms have thousands of vouchers: mount them in batches as the user scrolls (totals use the full list).
  const journalRowWindow = useRowWindow(filteredJournalEntries, { batch: 100 });

  // Helper to generate clean blank rows for a new journal entry
  const createBlankRows = () => [
    {
      id: Date.now(),
      seq: '01',
      accountNumber: '',
      account: '',
      description: '',
      debitAmount: '',
      creditAmount: '',
      type: 'Debit',
      amount: '',
    },
    {
      id: Date.now() + 1,
      seq: '02',
      accountNumber: '',
      account: '',
      description: '',
      debitAmount: '',
      creditAmount: '',
      type: 'Credit',
      amount: '',
    },
  ];

  // Form Row Handlers
  const handleAddRow = () => {
    const nextSeqNum = rows.length + 1;
    const nextSeq = String(nextSeqNum).padStart(2, '0');
    setRows((prev) => [
      ...prev,
      {
        id: Date.now() + Math.random(),
        seq: nextSeq,
        accountNumber: '',
        account: '',
        description: '',
        debitAmount: '',
        creditAmount: '',
        type: 'Credit',
        amount: '',
      },
    ]);
  };

  const handleRowChange = (id, field, val) => {
    setRows((prevRows) =>
      prevRows.map((r) => {
        if (r.id !== id) return r;

        if (field === 'account') {
          const accNumber = val ? (ACCOUNT_NUMBERS_MAP[val] || r.accountNumber || '') : '';
          return {
            ...r,
            account: val,
            description: !r.description || r.description === r.account ? val : r.description,
            accountNumber: accNumber,
          };
        }

        if (field === 'debitAmount') {
          return {
            ...r,
            debitAmount: val,
            creditAmount: '',
            type: 'Debit',
            amount: val,
          };
        }

        if (field === 'creditAmount') {
          return {
            ...r,
            creditAmount: val,
            debitAmount: '',
            type: 'Credit',
            amount: val,
          };
        }

        return { ...r, [field]: val };
      })
    );
  };

  const handleRemoveRow = (id) => {
    if (rows.length <= 2) return;
    const filtered = rows.filter((r) => r.id !== id);
    // Re-sequence 01, 02, 03...
    const resequenced = filtered.map((r, idx) => ({
      ...r,
      seq: String(idx + 1).padStart(2, '0'),
    }));
    setRows(resequenced);
  };

  const totalDebit = rows.reduce(
    (acc, r) => acc + (parseFloat(r.debitAmount) || (r.type === 'Debit' ? parseFloat(r.amount) || 0 : 0)),
    0
  );

  const totalCredit = rows.reduce(
    (acc, r) => acc + (parseFloat(r.creditAmount) || (r.type === 'Credit' ? parseFloat(r.amount) || 0 : 0)),
    0
  );

  const difference = Math.abs(totalDebit - totalCredit);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01 && totalDebit > 0;

  // Auto Balance Helper: fills difference into credit or debit row
  const handleAutoBalance = () => {
    if (difference <= 0) return;
    const nextSeq = String(rows.length + 1).padStart(2, '0');

    if (totalDebit > totalCredit) {
      // Add a Credit line to balance
      setRows((prev) => [
        ...prev,
        {
          id: Date.now(),
          seq: nextSeq,
          accountNumber: '',
          account: '',
          description: '',
          debitAmount: '',
          creditAmount: difference.toFixed(2),
          type: 'Credit',
          amount: difference.toFixed(2),
        },
      ]);
    } else {
      // Add a Debit line to balance
      setRows((prev) => [
        ...prev,
        {
          id: Date.now(),
          seq: nextSeq,
          accountNumber: '',
          account: '',
          description: '',
          debitAmount: difference.toFixed(2),
          creditAmount: '',
          type: 'Debit',
          amount: difference.toFixed(2),
        },
      ]);
    }
  };

  // Open Create Modal - Clean Empty State
  const handleOpenCreateModal = () => {
    setEditingEntryId(null);
    setVoucherNo(journalStorage.getNextVoucherNo(journalEntries));
    setBatch('');
    setBatchLine('');
    setVoucherType('');
    setDescription('');
    // The date field is <input type="date">, which only accepts yyyy-MM-dd (dd/mm/yyyy shows as empty and blocks submit).
    setEntryDate(formatDateInput(new Date()));
    setEffectiveDate(formatDateInput(new Date()));
    setReferenceNo('');
    setAccountingCompany('');
    setNarration('');
    setRows(createBlankRows());
    setIsFormModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (entry) => {
    setEditingEntryId(entry.id);
    setVoucherNo(entry.voucherNo || '');
    setBatch(entry.batch || '');
    setBatchLine(entry.batchLine || '');
    setVoucherType(entry.type || '');
    setDescription(entry.description || '');
    setEntryDate(formatDateInput(entry.entryDate) || '');
    setEffectiveDate(formatDateInput(entry.effectiveDate || entry.entryDate) || '');
    setReferenceNo(entry.referenceNo || '');
    setAccountingCompany(entry.accountingCompany || '');
    setNarration(entry.narration || '');

    const formattedRows =
      Array.isArray(entry.rows) && entry.rows.length > 0
        ? entry.rows.map((r, i) => ({
          id: r.id || i + 1,
          seq: r.seq || String(i + 1).padStart(2, '0'),
          accountNumber: r.accountNumber || (r.account ? ACCOUNT_NUMBERS_MAP[r.account] || '' : ''),
          account: r.account || r.description || '',
          description: r.description || r.account || '',
          debitAmount:
            r.debitAmount !== undefined && r.debitAmount !== ''
              ? String(r.debitAmount)
              : r.type === 'Debit'
                ? String(r.amount || '')
                : '',
          creditAmount:
            r.creditAmount !== undefined && r.creditAmount !== ''
              ? String(r.creditAmount)
              : r.type === 'Credit'
                ? String(r.amount || '')
                : '',
          type: r.type || (Number(r.debitAmount) > 0 ? 'Debit' : 'Credit'),
          amount: r.amount || r.debitAmount || r.creditAmount || '',
        }))
        : createBlankRows();

    setRows(formattedRows);
    setIsFormModalOpen(true);
  };

  
  // Save Entry (Add or Update)
  const handleSaveEntry = async (e, andPrint = false) => {
    if (e) e.preventDefault();
    if (!isBalanced) {
      alert('Total Debit amount must equal Total Credit amount before saving, and amounts must be greater than zero.');
      return;
    }

    if (settingsStorage.getSetting('lockAccountingPeriod', false)) {
      const lockDate = settingsStorage.getSetting('periodLockDate', '');
      if (lockDate) {
        const parseD = (str) => {
          if (!str) return null;
          if (str.includes('/')) {
            const [d, m, y] = str.split('/');
            return new Date(`${y}-${m}-${d}`);
          }
          return new Date(str);
        };
        const entryD = parseD(effectiveDate || entryDate);
        const lockD = parseD(lockDate);
        if (entryD && lockD && entryD <= lockD) {
          alert(`Books are locked prior to ${lockDate}. Transactions cannot be added or modified in closed accounting periods.`);
          return;
        }
      }
    }

    const validRows = rows.filter(
      (r) =>
        (parseFloat(r.debitAmount) > 0 || parseFloat(r.creditAmount) > 0) ||
        r.description?.trim() ||
        r.account?.trim()
    );

    if (validRows.length < 2) {
      alert('A journal entry requires at least two account lines (Debit & Credit).');
      return;
    }

    const hasMissingAccount = validRows.some((r) => !r.account?.trim() && !r.description?.trim());
    if (hasMissingAccount) {
      alert('Please provide an account name or description for each line item.');
      return;
    }

    const payload = {
      voucherNo: voucherNo.trim() || journalStorage.getNextVoucherNo(journalEntries),
      batch: batch.trim(),
      batchLine: batchLine.trim(),
      type: voucherType.trim() || 'General',
      description: description.trim() || 'Journal Voucher',
      entryDate: entryDate || getTodayDisplayDate(),
      effectiveDate: effectiveDate || entryDate || getTodayDisplayDate(),
      referenceNo: referenceNo.trim(),
      accountingCompany: accountingCompany.trim(),
      rows: validRows.map((r, idx) => ({
        id: r.id || idx + 1,
        seq: r.seq || String(idx + 1).padStart(2, '0'),
        accountNumber: r.accountNumber ? r.accountNumber.trim() : (r.account ? ACCOUNT_NUMBERS_MAP[r.account] || '' : ''),
        account: r.account || r.description || 'General Account',
        description: r.description || r.account || '',
        type: parseFloat(r.debitAmount) > 0 ? 'Debit' : 'Credit',
        debitAmount: parseFloat(r.debitAmount) || 0,
        creditAmount: parseFloat(r.creditAmount) || 0,
        amount: parseFloat(r.debitAmount) || parseFloat(r.creditAmount) || 0,
      })),
      narration: narration.trim(),
      totalAmount: totalDebit,
      status: 'Balanced',
    };

    // Saved on the server (V7); the form stays open with its values if the server refuses the voucher.
    let saved = null;
    setIsSaving(true);
    try {
      saved = editingEntryId
        ? await journalStorage.updateJournalEntry(editingEntryId, payload)
        : await journalStorage.addJournalEntry(payload);
    } catch (err) {
      alert(`Could not save the journal entry: ${err?.message || 'unknown error'}`);
      return;
    } finally {
      setIsSaving(false);
    }

    setJournalEntries(journalStorage.getJournalEntries());
    setIsFormModalOpen(false);

    if (andPrint && saved) {
      printDocument(saved, 'journal', { afterSave: true });
    }
  };

  // Delete Entry
  const handleDeleteEntry = async (id) => {
    if (window.confirm('Are you sure you want to delete this journal voucher?')) {
      try {
        await journalStorage.deleteJournalEntry(id);
      } catch (err) {
        alert(`Could not delete the journal entry: ${err?.message || 'unknown error'}`);
        return;
      }
      setJournalEntries(journalStorage.getJournalEntries());
    }
  };

  // Print the filtered voucher list
  const handlePrintList = () => {
    const money = (v) => ({ text: Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), align: 'right' });
    const total = filteredJournalEntries.reduce((sum, e) => sum + Number(e.totalAmount || 0), 0);
    printReport(tableDocument({
      title: 'Journal Vouchers',
      documentKey: 'ledger_report',
      columns: ['Date', 'Voucher No', 'Type', 'Description', 'Reference', { label: 'Amount', align: 'right' }, 'Status'],
      rows: filteredJournalEntries.map((e) => [e.entryDate || '', e.voucherNo || '', e.type || '', e.description || '', e.referenceNo || '', money(e.totalAmount), e.status || '']),
      footRows: [[`Total (${filteredJournalEntries.length})`, '', '', '', '', money(total), '']],
      emptyMessage: 'No journal vouchers.',
    })).catch((err) => alert(`The list could not be printed: ${err?.message || 'unknown error'}`));
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (filteredJournalEntries.length === 0) {
      alert('No journal entries to export.');
      return;
    }

    const headers = [
      'Batch',
      'Batch Line',
      'Voucher No',
      'Type',
      'Description',
      'Effective Date',
      'Reference No',
      'Accounting Company',
      'Seq',
      'Account Number',
      'Account / Particulars',
      'Debit Amount',
      'Credit Amount',
      'Narration',
      'Total Amount',
      'Status',
    ];

    const rowsCSV = [];
    filteredJournalEntries.forEach((e) => {
      (e.rows || []).forEach((r) => {
        rowsCSV.push([
          `"${e.batch || ''}"`,
          `"${e.batchLine || ''}"`,
          `"${e.voucherNo}"`,
          `"${e.type || 'A'}"`,
          `"${(e.description || '').replace(/"/g, '""')}"`,
          `"${e.effectiveDate || e.entryDate}"`,
          `"${e.referenceNo || ''}"`,
          `"${(e.accountingCompany || '').replace(/"/g, '""')}"`,
          `"${r.seq || ''}"`,
          `"${r.accountNumber || ''}"`,
          `"${(r.description || r.account || '').replace(/"/g, '""')}"`,
          `"${r.debitAmount || (r.type === 'Debit' ? r.amount : 0)}"`,
          `"${r.creditAmount || (r.type === 'Credit' ? r.amount : 0)}"`,
          `"${(e.narration || '').replace(/"/g, '""')}"`,
          `"${e.totalAmount}"`,
          `"${e.status || 'Balanced'}"`,
        ].join(','));
      });
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rowsCSV].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `journal_vouchers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Quick Narration Suggestions
  const NARRATION_PRESETS = [
    'Accrued interest income allocation across investment portfolios',
    'Counter cash sales adjustment',
    'Office rent payment adjustment',
    'Depreciation on fixed assets provision',
    'Bank contra transfer between accounts',
    'Owner capital introduced',
    'Year-end expense reclassification',
    'Input GST adjustment against output liability',
  ];

  return (
    <div className="flex-1 bg-slate-50/50 flex flex-col font-sans overflow-hidden min-h-0 relative">
      {/* 1. Top Navbar Header */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => setSearchTerm(e.target.value)}
        searchPlaceholder="Search by Batch, Account, Description, Voucher, Ref, Amount..."
        onNavigateToSale={onNavigateToCreateSale}
      />

      {(syncError || migrationIssues.length > 0) && (
        <div className="mx-4 mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800" role="alert" data-testid="journal-sync-notice">
          {syncError
            ? <>Could not load journal entries from the server: {syncError}.</>
            : <>Some journal vouchers saved earlier in this browser could not be moved to the server and are kept here for the next attempt: {migrationIssues.join('; ')}</>}
        </div>
      )}

      {/* 2. Main Page Content Container */}
      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
        {/* Top Header & Actions Bar */}
        <PageSectionHeader
          icon={NotebookPen}
          title="Journal Entries"
          badge={<>
              <span className="bg-purple-100 text-[#753c8d] text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-purple-200">
                General Ledger & Adjustment Vouchers
              </span>
          </>}
          description="Enterprise journal vouchers with Batch, Line, Account Code, and multi-line Debit / Credit tracking"
          actions={<>
            {/* Date Range Preset Dropdown */}
            <div className="relative dropdown-container">
              <button
                type="button"
                onClick={() => setIsDateDropdownOpen(!isDateDropdownOpen)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>{datePreset}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {isDateDropdownOpen && (
                <div className="absolute right-0 top-10 w-48 bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-1.5 text-xs animate-in fade-in duration-100">
                  {['All Time', 'This Month', 'Last Month', 'This Financial Year', 'Last 30 Days'].map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleDatePresetSelect(preset)}
                        className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-purple-50 cursor-pointer ${datePreset === preset
                            ? 'text-[#753c8d] font-bold bg-purple-50/60'
                            : 'text-slate-700'
                          }`}
                      >
                        <span>{preset}</span>
                        {datePreset === preset && <Check className="w-3.5 h-3.5 text-[#753c8d]" />}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            {/* Export CSV Button */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer shadow-2xs"
              title="Export Journal Vouchers to CSV"
            >
              <Download className="w-4 h-4" />
            </button>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrintList}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer shadow-2xs"
              title="Print Journal Vouchers List"
            >
              <Printer className="w-4 h-4" />
            </button>

            {/* + Add Journal Entry Button */}
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-4 py-2 rounded-xl shadow-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add Journal Entry</span>
            </button>
          </>}
          className="shrink-0"
        />

        {/* 3. Summary Metric Cards 4-Column Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500 mb-0.5">Total Journal Vouchers</div>
            <div className="text-2xl font-black text-slate-900">
              {summaryMetrics.voucherCount} <span className="text-xs font-semibold text-slate-400">Entries</span>
            </div>
            <div className="text-[10px] text-slate-400 font-medium mt-1">Recorded in current period</div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500 mb-0.5">Total Debit Volume</div>
            <div className="text-2xl font-black text-blue-600 truncate">
              ₹{' '}
              {summaryMetrics.totalDebitSum.toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="text-[10px] text-blue-600 font-semibold mt-1">Sum of all debit lines</div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500 mb-0.5">Total Credit Volume</div>
            <div className="text-2xl font-black text-emerald-600 truncate">
              ₹{' '}
              {summaryMetrics.totalCreditSum.toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="text-[10px] text-emerald-600 font-semibold mt-1">Sum of all credit lines</div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500 mb-0.5">Ledger Health</div>
            <div className="text-2xl font-black text-slate-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>Balanced</span>
            </div>
            <div className="text-[10px] text-emerald-700 font-semibold mt-1">
              Zero debit-credit variance
            </div>
          </div>
        </div>

        {/* 4. Main Journal Vouchers Card & Table */}
        <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden flex flex-col flex-1 min-h-[380px]">
          {/* Table Header Controls */}
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                Journal Vouchers ({filteredJournalEntries.length})
              </h2>
              <span className="text-xs font-semibold text-slate-400">
                {datePreset === 'All Time' ? 'All records' : `${fromDate} to ${toDate}`}
              </span>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Account Filter Dropdown */}
              <div className="relative dropdown-container">
                <button
                  type="button"
                  onClick={() => setIsAccountFilterOpen(!isAccountFilterOpen)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition cursor-pointer"
                >
                  <span className="truncate max-w-[130px]">{selectedAccountFilter}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {isAccountFilterOpen && (
                  <div className="absolute right-0 top-10 w-60 bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-1.5 text-xs max-h-60 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAccountFilter('All Accounts');
                        setIsAccountFilterOpen(false);
                      }}
                      className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-purple-50 cursor-pointer ${selectedAccountFilter === 'All Accounts'
                          ? 'text-[#753c8d] font-bold bg-purple-50/60'
                          : 'text-slate-700'
                        }`}
                    >
                      <span>All Accounts</span>
                      {selectedAccountFilter === 'All Accounts' && (
                        <Check className="w-3.5 h-3.5 text-[#753c8d]" />
                      )}
                    </button>
                    {availableAccounts.map((acc) => (
                      <button
                        key={acc}
                        type="button"
                        onClick={() => {
                          setSelectedAccountFilter(acc);
                          setIsAccountFilterOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-purple-50 cursor-pointer ${selectedAccountFilter === acc
                            ? 'text-[#753c8d] font-bold bg-purple-50/60'
                            : 'text-slate-700'
                          }`}
                      >
                        <span className="truncate">{acc}</span>
                        {selectedAccountFilter === acc && (
                          <Check className="w-3.5 h-3.5 text-[#753c8d]" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Inline Search Input */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search batch, code, account, desc..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-purple-500 focus:bg-white transition w-48 sm:w-60"
                />
              </div>

              {/* Compact / Detailed View Mode Toggle */}
              <button
                type="button"
                onClick={() => {
                  setIsCompactMode(!isCompactMode);
                  setExpandedRowIds(new Set());
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer shrink-0 ${
                  isCompactMode
                    ? 'bg-white border-slate-200 text-slate-700 hover:border-purple-300 hover:text-[#753c8d]'
                    : 'bg-purple-50 border-purple-200 text-[#753c8d]'
                }`}
                title={isCompactMode ? 'Currently Compact (Click for Detailed View)' : 'Currently Detailed (Click for Compact View)'}
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isCompactMode ? 'Compact' : 'Detailed'}</span>
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-x-auto min-h-0">
            <table className="w-full text-left text-xs border-collapse min-w-[1000px]">
              <thead className="bg-slate-50/80 text-[10px] font-black text-slate-400 border-b border-slate-100 uppercase tracking-wider select-none">
                <tr>
                  <th className="py-3 px-4 font-bold w-[14%] min-w-[140px]">BATCH / VOUCHER NO</th>
                  <th className="py-3 px-4 font-bold w-[12%] min-w-[120px]">DATE & REF</th>
                  <th className="py-3 px-4 font-bold w-[18%] min-w-[170px]">DESCRIPTION & COMPANY</th>
                  <th className="py-3 px-4 font-bold w-[38%] min-w-[360px]">
                    <div className="flex items-center justify-between pr-2">
                      <span>ACCOUNTS & PARTICULARS (DEBIT / CREDIT)</span>
                      <span className="text-[9px] font-mono normal-case text-slate-400">
                        {isCompactMode ? 'Max 2 lines (expandable)' : 'All lines shown'}
                      </span>
                    </div>
                  </th>
                  <th className="py-3 px-4 font-bold text-right w-[10%] min-w-[105px]">TOTAL AMOUNT</th>
                  <th className="py-3 px-4 font-bold text-center w-[4%] min-w-[75px]">STATUS</th>
                  <th className="py-3 px-4 font-bold text-center w-[4%] min-w-[75px]">ACTIONS</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {journalRowWindow.visibleRows.map((e) => {
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Batch & Voucher No */}
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded font-black text-xs bg-purple-50 text-[#753c8d] border border-purple-200 font-mono shadow-2xs">
                            {e.voucherNo}
                          </span>
                          {e.type && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              Type: {e.type}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-medium text-slate-500 mt-1.5 flex items-center gap-1 font-mono">
                          <span>Batch: <strong className="text-slate-700">{e.batch || '—'}</strong></span>
                          <span>•</span>
                          <span>Line: <strong className="text-slate-700">{e.batchLine || '—'}</strong></span>
                        </div>
                      </td>

                      {/* Date & Ref */}
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="font-bold text-slate-800 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{e.effectiveDate || e.entryDate}</span>
                        </div>
                        {e.referenceNo && (
                          <div className="text-[10px] text-slate-500 font-mono mt-1 truncate" title={e.referenceNo}>
                            Ref: <span className="font-semibold text-slate-600">{e.referenceNo}</span>
                          </div>
                        )}
                      </td>

                      {/* Description & Accounting Company */}
                      <td className="py-3 px-4 align-top">
                        <div className="font-extrabold text-slate-900 uppercase text-xs tracking-tight line-clamp-2" title={e.description || e.narration}>
                          {e.description || e.narration || 'JOURNAL ADJUSTMENT'}
                        </div>
                        <div className="text-[10px] text-slate-500 font-medium flex items-center gap-1.5 mt-1">
                          <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate font-semibold text-slate-600">{e.accountingCompany || '10 - CORPORATE'}</span>
                        </div>
                      </td>

                      {/* Accounts & Particulars breakdown */}
                      <td className="py-2.5 px-4 align-top">
                        {(() => {
                          const rows = e.rows || [];
                          const isExpanded = expandedRowIds.has(e.id) || !isCompactMode;
                          const displayRows = isExpanded ? rows : rows.slice(0, 2);
                          const remainingCount = rows.length - 2;

                          return (
                            <div className="space-y-1 w-full">
                              {displayRows.map((r, i) => {
                                const isDeb = r.type === 'Debit' || Number(r.debitAmount) > 0;
                                const amt = isDeb
                                  ? parseFloat(r.debitAmount || r.amount || 0)
                                  : parseFloat(r.creditAmount || r.amount || 0);

                                return (
                                  <div
                                    key={`row-${i}`}
                                    className="grid grid-cols-[18px_68px_1fr_98px] items-center gap-2 py-0.5 px-2 rounded-lg bg-slate-50/80 border border-slate-200/50 hover:bg-white hover:border-purple-200 transition-colors"
                                  >
                                    {/* Seq */}
                                    <span className="font-mono text-[10px] font-semibold text-slate-400 text-center shrink-0">
                                      {r.seq || String(i + 1).padStart(2, '0')}
                                    </span>

                                    {/* Account Number */}
                                    <span className="font-mono font-bold text-[9.5px] text-slate-600 bg-white border border-slate-200/80 rounded px-1.5 py-0.5 text-center truncate shrink-0">
                                      {r.accountNumber || '—'}
                                    </span>

                                    {/* Account Description / Name */}
                                    <span
                                      className="font-bold text-slate-800 text-[11px] truncate tracking-tight font-sans"
                                      title={r.description || r.account}
                                    >
                                      {r.description || r.account}
                                    </span>

                                    {/* Debit / Credit Amount Badge */}
                                    <div className="text-right flex justify-end shrink-0">
                                      {isDeb ? (
                                        <span className="inline-flex items-center justify-between w-[95px] px-1.5 py-0.5 rounded font-mono font-bold text-[10px] bg-blue-50 text-blue-700 border border-blue-200">
                                          <span className="text-[8.5px] font-extrabold uppercase text-blue-500">Dr</span>
                                          <span>₹{amt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center justify-between w-[95px] px-1.5 py-0.5 rounded font-mono font-bold text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200">
                                          <span className="text-[8.5px] font-extrabold uppercase text-emerald-500">Cr</span>
                                          <span>₹{amt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}

                              {/* Expand / Collapse Toggle for entries with > 2 lines */}
                              {rows.length > 2 && (
                                <div className="pt-0.5 flex items-center justify-between">
                                  {!isExpanded ? (
                                    <button
                                      type="button"
                                      onClick={() => toggleRowExpand(e.id)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold text-[#753c8d] bg-purple-50/80 hover:bg-purple-100 border border-purple-200 transition cursor-pointer"
                                    >
                                      <ChevronDown className="w-3 h-3 text-[#753c8d]" />
                                      <span>+{remainingCount} more account{remainingCount > 1 ? 's' : ''}</span>
                                    </button>
                                  ) : isCompactMode ? (
                                    <button
                                      type="button"
                                      onClick={() => toggleRowExpand(e.id)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer"
                                    >
                                      <ChevronUp className="w-3 h-3" />
                                      <span>Show less</span>
                                    </button>
                                  ) : null}

                                  {!isExpanded && (
                                    <span className="text-[10px] font-mono text-slate-400">
                                      ({rows.length} total lines)
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Total Amount */}
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="font-black text-slate-900 text-sm font-mono tracking-tight">
                          ₹{' '}
                          {Number(e.totalAmount || 0).toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                        <div className="text-[10px] text-slate-400 font-medium mt-0.5">
                          {(e.rows || []).length} line items
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 align-top text-center whitespace-nowrap">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 capitalize shadow-2xs">
                          {e.status || 'Balanced'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 align-top text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* View Voucher */}
                          <button
                            type="button"
                            onClick={() => setViewingEntry(e)}
                            className="p-1.5 hover:bg-purple-50 text-slate-400 hover:text-[#753c8d] rounded-lg transition cursor-pointer"
                            title="View / Print Voucher"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Edit Voucher */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(e)}
                            className="p-1.5 hover:bg-sky-50 text-slate-400 hover:text-sky-600 rounded-lg transition cursor-pointer"
                            title="Edit Voucher"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>

                          {/* Delete Voucher */}
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(e.id)}
                            className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition cursor-pointer"
                            title="Delete Voucher"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                <MoreRowsRow win={journalRowWindow} colSpan={12} noun="vouchers" testId="journal-rows-more" />
              </tbody>
            </table>

            {filteredJournalEntries.length === 0 && (
              <div className="flex flex-col items-center justify-center p-16 text-slate-400 text-xs">
                <BookOpen className="w-10 h-10 text-slate-300 mb-2 stroke-[1.5]" />
                <span className="font-bold text-slate-700">No journal vouchers found</span>
                <span className="text-slate-400 mt-1">
                  Try adjusting your search query, account filter, or click "Add Journal Entry".
                </span>
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="mt-4 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-4 py-2 rounded-xl shadow-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Journal Entry</span>
                </button>
              </div>
            )}
          </div>

          {/* Table Footer with Summaries and Pagination */}
          <div className="px-5 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs bg-slate-50/50 shrink-0">
            <span className="text-slate-400 font-medium">
              Showing <strong className="text-slate-700">{filteredJournalEntries.length}</strong> of{' '}
              <strong className="text-slate-700">{journalEntries.length}</strong> vouchers
            </span>

            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-lg font-bold">
                Total Debit: ₹{summaryMetrics.totalDebitSum.toFixed(2)}
              </span>
              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-lg font-bold">
                Total Credit: ₹{summaryMetrics.totalCreditSum.toFixed(2)}
              </span>

              <div className="flex items-center gap-1 pl-2">
                <button
                  type="button"
                  className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-400 cursor-pointer hover:bg-slate-50"
                >
                  &lt;
                </button>
                <span className="px-2.5 py-1 rounded bg-[#753c8d] text-white font-bold text-xs">1</span>
                <button
                  type="button"
                  className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-400 cursor-pointer hover:bg-slate-50"
                >
                  &gt;
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 5. Warning Banner at Bottom */}
        <div className="rounded-xl bg-amber-50/90 border border-amber-200/90 p-3 flex items-center justify-center gap-2 text-xs text-amber-900 font-medium shrink-0 shadow-2xs">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Warning Message!</strong> This module is meant for users proficient in accounting
            entries. Please use this only if you have detailed knowledge on the Credit-Debit system of
            accounting.
          </span>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 6. CREATE / EDIT JOURNAL ENTRY MODAL                           */}
      {/* ============================================================== */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden my-auto font-sans">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#753c8d]" />
                  <span>{editingEntryId ? 'Edit Journal Voucher' : 'New Journal Voucher Entry'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  General ledger adjustment voucher matching enterprise batch and dual debit-credit format
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={(e) => handleSaveEntry(e, false)} className="p-6 space-y-5 text-xs">
              {/* Voucher Header Meta Box (Exact structure from paper voucher) */}
              <div className="border border-slate-200 rounded-xl bg-slate-50/60 p-4 space-y-3.5 shadow-2xs">
                {/* Row 1: Batch, Batch Line, Voucher No, Total Amount */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Batch
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 1101 (Optional)"
                      value={batch}
                      onChange={(e) => setBatch(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:border-[#753c8d]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Batch Line
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 1 (Optional)"
                      value={batchLine}
                      onChange={(e) => setBatchLine(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:border-[#753c8d]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Voucher No <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. JV-1001"
                      value={voucherNo}
                      onChange={(e) => setVoucherNo(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-black text-[#753c8d] outline-none focus:border-[#753c8d]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Total Amount (Balanced)
                    </label>
                    <div className="w-full bg-purple-50/70 border border-purple-200 rounded-xl px-3 py-2 text-xs font-mono font-black text-[#753c8d] flex items-center justify-between">
                      <span>₹</span>
                      <span>
                        {totalDebit.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Row 2: Description, Effective Date, Type */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Description (Header Title) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. General Ledger Adjustment"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 uppercase outline-none focus:border-[#753c8d]"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Effective Date <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="date"
                        required
                        placeholder="DD/MM/YYYY"
                        value={effectiveDate}
                        onChange={(e) => setEffectiveDate(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d]"
                      />
                      <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
                    </div>
                  </div>

                  <div className="sm:col-span-3 relative" ref={typeDropdownRef}>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase">
                        Type
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsTypeDropdownOpen(!isTypeDropdownOpen)}
                        className="text-[10px] text-[#753c8d] font-semibold hover:underline flex items-center gap-0.5"
                      >
                        Suggestions ({filteredTypeSuggestions.length})
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        autoComplete="off"
                        placeholder="e.g. General / Adjustment"
                        value={voucherType}
                        onFocus={() => setIsTypeDropdownOpen(true)}
                        onChange={(e) => {
                          setVoucherType(e.target.value);
                          setIsTypeDropdownOpen(true);
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl pl-3 pr-8 py-2 text-xs font-bold text-slate-800 uppercase font-mono outline-none focus:border-[#753c8d]"
                      />
                      <button
                        type="button"
                        onClick={() => setIsTypeDropdownOpen(!isTypeDropdownOpen)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 transition"
                      >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isTypeDropdownOpen ? 'rotate-180 text-[#753c8d]' : ''}`} />
                      </button>
                    </div>

                    {/* Type Suggestions Dropdown Popup */}
                    {isTypeDropdownOpen && (
                      <div className="absolute left-0 right-0 mt-1 bg-white rounded-xl shadow-2xl border border-slate-200 py-1 z-50 max-h-56 overflow-y-auto">
                        <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 flex items-center justify-between">
                          <span>Voucher Type Suggestions</span>
                          <span className="text-[#753c8d] font-mono">{filteredTypeSuggestions.length} found</span>
                        </div>
                        {filteredTypeSuggestions.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-slate-400 text-center">
                            No matching types. Type custom: "{voucherType}"
                          </div>
                        ) : (
                          filteredTypeSuggestions.map((item) => {
                            const isSelected = voucherType.trim().toUpperCase() === item.value.toUpperCase();
                            return (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => {
                                  setVoucherType(item.value);
                                  setIsTypeDropdownOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-purple-50/70 transition cursor-pointer ${
                                  isSelected ? 'bg-purple-50 text-[#753c8d] font-bold' : 'text-slate-700'
                                }`}
                              >
                                <div className="truncate pr-2">
                                  <div className="font-bold flex items-center gap-1.5">
                                    <Tag className="w-3 h-3 text-[#753c8d] shrink-0" />
                                    <span>{item.label}</span>
                                    {item.value !== item.label && (
                                      <span className="text-[10px] font-mono text-slate-400 font-normal">({item.value})</span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-400 font-normal truncate pl-4.5">{item.desc}</div>
                                </div>
                                {isSelected && <Check className="w-3.5 h-3.5 text-[#753c8d] shrink-0" />}
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}

                    {/* Quick Presets Pills */}
                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      <span className="text-[9px] text-slate-400 font-bold uppercase">Presets:</span>
                      {['General', 'Adjustment', 'Contra', 'Depreciation'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setVoucherType(preset);
                            setIsTypeDropdownOpen(false);
                          }}
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border transition cursor-pointer ${
                            voucherType.trim().toUpperCase() === preset.toUpperCase()
                              ? 'bg-[#753c8d] text-white border-[#753c8d]'
                              : 'bg-slate-100 hover:bg-purple-50 text-slate-600 hover:text-[#753c8d] border-slate-200'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Row 3: Reference & Accounting Company */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Reference
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. REF-001 (Optional)"
                      value={referenceNo}
                      onChange={(e) => setReferenceNo(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#753c8d]"
                    />
                  </div>

                  <div className="relative" ref={companyDropdownRef}>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase">
                        Accounting Company
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsCompanyDropdownOpen(!isCompanyDropdownOpen)}
                        className="text-[10px] text-[#753c8d] font-semibold hover:underline flex items-center gap-0.5"
                      >
                        Suggestions ({filteredCompanySuggestions.length})
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        autoComplete="off"
                        placeholder="e.g. Corporate / Firm Name (Optional)"
                        value={accountingCompany}
                        onFocus={() => setIsCompanyDropdownOpen(true)}
                        onChange={(e) => {
                          setAccountingCompany(e.target.value);
                          setIsCompanyDropdownOpen(true);
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl pl-3 pr-8 py-2 text-xs font-bold text-slate-800 uppercase outline-none focus:border-[#753c8d]"
                      />
                      <button
                        type="button"
                        onClick={() => setIsCompanyDropdownOpen(!isCompanyDropdownOpen)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 transition"
                      >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isCompanyDropdownOpen ? 'rotate-180 text-[#753c8d]' : ''}`} />
                      </button>
                    </div>

                    {/* Accounting Company Suggestions Dropdown Popup */}
                    {isCompanyDropdownOpen && (
                      <div className="absolute left-0 right-0 mt-1 bg-white rounded-xl shadow-2xl border border-slate-200 py-1 z-50 max-h-56 overflow-y-auto">
                        <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 flex items-center justify-between">
                          <span>Company & Firm Suggestions</span>
                          <span className="text-[#753c8d] font-mono">{filteredCompanySuggestions.length} found</span>
                        </div>
                        {filteredCompanySuggestions.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-slate-400 text-center">
                            No match. Press Tab to keep "{accountingCompany}".
                          </div>
                        ) : (
                          filteredCompanySuggestions.map((item) => {
                            const isSelected = accountingCompany.trim().toUpperCase() === item.name.toUpperCase();
                            return (
                              <button
                                key={item.name}
                                type="button"
                                onClick={() => {
                                  setAccountingCompany(item.name);
                                  setIsCompanyDropdownOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-purple-50/70 transition cursor-pointer ${
                                  isSelected ? 'bg-purple-50 text-[#753c8d] font-bold' : 'text-slate-700'
                                }`}
                              >
                                <div className="truncate pr-2">
                                  <div className="font-bold flex items-center gap-1.5">
                                    <Building2 className="w-3.5 h-3.5 text-[#753c8d] shrink-0" />
                                    <span className="truncate">{item.name}</span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 font-normal pl-5 flex items-center gap-2">
                                    <span className="px-1.5 py-0.2 bg-slate-100 rounded text-[9px] font-medium text-slate-500">{item.type}</span>
                                    {item.code && <span className="font-mono text-slate-400">{item.code}</span>}
                                  </div>
                                </div>
                                {isSelected && <Check className="w-3.5 h-3.5 text-[#753c8d] shrink-0" />}
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}

                    {/* Quick Presets Pills */}
                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      <span className="text-[9px] text-slate-400 font-bold uppercase">Presets:</span>
                      {[activeFirm?.name, '10 - CORPORATE', '20 - BRANCH OFFICE'].filter(Boolean).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setAccountingCompany(preset);
                            setIsCompanyDropdownOpen(false);
                          }}
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border transition cursor-pointer truncate max-w-[140px] ${
                            accountingCompany.trim().toUpperCase() === preset.toUpperCase()
                              ? 'bg-[#753c8d] text-white border-[#753c8d]'
                              : 'bg-slate-100 hover:bg-purple-50 text-slate-600 hover:text-[#753c8d] border-slate-200'
                          }`}
                          title={preset}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Multi-Row Accounts Table (Matching the sample voucher columns) */}
              <div className="border border-slate-200/90 rounded-xl overflow-hidden shadow-2xs">
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-800 uppercase tracking-wide">
                    Journal Particulars & Accounts (Seq / Code / Description / Debit / Credit)
                  </span>
                  <div className="flex items-center gap-2">
                    {difference > 0 && (
                      <button
                        type="button"
                        onClick={handleAutoBalance}
                        className="text-[11px] font-bold text-[#753c8d] bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Auto-Fill Difference (₹{difference.toFixed(2)})</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[650px]">
                    <thead>
                      <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-bold text-[10px] uppercase">
                        <th className="p-2.5 w-14 text-center">SEQ.</th>
                        <th className="p-2.5 w-32">ACCOUNT NUMBER</th>
                        <th className="p-2.5">DESCRIPTION / ACCOUNT NAME</th>
                        <th className="p-2.5 w-36 text-right">DEBIT AMOUNT (₹)</th>
                        <th className="p-2.5 w-36 text-right">CREDIT AMOUNT (₹)</th>
                        <th className="p-2.5 w-10 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/60">
                          {/* Seq */}
                          <td className="p-2 text-center">
                            <input
                              type="text"
                              value={r.seq}
                              onChange={(e) => handleRowChange(r.id, 'seq', e.target.value)}
                              className="w-10 text-center font-mono font-bold bg-slate-50 border border-slate-200 rounded px-1 py-1 text-xs text-slate-700"
                            />
                          </td>

                          {/* Account Number */}
                          <td className="p-2">
                            <input
                              type="text"
                              placeholder="e.g. 1010-000"
                              value={r.accountNumber}
                              onChange={(e) => handleRowChange(r.id, 'accountNumber', e.target.value)}
                              className="w-full font-mono font-bold bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#753c8d]"
                            />
                          </td>

                          {/* Description / Account Name */}
                          <td className="p-2">
                            <div className="space-y-1">
                              <input
                                type="text"
                                placeholder="Enter description / account name..."
                                value={r.description}
                                onChange={(e) => handleRowChange(r.id, 'description', e.target.value)}
                                className="w-full font-bold uppercase bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-[#753c8d]"
                              />
                              <select
                                value={r.account}
                                onChange={(e) => handleRowChange(r.id, 'account', e.target.value)}
                                className="w-full bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-600 outline-none cursor-pointer"
                              >
                                <option value="">-- Select Chart of Account (Optional) --</option>
                                {availableAccounts.map((acc) => (
                                  <option key={acc} value={acc}>
                                    Chart: {acc}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>

                          {/* Debit Amount */}
                          <td className="p-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="0.00"
                              value={r.debitAmount}
                              onChange={(e) => handleRowChange(r.id, 'debitAmount', e.target.value)}
                              className={`w-full border rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-right outline-none ${r.debitAmount && Number(r.debitAmount) > 0
                                  ? 'bg-blue-50/60 border-blue-300 text-blue-700'
                                  : 'bg-white border-slate-200 text-slate-800'
                                } focus:border-[#753c8d]`}
                            />
                          </td>

                          {/* Credit Amount */}
                          <td className="p-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="0.00"
                              value={r.creditAmount}
                              onChange={(e) => handleRowChange(r.id, 'creditAmount', e.target.value)}
                              className={`w-full border rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-right outline-none ${r.creditAmount && Number(r.creditAmount) > 0
                                  ? 'bg-emerald-50/60 border-emerald-300 text-emerald-700'
                                  : 'bg-white border-slate-200 text-slate-800'
                                } focus:border-[#753c8d]`}
                            />
                          </td>

                          {/* Trash Action */}
                          <td className="p-2 text-center">
                            {rows.length > 2 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveRow(r.id)}
                                className="text-slate-400 hover:text-rose-600 p-1 rounded transition cursor-pointer"
                                title="Delete row"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Subfooter with Add Row and Live Balances */}
                <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="text-[#753c8d] hover:text-[#632d78] font-bold text-xs flex items-center gap-1.5 cursor-pointer hover:underline"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Add Another Line (Seq {String(rows.length + 1).padStart(2, '0')})</span>
                  </button>

                  <div className="flex items-center gap-4 text-xs font-mono font-bold">
                    <span className="text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200">
                      Total Debit: ₹{totalDebit.toFixed(2)}
                    </span>
                    <span className="text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                      Total Credit: ₹{totalCredit.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Narration & Preset Chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700">
                    Narration / Remarks
                  </label>
                  <span className="text-[11px] text-slate-400">Optional description</span>
                </div>

                <textarea
                  rows={2}
                  placeholder="Enter detailed reason for this adjustment voucher..."
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-800 outline-none focus:bg-white focus:border-[#753c8d] resize-none"
                />

                {/* Preset Chips */}
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="text-[10px] text-slate-400 font-semibold">Presets:</span>
                  {NARRATION_PRESETS.slice(0, 4).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNarration(preset)}
                      className="text-[10px] font-medium bg-slate-100 hover:bg-purple-50 hover:text-[#753c8d] text-slate-600 px-2 py-0.5 rounded-md border border-slate-200/70 cursor-pointer transition"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Modal Footer Controls */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <div>
                  {isBalanced ? (
                    <span className="text-emerald-700 font-bold text-xs flex items-center gap-1.5 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Entries Perfectly Balanced</span>
                    </span>
                  ) : totalDebit === 0 && totalCredit === 0 ? (
                    <span className="text-slate-500 font-bold text-xs flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                      <AlertTriangle className="w-4 h-4 text-slate-400" />
                      <span>Enter debit & credit amounts</span>
                    </span>
                  ) : (
                    <span className="text-rose-600 font-bold text-xs flex items-center gap-1.5 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200">
                      <AlertTriangle className="w-4 h-4 text-rose-500" />
                      <span>
                        Debit & Credit must match! (Diff: ₹{difference.toFixed(2)})
                      </span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsFormModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    disabled={!isBalanced || isSaving}
                    onClick={(e) => handleSaveEntry(e, true)}
                    className="border border-[#753c8d] text-[#753c8d] hover:bg-purple-50 disabled:opacity-40 font-bold text-xs px-4 py-2 rounded-xl transition cursor-pointer"
                  >
                    Save & Print
                  </button>

                  <button
                    type="submit"
                    disabled={!isBalanced || isSaving}
                    className="bg-[#753c8d] hover:bg-[#632d78] disabled:opacity-40 text-white font-bold text-xs px-5 py-2 rounded-xl shadow-xs transition cursor-pointer"
                  >
                    {isSaving ? 'Saving…' : editingEntryId ? 'Update Voucher' : 'Save Voucher'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 7. VIEW / PRINT JOURNAL VOUCHER MODAL                          */}
      {/* ============================================================== */}
      {viewingEntry && <DocumentPreviewModal data={viewingEntry} type="journal" onClose={() => setViewingEntry(null)} />}
    </div>
  );
}
