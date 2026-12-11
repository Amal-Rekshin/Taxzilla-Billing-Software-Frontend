import {
  AlertTriangle,
  ArrowDownLeft,
  CheckCircle2,
  Edit2,
  FileSpreadsheet,
  History,
  Landmark,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import * as XLSX from 'xlsx';
import accountsStorage from '../../../utils/accountsStorage';
import { formatDateDisplay } from '../../../utils/dateUtils';
import { useCurrencySymbol } from '../../../hooks/useFirmSettings';
import useIsMobile from '../../../hooks/useIsMobile';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

const POPULAR_LENDERS = [
  'State Bank of India',
  'HDFC Bank Ltd',
  'ICICI Bank Ltd',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Punjab National Bank',
  'Bank of Baroda',
  'Bajaj Finserv',
  'Tata Capital',
  'SIDBI MSME Finance',
  'Other Financial Institution',
];

export default function LoanAccountsView({
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToSettings,
}) {
  const currencySymbol = useCurrencySymbol();
  const isMobile = useIsMobile();
  const location = useLocation();
  const [searchTerm, setSearchTerm] = useState('');
  const [loanAccounts, setLoanAccounts] = useState(() => accountsStorage.getLoanAccounts());

  // Loans live on the server (per firm); load them when the screen opens and when the firm changes.
  const [loadState, setLoadState] = useState({ loading: true, error: null });
  const loadLoans = async () => {
    setLoadState({ loading: true, error: null });
    try {
      setLoanAccounts(await accountsStorage.syncLoanAccounts());
      setLoadState({ loading: false, error: null });
    } catch (err) {
      setLoadState({ loading: false, error: err?.message || 'Could not load loan accounts' });
    }
  };
  useEffect(() => {
    loadLoans();
    const onFirmChange = () => loadLoans();
    window.addEventListener('taxzilla_active_firm_changed', onFirmChange);
    return () => window.removeEventListener('taxzilla_active_firm_changed', onFirmChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Storage listener
  useEffect(() => {
    const handleSync = () => {
      setLoanAccounts(accountsStorage.getLoanAccounts());
    };
    window.addEventListener(accountsStorage.LOAN_EVENT_NAME, handleSync);
    window.addEventListener('taxzilla_active_firm_changed', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      window.removeEventListener(accountsStorage.LOAN_EVENT_NAME, handleSync);
      window.removeEventListener('taxzilla_active_firm_changed', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Summary Metrics
  const loanMetrics = useMemo(() => {
    let totalSanctioned = 0;
    let totalOutstanding = 0;
    let totalMonthlyEmi = 0;

    loanAccounts.forEach((l) => {
      totalSanctioned += Number(l.loanAmount || 0);
      totalOutstanding += Number(l.balance || 0);
      totalMonthlyEmi += Number(l.emiAmount || 0);
    });

    return {
      totalSanctioned,
      totalOutstanding,
      totalMonthlyEmi,
      activeCount: loanAccounts.filter((l) => l.status !== 'CLOSED').length,
    };
  }, [loanAccounts]);

  // Toast Notification
  const [toastMessage, setToastMessage] = useState(null);
  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Modals
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState(null);
  const [loanForm, setLoanForm] = useState({
    name: '',
    bank: 'State Bank of India',
    acNo: '',
    loanAmount: '',
    balance: '',
    interestRate: '9.5%',
    tenorMonths: '36',
    emiAmount: '',
    disbursedDate: formatDateDisplay(new Date()),
    notes: '',
  });

  // Cash / bank accounts a repayment can be paid from (its balance goes down with the repayment).
  const [cashBankAccounts, setCashBankAccounts] = useState(() => accountsStorage.getAccounts?.() || []);
  useEffect(() => {
    const refresh = () => setCashBankAccounts(accountsStorage.getAccounts?.() || []);
    accountsStorage.syncFromBackend?.().then(refresh).catch(() => {});
    window.addEventListener(accountsStorage.EVENT_NAME, refresh);
    return () => window.removeEventListener(accountsStorage.EVENT_NAME, refresh);
  }, []);
  const payableAccounts = cashBankAccounts.filter((a) => a && /^[0-9a-fA-F-]{36}$/.test(String(a.id || '')));
  const defaultPaidFromId = (payableAccounts.find((a) => a.isDefault) || payableAccounts[0])?.id || '';

  // Repayment history (with reversal)
  const [historyLoanId, setHistoryLoanId] = useState(null);
  const historyLoan = loanAccounts.find((l) => String(l.id) === String(historyLoanId)) || null;
  const handleReverseRepayment = async (loan, rep) => {
    const reason = window.prompt(
      `Reverse the repayment of ${currencySymbol}${Number(rep.amount).toLocaleString('en-IN')} on ${rep.date}?\n` +
      `${rep.paidFromAccountName || 'The account'} gets the amount back and the loan balance goes up.\n\nReason (required):`,
      ''
    );
    if (reason === null) return;
    if (!reason.trim()) {
      showToast('A reason is required to reverse a repayment', 'error');
      return;
    }
    try {
      await accountsStorage.reverseLoanRepayment(loan.id, rep.id, reason.trim());
      showToast('Repayment reversed');
    } catch (err) {
      showToast(`Could not reverse the repayment: ${err?.message || 'unknown error'}`, 'error');
    }
  };

  const [isRepaymentModalOpen, setIsRepaymentModalOpen] = useState(false);
  const [selectedRepaymentLoan, setSelectedRepaymentLoan] = useState(null);
  const [isRepaying, setIsRepaying] = useState(false);
  const [repaymentForm, setRepaymentForm] = useState({
    amount: '',
    date: formatDateDisplay(new Date()),
    refNo: '',
    notes: 'Monthly loan installment / EMI',
  });

  // Support Sidebar "+" quick-create shortcut (?create=true or custom event)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('create') === 'true') {
      handleOpenAddLoan();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  useEffect(() => {
    const onQuickAdd = () => handleOpenAddLoan();
    window.addEventListener('taxzilla_open_create_loan_account', onQuickAdd);
    return () => window.removeEventListener('taxzilla_open_create_loan_account', onQuickAdd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Open Add Loan
  const handleOpenAddLoan = () => {
    setEditingLoan(null);
    setLoanForm({
      name: '',
      bank: 'State Bank of India',
      acNo: '',
      loanAmount: '',
      balance: '',
      interestRate: '9.5%',
      tenorMonths: '36',
      emiAmount: '',
      disbursedDate: formatDateDisplay(new Date()),
      notes: '',
    });
    setIsAddEditModalOpen(true);
  };

  // Open Edit Loan
  const handleOpenEditLoan = (loan) => {
    setEditingLoan(loan);
    setLoanForm({
      name: loan.name || '',
      bank: loan.bank || loan.lender || 'State Bank of India',
      acNo: loan.acNo || '',
      loanAmount: loan.loanAmount || '',
      balance: loan.balance !== undefined && loan.balance !== null ? String(loan.balance) : '',
      interestRate: loan.interestRate || '9.5%',
      tenorMonths: String(loan.tenorMonths || '36'),
      emiAmount: loan.emiAmount || '',
      disbursedDate: loan.disbursedDate || formatDateDisplay(new Date()),
      notes: loan.notes || '',
    });
    setIsAddEditModalOpen(true);
  };

  // Save Loan (Create or Update)
  const [isSaving, setIsSaving] = useState(false);
  const handleSaveLoanSubmit = async (e) => {
    e.preventDefault();
    if (!loanForm.name.trim()) {
      showToast('Please enter Loan Facility Name', 'error');
      return;
    }
    const sanctioned = parseFloat(loanForm.loanAmount);
    if (isNaN(sanctioned) || sanctioned <= 0) {
      showToast('Please enter a valid loan amount', 'error');
      return;
    }

    setIsSaving(true);
    try {
      if (editingLoan) {
        await accountsStorage.updateLoanAccount(editingLoan.id, {
          name: loanForm.name.trim(),
          bank: loanForm.bank,
          acNo: loanForm.acNo || '',
          loanAmount: sanctioned,
          // An empty outstanding balance means "all of it"; 0 is a valid (paid-off) balance.
          balance: String(loanForm.balance ?? '').trim() === '' || isNaN(parseFloat(loanForm.balance)) ? sanctioned : parseFloat(loanForm.balance),
          interestRate: loanForm.interestRate,
          tenorMonths: parseInt(loanForm.tenorMonths, 10) || 24,
          emiAmount: parseFloat(loanForm.emiAmount) || 0,
          disbursedDate: loanForm.disbursedDate,
          notes: loanForm.notes,
        });
        showToast(`Loan account "${loanForm.name}" updated!`);
      } else {
        const created = await accountsStorage.addLoanAccount({
          name: loanForm.name.trim(),
          bank: loanForm.bank,
          acNo: loanForm.acNo || `LA-${Date.now().toString().slice(-6)}`,
          loanAmount: sanctioned,
          // An empty outstanding balance means "all of it"; 0 is a valid (paid-off) balance.
          balance: String(loanForm.balance ?? '').trim() === '' || isNaN(parseFloat(loanForm.balance)) ? sanctioned : parseFloat(loanForm.balance),
          interestRate: loanForm.interestRate,
          tenorMonths: parseInt(loanForm.tenorMonths, 10) || 24,
          emiAmount: parseFloat(loanForm.emiAmount) || 0,
          disbursedDate: loanForm.disbursedDate,
          notes: loanForm.notes,
        });
        showToast(`Loan account "${created.name}" created!`);
      }
      setIsAddEditModalOpen(false);
    } catch (err) {
      showToast(`Could not save the loan: ${err?.message || 'unknown error'}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Loan
  const handleDeleteLoan = async (loan) => {
    if (!window.confirm(`Delete loan record "${loan.name}"?`)) return;
    try {
      await accountsStorage.deleteLoanAccount(loan.id);
      showToast(`Loan account "${loan.name}" deleted.`);
    } catch (err) {
      showToast(`Could not delete the loan: ${err?.message || 'unknown error'}`, 'error');
    }
  };

  // Open Repayment Modal
  const handleOpenRepayment = (loan) => {
    setSelectedRepaymentLoan(loan);
    setRepaymentForm({
      amount: String(loan.emiAmount || ''),
      interestAmount: '',
      date: formatDateDisplay(new Date()),
      refNo: `EMI-${Date.now().toString().slice(-4)}`,
      notes: `Installment for ${loan.name}`,
      paidFromAccountId: defaultPaidFromId,
    });
    setIsRepaymentModalOpen(true);
  };

  // Submit Repayment
  const handleRepaymentSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRepaymentLoan || isRepaying) return;
    setIsRepaying(true);
    try {
      await accountsStorage.recordLoanRepayment(selectedRepaymentLoan.id, {
        amount: repaymentForm.amount,
        interestAmount: repaymentForm.interestAmount,
        date: repaymentForm.date,
        refNo: repaymentForm.refNo,
        notes: repaymentForm.notes,
        paidFromAccountId: repaymentForm.paidFromAccountId,
      });
      showToast(
        `Repayment of ${currencySymbol}${Number(repaymentForm.amount).toLocaleString('en-IN')} recorded for ${selectedRepaymentLoan.name}!`
      );
      setIsRepaymentModalOpen(false);
    } catch (err) {
      showToast(`Could not record the repayment: ${err?.message || 'unknown error'}`, 'error');
    } finally {
      setIsRepaying(false);
    }
  };

  // Export to Excel
  const handleExportExcel = () => {
    if (loanAccounts.length === 0) {
      showToast('No loan records to export', 'error');
      return;
    }
    const rows = loanAccounts.map((l) => ({
      'Loan Name': l.name,
      'Lender Bank': l.bank,
      'Loan Account No': l.acNo,
      'Sanctioned Amount': l.loanAmount,
      'Interest Rate': l.interestRate,
      'Tenor (Months)': l.tenorMonths,
      'Monthly EMI': l.emiAmount,
      'Outstanding Balance': l.balance,
      'Disbursed Date': l.disbursedDate,
      Status: l.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Loans');
    XLSX.writeFile(wb, 'Taxzilla_Loan_Accounts.xlsx');
    showToast('Loan accounts exported to Excel (XLSX)!');
  };

  const filteredLoanAccounts = loanAccounts.filter((l) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      l.name?.toLowerCase().includes(q) ||
      l.bank?.toLowerCase().includes(q) ||
      l.acNo?.toLowerCase().includes(q) ||
      String(l.loanAmount).includes(q) ||
      String(l.balance).includes(q)
    );
  });

  const renderLoanActions = (l) => (
    <div className="flex items-center justify-end sm:justify-center gap-1.5">
      <button
        type="button"
        onClick={() => handleOpenRepayment(l)}
        className="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] transition cursor-pointer"
        title="Record EMI / Loan Repayment"
      >
        Repay EMI
      </button>
      <button
        type="button"
        onClick={() => setHistoryLoanId(l.id)}
        className="p-1 text-slate-500 hover:text-slate-800 transition cursor-pointer"
        title="Repayment history"
      >
        <History className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => handleOpenEditLoan(l)}
        className="p-1 text-slate-500 hover:text-slate-800 transition cursor-pointer"
        title="Edit loan details"
      >
        <Edit2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => handleDeleteLoan(l)}
        className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer"
        title="Delete loan account"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );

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

      {/* Top Header */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => setSearchTerm(e.target.value)}
        searchPlaceholder="Search Loan Accounts by name, bank, or account no..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
        onNavigateToSettings={onNavigateToSettings}
      />

      {/* Title & Actions Bar */}
      <div className="px-3 sm:px-6 py-3 shrink-0">
      <PageSectionHeader
        icon={Landmark}
        title="Loan Accounts"
        description="Track term loans, bank borrowings, EMIs, and outstanding liabilities"
        actions={<>
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition shadow-2xs cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAddLoan}
            className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-4 py-2 rounded-full shadow-xs transition cursor-pointer flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Loan Account</span>
          </button>
        </>}
        className="shrink-0"
      />
      </div>

      {/* Metrics Row */}
      <div className="px-3 sm:px-6 pt-2 pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Borrowings (Sanctioned)</div>
            <div className="text-lg sm:text-xl font-black text-slate-900 mt-1 tabular-nums">
              {currencySymbol} {loanMetrics.totalSanctioned.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-slate-500 font-medium mt-0.5">{loanAccounts.length} Total Facilities</div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Current Outstanding Balance</div>
            <div className="text-lg sm:text-xl font-black text-rose-600 mt-1 tabular-nums">
              {currencySymbol} {loanMetrics.totalOutstanding.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-rose-500 font-medium mt-0.5">Principal Liability Remaining</div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Monthly EMI Commitment</div>
            <div className="text-lg sm:text-xl font-black text-blue-600 mt-1 tabular-nums">
              {currencySymbol} {loanMetrics.totalMonthlyEmi.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-blue-500 font-medium mt-0.5">Auto-debited from bank</div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Active Borrowing Portfolios</div>
            <div className="text-lg sm:text-xl font-black text-purple-700 mt-1 tabular-nums">{loanMetrics.activeCount}</div>
            <div className="text-[11px] text-emerald-600 font-medium mt-0.5">All accounts in good standing</div>
          </div>
        </div>
      </div>

      {/* Table Content */}
      <div className="flex-1 md:overflow-auto p-3 sm:p-6 pt-3">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
          {isMobile ? (
            <div className="divide-y divide-slate-100">
              {(loadState.loading || loadState.error) && filteredLoanAccounts.length === 0 && (
                <div className="py-8 px-4 text-center text-sm text-slate-500" role={loadState.error ? 'alert' : 'status'}>
                  {loadState.error ? (
                    <span>
                      Could not load loan accounts: {loadState.error}{' '}
                      <button type="button" onClick={loadLoans} className="text-[#753c8d] font-bold underline cursor-pointer">Retry</button>
                    </span>
                  ) : 'Loading loan accounts…'}
                </div>
              )}
              {filteredLoanAccounts.map((l) => (
                <div key={l.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <Landmark className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 break-words">{l.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {l.bank} {l.acNo ? `• ${l.acNo}` : ''}
                        </div>
                        <div className="text-[10px] text-slate-400">Disbursed: {l.disbursedDate}</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full shrink-0">
                      {l.interestRate}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px]">
                    <div>
                      <div className="text-slate-400 font-medium">Sanctioned</div>
                      <div className="font-bold text-slate-800 tabular-nums">
                        {currencySymbol} {Number(l.loanAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-slate-400 font-medium">Outstanding</div>
                      <div className="font-black text-rose-600 tabular-nums">
                        {currencySymbol} {Number(l.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-medium">Monthly EMI</div>
                      <div className="font-semibold text-slate-700 tabular-nums">
                        {l.emiAmount > 0 ? `${currencySymbol} ${Number(l.emiAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="pt-1 border-t border-slate-50 flex justify-end">
                    {renderLoanActions(l)}
                  </div>
                </div>
              ))}
              {!loadState.loading && !loadState.error && filteredLoanAccounts.length === 0 && (
                <div className="py-12 px-4 text-center text-slate-400">
                  <Landmark className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-bold text-slate-600 text-xs">No Loan Accounts Found</p>
                  <p className="text-slate-400 text-[11px] mt-0.5">Tap "+ Add Loan Account" to create your first borrowing entry</p>
                </div>
              )}
            </div>
          ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 min-w-[200px]">Loan Account Name</th>
                <th className="py-3 px-4 min-w-[150px]">Lender Bank</th>
                <th className="py-3 px-4 min-w-[120px]">Account No.</th>
                <th className="py-3 px-4 text-right min-w-[130px]">Sanctioned Amount</th>
                <th className="py-3 px-4 text-center min-w-[80px]">Interest</th>
                <th className="py-3 px-4 text-right min-w-[115px]">Monthly EMI</th>
                <th className="py-3 px-4 text-right min-w-[135px]">Outstanding Balance</th>
                <th className="py-3 px-4 text-center min-w-[180px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(loadState.loading || loadState.error) && filteredLoanAccounts.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 px-4 text-center text-sm text-slate-500" role={loadState.error ? 'alert' : 'status'}>
                    {loadState.error ? (
                      <span>
                        Could not load loan accounts: {loadState.error}{' '}
                        <button type="button" onClick={loadLoans} className="text-[#753c8d] font-bold underline cursor-pointer">Retry</button>
                      </span>
                    ) : 'Loading loan accounts…'}
                  </td>
                </tr>
              )}
              {filteredLoanAccounts.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3.5 px-4 font-bold text-slate-900 align-middle">
                    <div className="flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-purple-700 shrink-0" />
                      <div>
                        <div>{l.name}</div>
                        <div className="text-[10px] text-slate-400 font-normal">Disbursed: {l.disbursedDate}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 font-medium align-middle">{l.bank}</td>
                  <td className="py-3.5 px-4 font-mono text-slate-600 font-bold align-middle">{l.acNo}</td>
                  <td className="py-3.5 px-4 text-right font-bold text-slate-800 align-middle whitespace-nowrap tabular-nums">
                    {currencySymbol} {Number(l.loanAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3.5 px-4 text-center font-bold text-blue-600 align-middle">{l.interestRate}</td>
                  <td className="py-3.5 px-4 text-right font-semibold text-slate-700 align-middle whitespace-nowrap tabular-nums">
                    {l.emiAmount > 0 ? `${currencySymbol} ${Number(l.emiAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                  </td>
                  <td className="py-3.5 px-4 text-right font-black text-rose-600 align-middle whitespace-nowrap tabular-nums">
                    {currencySymbol} {Number(l.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3.5 px-4 text-center align-middle">
                    {renderLoanActions(l)}
                  </td>
                </tr>
              ))}

              {!loadState.loading && !loadState.error && filteredLoanAccounts.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Landmark className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold text-slate-600 text-xs">No Loan Accounts Found</p>
                    <p className="text-slate-400 text-[11px] mt-0.5">Click "+ Add Loan Account" to create your first borrowing entry</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
          )}
        </div>
      </div>

      {/* ====================================================
          MODAL: ADD / EDIT LOAN ACCOUNT
          ==================================================== */}
      {isAddEditModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in zoom-in-95 my-auto">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold shrink-0">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {editingLoan ? 'Edit Loan Account' : 'Add Loan Account'}
                  </h3>
                  <p className="text-xs text-slate-500">Record business loan, credit line, or mortgage details</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddEditModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLoanSubmit} className="p-4 sm:p-6 space-y-4 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Loan Facility Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SBI MSME Business Term Loan"
                  value={loanForm.name}
                  onChange={(e) => setLoanForm({ ...loanForm, name: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Lender Bank / Institution</label>
                  <select
                    value={loanForm.bank}
                    onChange={(e) => setLoanForm({ ...loanForm, bank: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600 cursor-pointer"
                  >
                    {/* A saved lender that is not in the list stays selectable, so editing never replaces it silently. */}
                    {(loanForm.bank && !POPULAR_LENDERS.includes(loanForm.bank) ? [loanForm.bank, ...POPULAR_LENDERS] : POPULAR_LENDERS).map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Loan Account Number</label>
                  <input
                    type="text"
                    placeholder="LA-992018"
                    value={loanForm.acNo}
                    onChange={(e) => setLoanForm({ ...loanForm, acNo: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Sanctioned Loan Amount ({currencySymbol}) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="500000.00"
                    value={loanForm.loanAmount}
                    onChange={(e) => setLoanForm({ ...loanForm, loanAmount: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Current Outstanding Balance ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Defaults to loan amount"
                    value={loanForm.balance}
                    onChange={(e) => setLoanForm({ ...loanForm, balance: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold text-rose-600 outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="text"
                    placeholder="e.g. 9.5%"
                    value={loanForm.interestRate}
                    onChange={(e) => setLoanForm({ ...loanForm, interestRate: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tenor (Months)</label>
                  <input
                    type="number"
                    placeholder="36"
                    value={loanForm.tenorMonths}
                    onChange={(e) => setLoanForm({ ...loanForm, tenorMonths: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Monthly EMI ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="14200.00"
                    value={loanForm.emiAmount}
                    onChange={(e) => setLoanForm({ ...loanForm, emiAmount: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Disbursement Date</label>
                  <input
                    type="text"
                    value={loanForm.disbursedDate}
                    onChange={(e) => setLoanForm({ ...loanForm, disbursedDate: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Notes</label>
                  <input
                    type="text"
                    placeholder="Optional loan terms or collateral notes"
                    value={loanForm.notes}
                    onChange={(e) => setLoanForm({ ...loanForm, notes: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddEditModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] disabled:opacity-60 text-white font-bold rounded-lg shadow-sm transition cursor-pointer"
                >
                  {isSaving ? 'Saving…' : editingLoan ? 'Update Loan' : 'Save Loan Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: RECORD REPAYMENT / EMI
          ==================================================== */}
      {historyLoan && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto" role="dialog" aria-label="Repayment history">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-900">Repayment History</h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {historyLoan.name} · Outstanding {currencySymbol} {Number(historyLoan.balance || 0).toLocaleString('en-IN')}
                </p>
              </div>
              <button type="button" onClick={() => setHistoryLoanId(null)} aria-label="Close"
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white flex items-center justify-center cursor-pointer shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 sm:p-4 max-h-[60vh] overflow-auto">
              {(historyLoan.repayments || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">No repayments recorded yet.</p>
              ) : (
                <table className="w-full text-xs min-w-[560px]">
                  <thead>
                    <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-2">Date</th>
                      <th className="py-2 pr-2 text-right">Amount</th>
                      <th className="py-2 pr-2">Paid From</th>
                      <th className="py-2 pr-2">Reference</th>
                      <th className="py-2 pr-2 text-right">Balance After</th>
                      <th className="py-2 pr-2">Status</th>
                      <th className="py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyLoan.repayments.map((r) => (
                      <tr key={r.id} className="border-b border-slate-100" data-testid="loan-repayment-row">
                        <td className="py-2 pr-2">{r.date}</td>
                        <td className="py-2 pr-2 text-right font-bold">{currencySymbol} {Number(r.amount).toLocaleString('en-IN')}</td>
                        <td className="py-2 pr-2">{r.paidFromAccountName || '—'}</td>
                        <td className="py-2 pr-2 font-mono">{r.refNo}</td>
                        <td className="py-2 pr-2 text-right">{currencySymbol} {Number(r.balanceAfter).toLocaleString('en-IN')}</td>
                        <td className="py-2 pr-2">
                          {r.reversedAt
                            ? <span className="text-rose-600 font-bold" title={r.reversalReason}>Reversed</span>
                            : <span className="text-emerald-700 font-bold">Posted</span>}
                        </td>
                        <td className="py-2 text-right">
                          {!r.reversedAt && (
                            <button type="button" onClick={() => handleReverseRepayment(historyLoan, r)}
                              className="px-2 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 font-bold text-[10px] cursor-pointer">
                              Reverse
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {isRepaymentModalOpen && selectedRepaymentLoan && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 my-auto">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-emerald-50">
              <div className="flex items-center gap-2 min-w-0">
                <ArrowDownLeft className="w-5 h-5 text-emerald-700 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-900">Record Loan Repayment / EMI</h3>
                  <p className="text-[11px] text-emerald-800 truncate">{selectedRepaymentLoan.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRepaymentModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRepaymentSubmit} className="p-4 sm:p-6 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <div className="flex justify-between text-slate-500">
                  <span>Current Outstanding:</span>
                  <span className="font-bold text-rose-600">
                    {currencySymbol} {Number(selectedRepaymentLoan.balance || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Standard Monthly EMI:</span>
                  <span className="font-bold text-slate-800">
                    {currencySymbol} {Number(selectedRepaymentLoan.emiAmount || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Repayment / EMI Amount ({currencySymbol}) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={repaymentForm.amount}
                  onChange={(e) => setRepaymentForm({ ...repaymentForm, amount: e.target.value })}
                  className="w-full text-base font-bold border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="loan-repayment-interest" className="block text-xs font-bold text-slate-700 mb-1">
                  Of which Interest ({currencySymbol})
                </label>
                <input
                  id="loan-repayment-interest"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={repaymentForm.interestAmount ?? ''}
                  onChange={(e) => setRepaymentForm({ ...repaymentForm, interestAmount: e.target.value })}
                  className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-emerald-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">Interest is booked as an expense; only the rest reduces the loan.</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Paid From (Cash / Bank Account) <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  aria-label="Paid from account"
                  value={repaymentForm.paidFromAccountId || ''}
                  onChange={(e) => setRepaymentForm({ ...repaymentForm, paidFromAccountId: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-emerald-600 cursor-pointer"
                >
                  <option value="" disabled>Select the account the EMI is paid from</option>
                  {payableAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({currencySymbol} {Number(a.balance || 0).toLocaleString('en-IN')})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-500 mt-1">This account's balance goes down by the repayment amount.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                  <input
                    type="text"
                    value={repaymentForm.date}
                    onChange={(e) => setRepaymentForm({ ...repaymentForm, date: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Cheque / UTR No.</label>
                  <input
                    type="text"
                    value={repaymentForm.refNo}
                    onChange={(e) => setRepaymentForm({ ...repaymentForm, refNo: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Notes / Narration</label>
                <input
                  type="text"
                  value={repaymentForm.notes}
                  onChange={(e) => setRepaymentForm({ ...repaymentForm, notes: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRepaymentModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRepaying}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-lg shadow-sm transition cursor-pointer"
                >
                  {isRepaying ? 'Recording…' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
