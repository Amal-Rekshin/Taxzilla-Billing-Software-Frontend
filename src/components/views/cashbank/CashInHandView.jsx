import { Calendar, Plus, X, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { formatDateDisplay } from '../../../utils/dateUtils';
import { useCurrencySymbol } from '../../../hooks/useFirmSettings';
import useIsMobile from '../../../hooks/useIsMobile';
import accountsStorage from '../../../utils/accountsStorage';
import { summarizeExpenseText } from '../../../utils/expenseDescription';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function CashInHandView({
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToSettings,
}) {
  const currencySymbol = useCurrencySymbol();
  const isMobile = useIsMobile();
  const location = useLocation();
  const [searchTerm, setSearchTerm] = useState('');
  const [cashBalance, setCashBalance] = useState(0);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadState, setLoadState] = useState({ loading: true, error: null });
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  // Modal State
  const [adjustmentType, setAdjustmentType] = useState('add'); // 'add' or 'reduce'
  const [amount, setAmount] = useState('');
  const [adjustmentDate, setAdjustmentDate] = useState(() => formatDateDisplay(new Date()));
  const [description, setDescription] = useState('');

  const mapSummaryEntries = (summary) =>
    (summary?.entries || []).map((entry) => ({
      id: entry.id,
      type: entry.type || (entry.direction === 'OUT' ? 'Reduce Cash' : 'Add Cash'),
      direction: entry.direction === 'OUT' ? 'OUT' : 'IN',
      amount: Number(entry.amount || 0),
      balanceAfter: Number(entry.balanceAfter ?? summary?.cashBalance ?? 0),
      date: entry.date ? formatDateDisplay(entry.date) : '',
      // Expense entries from an older backend carry the saved expense form (JSON) as their description.
      description: summarizeExpenseText(entry.description, '') || entry.referenceNo || 'Cash Transaction',
      referenceNo: entry.referenceNo || '',
    }));

  const loadCashSummary = useCallback(async () => {
    setLoadState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const summary = await accountsStorage.getCashInHand();
      setCashBalance(Number(summary.cashBalance || 0));
      setHistory(mapSummaryEntries(summary));
      setLoadState({ loading: false, error: null });
    } catch (err) {
      setLoadState({ loading: false, error: err?.message || 'Could not load Cash In Hand records' });
    }
  }, []);

  useEffect(() => {
    loadCashSummary();
    const handleRefresh = () => {
      loadCashSummary();
    };
    window.addEventListener('taxzilla_active_firm_changed', handleRefresh);
    window.addEventListener('taxzilla_sales_data_updated', handleRefresh);
    return () => {
      window.removeEventListener('taxzilla_active_firm_changed', handleRefresh);
      window.removeEventListener('taxzilla_sales_data_updated', handleRefresh);
    };
  }, [loadCashSummary]);

  // Support Sidebar "+" quick-create shortcut (?create=true or custom event)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('create') === 'true') {
      setIsAdjustModalOpen(true);
    }
  }, [location.search]);

  useEffect(() => {
    const onQuickAdd = () => setIsAdjustModalOpen(true);
    window.addEventListener('taxzilla_open_create_cash_in_hand', onQuickAdd);
    return () => window.removeEventListener('taxzilla_open_create_cash_in_hand', onQuickAdd);
  }, []);

  const handleSaveAdjustment = async (e) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setModalError('Please enter a valid positive amount.');
      return;
    }

    setIsSaving(true);
    setModalError('');
    try {
      const summary = await accountsStorage.adjustCash({
        adjustmentType: adjustmentType === 'reduce' ? 'REDUCE' : 'ADD',
        amount: parsedAmount,
        date: adjustmentDate,
        description: description || 'Cash Adjustment',
      });
      setCashBalance(Number(summary.cashBalance || 0));
      setHistory(mapSummaryEntries(summary));
      setIsAdjustModalOpen(false);
      setAmount('');
      setDescription('');
    } catch (err) {
      setModalError(err?.message || 'Failed to save cash adjustment');
    } finally {
      setIsSaving(false);
    }
  };

  const filteredHistory = history.filter((item) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      (item.type || '').toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q) ||
      (item.date || '').toLowerCase().includes(q) ||
      (item.referenceNo || '').toLowerCase().includes(q) ||
      String(item.amount).includes(q)
    );
  });

  return (
    <div className="flex-1 bg-slate-50 flex flex-col font-sans min-h-[calc(100vh-3.5rem)] md:h-[calc(100vh-3.5rem)] md:overflow-hidden">
      {/* 1. Top App Header Bar */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => setSearchTerm(e.target.value)}
        searchPlaceholder="Search Cash Log..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
        onNavigateToSettings={onNavigateToSettings}
      />

      {/* 2. Subheader Header Row ("Cash In Hand  ₹ 0") */}
      <div className="px-3 sm:px-6 py-3 shrink-0">
      <PageSectionHeader
        icon={Wallet}
        title="Cash In Hand"
        badge={<>
          <span className="text-slate-300">|</span>
          <span className="text-base font-bold text-emerald-600 tabular-nums">
            {currencySymbol} {cashBalance.toLocaleString('en-IN', { minimumFractionDigits: 0 })}
          </span>
        </>}
        description="Track your cash balance and record cash adjustments."
        actions={
          <button
            type="button"
            onClick={() => setIsAdjustModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#753c8d] hover:bg-[#632d78] text-white text-xs font-bold shadow-xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adjust Cash</span>
          </button>
        }
        className="shrink-0"
      />
      </div>

      {/* 3. Main Area / Empty State Illustration (2 & 3) */}
      <div className="flex-1 md:overflow-auto bg-white border-t border-slate-200 flex flex-col relative">
        {loadState.error && (
          <div role="alert" className="mx-3 sm:mx-6 mt-3 sm:mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex flex-wrap items-center justify-between gap-2">
            <span>Could not load Cash In Hand records: {loadState.error}</span>
            <button type="button" onClick={loadCashSummary} className="font-bold underline cursor-pointer">Retry</button>
          </div>
        )}
        {loadState.loading && history.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-8 sm:p-12 text-xs text-slate-500" role="status">
            Loading Cash In Hand records…
          </div>
        ) : history.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 text-center my-auto space-y-4">
            {/* Hands Holding Money Graphic */}
            <div className="relative w-48 h-36 flex items-center justify-center">
              <div className="w-40 h-32 bg-sky-100/70 rounded-full absolute" />
              <div className="relative z-10 flex flex-col items-center">
                {/* Green Currency Notes */}
                <div className="flex -space-x-2 mb-1">
                  <div className="w-8 h-14 bg-emerald-500 rounded border border-emerald-400 transform -rotate-12 shadow-xs flex items-center justify-center text-[10px] text-white font-bold">{currencySymbol}</div>
                  <div className="w-8 h-14 bg-emerald-600 rounded border border-emerald-500 transform rotate-0 shadow-xs flex items-center justify-center text-[10px] text-white font-bold">{currencySymbol}</div>
                  <div className="w-8 h-14 bg-emerald-500 rounded border border-emerald-400 transform rotate-12 shadow-xs flex items-center justify-center text-[10px] text-white font-bold">{currencySymbol}</div>
                </div>
                {/* Hands SVG shape */}
                <div className="w-20 h-8 bg-amber-200/90 rounded-t-xl border-t-2 border-amber-300 shadow-sm flex items-center justify-center text-[10px] font-bold text-amber-800">
                  CASH
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-500 font-medium max-w-sm">
              Whenever you choose payment type as cash in your invoices, that amount will be reflected in cash in hand.
            </p>

            <button
              type="button"
              onClick={() => setIsAdjustModalOpen(true)}
              className="flex items-center gap-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-6 py-2.5 rounded-full shadow-md hover:shadow-lg transition-all transform active:scale-95 cursor-pointer"
            >
              <span>Adjust Cash</span>
            </button>
          </div>
        ) : (
          <div className="p-3 sm:p-6 space-y-3 sm:space-y-4 max-w-full mx-auto w-full">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
              {isMobile ? (
                <div className="divide-y divide-slate-100">
                  {filteredHistory.map((item) => (
                    <div key={item.id} className="p-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              item.direction !== 'OUT' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                            }`}>
                              {item.type}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500">{item.date}</span>
                          </div>
                          <p className="text-xs font-semibold text-slate-800 mt-1 break-words">{item.description}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className={`text-xs font-bold tabular-nums ${
                            item.direction !== 'OUT' ? 'text-emerald-600' : 'text-rose-600'
                          }`}>
                            {item.direction !== 'OUT' ? '+' : '-'} {currencySymbol} {item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500 tabular-nums">
                            Bal: {currencySymbol} {item.balanceAfter.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {filteredHistory.length === 0 && (
                    <div className="py-10 px-4 text-center text-xs text-slate-400">
                      No cash transactions match "{searchTerm}".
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
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Updated Cash In Hand</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-4 font-medium text-slate-600 whitespace-nowrap">{item.date}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          item.direction !== 'OUT' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {item.type}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">{item.description}</td>
                      <td className={`py-3.5 px-4 text-right font-bold whitespace-nowrap tabular-nums ${
                        item.direction !== 'OUT' ? 'text-emerald-600' : 'text-rose-600'
                      }`}>
                        {item.direction !== 'OUT' ? '+' : '-'} {currencySymbol} {item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-4 text-right font-black text-slate-900 whitespace-nowrap tabular-nums">
                        {currencySymbol} {item.balanceAfter.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                  {filteredHistory.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 px-4 text-center text-xs text-slate-400">
                        No cash transactions match "{searchTerm}".
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4. ADJUST CASH MODAL */}
      {isAdjustModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-150 font-sans my-auto">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">Adjust Cash</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setIsAdjustModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveAdjustment} className="p-6 space-y-4 text-xs">
              {modalError && (
                <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
                  {modalError}
                </div>
              )}
              {/* Radio Group */}
              <div className="flex items-center gap-6 font-semibold text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="adjType"
                    checked={adjustmentType === 'add'}
                    onChange={() => setAdjustmentType('add')}
                    className="w-4 h-4 accent-[#753c8d] border-slate-300"
                  />
                  <span>Add Cash</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="adjType"
                    checked={adjustmentType === 'reduce'}
                    onChange={() => setAdjustmentType('reduce')}
                    className="w-4 h-4 accent-[#753c8d] border-slate-300"
                  />
                  <span>Reduce Cash</span>
                </label>
              </div>

              {/* Enter Amount */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Enter Amount<span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder={`${currencySymbol} 0`}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-purple-600"
                  />
                </div>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Updated Cash: <strong className="text-slate-700 tabular-nums">{currencySymbol} {(
                    adjustmentType === 'add'
                      ? cashBalance + (parseFloat(amount) || 0)
                      : Math.max(0, cashBalance - (parseFloat(amount) || 0))
                  ).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                </span>
              </div>

              {/* Adjustment Date */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Adjustment Date</label>
                <div className="relative">
                  <input
                    type="text"
                    value={adjustmentDate}
                    onChange={(e) => setAdjustmentDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-purple-600 pr-9"
                  />
                  <Calendar className="w-4 h-4 absolute right-3 top-2.5 text-slate-400 pointer-events-none" />
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  placeholder="Enter Description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-purple-600"
                />
              </div>

              {/* Footer Buttons */}
              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setModalError('');
                    setIsAdjustModalOpen(false);
                  }}
                  className="px-5 py-1.5 border border-slate-200 rounded-lg text-slate-600 font-semibold hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-1.5 bg-[#753c8d] hover:bg-[#632d78] disabled:opacity-60 text-white font-bold rounded-lg shadow-sm transition cursor-pointer"
                >
                  {isSaving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
