import {
  ArrowUpRight,
  Calculator,
  Calendar,
  ChevronDown,
  Clock,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import api, { authStore } from '../../../services/api';
import { accountsStorage } from '../../../utils/accountsStorage';
import partiesStorage from '../../../utils/partiesStorage';
import { encodeBankAccountMode, formatBankAccountLabel, pickAccountForMode, toPaymentCode } from '../../../utils/paymentModes';
import useBankAccounts from '../../../hooks/useBankAccounts';
import salesStorage from '../../../utils/salesStorage';
import { requireParty } from '../../../utils/partyValidation';
import QuickCalculatorModal from '../../common/QuickCalculatorModal';

export default function CreatePaymentOutModal({ onClose, onSave, editData = null }) {
  const bankAccounts = useBankAccounts();
  // Modal Form State
  const [partyName, setPartyName] = useState(editData?.partyName || editData?.party || '');
  const [receiptNo, setReceiptNo] = useState(() => {
    if (editData?.receiptNo) {
      return String(editData.receiptNo).replace(/^OUT-0*/i, '');
    }
    const existing = salesStorage.getPaymentsOut() || [];
    if (existing.length === 0) return '1';
    const nums = existing.map((p) => {
      const match = String(p.receiptNo || '').match(/\d+/);
      return match ? parseInt(match[0], 10) : 0;
    });
    const nextVal = Math.max(0, ...nums) + 1;
    return String(nextVal);
  });
  const [paymentDate, setPaymentDate] = useState(() => {
    if (editData?.date) return editData.date;
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    return `${day}/${month}/${year}`;
  });
  const [paymentTime, setPaymentTime] = useState(() => {
    if (editData?.time) return editData.time;
    return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  });
  const [paymentType, setPaymentType] = useState(editData?.paymentType || 'Bank Transfer');
  const [referenceNo, setReferenceNo] = useState(editData?.referenceNo || '');
  const [description, setDescription] = useState(editData?.description || '');
  const [paidAmount, setPaidAmount] = useState(() => {
    if (editData?.paidAmount !== undefined) return String(editData.paidAmount);
    if (editData?.receivedPaid !== undefined) return String(editData.receivedPaid);
    if (editData?.total !== undefined) return String(editData.total);
    return '';
  });
  const [discountAmount, setDiscountAmount] = useState(
    editData?.discountAmount ? String(editData.discountAmount) : ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Toast function to mimic MainApp behavior
  const triggerToast = (message, type = 'success') => {
    const event = new CustomEvent('trigger-toast', {
      detail: { message, type }
    });
    window.dispatchEvent(event);
  };

  // Dropdowns & Calculator
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const calculatorBtnRef = useRef(null);
  const modalRef = useRef(null);

  // Dynamic parties from centralized storage with live reactive subscription
  const [partiesList, setPartiesList] = useState(() => {
    try {
      return (partiesStorage && typeof partiesStorage.getParties === 'function')
        ? (partiesStorage.getParties() || [])
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (partiesStorage && typeof partiesStorage.subscribe === 'function') {
      return partiesStorage.subscribe((parties) => {
        setPartiesList(parties || []);
      });
    }
    const handler = () => {
      setPartiesList(partiesStorage?.getParties?.() || []);
    };
    if (typeof window !== 'undefined' && partiesStorage?.EVENT_NAME) {
      window.addEventListener(partiesStorage.EVENT_NAME, handler);
      return () => window.removeEventListener(partiesStorage.EVENT_NAME, handler);
    }
  }, []);

  // The party currently chosen. The edited payment's own party id is used only while its name is still the one
  // selected, so picking another vendor never keeps saving the old one.
  const selectedParty = useMemo(() => {
    const name = (partyName || '').toLowerCase().trim();
    if (!name) return null;
    const editName = String(editData?.partyName || editData?.party || '').toLowerCase().trim();
    if (editData?.partyId && name === editName) {
      const original = partiesList.find((p) => String(p.id) === String(editData.partyId));
      if (original) return original;
    }
    return partiesList.find((p) => p.name?.toLowerCase().trim() === name) || null;
  }, [partyName, partiesList, editData]);

  const numPaid = parseFloat(paidAmount) || 0;
  const numDiscount = parseFloat(discountAmount) || 0;
  const totalAmount = Math.max(0, numPaid - numDiscount);

  const handleSave = async (stayOpen = false) => {
    // A party is mandatory and must be an existing party of this firm.
    const partyCheck = requireParty({ partyId: selectedParty?.id, partyName, kind: 'party' });
    if (!partyCheck.ok) return;
    if (!paidAmount || parseFloat(paidAmount) <= 0) {
      alert('Please enter a valid Paid Amount');
      return;
    }

    setIsSubmitting(true);
    try {
      const formattedReceiptNo = receiptNo.startsWith('OUT-')
        ? receiptNo
        : `OUT-${String(receiptNo).padStart(3, '0')}`;

      let finalId = editData?.id || Date.now();
      const isUUID = (str) => /^[0-9a-fA-F-]{36}$/.test(String(str || ''));

      // If backend token is present, persist directly to PostgreSQL database
      if (authStore.getToken()) {
        try {
          // 1. Resolve party UUID (create vendor party if not found on backend)
          let partyId = selectedParty?.id;
          if (!partyId || !isUUID(partyId)) {
            const found = partiesList.find(
              (p) => p.name?.trim().toLowerCase() === partyName.trim().toLowerCase() && isUUID(p.id)
            );
            if (found) {
              partyId = found.id;
            } else if (typeof partiesStorage.addParty === 'function') {
              const newParty = await partiesStorage.addParty({
                name: partyName.trim(),
                type: 'VENDOR',
              });
              if (newParty?.id) {
                partyId = newParty.id;
              }
            }
          }

          // 2. Resolve account UUID
          let accounts = accountsStorage.getAccounts();
          if (!accounts || accounts.length === 0) {
            accounts = await accountsStorage.syncFromBackend();
          }
          // UPI / Card / Cheque / Bank Transfer / Net Banking pay from a bank account, Cash from cash-in-hand.
          const targetAccountId = pickAccountForMode(accounts, paymentType)?.id || null;

          // 3. Format Date to YYYY-MM-DD
          const getIsoDate = (dStr) => {
            if (!dStr) return new Date().toISOString().split('T')[0];
            const parts = String(dStr).split(/[-/]/);
            if (parts.length === 3) {
              if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
              return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
            }
            return new Date().toISOString().split('T')[0];
          };

          // 4. Map payment mode (label -> backend code)
          const backendMode = toPaymentCode(paymentType);

          const backendRef = referenceNo.trim() && referenceNo.trim() !== '-'
            ? `${formattedReceiptNo} | ${referenceNo.trim()}`
            : formattedReceiptNo;

          if (partyId && isUUID(partyId)) {
            const payload = {
              direction: 'OUT',
              partyId,
              accountId: targetAccountId,
              date: getIsoDate(paymentDate),
              amount: totalAmount,
              mode: backendMode,
              reference: backendRef,
              notes: description.trim(),
              // Structured field since V5 (was a "[Discount: ₹x]" suffix of the notes).
              discountAmount: numDiscount > 0 ? numDiscount : 0,
              // Keep existing bill allocations (e.g. direct settlements) so editing does not reopen paid bills.
              allocations: Object.entries(editData?.allocations || {})
                .filter(([txId, amt]) => isUUID(txId) && Number(amt) > 0)
                .map(([transactionId, amount]) => ({ transactionId, amount: Number(amount) })),
            };

            // Update in place when editing; delete + create could lose the payment if the create failed.
            const savedBackendPayment = editData?.id && isUUID(editData.id)
              ? await api.payments.update(editData.id, payload)
              : await api.payments.create(payload);

            if (savedBackendPayment?.id) {
              finalId = savedBackendPayment.id;
            }
            accountsStorage.syncFromBackend().catch(() => {});
            partiesStorage.syncFromBackend?.().catch(() => {});
            salesStorage.syncFromBackend?.(true).catch(() => {});
          }
        } catch (backendErr) {
          const errMsg = backendErr?.message || 'Unable to save payment on server.';
          console.warn('[CreatePaymentOutModal] Backend payment save failed:', errMsg, backendErr);
          triggerToast(`Payment not saved: ${errMsg}`, 'error');
          if (typeof window !== 'undefined' && typeof window.alert === 'function') {
            window.alert(`Payment-Out not saved.\n\n${errMsg}`);
          }
          return;
        }
      }

      const paymentRecord = {
        id: finalId,
        receiptNo: formattedReceiptNo,
        date: paymentDate,
        time: paymentTime,
        partyName: partyCheck.partyName,
        partyId: partyCheck.partyId,
        paymentType,
        referenceNo: referenceNo.trim() || '-',
        categoryName: 'Vendor Payment',
        type: 'Payment-Out',
        total: totalAmount,
        receivedPaid: totalAmount,
        paidAmount: numPaid,
        balance: 0.0,
        status: 'Paid',
        discountAmount: numDiscount,
        description: description.trim(),
        paymentMode: paymentType,
        allocations: editData?.allocations || {},
      };

      const updated = salesStorage.savePaymentOut(paymentRecord);
      if (onSave) {
        onSave(paymentRecord, updated);
      }
      triggerToast('Payment-Out voucher saved successfully!');

      if (stayOpen) {
        setPartyName('');
        setReceiptNo(String(Number(receiptNo) + 1));
        setPaidAmount('');
        setDiscountAmount('');
        setReferenceNo('');
        setDescription('');
      } else if (onClose) {
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans select-none animate-in fade-in duration-150">
      <div ref={modalRef} className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200 relative animate-in zoom-in-95 duration-200">
        {/* 1. MODAL HEADER */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100 bg-white">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-purple-50 flex items-center justify-center text-[#753c8d]">
              <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
            </div>
            <h2 className="text-lg font-bold text-slate-800 tracking-tight">Payment-Out</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              ref={calculatorBtnRef}
              type="button"
              onClick={() => setShowCalculator((prev) => !prev)}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                showCalculator
                  ? 'bg-purple-100 text-[#753c8d]'
                  : 'hover:bg-slate-100 text-slate-500 hover:text-slate-700'
              }`}
              title="Quick Calculator"
            >
              <Calculator className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-rose-50 rounded-full text-slate-400 hover:text-rose-600 transition cursor-pointer"
            >
              <X className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* 2. MODAL BODY */}
        <div className="p-6 space-y-5 bg-white max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN */}
            <div className="col-span-7 space-y-4">
              {/* Party Select Input */}
              <div className="relative">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Vendor / Party Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    data-party-field="party"
                    aria-required="true"
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white appearance-none cursor-pointer pr-8"
                  >
                    <option value="">Select Vendor / Party *</option>
                    {partiesList.map((p) => (
                      <option key={p.id || p.name} value={p.name}>
                        {p.name} {p.phone && p.phone !== '-' ? `(${p.phone})` : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
                </div>
              </div>

              {/* Payment Type Selector */}
              <div className="relative">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Payment Type
                </label>
                <div className="relative">
                  <select
                    value={paymentType}
                    onChange={(e) => setPaymentType(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white appearance-none cursor-pointer pr-8"
                  >
                    <option value="Bank Transfer">Bank Transfer / NEFT / RTGS</option>
                    <option value="Cash">Cash</option>
                    <option value="Cheque">Cheque</option>
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                    <option value="Net Banking">Net Banking</option>
                    {bankAccounts.length > 0 && (
                      <optgroup label="Bank Accounts">
                        {bankAccounts.map((acc) => (
                          <option key={acc.id} value={encodeBankAccountMode(acc.id)}>
                            {formatBankAccountLabel(acc)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
                </div>
              </div>

              {/* Reference / Cheque No */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {paymentType === 'Cheque' ? 'Cheque Reference Number *' : 'Reference / Cheque No'}
                </label>
                <input
                  type="text"
                  placeholder={paymentType === 'Cheque' ? 'Enter Cheque Reference No.' : 'e.g. UTR / CHQ-10492'}
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#753c8d] bg-white font-mono"
                />
              </div>

              {/* Description / Notes */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Description / Notes
                </label>
                <textarea
                  rows="2"
                  placeholder="Add payment notes or reason..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#753c8d] bg-white resize-none"
                />
              </div>
            </div>

            {/* RIGHT COLUMN */}
            <div className="col-span-5 space-y-4">
              {/* Receipt No */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Payment Receipt No
                </label>
                <div className="flex items-center border border-slate-300 rounded-lg px-3 py-2 focus-within:border-[#753c8d] bg-white">
                  <span className="text-slate-400 text-xs font-mono font-bold mr-1">OUT-</span>
                  <input
                    type="text"
                    value={receiptNo}
                    onChange={(e) => setReceiptNo(e.target.value)}
                    className="w-full text-xs font-bold text-slate-800 outline-none font-mono"
                  />
                </div>
              </div>

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Date</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg pl-8 pr-2 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#753c8d] bg-white"
                    />
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Time</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={paymentTime}
                      onChange={(e) => setPaymentTime(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg pl-8 pr-2 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#753c8d] bg-white"
                    />
                    <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>
              </div>

              {/* Paid Amount */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Paid Amount (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    step="1"
                    min={0}
                    placeholder="0.00"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg pl-7 pr-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-[#753c8d] font-mono bg-white"
                  />
                </div>
              </div>

              {/* Discount Amount */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Discount Received (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    placeholder="0.00"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg pl-7 pr-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#753c8d] font-mono bg-white"
                  />
                </div>
              </div>

              {/* Total Settlement Box */}
              <div className="p-3 bg-purple-50/80 rounded-xl border border-purple-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-purple-900">Total Settlement:</span>
                <span className="font-mono font-extrabold text-base text-[#753c8d]">
                  ₹ {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. MODAL FOOTER */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSave(true)}
              className="px-4 py-2 border border-[#753c8d] text-[#753c8d] hover:bg-purple-50 font-bold text-xs rounded-lg transition cursor-pointer disabled:opacity-50"
            >
              Save &amp; New
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSave(false)}
              className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-6 py-2 rounded-lg shadow-md hover:shadow-lg transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : 'Save Payment-Out'}
            </button>
          </div>
        </div>

        {/* Quick Calculator Modal */}
        {showCalculator && (
          <QuickCalculatorModal
            isOpen={showCalculator}
            anchorRef={calculatorBtnRef}
            modalRef={modalRef}
            onClose={() => setShowCalculator(false)}
            onApply={(val) => {
              setPaidAmount(String(val));
              setShowCalculator(false);
            }}
          />
        )}
      </div>
    </div>
  );
}
