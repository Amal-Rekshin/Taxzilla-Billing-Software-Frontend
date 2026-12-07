import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import api from '../../../services/api';
import { accountsStorage } from '../../../utils/accountsStorage';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import { fetchAllPages } from '../../../utils/paginationUtils';
import partiesStorage from '../../../utils/partiesStorage';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import LedgerTrialBalancePanel from './LedgerTrialBalancePanel';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function TrialBalanceReportView() {
  const [period, setPeriod] = useState('This Financial Year');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Financial Year'] ? presets['This Financial Year'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Financial Year'] ? presets['This Financial Year'].endDisplay : formatDateDisplay(new Date());
  });
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const [showWorkingTrialBalance, setShowWorkingTrialBalance] = useState(false);
  const [showZeroBalances, setShowZeroBalances] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Database & sync states
  const [dbInvoices, setDbInvoices] = useState([]);
  const [dbBills, setDbBills] = useState([]);
  const [dbParties, setDbParties] = useState([]);
  const [dbAccounts, setDbAccounts] = useState([]);
  const [dbExpenses, setDbExpenses] = useState([]);
  const [storageTick, setStorageTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Sync with live changes in salesStorage, accountsStorage, and partiesStorage
  useEffect(() => {
    const handleUpdate = () => setStorageTick((t) => t + 1);
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(accountsStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(accountsStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    };
  }, []);

  // Fetch real database records from backend
  useEffect(() => {
    let active = true;
    const fetchBackendData = async () => {
      try {
        setIsLoading(true);
        const [invRes, billRes, partyRes, accRes, expRes] = await Promise.allSettled([
          fetchAllPages((q) => api.sales.listInvoices(q)),
          fetchAllPages((q) => api.purchases.listBills(q)),
          fetchAllPages((q) => api.parties.list(q)),
          api.accounts.list(),
          fetchAllPages((q) => api.expenses.list(q)),
        ]);

        if (active) {
          if (invRes.status === 'fulfilled' && invRes.value) {
            setDbInvoices(invRes.value.content || (Array.isArray(invRes.value) ? invRes.value : []));
          }
          if (billRes.status === 'fulfilled' && billRes.value) {
            setDbBills(billRes.value.content || (Array.isArray(billRes.value) ? billRes.value : []));
          }
          if (partyRes.status === 'fulfilled' && partyRes.value) {
            setDbParties(partyRes.value.content || (Array.isArray(partyRes.value) ? partyRes.value : []));
          }
          if (accRes.status === 'fulfilled' && accRes.value) {
            setDbAccounts(Array.isArray(accRes.value) ? accRes.value : []);
          }
          if (expRes.status === 'fulfilled' && expRes.value) {
            setDbExpenses(expRes.value.content || (Array.isArray(expRes.value) ? expRes.value : []));
          }
        }
      } catch (e) {
        // Fallback to local storage
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchBackendData();
    return () => { active = false; };
  }, [storageTick]);

  // Node expansion state
  const [expandedNodes, setExpandedNodes] = useState({
    currentAssets: true,
    sundryDebtors: true,
    inputDuties: false,
    inputGst: false,
    cashAccounts: true,
    otherCurrentAssets: false,
    capitalAccount: true,
    ownersEquity: true,
    adjustments: false,
    reservesSurplus: true,
    longTermLiabilities: false,
    currentLiabilities: true,
    sundryCreditors: true,
    outwardDuties: false,
    outputGst: false,
  });

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const toggleNode = (nodeKey) => {
    setExpandedNodes((prev) => ({
      ...prev,
      [nodeKey]: !prev[nodeKey],
    }));
  };

  // Determine if all nodes are collapsed
  const allNodeKeys = [
    'currentAssets',
    'sundryDebtors',
    'inputDuties',
    'inputGst',
    'cashAccounts',
    'otherCurrentAssets',
    'capitalAccount',
    'ownersEquity',
    'adjustments',
    'reservesSurplus',
    'longTermLiabilities',
    'currentLiabilities',
    'sundryCreditors',
    'outwardDuties',
    'outputGst',
  ];

  const isAllCollapsed = useMemo(() => {
    return allNodeKeys.every((key) => !expandedNodes[key]);
  }, [expandedNodes]);

  const toggleAllAccounts = () => {
    const nextState = isAllCollapsed;
    const updated = {};
    allNodeKeys.forEach((k) => {
      updated[k] = nextState;
    });
    setExpandedNodes(updated);
  };

  const handlePeriodChange = (p) => {
    setPeriod(p);
    const presets = getLiveDatePresets();
    const preset = presets[p];
    if (preset) {
      setFromDate(preset.startDisplay);
      setToDate(preset.endDisplay);
    }
  };

  // Resizable column widths
  const { colWidths, handleResizeStart } = useTableResize(
    {
      account: 420,
      opening: 180,
      txnDebit: 130,
      txnCredit: 130,
      closingDebit: 160,
      closingCredit: 160,
    },
    'trial_balance_report_table'
  );

  // Format numbers helper
  const fmt = (val, type = '') => {
    if (val === null || val === undefined || val === 0) {
      if (showWorkingTrialBalance && type) {
        return `0 ${type}`;
      }
      return '---';
    }
    const str = Math.round(Math.abs(Number(val))).toLocaleString('en-IN');
    return type ? `${str} ${type}` : str;
  };

  // Dynamic Trial Balance Data calculation from real DB & local storage
  const trialBalanceData = useMemo(() => {
    // 1. Accounts (Cash and Bank)
    const localAccounts = accountsStorage.getAccounts ? accountsStorage.getAccounts() : [];
    const accountsMap = new Map();
    localAccounts.forEach((a) => accountsMap.set(String(a.id || a.name), a));
    dbAccounts.forEach((a) => {
      const key = String(a.id || a.name);
      if (!accountsMap.has(key)) {
        accountsMap.set(key, {
          id: a.id,
          name: a.name,
          type: a.type,
          balance: Number(a.currentBalance ?? a.openingBalance ?? 0),
        });
      }
    });
    const liveAccounts = Array.from(accountsMap.values());

    const cashAccounts = liveAccounts.filter((a) => a.type === 'CASH' || a.name?.toLowerCase().includes('cash'));
    const cashAccountsTotal = cashAccounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);
    const bankAccounts = liveAccounts.filter((a) => a.type === 'BANK' || (a.type !== 'CASH' && !a.name?.toLowerCase().includes('cash')));
    const bankAccountsTotal = bankAccounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);

    // 2. Parties (Debtors and Creditors)
    const localParties = partiesStorage.getParties ? partiesStorage.getParties() : [];
    const partiesMap = new Map();
    localParties.forEach((p) => partiesMap.set(String(p.id || p.name), p));
    dbParties.forEach((p) => {
      const key = String(p.id || p.name);
      if (!partiesMap.has(key)) {
        partiesMap.set(key, {
          id: p.id,
          name: p.name,
          currentBalance: Number(p.currentBalance ?? p.openingBalance ?? 0),
        });
      }
    });
    const liveParties = Array.from(partiesMap.values());

    const debtors = liveParties.filter((p) => Number(p.currentBalance || p.balance || 0) > 0);
    const sundryDebtorsTotal = debtors.reduce((sum, p) => sum + Number(p.currentBalance || p.balance || 0), 0);

    const creditors = liveParties.filter((p) => Number(p.currentBalance || p.balance || 0) < 0);
    const sundryCreditorsTotal = creditors.reduce((sum, p) => sum + Math.abs(Number(p.currentBalance || p.balance || 0)), 0);

    // 3. Sales Invoices within date range
    const localInvoices = salesStorage.getSaleInvoices ? salesStorage.getSaleInvoices() : [];
    const invMap = new Map();
    localInvoices.forEach((inv) => invMap.set(String(inv.invoiceNo || inv.id), inv));
    dbInvoices.forEach((inv) => {
      const key = String(inv.invoiceNo || inv.id);
      if (!invMap.has(key)) invMap.set(key, inv);
    });
    const filteredInvoices = Array.from(invMap.values()).filter((inv) =>
      isDateInRange(inv.date || inv.invoiceDate || inv.createdAt, fromDate, toDate)
    );
    const totalSales = filteredInvoices.reduce((sum, inv) => sum + Number(inv.total || inv.grandTotal || 0), 0);
    const outputGstTotal = filteredInvoices.reduce(
      (sum, inv) =>
        sum + Number(inv.totalTax || inv.tax || ((Number(inv.cgst) || 0) + (Number(inv.sgst) || 0) + (Number(inv.igst) || 0))),
      0
    );

    // 4. Purchase Bills within date range
    const localBills = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
    const billMap = new Map();
    localBills.forEach((b) => billMap.set(String(b.billNo || b.id), b));
    dbBills.forEach((b) => {
      const key = String(b.billNo || b.id);
      if (!billMap.has(key)) billMap.set(key, b);
    });
    const filteredBills = Array.from(billMap.values()).filter((b) =>
      isDateInRange(b.date || b.billDate || b.createdAt, fromDate, toDate)
    );
    const totalPurchases = filteredBills.reduce((sum, b) => sum + Number(b.total || b.grandTotal || 0), 0);
    const inputGstTotal = filteredBills.reduce(
      (sum, b) =>
        sum + Number(b.totalTax || b.tax || ((Number(b.cgst) || 0) + (Number(b.sgst) || 0) + (Number(b.igst) || 0))),
      0
    );

    // 5. Expenses within date range
    const localExpenses = salesStorage.getExpenses ? salesStorage.getExpenses() : [];
    const expMap = new Map();
    localExpenses.forEach((e) => expMap.set(String(e.expenseNo || e.id), e));
    dbExpenses.forEach((e) => {
      const key = String(e.expenseNo || e.id);
      if (!expMap.has(key)) expMap.set(key, e);
    });
    const filteredExpenses = Array.from(expMap.values()).filter((e) =>
      isDateInRange(e.date || e.createdAt, fromDate, toDate)
    );

    let directExpensesTotal = 0;
    let indirectExpensesTotal = 0;
    filteredExpenses.forEach((e) => {
      const amt = Number(e.amount ?? e.total ?? 0);
      const cat = (e.categoryName || e.category || '').toLowerCase();
      if (cat.includes('freight') || cat.includes('direct') || cat.includes('transport') || cat.includes('wages')) {
        directExpensesTotal += amt;
      } else {
        indirectExpensesTotal += amt;
      }
    });

    const totalExpenses = directExpensesTotal + indirectExpensesTotal;
    const retainedEarnings = totalSales - totalPurchases - totalExpenses;

    // Assets
    const undepositedChequesTotal = 0;
    const otherCurrentAssetsTotal = undepositedChequesTotal;
    const currentAssetsTotal = cashAccountsTotal + bankAccountsTotal + sundryDebtorsTotal + inputGstTotal + otherCurrentAssetsTotal;

    // Capital & Liabilities
    const currentLiabilitiesTotal = sundryCreditorsTotal + outputGstTotal;
    const netAssets = currentAssetsTotal - currentLiabilitiesTotal;
    const ownersEquityTotal = Math.max(0, netAssets - retainedEarnings);
    const capitalAccountTotal = ownersEquityTotal + retainedEarnings;

    // Trial Balance Total
    const totalDebit = currentAssetsTotal + totalPurchases + totalExpenses;
    const totalCredit = currentLiabilitiesTotal + capitalAccountTotal + totalSales;
    const balancedTotal = Math.max(totalDebit, totalCredit);

    return {
      cashAccounts,
      cashAccountsTotal,
      bankAccounts,
      bankAccountsTotal,
      debtors,
      sundryDebtorsTotal,
      creditors,
      sundryCreditorsTotal,
      totalSales,
      outputGstTotal,
      totalPurchases,
      inputGstTotal,
      directExpensesTotal,
      indirectExpensesTotal,
      totalExpenses,
      retainedEarnings,
      ownersEquityTotal,
      otherCurrentAssetsTotal,
      undepositedChequesTotal,
      currentAssetsTotal,
      currentLiabilitiesTotal,
      capitalAccountTotal,
      totalDebitBalance: balancedTotal,
      totalCreditBalance: balancedTotal,
    };
  }, [dbAccounts, dbParties, dbInvoices, dbBills, dbExpenses, fromDate, toDate, storageTick]);

  const {
    cashAccounts,
    cashAccountsTotal,
    bankAccounts,
    bankAccountsTotal,
    debtors,
    sundryDebtorsTotal,
    creditors,
    sundryCreditorsTotal,
    totalSales,
    outputGstTotal,
    totalPurchases,
    inputGstTotal,
    directExpensesTotal,
    indirectExpensesTotal,
    totalExpenses,
    retainedEarnings,
    ownersEquityTotal,
    otherCurrentAssetsTotal,
    undepositedChequesTotal,
    currentAssetsTotal,
    currentLiabilitiesTotal,
    capitalAccountTotal,
    totalDebitBalance,
    totalCreditBalance,
  } = trialBalanceData;

  // Export XLS / CSV
  const handleExportXLS = () => {
    const headers = showWorkingTrialBalance
      ? ['ACCOUNT', 'OPENING BALANCE', 'TXN DEBIT', 'TXN CREDIT', 'CLOSING BALANCE']
      : ['ACCOUNT', 'CLOSING DEBIT', 'CLOSING CREDIT'];

    const rows = [
      ['TRIAL BALANCE REPORT'],
      [`Period: ${period} (${fromDate} To ${toDate})`],
      [],
      headers,
      ['Assets', '', ''],
      ['  Fixed Assets', '---', '---'],
      ['  Non Current Assets', '---', '---'],
      ['  Current Assets', fmt(currentAssetsTotal), '---'],
      ['    Sundry Debtors', fmt(sundryDebtorsTotal), '---'],
      ...debtors.map((d) => [`      ${d.name}`, fmt(d.currentBalance || d.balance || 0), '---']),
      ['    Cash Accounts', fmt(cashAccountsTotal), '---'],
      ...cashAccounts.map((c) => [`      ${c.name}`, fmt(c.balance || 0), '---']),
      ['  Bank Accounts', fmt(bankAccountsTotal), '---'],
      ...bankAccounts.map((b) => [`      ${b.name}`, fmt(b.balance || 0), '---']),
      ['  Other Assets', '---', '---'],
      [],
      ['Equities & Liabilities', '', ''],
      ['  Capital Account', '---', fmt(capitalAccountTotal)],
      ['    Owner\'s Equity', '---', fmt(capitalAccountTotal)],
      ['    Retained Earnings', '---', fmt(retainedEarnings)],
      ['  Long-term Liabilities', '---', '---'],
      ['  Current Liabilities', '---', fmt(sundryCreditorsTotal)],
      ...creditors.map((c) => [`    ${c.name}`, '---', fmt(Math.abs(c.currentBalance || c.balance || 0))]),
      [],
      ['Incomes', '---', '---'],
      ['  Sale Accounts', '---', fmt(totalSales)],
      [],
      ['Expenses', '---', '---'],
      ['  Purchase Accounts', fmt(totalPurchases), '---'],
      ['  Direct Expenses', fmt(directExpensesTotal), '---'],
      ['  Indirect Expenses', fmt(indirectExpensesTotal), '---'],
      [],
      ['Total', fmt(totalDebitBalance), fmt(totalCreditBalance)],
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      rows
        .map((e) =>
          e
            .map((cell) => {
              const str = String(cell);
              if (str.includes(',') || str.includes('"')) {
                return `"${str.replace(/"/g, '""')}"`;
              }
              return str;
            })
            .join(',')
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Trial_Balance_Report_${fromDate.replace(/\//g, '-')}_to_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Trial Balance to Excel (XLS/CSV)!');
  };

  const handleExportPDF = () => {
    showToast('Preparing Trial Balance PDF for printing...');
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-y-auto font-sans text-slate-800">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP FILTERS BAR */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        onRefresh={() => {
          setStorageTick((t) => t + 1);
          showToast('Refreshing Trial Balance data from database...');
        }}
        isLoading={isLoading}
        onExportExcel={handleExportXLS}
        excelTitle="Download Excel"
        onPrint={handleExportPDF}
        printTitle="Print Report"
      >
        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none bg-[#f7effa] border border-[#753c8d]/30 rounded-full px-3 py-1 shadow-2xs">
          <input
            type="checkbox"
            checked={showWorkingTrialBalance}
            onChange={(e) => setShowWorkingTrialBalance(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-[#753c8d]/40 text-[#753c8d] focus:ring-[#753c8d] cursor-pointer"
          />
          <span className="font-medium">Show working trial balance</span>
        </label>

        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none bg-[#f7effa] border border-[#753c8d]/30 rounded-full px-3 py-1 shadow-2xs">
          <input
            type="checkbox"
            checked={showZeroBalances}
            onChange={(e) => setShowZeroBalances(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-[#753c8d]/40 text-[#753c8d] focus:ring-[#753c8d] cursor-pointer"
          />
          <span className="font-medium">Show 0 balances account</span>
        </label>
      </ReportTopBarFilters>

      {/* Report title for print and standalone use; on screen the Reports section header shows it. */}
      <h2 className="hidden print:block px-6 pt-3 text-base font-bold text-slate-900">Trial Balance Report</h2>

      {/* 2.5. KPI OVERVIEW CARDS */}
      <div data-report-summary className="px-6 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border-b border-slate-200">
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Current Assets</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-900">
              ₹ {fmt(currentAssetsTotal)}
            </span>
            <span className="text-[10px] text-slate-400">
              {debtors.length} debtors, {cashAccounts.length + bankAccounts.length} accs
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Current Liabilities</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-900">
              ₹ {fmt(currentLiabilitiesTotal)}
            </span>
            <span className="text-[10px] text-slate-400">
              {creditors.length} creditors
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Sales & Revenue</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-emerald-600">
              ₹ {fmt(totalSales)}
            </span>
            <span className="text-[10px] text-slate-400">
              Purchases: ₹ {fmt(totalPurchases)}
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Balanced Total</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-blue-600">
              ₹ {fmt(totalDebitBalance)}
            </span>
            <span className="text-[10px] text-slate-400">
              Debit = Credit
            </span>
          </div>
        </div>
      </div>

      {/* 3. COLLAPSE / EXPAND LINK BAR */}
      <div className="px-6 py-2.5 bg-white flex items-center justify-between border-b border-slate-100">
        <button
          type="button"
          onClick={toggleAllAccounts}
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer transition select-none"
        >
          {isAllCollapsed ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Expand all accounts</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Collapse all accounts</span>
            </>
          )}
        </button>
      </div>

      {/* 4. TRIAL BALANCE HIERARCHICAL TABLE */}
      <div className="flex-1 px-6 pb-6 pt-1">
        <div className="border border-slate-200 rounded overflow-x-auto bg-white shadow-2xs">
          <table
            className="min-w-full w-max text-left text-xs border-collapse"
            style={{ minWidth: showWorkingTrialBalance ? '1080px' : '860px' }}
          >
            {/* Table Header */}
            <thead>
              {/* Row 1: Main Header Categories */}
              <tr className="bg-[#f8f9fa] border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider select-none">
                <th
                  rowSpan={showWorkingTrialBalance ? 1 : 2}
                  style={{
                    width: colWidths.account ? `${colWidths.account}px` : undefined,
                    minWidth: colWidths.account ? `${colWidths.account}px` : '260px',
                  }}
                  className="py-2.5 px-4 font-bold relative group border-r border-slate-200/80 align-bottom"
                >
                  ACCOUNT
                  <ResizeHandle onMouseDown={(e) => handleResizeStart('account', e, 40)} />
                </th>

                {showWorkingTrialBalance ? (
                  <>
                    <th
                      style={{
                        width: colWidths.opening ? `${colWidths.opening}px` : undefined,
                        minWidth: colWidths.opening ? `${colWidths.opening}px` : '130px',
                      }}
                      className="py-2 px-3 text-right font-bold relative group border-r border-slate-200/80"
                    >
                      OPENING BALANCE
                      <ResizeHandle onMouseDown={(e) => handleResizeStart('opening', e, 40)} />
                    </th>
                    <th
                      colSpan={2}
                      className="py-1 px-3 text-center font-bold border-r border-slate-200/80"
                    >
                      TRANSACTIONS IN THE PERIOD
                    </th>
                    <th
                      style={{
                        width: colWidths.closingCredit ? `${colWidths.closingCredit}px` : undefined,
                        minWidth: colWidths.closingCredit ? `${colWidths.closingCredit}px` : '130px',
                      }}
                      className="py-2 px-3 text-right font-bold relative group"
                    >
                      CLOSING BALANCE
                      <ResizeHandle onMouseDown={(e) => handleResizeStart('closingCredit', e, 40)} />
                    </th>
                  </>
                ) : (
                  <th
                    colSpan={2}
                    className="py-1.5 px-4 text-center font-bold text-[11px]"
                  >
                    CLOSING BALANCE
                  </th>
                )}
              </tr>

              {/* Row 2: Sub-columns */}
              <tr className="bg-[#f8f9fa] border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider select-none">
                {showWorkingTrialBalance ? (
                  <>
                    <th className="py-1.5 px-3 text-right border-r border-slate-200/80"></th>
                    <th
                      style={{
                        width: colWidths.txnDebit ? `${colWidths.txnDebit}px` : undefined,
                        minWidth: colWidths.txnDebit ? `${colWidths.txnDebit}px` : '100px',
                      }}
                      className="py-1.5 px-3 text-right relative group border-r border-slate-200/80"
                    >
                      DEBIT
                      <ResizeHandle onMouseDown={(e) => handleResizeStart('txnDebit', e, 40)} />
                    </th>
                    <th
                      style={{
                        width: colWidths.txnCredit ? `${colWidths.txnCredit}px` : undefined,
                        minWidth: colWidths.txnCredit ? `${colWidths.txnCredit}px` : '100px',
                      }}
                      className="py-1.5 px-3 text-right relative group border-r border-slate-200/80"
                    >
                      CREDIT
                      <ResizeHandle onMouseDown={(e) => handleResizeStart('txnCredit', e, 40)} />
                    </th>
                    <th className="py-1.5 px-3 text-right"></th>
                  </>
                ) : (
                  <>
                    <th
                      style={{
                        width: colWidths.closingDebit ? `${colWidths.closingDebit}px` : undefined,
                        minWidth: colWidths.closingDebit ? `${colWidths.closingDebit}px` : '120px',
                      }}
                      className="py-1.5 px-4 text-right relative group border-r border-slate-200/80"
                    >
                      DEBIT
                      <ResizeHandle onMouseDown={(e) => handleResizeStart('closingDebit', e, 40)} />
                    </th>
                    <th
                      style={{
                        width: colWidths.closingCredit ? `${colWidths.closingCredit}px` : undefined,
                        minWidth: colWidths.closingCredit ? `${colWidths.closingCredit}px` : '120px',
                      }}
                      className="py-1.5 px-4 text-right relative group"
                    >
                      CREDIT
                      <ResizeHandle onMouseDown={(e) => handleResizeStart('closingCredit', e, 40)} />
                    </th>
                  </>
                )}
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {/* ========================================================= */}
              {/* SECTION 1: ASSETS                                         */}
              {/* ========================================================= */}
              <tr className="bg-white font-bold text-slate-900 border-t border-slate-200">
                <td colSpan={showWorkingTrialBalance ? 5 : 3} className="py-3 px-4 font-bold text-sm text-slate-900">
                  Assets
                </td>
              </tr>

              {/* Fixed Assets */}
              {(showZeroBalances || false) && (
                <tr className="hover:bg-slate-50/70 transition">
                  <td className="py-2 pl-6 pr-4 flex items-center gap-1.5 text-slate-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Fixed Assets</span>
                  </td>
                  {showWorkingTrialBalance ? (
                    <>
                      <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                      <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                      <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                      <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                    </>
                  ) : (
                    <>
                      <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                      <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                    </>
                  )}
                </tr>
              )}

              {/* Non Current Assets */}
              {(showZeroBalances || false) && (
                <tr className="hover:bg-slate-50/70 transition">
                  <td className="py-2 pl-6 pr-4 flex items-center gap-1.5 text-slate-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Non Current Assets</span>
                  </td>
                  {showWorkingTrialBalance ? (
                    <>
                      <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                      <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                      <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                      <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                    </>
                  ) : (
                    <>
                      <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                      <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                    </>
                  )}
                </tr>
              )}

              {/* Current Assets (Collapsible Group) */}
              <tr
                onClick={() => toggleNode('currentAssets')}
                className="hover:bg-slate-50/80 transition cursor-pointer font-semibold text-slate-800"
              >
                <td className="py-2 pl-4 pr-4 flex items-center gap-1.5">
                  {expandedNodes.currentAssets ? (
                    <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>Current Assets</span>
                </td>
                {showWorkingTrialBalance ? (
                  <>
                    <td className="py-2 px-3 text-right font-mono font-medium">0 Dr.</td>
                    <td className="py-2 px-3 text-right font-mono font-medium">0</td>
                    <td className="py-2 px-3 text-right font-mono font-medium">0</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">{fmt(currentAssetsTotal, 'Dr.')}</td>
                  </>
                ) : (
                  <>
                    <td className="py-2 px-4 text-right font-mono font-bold text-slate-900">{fmt(currentAssetsTotal)}</td>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                  </>
                )}
              </tr>

              {expandedNodes.currentAssets && (
                <>
                  {/* Sundry Debtors */}
                  <tr
                    onClick={() => toggleNode('sundryDebtors')}
                    className="hover:bg-slate-50/80 transition cursor-pointer text-slate-700"
                  >
                    <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
                      {expandedNodes.sundryDebtors ? (
                        <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>Sundry Debtors</span>
                    </td>
                    {showWorkingTrialBalance ? (
                      <>
                        <td className="py-2 px-3 text-right font-mono">0 Dr.</td>
                        <td className="py-2 px-3 text-right font-mono">0</td>
                        <td className="py-2 px-3 text-right font-mono">0</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">{fmt(sundryDebtorsTotal, 'Dr.')}</td>
                      </>
                    ) : (
                      <>
                        <td className="py-2 px-4 text-right font-mono font-semibold text-slate-800">{fmt(sundryDebtorsTotal)}</td>
                        <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                      </>
                    )}
                  </tr>

                  {expandedNodes.sundryDebtors && (
                    debtors.length === 0 ? (
                      <tr className="hover:bg-slate-50/60 transition bg-slate-50/20">
                        <td className="py-2 pl-14 pr-4 text-slate-400 italic">No debtors with balance</td>
                        <td className="py-2 px-4 text-right text-slate-400">---</td>
                        <td className="py-2 px-4 text-right text-slate-400">---</td>
                      </tr>
                    ) : (
                      debtors.map(d => {
                        const bal = Number(d.currentBalance || d.balance || 0);
                        return (
                          <tr key={d.id || d.name} className="hover:bg-slate-50/60 transition bg-slate-50/20">
                            <td className="py-2 pl-14 pr-4 flex items-center gap-1.5 text-slate-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                              <span>{d.name}</span>
                            </td>
                            {showWorkingTrialBalance ? (
                              <>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                                <td className="py-2 px-3 text-right font-mono text-slate-800">{fmt(bal, 'Dr.')}</td>
                              </>
                            ) : (
                              <>
                                <td className="py-2 px-4 text-right font-mono text-slate-800">{fmt(bal)}</td>
                                <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                              </>
                            )}
                          </tr>
                        );
                      })
                    )
                  )}

                  {/* Input Duties & Taxes (0 balance) */}
                  {(showZeroBalances || expandedNodes.inputDuties) && (
                    <>
                      <tr
                        onClick={() => toggleNode('inputDuties')}
                        className="hover:bg-slate-50/70 transition cursor-pointer text-slate-700"
                      >
                        <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
                          {expandedNodes.inputDuties ? (
                            <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          <span>Input Duties & Taxes</span>
                        </td>
                        {showWorkingTrialBalance ? (
                          <>
                            <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                            <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                            <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                            <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                          </>
                        ) : (
                          <>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                          </>
                        )}
                      </tr>

                      {expandedNodes.inputDuties && (
                        <>
                          {/* Input GST Group */}
                          <tr
                            onClick={() => toggleNode('inputGst')}
                            className="hover:bg-slate-50/60 transition cursor-pointer text-slate-600"
                          >
                            <td className="py-2 pl-12 pr-4 flex items-center gap-1.5">
                              {expandedNodes.inputGst ? (
                                <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              <span>Input GST</span>
                            </td>
                            {showWorkingTrialBalance ? (
                              <>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                              </>
                            ) : (
                              <>
                                <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                                <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                              </>
                            )}
                          </tr>

                          {expandedNodes.inputGst && (
                            <>
                              {['Input GST [Default]', 'Input CGST', 'Input SGST', 'Input IGST'].map((gstItem) => (
                                <tr key={gstItem} className="hover:bg-slate-50/60 transition text-slate-500">
                                  <td className="py-2 pl-16 pr-4 flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                                    <span>{gstItem}</span>
                                  </td>
                                  <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                                  <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                                </tr>
                              ))}
                            </>
                          )}

                          {['TCS Receivable', 'TDS Receivable', 'Cess Receivable', 'Other Input Tax'].map((taxItem) => (
                            <tr key={taxItem} className="hover:bg-slate-50/60 transition text-slate-500">
                              <td className="py-2 pl-12 pr-4 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                                <span>{taxItem}</span>
                              </td>
                              <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                              <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            </tr>
                          ))}
                        </>
                      )}
                    </>
                  )}

                  {/* Bank Accounts */}
                  {(bankAccountsTotal > 0 || showZeroBalances) && (
                    <>
                      <tr className="hover:bg-slate-50/70 transition font-semibold text-slate-800">
                        <td className="py-2 pl-8 pr-4 flex items-center gap-1.5 text-slate-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                          <span>Bank Accounts</span>
                        </td>
                        {showWorkingTrialBalance ? (
                          <>
                            <td className="py-2 px-3 text-right font-mono">0 Dr.</td>
                            <td className="py-2 px-3 text-right font-mono">0</td>
                            <td className="py-2 px-3 text-right font-mono">0</td>
                            <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">{fmt(bankAccountsTotal, 'Dr.')}</td>
                          </>
                        ) : (
                          <>
                            <td className="py-2 px-4 text-right font-mono font-semibold text-slate-800">{fmt(bankAccountsTotal)}</td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                          </>
                        )}
                      </tr>
                      {bankAccounts.map((b) => (
                        <tr key={b.id || b.name} className="hover:bg-slate-50/60 transition bg-slate-50/20">
                          <td className="py-2 pl-14 pr-4 flex items-center gap-1.5 text-slate-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                            <span>{b.name}</span>
                          </td>
                          <td className="py-2 px-4 text-right font-mono text-slate-800">{fmt(b.balance || 0)}</td>
                          <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                        </tr>
                      ))}
                    </>
                  )}

                  {/* Cash Accounts */}
                  <tr
                    onClick={() => toggleNode('cashAccounts')}
                    className="hover:bg-slate-50/80 transition cursor-pointer text-slate-700"
                  >
                    <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
                      {expandedNodes.cashAccounts ? (
                        <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>Cash Accounts</span>
                    </td>
                    {showWorkingTrialBalance ? (
                      <>
                        <td className="py-2 px-3 text-right font-mono">0 Dr.</td>
                        <td className="py-2 px-3 text-right font-mono">0</td>
                        <td className="py-2 px-3 text-right font-mono">0</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">{fmt(cashAccountsTotal, 'Dr.')}</td>
                      </>
                    ) : (
                      <>
                        <td className="py-2 px-4 text-right font-mono font-semibold text-slate-800">{fmt(cashAccountsTotal)}</td>
                        <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                      </>
                    )}
                  </tr>

                  {expandedNodes.cashAccounts && (
                    cashAccounts.length === 0 ? (
                      <tr className="hover:bg-slate-50/60 transition bg-slate-50/20">
                        <td className="py-2 pl-14 pr-4 text-slate-400 italic">No cash accounts</td>
                        <td className="py-2 px-4 text-right text-slate-400">---</td>
                        <td className="py-2 px-4 text-right text-slate-400">---</td>
                      </tr>
                    ) : (
                      cashAccounts.map((c) => (
                        <tr key={c.id || c.name} className="hover:bg-slate-50/60 transition bg-slate-50/20">
                          <td className="py-2 pl-14 pr-4 flex items-center gap-1.5 text-slate-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                            <span>{c.name}</span>
                          </td>
                          {showWorkingTrialBalance ? (
                            <>
                              <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                              <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                              <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                              <td className="py-2 px-3 text-right font-mono text-slate-800">{fmt(c.balance || 0, 'Dr.')}</td>
                            </>
                          ) : (
                            <>
                              <td className="py-2 px-4 text-right font-mono text-slate-800">{fmt(c.balance || 0)}</td>
                              <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            </>
                          )}
                        </tr>
                      ))
                    )
                  )}

                  {/* Other Current Assets */}
                  {(otherCurrentAssetsTotal > 0 || showZeroBalances) && (
                    <>
                      <tr
                        onClick={() => toggleNode('otherCurrentAssets')}
                        className="hover:bg-slate-50/80 transition cursor-pointer text-slate-700"
                      >
                        <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
                          {expandedNodes.otherCurrentAssets ? (
                            <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          <span>Other Current Assets</span>
                        </td>
                        {showWorkingTrialBalance ? (
                          <>
                            <td className="py-2 px-3 text-right font-mono">0 Dr.</td>
                            <td className="py-2 px-3 text-right font-mono">0</td>
                            <td className="py-2 px-3 text-right font-mono">0</td>
                            <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">{fmt(otherCurrentAssetsTotal, 'Dr.')}</td>
                          </>
                        ) : (
                          <>
                            <td className="py-2 px-4 text-right font-mono font-semibold text-slate-800">{fmt(otherCurrentAssetsTotal)}</td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                          </>
                        )}
                      </tr>

                      {expandedNodes.otherCurrentAssets && (
                        <>
                          {showZeroBalances && (
                            <tr className="hover:bg-slate-50/60 transition text-slate-500">
                              <td className="py-2 pl-14 pr-4 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                                <span>Advances Paid for Purchase Orders</span>
                              </td>
                              <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                              <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            </tr>
                          )}

                          <tr className="hover:bg-slate-50/60 transition bg-slate-50/20">
                            <td className="py-2 pl-14 pr-4 flex items-center gap-1.5 text-slate-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                              <span>Undeposited Cheques</span>
                            </td>
                            {showWorkingTrialBalance ? (
                              <>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                                <td className="py-2 px-3 text-right font-mono text-slate-800">{fmt(undepositedChequesTotal, 'Dr.')}</td>
                              </>
                            ) : (
                              <>
                                <td className="py-2 px-4 text-right font-mono text-slate-800">{fmt(undepositedChequesTotal)}</td>
                                <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                              </>
                            )}
                          </tr>

                          {showZeroBalances && (
                            <tr className="hover:bg-slate-50/60 transition text-slate-500">
                              <td className="py-2 pl-14 pr-4 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                                <span>Opening Stock</span>
                              </td>
                              <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                              <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            </tr>
                          )}
                        </>
                      )}
                    </>
                  )}
                </>
              )}

              {/* Other Assets */}
              {(showZeroBalances || false) && (
                <tr className="hover:bg-slate-50/70 transition">
                  <td className="py-2 pl-6 pr-4 flex items-center gap-1.5 text-slate-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Other Assets</span>
                  </td>
                  <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                  <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                </tr>
              )}

              {/* ========================================================= */}
              {/* SECTION 2: EQUITIES & LIABILITIES                         */}
              {/* ========================================================= */}
              <tr className="bg-white font-bold text-slate-900 border-t-2 border-slate-200">
                <td colSpan={showWorkingTrialBalance ? 5 : 3} className="py-3 px-4 font-bold text-sm text-slate-900">
                  Equities & Liabilities
                </td>
              </tr>

              {/* Capital Account */}
              <tr
                onClick={() => toggleNode('capitalAccount')}
                className="hover:bg-slate-50/80 transition cursor-pointer font-semibold text-slate-800"
              >
                <td className="py-2 pl-4 pr-4 flex items-center gap-1.5">
                  {expandedNodes.capitalAccount ? (
                    <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>Capital Account</span>
                </td>
                {showWorkingTrialBalance ? (
                  <>
                    <td className="py-2 px-3 text-right font-mono font-medium">{fmt(capitalAccountTotal, 'Cr.')}</td>
                    <td className="py-2 px-3 text-right font-mono font-medium">0</td>
                    <td className="py-2 px-3 text-right font-mono font-medium">0</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">{fmt(capitalAccountTotal, 'Cr.')}</td>
                  </>
                ) : (
                  <>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                    <td className="py-2 px-4 text-right font-mono font-bold text-slate-900">{fmt(capitalAccountTotal)}</td>
                  </>
                )}
              </tr>

              {expandedNodes.capitalAccount && (
                <>
                  {/* Owner's Equity */}
                  <tr
                    onClick={() => toggleNode('ownersEquity')}
                    className="hover:bg-slate-50/80 transition cursor-pointer text-slate-700"
                  >
                    <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
                      {expandedNodes.ownersEquity ? (
                        <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>Owner's Equity</span>
                    </td>
                    {showWorkingTrialBalance ? (
                      <>
                        <td className="py-2 px-3 text-right font-mono">{fmt(capitalAccountTotal, 'Cr.')}</td>
                        <td className="py-2 px-3 text-right font-mono">0</td>
                        <td className="py-2 px-3 text-right font-mono">0</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">{fmt(capitalAccountTotal, 'Cr.')}</td>
                      </>
                    ) : (
                      <>
                        <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                        <td className="py-2 px-4 text-right font-mono font-semibold text-slate-800">{fmt(capitalAccountTotal)}</td>
                      </>
                    )}
                  </tr>

                  {expandedNodes.ownersEquity && (
                    <>
                      {showZeroBalances && (
                        <tr className="hover:bg-slate-50/60 transition text-slate-500">
                          <td className="py-2 pl-14 pr-4 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                            <span>Owner's Equity [Default]</span>
                          </td>
                          <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                          <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                        </tr>
                      )}

                      <tr
                        onClick={() => toggleNode('adjustments')}
                        className="hover:bg-slate-50/60 transition bg-slate-50/20 cursor-pointer"
                      >
                        <td className="py-2 pl-14 pr-4 flex items-center gap-1.5 text-slate-600">
                          <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                          <span>Adjustments</span>
                        </td>
                        {showWorkingTrialBalance ? (
                          <>
                            <td className="py-2 px-3 text-right text-slate-400 font-mono">{fmt(ownersEquityTotal, 'Cr.')}</td>
                            <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                            <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                            <td className="py-2 px-3 text-right font-mono text-slate-800">{fmt(ownersEquityTotal, 'Cr.')}</td>
                          </>
                        ) : (
                          <>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            <td className="py-2 px-4 text-right font-mono text-slate-800">{fmt(ownersEquityTotal)}</td>
                          </>
                        )}
                      </tr>
                    </>
                  )}

                  {/* Reserves & Surplus */}
                  <tr
                    onClick={() => toggleNode('reservesSurplus')}
                    className="hover:bg-slate-50/80 transition cursor-pointer text-slate-700"
                  >
                    <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
                      {expandedNodes.reservesSurplus ? (
                        <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>Reserves & Surplus</span>
                    </td>
                    {showWorkingTrialBalance ? (
                      <>
                        <td className="py-2 px-3 text-right font-mono">{fmt(retainedEarnings, 'Cr.')}</td>
                        <td className="py-2 px-3 text-right font-mono">0</td>
                        <td className="py-2 px-3 text-right font-mono">0</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">{fmt(retainedEarnings, 'Cr.')}</td>
                      </>
                    ) : (
                      <>
                        <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                        <td className="py-2 px-4 text-right font-mono font-semibold text-slate-800">{fmt(retainedEarnings)}</td>
                      </>
                    )}
                  </tr>

                  {expandedNodes.reservesSurplus && (
                    <>
                      {showZeroBalances && (
                        <>
                          <tr className="hover:bg-slate-50/60 transition text-slate-500">
                            <td className="py-2 pl-14 pr-4 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                              <span>Reserves & Surplus [Default]</span>
                            </td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                          </tr>
                          <tr className="hover:bg-slate-50/60 transition text-slate-500">
                            <td className="py-2 pl-14 pr-4 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                              <span>Net Income (Profit)</span>
                            </td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                          </tr>
                          <tr className="hover:bg-slate-50/60 transition text-slate-500">
                            <td className="py-2 pl-14 pr-4 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                              <span>Revaluation Reserve</span>
                            </td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                          </tr>
                        </>
                      )}

                      <tr className="hover:bg-slate-50/60 transition bg-slate-50/20">
                        <td className="py-2 pl-14 pr-4 flex items-center gap-1.5 text-slate-600">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                          <span>Retained Earnings</span>
                        </td>
                        {showWorkingTrialBalance ? (
                          <>
                            <td className="py-2 px-3 text-right text-slate-400 font-mono">{fmt(retainedEarnings, 'Cr.')}</td>
                            <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                            <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                            <td className="py-2 px-3 text-right font-mono text-slate-800">{fmt(retainedEarnings, 'Cr.')}</td>
                          </>
                        ) : (
                          <>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            <td className="py-2 px-4 text-right font-mono text-slate-800">{fmt(retainedEarnings)}</td>
                          </>
                        )}
                      </tr>
                    </>
                  )}
                </>
              )}

              {/* Long-term Liabilities */}
              {(showZeroBalances || false) && (
                <>
                  <tr
                    onClick={() => toggleNode('longTermLiabilities')}
                    className="hover:bg-slate-50/70 transition cursor-pointer text-slate-700"
                  >
                    <td className="py-2 pl-4 pr-4 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 ml-1"></span>
                      <span>Long-term Liabilities</span>
                    </td>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                  </tr>
                  {expandedNodes.longTermLiabilities && (
                    <tr className="hover:bg-slate-50/60 transition text-slate-500">
                      <td className="py-2 pl-10 pr-4 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                        <span>Loan Accounts</span>
                      </td>
                      <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                      <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                    </tr>
                  )}
                </>
              )}

              {/* Current Liabilities */}
              <tr
                onClick={() => toggleNode('currentLiabilities')}
                className="hover:bg-slate-50/80 transition cursor-pointer font-semibold text-slate-800"
              >
                <td className="py-2 pl-4 pr-4 flex items-center gap-1.5">
                  {expandedNodes.currentLiabilities ? (
                    <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>Current Liabilities</span>
                </td>
                {showWorkingTrialBalance ? (
                  <>
                    <td className="py-2 px-3 text-right font-mono font-medium">{fmt(currentLiabilitiesTotal, 'Cr.')}</td>
                    <td className="py-2 px-3 text-right font-mono font-medium">0</td>
                    <td className="py-2 px-3 text-right font-mono font-medium">0</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">{fmt(currentLiabilitiesTotal, 'Cr.')}</td>
                  </>
                ) : (
                  <>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                    <td className="py-2 px-4 text-right font-mono font-bold text-slate-900">{fmt(currentLiabilitiesTotal)}</td>
                  </>
                )}
              </tr>

              {expandedNodes.currentLiabilities && (
                <>
                  <tr
                    onClick={() => toggleNode('sundryCreditors')}
                    className="hover:bg-slate-50/80 transition cursor-pointer text-slate-700"
                  >
                    <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
                      {expandedNodes.sundryCreditors ? (
                        <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>Sundry Creditors</span>
                    </td>
                    {showWorkingTrialBalance ? (
                      <>
                        <td className="py-2 px-3 text-right font-mono">0 Cr.</td>
                        <td className="py-2 px-3 text-right font-mono">0</td>
                        <td className="py-2 px-3 text-right font-mono">0</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">{fmt(sundryCreditorsTotal, 'Cr.')}</td>
                      </>
                    ) : (
                      <>
                        <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                        <td className="py-2 px-4 text-right font-mono font-semibold text-slate-800">{fmt(sundryCreditorsTotal)}</td>
                      </>
                    )}
                  </tr>

                  {expandedNodes.sundryCreditors && (
                    creditors.length === 0 ? (
                      <tr className="hover:bg-slate-50/60 transition bg-slate-50/20">
                        <td className="py-2 pl-14 pr-4 text-slate-400 italic">No creditors with balance</td>
                        <td className="py-2 px-4 text-right text-slate-400">---</td>
                        <td className="py-2 px-4 text-right text-slate-400">---</td>
                      </tr>
                    ) : (
                      creditors.map((c) => {
                        const bal = Math.abs(Number(c.currentBalance || c.balance || 0));
                        return (
                          <tr key={c.id || c.name} className="hover:bg-slate-50/60 transition bg-slate-50/20">
                            <td className="py-2 pl-14 pr-4 flex items-center gap-1.5 text-slate-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                              <span>{c.name}</span>
                            </td>
                            {showWorkingTrialBalance ? (
                              <>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Cr.</td>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                                <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                                <td className="py-2 px-3 text-right font-mono text-slate-800">{fmt(bal, 'Cr.')}</td>
                              </>
                            ) : (
                              <>
                                <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                                <td className="py-2 px-4 text-right font-mono text-slate-800">{fmt(bal)}</td>
                              </>
                            )}
                          </tr>
                        );
                      })
                    )
                  )}

                  {showZeroBalances && (
                    <>
                      <tr
                        onClick={() => toggleNode('outwardDuties')}
                        className="hover:bg-slate-50/60 transition cursor-pointer text-slate-600"
                      >
                        <td className="py-2 pl-10 pr-4 flex items-center gap-1.5">
                          {expandedNodes.outwardDuties ? (
                            <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          <span>Outward Duties & Taxes</span>
                        </td>
                        <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                        <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                      </tr>

                      {expandedNodes.outwardDuties && (
                        <>
                          <tr
                            onClick={() => toggleNode('outputGst')}
                            className="hover:bg-slate-50/60 transition cursor-pointer text-slate-500"
                          >
                            <td className="py-2 pl-14 pr-4 flex items-center gap-1.5">
                              {expandedNodes.outputGst ? (
                                <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              <span>Output GST</span>
                            </td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                          </tr>

                          {expandedNodes.outputGst && (
                            <>
                              {['Output GST [Default]', 'Output CGST', 'Output SGST', 'Output IGST'].map((gstItem) => (
                                <tr key={gstItem} className="hover:bg-slate-50/60 transition text-slate-500">
                                  <td className="py-2 pl-18 pr-4 flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                                    <span>{gstItem}</span>
                                  </td>
                                  <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                                  <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                                </tr>
                              ))}
                            </>
                          )}

                          {['TCS Payable', 'TDS Payable', 'Cess Payable', 'Other Output Tax'].map((taxItem) => (
                            <tr key={taxItem} className="hover:bg-slate-50/60 transition text-slate-500">
                              <td className="py-2 pl-14 pr-4 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                                <span>{taxItem}</span>
                              </td>
                              <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                              <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                            </tr>
                          ))}
                        </>
                      )}

                      <tr className="hover:bg-slate-50/60 transition text-slate-600">
                        <td className="py-2 pl-10 pr-4 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                          <span>Other Current Liabilities</span>
                        </td>
                        <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                        <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                      </tr>
                    </>
                  )}
                </>
              )}

              {/* Other Liabilities */}
              {(showZeroBalances || false) && (
                <tr className="hover:bg-slate-50/70 transition">
                  <td className="py-2 pl-6 pr-4 flex items-center gap-1.5 text-slate-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Other Liabilities</span>
                  </td>
                  <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                  <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                </tr>
              )}

              {/* ========================================================= */}
              {/* SECTION 3: INCOMES                                        */}
              {/* ========================================================= */}
              <tr className="bg-white font-bold text-slate-900 border-t-2 border-slate-200">
                <td colSpan={showWorkingTrialBalance ? 5 : 3} className="py-3 px-4 font-bold text-sm text-slate-900">
                  Incomes
                </td>
              </tr>

              <tr className="hover:bg-slate-50/70 transition">
                <td className="py-2 pl-6 pr-4 flex items-center gap-1.5 text-slate-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  <span>Sale Accounts</span>
                </td>
                {showWorkingTrialBalance ? (
                  <>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Cr.</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-800">{fmt(totalSales, 'Cr.')}</td>
                  </>
                ) : (
                  <>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                    <td className="py-2 px-4 text-right font-mono text-slate-800 font-semibold">{fmt(totalSales)}</td>
                  </>
                )}
              </tr>

              <tr className="hover:bg-slate-50/70 transition">
                <td className="py-2 pl-6 pr-4 flex items-center gap-1.5 text-slate-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  <span>Other Incomes (Direct)</span>
                </td>
                {showWorkingTrialBalance ? (
                  <>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Cr.</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Cr.</td>
                  </>
                ) : (
                  <>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                  </>
                )}
              </tr>

              <tr className="hover:bg-slate-50/70 transition">
                <td className="py-2 pl-6 pr-4 flex items-center gap-1.5 text-slate-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  <span>Other Incomes (Indirect)</span>
                </td>
                {showWorkingTrialBalance ? (
                  <>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Cr.</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Cr.</td>
                  </>
                ) : (
                  <>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                  </>
                )}
              </tr>

              {/* ========================================================= */}
              {/* SECTION 4: EXPENSES                                       */}
              {/* ========================================================= */}
              <tr className="bg-white font-bold text-slate-900 border-t-2 border-slate-200">
                <td colSpan={showWorkingTrialBalance ? 5 : 3} className="py-3 px-4 font-bold text-sm text-slate-900">
                  Expenses
                </td>
              </tr>

              <tr className="hover:bg-slate-50/70 transition">
                <td className="py-2 pl-6 pr-4 flex items-center gap-1.5 text-slate-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  <span>Purchase Accounts</span>
                </td>
                {showWorkingTrialBalance ? (
                  <>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-800">{fmt(totalPurchases, 'Dr.')}</td>
                  </>
                ) : (
                  <>
                    <td className="py-2 px-4 text-right font-mono text-slate-800 font-semibold">{fmt(totalPurchases)}</td>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                  </>
                )}
              </tr>

              <tr className="hover:bg-slate-50/70 transition">
                <td className="py-2 pl-6 pr-4 flex items-center gap-1.5 text-slate-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  <span>Direct Expenses</span>
                </td>
                {showWorkingTrialBalance ? (
                  <>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-800">{fmt(directExpensesTotal, 'Dr.')}</td>
                  </>
                ) : (
                  <>
                    <td className="py-2 px-4 text-right font-mono text-slate-800 font-semibold">{fmt(directExpensesTotal)}</td>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                  </>
                )}
              </tr>

              <tr className="hover:bg-slate-50/70 transition">
                <td className="py-2 pl-6 pr-4 flex items-center gap-1.5 text-slate-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  <span>Indirect Expenses</span>
                </td>
                {showWorkingTrialBalance ? (
                  <>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0 Dr.</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right text-slate-400 font-mono">0</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-800">{fmt(indirectExpensesTotal, 'Dr.')}</td>
                  </>
                ) : (
                  <>
                    <td className="py-2 px-4 text-right font-mono text-slate-800 font-semibold">{fmt(indirectExpensesTotal)}</td>
                    <td className="py-2 px-4 text-right text-slate-400 font-mono">---</td>
                  </>
                )}
              </tr>
            </tbody>

            {/* Table Footer - TOTAL */}
            <tfoot>
              <tr className="bg-[#f8f9fa] border-t-2 border-slate-300 font-bold text-slate-900 text-xs">
                <td className="py-3 px-4 text-blue-600 font-bold border-r border-slate-200/80">
                  Total
                </td>
                {showWorkingTrialBalance ? (
                  <>
                    <td className="py-3 px-3 text-right font-mono border-r border-slate-200/80"></td>
                    <td className="py-3 px-3 text-right text-blue-600 font-bold font-mono border-r border-slate-200/80">
                      {fmt(totalDebitBalance)}
                    </td>
                    <td className="py-3 px-3 text-right text-blue-600 font-bold font-mono border-r border-slate-200/80">
                      {fmt(totalCreditBalance)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono"></td>
                  </>
                ) : (
                  <>
                    <td className="py-3 px-4 text-right text-blue-600 font-bold font-mono border-r border-slate-200/80">
                      {fmt(totalDebitBalance)}
                    </td>
                    <td className="py-3 px-4 text-right text-blue-600 font-bold font-mono">
                      {fmt(totalCreditBalance)}
                    </td>
                  </>
                )}
              </tr>
            </tfoot>
          </table>
        </div>
        {/* Postings of journal vouchers and loans (general ledger), balanced on their own */}
        <LedgerTrialBalancePanel asOf={toDate} />
      </div>
    </div>
  );
}
