import {
  ChevronDown,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  Info,
  Lock,
  MoreVertical,
  Plus,
  Search,
  X,
  ListTree
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import accountsStorage from '../../../utils/accountsStorage';
import journalStorage, { ACCOUNT_NUMBERS_MAP } from '../../../utils/journalStorage';
import partiesStorage from '../../../utils/partiesStorage';
import salesStorage from '../../../utils/salesStorage';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

const GROUP_SHORTCUTS = {
  'other-income': { main: 'Incomes', sub: '' },
};

const DEFAULT_COA_CODES = {
  'Fixed Assets': '1500-000',
  'Non Current Assets': '1600-000',
  'Current Assets': '1000-000',
  'Other Assets': '1900-000',
  'Input Duties & Taxes': '2200-000',
  'Input GST [Default]': '2210-001',
  'Cess Receivable': '1330-000',
  'Other Input Tax': '1340-000',
  'Bank Accounts': '1030-000',
  'Cash Accounts': '1010-000',
  'Other Current Assets': '1400-000',
  'Advances Paid for Purchase Orders': '1410-000',
  'Capital Account': '3000-000',
  "Owner's Equity": '3010-000',
  'Reserves & Surplus': '3025-000',
  'Reserves & Surplus [Default]': '3025-001',
  'Net Income (Profit)': '3040-000',
  'Revaluation Reserve': '3050-000',
  'Long-term Liabilities': '2000-000',
  'Loan Accounts': '2050-000',
  'Current Liabilities': '2100-000',
  'Outward Duties & Taxes': '2245-000',
  'Output GST [Default]': '2250-001',
  'TCS Payable': '2320-000',
  'Cess Payable': '2330-000',
  'Other Output Tax': '2340-000',
  'Other Current Liabilities': '2400-000',
  'Advances Received for Sale Order': '2410-000',
  'Unwithdrawn Cheques': '2420-000',
  'Other Liabilities': '2900-000',
  'Sale Accounts': '4000-000',
  'Sale (Revenue) Account': '4010-000',
  'Additional Charges on Sale': '4015-000',
  'Other Incomes (Direct)': '4030-000',
  'Payment-out Discount': '4030-000',
  'Other Direct Incomes': '4035-000',
  'Other Incomes (Indirect)': '4040-000',
  'Profit on Sale of Assets': '4045-000',
  'Appreciation on Assets': '4050-000',
  'Purchase Accounts': '5000-000',
  Purchase: '5010-000',
  'Additional Charges on Purchase': '5015-000',
  'Direct Expenses': '5100-000',
  'Payment-in Discount': '5110-000',
  'Manufacturing Expense': '5120-000',
  Petrol: '5130-000',
  'Indirect Expenses': '6000-000',
  'Depreciation on Assets': '6060-000',
  'Expenses on Purchase of Assets': '6065-000',
  'Charges on Loan': '6090-000',
  'Processing Fee for Loans': '6095-000',
  'Loyalty Redeemed': '6100-000',
  Rent: '6010-000',
  Salary: '6020-000',
  Tea: '6110-000',
  Transport: '6120-000',
};

function resolveAccountCode(item) {
  if (item.code) return item.code;
  return ACCOUNT_NUMBERS_MAP[item.name] || DEFAULT_COA_CODES[item.name] || '';
}

export default function ChartOfAccountsView({ onNavigateToCreateSale }) {
  const navigate = useNavigate();
  const [globalSearch, setGlobalSearch] = useState('');
  const [accountSearch, setAccountSearch] = useState('');
  const [showInfoNote, setShowInfoNote] = useState(false);
  const [openMenuName, setOpenMenuName] = useState(null);
  const menuContainerRef = useRef(null);
  // Sidebar shortcuts (Other Income / Fixed Assets) open this page with ?group=…
  const [searchParams] = useSearchParams();
  const groupParam = searchParams.get('group') || '';
  const [selectedMainCategory, setSelectedMainCategory] = useState(
    () => GROUP_SHORTCUTS[groupParam]?.main || 'Assets'
  );
  const [selectedSubCategory, setSelectedSubCategory] = useState(
    () => GROUP_SHORTCUTS[groupParam]?.sub || ''
  );
  const [prevGroupParam, setPrevGroupParam] = useState(groupParam);
  if (prevGroupParam !== groupParam) {
    setPrevGroupParam(groupParam);
    setSelectedMainCategory(GROUP_SHORTCUTS[groupParam]?.main || 'Assets');
    setSelectedSubCategory(GROUP_SHORTCUTS[groupParam]?.sub || '');
  }
  const [allExpanded, setAllExpanded] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form State for Adding Account
  const [newAccountBank, setNewAccountBank] = useState('HDFC');
  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountCategory, setNewAccountCategory] = useState('Assets');
  const [newAccountCode, setNewAccountCode] = useState('');

  // Live storage records for active firm
  const [parties, setParties] = useState(() => partiesStorage.getParties());
  const [bankAccounts, setBankAccounts] = useState(() => accountsStorage.getAccounts());
  const [invoices, setInvoices] = useState(() => salesStorage.getSaleInvoices());
  const [purchaseBills, setPurchaseBills] = useState(() => salesStorage.getPurchaseBills());
  const [expenses, setExpenses] = useState(() => salesStorage.getExpenses());
  const [storageTick, setStorageTick] = useState(0);

  useEffect(() => {
    const handleUpdate = () => {
      setParties(partiesStorage.getParties());
      setBankAccounts(accountsStorage.getAccounts());
      setInvoices(salesStorage.getSaleInvoices());
      setPurchaseBills(salesStorage.getPurchaseBills());
      setExpenses(salesStorage.getExpenses());
      setStorageTick((t) => t + 1);
    };

    window.addEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(accountsStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(journalStorage.EVENT_NAME, handleUpdate);
    window.addEventListener('taxzilla_active_firm_changed', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    window.addEventListener('focus', handleUpdate);

    // Initial load from backend if active session exists
    Promise.allSettled([
      partiesStorage.syncFromBackend(),
      accountsStorage.syncFromBackend(),
      salesStorage.syncFromBackend(),
    ]).then(() => handleUpdate());

    return () => {
      window.removeEventListener(partiesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(accountsStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(journalStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener('taxzilla_active_firm_changed', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
      window.removeEventListener('focus', handleUpdate);
    };
  }, []);

  // Expanded/collapsed node states
  const [expandedNodes, setExpandedNodes] = useState({
    'Current Assets': true,
    'Sundry Debtors': false,
    'Input Duties & Taxes': true,
    'Input GST': true,
    'Bank Accounts': false,
    'Cash Accounts': true,
    'Other Current Assets': false,
    'Capital Account': true,
    'Reserves & Surplus': true,
    'Current Liabilities': true,
    'Sundry Creditors': false,
    'Outward Duties & Taxes': true,
    'Output GST': true,
    'Other Current Liabilities': false,
    'Sale Accounts': true,
    'Other Incomes (Direct)': false,
    'Other Incomes (Indirect)': false,
    'Purchase Accounts': true,
    'Direct Expenses': true,
    'Indirect Expenses': true,
  });

  const toggleNode = (nodeName) => {
    setExpandedNodes((prev) => ({
      ...prev,
      [nodeName]: !prev[nodeName],
    }));
  };

  const handleToggleCollapseAll = () => {
    const newState = !allExpanded;
    setAllExpanded(newState);
    const updated = {};
    Object.keys(expandedNodes).forEach((key) => {
      updated[key] = newState;
    });
    setExpandedNodes(updated);
  };

  const fmtDr = (val) => `₹ ${Math.round(Math.abs(Number(val) || 0)).toLocaleString('en-IN')} Dr.`;
  const fmtCr = (val) => `₹ ${Math.round(Math.abs(Number(val) || 0)).toLocaleString('en-IN')} Cr.`;

  // Structured Live Hierarchy computed dynamically for active firm
  const chartData = useMemo(() => {
    // 1. Debtors & Creditors
    const debtors = parties.filter((p) => {
      const bal = Number(p.currentBalance ?? p.balance ?? 0);
      return bal > 0 || p.type === 'CUSTOMER';
    });
    const sundryDebtorsTotal = debtors.reduce((sum, p) => {
      const bal = Number(p.currentBalance ?? p.balance ?? 0);
      return sum + (bal > 0 ? bal : 0);
    }, 0);

    const creditors = parties.filter((p) => {
      const bal = Number(p.currentBalance ?? p.balance ?? 0);
      return bal < 0 || p.type === 'SUPPLIER';
    });
    const sundryCreditorsTotal = creditors.reduce((sum, p) => {
      const bal = Number(p.currentBalance ?? p.balance ?? 0);
      return sum + (bal < 0 ? Math.abs(bal) : 0);
    }, 0);

    // 2. Bank & Cash Accounts
    const cashList = bankAccounts.filter((a) => a.type === 'CASH' || a.name?.toLowerCase().includes('cash'));
    const cashTotal = cashList.reduce((sum, a) => sum + Number(a.balance || 0), 0);

    const bankList = bankAccounts.filter((a) => a.type === 'BANK' || (!a.type && !a.name?.toLowerCase().includes('cash')));
    const bankTotal = bankList.reduce((sum, a) => sum + Number(a.balance || 0), 0);

    // 3. Purchase Bills & Input Tax
    const totalPurchases = purchaseBills.reduce((sum, b) => sum + Number(b.totalAmount || b.total || b.grandTotal || 0), 0);
    const inputCgst = purchaseBills.reduce((sum, b) => sum + Number(b.cgst || 0), 0);
    const inputSgst = purchaseBills.reduce((sum, b) => sum + Number(b.sgst || 0), 0);
    const inputIgst = purchaseBills.reduce((sum, b) => sum + Number(b.igst || 0), 0);
    const inputGstTotal = inputCgst + inputSgst + inputIgst || purchaseBills.reduce((sum, b) => sum + Number(b.tax || b.totalTax || 0), 0);

    // 4. Sale Invoices & Output Tax
    const totalSales = invoices.reduce((sum, inv) => sum + Number(inv.totalAmount || inv.total || inv.grandTotal || 0), 0);
    const outputCgst = invoices.reduce((sum, inv) => sum + Number(inv.cgst || 0), 0);
    const outputSgst = invoices.reduce((sum, inv) => sum + Number(inv.sgst || 0), 0);
    const outputIgst = invoices.reduce((sum, inv) => sum + Number(inv.igst || 0), 0);
    const outputGstTotal = outputCgst + outputSgst + outputIgst || invoices.reduce((sum, inv) => sum + Number(inv.tax || inv.totalTax || 0), 0);

    // 5. Expenses
    let directExpensesTotal = 0;
    let indirectExpensesTotal = 0;
    expenses.forEach((e) => {
      const amt = Number(e.amount ?? e.total ?? 0);
      const cat = (e.categoryName || e.category || '').toLowerCase();
      if (
        cat.includes('freight') ||
        cat.includes('direct') ||
        cat.includes('transport') ||
        cat.includes('wages') ||
        cat.includes('petrol') ||
        cat.includes('manufacturing')
      ) {
        directExpensesTotal += amt;
      } else {
        indirectExpensesTotal += amt;
      }
    });

    const totalExpenses = directExpensesTotal + indirectExpensesTotal;
    const netIncome = totalSales - totalPurchases - totalExpenses;
    const currentAssetsTotal = sundryDebtorsTotal + inputGstTotal + bankTotal + cashTotal;
    const currentLiabilitiesTotal = sundryCreditorsTotal + outputGstTotal;
    const ownersEquity = Math.max(0, currentAssetsTotal - currentLiabilitiesTotal);

    return {
      Assets: [
        {
          name: 'Fixed Assets',
          isCategory: true,
          children: [],
        },
        {
          name: 'Non Current Assets',
          isCategory: true,
          children: [],
        },
        {
          name: 'Current Assets',
          isCategory: true,
          isLocked: true,
          balance: fmtDr(currentAssetsTotal),
          children: [
            {
              name: 'Sundry Debtors',
              isLocked: false,
              balance: fmtDr(sundryDebtorsTotal),
              children: debtors.slice(0, 50).map((d) => ({
                name: d.name,
                code: d.phone || d.gstin || '',
                balance: fmtDr(d.currentBalance || d.balance || 0),
              })),
            },
            {
              name: 'Input Duties & Taxes',
              isCategory: true,
              isLocked: true,
              balance: fmtDr(inputGstTotal),
              children: [
                {
                  name: 'Input GST',
                  isCategory: true,
                  isLocked: true,
                  balance: fmtDr(inputGstTotal),
                  children: [
                    { name: 'Input GST [Default]', balance: fmtDr(inputGstTotal) },
                    { name: 'Input CGST', balance: fmtDr(inputCgst) },
                    { name: 'Input SGST', balance: fmtDr(inputSgst) },
                    { name: 'Input IGST', balance: fmtDr(inputIgst) },
                  ],
                },
                { name: 'TCS Receivable', balance: '', isDimmed: true },
                { name: 'TDS Receivable', balance: '', isDimmed: true },
                { name: 'Cess Receivable', balance: '₹ 0 Dr.' },
                { name: 'Other Input Tax', balance: '₹ 0 Dr.' },
              ],
            },
            {
              name: 'Bank Accounts',
              isCategory: bankList.length > 0,
              balance: fmtDr(bankTotal),
              children: bankList.map((b) => ({
                name: b.name || b.bank || 'Bank Account',
                code: b.acNo && b.acNo !== 'N/A' ? `A/C: ${b.acNo}` : '',
                balance: fmtDr(b.balance),
              })),
            },
            {
              name: 'Cash Accounts',
              isCategory: true,
              isLocked: true,
              balance: fmtDr(cashTotal),
              children: [{ name: 'Cash', balance: fmtDr(cashTotal) }],
            },
            {
              name: 'Other Current Assets',
              isCategory: true,
              isLocked: true,
              balance: '₹ 0 Dr.',
              children: [
                { name: 'Advances Paid for Purchase Orders', balance: '₹ 0 Dr.' },
                { name: 'Undeposited Cheques', balance: '₹ 0 Dr.' },
              ],
            },
          ],
        },
        {
          name: 'Other Assets',
          isCategory: true,
          children: [],
        },
      ],
      'Equities & Liabilities': [
        {
          name: 'Capital Account',
          isCategory: true,
          isLocked: true,
          balance: fmtCr(ownersEquity),
          children: [
            { name: "Owner's Equity", balance: fmtCr(ownersEquity) },
            {
              name: 'Reserves & Surplus',
              isCategory: true,
              isLocked: true,
              balance: fmtCr(netIncome),
              children: [
                { name: 'Reserves & Surplus [Default]', balance: fmtCr(netIncome) },
                { name: 'Net Income (Profit)', balance: fmtCr(netIncome) },
                { name: 'Revaluation Reserve', balance: '', isDimmed: true },
                { name: 'Retained Earnings', balance: '', isDimmed: true },
              ],
            },
          ],
        },
        {
          name: 'Long-term Liabilities',
          isCategory: true,
          isLocked: true,
          balance: '',
          children: [{ name: 'Loan Accounts', balance: '₹ 0 Cr.' }],
        },
        {
          name: 'Current Liabilities',
          isCategory: true,
          isLocked: true,
          balance: fmtCr(currentLiabilitiesTotal),
          children: [
            {
              name: 'Sundry Creditors',
              balance: fmtCr(sundryCreditorsTotal),
              children: creditors.slice(0, 50).map((c) => ({
                name: c.name,
                code: c.phone || c.gstin || '',
                balance: fmtCr(Math.abs(c.currentBalance || c.balance || 0)),
              })),
            },
            {
              name: 'Outward Duties & Taxes',
              isCategory: true,
              isLocked: true,
              balance: fmtCr(outputGstTotal),
              children: [
                {
                  name: 'Output GST',
                  isCategory: true,
                  isLocked: true,
                  balance: fmtCr(outputGstTotal),
                  children: [
                    { name: 'Output GST [Default]', balance: fmtCr(outputGstTotal) },
                    { name: 'Output CGST', balance: fmtCr(outputCgst) },
                    { name: 'Output SGST', balance: fmtCr(outputSgst) },
                    { name: 'Output IGST', balance: fmtCr(outputIgst) },
                  ],
                },
                { name: 'TCS Payable', balance: '', isDimmed: true },
                { name: 'TDS Payable', balance: '', isDimmed: true },
                { name: 'Cess Payable', balance: '₹ 0 Cr.' },
                { name: 'Other Output Tax', balance: '₹ 0 Cr.' },
              ],
            },
            {
              name: 'Other Current Liabilities',
              isCategory: true,
              isLocked: true,
              balance: '',
              children: [
                { name: 'Advances Received for Sale Order', balance: '₹ 0 Cr.' },
                { name: 'Unwithdrawn Cheques', balance: '₹ 0 Cr.' },
              ],
            },
          ],
        },
        {
          name: 'Other Liabilities',
          isCategory: true,
          children: [],
        },
      ],
      Incomes: [
        {
          name: 'Sale Accounts',
          isCategory: true,
          isLocked: true,
          balance: fmtCr(totalSales),
          children: [
            { name: 'Sale (Revenue) Account', balance: fmtCr(totalSales) },
            { name: 'Additional Charges on Sale', balance: '', isDimmed: true },
          ],
        },
        {
          name: 'Other Incomes (Direct)',
          isCategory: true,
          isLocked: true,
          balance: '',
          children: [
            { name: 'Payment-out Discount', balance: '₹ 0 Cr.' },
            { name: 'Other Direct Incomes', balance: '₹ 0 Cr.' },
          ],
        },
        {
          name: 'Other Incomes (Indirect)',
          isCategory: true,
          isLocked: true,
          balance: '',
          children: [
            { name: 'Profit on Sale of Assets', balance: '₹ 0 Cr.' },
            { name: 'Appreciation on Assets', balance: '₹ 0 Cr.' },
          ],
        },
      ],
      Expenses: [
        {
          name: 'Purchase Accounts',
          isCategory: true,
          isLocked: true,
          balance: fmtDr(totalPurchases),
          children: [
            { name: 'Purchase', balance: fmtDr(totalPurchases) },
            { name: 'Additional Charges on Purchase', balance: '', isDimmed: true },
          ],
        },
        {
          name: 'Direct Expenses',
          isCategory: true,
          isLocked: true,
          balance: fmtDr(directExpensesTotal),
          children: [
            { name: 'Payment-in Discount', balance: '', isDimmed: true },
            { name: 'Manufacturing Expense', balance: fmtDr(directExpensesTotal) },
            { name: 'Petrol', balance: '₹ 0 Dr.' },
          ],
        },
        {
          name: 'Indirect Expenses',
          isCategory: true,
          isLocked: true,
          balance: fmtDr(indirectExpensesTotal),
          children: [
            { name: 'Depreciation on Assets', balance: '', isDimmed: true },
            { name: 'Expenses on Purchase of Assets', balance: '', isDimmed: true },
            { name: 'Charges on Loan', balance: '', isDimmed: true },
            { name: 'Processing Fee for Loans', balance: '', isDimmed: true },
            { name: 'Loyalty Redeemed', balance: '₹ 0 Dr.' },
            { name: 'Rent', balance: fmtDr(indirectExpensesTotal) },
            { name: 'Salary', balance: '₹ 0 Dr.' },
            { name: 'Tea', balance: '₹ 0 Dr.' },
            { name: 'Transport', balance: '₹ 0 Dr.' },
          ],
        },
      ],
    };
  }, [parties, bankAccounts, invoices, purchaseBills, expenses]);

  const navCategories = [
    {
      name: 'Assets',
      sub: ['Fixed Assets', 'Non Current Assets', 'Current Assets', 'Other Assets'],
    },
    {
      name: 'Equities & Liabilities',
      sub: ['Capital Account', 'Long-term Liabilities', 'Current Liabilities', 'Other Liabilities'],
    },
    {
      name: 'Incomes',
      sub: ['Sale Accounts', 'Other Incomes (Direct)', 'Other Incomes (Indirect)'],
    },
    {
      name: 'Expenses',
      sub: ['Purchase Accounts', 'Direct Expenses', 'Indirect Expenses'],
    },
  ];

  const handleSaveNewAccount = async (e) => {
    e.preventDefault();
    if (!newAccountName.trim()) return;
    try {
      await accountsStorage.addAccount({
        name: newAccountName.trim(),
        bank: newAccountBank,
        type: newAccountBank === 'Cash' || newAccountName.toLowerCase().includes('cash') ? 'CASH' : 'BANK',
        accountNumber: newAccountCode.trim() || 'N/A',
        balance: 0,
      });
      setIsModalOpen(false);
      setNewAccountName('');
      setNewAccountCode('');
      setBankAccounts(accountsStorage.getAccounts());
    } catch {
      setIsModalOpen(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target)) {
        setOpenMenuName(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Helper to check if a tree node or any of its descendants match the search query
  const matchesSearch = (item, query) => {
    if (!query) return true;
    const q = query.toLowerCase();
    const code = resolveAccountCode(item);
    if (
      item.name.toLowerCase().includes(q) ||
      (code && code.toLowerCase().includes(q))
    ) {
      return true;
    }
    if (item.children && item.children.length > 0) {
      return item.children.some((child) => matchesSearch(child, q));
    }
    return false;
  };

  // Helper to render tree rows
  const renderTreeItem = (item, depth = 0) => {
    const hasChildren = item.children && item.children.length > 0;
    const activeSearch = (globalSearch || accountSearch).trim();
    if (activeSearch && !matchesSearch(item, activeSearch)) {
      return null;
    }

    const isExpanded = activeSearch ? true : expandedNodes[item.name] !== false;
    const code = resolveAccountCode(item);
    const displayBalance = item.balance || (item.isDimmed ? '—' : '');
    const isMenuOpen = openMenuName === item.name;

    return (
      <div key={item.name} className="flex flex-col">
        <div
          className={`flex items-center py-2.5 pr-4 text-[13px] hover:bg-purple-50/40 transition-colors border-b border-slate-100/80 ${
            depth === 0 ? 'font-bold text-slate-900 bg-slate-50/40' : 'text-slate-700'
          }`}
          style={{ paddingLeft: `${16 + depth * 22}px` }}
        >
          {/* Lock Icon */}
          <div className="w-6 flex justify-center shrink-0">
            {item.isLocked && (
              <Lock
                className="w-3.5 h-3.5 text-slate-400 stroke-[1.75]"
                title="System default account group"
              />
            )}
          </div>

          {/* Expand / Collapse Chevron */}
          <div className="w-6 flex justify-center shrink-0">
            {hasChildren ? (
              <button
                type="button"
                onClick={() => toggleNode(item.name)}
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${item.name}`}
                className="p-0.5 rounded hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 transition cursor-pointer"
              >
                {isExpanded ? (
                  <ChevronDown className="w-4 h-4 text-[#753c8d]" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                )}
              </button>
            ) : null}
          </div>

          {/* Account Name */}
          <div className="flex-1 min-w-0 pr-4 flex items-center gap-2">
            <span
              className={`truncate ${
                item.isDimmed
                  ? 'text-slate-500 font-medium'
                  : hasChildren || depth === 0
                  ? 'font-bold text-slate-800'
                  : 'font-medium text-slate-700'
              }`}
              title={item.name}
            >
              {item.name}
            </span>
          </div>

          {/* Account Code */}
          <div className="w-40 lg:w-48 text-slate-500 font-mono text-xs text-left hidden md:block shrink-0">
            {code ? (
              <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200/70 text-[11px]">
                {code}
              </span>
            ) : (
              <span className="text-slate-300">—</span>
            )}
          </div>

          {/* Account Balance & Action */}
          <div className="w-40 flex items-center justify-end gap-2 text-right shrink-0 relative">
            <span
              className={`font-semibold font-mono text-xs tabular-nums ${
                item.isDimmed ? 'text-slate-400' : 'text-slate-800'
              }`}
            >
              {displayBalance}
            </span>
            <div className="w-6 flex justify-end shrink-0" ref={isMenuOpen ? menuContainerRef : undefined}>
              {displayBalance ? (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenuName(isMenuOpen ? null : item.name);
                    }}
                    aria-label={`Actions for ${item.name}`}
                    className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 p-1 rounded-md transition cursor-pointer"
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
                  </button>
                  {isMenuOpen && (
                    <div className="absolute right-0 top-7 z-30 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1 text-xs text-left">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuName(null);
                          navigate(`/account-statements?account=${encodeURIComponent(item.name)}`);
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 text-slate-700 hover:bg-purple-50 hover:text-[#753c8d] font-medium cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>View Statement</span>
                      </button>
                      {code && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(code);
                            setOpenMenuName(null);
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Code ({code})</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>

        {/* Render Children */}
        {hasChildren && isExpanded && (
          <div className="flex flex-col">
            {item.children.map((child) => renderTreeItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const visibleRootItems = useMemo(() => {
    const items = chartData[selectedMainCategory] || [];
    if (!selectedSubCategory) return items;
    const filtered = items.filter((item) => item.name === selectedSubCategory);
    return filtered.length > 0 ? filtered : items;
  }, [chartData, selectedMainCategory, selectedSubCategory]);

  return (
    <div className="flex-1 bg-slate-100/60 flex flex-col font-sans overflow-hidden min-h-0">
      {/* Header Top Search Bar */}
      <TopNavbar
        searchValue={globalSearch}
        onSearchChange={(e) => setGlobalSearch(e.target.value)}
        onNavigateToSale={onNavigateToCreateSale}
      />

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-h-0 p-4 sm:p-6 gap-4 overflow-hidden">
        {/* Title Bar */}
        <PageSectionHeader
          icon={ListTree}
          title="Chart of Accounts"
          badge={
            <button
              type="button"
              onClick={() => setShowInfoNote((v) => !v)}
              className={`p-1 rounded-md transition cursor-pointer ${
                showInfoNote
                  ? 'bg-purple-100 text-[#753c8d]'
                  : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'
              }`}
              title="About Chart of Accounts"
              aria-expanded={showInfoNote}
            >
              <Info className="w-4 h-4" />
            </button>
          }
          description="Your ledger accounts grouped by type, with opening and current balances."
          actions={
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-4 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Account</span>
            </button>
          }
          className="shrink-0"
        >
          {showInfoNote && (
            <div className="rounded-lg bg-purple-50/70 border border-purple-200/80 px-3 py-2 text-xs text-slate-700 flex items-center justify-between gap-3">
              <span>
                System default groups (marked with a lock) are automatically maintained from your invoices, purchases, expenses, and bank accounts.
              </span>
              <button
                type="button"
                onClick={() => setShowInfoNote(false)}
                className="text-slate-400 hover:text-slate-600 shrink-0 cursor-pointer"
                aria-label="Dismiss note"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </PageSectionHeader>

        {/* Main Split Layout Card: Left Account Type Sidebar + Right Hierarchy Table */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
          {/* Left Side Category Navigation */}
          <div className="w-full md:w-64 bg-slate-50/50 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col shrink-0 overflow-y-auto max-h-52 md:max-h-none">
            <div className="px-4 py-3 border-b border-slate-200/80 flex items-center justify-between text-[11px] font-extrabold text-slate-400 uppercase tracking-wider bg-slate-50">
              <span>ACCOUNT TYPE</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </div>

            <div className="divide-y divide-slate-100">
              {navCategories.map((cat) => {
                const isActive = selectedMainCategory === cat.name;
                return (
                  <div key={cat.name} className="flex flex-col">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMainCategory(cat.name);
                        setSelectedSubCategory('');
                      }}
                      className={`w-full flex items-center justify-between px-4 py-3 text-xs font-bold transition text-left cursor-pointer ${
                        isActive
                          ? 'bg-purple-50/80 text-[#753c8d] border-l-4 border-[#753c8d]'
                          : 'text-slate-700 hover:bg-slate-100/60'
                      }`}
                    >
                      <span>{cat.name}</span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${
                          isActive ? 'rotate-180 text-[#753c8d]' : 'text-slate-400'
                        }`}
                      />
                    </button>

                    {isActive && cat.sub.length > 0 && (
                      <div className="bg-white/70 py-1 border-t border-slate-100">
                        {cat.sub.map((subName) => {
                          const isSubActive = selectedSubCategory === subName;
                          return (
                            <button
                              key={subName}
                              type="button"
                              onClick={() =>
                                setSelectedSubCategory((prev) => (prev === subName ? '' : subName))
                              }
                              className={`w-full text-left px-7 py-2 text-xs transition cursor-pointer ${
                                isSubActive
                                  ? 'text-[#753c8d] bg-purple-100/50 font-bold'
                                  : 'text-slate-600 font-medium hover:text-slate-900 hover:bg-slate-100/70'
                              }`}
                            >
                              {subName}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Main Table Content */}
          <div className="flex-1 bg-white flex flex-col overflow-hidden min-w-0 min-h-0">
            {/* Action Bar (Collapse All & Search) */}
            <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white shrink-0">
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={handleToggleCollapseAll}
                  className="flex items-center gap-1 text-[#753c8d] hover:text-[#632d78] text-xs font-bold transition cursor-pointer"
                >
                  {allExpanded ? (
                    <>
                      <span>Collapse All Accounts</span>
                      <ChevronDown className="w-3.5 h-3.5 rotate-180" />
                    </>
                  ) : (
                    <>
                      <span>Expand All Accounts</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>

                {selectedSubCategory && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-50 text-[#753c8d] border border-purple-200 text-[11px] font-bold">
                    <span>{selectedSubCategory}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedSubCategory('')}
                      className="hover:text-[#632d78] cursor-pointer"
                      title="Show all sub-categories"
                      aria-label="Clear sub-category filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search Accounts or Codes..."
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-8 py-1.5 text-xs text-slate-700 outline-none focus:border-purple-500 focus:bg-white transition"
                />
                {accountSearch && (
                  <button
                    type="button"
                    onClick={() => setAccountSearch('')}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Table Header */}
            <div className="flex items-center px-4 py-2.5 bg-slate-50/80 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider shrink-0">
              <div className="w-12 shrink-0" /> {/* Lock & chevron column */}
              <div className="flex-1 min-w-0 pr-4">ACCOUNT NAME</div>
              <div className="w-40 lg:w-48 hidden md:block shrink-0">ACCOUNT CODE</div>
              <div className="w-40 text-right pr-8 shrink-0">ACCOUNT BALANCE</div>
            </div>

            {/* Table Body */}
            <div className="flex-1 overflow-y-auto min-h-0">
              {visibleRootItems.length > 0 ? (
                visibleRootItems.map((rootItem) => renderTreeItem(rootItem))
              ) : (
                <div className="p-10 text-center text-xs text-slate-400">
                  No accounts found for this category.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* New Account Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden font-sans">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-extrabold text-slate-900">
                Add New Account
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleSaveNewAccount}
              className="p-6 space-y-4 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Bank / Channel *
                </label>
                <select
                  value={newAccountBank}
                  onChange={(e) => setNewAccountBank(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 outline-none font-medium focus:border-[#753c8d]"
                >
                  <option value="HDFC">HDFC Bank</option>
                  <option value="ICICI">ICICI Bank</option>
                  <option value="SBI">State Bank of India</option>
                  <option value="Axis">Axis Bank</option>
                  <option value="IOB">Indian Overseas Bank</option>
                  <option value="Canara">Canara Bank</option>
                  <option value="Cash">Cash Account</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Account Name *
                </label>
                <input
                  type="text"
                  required
                  value={newAccountName}
                  onChange={(e) => setNewAccountName(e.target.value)}
                  placeholder="Enter Account Name (e.g. HDFC Current A/c)"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 outline-none font-medium focus:border-[#753c8d]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Account Type / Category
                </label>
                <select
                  value={newAccountCategory}
                  onChange={(e) => setNewAccountCategory(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 outline-none cursor-pointer font-medium focus:border-[#753c8d]"
                >
                  {Object.keys(chartData).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Account Number / Code (Optional)
                </label>
                <input
                  type="text"
                  value={newAccountCode}
                  onChange={(e) => setNewAccountCode(e.target.value)}
                  placeholder="e.g. 50200012345678"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 outline-none font-mono focus:border-[#753c8d]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-4 py-2 rounded-xl border border-slate-200 cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold px-6 py-2 rounded-xl shadow-xs cursor-pointer transition"
                >
                  Save Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
