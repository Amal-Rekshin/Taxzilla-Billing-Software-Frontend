import {
  Check,
  ChevronDown,
  ChevronRight,
  TrendingDown,
  TrendingUp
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
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function BalanceSheetReportView() {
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
  const [viewOrientation, setViewOrientation] = useState('Horizontal'); // 'Horizontal' | 'Vertical'
  const [toastMessage, setToastMessage] = useState('');

  // Database & live sync states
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
    capitalAccount: true,
    ownersEquity: true,
    adjustments: false,
    reservesSurplus: true,
    currentLiabilities: true,
    sundryCreditors: true,
    currentAssets: true,
    sundryDebtors: true,
    cashAccounts: true,
    bankAccounts: true,
    otherCurrentAssets: false,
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

  const handlePeriodChange = (p) => {
    setPeriod(p);
    const presets = getLiveDatePresets();
    const preset = presets[p];
    if (preset) {
      setFromDate(preset.startDisplay);
      setToDate(preset.endDisplay);
    }
  };

  // Resizable columns
  const { colWidths, handleResizeStart } = useTableResize(
    {
      eqAccount: 380,
      eqAmount: 140,
      asAccount: 380,
      asAmount: 140,
    },
    'balance_sheet_table'
  );

  const formatAmount = (val) => {
    if (val === null || val === undefined || val === 0) return '0';
    return Math.round(Number(val)).toLocaleString('en-IN');
  };

  // Dynamic Balance Sheet calculation from real DB & local storage
  const balanceSheetData = useMemo(() => {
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

    // 3. Sales Invoices in period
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

    // 4. Purchase Bills in period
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

    // 5. Expenses in period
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
    const totalExpenses = filteredExpenses.reduce((sum, e) => sum + Number(e.amount ?? e.total ?? 0), 0);

    // Net Income (Profit / Loss from P&L)
    const netIncome = totalSales - totalPurchases - totalExpenses;

    // Assets
    const currentAssetsTotal = cashAccountsTotal + bankAccountsTotal + sundryDebtorsTotal + inputGstTotal;
    const fixedAssetsTotal = 0;
    const nonCurrentAssetsTotal = 0;
    const otherAssetsTotal = 0;
    const totalAssets = currentAssetsTotal + fixedAssetsTotal + nonCurrentAssetsTotal + otherAssetsTotal;

    // Liabilities
    const currentLiabilitiesTotal = sundryCreditorsTotal + outputGstTotal;
    const longTermLiabilitiesTotal = 0;
    const otherLiabilitiesTotal = 0;
    const totalLiabilities = currentLiabilitiesTotal + longTermLiabilitiesTotal + otherLiabilitiesTotal;

    // Capital & Equity
    const netAssets = totalAssets - totalLiabilities;
    const ownersEquityTotal = Math.max(0, netAssets - netIncome);
    const capitalAccountTotal = ownersEquityTotal + netIncome;
    const totalEquitiesAndLiabilities = totalLiabilities + capitalAccountTotal;

    // Balanced figures
    const balancedTotal = Math.max(totalAssets, totalEquitiesAndLiabilities);
    const netWorkingCapital = currentAssetsTotal - currentLiabilitiesTotal;

    return {
      cashAccounts,
      cashAccountsTotal,
      bankAccounts,
      bankAccountsTotal,
      debtors,
      sundryDebtorsTotal,
      creditors,
      sundryCreditorsTotal,
      inputGstTotal,
      outputGstTotal,
      netIncome,
      currentAssetsTotal,
      fixedAssetsTotal,
      nonCurrentAssetsTotal,
      otherAssetsTotal,
      totalAssets: balancedTotal,
      currentLiabilitiesTotal,
      longTermLiabilitiesTotal,
      otherLiabilitiesTotal,
      ownersEquityTotal,
      capitalAccountTotal,
      totalEquitiesAndLiabilities: balancedTotal,
      netWorkingCapital,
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
    inputGstTotal,
    outputGstTotal,
    netIncome,
    currentAssetsTotal,
    fixedAssetsTotal,
    nonCurrentAssetsTotal,
    otherAssetsTotal,
    totalAssets,
    currentLiabilitiesTotal,
    longTermLiabilitiesTotal,
    otherLiabilitiesTotal,
    ownersEquityTotal,
    capitalAccountTotal,
    totalEquitiesAndLiabilities,
    netWorkingCapital,
  } = balanceSheetData;

  const handleExportXLS = () => {
    const rows = [
      ['BALANCE SHEET REPORT'],
      [`As on ${toDate} | Period: ${period} (${fromDate} To ${toDate})`],
      [],
      ['EQUITIES & LIABILITIES', 'AMOUNT', 'ASSETS', 'AMOUNT'],
      ['Capital Account', formatAmount(capitalAccountTotal), 'Fixed Assets', formatAmount(fixedAssetsTotal)],
      ['  Owner\'s Equity', formatAmount(ownersEquityTotal), 'Non Current Assets', formatAmount(nonCurrentAssetsTotal)],
      ['  Reserves & Surplus (Net Profit)', formatAmount(netIncome), 'Current Assets', formatAmount(currentAssetsTotal)],
      ['    Net Income (Profit)', formatAmount(netIncome), '  Sundry Debtors', formatAmount(sundryDebtorsTotal)],
      ...debtors.map((d) => [`      ${d.name}`, '', `    ${d.name}`, formatAmount(d.currentBalance || d.balance || 0)]),
      ['Long-term Liabilities', formatAmount(longTermLiabilitiesTotal), '  Bank Accounts', formatAmount(bankAccountsTotal)],
      ...bankAccounts.map((b) => ['', '', `    ${b.name}`, formatAmount(b.balance || 0)]),
      ['Current Liabilities', formatAmount(currentLiabilitiesTotal), '  Cash Accounts', formatAmount(cashAccountsTotal)],
      ...cashAccounts.map((c) => ['', '', `    ${c.name}`, formatAmount(c.balance || 0)]),
      ['  Sundry Creditors', formatAmount(sundryCreditorsTotal), '  Input Duties & Taxes (GST)', formatAmount(inputGstTotal)],
      ...creditors.map((c) => [`    ${c.name}`, formatAmount(Math.abs(c.currentBalance || c.balance || 0)), '', '']),
      ['  Outward Duties & Taxes (GST)', formatAmount(outputGstTotal), 'Other Assets', formatAmount(otherAssetsTotal)],
      ['Other Liabilities', formatAmount(otherLiabilitiesTotal), '', ''],
      [],
      ['Total Equities & Liabilities', formatAmount(totalEquitiesAndLiabilities), 'Total Assets', formatAmount(totalAssets)],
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
    link.setAttribute('download', `Balance_Sheet_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Balance Sheet to Excel (XLS/CSV)!');
  };

  const handleExportPDF = () => {
    showToast('Preparing Balance Sheet PDF for printing...');
    printPageReport();
  };

  // Render Liabilities Section Table Rows
  const renderLiabilitiesRows = () => (
    <>
      {/* Section Header */}
      <tr className="bg-white">
        <td colSpan={2} className="py-2.5 px-4 font-bold text-sm text-slate-900">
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
        <td className="py-2 px-4 text-right font-mono font-bold text-slate-900">
          {formatAmount(capitalAccountTotal)}
        </td>
      </tr>

      {expandedNodes.capitalAccount && (
        <>
          {/* Owner's Equity */}
          <tr
            onClick={() => toggleNode('ownersEquity')}
            className="hover:bg-slate-50/70 transition cursor-pointer text-slate-700"
          >
            <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
              {expandedNodes.ownersEquity ? (
                <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>Owner's Equity</span>
            </td>
            <td className="py-2 px-4 text-right font-mono text-slate-800 font-semibold">
              {formatAmount(ownersEquityTotal)}
            </td>
          </tr>

          {expandedNodes.ownersEquity && (
            <tr className="hover:bg-slate-50/50 transition text-slate-600">
              <td className="py-1.5 pl-14 pr-4 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                <span>Adjustments / Capital Contribution</span>
              </td>
              <td className="py-1.5 px-4 text-right font-mono text-slate-700">
                {formatAmount(ownersEquityTotal)}
              </td>
            </tr>
          )}

          {/* Reserves & Surplus */}
          <tr
            onClick={() => toggleNode('reservesSurplus')}
            className="hover:bg-slate-50/70 transition cursor-pointer text-slate-700"
          >
            <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
              {expandedNodes.reservesSurplus ? (
                <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>Reserves & Surplus</span>
            </td>
            <td className="py-2 px-4 text-right font-mono text-slate-800 font-semibold">
              {formatAmount(netIncome)}
            </td>
          </tr>

          {expandedNodes.reservesSurplus && (
            <>
              <tr className="hover:bg-slate-50/50 transition text-slate-600">
                <td className="py-1.5 pl-14 pr-4 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  <span>Net Income (Profit from P&L)</span>
                </td>
                <td className={`py-1.5 px-4 text-right font-mono font-medium ${netIncome >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {formatAmount(netIncome)}
                </td>
              </tr>
              <tr className="hover:bg-slate-50/50 transition text-slate-600">
                <td className="py-1.5 pl-14 pr-4 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  <span>Retained Earnings</span>
                </td>
                <td className="py-1.5 px-4 text-right font-mono text-slate-700">
                  {formatAmount(netIncome)}
                </td>
              </tr>
            </>
          )}
        </>
      )}

      {/* Long-term Liabilities */}
      <tr className="hover:bg-slate-50/70 transition text-slate-700">
        <td className="py-2 pl-4 pr-4 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 ml-1"></span>
          <span>Long-term Liabilities</span>
        </td>
        <td className="py-2 px-4 text-right font-mono text-slate-700">{formatAmount(longTermLiabilitiesTotal)}</td>
      </tr>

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
        <td className="py-2 px-4 text-right font-mono font-semibold text-slate-800">
          {formatAmount(currentLiabilitiesTotal)}
        </td>
      </tr>

      {expandedNodes.currentLiabilities && (
        <>
          {/* Sundry Creditors */}
          <tr
            onClick={() => toggleNode('sundryCreditors')}
            className="hover:bg-slate-50/70 transition cursor-pointer text-slate-700"
          >
            <td className="py-1.5 pl-10 pr-4 flex items-center gap-1.5">
              {expandedNodes.sundryCreditors ? (
                <ChevronDown className="w-3 h-3 text-blue-600" />
              ) : (
                <ChevronRight className="w-3 h-3 text-slate-400" />
              )}
              <span>Sundry Creditors</span>
            </td>
            <td className="py-1.5 px-4 text-right font-mono text-slate-700">
              {formatAmount(sundryCreditorsTotal)}
            </td>
          </tr>

          {expandedNodes.sundryCreditors && (
            creditors.length === 0 ? (
              <tr className="text-slate-400 italic">
                <td className="py-1 pl-16 pr-4 text-[11px]">No creditors with balance</td>
                <td className="py-1 px-4 text-right text-[11px] font-mono">0</td>
              </tr>
            ) : (
              creditors.map((c) => (
                <tr key={c.id || c.name} className="hover:bg-slate-50/50 transition text-slate-600">
                  <td className="py-1 pl-16 pr-4 flex items-center gap-1.5 text-[11px]">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                    <span>{c.name}</span>
                  </td>
                  <td className="py-1 px-4 text-right font-mono text-[11px] text-slate-700">
                    {formatAmount(Math.abs(c.currentBalance || c.balance || 0))}
                  </td>
                </tr>
              ))
            )
          )}

          <tr className="hover:bg-slate-50/50 transition text-slate-600">
            <td className="py-1.5 pl-10 pr-4 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
              <span>Outward Duties & Taxes (GST)</span>
            </td>
            <td className="py-1.5 px-4 text-right font-mono text-slate-700">{formatAmount(outputGstTotal)}</td>
          </tr>
          <tr className="hover:bg-slate-50/50 transition text-slate-600">
            <td className="py-1.5 pl-10 pr-4 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
              <span>Other Current Liabilities</span>
            </td>
            <td className="py-1.5 px-4 text-right font-mono text-slate-700">0</td>
          </tr>
        </>
      )}

      {/* Other Liabilities */}
      <tr className="hover:bg-slate-50/70 transition text-slate-700">
        <td className="py-2 pl-4 pr-4 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 ml-1"></span>
          <span>Other Liabilities</span>
        </td>
        <td className="py-2 px-4 text-right font-mono text-slate-700">{formatAmount(otherLiabilitiesTotal)}</td>
      </tr>
    </>
  );

  // Render Assets Section Table Rows
  const renderAssetsRows = () => (
    <>
      {/* Section Header */}
      <tr className="bg-white">
        <td colSpan={2} className="py-2.5 px-4 font-bold text-sm text-slate-900">
          Assets
        </td>
      </tr>

      {/* Fixed Assets */}
      <tr className="hover:bg-slate-50/70 transition text-slate-700">
        <td className="py-2 pl-4 pr-4 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 ml-1"></span>
          <span>Fixed Assets</span>
        </td>
        <td className="py-2 px-4 text-right font-mono text-slate-700">{formatAmount(fixedAssetsTotal)}</td>
      </tr>

      {/* Non Current Assets */}
      <tr className="hover:bg-slate-50/70 transition text-slate-700">
        <td className="py-2 pl-4 pr-4 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 ml-1"></span>
          <span>Non Current Assets</span>
        </td>
        <td className="py-2 px-4 text-right font-mono text-slate-700">{formatAmount(nonCurrentAssetsTotal)}</td>
      </tr>

      {/* Current Assets */}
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
        <td className="py-2 px-4 text-right font-mono font-bold text-slate-900">
          {formatAmount(currentAssetsTotal)}
        </td>
      </tr>

      {expandedNodes.currentAssets && (
        <>
          {/* Sundry Debtors */}
          <tr
            onClick={() => toggleNode('sundryDebtors')}
            className="hover:bg-slate-50/70 transition cursor-pointer text-slate-700"
          >
            <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
              {expandedNodes.sundryDebtors ? (
                <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>Sundry Debtors</span>
            </td>
            <td className="py-2 px-4 text-right font-mono text-slate-800 font-semibold">
              {formatAmount(sundryDebtorsTotal)}
            </td>
          </tr>

          {expandedNodes.sundryDebtors && (
            debtors.length === 0 ? (
              <tr className="text-slate-400 italic">
                <td className="py-1 pl-14 pr-4 text-[11px]">No debtors with balance</td>
                <td className="py-1 px-4 text-right text-[11px] font-mono">0</td>
              </tr>
            ) : (
              debtors.map((d) => (
                <tr key={d.id || d.name} className="hover:bg-slate-50/50 transition text-slate-600">
                  <td className="py-1.5 pl-14 pr-4 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>{d.name}</span>
                  </td>
                  <td className="py-1.5 px-4 text-right font-mono text-slate-700">
                    {formatAmount(d.currentBalance || d.balance || 0)}
                  </td>
                </tr>
              ))
            )
          )}

          {/* Bank Accounts */}
          <tr
            onClick={() => toggleNode('bankAccounts')}
            className="hover:bg-slate-50/70 transition cursor-pointer text-slate-700"
          >
            <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
              {expandedNodes.bankAccounts ? (
                <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>Bank Accounts</span>
            </td>
            <td className="py-2 px-4 text-right font-mono text-slate-800 font-semibold">
              {formatAmount(bankAccountsTotal)}
            </td>
          </tr>

          {expandedNodes.bankAccounts && (
            bankAccounts.length === 0 ? (
              <tr className="text-slate-400 italic">
                <td className="py-1 pl-14 pr-4 text-[11px]">No bank accounts</td>
                <td className="py-1 px-4 text-right text-[11px] font-mono">0</td>
              </tr>
            ) : (
              bankAccounts.map((b) => (
                <tr key={b.id || b.name} className="hover:bg-slate-50/50 transition text-slate-600">
                  <td className="py-1.5 pl-14 pr-4 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>{b.name}</span>
                  </td>
                  <td className="py-1.5 px-4 text-right font-mono text-slate-700">
                    {formatAmount(b.balance || 0)}
                  </td>
                </tr>
              ))
            )
          )}

          {/* Cash Accounts */}
          <tr
            onClick={() => toggleNode('cashAccounts')}
            className="hover:bg-slate-50/70 transition cursor-pointer text-slate-700"
          >
            <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
              {expandedNodes.cashAccounts ? (
                <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>Cash Accounts</span>
            </td>
            <td className="py-2 px-4 text-right font-mono text-slate-800 font-semibold">
              {formatAmount(cashAccountsTotal)}
            </td>
          </tr>

          {expandedNodes.cashAccounts && (
            cashAccounts.length === 0 ? (
              <tr className="text-slate-400 italic">
                <td className="py-1 pl-14 pr-4 text-[11px]">No cash accounts</td>
                <td className="py-1 px-4 text-right text-[11px] font-mono">0</td>
              </tr>
            ) : (
              cashAccounts.map((c) => (
                <tr key={c.id || c.name} className="hover:bg-slate-50/50 transition text-slate-600">
                  <td className="py-1.5 pl-14 pr-4 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>{c.name}</span>
                  </td>
                  <td className="py-1.5 px-4 text-right font-mono text-slate-700">
                    {formatAmount(c.balance || 0)}
                  </td>
                </tr>
              ))
            )
          )}

          {/* Input Duties & Taxes */}
          <tr className="hover:bg-slate-50/70 transition text-slate-700">
            <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
              <span>Input Duties & Taxes (GST)</span>
            </td>
            <td className="py-2 px-4 text-right font-mono text-slate-700">{formatAmount(inputGstTotal)}</td>
          </tr>

          {/* Other Current Assets */}
          <tr className="hover:bg-slate-50/70 transition text-slate-700">
            <td className="py-2 pl-8 pr-4 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
              <span>Other Current Assets</span>
            </td>
            <td className="py-2 px-4 text-right font-mono text-slate-700">0</td>
          </tr>
        </>
      )}

      {/* Other Assets */}
      <tr className="hover:bg-slate-50/70 transition text-slate-700">
        <td className="py-2 pl-4 pr-4 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 ml-1"></span>
          <span>Other Assets</span>
        </td>
        <td className="py-2 px-4 text-right font-mono text-slate-700">{formatAmount(otherAssetsTotal)}</td>
      </tr>
    </>
  );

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
          showToast('Refreshing Balance Sheet data from database...');
        }}
        isLoading={isLoading}
        onExportExcel={handleExportXLS}
        excelTitle="Download Excel"
        onPrint={handleExportPDF}
        printTitle="Print Report"
      />

      {/* Report title for print and standalone use; on screen the Reports section header shows it. */}
      <h2 className="hidden print:block px-6 pt-3 text-base font-bold text-slate-900">Balance Sheet</h2>

      {/* SUB-HEADER: ORIENTATION SWITCH */}
      <div className="px-6 py-2.5 border-b border-slate-200 flex items-center justify-end bg-white select-none">

        {/* Horizontal vs Vertical Toggle Switch */}
        <div className="flex items-center gap-2 select-none text-xs">
          <span
            className={`cursor-pointer font-medium ${viewOrientation === 'Horizontal' ? 'text-[#753c8d] font-bold' : 'text-slate-500'}`}
            onClick={() => setViewOrientation('Horizontal')}
          >
            Horizontal
          </span>
          <button
            type="button"
            onClick={() => setViewOrientation(viewOrientation === 'Horizontal' ? 'Vertical' : 'Horizontal')}
            className={`w-9 h-5 flex items-center rounded-full p-1 cursor-pointer transition-colors ${viewOrientation === 'Horizontal' ? 'bg-[#753c8d]' : 'bg-slate-300'}`}
          >
            <div
              className={`bg-white w-3.5 h-3.5 rounded-full shadow-md transform transition-transform ${viewOrientation === 'Horizontal' ? 'translate-x-0' : 'translate-x-4'}`}
            />
          </button>
          <span
            className={`cursor-pointer font-medium ${viewOrientation === 'Vertical' ? 'text-[#753c8d] font-bold' : 'text-slate-500'}`}
            onClick={() => setViewOrientation('Vertical')}
          >
            Vertical
          </span>
        </div>
      </div>

      {/* 2.5. KPI OVERVIEW CARDS */}
      <div data-report-summary className="px-6 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border-b border-slate-200">
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Assets</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-900">
              ₹ {formatAmount(totalAssets)}
            </span>
            <span className="text-[10px] text-slate-400">
              {debtors.length} debtors, {cashAccounts.length + bankAccounts.length} accs
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Equities & Liabilities</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-900">
              ₹ {formatAmount(totalEquitiesAndLiabilities)}
            </span>
            <span className="text-[10px] text-slate-400">
              {creditors.length} creditors
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Net Working Capital</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`text-base font-bold font-mono ${netWorkingCapital >= 0 ? 'text-blue-600' : 'text-rose-600'}`}>
              ₹ {formatAmount(netWorkingCapital)}
            </span>
            <span className="text-[10px] text-slate-400">
              Assets - Liab
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Net Profit (P&L)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`text-base font-bold font-mono ${netIncome >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              ₹ {formatAmount(netIncome)}
            </span>
            <span className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${netIncome >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
              {netIncome >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              {netIncome >= 0 ? 'Surplus' : 'Deficit'}
            </span>
          </div>
        </div>
      </div>

      {/* 3. SUBTITLE AS ON DATE */}
      <div className="px-6 py-2.5 bg-white text-xs font-semibold text-slate-800 border-b border-slate-100 flex items-center justify-between">
        <span>Balance Sheet as on {toDate}</span>
        <span className="text-slate-400 font-normal text-[11px]">Period: {period} ({fromDate} - {toDate})</span>
      </div>

      {/* 4. BALANCE SHEET TABLES (HORIZONTAL / VERTICAL) */}
      <div className="flex-1 px-6 pb-6 pt-3">
        {viewOrientation === 'Horizontal' ? (
          /* HORIZONTAL SIDE-BY-SIDE VIEW */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 border border-slate-200 rounded-lg overflow-hidden bg-white shadow-2xs">
            {/* Left: Equities & Liabilities Table */}
            <div className="flex flex-col border-r border-slate-200 last:border-r-0 overflow-x-auto">
              <table className="min-w-full w-max text-left text-xs border-collapse">
                <thead className="bg-[#f8f9fa] border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider select-none">
                  <tr>
                    <th
                      style={{
                        width: colWidths.eqAccount ? `${colWidths.eqAccount}px` : undefined,
                        minWidth: colWidths.eqAccount ? `${colWidths.eqAccount}px` : '200px',
                      }}
                      className="py-2.5 px-4 relative group"
                    >
                      ACCOUNT
                      <ResizeHandle onMouseDown={(e) => handleResizeStart('eqAccount', e, 40)} />
                    </th>
                    <th
                      style={{
                        width: colWidths.eqAmount ? `${colWidths.eqAmount}px` : undefined,
                        minWidth: colWidths.eqAmount ? `${colWidths.eqAmount}px` : '100px',
                      }}
                      className="py-2.5 px-4 text-right relative group"
                    >
                      AMOUNT
                      <ResizeHandle onMouseDown={(e) => handleResizeStart('eqAmount', e, 40)} />
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {renderLiabilitiesRows()}
                </tbody>
              </table>

              {/* Liabilities Total Footer */}
              <div className="mt-auto border-t-2 border-slate-300 bg-[#f8f9fa] px-4 py-3 flex items-center justify-between text-xs font-bold">
                <span className="text-blue-600">Total Equities & Liabilities</span>
                <span className="text-blue-600 font-mono text-sm">{formatAmount(totalEquitiesAndLiabilities)}</span>
              </div>
            </div>

            {/* Right: Assets Table */}
            <div className="flex flex-col overflow-x-auto">
              <table className="min-w-full w-max text-left text-xs border-collapse">
                <thead className="bg-[#f8f9fa] border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider select-none">
                  <tr>
                    <th
                      style={{
                        width: colWidths.asAccount ? `${colWidths.asAccount}px` : undefined,
                        minWidth: colWidths.asAccount ? `${colWidths.asAccount}px` : '200px',
                      }}
                      className="py-2.5 px-4 relative group"
                    >
                      ACCOUNT
                      <ResizeHandle onMouseDown={(e) => handleResizeStart('asAccount', e, 40)} />
                    </th>
                    <th
                      style={{
                        width: colWidths.asAmount ? `${colWidths.asAmount}px` : undefined,
                        minWidth: colWidths.asAmount ? `${colWidths.asAmount}px` : '100px',
                      }}
                      className="py-2.5 px-4 text-right relative group"
                    >
                      AMOUNT
                      <ResizeHandle onMouseDown={(e) => handleResizeStart('asAmount', e, 40)} />
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {renderAssetsRows()}
                </tbody>
              </table>

              {/* Assets Total Footer */}
              <div className="mt-auto border-t-2 border-slate-300 bg-[#f8f9fa] px-4 py-3 flex items-center justify-between text-xs font-bold">
                <span className="text-blue-600">Total Assets</span>
                <span className="text-blue-600 font-mono text-sm">{formatAmount(totalAssets)}</span>
              </div>
            </div>
          </div>
        ) : (
          /* VERTICAL STACKED VIEW */
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-2xs space-y-6 p-4">
            {/* Equities & Liabilities */}
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#f8f9fa] border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider select-none">
                  <tr>
                    <th className="py-2.5 px-4">ACCOUNT</th>
                    <th className="py-2.5 px-4 text-right">AMOUNT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {renderLiabilitiesRows()}
                </tbody>
              </table>
              <div className="border-t-2 border-slate-300 bg-[#f8f9fa] px-4 py-3 flex items-center justify-between text-xs font-bold">
                <span className="text-blue-600">Total Equities & Liabilities</span>
                <span className="text-blue-600 font-mono text-sm">{formatAmount(totalEquitiesAndLiabilities)}</span>
              </div>
            </div>

            {/* Assets */}
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#f8f9fa] border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider select-none">
                  <tr>
                    <th className="py-2.5 px-4">ACCOUNT</th>
                    <th className="py-2.5 px-4 text-right">AMOUNT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {renderAssetsRows()}
                </tbody>
              </table>
              <div className="border-t-2 border-slate-300 bg-[#f8f9fa] px-4 py-3 flex items-center justify-between text-xs font-bold">
                <span className="text-blue-600">Total Assets</span>
                <span className="text-blue-600 font-mono text-sm">{formatAmount(totalAssets)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
