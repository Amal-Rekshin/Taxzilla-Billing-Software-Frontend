import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Copy,
  CreditCard,
  Edit2,
  FileSpreadsheet,
  FileText,
  Landmark,
  MoreVertical,
  Plus,
  Printer,
  QrCode,
  Search,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import * as XLSX from 'xlsx';
import accountsStorage from '../../../utils/accountsStorage';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import { useCurrencySymbol } from '../../../hooks/useFirmSettings';
import useIsMobile from '../../../hooks/useIsMobile';
import { printReport, tableDocument } from '../../../documents/documentService';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';
import UpiQrCard from './UpiQrCard';
import { MAX_UPI_ID_LENGTH, MAX_UPI_PAYEE_NAME_LENGTH, validateUpiId, validateUpiPayeeName } from '../../../utils/upiQr';

const POPULAR_INDIAN_BANKS = [
  'HDFC Bank',
  'State Bank of India',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Punjab National Bank',
  'Bank of Baroda',
  'Canara Bank',
  'Union Bank of India',
  'IndusInd Bank',
  'Yes Bank',
  'Federal Bank',
  'IDFC FIRST Bank',
  'Other Commercial Bank',
];

export default function BankAccountsView({
  onNavigateToRoute,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToSettings,
}) {
  const currencySymbol = useCurrencySymbol();
  const isMobile = useIsMobile();
  const location = useLocation();
  // Master accounts state
  const [bankAccounts, setBankAccounts] = useState(() => accountsStorage.getBankAccounts());
  const [selectedAccountId, setSelectedAccountId] = useState(() => {
    const defaultAcc = bankAccounts.find((a) => a.isDefault);
    return defaultAcc?.id || bankAccounts[0]?.id || null;
  });

  // Keep selectedAccountId synced if accounts list changes
  useEffect(() => {
    if (!selectedAccountId && bankAccounts.length > 0) {
      setSelectedAccountId(bankAccounts[0].id);
    } else if (selectedAccountId && !bankAccounts.some((a) => String(a.id) === String(selectedAccountId))) {
      setSelectedAccountId(bankAccounts[0]?.id || null);
    }
  }, [bankAccounts, selectedAccountId]);

  // Reactive listener for storage mutations & initial backend sync
  useEffect(() => {
    accountsStorage.syncFromBackend().catch(() => {});

    const handleSync = () => {
      const live = accountsStorage.getBankAccounts();
      setBankAccounts(live);
    };

    window.addEventListener(accountsStorage.EVENT_NAME, handleSync);
    window.addEventListener('taxzilla_active_firm_changed', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      window.removeEventListener(accountsStorage.EVENT_NAME, handleSync);
      window.removeEventListener('taxzilla_active_firm_changed', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Currently selected bank account
  const selectedAccount = useMemo(() => {
    return bankAccounts.find((a) => String(a.id) === String(selectedAccountId)) || bankAccounts[0] || null;
  }, [bankAccounts, selectedAccountId]);

  // Overall total bank balance across all connected accounts
  const totalBankBalance = useMemo(() => {
    return bankAccounts.reduce((acc, a) => acc + (Number(a.balance) || 0), 0);
  }, [bankAccounts]);

  // Search & Filtering
  const [bankSearch, setBankSearch] = useState('');
  const [txnSearch, setTxnSearch] = useState('');
  const [datePreset, setDatePreset] = useState('All Time');
  const [fromDate, setFromDate] = useState('01/01/2026');
  const [toDate, setToDate] = useState('31/12/2026');
  const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('transactions'); // 'transactions' | 'details' | 'qr' | 'edc' | 'phonepe'
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);
  const dateMenuRef = useRef(null);

  // Close 3-dots menu & date preset dropdown on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setIsAccountMenuOpen(false);
      }
      if (dateMenuRef.current && !dateMenuRef.current.contains(e.target)) {
        setIsDateDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Filtered Bank Accounts List for left pane
  const filteredBankAccounts = useMemo(() => {
    if (!bankSearch.trim()) return bankAccounts;
    const q = bankSearch.toLowerCase();
    return bankAccounts.filter(
      (a) =>
        a.name?.toLowerCase().includes(q) ||
        a.bank?.toLowerCase().includes(q) ||
        a.acNo?.toLowerCase().includes(q) ||
        a.ifsc?.toLowerCase().includes(q)
    );
  }, [bankAccounts, bankSearch]);

  // Live transactions of selected account
  const allAccountTxns = useMemo(() => {
    if (!selectedAccount) return [];
    return accountsStorage.getTransactions(selectedAccount.id);
  }, [selectedAccount, bankAccounts]);

  // Filtered Transactions
  const filteredTransactions = useMemo(() => {
    return allAccountTxns.filter((txn) => {
      // Date filter
      if (datePreset !== 'All Time') {
        const d = txn.displayDate || txn.date;
        if (!isDateInRange(d, fromDate, toDate)) return false;
      }
      // Text search filter
      if (txnSearch.trim()) {
        const q = txnSearch.toLowerCase();
        return (
          txn.refNo?.toLowerCase().includes(q) ||
          txn.name?.toLowerCase().includes(q) ||
          txn.type?.toLowerCase().includes(q) ||
          txn.paymentMode?.toLowerCase().includes(q) ||
          txn.notes?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allAccountTxns, datePreset, fromDate, toDate, txnSearch]);

  // Totals for selected account (all-time & filtered)
  const accountMetrics = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    allAccountTxns.forEach((t) => {
      totalIn += Number(t.debit || 0);
      totalOut += Number(t.credit || 0);
    });
    return {
      totalIn,
      totalOut,
      netFlow: totalIn - totalOut,
      count: allAccountTxns.length,
    };
  }, [allAccountTxns]);

  const filteredMetrics = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    filteredTransactions.forEach((t) => {
      totalIn += Number(t.debit || 0);
      totalOut += Number(t.credit || 0);
    });
    return { totalIn, totalOut };
  }, [filteredTransactions]);

  // Handle Preset Date changes
  const handleDatePresetSelect = (preset) => {
    setDatePreset(preset);
    setIsDateDropdownOpen(false);
    const presets = getLiveDatePresets();
    if (preset === 'All Time') {
      setFromDate('01/01/2020');
      setToDate('31/12/2030');
    } else if (presets[preset]) {
      setFromDate(presets[preset].startDisplay);
      setToDate(presets[preset].endDisplay);
    }
  };

  // Feedback Toast
  const [toastMessage, setToastMessage] = useState(null);
  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // ==========================================
  // MODAL STATES
  // ==========================================
  const [isAddEditAccountModalOpen, setIsAddEditAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null); // null = Add, object = Edit
  const [upiFieldTouched, setUpiFieldTouched] = useState(false);
  const [accountForm, setAccountForm] = useState({
    name: '',
    bank: 'HDFC Bank',
    acNo: '',
    confirmAcNo: '',
    ifsc: '',
    branch: '',
    upiId: '',
    upiPayeeName: '',
    openingBalance: '',
    asOfDate: formatDateDisplay(new Date()),
    printBankDetails: true,
    printOfflineUPI: true,
    acceptPaymentsOnline: false,
    isDefault: false,
  });

  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [depositForm, setDepositForm] = useState({
    amount: '',
    date: formatDateDisplay(new Date()),
    paymentMode: 'Cash',
    refNo: '',
    narration: '',
  });

  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [withdrawForm, setWithdrawForm] = useState({
    amount: '',
    date: formatDateDisplay(new Date()),
    paymentMode: 'ATM / Cash Withdrawal',
    refNo: '',
    narration: '',
  });

  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    toAccountId: '',
    amount: '',
    date: formatDateDisplay(new Date()),
    paymentMode: 'IMPS',
    refNo: '',
    narration: '',
  });

  const [isCardMachineModalOpen, setIsCardMachineModalOpen] = useState(false);
  const [cardMachineForm, setCardMachineForm] = useState({
    provider: 'PineLabs',
    displayName: '',
    storeId: '',
    merchantId: '',
  });
  const [edcTerminalsByAccount, setEdcTerminalsByAccount] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('taxzilla_edc_terminals_v1') || '{}');
    } catch {
      return {};
    }
  });

  const [isPhonePeModalOpen, setIsPhonePeModalOpen] = useState(false);
  const [phonePeForm, setPhonePeForm] = useState({
    mobile: '',
    storeId: '',
  });
  const [phonePeByAccount, setPhonePeByAccount] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('taxzilla_phonepe_qr_v1') || '{}');
    } catch {
      return {};
    }
  });

  // Support Sidebar "+" quick-create shortcut (?create=true or custom event)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('create') === 'true') {
      handleOpenAddAccount();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  useEffect(() => {
    const onQuickAdd = () => handleOpenAddAccount();
    window.addEventListener('taxzilla_open_create_bank_account', onQuickAdd);
    return () => window.removeEventListener('taxzilla_open_create_bank_account', onQuickAdd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankAccounts.length]);

  // ==========================================
  // HANDLERS
  // ==========================================
  const handleOpenAddAccount = () => {
    setEditingAccount(null);
    setAccountForm({
      name: '',
      bank: 'HDFC Bank',
      acNo: '',
      confirmAcNo: '',
      ifsc: '',
      branch: '',
      upiId: '',
      upiPayeeName: '',
      openingBalance: '',
      asOfDate: formatDateDisplay(new Date()),
      printBankDetails: true,
      printOfflineUPI: true,
      acceptPaymentsOnline: false,
      isDefault: bankAccounts.length === 0,
    });
    setUpiFieldTouched(false);
    setIsAddEditAccountModalOpen(true);
  };

  const handleOpenEditAccount = (acc = null) => {
    const target = acc || selectedAccount;
    if (!target) return;
    setEditingAccount(target);
    setAccountForm({
      name: target.name || '',
      bank: target.bank || 'HDFC Bank',
      acNo: target.acNo === 'N/A' ? '' : target.acNo || '',
      confirmAcNo: target.acNo === 'N/A' ? '' : target.acNo || '',
      ifsc: target.ifsc === 'N/A' ? '' : target.ifsc || '',
      branch: target.branch || '',
      upiId: target.upiId || '',
      upiPayeeName: target.upiPayeeName || '',
      // The saved opening balance; `balance` is the current balance (opening + every movement).
      openingBalance: target.openingBalance !== undefined && target.openingBalance !== null ? String(target.openingBalance) : '',
      asOfDate: target.asOfDate || formatDateDisplay(new Date()),
      printBankDetails: Boolean(target.printBankDetails ?? true),
      printOfflineUPI: Boolean(target.printOfflineUPI ?? true),
      acceptPaymentsOnline: Boolean(target.acceptPaymentsOnline ?? false),
      isDefault: Boolean(target.isDefault),
    });
    setUpiFieldTouched(false);
    setIsAddEditAccountModalOpen(true);
  };

  const handleSaveAccountSubmit = async (e) => {
    e.preventDefault();
    if (!accountForm.name.trim()) {
      showToast('Please enter an Account Display Name', 'error');
      return;
    }

    if (accountForm.acNo && accountForm.confirmAcNo && accountForm.acNo !== accountForm.confirmAcNo) {
      showToast('Account Number and Confirm Account Number do not match', 'error');
      return;
    }

    const upiError = validateUpiId(accountForm.upiId) || validateUpiPayeeName(accountForm.upiPayeeName);
    if (upiError) {
      setUpiFieldTouched(true);
      showToast(upiError, 'error');
      return;
    }

    try {
      if (editingAccount) {
        await accountsStorage.updateAccount(editingAccount.id, {
          name: accountForm.name.trim(),
          bank: accountForm.bank,
          acNo: accountForm.acNo || 'N/A',
          ifsc: accountForm.ifsc.toUpperCase() || 'N/A',
          branch: accountForm.branch,
          upiId: accountForm.upiId.trim().toLowerCase(),
          upiPayeeName: accountForm.upiPayeeName.trim(),
          printBankDetails: accountForm.printBankDetails,
          printOfflineUPI: accountForm.printOfflineUPI,
          acceptPaymentsOnline: accountForm.acceptPaymentsOnline,
          isDefault: accountForm.isDefault,
          openingBalance: accountForm.openingBalance,
          asOfDate: accountForm.asOfDate,
        });
        showToast(`Bank account "${accountForm.name}" updated successfully!`);
      } else {
        const created = await accountsStorage.addAccount({
          name: accountForm.name.trim(),
          bank: accountForm.bank,
          acNo: accountForm.acNo || 'N/A',
          ifsc: accountForm.ifsc.toUpperCase() || 'N/A',
          branch: accountForm.branch,
          upiId: accountForm.upiId.trim().toLowerCase(),
          upiPayeeName: accountForm.upiPayeeName.trim(),
          openingBalance: parseFloat(accountForm.openingBalance) || 0,
          asOfDate: accountForm.asOfDate,
          printBankDetails: accountForm.printBankDetails,
          printOfflineUPI: accountForm.printOfflineUPI,
          acceptPaymentsOnline: accountForm.acceptPaymentsOnline,
          isDefault: accountForm.isDefault,
        });
        setSelectedAccountId(created.id);
        showToast(`New bank account "${created.name}" created and ready to use!`);
      }
      setIsAddEditAccountModalOpen(false);
    } catch (err) {
      showToast(err.message || 'Failed to save account details', 'error');
    }
  };

  const handleDeleteAccount = (acc = null) => {
    const target = acc || selectedAccount;
    if (!target) return;
    if (!window.confirm(`Are you sure you want to delete bank account "${target.name}"?`)) return;

    const ok = accountsStorage.deleteAccount(target.id);
    if (ok) {
      showToast(`Account "${target.name}" removed from bank list.`);
      const remaining = accountsStorage.getBankAccounts();
      setSelectedAccountId(remaining[0]?.id || null);
    }
  };

  const handleSetDefault = (acc = null) => {
    const target = acc || selectedAccount;
    if (!target) return;
    accountsStorage.setDefaultAccount(target.id)
      .then(() => showToast(`"${target.name}" set as the primary default bank account.`))
      .catch((err) => showToast(`Could not save the default account: ${err?.message || 'unknown error'}`, 'error'));
    setIsAccountMenuOpen(false);
  };

  // Deposit Submit
  const handleDepositSubmit = (e) => {
    e.preventDefault();
    if (!selectedAccount) return;
    try {
      accountsStorage.depositMoney({
        accountId: selectedAccount.id,
        amount: depositForm.amount,
        date: depositForm.date,
        refNo: depositForm.refNo,
        paymentMode: depositForm.paymentMode,
        narration: depositForm.narration || 'Cash deposit into bank account',
      });
      showToast(`${currencySymbol}${Number(depositForm.amount).toLocaleString('en-IN')} deposited to ${selectedAccount.name}!`);
      setIsDepositModalOpen(false);
      setDepositForm({ amount: '', date: formatDateDisplay(new Date()), paymentMode: 'Cash', refNo: '', narration: '' });
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Withdraw Submit
  const handleWithdrawSubmit = (e) => {
    e.preventDefault();
    if (!selectedAccount) return;
    try {
      accountsStorage.withdrawMoney({
        accountId: selectedAccount.id,
        amount: withdrawForm.amount,
        date: withdrawForm.date,
        refNo: withdrawForm.refNo,
        paymentMode: withdrawForm.paymentMode,
        narration: withdrawForm.narration || 'Withdrawal from bank account',
      });
      showToast(`${currencySymbol}${Number(withdrawForm.amount).toLocaleString('en-IN')} withdrawn from ${selectedAccount.name}!`);
      setIsWithdrawModalOpen(false);
      setWithdrawForm({ amount: '', date: formatDateDisplay(new Date()), paymentMode: 'ATM / Cash Withdrawal', refNo: '', narration: '' });
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Transfer Submit
  const handleTransferSubmit = (e) => {
    e.preventDefault();
    if (!selectedAccount) return;
    if (!transferForm.toAccountId) {
      showToast('Please select destination bank account', 'error');
      return;
    }
    try {
      accountsStorage.transferMoney({
        fromAccountId: selectedAccount.id,
        toAccountId: transferForm.toAccountId,
        amount: transferForm.amount,
        date: transferForm.date,
        refNo: transferForm.refNo,
        paymentMode: transferForm.paymentMode,
        narration: transferForm.narration,
      });
      const destAcc = bankAccounts.find((a) => String(a.id) === String(transferForm.toAccountId));
      showToast(`Transferred ${currencySymbol}${Number(transferForm.amount).toLocaleString('en-IN')} from ${selectedAccount.name} to ${destAcc?.name}!`);
      setIsTransferModalOpen(false);
      setTransferForm({ toAccountId: '', amount: '', date: formatDateDisplay(new Date()), paymentMode: 'IMPS', refNo: '', narration: '' });
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Export to Excel (XLSX)
  const handleExportExcel = () => {
    if (!selectedAccount || filteredTransactions.length === 0) {
      showToast('No transactions to export', 'error');
      return;
    }

    const exportRows = filteredTransactions.map((t) => ({
      Date: t.displayDate || t.date,
      Type: t.type,
      'Reference / Chq No': t.refNo,
      'Particulars / Narration': t.name || t.notes || '—',
      'Payment Mode': t.paymentMode || '—',
      'Debit (In)': t.debit > 0 ? t.debit : 0,
      'Credit (Out)': t.credit > 0 ? t.credit : 0,
      'Running Balance': t.balance,
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Bank Statement');
    XLSX.writeFile(
      workbook,
      `Taxzilla_${selectedAccount.name.replace(/[^a-zA-Z0-9]/g, '_')}_Statement.xlsx`
    );
    showToast('Bank statement downloaded in Excel (XLSX) format!');
  };

  // Print Statement Handler
  const handlePrintStatement = () => {
    if (!selectedAccount) return;
    const amount = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const right = (text) => ({ text, align: 'right' });
    const sum = (key) => filteredTransactions.reduce((total, t) => total + Number(t[key] || 0), 0);
    printReport(tableDocument({
      title: 'Bank Statement',
      documentKey: 'account_statement',
      filters: [['Account', selectedAccount.name], ['Account No.', selectedAccount.acNo], ['IFSC', selectedAccount.ifsc]].filter(([, v]) => v && v !== 'N/A'),
      columns: ['Date', 'Type', 'Reference / Chq No', 'Particulars', 'Mode', { label: `Debit (${currencySymbol})`, align: 'right' }, { label: `Credit (${currencySymbol})`, align: 'right' }, { label: `Balance (${currencySymbol})`, align: 'right' }],
      rows: filteredTransactions.map((t) => [
        t.displayDate || t.date, t.type, t.refNo || '—', t.name || t.notes || '—', t.paymentMode || '—',
        right(Number(t.debit) > 0 ? amount(t.debit) : '—'), right(!(Number(t.debit) > 0) && Number(t.credit) > 0 ? amount(t.credit) : '—'), right(amount(t.balance)),
      ]),
      footRows: [['Totals', '', '', '', '', right(amount(sum('debit'))), right(amount(sum('credit'))), '']],
      emptyMessage: 'No transactions in this period.',
    })).catch((err) => showToast(`The statement could not be printed: ${err?.message || 'unknown error'}`, 'error'));
  };

  // Bank avatar initials helper
  const getBankInitials = (bankName = '') => {
    const clean = bankName.replace(/bank/gi, '').trim();
    if (!clean) return 'BK';
    const words = clean.split(/\s+/);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  };

  return (
    <div className="flex-1 bg-slate-50 flex flex-col font-sans min-h-[calc(100vh-3.5rem)] md:h-[calc(100vh-3.5rem)] md:overflow-hidden select-none">
      {/* Toast Alert Feedback */}
      {toastMessage && (
        <div className="fixed top-14 right-5 z-[10000] flex items-center gap-3 px-5 py-3 rounded-xl shadow-2xl border bg-white border-slate-200 text-slate-800 transition-all duration-300 animate-in fade-in slide-in-from-top-4">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
              toastMessage.type === 'error' ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-600'
            }`}
          >
            {toastMessage.type === 'error' ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
          </div>
          <span className="text-xs font-bold">{toastMessage.text}</span>
        </div>
      )}

      {/* Top Header Bar */}
      <TopNavbar
        searchValue={bankSearch}
        onSearchChange={(e) => setBankSearch(e.target.value)}
        searchPlaceholder="Search bank name, A/c, or IFSC..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
        onNavigateToSettings={onNavigateToSettings}
      />

      <div className="px-3 sm:px-6 py-3 shrink-0">
        <PageSectionHeader
          icon={Landmark}
          title="Bank Accounts"
          description="Track your bank balances, deposits, withdrawals and transfers between accounts."
          actions={
            <button
              type="button"
              onClick={handleOpenAddAccount}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#753c8d] hover:bg-[#632d78] text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Bank</span>
            </button>
          }
        />
      </div>

      {/* ----------------------------------------------------
          IF NO BANK ACCOUNTS EXIST: SHOW HERO LANDING PAGE
          ---------------------------------------------------- */}
      {bankAccounts.length === 0 ? (
        <div className="flex-1 overflow-y-auto bg-white flex flex-col items-center justify-center p-8 text-center space-y-8 animate-in fade-in">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">Manage Multiple Bank Accounts</h2>
            <p className="text-xs text-slate-500 max-w-lg mx-auto font-medium">
              With Taxzilla you can manage multiple banks and payment types like UPI, Net Banking, RTGS, and Credit Cards
            </p>
          </div>

          {/* Bank Temple & Coin Graphic */}
          <div className="relative w-64 h-48 flex items-center justify-center">
            <div className="w-6 h-6 rounded-full bg-amber-400 border-2 border-amber-300 shadow-md absolute top-4 left-6 flex items-center justify-center text-[10px] font-bold text-amber-800 animate-bounce">
              {currencySymbol}
            </div>
            <div className="w-6 h-6 rounded-full bg-amber-400 border-2 border-amber-300 shadow-md absolute top-4 right-6 flex items-center justify-center text-[10px] font-bold text-amber-800">
              {currencySymbol}
            </div>
            <div className="w-5 h-5 rounded-full bg-amber-400 border-2 border-amber-300 shadow-md absolute bottom-12 left-2 flex items-center justify-center text-[9px] font-bold text-amber-800">
              {currencySymbol}
            </div>
            <div className="w-5 h-5 rounded-full bg-amber-400 border-2 border-amber-300 shadow-md absolute bottom-12 right-2 flex items-center justify-center text-[9px] font-bold text-amber-800">
              {currencySymbol}
            </div>

            <div className="w-48 h-36 bg-slate-100 rounded-t-xl border border-slate-300 shadow-lg flex flex-col items-center justify-between p-3 relative z-10">
              <div className="w-full h-8 bg-slate-200 border-b border-slate-300 flex items-center justify-center relative -top-3 rounded-t-md">
                <div className="w-4 h-4 bg-purple-600 transform rotate-45 flex items-center justify-center">
                  <div className="w-1.5 h-1.5 bg-white transform -rotate-45" />
                </div>
              </div>
              <div className="w-full flex justify-between px-3 h-20 items-end">
                <div className="w-4 h-full bg-slate-300 rounded-xs border-x border-slate-400" />
                <div className="w-4 h-full bg-slate-300 rounded-xs border-x border-slate-400" />
                <div className="w-6 h-14 bg-slate-800 rounded-t-md border-x border-slate-700" />
                <div className="w-4 h-full bg-slate-300 rounded-xs border-x border-slate-400" />
                <div className="w-4 h-full bg-slate-300 rounded-xs border-x border-slate-400" />
              </div>
            </div>
          </div>

          {/* 3 Feature Card Pills */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl w-full">
            <div className="bg-sky-50/50 border border-sky-100 rounded-xl p-4 flex items-start gap-3 text-left shadow-2xs hover:border-sky-300 transition">
              <div className="p-2.5 bg-sky-100 text-sky-600 rounded-lg shrink-0">
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-800">Print Bank Details on Invoices</h3>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Print account details on invoices and get payments via NEFT/RTGS/IMPS.
                </p>
              </div>
            </div>

            <div className="bg-sky-50/50 border border-sky-100 rounded-xl p-4 flex items-start gap-3 text-left shadow-2xs hover:border-sky-300 transition">
              <div className="p-2.5 bg-sky-100 text-sky-600 rounded-lg shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-800">Unlimited Payment Types</h3>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Record transactions by methods like Banks, UPI, Net Banking and Cards.
                </p>
              </div>
            </div>

            <div className="bg-sky-50/50 border border-sky-100 rounded-xl p-4 flex items-start gap-3 text-left shadow-2xs hover:border-sky-300 transition">
              <div className="p-2.5 bg-sky-100 text-sky-600 rounded-lg shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-800">Print UPI QR Code on Invoices</h3>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Print QR code on your invoices or send payment links to your customers.
                </p>
              </div>
            </div>
          </div>

          {/* Primary Action Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleOpenAddAccount}
              className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-8 py-3 rounded-full shadow-md hover:shadow-lg transition-all transform active:scale-95 cursor-pointer flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Bank Account</span>
            </button>
          </div>
        </div>
      ) : (
        /* ----------------------------------------------------
           TWO-COLUMN MASTER-DETAIL SPLIT SCREEN WORKSPACE
           ---------------------------------------------------- */
        <div className="flex-1 flex flex-col md:flex-row md:overflow-hidden border-t border-slate-200">
          {/* LEFT COLUMN: Bank Accounts List */}
          <aside className="w-full md:w-72 lg:w-80 bg-white border-b md:border-b-0 md:border-r border-slate-200 flex flex-col shrink-0 md:min-h-0">
            {/* Header aligned horizontally with right-pane detail header */}
            <div className="px-4 sm:px-5 py-2.5 sm:py-3 md:min-h-[64px] border-b border-slate-200 flex items-center justify-between gap-3 md:block">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 tracking-tight leading-tight">Accounts</h2>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                  {bankAccounts.length} Connected {bankAccounts.length === 1 ? 'Ledger' : 'Ledgers'}
                </p>
              </div>
              <div className="text-right md:hidden">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Balance</div>
                <div className="text-sm font-black text-slate-900 tabular-nums">
                  {currencySymbol} {totalBankBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            {/* Total Balance Metric Card (desktop & tablet sidebar) */}
            <div className="hidden md:block p-4 bg-gradient-to-br from-purple-50 via-slate-50 to-purple-100/50 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Bank Balance</span>
                <Landmark className="w-4 h-4 text-purple-700" />
              </div>
              <div className="text-xl font-black text-slate-900 mt-1 tabular-nums">
                {currencySymbol} {totalBankBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] text-emerald-600 font-bold mt-0.5 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Reconciled Across All Banks
              </div>
            </div>

            {/* Filter Search */}
            <div className="p-2.5 sm:p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter banks..."
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-800 outline-none focus:border-purple-600"
                />
                {bankSearch && (
                  <button
                    type="button"
                    aria-label="Clear bank filter"
                    onClick={() => setBankSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Accounts Scrollable List: horizontal strip on mobile, vertical list on md+ */}
            <div className="flex md:flex-col gap-2 md:gap-0 overflow-x-auto md:overflow-x-visible md:overflow-y-auto p-2.5 md:p-0 md:flex-1 md:divide-y md:divide-slate-100">
              {filteredBankAccounts.map((account) => {
                const isSelected = String(account.id) === String(selectedAccount?.id);
                return (
                  <div
                    key={account.id}
                    onClick={() => setSelectedAccountId(account.id)}
                    className={`min-w-[230px] md:min-w-0 shrink-0 p-3 md:p-3.5 cursor-pointer transition flex items-center justify-between gap-3 rounded-xl md:rounded-none border md:border-0 ${
                      isSelected
                        ? 'bg-purple-50/70 border-[#753c8d]/40 md:border-l-4 md:border-l-[#753c8d]'
                        : 'border-slate-200 hover:bg-slate-50 md:border-l-4 md:border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center font-black text-xs shrink-0 shadow-2xs ${
                          isSelected
                            ? 'bg-[#753c8d] text-white'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {getBankInitials(account.bank || account.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-xs font-bold text-slate-900 truncate">{account.name}</h3>
                          {account.isDefault && (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                              Primary
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono truncate">
                          {account.acNo && account.acNo !== 'N/A'
                            ? `•••• ${String(account.acNo).slice(-4)}`
                            : account.bank || 'Bank Account'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-black text-slate-900 tabular-nums">
                        {currencySymbol} {Number(account.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <span className="text-[10px] text-emerald-600 font-semibold">Active</span>
                    </div>
                  </div>
                );
              })}

              {filteredBankAccounts.length === 0 && (
                <div className="p-6 md:p-8 text-center text-xs text-slate-400 w-full">No bank accounts match your search.</div>
              )}
            </div>
          </aside>

          {/* RIGHT COLUMN: Selected Bank Detail View */}
          {selectedAccount ? (
            <main className="flex-1 flex flex-col min-w-0 bg-slate-50 md:overflow-hidden">
              {/* Header Navigation & Top Quick Actions */}
              <div className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 md:min-h-[64px] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 shrink-0 shadow-2xs">
                {/* Breadcrumb Info */}
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center font-bold shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight truncate">{selectedAccount.name}</h2>
                      {selectedAccount.isDefault && (
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200 shrink-0">
                          Default Billing Account
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium truncate">
                      {selectedAccount.bank} • IFSC: <span className="font-mono">{selectedAccount.ifsc}</span>
                    </p>
                  </div>
                </div>

                {/* Main Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsDepositModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    <span>Deposit Money</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsWithdrawModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>Withdraw</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      // Pre-select first eligible destination account
                      const other = bankAccounts.find((a) => String(a.id) !== String(selectedAccount.id));
                      setTransferForm((f) => ({ ...f, toAccountId: other?.id || '' }));
                      setIsTransferModalOpen(true);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs shadow-xs transition cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Transfer Money</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenEditAccount(selectedAccount)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Edit</span>
                  </button>

                  {/* 3-Dots Action Dropdown */}
                  <div className="relative" ref={accountMenuRef}>
                    <button
                      type="button"
                      onClick={() => setIsAccountMenuOpen(!isAccountMenuOpen)}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 transition cursor-pointer"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {isAccountMenuOpen && (
                      <div className="absolute right-0 mt-1 w-48 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1 text-xs">
                        {!selectedAccount.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleSetDefault(selectedAccount)}
                            className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-2 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Set as Default Bank</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            handleExportExcel();
                          }}
                          className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-2 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-green-600" />
                          <span>Export to Excel</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            handlePrintStatement();
                          }}
                          className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-2 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-blue-600" />
                          <span>Print Statement</span>
                        </button>
                        <div className="border-t border-slate-100 my-1" />
                        <button
                          type="button"
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            handleDeleteAccount(selectedAccount);
                          }}
                          className="w-full text-left px-4 py-2 hover:bg-rose-50 text-rose-600 font-bold flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                          <span>Delete Bank Account</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Scrollable Workspace: Overview Banner + Sticky Tabs + Full Tab Content */}
              <div className="flex-1 md:overflow-y-auto">
                {/* Bank Overview Metric Banner Card */}
                <div className="px-3 sm:px-6 pt-4 pb-3">
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 items-stretch">
                    {/* Current Balance */}
                    <div className="p-3 sm:p-3.5 bg-purple-50/60 rounded-xl border border-purple-100 flex flex-col justify-between">
                      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Current Balance</div>
                      <div className="text-xl sm:text-2xl font-black text-[#753c8d] mt-1 tabular-nums">
                        {currencySymbol} {Number(selectedAccount.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] text-purple-700 font-semibold mt-1">Available for Disbursements</div>
                    </div>

                    {/* Total Inflow (Credits) */}
                    <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-100 flex flex-col justify-between">
                      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Received (In)</div>
                      <div className="text-xl font-black text-emerald-700 mt-1 tabular-nums">
                        {currencySymbol} {accountMetrics.totalIn.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] text-emerald-600 font-semibold mt-1">Deposits &amp; Customer Receipts</div>
                    </div>

                    {/* Total Outflow (Debits) */}
                    <div className="p-3.5 bg-rose-50/60 rounded-xl border border-rose-100 flex flex-col justify-between">
                      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Spent (Out)</div>
                      <div className="text-xl font-black text-rose-700 mt-1 tabular-nums">
                        {currencySymbol} {accountMetrics.totalOut.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] text-rose-600 font-semibold mt-1">Withdrawals &amp; Vendor Payments</div>
                    </div>

                    {/* Account Snapshot Info */}
                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs flex flex-col justify-center space-y-2 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-slate-600">
                        <span className="font-semibold text-slate-400 shrink-0">A/c No:</span>
                        <span className="font-mono font-bold text-slate-800 truncate" title={selectedAccount.acNo}>{selectedAccount.acNo}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-slate-600">
                        <span className="font-semibold text-slate-400 shrink-0">IFSC:</span>
                        <span className="font-mono font-bold text-slate-800 truncate" title={selectedAccount.ifsc}>{selectedAccount.ifsc}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-slate-600">
                        <span className="font-semibold text-slate-400 shrink-0">UPI ID:</span>
                        <div className="flex items-center gap-1 min-w-0 flex-1 justify-end">
                          <span className="font-bold text-[#753c8d] truncate" title={selectedAccount.upiId || '—'}>
                            {selectedAccount.upiId || '—'}
                          </span>
                          {selectedAccount.upiId && (
                            <button
                              type="button"
                              aria-label="Copy UPI ID"
                              title="Copy UPI ID"
                              onClick={() => {
                                navigator.clipboard?.writeText(selectedAccount.upiId)
                                  .then(() => showToast(`UPI ID ${selectedAccount.upiId} copied`))
                                  .catch(() => showToast('Could not copy UPI ID', 'error'));
                              }}
                              className="p-0.5 rounded text-slate-400 hover:text-[#753c8d] hover:bg-purple-50 shrink-0 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sub Navigation Tabs */}
                <div
                  role="tablist"
                  aria-label="Bank account sections"
                  className="sticky top-0 z-10 px-3 sm:px-6 border-y border-slate-200 bg-white flex items-center gap-4 sm:gap-6 text-xs font-bold overflow-x-auto"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'transactions'}
                    onClick={() => setActiveTab('transactions')}
                    className={`py-3 border-b-2 transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      activeTab === 'transactions'
                        ? 'border-[#753c8d] text-[#753c8d]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>Transactions</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] leading-none">
                      {allAccountTxns.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'details'}
                    onClick={() => setActiveTab('details')}
                    className={`py-3 border-b-2 transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      activeTab === 'details'
                        ? 'border-[#753c8d] text-[#753c8d]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Account Details</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'qr'}
                    onClick={() => setActiveTab('qr')}
                    className={`py-3 border-b-2 transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      activeTab === 'qr'
                        ? 'border-[#753c8d] text-[#753c8d]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>UPI QR Code</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'edc'}
                    onClick={() => setActiveTab('edc')}
                    className={`py-3 border-b-2 transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      activeTab === 'edc'
                        ? 'border-[#753c8d] text-[#753c8d]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Card Machine (EDC)</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'phonepe'}
                    onClick={() => setActiveTab('phonepe')}
                    className={`py-3 border-b-2 transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      activeTab === 'phonepe'
                        ? 'border-[#753c8d] text-[#753c8d]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>PhonePe Smart QR</span>
                  </button>
                </div>

                {/* Main Tab Content Area */}
                <div className="p-3 sm:p-6">
                {/* ----------------------------------------------------
                    TAB 1: TRANSACTIONS TABLE
                    ---------------------------------------------------- */}
                {activeTab === 'transactions' && (
                  <div className="space-y-4">
                    {/* Filter and Action Bar */}
                    <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                        {/* Search Input */}
                        <div className="relative w-full sm:w-72">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Search by ref no, party, or narration..."
                            value={txnSearch}
                            onChange={(e) => setTxnSearch(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-purple-600"
                          />
                        </div>

                        {/* Date Preset Selector */}
                        <div className="relative" ref={dateMenuRef}>
                          <button
                            type="button"
                            onClick={() => setIsDateDropdownOpen(!isDateDropdownOpen)}
                            className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                          >
                            <Calendar className="w-3.5 h-3.5 text-purple-700" />
                            <span>{datePreset}</span>
                            <ChevronDown className="w-3 h-3 text-slate-400" />
                          </button>

                          {isDateDropdownOpen && (
                            <div className="absolute left-0 mt-1 w-44 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1 text-xs">
                              {['All Time', 'Today', 'This Month', 'Last Month', 'Financial Year'].map((p) => (
                                <button
                                  key={p}
                                  type="button"
                                  onClick={() => handleDatePresetSelect(p)}
                                  className={`w-full text-left px-3.5 py-1.5 font-medium transition cursor-pointer ${
                                    datePreset === p ? 'bg-purple-50 text-purple-700 font-bold' : 'hover:bg-slate-50 text-slate-700'
                                  }`}
                                >
                                  {p}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Export & Actions */}
                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                        <button
                          type="button"
                          onClick={handleExportExcel}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition shadow-2xs cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Export Excel</span>
                        </button>

                        <button
                          type="button"
                          onClick={handlePrintStatement}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition shadow-2xs cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-slate-600" />
                          <span>Print</span>
                        </button>
                      </div>
                    </div>

                    {/* Transactions Table (desktop/tablet) or Card List (mobile) */}
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                      {isMobile ? (
                        <div className="divide-y divide-slate-100">
                          {filteredTransactions.map((txn) => {
                            const isDebit = Number(txn.debit || 0) > 0;
                            return (
                              <div key={txn.id} className="p-3.5 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                          txn.type === 'Deposit' || txn.type === 'Opening Balance'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : txn.type === 'Sale Receipt'
                                            ? 'bg-blue-100 text-blue-800'
                                            : txn.type === 'Withdrawal'
                                            ? 'bg-rose-100 text-rose-800'
                                            : txn.type === 'Vendor Payment'
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-purple-100 text-purple-800'
                                        }`}
                                      >
                                        {txn.type}
                                      </span>
                                      <span className="text-[11px] text-slate-500 font-medium">{txn.displayDate || txn.date}</span>
                                    </div>
                                    <div className="text-xs font-bold text-slate-900 mt-1 break-words">
                                      {txn.name || txn.notes || '—'}
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className={`text-xs font-black tabular-nums ${isDebit ? 'text-emerald-600' : 'text-rose-600'}`}>
                                      {isDebit
                                        ? `+ ${currencySymbol} ${Number(txn.debit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                                        : txn.credit > 0
                                        ? `- ${currencySymbol} ${Number(txn.credit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                                        : '—'}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-semibold tabular-nums">
                                      Bal: {currencySymbol} {Number(txn.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-50">
                                  <span className="truncate">
                                    {txn.paymentMode || '—'} {txn.refNo ? `• ${txn.refNo}` : ''}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm('Delete this transaction record?')) {
                                        accountsStorage.deleteTransaction(txn.id);
                                        showToast('Transaction removed.');
                                      }
                                    }}
                                    className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                                    title="Delete transaction"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                          {filteredTransactions.length === 0 && (
                            <div className="py-10 px-4 text-center text-slate-400 text-xs">
                              <Landmark className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                              <p className="font-bold text-slate-600">No transactions recorded for this period</p>
                              <p className="text-slate-400 text-[11px] mt-0.5">
                                Tap "Deposit Money" or "Transfer" above to add transactions
                              </p>
                            </div>
                          )}
                          {filteredTransactions.length > 0 && (
                            <div className="bg-slate-50 px-3.5 py-2.5 text-[11px] font-bold flex flex-wrap items-center justify-between gap-2 border-t border-slate-200">
                              <span className="text-slate-600">
                                {filteredTransactions.length} of {allAccountTxns.length} txns
                              </span>
                              <div className="flex items-center gap-3 tabular-nums">
                                <span className="text-emerald-700">In: {currencySymbol} {filteredMetrics.totalIn.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                                <span className="text-rose-700">Out: {currencySymbol} {filteredMetrics.totalOut.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                              <tr>
                                <th className="py-3 px-4 whitespace-nowrap">Date</th>
                                <th className="py-3 px-4 whitespace-nowrap">Type</th>
                                <th className="py-3 px-4 whitespace-nowrap">Ref / Chq No.</th>
                                <th className="py-3 px-4">Particulars / Narration</th>
                                <th className="py-3 px-4 whitespace-nowrap">Mode</th>
                                <th className="py-3 px-4 text-right whitespace-nowrap">Debit (In)</th>
                                <th className="py-3 px-4 text-right whitespace-nowrap">Credit (Out)</th>
                                <th className="py-3 px-4 text-right whitespace-nowrap">Running Balance</th>
                                <th className="py-3 px-4 text-center whitespace-nowrap">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {filteredTransactions.map((txn) => {
                                const isDebit = Number(txn.debit || 0) > 0;
                                return (
                                  <tr key={txn.id} className="hover:bg-slate-50/80 transition">
                                    <td className="py-3 px-4 text-slate-700 font-medium whitespace-nowrap">
                                      {txn.displayDate || txn.date}
                                    </td>
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                          txn.type === 'Deposit' || txn.type === 'Opening Balance'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : txn.type === 'Sale Receipt'
                                            ? 'bg-blue-100 text-blue-800'
                                            : txn.type === 'Withdrawal'
                                            ? 'bg-rose-100 text-rose-800'
                                            : txn.type === 'Vendor Payment'
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-purple-100 text-purple-800'
                                        }`}
                                      >
                                        {txn.type}
                                      </span>
                                    </td>
                                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{txn.refNo || '—'}</td>
                                    <td className="py-3 px-4 font-medium text-slate-900 max-w-xs truncate">
                                      {txn.name || txn.notes || '—'}
                                    </td>
                                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{txn.paymentMode || '—'}</td>
                                    <td className="py-3 px-4 text-right font-bold text-emerald-600 whitespace-nowrap tabular-nums">
                                      {isDebit ? `${currencySymbol} ${Number(txn.debit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                                    </td>
                                    <td className="py-3 px-4 text-right font-bold text-rose-600 whitespace-nowrap tabular-nums">
                                      {!isDebit && txn.credit > 0 ? `${currencySymbol} ${Number(txn.credit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                                    </td>
                                    <td className="py-3 px-4 text-right font-black text-slate-900 whitespace-nowrap tabular-nums">
                                      {currencySymbol} {Number(txn.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                    </td>
                                    <td className="py-3 px-4 text-center whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (window.confirm('Delete this transaction record?')) {
                                            accountsStorage.deleteTransaction(txn.id);
                                            showToast('Transaction removed.');
                                          }
                                        }}
                                        className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                                        title="Delete transaction"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}

                              {filteredTransactions.length === 0 && (
                                <tr>
                                  <td colSpan={9} className="py-12 text-center text-slate-400 text-xs">
                                    <Landmark className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                                    <p className="font-bold text-slate-600">No transactions recorded for this period</p>
                                    <p className="text-slate-400 text-[11px] mt-0.5">
                                      Click "Deposit Money" or "Transfer" above to add transactions to this account
                                    </p>
                                  </td>
                                </tr>
                              )}
                            </tbody>
                            {filteredTransactions.length > 0 && (
                              <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-xs">
                                <tr>
                                  <td colSpan={5} className="py-3 px-4 text-slate-600">
                                    Showing {filteredTransactions.length} of {allAccountTxns.length} transactions
                                  </td>
                                  <td className="py-3 px-4 text-right text-emerald-700 whitespace-nowrap tabular-nums">
                                    {currencySymbol} {filteredMetrics.totalIn.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="py-3 px-4 text-right text-rose-700 whitespace-nowrap tabular-nums">
                                    {currencySymbol} {filteredMetrics.totalOut.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="py-3 px-4 text-right font-black text-[#753c8d] whitespace-nowrap tabular-nums">
                                    {currencySymbol} {Number(selectedAccount.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </td>
                                  <td></td>
                                </tr>
                              </tfoot>
                            )}
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ----------------------------------------------------
                    TAB 2: ACCOUNT DETAILS
                    ---------------------------------------------------- */}
                {activeTab === 'details' && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-2xs space-y-6 w-full">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">Banking Master Credentials</h3>
                        <p className="text-xs text-slate-500">Official statutory bank identifiers and printing preferences</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenEditAccount(selectedAccount)}
                        className="px-4 py-2 rounded-lg bg-[#753c8d] text-white text-xs font-bold hover:bg-[#632d78] transition cursor-pointer"
                      >
                        Edit Details
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                        <h4 className="font-bold text-slate-800 text-xs border-b border-slate-200 pb-2">Account Identifiers</h4>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-500">Account Name:</span>
                          <span className="font-bold text-slate-900">{selectedAccount.name}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-500">Bank Institution:</span>
                          <span className="font-bold text-slate-900">{selectedAccount.bank}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-500">Account Number:</span>
                          <span className="font-mono font-bold text-slate-900">{selectedAccount.acNo}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-500">IFSC Code:</span>
                          <span className="font-mono font-bold text-slate-900">{selectedAccount.ifsc}</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-slate-500">Branch Name:</span>
                          <span className="font-bold text-slate-900">{selectedAccount.branch || 'Main Branch'}</span>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                        <h4 className="font-bold text-slate-800 text-xs border-b border-slate-200 pb-2">Invoicing & UPI Settings</h4>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-500">UPI ID / VPA:</span>
                          <span className="font-bold text-purple-700">{selectedAccount.upiId || 'Not Configured'}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-500">Print on Sales Invoices:</span>
                          <span className={`font-bold ${selectedAccount.printBankDetails ? 'text-emerald-600' : 'text-slate-400'}`}>
                            {selectedAccount.printBankDetails ? 'Yes, Included' : 'Disabled'}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-500">Print Offline QR on Bills:</span>
                          <span className={`font-bold ${selectedAccount.printOfflineUPI ? 'text-emerald-600' : 'text-slate-400'}`}>
                            {selectedAccount.printOfflineUPI ? 'Yes, Included' : 'Disabled'}
                          </span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-slate-500">Online Payment Gateway:</span>
                          <span className={`font-bold ${selectedAccount.acceptPaymentsOnline ? 'text-emerald-600' : 'text-slate-400'}`}>
                            {selectedAccount.acceptPaymentsOnline ? 'Active (Razorpay)' : 'Inactive'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ----------------------------------------------------
                    TAB 3: UPI QR CODE
                    ---------------------------------------------------- */}
                {activeTab === 'qr' && (
                  <UpiQrCard account={selectedAccount} onEditAccount={handleOpenEditAccount} showToast={showToast} />
                )}

                {/* ----------------------------------------------------
                    TAB 4: CARD MACHINE (EDC)
                    ---------------------------------------------------- */}
                {activeTab === 'edc' && (() => {
                  const linkedTerminals = edcTerminalsByAccount[selectedAccount.id] || [];
                  return (
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-2xs w-full space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        <div>
                          <h3 className="text-base font-extrabold text-slate-900">Card Swiping Machine (POS / EDC)</h3>
                          <p className="text-xs text-slate-500">Collect Visa, Mastercard, RuPay &amp; Amex card payments at your counter</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsCardMachineModalOpen(true)}
                          className="px-4 py-2 rounded-lg bg-[#753c8d] text-white text-xs font-bold hover:bg-[#632d78] transition cursor-pointer flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add EDC Terminal</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {linkedTerminals.map((term) => (
                          <div key={term.id} className="p-5 rounded-2xl border border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
                            <div className="space-y-2 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                                <h4 className="font-bold text-xs text-slate-900 truncate">{term.displayName}</h4>
                              </div>
                              <div className="text-[11px] text-slate-600 space-y-0.5">
                                <p>Provider: <span className="font-semibold">{term.provider}</span></p>
                                <p>Merchant ID: <span className="font-mono font-bold">{term.merchantId}</span></p>
                                <p>Store ID: <span className="font-mono font-bold">{term.storeId}</span></p>
                                <p>Settlement: Settled to {selectedAccount.name}</p>
                              </div>
                              <div className="flex items-center gap-2 pt-1">
                                <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                                  Linked
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = {
                                      ...edcTerminalsByAccount,
                                      [selectedAccount.id]: linkedTerminals.filter((t) => t.id !== term.id),
                                    };
                                    setEdcTerminalsByAccount(next);
                                    try { localStorage.setItem('taxzilla_edc_terminals_v1', JSON.stringify(next)); } catch {}
                                    showToast(`Removed terminal "${term.displayName}"`);
                                  }}
                                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                            <CreditCard className="w-9 h-9 text-[#753c8d] opacity-80 shrink-0" />
                          </div>
                        ))}

                        <div className="rounded-2xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-center p-6 space-y-2">
                          <CreditCard className="w-8 h-8 text-slate-400" />
                          <h4 className="text-xs font-bold text-slate-700">
                            {linkedTerminals.length === 0 ? 'No Card Machine Linked Yet' : 'Link Another Card Machine'}
                          </h4>
                          <p className="text-[11px] text-slate-400 max-w-xs">
                            Connect PineLabs, Razorpay POS, Paytm, or PhonePe EDC machines for {selectedAccount.name}
                          </p>
                          <button
                            type="button"
                            onClick={() => setIsCardMachineModalOpen(true)}
                            className="text-xs font-bold text-[#753c8d] hover:underline pt-1 cursor-pointer"
                          >
                            + Configure Terminal
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* ----------------------------------------------------
                    TAB 5: PHONEPE SMART QR
                    ---------------------------------------------------- */}
                {activeTab === 'phonepe' && (() => {
                  const linkedPhonePe = phonePeByAccount[selectedAccount.id] || null;
                  return (
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-2xs w-full space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        <div>
                          <h3 className="text-base font-extrabold text-slate-900">PhonePe Merchant Smart QR Integration</h3>
                          <p className="text-xs text-slate-500">Zero commission direct UPI collections with instant voice alerts</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (linkedPhonePe) {
                              setPhonePeForm({ mobile: linkedPhonePe.mobile, storeId: linkedPhonePe.storeId });
                            } else {
                              setPhonePeForm({ mobile: '', storeId: '' });
                            }
                            setIsPhonePeModalOpen(true);
                          }}
                          className="px-4 py-2 rounded-lg bg-[#753c8d] text-white text-xs font-bold hover:bg-[#632d78] transition cursor-pointer"
                        >
                          {linkedPhonePe ? 'Update PhonePe QR' : 'Configure PhonePe QR'}
                        </button>
                      </div>

                      {linkedPhonePe ? (
                        <div className="bg-purple-50/70 border border-purple-200 rounded-2xl p-5 flex items-start gap-4">
                          <div className="w-12 h-12 rounded-xl bg-[#753c8d] text-white font-black text-xl flex items-center justify-center shrink-0 shadow-md">
                            Pe
                          </div>
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <h4 className="text-sm font-bold text-slate-900">PhonePe Store Linked</h4>
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                                  Configured
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = { ...phonePeByAccount };
                                  delete next[selectedAccount.id];
                                  setPhonePeByAccount(next);
                                  try { localStorage.setItem('taxzilla_phonepe_qr_v1', JSON.stringify(next)); } catch {}
                                  showToast('PhonePe Smart QR unlinked');
                                }}
                                className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                            <p className="text-xs text-slate-600">
                              Incoming payments scanned via PhonePe QR map directly to {selectedAccount.name}.
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-2">
                              <div>
                                <span className="text-slate-400">Registered Phone: </span>
                                <span className="font-bold text-slate-800 font-mono">{linkedPhonePe.mobile}</span>
                              </div>
                              <div>
                                <span className="text-slate-400">Store ID: </span>
                                <span className="font-bold text-slate-800 font-mono">{linkedPhonePe.storeId}</span>
                              </div>
                              <div>
                                <span className="text-slate-400">Target Bank: </span>
                                <span className="font-bold text-slate-800">{selectedAccount.name}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-dashed border-purple-200 bg-purple-50/40 p-6 text-center space-y-2.5 max-w-md mx-auto">
                          <div className="w-11 h-11 mx-auto rounded-xl bg-purple-100 text-[#753c8d] flex items-center justify-center">
                            <Smartphone className="w-5 h-5" />
                          </div>
                          <h4 className="text-sm font-bold text-slate-800">PhonePe Smart QR Not Configured</h4>
                          <p className="text-[11px] text-slate-500">
                            Link your PhonePe Merchant Store ID to settle QR collections into {selectedAccount.name}.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setPhonePeForm({ mobile: '', storeId: '' });
                              setIsPhonePeModalOpen(true);
                            }}
                            className="px-4 py-2 rounded-xl bg-[#753c8d] hover:bg-[#632d78] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                          >
                            Link PhonePe QR
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
                </div>
              </div>
            </main>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-400 text-xs">
              Select a bank account from the left list to view details
            </div>
          )}
        </div>
      )}

      {/* ====================================================
          MODAL 1: ADD / EDIT BANK ACCOUNT
          ==================================================== */}
      {isAddEditAccountModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-in zoom-in-95 my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {editingAccount ? 'Edit Bank Account' : 'Add Bank Account'}
                  </h3>
                  <p className="text-xs text-slate-500">Record commercial banking details and UPI configuration</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddEditAccountModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAccountSubmit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Account Display Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. HDFC Bank (Primary Current A/c)"
                    value={accountForm.name}
                    onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Bank Institution</label>
                  <select
                    value={accountForm.bank}
                    onChange={(e) => setAccountForm({ ...accountForm, bank: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-purple-600 cursor-pointer"
                  >
                    {(accountForm.bank && !POPULAR_INDIAN_BANKS.includes(accountForm.bank)
                      ? [accountForm.bank, ...POPULAR_INDIAN_BANKS]
                      : POPULAR_INDIAN_BANKS
                    ).map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Account Number</label>
                  <input
                    type="text"
                    placeholder="Enter Account Number"
                    value={accountForm.acNo}
                    onChange={(e) => setAccountForm({ ...accountForm, acNo: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 font-mono outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Confirm Account Number</label>
                  <input
                    type="text"
                    placeholder="Re-enter Account Number"
                    value={accountForm.confirmAcNo}
                    onChange={(e) => setAccountForm({ ...accountForm, confirmAcNo: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 font-mono outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">IFSC Code</label>
                  <input
                    type="text"
                    placeholder="e.g. HDFC0000053"
                    value={accountForm.ifsc}
                    onChange={(e) => setAccountForm({ ...accountForm, ifsc: e.target.value.toUpperCase() })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 font-mono uppercase outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Branch Name</label>
                  <input
                    type="text"
                    placeholder="e.g. MG Road Branch"
                    value={accountForm.branch}
                    onChange={(e) => setAccountForm({ ...accountForm, branch: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label htmlFor="bank-upi-id" className="block text-xs font-bold text-slate-700 mb-1">UPI ID (VPA)</label>
                  <input
                    id="bank-upi-id"
                    type="text"
                    placeholder="e.g. yourname@okhdfcbank"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={MAX_UPI_ID_LENGTH}
                    value={accountForm.upiId}
                    onChange={(e) => setAccountForm({ ...accountForm, upiId: e.target.value })}
                    onBlur={() => setUpiFieldTouched(true)}
                    aria-invalid={Boolean(upiFieldTouched && validateUpiId(accountForm.upiId))}
                    aria-describedby="bank-upi-id-help"
                    className={`w-full border rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-purple-600 ${
                      upiFieldTouched && validateUpiId(accountForm.upiId) ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  <p
                    id="bank-upi-id-help"
                    className={`mt-1 text-[10px] ${upiFieldTouched && validateUpiId(accountForm.upiId) ? 'text-rose-600' : 'text-slate-400'}`}
                  >
                    {upiFieldTouched && validateUpiId(accountForm.upiId)
                      ? validateUpiId(accountForm.upiId)
                      : 'e.g. yourname@okhdfcbank. Used for the Scan & Pay QR code.'}
                  </p>
                </div>

                <div>
                  <label htmlFor="bank-upi-payee-name" className="block text-xs font-bold text-slate-700 mb-1">UPI Payee Name</label>
                  <input
                    id="bank-upi-payee-name"
                    type="text"
                    placeholder="Defaults to your firm name"
                    maxLength={MAX_UPI_PAYEE_NAME_LENGTH}
                    value={accountForm.upiPayeeName}
                    onChange={(e) => setAccountForm({ ...accountForm, upiPayeeName: e.target.value })}
                    aria-describedby="bank-upi-payee-help"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-purple-600"
                  />
                  <p id="bank-upi-payee-help" className="mt-1 text-[10px] text-slate-400">
                    Name customers see in their UPI app before paying.
                  </p>
                </div>
              </div>

              {!editingAccount && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Opening Balance ({currencySymbol})</label>
                    <input
                      type="number"
                      placeholder="0.00"
                      value={accountForm.openingBalance}
                      onChange={(e) => setAccountForm({ ...accountForm, openingBalance: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-purple-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">As of Date</label>
                    <input
                      type="text"
                      value={accountForm.asOfDate}
                      onChange={(e) => setAccountForm({ ...accountForm, asOfDate: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-purple-600"
                    />
                  </div>
                </div>
              )}

              {/* Toggles */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={accountForm.printBankDetails}
                    onChange={(e) => setAccountForm({ ...accountForm, printBankDetails: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded border-slate-300"
                  />
                  <span>Print Bank Details on Invoices (Account No & IFSC on bill PDFs)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={accountForm.printOfflineUPI}
                    onChange={(e) => setAccountForm({ ...accountForm, printOfflineUPI: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded border-slate-300"
                  />
                  <span>Print Offline UPI QR Code on Invoices</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={accountForm.isDefault}
                    onChange={(e) => setAccountForm({ ...accountForm, isDefault: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded border-slate-300"
                  />
                  <span>Set as Primary Default Account for this Firm</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddEditAccountModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-bold rounded-lg hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold rounded-lg shadow-sm transition cursor-pointer"
                >
                  {editingAccount ? 'Update Bank Details' : 'Save & Connect Bank'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL 2: DEPOSIT MONEY
          ==================================================== */}
      {isDepositModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-emerald-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <ArrowDownLeft className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Deposit Money into Bank</h3>
                  <p className="text-[11px] text-emerald-800 font-medium">To: {selectedAccount?.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDepositModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDepositSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Deposit Amount ({currencySymbol}) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={depositForm.amount}
                  onChange={(e) => setDepositForm({ ...depositForm, amount: e.target.value })}
                  className="w-full text-base font-bold border border-slate-300 rounded-lg px-3 py-2 text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                  <input
                    type="text"
                    value={depositForm.date}
                    onChange={(e) => setDepositForm({ ...depositForm, date: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={depositForm.paymentMode}
                    onChange={(e) => setDepositForm({ ...depositForm, paymentMode: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-emerald-600 cursor-pointer"
                  >
                    <option value="Cash">Cash Deposit</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Direct Deposit">Direct Deposit</option>
                    <option value="NEFT/RTGS">NEFT / RTGS</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Reference / Cheque No.</label>
                <input
                  type="text"
                  placeholder="e.g. CHQ-889102"
                  value={depositForm.refNo}
                  onChange={(e) => setDepositForm({ ...depositForm, refNo: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Narration / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Optional deposit details..."
                  value={depositForm.narration}
                  onChange={(e) => setDepositForm({ ...depositForm, narration: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsDepositModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-sm transition cursor-pointer"
                >
                  Record Deposit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL 3: WITHDRAW MONEY
          ==================================================== */}
      {isWithdrawModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-rose-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center font-bold">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Withdraw Money from Bank</h3>
                  <p className="text-[11px] text-rose-800 font-medium">From: {selectedAccount?.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleWithdrawSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Withdrawal Amount ({currencySymbol}) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={withdrawForm.amount}
                  onChange={(e) => setWithdrawForm({ ...withdrawForm, amount: e.target.value })}
                  className="w-full text-base font-bold border border-slate-300 rounded-lg px-3 py-2 text-slate-900 outline-none focus:border-rose-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                  <input
                    type="text"
                    value={withdrawForm.date}
                    onChange={(e) => setWithdrawForm({ ...withdrawForm, date: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-rose-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Withdrawal Mode</label>
                  <select
                    value={withdrawForm.paymentMode}
                    onChange={(e) => setWithdrawForm({ ...withdrawForm, paymentMode: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-rose-600 cursor-pointer"
                  >
                    <option value="ATM / Cash Withdrawal">ATM / Cash Withdrawal</option>
                    <option value="Self Cheque">Self Cheque</option>
                    <option value="Bank Charges">Bank Service Charges</option>
                    <option value="Online Transfer">Online Transfer</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Reference / Cheque No.</label>
                <input
                  type="text"
                  placeholder="e.g. WTH-401"
                  value={withdrawForm.refNo}
                  onChange={(e) => setWithdrawForm({ ...withdrawForm, refNo: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono outline-none focus:border-rose-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Narration / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Reason for cash withdrawal..."
                  value={withdrawForm.narration}
                  onChange={(e) => setWithdrawForm({ ...withdrawForm, narration: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:border-rose-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsWithdrawModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg shadow-sm transition cursor-pointer"
                >
                  Record Withdrawal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL 4: BANK TO BANK TRANSFER
          ==================================================== */}
      {isTransferModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-purple-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-purple-700 text-white flex items-center justify-center font-bold">
                  <ArrowLeftRight className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Bank to Bank Transfer (Contra)</h3>
                  <p className="text-[11px] text-purple-800 font-medium">Relocate balances between ledgers</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTransferModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Transfer From (Source)</label>
                <div className="p-2.5 bg-slate-100 rounded-lg text-xs font-bold text-slate-800">
                  {selectedAccount?.name} (Balance: {currencySymbol}{Number(selectedAccount?.balance || 0).toLocaleString('en-IN')})
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Transfer To (Destination Bank) <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={transferForm.toAccountId}
                  onChange={(e) => setTransferForm({ ...transferForm, toAccountId: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600 cursor-pointer"
                >
                  <option value="">Select Destination Bank...</option>
                  {bankAccounts
                    .filter((a) => String(a.id) !== String(selectedAccount?.id))
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({currencySymbol}{Number(a.balance || 0).toLocaleString('en-IN')})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Transfer Amount ({currencySymbol}) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={transferForm.amount}
                  onChange={(e) => setTransferForm({ ...transferForm, amount: e.target.value })}
                  className="w-full text-base font-bold border border-slate-300 rounded-lg px-3 py-2 text-slate-900 outline-none focus:border-purple-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                  <input
                    type="text"
                    value={transferForm.date}
                    onChange={(e) => setTransferForm({ ...transferForm, date: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mode</label>
                  <select
                    value={transferForm.paymentMode}
                    onChange={(e) => setTransferForm({ ...transferForm, paymentMode: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600 cursor-pointer"
                  >
                    <option value="IMPS">IMPS Instant</option>
                    <option value="NEFT">NEFT Batch</option>
                    <option value="RTGS">RTGS High-Value</option>
                    <option value="UPI">UPI Transfer</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">UTR / Reference No.</label>
                <input
                  type="text"
                  placeholder="e.g. UTR-998811"
                  value={transferForm.refNo}
                  onChange={(e) => setTransferForm({ ...transferForm, refNo: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono outline-none focus:border-purple-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold rounded-lg shadow-sm transition cursor-pointer"
                >
                  Complete Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL 5: CONFIGURE CARD MACHINE (EDC)
          ==================================================== */}
      {isCardMachineModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-purple-700" />
                <h3 className="text-sm font-extrabold text-slate-900">Configure EDC Card Swiping Machine</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCardMachineModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedAccount) return;
                const existing = edcTerminalsByAccount[selectedAccount.id] || [];
                const nextTerminal = {
                  id: `edc-${Date.now()}`,
                  provider: cardMachineForm.provider,
                  displayName: cardMachineForm.displayName.trim(),
                  storeId: cardMachineForm.storeId.trim(),
                  merchantId: cardMachineForm.merchantId.trim(),
                };
                const next = {
                  ...edcTerminalsByAccount,
                  [selectedAccount.id]: [...existing, nextTerminal],
                };
                setEdcTerminalsByAccount(next);
                try { localStorage.setItem('taxzilla_edc_terminals_v1', JSON.stringify(next)); } catch {}
                showToast(`EDC Card machine (${cardMachineForm.provider}) linked successfully!`);
                setCardMachineForm({ provider: 'PineLabs', displayName: '', storeId: '', merchantId: '' });
                setIsCardMachineModalOpen(false);
              }}
              className="p-6 space-y-4 text-xs"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">POS Hardware Provider</label>
                <select
                  value={cardMachineForm.provider}
                  onChange={(e) => setCardMachineForm({ ...cardMachineForm, provider: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600 cursor-pointer"
                >
                  <option value="PineLabs">PineLabs Android POS</option>
                  <option value="PhonePe">PhonePe POS</option>
                  <option value="Razorpay">Razorpay Smart POS</option>
                  <option value="Paytm">Paytm Card Machine</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Machine Name / Counter ID</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Counter 1 Billing Terminal"
                  value={cardMachineForm.displayName}
                  onChange={(e) => setCardMachineForm({ ...cardMachineForm, displayName: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Store / Branch ID</label>
                  <input
                    type="text"
                    required
                    placeholder="STORE-01"
                    value={cardMachineForm.storeId}
                    onChange={(e) => setCardMachineForm({ ...cardMachineForm, storeId: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Merchant ID</label>
                  <input
                    type="text"
                    required
                    placeholder="MID-99201"
                    value={cardMachineForm.merchantId}
                    onChange={(e) => setCardMachineForm({ ...cardMachineForm, merchantId: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCardMachineModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold rounded-lg shadow-sm transition cursor-pointer"
                >
                  Link Terminal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL 6: CONFIGURE PHONEPE SMART QR
          ==================================================== */}
      {isPhonePeModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-purple-50">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 bg-purple-600 text-white rounded-lg flex items-center justify-center font-bold text-xs">
                  Pe
                </div>
                <h3 className="text-sm font-extrabold text-slate-900">Link PhonePe Smart QR Merchant</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsPhonePeModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedAccount) return;
                const next = {
                  ...phonePeByAccount,
                  [selectedAccount.id]: {
                    mobile: phonePeForm.mobile.trim(),
                    storeId: phonePeForm.storeId.trim(),
                  },
                };
                setPhonePeByAccount(next);
                try { localStorage.setItem('taxzilla_phonepe_qr_v1', JSON.stringify(next)); } catch {}
                showToast('PhonePe Smart QR linked successfully!');
                setIsPhonePeModalOpen(false);
              }}
              className="p-6 space-y-4 text-xs"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Registered Mobile Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter 10-digit mobile number"
                  maxLength={getPhoneMaxLength(phonePeForm.mobile)}
                  value={phonePeForm.mobile}
                  onChange={(e) => setPhonePeForm({ ...phonePeForm, mobile: formatPhoneInput(e.target.value) })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  PhonePe Merchant / Store ID <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. PHONEEPE_STORE_99"
                  value={phonePeForm.storeId}
                  onChange={(e) => setPhonePeForm({ ...phonePeForm, storeId: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600 font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-purple-50 text-[11px] text-purple-900 font-medium">
                Incoming UPI payments will automatically reconcile against open invoices and update your bank statement in real time.
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsPhonePeModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold rounded-lg shadow-sm transition cursor-pointer"
                >
                  Link PhonePe QR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
