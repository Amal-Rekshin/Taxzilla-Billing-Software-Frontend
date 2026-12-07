import React from 'react';
import { createPortal } from 'react-dom';
import { Clock, CreditCard, Download, Loader2, Printer, Truck, X } from 'lucide-react';
import { DocumentPreviewModal } from '../../../context/PreviewContext';
import useBankAccounts from '../../../hooks/useBankAccounts';
import { encodeBankAccountMode, formatBankAccountLabel } from '../../../utils/paymentModes';
import CreatePaymentInModal from '../sales/CreatePaymentInModal';
import CreatePaymentOutModal from '../purchases/CreatePaymentOutModal';

const formatHistoryActionLabel = (action) => {
  const raw = String(action || 'EVENT').replace(/_/g, ' ').trim();
  return raw.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
};

const formatHistoryDetails = (details) => {
  if (!details || typeof details !== 'object') return '';
  const parts = [];
  if (details.number) parts.push(`Doc: ${details.number}`);
  if (details.jobNo) parts.push(`Job: ${details.jobNo}`);
  if (details.partyName) parts.push(`Party: ${details.partyName}`);
  if (details.finishedGood) parts.push(`Item: ${details.finishedGood}`);
  if (details.amount !== undefined && details.amount !== null) {
    parts.push(`Amount: ₹ ${Number(details.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
  }
  if (details.discountAmount !== undefined && Number(details.discountAmount) > 0) {
    parts.push(`Discount: ₹ ${Number(details.discountAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
  }
  if (details.mode) parts.push(`Mode: ${details.mode}`);
  if (details.reference) parts.push(`Ref: ${details.reference}`);
  if (details.balanceAfter !== undefined && details.balanceAfter !== null) {
    parts.push(`Balance: ₹ ${Number(details.balanceAfter).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
  }
  if (details.returnNumber) parts.push(`Return: ${details.returnNumber}`);
  if (details.documentNumber) parts.push(`Linked: ${details.documentNumber}`);
  if (details.returnTotal !== undefined && details.returnTotal !== null) {
    parts.push(`Return Total: ₹ ${Number(details.returnTotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
  } else if (details.total !== undefined && details.total !== null) {
    parts.push(`Total: ₹ ${Number(details.total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
  }
  if (details.status) parts.push(`Status: ${details.status}`);
  return parts.join(' • ');
};

export default function PartyTransactionModals({
  activeModal,
  selectedTxn,
  onCloseModal,
  // Payment collection / vendor payout state
  paymentForm,
  setPaymentForm,
  isSavingPayment,
  onConfirmPayment,
  // Challan modal state
  isChallanLoading,
  onPrintChallan,
  onOpenChallanPdf,
  // History modal state
  historyEvents,
  isHistoryLoading,
  historyError,
  // Preview modal state
  previewTxn,
  onClosePreview,
  // Payment In / Out editor modal state
  paymentInEditData,
  onClosePaymentInModal,
  onSavedPaymentIn,
  paymentOutEditData,
  onClosePaymentOutModal,
  onSavedPaymentOut,
}) {
  const bankAccounts = useBankAccounts();
  const isPurchasePayment = selectedTxn?.canonicalType === 'PURCHASE_BILL';

  return (
    <>
      {/* 1. Receive Payment (Sale Invoice) / Record Payment (Purchase Bill) */}
      {activeModal === 'payment' && selectedTxn &&
        createPortal(
          <div className="fixed inset-0 z-[99999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className={`${isPurchasePayment ? 'bg-[#753c8d]' : 'bg-emerald-600'} text-white px-5 py-3.5 flex items-center justify-between`}>
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-white/90" />
                  <div>
                    <h3 className="font-bold text-sm">
                      {isPurchasePayment ? 'Record Payment Out' : 'Receive Payment'}
                    </h3>
                    <p className="text-[11px] text-white/80">Document: {selectedTxn.docNo}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseModal}
                  disabled={isSavingPayment}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex justify-between items-center gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">
                      {isPurchasePayment ? 'Supplier / Party' : 'Customer / Party'}
                    </span>
                    <span className="font-bold text-slate-800 truncate block">{selectedTxn.partyName}</span>
                    <span className="text-[10px] text-slate-500">Total: ₹ {Number(selectedTxn.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Balance Due</span>
                    <span className="font-extrabold text-rose-600 text-sm">
                      ₹ {Number(selectedTxn.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-bold text-xs mb-1">Payment Date</label>
                    <input
                      type="date"
                      value={paymentForm.date}
                      onChange={(e) => setPaymentForm((prev) => ({ ...prev, date: e.target.value }))}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-bold text-xs mb-1">Amount (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={paymentForm.amount}
                      onChange={(e) => setPaymentForm((prev) => ({ ...prev, amount: e.target.value }))}
                      placeholder="Enter amount..."
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm font-bold text-slate-900 outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1">Payment Mode</label>
                  <div className="grid grid-cols-4 gap-2">
                    {['Cash', 'Bank Transfer', 'Cheque', 'UPI'].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setPaymentForm((prev) => ({ ...prev, mode }))}
                        className={`py-1.5 text-center text-xs font-semibold rounded-lg border transition cursor-pointer ${
                          paymentForm.mode === mode
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-bold'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                  {bankAccounts.length > 0 && (
                    <div className="mt-2">
                      <select
                        value={bankAccounts.some((a) => encodeBankAccountMode(a.id) === paymentForm.mode) ? paymentForm.mode : ''}
                        onChange={(e) => {
                          if (e.target.value) setPaymentForm((prev) => ({ ...prev, mode: e.target.value }));
                        }}
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white outline-none focus:border-emerald-500 cursor-pointer"
                      >
                        <option value="">Or select Bank Account...</option>
                        {bankAccounts.map((acc) => (
                          <option key={acc.id} value={encodeBankAccountMode(acc.id)}>
                            {formatBankAccountLabel(acc)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1">Reference / Cheque No (Optional)</label>
                  <input
                    type="text"
                    value={paymentForm.reference}
                    onChange={(e) => setPaymentForm((prev) => ({ ...prev, reference: e.target.value }))}
                    placeholder="e.g. UPI Ref / Cheque No / Transaction ID"
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={onCloseModal}
                    disabled={isSavingPayment}
                    className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded-lg hover:bg-slate-50 cursor-pointer text-xs disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSavingPayment}
                    onClick={onConfirmPayment}
                    className={`px-5 py-2 ${isPurchasePayment ? 'bg-[#753c8d] hover:bg-[#602e75]' : 'bg-emerald-600 hover:bg-emerald-700'} text-white font-bold rounded-lg transition cursor-pointer shadow-xs text-xs disabled:opacity-60 inline-flex items-center gap-1.5`}
                  >
                    {isSavingPayment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSavingPayment ? 'Saving…' : 'Save Payment'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 2. Delivery Challan Preview Modal */}
      {activeModal === 'challan' && selectedTxn &&
        createPortal(
          <div className="fixed inset-0 z-[99999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className="bg-sky-700 text-white px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Truck className="w-5 h-5 text-sky-200" />
                  <div>
                    <h3 className="font-bold text-sm">Delivery Challan Preview — {selectedTxn.docNo}</h3>
                    <p className="text-[11px] text-sky-200">{selectedTxn.partyName}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseModal}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs text-slate-700">
                <div className="border border-slate-200 p-4 rounded-xl bg-slate-50/50 space-y-1">
                  <div className="font-bold text-slate-500 uppercase text-[10px] tracking-wide">Consignee / Delivery Address</div>
                  <div className="text-slate-800 font-bold text-sm">{selectedTxn.partyName}</div>
                  <div className="text-slate-600 text-[11px] whitespace-pre-line">
                    {selectedTxn.shippingAddress || selectedTxn.billingAddress || 'Address not provided'}
                  </div>
                  {selectedTxn.phone && <div className="text-slate-500 text-[11px]">Phone: {selectedTxn.phone}</div>}
                  <div className="text-slate-500 text-[11px]">Document Date: {selectedTxn.date || '-'}</div>
                </div>

                {isChallanLoading ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                    <span>Loading challan items…</span>
                  </div>
                ) : (
                  <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left">
                      <thead className="bg-slate-100 text-slate-600 sticky top-0">
                        <tr>
                          <th className="px-2.5 py-1.5 font-semibold">#</th>
                          <th className="px-2.5 py-1.5 font-semibold">Item / Description</th>
                          <th className="px-2.5 py-1.5 font-semibold">HSN</th>
                          <th className="px-2.5 py-1.5 font-semibold text-right">Qty</th>
                          <th className="px-2.5 py-1.5 font-semibold">Unit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const lineSource = Array.isArray(selectedTxn.items) && selectedTxn.items.length > 0
                            ? selectedTxn.items
                            : (Array.isArray(selectedTxn.rows) && selectedTxn.rows.length > 0
                              ? selectedTxn.rows
                              : (Array.isArray(selectedTxn.rawMaterials) ? selectedTxn.rawMaterials : []));
                          const visibleLines = lineSource.filter((it) => it && (it.item || it.name || it.itemName || it.description));
                          if (visibleLines.length === 0) {
                            return <tr><td colSpan={5} className="px-3 py-4 text-center text-slate-400">No items recorded on this document</td></tr>;
                          }
                          return visibleLines.map((it, idx) => (
                            <tr key={it.id || idx} className="border-t border-slate-100">
                              <td className="px-2.5 py-1.5 text-slate-400">{idx + 1}</td>
                              <td className="px-2.5 py-1.5 font-semibold text-slate-800">{it.item || it.itemName || it.name || it.description}</td>
                              <td className="px-2.5 py-1.5 text-slate-500">{it.hsn || it.hsnSac || '-'}</td>
                              <td className="px-2.5 py-1.5 text-right font-semibold">{it.qty ?? it.quantity ?? 1}</td>
                              <td className="px-2.5 py-1.5 text-slate-600">{it.unit || 'NOS'}</td>
                            </tr>
                          ));
                        })()}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={onCloseModal}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Close
                  </button>
                  {selectedTxn?.meta?.supportsPdf && (
                    <button
                      type="button"
                      onClick={() => onOpenChallanPdf?.(selectedTxn)}
                      className="px-3.5 py-2 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 font-semibold cursor-pointer flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Open PDF</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onPrintChallan?.(selectedTxn)}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer transition shadow-xs flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Challan</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 3. Real Activity History Modal */}
      {activeModal === 'history' && selectedTxn &&
        createPortal(
          <div className="fixed inset-0 z-[99999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className="bg-indigo-700 text-white px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-indigo-200" />
                  <div>
                    <h3 className="font-bold text-sm">Transaction Activity History</h3>
                    <p className="text-[11px] text-indigo-200">{selectedTxn.type} • {selectedTxn.docNo}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseModal}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                {isHistoryLoading ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    <span>Loading audit activity…</span>
                  </div>
                ) : historyError ? (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                    {historyError}
                  </div>
                ) : historyEvents.length === 0 ? (
                  <div className="py-6 text-center text-slate-500">
                    No activity events recorded for this transaction yet.
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto space-y-4 border-l-2 border-indigo-200 ml-3 pl-4 pr-1">
                    {historyEvents.map((ev, idx) => {
                      const ts = ev.at ? new Date(ev.at).toLocaleString('en-IN') : '';
                      const actor = ev.actorName || ev.actor || 'System';
                      const detailText = formatHistoryDetails(ev.details);
                      return (
                        <div key={`${ev.action}-${ev.at || idx}`} className="relative">
                          <div className="absolute -left-[23px] top-0.5 w-3 h-3 rounded-full bg-indigo-600 ring-2 ring-white" />
                          <div className="font-bold text-slate-800">{formatHistoryActionLabel(ev.action)}</div>
                          <div className="text-slate-400 text-[11px]">
                            {ts}{ts && actor ? ' • ' : ''}{actor ? `by ${actor}` : ''}
                          </div>
                          {detailText && (
                            <div className="text-slate-600 mt-0.5">{detailText}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={onCloseModal}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg transition cursor-pointer text-xs"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 4. Read-Only Preview Modal */}
      {previewTxn && (
        <DocumentPreviewModal
          data={previewTxn.data}
          type={previewTxn.docType}
          onClose={onClosePreview}
        />
      )}

      {/* 5. Payment In View/Edit / Duplicate Modal */}
      {paymentInEditData && (
        <CreatePaymentInModal
          editData={paymentInEditData}
          onClose={onClosePaymentInModal}
          onSave={onSavedPaymentIn}
        />
      )}

      {/* 6. Payment Out View/Edit / Duplicate Modal */}
      {paymentOutEditData && (
        <CreatePaymentOutModal
          isOpen={true}
          editData={paymentOutEditData}
          onClose={onClosePaymentOutModal}
          onSave={onSavedPaymentOut}
        />
      )}
    </>
  );
}
