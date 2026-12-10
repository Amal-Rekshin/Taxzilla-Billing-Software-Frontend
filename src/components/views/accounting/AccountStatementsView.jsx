import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Landmark,
  Layers,
  Search,
  TrendingUp,
  X,
  ScrollText
} from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import accountsStorage from '../../../utils/accountsStorage';
import { DEFAULT_PROFILE } from '../../../utils/businessProfile';
import { formatDateDisplay, getLiveDatePresets, parseDate } from '../../../utils/dateUtils';
import DatePeriodFilter from '../../common/DatePeriodFilter';
import { describeExpense } from '../../../utils/expenseDescription';
import journalStorage from '../../../utils/journalStorage';
import { numberToWordsInINR } from '../../../utils/numberToWords';
import { tableDocument } from '../../../documents/documentService';
import ReportPreviewModal from '../../../documents/ReportPreviewModal';
import partiesStorage from '../../../utils/partiesStorage';
import salesStorage from '../../../utils/salesStorage';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

const ALL_TIME_LABEL = 'All Time';

export default function AccountStatementsView({ onNavigateToCreateSale }) {
  const [searchParams] = useSearchParams();
  const accountParam = searchParams.get('account') || '';
  const [searchTerm, setSearchTerm] = useState('');
  // Period filter (shared DatePeriodFilter): live presets, start/end are Date objects (null = open-ended)
  const [period, setPeriod] = useState('This Financial Year');
  const [startDate, setStartDate] = useState(() => getLiveDatePresets()['This Financial Year'].start);
  const [endDate, setEndDate] = useState(() => getLiveDatePresets()['This Financial Year'].end);
  const [dateRange, setDateRange] = useState(() => getLiveDatePresets()['This Financial Year'].range);
  const fromDate = startDate ? formatDateDisplay(startDate) : 'Beginning';
  const toDate = endDate ? formatDateDisplay(endDate) : 'Till Date';

  const [selectedAccount, setSelectedAccount] = useState(() => accountParam || 'Cash');
  const [prevAccountParam, setPrevAccountParam] = useState(accountParam);
  if (prevAccountParam !== accountParam) {
    setPrevAccountParam(accountParam);
    if (accountParam) {
      setSelectedAccount(accountParam);
    }
  }
  const [accountSearchQuery, setAccountSearchQuery] = useState('');
  const [isAccountDropdownOpen, setIsAccountDropdownOpen] = useState(false);
  const [statementDoc, setStatementDoc] = useState(null);
  const closeStatement = useCallback(() => setStatementDoc(null), []);
  const [storageTick, setStorageTick] = useState(0);
  // -1 on the first render only: the page paints at once, the statement of a busy firm is gathered right after.
  const ledgerTick = useDeferredValue(storageTick, -1);
  const statementPending = ledgerTick < 0;

  const dropdownRef = useRef(null);

  // Synchronize across live storage mutations (sales, journal, accounts, active firm)
  useEffect(() => {
    const handleSync = () => {
      setStorageTick((t) => t + 1);
    };

    window.addEventListener(salesStorage.EVENT_NAME, handleSync);
    window.addEventListener(journalStorage.EVENT_NAME, handleSync);
    window.addEventListener(accountsStorage.EVENT_NAME, handleSync);
    window.addEventListener(partiesStorage.EVENT_NAME, handleSync);
    window.addEventListener('taxzilla_active_firm_changed', handleSync);

    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleSync);
      window.removeEventListener(journalStorage.EVENT_NAME, handleSync);
      window.removeEventListener(accountsStorage.EVENT_NAME, handleSync);
      window.removeEventListener(partiesStorage.EVENT_NAME, handleSync);
      window.removeEventListener('taxzilla_active_firm_changed', handleSync);
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsAccountDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Categorized Accounts Registry with live accounts from bank and journal vouchers
  const accountCategories = useMemo(() => {
    void storageTick;
    const liveBankAccounts = accountsStorage.getBankAccounts() || [];
    const bankItemNames = liveBankAccounts.map((a) => a.name).filter(Boolean);

    const liveParties = partiesStorage.getParties() || [];
    const partyNames = liveParties.map((p) => p.name).filter(Boolean);

    return [
      {
        categoryName: 'Investment & Financial Assets',
        items: [
          'INTEREST RECEIVABLE',
          'FIRST NATIONAL - CD',
          'MUNICIPAL BONDS',
          'OTHER INVESTMENTS',
        ],
      },
      {
        categoryName: 'Cash Accounts',
        items: ['Cash', 'Petty Cash'],
      },
      {
        categoryName: 'Bank Accounts',
        items: [
          ...new Set([
            'Bank Account',
            ...bankItemNames,
            'HDFC Bank',
            'State Bank of India',
            'ICICI Bank',
          ]),
        ],
      },
      {
        categoryName: 'Sale Accounts',
        items: [
          'Sale (Revenue) Account',
          'Sales Account',
          'Services Revenue',
          'Additional Charges on Sale',
        ],
      },
      {
        categoryName: 'Purchase Accounts',
        items: [
          'Purchase',
          'Purchase Account',
          'Additional Charges on Purchase',
          'Freight Inward',
        ],
      },
      {
        categoryName: 'Input Duties & Taxes',
        items: [
          'Input GST',
          'Input CGST',
          'Input SGST',
          'Input IGST',
          'TCS Receivable',
          'TDS Receivable',
          'Cess Receivable',
          'Other Input Tax',
        ],
      },
      {
        categoryName: 'Outward Duties & Taxes',
        items: [
          'Output GST',
          'Output CGST',
          'Output SGST',
          'Output IGST',
          'TCS Payable',
          'TDS Payable',
          'Cess Payable',
          'Other Output Tax',
        ],
      },
      {
        categoryName: 'Operating & Indirect Expenses',
        items: [
          'Rent',
          'Rent Expense',
          'Salary',
          'Salary Expense',
          'Depreciation on Assets',
          'Depreciation on Machinery',
          'Electricity Charges',
          'Telephone & Internet',
          'Office Stationery',
          'Petrol',
          'Tea',
          'Transport',
          'Manufacturing Expense',
          'Discount Allowed',
          'Bank Charges',
          'Charges on Loan',
          'Processing Fee for Loans',
        ],
      },
      {
        categoryName: 'Other Incomes (Direct & Indirect)',
        items: [
          'Payment-out Discount',
          'Other Direct Incomes',
          'Profit on Sale of Assets',
          'Appreciation on Assets',
          'Discount Received',
          'Other Income',
        ],
      },
      {
        categoryName: 'Capital & Equity',
        items: [
          "Owner's Equity",
          'Reserves & Surplus',
          'Net Income (Profit)',
          'Revaluation Reserve',
          'Retained Earnings',
        ],
      },
      {
        categoryName: 'Liabilities & Loans',
        items: [
          'Loan Accounts',
          'Bank Loan / Overdraft',
          'Sundry Creditors',
          'Advances Received for Sale Order',
          'Unwithdrawn Cheques',
        ],
      },
      {
        categoryName: 'Other Current Assets',
        items: [
          'Sundry Debtors',
          'Advances Paid for Purchase Orders',
          'Undeposited Cheques',
          'Machinery & Equipment',
          'Furniture & Fixtures',
          'Office Computer & Electronics',
        ],
      },
      ...(partyNames.length > 0
        ? [
            {
              categoryName: 'Party Accounts (Customers & Suppliers)',
              items: partyNames,
            },
          ]
        : []),
    ];
  }, [storageTick]);

  // Show the whole ledger (used by the empty-state "View All Time" button)
  const showAllTime = () => {
    setPeriod(ALL_TIME_LABEL);
    setStartDate(null);
    setEndDate(null);
    setDateRange('All Dates');
  };

  // Helper function to check if account candidate matches target
  const isAccountMatch = (target, candidate) => {
    if (!target || !candidate) return false;
    const t = String(target).trim().toLowerCase();
    const c = String(candidate).trim().toLowerCase();
    if (t === c) return true;

    // Common accounting aliases
    if (t === 'cash' && c.includes('cash')) return true;
    if (t.includes('cash') && c === 'cash') return true;
    if (t.includes('sale') && c.includes('sale')) return true;
    if (t.includes('purchase') && c.includes('purchase')) return true;
    if (t.includes('rent') && c.includes('rent')) return true;
    if (t.includes('salary') && c.includes('salary')) return true;
    if (t.includes('bank') && c.includes('bank')) return true;
    if (t.includes('depreciation') && c.includes('depreciation')) return true;
    if (t.includes('interest receivable') && c.includes('interest receivable')) return true;
    if (t.includes('first national') && c.includes('first national')) return true;
    if (t.includes('municipal bonds') && c.includes('municipal bonds')) return true;
    if (t.includes('other investments') && c.includes('other investments')) return true;

    return c.includes(t) || t.includes(c);
  };

  // 1. Gather all transactions touching selectedAccount across all storage systems
  const allRawTransactions = useMemo(() => {
    if (ledgerTick < 0) return [];
    if (!selectedAccount) return [];

    const targetLower = selectedAccount.trim().toLowerCase();
    const txns = [];

    // --- A. Journal Entries ---
    try {
      const journalEntries = journalStorage.getJournalEntries() || [];
      journalEntries.forEach((entry) => {
        const rows = entry.rows || [];
        rows.forEach((r, idx) => {
          if (isAccountMatch(selectedAccount, r.account) || isAccountMatch(selectedAccount, r.description)) {
            const isDebit = r.type === 'Debit' || Number(r.debitAmount) > 0;
            const amt = Number(r.debitAmount || r.creditAmount || r.amount || 0);

            // Find opposing accounts in the same voucher for clean narration
            const otherRows = rows.filter((_, oIdx) => oIdx !== idx);
            const otherNames = otherRows.map((o) => o.description || o.account).filter(Boolean);
            const particularText = otherNames.length > 0
              ? (isDebit ? `To ${otherNames.join(', ')}` : `By ${otherNames.join(', ')}`)
              : (entry.description || entry.narration || 'Journal Voucher');

            txns.push({
              id: `${entry.id || entry.voucherNo}-${idx}`,
              date: entry.effectiveDate || entry.entryDate || '31/01/2026',
              type: 'Journal Voucher',
              refNo: entry.voucherNo || `JV-${idx + 1}`,
              name: particularText,
              debit: isDebit ? amt : 0,
              credit: isDebit ? 0 : amt,
              notes: entry.narration || entry.description,
              rawDate: parseDate(entry.effectiveDate || entry.entryDate),
            });
          }
        });
      });
    } catch {}

    // --- B. Sales Invoices ---
    try {
      const invoices = salesStorage.getSaleInvoices() || [];
      invoices.forEach((inv, idx) => {
        const total = Number(inv.total || inv.grandTotal || 0);
        const subtotal = Number(inv.subtotal || total);
        const taxAmount = Number(inv.taxAmount || 0);
        const isCash = inv.paymentType?.toLowerCase() === 'cash' || !inv.paymentType;
        const isBank =
          inv.paymentType?.toLowerCase() === 'bank' ||
          inv.paymentType?.toLowerCase() === 'online' ||
          inv.paymentType?.toLowerCase() === 'cheque';

        // 1. Sales Account
        if (targetLower.includes('sale')) {
          txns.push({
            id: `inv-${inv.id || idx}`,
            date: inv.date,
            type: 'Sale Invoice',
            refNo: inv.invoiceNo || `INV-${idx + 1}`,
            name: inv.partyName || 'Cash Sale',
            debit: 0,
            credit: subtotal,
            notes: 'Sales revenue recognized',
            rawDate: parseDate(inv.date),
          });
        }

        // 2. Cash Account
        if (targetLower.includes('cash') && isCash && total > 0) {
          txns.push({
            id: `inv-cash-${inv.id || idx}`,
            date: inv.date,
            type: 'Sale (Cash)',
            refNo: inv.invoiceNo || `INV-${idx + 1}`,
            name: inv.partyName || 'Cash Sale',
            debit: total,
            credit: 0,
            notes: 'Cash received for invoice',
            rawDate: parseDate(inv.date),
          });
        }

        // 3. Bank Account
        if (targetLower.includes('bank') && isBank && total > 0) {
          txns.push({
            id: `inv-bank-${inv.id || idx}`,
            date: inv.date,
            type: 'Sale (Bank)',
            refNo: inv.invoiceNo || `INV-${idx + 1}`,
            name: inv.partyName || 'Bank Receipt',
            debit: total,
            credit: 0,
            notes: 'Payment received via bank transfer',
            rawDate: parseDate(inv.date),
          });
        }

        // 4. Output GST
        if ((targetLower.includes('tax') || targetLower.includes('gst') || targetLower.includes('output')) && taxAmount > 0) {
          txns.push({
            id: `inv-tax-${inv.id || idx}`,
            date: inv.date,
            type: 'Output GST',
            refNo: inv.invoiceNo || `INV-${idx + 1}`,
            name: `GST collected on ${inv.invoiceNo}`,
            debit: 0,
            credit: taxAmount,
            notes: 'Output tax liability',
            rawDate: parseDate(inv.date),
          });
        }

        // 5. Specific Customer Party
        if (inv.partyName && isAccountMatch(selectedAccount, inv.partyName)) {
          txns.push({
            id: `party-inv-${inv.id || idx}`,
            date: inv.date,
            type: 'Sale Invoice',
            refNo: inv.invoiceNo || `INV-${idx + 1}`,
            name: 'To Sales Account',
            debit: total,
            credit: 0,
            notes: 'Invoice generated',
            rawDate: parseDate(inv.date),
          });
        }
      });
    } catch {}

    // --- C. Purchase Bills ---
    try {
      const bills = salesStorage.getPurchaseBills() || [];
      bills.forEach((bill, idx) => {
        const total = Number(bill.total || bill.grandTotal || 0);
        const subtotal = Number(bill.subtotal || total);
        const taxAmount = Number(bill.taxAmount || 0);
        const isCash = bill.paymentType?.toLowerCase() === 'cash' || !bill.paymentType;
        const isBank =
          bill.paymentType?.toLowerCase() === 'bank' ||
          bill.paymentType?.toLowerCase() === 'online' ||
          bill.paymentType?.toLowerCase() === 'cheque';

        // 1. Purchase Account
        if (targetLower.includes('purchase')) {
          txns.push({
            id: `bill-${bill.id || idx}`,
            date: bill.date,
            type: 'Purchase Bill',
            refNo: bill.billNo || bill.invoiceNo || `PUR-${idx + 1}`,
            name: bill.partyName || 'Vendor Purchase',
            debit: subtotal,
            credit: 0,
            notes: 'Purchase bill recorded',
            rawDate: parseDate(bill.date),
          });
        }

        // 2. Cash Account
        if (targetLower.includes('cash') && isCash && total > 0) {
          txns.push({
            id: `bill-cash-${bill.id || idx}`,
            date: bill.date,
            type: 'Purchase (Cash)',
            refNo: bill.billNo || bill.invoiceNo || `PUR-${idx + 1}`,
            name: bill.partyName || 'Supplier Payment',
            debit: 0,
            credit: total,
            notes: 'Cash payment for purchase',
            rawDate: parseDate(bill.date),
          });
        }

        // 3. Bank Account
        if (targetLower.includes('bank') && isBank && total > 0) {
          txns.push({
            id: `bill-bank-${bill.id || idx}`,
            date: bill.date,
            type: 'Purchase (Bank)',
            refNo: bill.billNo || bill.invoiceNo || `PUR-${idx + 1}`,
            name: bill.partyName || 'Supplier Payment',
            debit: 0,
            credit: total,
            notes: 'Bank remittance for purchase',
            rawDate: parseDate(bill.date),
          });
        }

        // 4. Input GST
        if ((targetLower.includes('tax') || targetLower.includes('gst') || targetLower.includes('input')) && taxAmount > 0) {
          txns.push({
            id: `bill-tax-${bill.id || idx}`,
            date: bill.date,
            type: 'Input GST (ITC)',
            refNo: bill.billNo || bill.invoiceNo || `PUR-${idx + 1}`,
            name: `ITC claimed on ${bill.billNo || bill.invoiceNo}`,
            debit: taxAmount,
            credit: 0,
            notes: 'Input tax credit claimed',
            rawDate: parseDate(bill.date),
          });
        }

        // 5. Specific Supplier Party
        if (bill.partyName && isAccountMatch(selectedAccount, bill.partyName)) {
          txns.push({
            id: `party-bill-${bill.id || idx}`,
            date: bill.date,
            type: 'Purchase Bill',
            refNo: bill.billNo || bill.invoiceNo || `PUR-${idx + 1}`,
            name: 'By Purchase Account',
            debit: 0,
            credit: total,
            notes: 'Vendor bill recorded',
            rawDate: parseDate(bill.date),
          });
        }
      });
    } catch {}

    // --- D. Payments In ---
    try {
      const payIns = salesStorage.getPaymentsIn() || [];
      payIns.forEach((p, idx) => {
        const amt = Number(p.amount || 0);
        const isCash = !p.mode || p.mode.toLowerCase() === 'cash';

        if (targetLower.includes('cash') && isCash) {
          txns.push({
            id: `pi-${idx}`,
            date: p.date,
            type: 'Payment-In',
            refNo: p.reference || `PAY-${idx + 1}`,
            name: p.partyName || p.party || 'Customer Receipt',
            debit: amt,
            credit: 0,
            notes: 'Cash received from customer',
            rawDate: parseDate(p.date),
          });
        } else if (targetLower.includes('bank') && !isCash) {
          txns.push({
            id: `pi-bank-${idx}`,
            date: p.date,
            type: 'Payment-In (Bank)',
            refNo: p.reference || `PAY-${idx + 1}`,
            name: p.partyName || p.party || 'Customer Receipt',
            debit: amt,
            credit: 0,
            notes: 'Bank collection from customer',
            rawDate: parseDate(p.date),
          });
        }

        if (p.partyName && isAccountMatch(selectedAccount, p.partyName)) {
          txns.push({
            id: `pi-party-${idx}`,
            date: p.date,
            type: 'Payment Received',
            refNo: p.reference || `PAY-${idx + 1}`,
            name: isCash ? 'By Cash' : 'By Bank Account',
            debit: 0,
            credit: amt,
            notes: 'Collection received',
            rawDate: parseDate(p.date),
          });
        }
      });
    } catch {}

    // --- E. Payments Out ---
    try {
      const payOuts = salesStorage.getPaymentsOut() || [];
      payOuts.forEach((p, idx) => {
        const amt = Number(p.amount || 0);
        const isCash = !p.mode || p.mode.toLowerCase() === 'cash';

        if (targetLower.includes('cash') && isCash) {
          txns.push({
            id: `po-${idx}`,
            date: p.date,
            type: 'Payment-Out',
            refNo: p.reference || `PAY-${idx + 1}`,
            name: p.partyName || p.party || 'Supplier Payment',
            debit: 0,
            credit: amt,
            notes: 'Cash payment disbursed',
            rawDate: parseDate(p.date),
          });
        } else if (targetLower.includes('bank') && !isCash) {
          txns.push({
            id: `po-bank-${idx}`,
            date: p.date,
            type: 'Payment-Out (Bank)',
            refNo: p.reference || `PAY-${idx + 1}`,
            name: p.partyName || p.party || 'Supplier Payment',
            debit: 0,
            credit: amt,
            notes: 'Bank payout disbursed',
            rawDate: parseDate(p.date),
          });
        }

        if (p.partyName && isAccountMatch(selectedAccount, p.partyName)) {
          txns.push({
            id: `po-party-${idx}`,
            date: p.date,
            type: 'Payment Made',
            refNo: p.reference || `PAY-${idx + 1}`,
            name: isCash ? 'To Cash' : 'To Bank Account',
            debit: amt,
            credit: 0,
            notes: 'Payment disbursed',
            rawDate: parseDate(p.date),
          });
        }
      });
    } catch {}

    // --- F. Expenses ---
    try {
      const expenses = salesStorage.getExpenses() || [];
      expenses.forEach((exp, idx) => {
        const amt = Number(exp.total || exp.amount || 0);
        const isCash = !exp.paymentType || exp.paymentType.toLowerCase() === 'cash';
        const expDate = formatDateDisplay(exp.date) || exp.date;
        const expNote = describeExpense(exp);
        const expParty = exp.partyName && exp.partyName.toLowerCase() !== 'cash' ? exp.partyName : '';

        if (isAccountMatch(selectedAccount, exp.categoryName) || isAccountMatch(selectedAccount, exp.category)) {
          txns.push({
            id: `exp-${idx}`,
            date: expDate,
            type: 'Expense',
            refNo: exp.expenseNo || exp.docNo || `EXP-${idx + 1}`,
            name: expParty || exp.categoryName || 'Operating Expense',
            debit: amt,
            credit: 0,
            notes: expNote || 'Expense recorded',
            rawDate: parseDate(exp.date),
          });
        }

        if (targetLower.includes('cash') && isCash && amt > 0) {
          txns.push({
            id: `exp-cash-${idx}`,
            date: expDate,
            type: 'Expense (Cash)',
            refNo: exp.expenseNo || exp.docNo || `EXP-${idx + 1}`,
            name: exp.categoryName || 'Operating Expense',
            debit: 0,
            credit: amt,
            notes: [expNote || 'Cash spent on expense', expParty && `Paid to ${expParty}`].filter(Boolean).join(' · '),
            rawDate: parseDate(exp.date),
          });
        }

        if (targetLower.includes('bank') && !isCash && amt > 0) {
          txns.push({
            id: `exp-bank-${idx}`,
            date: expDate,
            type: 'Expense (Bank)',
            refNo: exp.expenseNo || exp.docNo || `EXP-${idx + 1}`,
            name: exp.categoryName || 'Operating Expense',
            debit: 0,
            credit: amt,
            notes: [expNote || 'Bank debit for expense', expParty && `Paid to ${expParty}`].filter(Boolean).join(' · '),
            rawDate: parseDate(exp.date),
          });
        }
      });
    } catch {}

    // Chronological Sort
    txns.sort((a, b) => {
      const timeA = a.rawDate ? a.rawDate.getTime() : 0;
      const timeB = b.rawDate ? b.rawDate.getTime() : 0;
      return timeA - timeB;
    });

    return txns;
  }, [selectedAccount, ledgerTick]);

  // 2. Compute Opening Balance, Filter by Date Range, Calculate Running Balances
  const { currentTransactions, openingBalance, totals, closingBalance } = useMemo(() => {
    let initialBalance = 0;

    // Check if account has an initial balance configured in accountsStorage
    try {
      const allAccs = accountsStorage.getAccounts() || [];
      const found = allAccs.find(
        (a) => a.name?.toLowerCase() === selectedAccount?.toLowerCase()
      );
      if (found && found.balance !== undefined) {
        initialBalance = Number(found.balance || 0);
      }
    } catch {}

    let opBal = initialBalance;
    const inRangeList = [];

    // Day bounds: from 00:00 of the start day, through 23:59:59.999 of the end day
    const fromTime = startDate
      ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime()
      : null;
    const toTime = endDate
      ? new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), 23, 59, 59, 999).getTime()
      : null;

    allRawTransactions.forEach((tx) => {
      const txTime = tx.rawDate || parseDate(tx.date);
      const t = txTime ? txTime.getTime() : null;
      const isBefore = fromTime !== null && t !== null && t < fromTime;

      if (isBefore) {
        opBal += (tx.debit - tx.credit);
      } else {
        // Undated entries stay visible, entries after the period end are excluded
        const isInRange = toTime === null || t === null || t <= toTime;

        if (isInRange) {
          inRangeList.push(tx);
        }
      }
    });

    let running = opBal;
    let sumDebit = 0;
    let sumCredit = 0;

    const computed = inRangeList.map((tx) => {
      running += (tx.debit - tx.credit);
      sumDebit += tx.debit;
      sumCredit += tx.credit;
      return {
        ...tx,
        balance: running,
      };
    });

    // Apply Navbar Search Query Filter
    const searched = computed.filter((tx) => {
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        (tx.name && tx.name.toLowerCase().includes(q)) ||
        (tx.refNo && tx.refNo.toLowerCase().includes(q)) ||
        (tx.type && tx.type.toLowerCase().includes(q)) ||
        (tx.date && tx.date.toLowerCase().includes(q)) ||
        (tx.notes && tx.notes.toLowerCase().includes(q))
      );
    });

    return {
      currentTransactions: searched,
      openingBalance: opBal,
      totals: {
        debit: sumDebit,
        credit: sumCredit,
        net: sumDebit - sumCredit,
      },
      closingBalance: running,
    };
  }, [allRawTransactions, startDate, endDate, searchTerm, selectedAccount]);

  // Statement as a document (Preview, Print and PDF)
  const handleOpenStatement = () => {
    if (!selectedAccount) {
      alert('Please select an account to print its statement.');
      return;
    }
    const money = (v) => ({ text: Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), align: 'right' });
    const side = (v) => (v > 0 ? money(v) : { text: '—', align: 'right' });
    setStatementDoc(tableDocument({
      title: 'Account Statement',
      documentKey: 'account_statement',
      filters: [['Account', selectedAccount], ['Period', `${fromDate} – ${toDate}`]],
      summary: [
        { label: 'Opening Balance', value: `₹ ${money(openingBalance).text}` },
        { label: 'Total Debit', value: `₹ ${money(totals.debit).text}` },
        { label: 'Total Credit', value: `₹ ${money(totals.credit).text}` },
        { label: 'Closing Balance', value: `₹ ${money(closingBalance).text}` },
      ],
      columns: ['Date', 'Type', 'Ref No', 'Particulars', { label: 'Debit (₹)', align: 'right' }, { label: 'Credit (₹)', align: 'right' }, { label: 'Balance (₹)', align: 'right' }],
      rows: [
        [fromDate, 'Opening', '—', 'Opening Balance B/F', side(0), side(0), money(openingBalance)],
        ...currentTransactions.map((tx) => [tx.date, tx.type, tx.refNo, tx.name, side(tx.debit), side(tx.credit), money(tx.balance)]),
      ],
      footRows: [
        ['Totals', '', '', '', money(totals.debit), money(totals.credit), money(closingBalance)],
      ],
      description: `Closing balance in words: ${numberToWordsInINR(Math.abs(closingBalance))}${closingBalance >= 0 ? ' (Dr)' : ' (Cr)'}`,
    }));
  };

  // Export to Excel / CSV
  const handleExportExcel = () => {
    if (!selectedAccount) {
      alert('Please select an account to export statement.');
      return;
    }

    const rows = [
      ['TAXZILLA STATEMENT OF ACCOUNT'],
      [`Firm: ${DEFAULT_PROFILE.businessName || 'Taxzilla Accounts & Billing'}`],
      [`Account: ${selectedAccount}`],
      [`Period: ${period} (${fromDate} To ${toDate})`],
      [`Opening Balance: INR ${openingBalance.toFixed(2)}`],
      [],
      ['Date', 'Type', 'Voucher / Ref No', 'Particulars / Offsetting Account', 'Debit (INR)', 'Credit (INR)', 'Running Balance (INR)'],
      ...currentTransactions.map((tx) => [
        `"${tx.date}"`,
        `"${tx.type}"`,
        `"${tx.refNo}"`,
        `"${(tx.name || '').replace(/"/g, '""')}"`,
        `"${tx.debit > 0 ? tx.debit.toFixed(2) : '0.00'}"`,
        `"${tx.credit > 0 ? tx.credit.toFixed(2) : '0.00'}"`,
        `"${tx.balance.toFixed(2)}"`,
      ]),
      [],
      ['TOTALS', '', '', '', totals.debit.toFixed(2), totals.credit.toFixed(2), closingBalance.toFixed(2)],
      [`Closing Balance: INR ${closingBalance.toFixed(2)}`],
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      rows
        .map((e) =>
          Array.isArray(e)
            ? e
                .map((cell) => {
                  const str = String(cell ?? '');
                  return str.includes(',') || str.includes('"')
                    ? `"${str.replace(/"/g, '""')}"`
                    : str;
                })
                .join(',')
            : e
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Statement_${selectedAccount.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date()
        .toISOString()
        .slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Quick Account Selection Handler
  const handleQuickSelect = (accName) => {
    setSelectedAccount(accName);
    setIsAccountDropdownOpen(false);
  };

  return (
    <div className="flex-1 bg-slate-100/60 flex flex-col font-sans overflow-hidden min-h-0 relative">
      {/* 1. Top Navbar Header */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => setSearchTerm(e.target.value)}
        searchPlaceholder="Search Account Statement Transactions..."
        onNavigateToSale={onNavigateToCreateSale}
      />

      {/* 2. Main Page Content Container */}
      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
        {/* Sub Title Bar */}
        <PageSectionHeader
          icon={ScrollText}
          title="Account Statement"
          badge={<>
            {selectedAccount && (
              <span className="text-xs font-bold text-[#753c8d] bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200">
                {selectedAccount}
              </span>
            )}
          </>}
          description="Detailed double-entry ledger statement showing debit, credit, and progressive running balance"
          actions={<>
            {/* PDF Button */}
            <button
              type="button"
              onClick={handleOpenStatement}
              className="bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 font-bold text-xs px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
              title="Export PDF / Print Statement"
            >
              <FileText className="w-3.5 h-3.5 text-rose-600" />
              <span>PDF</span>
            </button>

            {/* XLS / Excel Button */}
            <button
              type="button"
              onClick={handleExportExcel}
              className="bg-emerald-50 border border-emerald-200 text-emerald-600 hover:bg-emerald-100 font-bold text-xs px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
              title="Export Excel / CSV Statement"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel</span>
            </button>
          </>}
          className="shrink-0"
        />

        {/* 3. Filter Bar & Account Search Dropdown */}
        <div className="bg-white border border-slate-200/90 rounded-2xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs select-none shrink-0">
          <div className="flex items-center gap-4 flex-wrap">
            {/* Period Selection (shared filter: presets + calendar / typed custom range) */}
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Period :</span>
              <DatePeriodFilter
                filterPeriod={period}
                setFilterPeriod={setPeriod}
                dateRange={dateRange}
                setDateRange={setDateRange}
                startDate={startDate}
                setStartDate={setStartDate}
                endDate={endDate}
                setEndDate={setEndDate}
                allPeriodLabel={ALL_TIME_LABEL}
              />
            </div>
          </div>

          {/* Right Side: Opening Balance & Search Account Field */}
          <div className="flex items-center gap-4 sm:gap-6 flex-wrap w-full sm:w-auto justify-between sm:justify-end">
            <span className="text-slate-500 font-medium">
              Opening Balance:{' '}
              <strong className="text-slate-900 font-mono font-bold">
                ₹ {openingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </span>

            {/* Interactive Search Accounts Dropdown Container */}
            <div ref={dropdownRef} className="relative w-full sm:w-72">
              <div
                onClick={() => setIsAccountDropdownOpen(!isAccountDropdownOpen)}
                className="bg-slate-50 border border-purple-300 rounded-xl px-3 py-1.5 flex items-center justify-between cursor-pointer shadow-2xs hover:border-[#753c8d] hover:bg-white transition"
              >
                <div className="flex items-center gap-2 truncate">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-semibold text-slate-800 truncate">
                    {selectedAccount || 'Search Accounts'}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {selectedAccount && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedAccount(null);
                      }}
                      className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                      title="Clear account selection"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
              </div>

              {/* Categorized Dropdown List */}
              {isAccountDropdownOpen && (
                <div className="absolute right-0 top-10 z-50 bg-white border border-slate-200 rounded-xl shadow-2xl w-full sm:w-80 max-h-96 overflow-y-auto animate-in fade-in duration-150">
                  <div className="p-2 border-b border-slate-200 sticky top-0 bg-white z-10">
                    <div className="relative flex items-center">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search accounts or ledgers..."
                        value={accountSearchQuery}
                        onChange={(e) => setAccountSearchQuery(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs outline-none focus:bg-white focus:border-[#753c8d]"
                        autoFocus
                      />
                    </div>
                  </div>

                  <div className="p-2 space-y-3 text-xs">
                    {accountCategories.map((cat) => {
                      const filtered = cat.items.filter((item) =>
                        item.toLowerCase().includes(accountSearchQuery.toLowerCase())
                      );
                      if (filtered.length === 0) return null;

                      return (
                        <div key={cat.categoryName} className="space-y-1">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block px-2">
                            {cat.categoryName}
                          </span>
                          <div className="space-y-0.5">
                            {filtered.map((item) => (
                              <div
                                key={item}
                                onClick={() => {
                                  setSelectedAccount(item);
                                  setIsAccountDropdownOpen(false);
                                }}
                                className={`px-3 py-1.5 rounded-lg cursor-pointer transition flex items-center justify-between ${
                                  selectedAccount === item
                                    ? 'bg-purple-50 text-[#753c8d] font-bold'
                                    : 'hover:bg-slate-100 text-slate-700 font-medium'
                                }`}
                              >
                                <span>{item}</span>
                                {selectedAccount === item && (
                                  <Check className="w-3.5 h-3.5 text-[#753c8d]" />
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4. Main Transactions Display Area */}
        <div className="flex-1 flex flex-col space-y-4 min-h-0">
        {/* If an account is selected, show Summary Cards */}
        {selectedAccount && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider">Opening Balance</span>
                <Landmark className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-xl font-black text-slate-800 tracking-tight font-mono">
                ₹ {openingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">Balance prior to {fromDate}</p>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Total Debit (Inflow / Dr)</span>
                <ArrowDownRight className="w-4 h-4 text-blue-600" />
              </div>
              <p className="text-xl font-black text-blue-600 tracking-tight font-mono">
                ₹ {totals.debit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-blue-500 font-medium mt-0.5">Total debited to this account</p>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Total Credit (Outflow / Cr)</span>
                <ArrowUpRight className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl font-black text-emerald-600 tracking-tight font-mono">
                ₹ {totals.credit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-emerald-500 font-medium mt-0.5">Total credited from this account</p>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700">Closing Balance</span>
                <TrendingUp className="w-4 h-4 text-[#753c8d]" />
              </div>
              <p className="text-xl font-black text-[#753c8d] tracking-tight font-mono">
                ₹ {closingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-purple-600 font-medium mt-0.5">
                Net ledger balance as of {toDate}
              </p>
            </div>
          </div>
        )}

        {/* Heading: TRANSACTIONS */}
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-400 tracking-wider uppercase">
            TRANSACTIONS {selectedAccount ? `(${currentTransactions.length})` : ''}
          </h2>
          {selectedAccount && (
            <span className="text-xs font-semibold text-slate-500">
              Showing statement for: <strong className="text-slate-800">{selectedAccount}</strong>
            </span>
          )}
        </div>

        {/* Empty State when no account selected */}
        {!selectedAccount ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center my-auto bg-white border border-slate-200 rounded-2xl p-8 shadow-xs">
            <div className="space-y-4 max-w-md flex flex-col items-center">
              <div className="w-20 h-20 bg-purple-50 rounded-full flex items-center justify-center border border-purple-200 shadow-2xs">
                <Layers className="w-10 h-10 text-[#753c8d]" />
              </div>

              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Transactions will appear here
                </h3>
                <p className="text-xs text-slate-500 font-medium italic mt-1">
                  "Please search the account to get transactions."
                </p>
              </div>

              {/* Quick Account Chips */}
              <div className="pt-2">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {[
                    'Cash',
                    'Sales Account',
                    'INTEREST RECEIVABLE',
                    'Bank Account',
                    'Rent Expense',
                    'Input GST',
                  ].map((quickAcc) => (
                    <button
                      key={quickAcc}
                      type="button"
                      onClick={() => handleQuickSelect(quickAcc)}
                      className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 hover:bg-[#753c8d] hover:text-white text-slate-700 border border-slate-200 transition cursor-pointer"
                    >
                      {quickAcc}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : statementPending ? (
          <div className="flex-1 flex items-center justify-center bg-white border border-slate-200 rounded-2xl p-10 shadow-xs" role="status" data-testid="account-statement-loading">
            <p className="text-xs text-slate-500">Loading statement…</p>
          </div>
        ) : currentTransactions.length === 0 ? (
          /* Empty Transactions State for selected account */
          <div className="flex-1 flex flex-col items-center justify-center text-center bg-white border border-slate-200 rounded-2xl p-10 shadow-xs">
            <div className="space-y-3 max-w-sm flex flex-col items-center">
              <div className="w-16 h-16 bg-purple-50 rounded-full flex items-center justify-center border border-purple-200 mb-1">
                <Layers className="w-8 h-8 text-[#753c8d]" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">
                No Transactions for {selectedAccount}
              </h3>
              <p className="text-xs text-slate-500">
                There are no ledger transactions recorded in this date range ({fromDate} to {toDate}).
              </p>
              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={showAllTime}
                  className="text-xs font-bold text-[#753c8d] bg-purple-50 hover:bg-purple-100 border border-purple-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
                >
                  View All Time
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSelect('Cash')}
                  className="text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
                >
                  View Cash Statement
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* TRANSACTIONS TABLE WHEN ACCOUNT HAS DATA */
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs flex-1 flex flex-col min-h-0">
            <div className="p-3.5 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-slate-500 font-normal">Account:</span>
                <span className="font-extrabold text-[#753c8d]">{selectedAccount}</span>
              </div>
              <span className="text-slate-500 text-[11px]">
                Period: <strong>{fromDate}</strong> To <strong>{toDate}</strong>
              </span>
            </div>

            <div className="overflow-x-auto flex-1 min-h-0">
              <table className="w-full text-left text-xs border-collapse min-w-[850px]">
                <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-bold text-[10px] uppercase tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="p-3 w-28">DATE</th>
                    <th className="p-3 w-32">TYPE</th>
                    <th className="p-3 w-32">REF NO</th>
                    <th className="p-3">PARTICULARS / OFFSET ACCOUNT</th>
                    <th className="p-3 w-36 text-right">DEBIT (₹)</th>
                    <th className="p-3 w-36 text-right">CREDIT (₹)</th>
                    <th className="p-3 w-40 text-right">RUNNING BALANCE (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {/* Opening Balance Row */}
                  <tr className="bg-slate-50/70 font-semibold text-slate-500 italic">
                    <td className="p-3 font-mono text-[11px]">{fromDate}</td>
                    <td className="p-3">
                      <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                        Opening
                      </span>
                    </td>
                    <td className="p-3 font-mono text-[11px]">—</td>
                    <td className="p-3 font-bold text-slate-700">Opening Balance B/F</td>
                    <td className="p-3 text-right font-mono">—</td>
                    <td className="p-3 text-right font-mono">—</td>
                    <td className="p-3 text-right font-mono font-bold text-slate-800">
                      ₹ {openingBalance.toFixed(2)}
                    </td>
                  </tr>

                  {/* Transaction Rows */}
                  {currentTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50 transition">
                      <td className="p-3 text-slate-600 font-mono text-[11px] whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            tx.type.includes('Sale')
                              ? 'bg-purple-50 text-[#753c8d] border-purple-200'
                              : tx.type.includes('Purchase')
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : tx.type.includes('Payment-In') || tx.type.includes('Received')
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : tx.type.includes('Payment-Out') || tx.type.includes('Made')
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : tx.type.includes('Journal')
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {tx.type}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-slate-700 font-bold whitespace-nowrap">
                        {tx.refNo}
                      </td>
                      <td className="p-3 font-bold text-slate-900">
                        <div>{tx.name}</div>
                        {tx.notes && tx.notes !== tx.name && (
                          <div className="text-[10px] text-slate-400 font-normal italic">
                            {tx.notes}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right font-bold text-blue-600 font-mono">
                        {tx.debit > 0 ? tx.debit.toFixed(2) : '-'}
                      </td>
                      <td className="p-3 text-right font-bold text-emerald-600 font-mono">
                        {tx.credit > 0 ? tx.credit.toFixed(2) : '-'}
                      </td>
                      <td className="p-3 text-right font-extrabold text-slate-900 font-mono">
                        ₹ {tx.balance.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-black text-xs text-slate-900 border-t-2 border-slate-300">
                    <td colSpan={4} className="p-3 text-right uppercase">
                      TOTAL FOR PERIOD:
                    </td>
                    <td className="p-3 text-right font-mono text-blue-700">
                      ₹ {totals.debit.toFixed(2)}
                    </td>
                    <td className="p-3 text-right font-mono text-emerald-700">
                      ₹ {totals.credit.toFixed(2)}
                    </td>
                    <td className="p-3 text-right font-mono text-[#753c8d]">
                      ₹ {closingBalance.toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
        </div>
      </div>

      {statementDoc && <ReportPreviewModal doc={statementDoc} onClose={closeStatement} />}
    </div>
  );
}
