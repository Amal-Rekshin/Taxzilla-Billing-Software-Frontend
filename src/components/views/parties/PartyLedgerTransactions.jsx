import {
  ArrowLeft,
  Clock,
  Edit2,
  Filter,
  Mail,
  Phone,
  Printer,
  Search,
} from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa';
import { TableSortIcon } from '../../../hooks/useTableSort';
import { buildPartyRowContext, buildPartyRowMenuConfig } from '../../../utils/partyTransactionActions';
import CommonTableRowActions from '../../common/CommonTableRowActions';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';

export default function PartyLedgerTransactions({
  selectedParty,
  onEditParty,
  onBackToList,
  showTxnSearch,
  setShowTxnSearch,
  txnSearchQuery,
  setTxnSearchQuery,
  exportTxnsToExcel,
  txnSortConfig,
  handleTxnSort,
  activeFilterCol,
  setActiveFilterCol,
  colFilters,
  setColFilters,
  sortedTxns = [],
  onPrintLedger,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  getRowMenuProps,
  onViewEditTxn,
  onGenerateEInvoiceTxn,
  onReceivePaymentTxn,
  onConvertToReturnTxn,
  onConvertToSaleTxn,
  onConvertToBillTxn,
  onPreviewChallanTxn,
  onDeleteTxn,
  onCancelTxn,
  onDuplicateTxn,
  onOpenPdfTxn,
  onPreviewTxn,
  onPrintTxn,
  onViewHistoryTxn,
}) {
  const balanceNum = parseFloat(selectedParty?.balance || 0);
  const absBalance = Math.abs(balanceNum).toFixed(2);
  const balanceLabel = balanceNum > 0 ? 'To Receive' : balanceNum < 0 ? 'To Pay' : 'Settled';
  const balanceBadgeClass =
    balanceNum > 0
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : balanceNum < 0
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';

  const renderStatusBadgeClass = (status) => {
    const s = String(status || '').toLowerCase();
    if (s === 'paid' || s === 'received' || s === 'completed') return 'bg-emerald-100 text-emerald-800';
    if (s === 'cancelled' || s === 'canceled') return 'bg-slate-200 text-slate-600';
    if (s === 'partial') return 'bg-amber-100 text-amber-800';
    return 'bg-rose-100 text-rose-700';
  };

  const buildRowProps = (txn) => {
    const rowContext = txn.rowContext || buildPartyRowContext(txn, selectedParty);
    const handleOpenTxn = () => {
      if (onViewEditTxn) {
        onViewEditTxn(rowContext);
        return;
      }
      if (rowContext.meta?.isPurchaseSide && onNavigateToCreatePurchase) {
        onNavigateToCreatePurchase(txn.rawTxn || txn);
      } else if (onNavigateToCreateSale) {
        onNavigateToCreateSale(txn.rawTxn || txn);
      }
    };
    const handlers = {
      onViewEdit: handleOpenTxn,
      onGenerateEInvoice: onGenerateEInvoiceTxn,
      onReceivePayment: onReceivePaymentTxn,
      onRecordPurchasePayment: onReceivePaymentTxn,
      onConvertToReturn: onConvertToReturnTxn,
      onConvertToSale: onConvertToSaleTxn,
      onConvertToBill: onConvertToBillTxn,
      onPreviewDeliveryChallan: onPreviewChallanTxn,
      onCancelInvoice: onCancelTxn,
      onDelete: onDeleteTxn,
      onDuplicate: onDuplicateTxn,
      onOpenPdf: onOpenPdfTxn,
      onPreview: onPreviewTxn,
      onPrint: onPrintTxn,
      onViewHistory: onViewHistoryTxn,
    };
    const menuConfig = getRowMenuProps
      ? getRowMenuProps(rowContext, handlers)
      : buildPartyRowMenuConfig({ rowContext, handlers });
    return { rowContext, handleOpenTxn, menuConfig };
  };

  return (
    <div className="flex-1 flex flex-col bg-white md:rounded-2xl md:border md:border-slate-200/80 md:shadow-xs overflow-hidden min-w-0 h-full">
      {selectedParty ? (
        <>
          {/* Selected Party Header Bar */}
          <div className="px-3.5 sm:px-6 py-3 sm:py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4 bg-white shrink-0">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                {onBackToList && (
                  <button
                    type="button"
                    onClick={onBackToList}
                    className="md:hidden flex items-center gap-1 px-2.5 py-1 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold cursor-pointer shrink-0 transition"
                    title="Back to Party List"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Parties</span>
                  </button>
                )}
                <h2
                  onClick={() => onEditParty?.(selectedParty)}
                  className="text-sm sm:text-base font-bold text-slate-900 cursor-pointer hover:text-sky-600 transition truncate"
                  title={selectedParty.name}
                >
                  {selectedParty.name}
                </h2>
                <button
                  type="button"
                  onClick={() => onEditParty?.(selectedParty)}
                  className="text-sky-600 hover:text-sky-700 p-1 rounded hover:bg-sky-50 cursor-pointer shrink-0 transition"
                  title="Edit Party"
                >
                  <Edit2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
                {String(selectedParty.status || '').toLowerCase() === 'inactive' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600 shrink-0">
                    Inactive
                  </span>
                )}
              </div>

              {/* Compact Contact & Balance Summary */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                {selectedParty.phone && selectedParty.phone !== '-' && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3 h-3 text-slate-400" />
                    {selectedParty.phone}
                  </span>
                )}
                {selectedParty.email && selectedParty.email !== '-' && (
                  <span className="inline-flex items-center gap-1 truncate max-w-[220px]">
                    <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{selectedParty.email}</span>
                  </span>
                )}
                {selectedParty.gstin && selectedParty.gstin !== '-' && (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                    GSTIN: {selectedParty.gstin}
                  </span>
                )}
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${balanceBadgeClass}`}>
                  ₹ {absBalance} · {balanceLabel}
                </span>
              </div>
            </div>

            {/* Communication Tools Icons */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const email = selectedParty.email && selectedParty.email !== '-' ? selectedParty.email.trim() : '';
                  const subject = encodeURIComponent(`Account Statement - ${selectedParty.name}`);
                  const body = encodeURIComponent(`Dear ${selectedParty.name},\n\nYour current account balance with us is ₹ ${selectedParty.balance || '0.00'}.\n\nThank you for your business.`);
                  if (email) {
                    window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
                  } else {
                    alert(`No email address available for ${selectedParty.name}. Please update party details.`);
                  }
                }}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center hover:bg-sky-200 transition cursor-pointer"
                title="Send Email"
              >
                <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const rawPhone = selectedParty.phone && selectedParty.phone !== '-' ? selectedParty.phone.replace(/[^0-9]/g, '') : '';
                  const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
                  const msg = encodeURIComponent(`Hi ${selectedParty.name},\nYour ledger balance with us is ₹ ${selectedParty.balance || '0.00'}.\nPlease contact us for any statement queries.`);
                  if (phone) {
                    window.open(`https://wa.me/${phone}?text=${msg}`, '_blank');
                  } else {
                    alert(`No mobile number available for ${selectedParty.name}. Please update party details.`);
                  }
                }}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center hover:bg-emerald-200 transition cursor-pointer"
                title="Share via WhatsApp"
              >
                <FaWhatsapp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  alert(`Payment reminder details for ${selectedParty.name}:\nBalance Due: ₹ ${selectedParty.balance || '0.00'}\nStatus: ${selectedParty.status || 'Active'}`);
                }}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200 transition cursor-pointer"
                title="Transaction Reminders"
              >
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>
          </div>

          {/* Transactions Header & Export Tools */}
          <div className="px-3.5 sm:px-6 py-2.5 sm:py-3 border-b border-slate-100 flex flex-wrap sm:flex-nowrap justify-between items-center gap-2 bg-slate-50/40 shrink-0">
            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide shrink-0">Transactions</h3>
              {showTxnSearch && (
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search Transactions..."
                    value={txnSearchQuery}
                    onChange={(e) => setTxnSearchQuery(e.target.value)}
                    autoFocus
                    className="bg-white border border-slate-200 rounded-full pl-8 pr-3 py-1 text-xs outline-none focus:border-[#753c8d] w-full sm:w-48 lg:w-60 transition"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                onClick={() => setShowTxnSearch(!showTxnSearch)}
                className={`p-1.5 rounded transition cursor-pointer ${
                  showTxnSearch ? 'text-[#753c8d] bg-purple-50' : 'text-slate-400 hover:text-slate-700'
                }`}
                title="Search Transactions"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onPrintLedger?.()}
                className="text-slate-400 hover:text-slate-700 p-1.5 cursor-pointer"
                title="Print Ledger"
                aria-label="Print Ledger"
              >
                <Printer className="w-4 h-4" />
              </button>
              <button
                onClick={exportTxnsToExcel}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] sm:text-xs rounded transition cursor-pointer"
                title="Export Ledger to Excel"
              >
                xls
              </button>
            </div>
          </div>

          {/* Mobile Card List (< md) */}
          <div className="flex-1 overflow-y-auto md:hidden divide-y divide-slate-100 min-h-0 bg-slate-50/40 p-2.5 space-y-2">
            {sortedTxns.length > 0 ? (
              sortedTxns.map((txn) => {
                const { rowContext, handleOpenTxn, menuConfig } = buildRowProps(txn);
                const statusBadgeClass = renderStatusBadgeClass(txn.status);
                return (
                  <div
                    key={`mobile-${rowContext.canonicalType}-${rowContext.id}`}
                    onClick={handleOpenTxn}
                    className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs active:bg-slate-50 transition space-y-2 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900">{txn.type}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadgeClass}`}>
                            {txn.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          #{txn.number || '-'} · {txn.date || '-'}
                        </p>
                      </div>
                      <div
                        className="shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <CommonTableRowActions
                          row={rowContext}
                          docType={rowContext.docType}
                          showOnlyMenu={true}
                          customMenuItems={menuConfig.customMenuItems}
                          hiddenActions={menuConfig.hiddenActions}
                          disabledActions={menuConfig.disabledActions}
                          onViewEdit={() => handleOpenTxn()}
                          onGenerateEInvoice={() => onGenerateEInvoiceTxn?.(rowContext)}
                          onReceivePayment={() => onReceivePaymentTxn?.(rowContext)}
                          onConvertToReturn={() => onConvertToReturnTxn?.(rowContext)}
                          onConvertToSale={() => onConvertToSaleTxn?.(rowContext)}
                          onConvertToBill={() => onConvertToBillTxn?.(rowContext)}
                          onPreviewDeliveryChallan={() => onPreviewChallanTxn?.(rowContext)}
                          onCancelInvoice={() => onCancelTxn?.(rowContext)}
                          onDelete={() => onDeleteTxn?.(rowContext)}
                          onDuplicate={() => onDuplicateTxn?.(rowContext)}
                          onOpenPdf={() => onOpenPdfTxn?.(rowContext)}
                          onPreview={() => onPreviewTxn?.(rowContext)}
                          onPrint={() => onPrintTxn?.(rowContext)}
                          onViewHistory={() => onViewHistoryTxn?.(rowContext)}
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                      <div>
                        <span className="text-slate-400">Total: </span>
                        <span className="font-bold text-slate-900">{txn.total}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Balance: </span>
                        <span className="font-bold text-slate-900">{txn.balanceUnused}</span>
                      </div>
                      {txn.dueDate && txn.dueDate !== '-' && (
                        <div className="text-slate-500">
                          Due: {txn.dueDate}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-10 text-center text-slate-400 text-xs font-medium bg-white rounded-xl border border-slate-200/70">
                No transactions found for {selectedParty.name}
              </div>
            )}
          </div>

          {/* Desktop/Tablet Transactions Table (>= md) */}
          <div className="hidden md:block flex-1 overflow-x-auto overflow-y-auto relative min-h-0">
            <table className="min-w-[700px] lg:min-w-full w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-100 text-slate-700 font-bold border-b border-slate-300 shadow-2xs">
                <tr>
                  {[
                    {
                      key: 'type',
                      label: 'Type',
                      type: 'multiselect',
                      options: [
                        'Sale',
                        'Purchase',
                        'Payment-In',
                        'Payment-Out',
                        'Credit Note',
                        'Debit Note',
                        'Sale Order',
                        'Purchase Order',
                        'Estimate',
                        'Proforma Invoice',
                        'Delivery Challan',
                        'Expense',
                        'Party to Party [Received]',
                        'Party to Party [Paid]',
                        'Manufacture',
                        'Sale FA',
                        'Purchase FA',
                        'Sale[Cancelled]',
                        'Journal Entry',
                        'Purchase (Job work)',
                        'Sale (e-Invoice)',
                        'Credit Note (e-Invoice)',
                        'Sale FA (e-Invoice)',
                        'Sale (Repeating)'
                      ]
                    },
                    { key: 'number', label: 'Number', type: 'text' },
                    { key: 'date', label: 'Date', type: 'date' },
                  ].map((col) => (
                    <th key={col.key} className="p-3 relative group">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          onClick={() => handleTxnSort(col.key)}
                          className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1 select-none"
                          title={`Sort by ${col.label}`}
                        >
                          {col.label}
                          <TableSortIcon sortConfig={txnSortConfig} colKey={col.key} />
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveFilterCol(activeFilterCol === col.key ? null : col.key);
                          }}
                          className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                            colFilters[col.key] ? 'text-sky-600' : 'text-slate-400'
                          }`}
                        >
                          <Filter className="w-3 h-3" />
                        </button>
                      </div>
                      {activeFilterCol === col.key && (
                        <TableColumnFilterPopover
                          columnKey={col.key}
                          title={col.label}
                          filterType={col.type}
                          options={col.options}
                          currentFilter={
                            typeof colFilters[col.key] === 'object'
                              ? colFilters[col.key]
                              : { category: col.type === 'date' ? 'Equal To' : 'Contains', value: colFilters[col.key] || '' }
                          }
                          onApply={(filterObj) => setColFilters({ ...colFilters, [col.key]: filterObj })}
                          onClear={() => {
                            const next = { ...colFilters };
                            delete next[col.key];
                            setColFilters(next);
                          }}
                          onClose={() => setActiveFilterCol(null)}
                        />
                      )}
                    </th>
                  ))}
                  <th className="p-3 text-right relative group">
                    <div className="flex items-center justify-end gap-1">
                      <span
                        onClick={() => handleTxnSort('total')}
                        className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1 select-none"
                        title="Sort by Total"
                      >
                        Total
                        <TableSortIcon sortConfig={txnSortConfig} colKey="total" />
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterCol(activeFilterCol === 'total' ? null : 'total');
                        }}
                        className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                          colFilters.total ? 'text-sky-600' : 'text-slate-400'
                        }`}
                      >
                        <Filter className="w-3 h-3" />
                      </button>
                    </div>
                    {activeFilterCol === 'total' && (
                      <TableColumnFilterPopover
                        columnKey="total"
                        title="Amount"
                        filterType="number"
                        currentFilter={
                          typeof colFilters.total === 'object'
                            ? colFilters.total
                            : { category: 'Range', value: colFilters.total || 0 }
                        }
                        onApply={(filterObj) => setColFilters({ ...colFilters, total: filterObj })}
                        onClear={() => {
                          const next = { ...colFilters };
                          delete next.total;
                          setColFilters(next);
                        }}
                        onClose={() => setActiveFilterCol(null)}
                      />
                    )}
                  </th>
                  <th className="p-3 text-right relative group">
                    <div className="flex items-center justify-end gap-1">
                      <span
                        onClick={() => handleTxnSort('balanceUnused')}
                        className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1 select-none"
                        title="Sort by Balance/ Unused"
                      >
                        Balance/ Unused
                        <TableSortIcon sortConfig={txnSortConfig} colKey="balanceUnused" />
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterCol(activeFilterCol === 'balanceUnused' ? null : 'balanceUnused');
                        }}
                        className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                          colFilters.balanceUnused ? 'text-sky-600' : 'text-slate-400'
                        }`}
                      >
                        <Filter className="w-3 h-3" />
                      </button>
                    </div>
                    {activeFilterCol === 'balanceUnused' && (
                      <TableColumnFilterPopover
                        columnKey="balanceUnused"
                        title="Balance"
                        filterType="number"
                        currentFilter={
                          typeof colFilters.balanceUnused === 'object'
                            ? colFilters.balanceUnused
                            : { category: 'Range', value: colFilters.balanceUnused || 0 }
                        }
                        onApply={(filterObj) => setColFilters({ ...colFilters, balanceUnused: filterObj })}
                        onClear={() => {
                          const next = { ...colFilters };
                          delete next.balanceUnused;
                          setColFilters(next);
                        }}
                        onClose={() => setActiveFilterCol(null)}
                      />
                    )}
                  </th>
                  <th className="p-3 relative group">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        onClick={() => handleTxnSort('dueDate')}
                        className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1 select-none"
                        title="Sort by Due Date"
                      >
                        Due Date
                        <TableSortIcon sortConfig={txnSortConfig} colKey="dueDate" />
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveFilterCol(activeFilterCol === 'dueDate' ? null : 'dueDate');
                        }}
                        className={`p-0.5 rounded hover:bg-slate-200 cursor-pointer ${
                          colFilters.dueDate ? 'text-sky-600' : 'text-slate-400'
                        }`}
                      >
                        <Filter className="w-3 h-3" />
                      </button>
                    </div>
                    {activeFilterCol === 'dueDate' && (
                      <TableColumnFilterPopover
                        columnKey="dueDate"
                        title="Due Date"
                        filterType="date"
                        currentFilter={
                          typeof colFilters.dueDate === 'object'
                            ? colFilters.dueDate
                            : { category: 'Equal To', value: colFilters.dueDate || '' }
                        }
                        onApply={(filterObj) => setColFilters({ ...colFilters, dueDate: filterObj })}
                        onClear={() => {
                          const next = { ...colFilters };
                          delete next.dueDate;
                          setColFilters(next);
                        }}
                        onClose={() => setActiveFilterCol(null)}
                      />
                    )}
                  </th>
                  <th className="p-3 text-center relative group">
                    <div className="flex items-center justify-center gap-1">
                      <span
                        onClick={() => handleTxnSort('status')}
                        className="cursor-pointer truncate hover:text-slate-900 flex items-center gap-1 select-none"
                        title="Sort by Status"
                      >
                        Status
                        <TableSortIcon sortConfig={txnSortConfig} colKey="status" />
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
                      <TableColumnFilterPopover
                        columnKey="status"
                        title="Status"
                        filterType="text"
                        currentFilter={
                          typeof colFilters.status === 'object'
                            ? colFilters.status
                            : { category: 'Contains', value: colFilters.status || '' }
                        }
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
                  <th className="p-3 text-center w-10">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150">
                {sortedTxns.length > 0 ? (
                  sortedTxns.map((txn) => {
                    const { rowContext, handleOpenTxn, menuConfig } = buildRowProps(txn);
                    const statusBadgeClass = renderStatusBadgeClass(txn.status);

                    return (
                      <tr
                        key={`${rowContext.canonicalType}-${rowContext.id}`}
                        onDoubleClick={handleOpenTxn}
                        className="hover:bg-slate-50 text-slate-800 cursor-pointer transition"
                        title="Double-click to View/Edit transaction"
                      >
                        <td className="p-3 font-semibold">{txn.type}</td>
                        <td className="p-3 text-slate-600">{txn.number}</td>
                        <td className="p-3 text-slate-600">{txn.date}</td>
                        <td className="p-3 text-right font-bold text-slate-900">{txn.total}</td>
                        <td className="p-3 text-right font-bold text-slate-900">{txn.balanceUnused}</td>
                        <td className="p-3 text-slate-500">{txn.dueDate || '-'}</td>
                        <td className="p-3 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusBadgeClass}`}
                          >
                            {txn.status}
                          </span>
                        </td>
                        <td
                          className="p-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                        >
                          <CommonTableRowActions
                            row={rowContext}
                            docType={rowContext.docType}
                            showOnlyMenu={true}
                            customMenuItems={menuConfig.customMenuItems}
                            hiddenActions={menuConfig.hiddenActions}
                            disabledActions={menuConfig.disabledActions}
                            onViewEdit={() => handleOpenTxn()}
                            onGenerateEInvoice={() => onGenerateEInvoiceTxn?.(rowContext)}
                            onReceivePayment={() => onReceivePaymentTxn?.(rowContext)}
                            onConvertToReturn={() => onConvertToReturnTxn?.(rowContext)}
                            onConvertToSale={() => onConvertToSaleTxn?.(rowContext)}
                            onConvertToBill={() => onConvertToBillTxn?.(rowContext)}
                            onPreviewDeliveryChallan={() => onPreviewChallanTxn?.(rowContext)}
                            onCancelInvoice={() => onCancelTxn?.(rowContext)}
                            onDelete={() => onDeleteTxn?.(rowContext)}
                            onDuplicate={() => onDuplicateTxn?.(rowContext)}
                            onOpenPdf={() => onOpenPdfTxn?.(rowContext)}
                            onPreview={() => onPreviewTxn?.(rowContext)}
                            onPrint={() => onPrintTxn?.(rowContext)}
                            onViewHistory={() => onViewHistoryTxn?.(rowContext)}
                          />
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="8" className="p-12 text-center text-slate-400 font-medium">
                      No transactions found for {selectedParty.name}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="flex-1 flex items-center justify-center text-slate-400 text-xs">
          Select a party from the list to view transaction details
        </div>
      )}
    </div>
  );
}
