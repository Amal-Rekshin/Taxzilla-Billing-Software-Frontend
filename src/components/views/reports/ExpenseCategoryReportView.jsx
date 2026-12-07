import {
  Check,
  Filter,
  Plus,
  Search,
  Tag
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useIsSharedViewOnly } from '../../../features/reports/ReportAccessContext';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets } from '../../../utils/dateUtils';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function ExpenseCategoryReportView() {
  const isSharedViewOnly = useIsSharedViewOnly();
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);

  // New expense form state
  const [newExpense, setNewExpense] = useState({
    category: 'Office Rent & Maintenance',
    categoryType: 'Indirect Expense',
    amount: '',
    date: formatDateDisplay(new Date()),
    notes: '',
  });

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  // Expense Categories dataset - dynamic real data
  const [categoryData, setCategoryData] = useState(() => (
    typeof salesStorage.getExpenseCategoriesSummary === 'function'
      ? salesStorage.getExpenseCategoriesSummary(fromDate, toDate)
      : []
  ));

  useEffect(() => {
    const handleUpdate = () => {
      if (typeof salesStorage.getExpenseCategoriesSummary === 'function') {
        setCategoryData(salesStorage.getExpenseCategoriesSummary(fromDate, toDate));
      }
    };
    handleUpdate();
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
  }, [fromDate, toDate]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleCreateExpense = (e) => {
    e.preventDefault();
    if (!newExpense.amount || Number(newExpense.amount) <= 0) {
      alert('Please enter a valid amount');
      return;
    }

    const amt = Number(newExpense.amount);
    const voucherNo = `EXP-${Date.now().toString().slice(-4)}`;

    salesStorage.saveExpense({
      id: Date.now(),
      expenseNo: voucherNo,
      date: newExpense.date,
      partyName: newExpense.notes || newExpense.category,
      categoryName: newExpense.category,
      type: 'Expense',
      total: amt,
      amount: amt,
      description: newExpense.notes || `${newExpense.category} expense`,
      paymentType: 'Cash',
      status: 'Paid',
    });

    setIsAddExpenseOpen(false);
    setNewExpense({
      category: 'Office Rent & Maintenance',
      categoryType: 'Indirect Expense',
      amount: '',
      date: formatDateDisplay(new Date()),
      notes: '',
    });
    showToast(`Added expense of ₹ ${amt.toFixed(2)} in ${newExpense.category}`);
  };

  // Filtered Data
  const filteredData = useMemo(() => {
    return categoryData.filter((row) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!row.category.toLowerCase().includes(q) && !row.categoryType.toLowerCase().includes(q)) {
          return false;
        }
      }

      for (const [key, filterVal] of Object.entries(colFilters)) {
        if (!filterVal || filterVal.type === 'none') continue;
        const val = row[key];
        if (filterVal.type === 'text') {
          const str = String(val ?? '').toLowerCase();
          const target = String(filterVal.value ?? '').toLowerCase();
          if (filterVal.op === 'equals' && str !== target) return false;
          if (filterVal.op === 'contains' && !str.includes(target)) return false;
        }
        if (filterVal.type === 'number') {
          const num = Number(val);
          const target = Number(filterVal.value);
          if (isNaN(num) || isNaN(target)) continue;
          if (filterVal.op === 'equals' && num !== target) return false;
          if (filterVal.op === 'greater' && num <= target) return false;
          if (filterVal.op === 'less' && num >= target) return false;
        }
      }

      return true;
    });
  }, [categoryData, searchQuery, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('category', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      category: 480,
      categoryType: 340,
      amount: 280,
    },
    'expense_category_report_col_widths'
  );

  // Totals
  const totalAmount = useMemo(() => {
    return sortedData.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Expense Category Report\n';
    csv += `Period: ${fromDate} to ${toDate}\n\n`;
    csv += 'Expense Category,Category Type,Amount\n';

    sortedData.forEach((row) => {
      csv += `"${row.category}","${row.categoryType}",${row.amount.toFixed(2)}\n`;
    });

    csv += `\nTotal Expense,,${totalAmount.toFixed(2)}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Expense_Category_Report_${fromDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Expense Category Report to Excel/CSV!');
  };

  // Print
  const handlePrint = () => {
    showToast('Preparing Expense Category Report for print...');
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden font-sans text-slate-800">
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
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUB-BAR: TITLE & ADD EXPENSE BUTTON  */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h2 className="text-xs font-bold text-slate-800 tracking-wider uppercase">
            EXPENSE
          </h2>
          {categoryData.length > 0 && (
            <div className="relative w-48">
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search category..."
                className="w-full pl-7 pr-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>
          )}
        </div>

        {/* Purple + Add Expense Button */}
        {!isSharedViewOnly && (
          <button
            type="button"
            onClick={() => setIsAddExpenseOpen(true)}
            className="bg-[#70308d] hover:bg-[#5d2376] text-white font-bold text-xs px-4 py-2 rounded-full shadow-sm flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>Add Expense</span>
          </button>
        )}
      </div>


      {/* TABLE CONTAINER WITH UNBOUNDED RESIZING */}
      <div className="flex-1 overflow-auto bg-white relative">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="bg-[#f8fafc] text-slate-600 font-medium sticky top-0 z-20 border-b border-slate-200 select-none">
            <tr>
              {/* Expense Category */}
              <th
                style={{
                  width: colWidths.category ? `${colWidths.category}px` : undefined,
                  minWidth: colWidths.category ? `${colWidths.category}px` : '300px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group font-normal text-slate-600"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('category')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>Expense Category</span>
                    <TableSortIcon columnKey="category" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'category' ? null : 'category')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.category ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'category' && (
                  <CommonTableColumnFilter
                    columnKey="category"
                    title="Expense Category"
                    filterType="text"
                    currentFilter={colFilters.category}
                    onApply={(f) => setColFilters({ ...colFilters, category: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.category;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('category', e, 200)} />
              </th>

              {/* Category Type */}
              <th
                style={{
                  width: colWidths.categoryType ? `${colWidths.categoryType}px` : undefined,
                  minWidth: colWidths.categoryType ? `${colWidths.categoryType}px` : '220px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group font-normal text-slate-600"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('categoryType')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>Category Type</span>
                    <TableSortIcon columnKey="categoryType" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'categoryType' ? null : 'categoryType')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.categoryType ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'categoryType' && (
                  <CommonTableColumnFilter
                    columnKey="categoryType"
                    title="Category Type"
                    filterType="text"
                    currentFilter={colFilters.categoryType}
                    onApply={(f) => setColFilters({ ...colFilters, categoryType: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.categoryType;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('categoryType', e, 150)} />
              </th>

              {/* Amount */}
              <th
                style={{
                  width: colWidths.amount ? `${colWidths.amount}px` : undefined,
                  minWidth: colWidths.amount ? `${colWidths.amount}px` : '200px',
                }}
                className="py-2.5 px-6 relative group text-right font-normal text-slate-600"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('amount')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>Amount</span>
                    <TableSortIcon columnKey="amount" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'amount' ? null : 'amount')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.amount ? 'text-blue-600 font-bold' : 'text-slate-400'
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
                    onApply={(f) => setColFilters({ ...colFilters, amount: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.amount;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('amount', e, 140)} />
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-24 text-center text-slate-400 text-xs">
                  No expense records found for the selected period
                </td>
              </tr>
            ) : (
              sortedData.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => setSelectedCategory(row)}
                  className="hover:bg-slate-50/80 transition text-xs cursor-pointer group"
                >
                  <td className="py-2 px-6 border-r border-slate-100 font-medium text-slate-800">
                    <span className="group-hover:text-blue-600 transition flex items-center gap-2">
                      <Tag className="w-3 h-3 text-slate-400 group-hover:text-blue-500" />
                      {row.category}
                    </span>
                  </td>
                  <td className="py-2 px-6 border-r border-slate-100 text-slate-600">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${row.categoryType === 'Direct Expense' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'
                      }`}>
                      {row.categoryType}
                    </span>
                  </td>
                  <td className="py-2 px-6 text-right font-mono font-bold text-slate-900">
                    ₹ {row.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER BAR WITH RED TOTAL EXPENSE  */}
      <div className="px-8 py-3.5 border-t border-slate-200 bg-white flex items-center justify-end text-xs select-none">
        <div>
          <span className="text-rose-600 font-bold text-xs">
            Total Expense: ₹ {totalAmount.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Category Vouchers Breakdown Modal */}
      {selectedCategory && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              {selectedCategory.category}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Category Type: <span className="font-semibold text-slate-700">{selectedCategory.categoryType}</span>
            </p>

            <div className="border border-slate-200 rounded-lg overflow-hidden mb-4">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 text-left">Voucher</th>
                    <th className="py-2 px-3 text-left">Date</th>
                    <th className="py-2 px-3 text-left">Description</th>
                    <th className="py-2 px-3 text-left">Mode</th>
                    <th className="py-2 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedCategory.vouchers?.map((v, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-mono font-medium text-slate-800">{v.voucherNo}</td>
                      <td className="py-2 px-3 text-slate-600">{v.date}</td>
                      <td className="py-2 px-3 text-slate-700">{v.desc}</td>
                      <td className="py-2 px-3 text-slate-500">{v.paymentMode}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                        ₹ {v.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center text-xs border-t border-slate-100 pt-3">
              <span className="font-bold text-slate-800">
                Total Category Expense: <span className="text-rose-600 font-mono">₹ {selectedCategory.amount.toFixed(2)}</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Expense Modal */}
      {!isSharedViewOnly && isAddExpenseOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateExpense}
            className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900">Add New Expense</h3>
              <button
                type="button"
                onClick={() => setIsAddExpenseOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Expense Category</label>
                <input
                  type="text"
                  value={newExpense.category}
                  onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Category Type</label>
                <select
                  value={newExpense.categoryType}
                  onChange={(e) => setNewExpense({ ...newExpense, categoryType: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800 bg-white"
                >
                  <option value="Indirect Expense">Indirect Expense</option>
                  <option value="Direct Expense">Direct Expense</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={newExpense.amount}
                  onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })}
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800 font-mono font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Date</label>
                <input
                  type="text"
                  value={newExpense.date}
                  onChange={(e) => setNewExpense({ ...newExpense, date: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Notes / Description</label>
                <input
                  type="text"
                  value={newExpense.notes}
                  onChange={(e) => setNewExpense({ ...newExpense, notes: e.target.value })}
                  placeholder="e.g. October rent paid via NEFT"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 mt-5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsAddExpenseOpen(false)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#e62e2d] hover:bg-[#c92524] text-white rounded-lg font-bold shadow-xs transition cursor-pointer"
              >
                Save Expense
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
