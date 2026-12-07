import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  Calendar,
  CheckCircle,
  ChevronDown,
  Filter,
  MoreVertical,
  Search,
  ShoppingBag,
  Trash2,
  X,
  Banknote
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCurrencySymbol } from '../../../hooks/useFirmSettings';
import accountsStorage from '../../../utils/accountsStorage';
import { formatDateDisplay } from '../../../utils/dateUtils';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

const mapBackendCheque = (c) => ({
  id: c.id,
  sourceType: c.sourceType || 'PAYMENT',
  type: c.type || 'Payment-In',
  name: c.partyName || 'Party',
  refNo: c.refNo || '—',
  date: c.date ? formatDateDisplay(c.date) : '',
  rawDate: c.date || '',
  amount: Number(c.amount || 0),
  status: c.status || 'Open',
  bankAccountId: c.bankAccountId || null,
  bank: c.bankName || '',
  depositDate: c.depositDate ? formatDateDisplay(c.depositDate) : '',
});

export default function ChequesView({
  onNavigateToRoute,
  onNavigateToPos,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToSettings
}) {
  const currencySymbol = useCurrencySymbol();
  const [searchTerm, setSearchTerm] = useState('');
  const [showSearchInput, setShowSearchInput] = useState(false);
  const [cheques, setCheques] = useState([]);
  const [bankAccounts, setBankAccounts] = useState(() => accountsStorage.getBankAccounts?.() || []);
  const [loadState, setLoadState] = useState({ loading: true, error: null });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Toast notification
  const [toastMessage, setToastMessage] = useState('');
  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Deposit Modal State
  const [depositModalRow, setDepositModalRow] = useState(null);
  const [depositBankId, setDepositBankId] = useState('');
  const [depositDate, setDepositDate] = useState(() => formatDateDisplay(new Date()));

  const loadCheques = useCallback(async () => {
    setLoadState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const [rows] = await Promise.all([
        accountsStorage.listCheques(),
        accountsStorage.syncFromBackend().catch(() => []),
      ]);
      setCheques((rows || []).map(mapBackendCheque));
      const banks = (accountsStorage.getBankAccounts?.() || []).filter((a) => a && a.type === 'BANK');
      setBankAccounts(banks);
      setDepositBankId((prev) => (prev && banks.some((b) => String(b.id) === String(prev)) ? prev : banks[0]?.id || ''));
      setLoadState({ loading: false, error: null });
    } catch (err) {
      setLoadState({ loading: false, error: err?.message || 'Could not load cheque records' });
    }
  }, []);

  useEffect(() => {
    loadCheques();
    const handleRefresh = () => {
      loadCheques();
    };
    const handleAccountsSync = () => {
      const banks = (accountsStorage.getBankAccounts?.() || []).filter((a) => a && a.type === 'BANK');
      setBankAccounts(banks);
    };
    window.addEventListener('taxzilla_active_firm_changed', handleRefresh);
    window.addEventListener('taxzilla_sales_data_updated', handleRefresh);
    window.addEventListener(accountsStorage.EVENT_NAME, handleAccountsSync);
    return () => {
      window.removeEventListener('taxzilla_active_firm_changed', handleRefresh);
      window.removeEventListener('taxzilla_sales_data_updated', handleRefresh);
      window.removeEventListener(accountsStorage.EVENT_NAME, handleAccountsSync);
    };
  }, [loadCheques]);

  const openDepositModal = (row) => {
    const banks = (accountsStorage.getBankAccounts?.() || []).filter((a) => a && a.type === 'BANK');
    setBankAccounts(banks);
    setDepositBankId(
      row?.bankAccountId && banks.some((b) => String(b.id) === String(row.bankAccountId))
        ? String(row.bankAccountId)
        : banks[0]?.id || ''
    );
    setDepositDate(formatDateDisplay(new Date()));
    setDepositModalRow(row);
  };

  // Active Action Menu Dropdown State
  const [activeMenuId, setActiveMenuId] = useState(null);

  // Sorting State
  const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'desc' });

  // Column Filtering State
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});

  // Double tap detection for touch devices
  const lastTapRef = useRef(0);

  // Handler to open POS page
  const handleOpenPos = (row) => {
    triggerToast(`Opening POS Page for ${row?.name || 'Sale'}...`);
    if (onNavigateToPos) {
      onNavigateToPos();
    } else if (onNavigateToRoute) {
      onNavigateToRoute('taxzilla-pos');
    }
  };

  const handleTouchEnd = (row) => {
    const now = Date.now();
    if (lastTapRef.current && now - lastTapRef.current < 350) {
      handleOpenPos(row);
    }
    lastTapRef.current = now;
  };

  // Sort handler
  const handleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
  };

  // Deposit Confirmation Handler
  const handleConfirmDeposit = async () => {
    if (!depositModalRow) return;
    if (!depositBankId) {
      triggerToast('Please add/select a bank account first.');
      return;
    }
    setIsSubmitting(true);
    try {
      const updated = await accountsStorage.depositCheque(depositModalRow.id, {
        sourceType: depositModalRow.sourceType,
        bankAccountId: depositBankId,
        depositDate,
      });
      const mapped = mapBackendCheque(updated);
      setCheques((prev) => prev.map((item) => (String(item.id) === String(mapped.id) ? mapped : item)));
      const selectedBank = bankAccounts.find((b) => String(b.id) === String(depositBankId));
      triggerToast(`Cheque of ${currencySymbol} ${depositModalRow.amount.toLocaleString('en-IN')} deposited to ${selectedBank?.name || mapped.bank || 'Bank Account'}!`);
      setDepositModalRow(null);
    } catch (err) {
      triggerToast(err?.message || 'Failed to deposit cheque');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Mark as Cleared
  const handleMarkAsCleared = async (row) => {
    try {
      const updated = await accountsStorage.updateChequeStatus(row.id, {
        sourceType: row.sourceType,
        status: 'CLEARED',
      });
      const mapped = mapBackendCheque(updated);
      setCheques((prev) => prev.map((item) => (String(item.id) === String(mapped.id) ? mapped : item)));
      triggerToast('Cheque marked as Cleared!');
    } catch (err) {
      triggerToast(err?.message || 'Failed to update cheque status');
    } finally {
      setActiveMenuId(null);
    }
  };

  // Delete transaction
  const handleDelete = async (row) => {
    if (!window.confirm('Are you sure you want to delete this cheque record?')) return;
    try {
      await accountsStorage.deleteCheque(row.id, row.sourceType);
      setCheques((prev) => prev.filter((item) => String(item.id) !== String(row.id)));
      triggerToast('Cheque record deleted');
    } catch (err) {
      triggerToast(err?.message || 'Failed to delete cheque record');
    } finally {
      setActiveMenuId(null);
    }
  };

  // Filtered Items
  const filteredCheques = useMemo(() => {
    return cheques.filter((item) => {
      // Global Search
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matches =
          (item.name || '').toLowerCase().includes(q) ||
          (item.type || '').toLowerCase().includes(q) ||
          (item.refNo || '').toLowerCase().includes(q) ||
          (item.status || '').toLowerCase().includes(q) ||
          String(item.amount || '').includes(q);
        if (!matches) return false;
      }

      // Column Filters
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

        const cellRaw = item[col];
        const cellStr = String(cellRaw || '').toLowerCase();
        const searchVal = String(value || '').toLowerCase();
        const catLower = String(category || '').toLowerCase();

        if (catLower === 'in' || hasSelected) {
          const allowed = selectedValues || String(value).split(',').map((s) => s.trim().toLowerCase());
          if (!allowed.some((v) => cellStr.includes(String(v).toLowerCase()))) {
            return false;
          }
        } else if (col === 'amount') {
          const numCell = parseFloat(item.amount) || 0;
          const minBound = hasMin ? parseFloat(filterObj.min) || 0 : (hasValue ? parseFloat(value) || 0 : -Infinity);
          const maxBound = hasMax ? parseFloat(filterObj.max) || Infinity : (hasToValue ? parseFloat(toValue) || Infinity : Infinity);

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
  }, [cheques, searchTerm, colFilters]);

  // Sorted Items
  const sortedCheques = useMemo(() => {
    if (!sortConfig.key) return filteredCheques;
    return [...filteredCheques].sort((a, b) => {
      let aVal = a[sortConfig.key];
      let bVal = b[sortConfig.key];

      if (sortConfig.key === 'amount') {
        aVal = parseFloat(aVal) || 0;
        bVal = parseFloat(bVal) || 0;
      } else if (sortConfig.key === 'date') {
        aVal = new Date(a.rawDate || a.date).getTime() || 0;
        bVal = new Date(b.rawDate || b.date).getTime() || 0;
      } else {
        aVal = String(aVal || '').toLowerCase();
        bVal = String(bVal || '').toLowerCase();
      }

      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredCheques, sortConfig]);

  return (
    <div className="flex-1 bg-white flex flex-col font-sans overflow-hidden select-none">
      {/* 1. TOP NAVBAR */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => setSearchTerm(e.target.value)}
        searchPlaceholder="Search Transactions"
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
        onNavigateToSettings={onNavigateToSettings}
      />

      {/* 2. CHEQUE DETAILS HEADER  */}
      <div className="px-3 sm:px-6 pt-3 shrink-0">
      <PageSectionHeader
        icon={Banknote}
        title="Cheque Details"
        description="Track open and closed cheques you have received or issued."
        actions={<>
        <button
          type="button"
          onClick={() => triggerToast('Cheque Options')}
          className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
        </>}
        className="shrink-0"
      />
      </div>

      {/* 3. TRANSACTIONS SUB-HEADER */}
      <div className="px-6 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-700">Transactions</span>
          <span className="text-[10px] font-bold text-slate-400 bg-slate-200/60 px-1.5 py-0.5 rounded">
            {sortedCheques.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {showSearchInput ? (
            <div className="relative flex items-center animate-in fade-in duration-150">
              <input
                type="text"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter transactions..."
                className="w-48 bg-white border border-slate-300 rounded-md pl-2 pr-6 py-1 text-xs outline-none focus:border-sky-500 font-medium"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setShowSearchInput(false);
                }}
                className="absolute right-1.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowSearchInput(true)}
              className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 rounded transition cursor-pointer"
              title="Search transactions"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 4. MAIN TRANSACTIONS TABLE */}
      <div className="flex-1 overflow-auto bg-white">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none">
              {/* Type */}
              <th className="py-2.5 px-4 font-semibold text-slate-600 w-36 relative">
                <div className="flex items-center justify-between gap-1">
                  <span className="cursor-pointer" onClick={() => handleSort('type')}>
                    Type
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveFilterCol(activeFilterCol === 'type' ? null : 'type');
                    }}
                    className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                      colFilters.type ? 'text-sky-600' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'type' && (
                  <CommonTableColumnFilter
                    columnKey="type"
                    title="Type"
                    filterType="multiselect"
                    options={['Sale', 'POS Sale', 'Purchase', 'Payment-In', 'Payment-Out', 'Credit Note', 'Debit Note', 'Expense']}
                    currentFilter={colFilters.type}
                    onApply={(filterObj) => setColFilters({ ...colFilters, type: filterObj })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.type;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
              </th>

              {/* Name */}
              <th className="py-2.5 px-4 font-semibold text-slate-600 min-w-[180px] relative">
                <div className="flex items-center justify-between gap-1">
                  <span className="cursor-pointer" onClick={() => handleSort('name')}>
                    Name
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveFilterCol(activeFilterCol === 'name' ? null : 'name');
                    }}
                    className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                      colFilters.name ? 'text-sky-600' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'name' && (
                  <CommonTableColumnFilter
                    columnKey="name"
                    title="Name"
                    filterType="text"
                    currentFilter={colFilters.name}
                    onApply={(filterObj) => setColFilters({ ...colFilters, name: filterObj })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.name;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
              </th>

              {/* Ref No. */}
              <th className="py-2.5 px-4 font-semibold text-slate-600 w-36 relative">
                <div className="flex items-center justify-between gap-1">
                  <span className="cursor-pointer" onClick={() => handleSort('refNo')}>
                    Ref No.
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveFilterCol(activeFilterCol === 'refNo' ? null : 'refNo');
                    }}
                    className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                      colFilters.refNo ? 'text-sky-600' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'refNo' && (
                  <CommonTableColumnFilter
                    columnKey="refNo"
                    title="Ref No."
                    filterType="text"
                    currentFilter={colFilters.refNo}
                    onApply={(filterObj) => setColFilters({ ...colFilters, refNo: filterObj })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.refNo;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
              </th>

              {/* Transaction Date */}
              <th className="py-2.5 px-4 font-semibold text-slate-600 min-w-[180px] relative">
                <div className="flex items-center justify-between gap-1">
                  <div
                    className="flex items-center gap-1 cursor-pointer hover:text-slate-900"
                    onClick={() => handleSort('date')}
                  >
                    <span>Transaction Date</span>
                    {sortConfig.key === 'date' ? (
                      sortConfig.direction === 'asc' ? (
                        <ArrowUp className="w-3 h-3 text-sky-600" />
                      ) : (
                        <ArrowDown className="w-3 h-3 text-sky-600" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveFilterCol(activeFilterCol === 'date' ? null : 'date');
                    }}
                    className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                      colFilters.date ? 'text-sky-600' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'date' && (
                  <CommonTableColumnFilter
                    columnKey="date"
                    title="Transaction Date"
                    filterType="date"
                    currentFilter={colFilters.date}
                    onApply={(filterObj) => setColFilters({ ...colFilters, date: filterObj })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.date;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
              </th>

              {/* Amount */}
              <th className="py-2.5 px-4 font-semibold text-slate-600 w-36 text-right relative">
                <div className="flex items-center justify-end gap-1">
                  <span className="cursor-pointer" onClick={() => handleSort('amount')}>
                    Amount
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveFilterCol(activeFilterCol === 'amount' ? null : 'amount');
                    }}
                    className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                      colFilters.amount ? 'text-sky-600' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'amount' && (
                  <CommonTableColumnFilter
                    columnKey="amount"
                    title="Amount"
                    filterType="number"
                    currentFilter={colFilters.amount}
                    onApply={(filterObj) => setColFilters({ ...colFilters, amount: filterObj })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.amount;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
              </th>

              {/* Status */}
              <th className="py-2.5 px-4 font-semibold text-slate-600 w-28 text-left relative">
                <div className="flex items-center justify-between gap-1">
                  <span className="cursor-pointer" onClick={() => handleSort('status')}>
                    Status
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveFilterCol(activeFilterCol === 'status' ? null : 'status');
                    }}
                    className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                      colFilters.status ? 'text-sky-600' : 'text-slate-400'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'status' && (
                  <CommonTableColumnFilter
                    columnKey="status"
                    title="Status"
                    filterType="multiselect"
                    options={['Open', 'Deposited', 'Cleared', 'Bounced']}
                    currentFilter={colFilters.status}
                    onApply={(filterObj) => setColFilters({ ...colFilters, status: filterObj })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.status;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
              </th>

              {/* Action */}
              <th className="py-2.5 px-4 font-semibold text-slate-600 w-28 text-left">
                Action
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {sortedCheques.map((row, idx) => (
              <tr
                key={`${row.id != null ? row.id : 'chq'}-${idx}`}
                onDoubleClick={() => handleOpenPos(row)}
                onTouchEnd={() => handleTouchEnd(row)}
                className="hover:bg-sky-50/50 transition cursor-pointer select-none group"
                title="Double-click or double-tap to open POS page"
              >
                {/* Type */}
                <td className="py-3 px-4 text-slate-700 font-medium whitespace-nowrap">
                  {row.type}
                </td>

                {/* Name */}
                <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap group-hover:text-sky-600 transition-colors">
                  {row.name}
                </td>

                {/* Ref No. */}
                <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                  {row.refNo}
                </td>

                {/* Transaction Date */}
                <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                  {row.date}
                </td>

                {/* Amount */}
                <td className="py-3 px-4 text-right font-black text-slate-900 whitespace-nowrap">
                  {currencySymbol} {Number(row.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>

                {/* Status */}
                <td className="py-3 px-4 whitespace-nowrap">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                      row.status === 'Open'
                        ? 'text-slate-700 font-semibold'
                        : row.status === 'Deposited'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : row.status === 'Bounced'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {row.status}
                  </span>
                </td>

                {/* Action Column */}
                <td className="py-3 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-3">
                    {row.status === 'Open' ? (
                      <button
                        type="button"
                        onClick={() => openDepositModal(row)}
                        className="text-sky-600 hover:text-sky-800 font-semibold text-xs hover:underline cursor-pointer"
                      >
                        Deposit
                      </button>
                    ) : (
                      <span className="text-slate-400 text-xs font-medium">
                        {row.bank ? `${row.status} · ${row.bank}` : row.status}
                      </span>
                    )}

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setActiveMenuId(activeMenuId === row.id ? null : row.id)}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                        title="More Actions"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>

                      {/* Dropdown Menu */}
                      {activeMenuId === row.id && (
                        <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded-lg shadow-xl py-1 z-30 font-medium text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMenuId(null);
                              handleOpenPos(row);
                            }}
                            className="w-full text-left px-3 py-2 text-sky-600 hover:bg-sky-50 flex items-center gap-2 cursor-pointer font-bold"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Open POS Page</span>
                          </button>

                          {row.status === 'Open' && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                openDepositModal(row);
                              }}
                              className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                            >
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Deposit Cheque</span>
                            </button>
                          )}

                          {row.status !== 'Cleared' && (
                            <button
                              type="button"
                              onClick={() => handleMarkAsCleared(row)}
                              className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                            >
                              <CheckCircle className="w-3.5 h-3.5 text-blue-600" />
                              <span>Mark as Cleared</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDelete(row)}
                            className="w-full text-left px-3 py-2 text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer border-t border-slate-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {loadState.error && (
          <div role="alert" className="mx-6 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center justify-between">
            <span>Could not load cheques: {loadState.error}</span>
            <button type="button" onClick={loadCheques} className="font-bold underline cursor-pointer">Retry</button>
          </div>
        )}

        {loadState.loading && sortedCheques.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-xs" role="status">
            Loading cheques…
          </div>
        ) : sortedCheques.length === 0 && (
          <div className="py-16 text-center text-slate-400 text-xs">
            No cheques found matching current filters.
          </div>
        )}
      </div>

      {/* 5. DEPOSIT CHEQUE MODAL */}
      {depositModalRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-200 animate-in fade-in duration-100">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">Deposit Cheque</h3>
              <button
                type="button"
                onClick={() => setDepositModalRow(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Party / Name:</span>
                  <span className="font-bold text-slate-800">{depositModalRow.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Cheque Amount:</span>
                  <span className="font-black text-slate-900">
                    {currencySymbol} {Number(depositModalRow.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Deposit To Bank Account</label>
                <div className="relative">
                  <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                  <select
                    value={depositBankId}
                    onChange={(e) => setDepositBankId(e.target.value)}
                    disabled={bankAccounts.length === 0}
                    className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-7 py-2 text-xs font-semibold text-slate-800 outline-none appearance-none cursor-pointer focus:border-sky-500 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    {bankAccounts.length === 0 ? (
                      <option value="">No bank accounts found</option>
                    ) : (
                      bankAccounts.map((bank) => (
                        <option key={bank.id} value={bank.id}>
                          {bank.name}{bank.bank && bank.bank !== bank.name ? ` (${bank.bank})` : ''}
                        </option>
                      ))
                    )}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Deposit Date</label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={depositDate}
                    onChange={(e) => setDepositDate(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDepositModalRow(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-600 font-bold rounded-lg hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || bankAccounts.length === 0}
                  onClick={handleConfirmDeposit}
                  className="bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-bold px-5 py-2 rounded-lg shadow-sm transition cursor-pointer"
                >
                  {isSubmitting ? 'Depositing…' : 'Confirm Deposit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs font-bold px-4 py-2.5 rounded-lg shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom duration-200">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
