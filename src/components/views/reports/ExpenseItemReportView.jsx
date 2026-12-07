import {
  Check,
  Filter,
  Package,
  Plus,
  Search
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useIsSharedViewOnly } from '../../../features/reports/ReportAccessContext';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export function expenseItemRows(expenses) {
  return expenses.flatMap((e) => {
    const category = e.categoryName || e.category || 'General';
    const lines = (Array.isArray(e.items) ? e.items : []).filter((r) => String(r.item || r.name || r.itemName || '').trim());
    if (lines.length === 0) {
      const amount = Number(e.total ?? e.amount ?? 0);
      return [{ id: e.id, expenseItem: e.description || category, unitPrice: amount, quantity: 1, amount, category, date: e.date }];
    }
    return lines.map((r, i) => {
      const quantity = Number(r.qty ?? r.quantity ?? 1) || 1;
      const unitPrice = Number(r.priceUnit ?? r.price ?? r.rate ?? 0) || 0;
      return {
        id: `${e.id}-${i}`,
        expenseItem: String(r.item || r.name || r.itemName).trim(),
        unitPrice,
        quantity,
        amount: Number(r.amount ?? r.total) || quantity * unitPrice,
        category,
        date: e.date,
      };
    });
  });
}

export default function ExpenseItemReportView() {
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
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [isFirmOpen, setIsFirmOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);

  // New item expense form state
  const [newExpenseItem, setNewExpenseItem] = useState({
    expenseItem: '',
    unitPrice: '',
    quantity: '1',
    date: formatDateDisplay(new Date()),
    category: 'Office Supplies',
  });

  // Expense items: every line of the saved expenses (an expense saved without lines counts as one line)
  const expensesVersion = useStorageVersion(salesStorage);
  const [isSaving, setIsSaving] = useState(false);
  const itemsData = useMemo(
    () => expenseItemRows(salesStorage.getExpenses?.() || []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expensesVersion]
  );


  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handlePeriodSelect = (val) => {
    setPeriod(val);
    setIsPeriodOpen(false);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  const handleCreateExpenseItem = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    const name = newExpenseItem.expenseItem.trim();
    const price = Number(newExpenseItem.unitPrice);
    const qty = Number(newExpenseItem.quantity);
    if (!name || !(price > 0) || !(qty > 0)) {
      alert('Please enter the item, a unit price and a quantity above zero');
      return;
    }
    const amount = Math.round(price * qty * 100) / 100;
    const expenseNo = salesStorage.getNextExpenseNumber ? salesStorage.getNextExpenseNumber() : `EXP-${Date.now().toString().slice(-4)}`;
    const localId = `new-${Date.now()}`;
    const expense = {
      id: localId,
      expenseNo,
      date: newExpenseItem.date,
      categoryName: newExpenseItem.category,
      type: 'Expense',
      total: amount,
      amount,
      subtotal: amount,
      taxAmount: 0,
      description: name,
      paymentType: 'Cash',
      status: 'Paid',
      items: [{ item: name, qty: String(qty), priceUnit: String(price), amount }],
    };
    setIsSaving(true);
    try {
      await salesStorage.saveExpense(expense);
      if (expense.id === localId) throw new Error('The server did not save it'); // a saved expense gets the server's id
      setIsAddExpenseOpen(false);
      setNewExpenseItem({ expenseItem: '', unitPrice: '', quantity: '1', date: formatDateDisplay(new Date()), category: 'Office Supplies' });
      showToast(`Saved ${name} (₹ ${amount.toFixed(2)})`);
    } catch (err) {
      salesStorage.setExpenses((salesStorage.getExpenses() || []).filter((x) => x.id !== localId));
      alert(`Expense not saved. ${err?.message || 'Please try again.'}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered Data
  const filteredData = useMemo(() => {
    return itemsData.filter((row) => {
      if (fromDate && toDate && !isDateInRange(row.date || row.createdAt, fromDate, toDate)) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!row.expenseItem.toLowerCase().includes(q) && !row.category?.toLowerCase().includes(q)) {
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
  }, [itemsData, searchQuery, colFilters, fromDate, toDate]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('expenseItem', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      expenseItem: 480,
      unitPrice: 220,
      quantity: 200,
      amount: 220,
    },
    'expense_item_report_col_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        totalQty: acc.totalQty + (Number(r.quantity) || 0),
        totalAmount: acc.totalAmount + (Number(r.amount) || 0),
      }),
      { totalQty: 0, totalAmount: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Expense Item Report\n';
    csv += `Period: ${period} (${fromDate} To ${toDate}), Firm: ${selectedFirm}\n\n`;
    csv += 'EXPENSE ITEM,UNIT PRICE,QUANTITY,AMOUNT\n';

    sortedData.forEach((row) => {
      csv += `"${row.expenseItem}",${row.unitPrice.toFixed(2)},${row.quantity},${row.amount.toFixed(2)}\n`;
    });

    csv += `\nTotal,,${totals.totalQty},${totals.totalAmount.toFixed(2)}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Expense_Item_Report_${fromDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Expense Item Report to Excel/CSV!');
  };

  // Print
  const handlePrint = () => {
    showToast('Preparing Expense Item Report for print...');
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

      {/* TOP FILTERS BAR  */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodSelect}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUB-HEADER: SEARCH BAR & RED + ADD EXPENSE BUTTON */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder=""
            className="w-full pl-8 pr-3 py-1 bg-white border border-slate-300 rounded text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />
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
          <thead className="bg-[#f8fafc] text-slate-700 font-bold sticky top-0 z-20 border-b border-slate-200 select-none">
            <tr>
              {/* EXPENSE ITEM */}
              <th
                style={{
                  width: colWidths.expenseItem ? `${colWidths.expenseItem}px` : undefined,
                  minWidth: colWidths.expenseItem ? `${colWidths.expenseItem}px` : '320px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    onClick={() => handleSort('expenseItem')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>EXPENSE ITEM</span>
                    <TableSortIcon columnKey="expenseItem" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'expenseItem' ? null : 'expenseItem')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.expenseItem ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'expenseItem' && (
                  <CommonTableColumnFilter
                    columnKey="expenseItem"
                    title="Expense Item"
                    filterType="text"
                    currentFilter={colFilters.expenseItem}
                    onApply={(f) => setColFilters({ ...colFilters, expenseItem: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.expenseItem;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('expenseItem', e, 220)} />
              </th>

              {/* UNIT PRICE */}
              <th
                style={{
                  width: colWidths.unitPrice ? `${colWidths.unitPrice}px` : undefined,
                  minWidth: colWidths.unitPrice ? `${colWidths.unitPrice}px` : '180px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('unitPrice')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>UNIT PRICE</span>
                    <TableSortIcon columnKey="unitPrice" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'unitPrice' ? null : 'unitPrice')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.unitPrice ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'unitPrice' && (
                  <CommonTableColumnFilter
                    columnKey="unitPrice"
                    title="Unit Price"
                    filterType="number"
                    currentFilter={colFilters.unitPrice}
                    onApply={(f) => setColFilters({ ...colFilters, unitPrice: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.unitPrice;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('unitPrice', e, 140)} />
              </th>

              {/* QUANTITY */}
              <th
                style={{
                  width: colWidths.quantity ? `${colWidths.quantity}px` : undefined,
                  minWidth: colWidths.quantity ? `${colWidths.quantity}px` : '180px',
                }}
                className="py-2.5 px-6 border-r border-slate-200 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('quantity')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>QUANTITY</span>
                    <TableSortIcon columnKey="quantity" sortConfig={sortConfig} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveFilterCol(activeFilterCol === 'quantity' ? null : 'quantity')}
                    className={`p-1 rounded hover:bg-slate-200 transition ${colFilters.quantity ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                  >
                    <Filter className="w-3 h-3" />
                  </button>
                </div>
                {activeFilterCol === 'quantity' && (
                  <CommonTableColumnFilter
                    columnKey="quantity"
                    title="Quantity"
                    filterType="number"
                    currentFilter={colFilters.quantity}
                    onApply={(f) => setColFilters({ ...colFilters, quantity: f })}
                    onClear={() => {
                      const next = { ...colFilters };
                      delete next.quantity;
                      setColFilters(next);
                    }}
                    onClose={() => setActiveFilterCol(null)}
                  />
                )}
                <ResizeHandle onMouseDown={(e) => handleResizeStart('quantity', e, 130)} />
              </th>

              {/* AMOUNT */}
              <th
                style={{
                  width: colWidths.amount ? `${colWidths.amount}px` : undefined,
                  minWidth: colWidths.amount ? `${colWidths.amount}px` : '200px',
                }}
                className="py-2.5 px-6 relative group text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <div
                    onClick={() => handleSort('amount')}
                    className="flex items-center gap-1.5 cursor-pointer hover:text-blue-600 transition"
                  >
                    <span>AMOUNT</span>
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
              /* EMPTY STATE ("No transactions to show") */
              <tr>
                <td colSpan={4} className="py-36 text-center text-slate-500 text-xs">
                  No transactions to show
                </td>
              </tr>
            ) : (
              sortedData.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => setSelectedItem(row)}
                  className="hover:bg-slate-50/80 transition text-xs cursor-pointer group"
                >
                  <td className="py-2.5 px-6 border-r border-slate-100 font-medium text-slate-800">
                    <span className="group-hover:text-blue-600 transition flex items-center gap-2">
                      <Package className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500" />
                      {row.expenseItem}
                    </span>
                  </td>
                  <td className="py-2.5 px-6 border-r border-slate-100 text-right font-mono text-slate-700">
                    ₹ {row.unitPrice.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-6 border-r border-slate-100 text-right font-mono font-medium text-slate-800">
                    {row.quantity}
                  </td>
                  <td className="py-2.5 px-6 text-right font-mono font-bold text-slate-900">
                    ₹ {row.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER BAR WITH RED TOTALS  */}
      <div className="px-8 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between text-xs select-none">
        <div>
          <span className="text-rose-600 font-bold text-xs">
            Total Quantity: {totals.totalQty}
          </span>
        </div>
        <div>
          <span className="text-rose-600 font-bold text-xs">
            Total Amount: ₹ {totals.totalAmount.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Add Expense Item Modal */}
      {!isSharedViewOnly && isAddExpenseOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateExpenseItem}
            className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900">Add Expense Item</h3>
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
                <label className="block text-slate-600 font-semibold mb-1">Expense Item Name</label>
                <input
                  type="text"
                  value={newExpenseItem.expenseItem}
                  onChange={(e) => setNewExpenseItem({ ...newExpenseItem, expenseItem: e.target.value })}
                  placeholder="e.g. Printer Toner Cartridge"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Unit Price (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newExpenseItem.unitPrice}
                    onChange={(e) => setNewExpenseItem({ ...newExpenseItem, unitPrice: e.target.value })}
                    placeholder="0.00"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800 font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Quantity</label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    value={newExpenseItem.quantity}
                    onChange={(e) => setNewExpenseItem({ ...newExpenseItem, quantity: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800 font-mono font-bold"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Category</label>
                <select
                  value={newExpenseItem.category}
                  onChange={(e) => setNewExpenseItem({ ...newExpenseItem, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 text-slate-800 bg-white"
                >
                  <option value="Office Stationery">Office Stationery</option>
                  <option value="Packaging Supplies">Packaging Supplies</option>
                  <option value="Pantry & Cleaning">Pantry & Cleaning</option>
                  <option value="Hardware & Maintenance">Hardware & Maintenance</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Date</label>
                <input
                  type="text"
                  value={newExpenseItem.date}
                  onChange={(e) => setNewExpenseItem({ ...newExpenseItem, date: e.target.value })}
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
                Save Item
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
