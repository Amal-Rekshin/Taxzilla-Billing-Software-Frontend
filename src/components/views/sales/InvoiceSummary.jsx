import {
  Camera,
  ChevronDown,
  Copy,
  Eye,
  FileText,
  ListCheck,
  Mail,
  Plus,
  Printer,
  TrendingUp,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { usePreview } from '../../../context/PreviewContext';
import { useActiveGstRates } from '../../../data/taxRates';
import { formatDateDisplay } from '../../../utils/dateUtils';
import partiesStorage from '../../../utils/partiesStorage';
import salesStorage, { describeSaveError } from '../../../utils/salesStorage';
import { isPartySelectionError, notifyPartyError, partyErrorMessage, requireParty } from '../../../utils/partyValidation';
import settingsStorage from '../../../utils/settingsStorage';
import itemsStorage from '../../../utils/itemsStorage';
import { mergeIdenticalRows, validateItemRows } from '../../../utils/gstValidation';
import useBankAccounts from '../../../hooks/useBankAccounts';
import { encodeBankAccountMode, extractAccountIdFromPaymentMode, formatBankAccountLabel } from '../../../utils/paymentModes';
import { shareDocumentWithPdf } from '../../../utils/reportDocumentShare';
import { printDocument } from '../../../documents/documentService';

export default function InvoiceSummary({
  saleType,
  paymentType,
  setPaymentType,
  chequeRefNo,
  setChequeRefNo,
  showTermsInput,
  setShowTermsInput,
  terms,
  setTerms,
  showDescInput,
  setShowDescInput,
  description,
  setDescription,
  imageInputRef,
  handleImageUpload,
  uploadedImages = [],
  setUploadedImages,
  docInputRef,
  handleDocUpload,
  uploadedDocs = [],
  setUploadedDocs,
  overallDiscountPercent,
  handleOverallDiscountPercentChange,
  overallDiscountAmount,
  handleOverallDiscountAmountChange,
  subtotalSum = 0,
  overallTaxType,
  setOverallTaxType,
  overallTaxAmount = 0,
  isRoundOff,
  setIsRoundOff,
  rawTotal,
  finalTotal = 0,
  isCash,
  isReceivedChecked,
  receivedAmount,
  effectiveReceived = 0,
  effectiveBalance = 0,
  updateCurrentTab,
  onClose,
  setShowMarginModal,
  shareMenuRef,
  showShareMenu,
  setShowShareMenu,
  billingName,
  partySearch,
  invoiceNo,
  setSaveMenuFeedbackToast,
  currentTab,
  phoneNo,
  billingAddress,
  shippingAddress,
  stateOfSupply,
  supply,
  invoiceDate,
  dueDate,
  invoiceTime,
  priceTaxType,
  finalDiscount = 0,
  onSave,
}) {
  const activeGstRates = useActiveGstRates();
  const { openPreview } = usePreview();
  const [isSaving, setIsSaving] = useState(false);
  const bankAccounts = useBankAccounts();

  const [settings, setSettings] = useState(() => settingsStorage.getSettings());
  useEffect(() => {
    return settingsStorage.subscribe((updated) => setSettings((prev) => ({ ...prev, ...updated })));
  }, []);

  const estimatedProfit = useMemo(() => {
    let cost = 0;
    (currentTab.rows || []).forEach((r) => {
      if (!r.item && !r.itemName) return;
      const q = parseFloat(r.qty) || 0;
      let pCost = parseFloat(r.purchasePrice);
      if (isNaN(pCost) || pCost <= 0) {
        try {
          const catalog = itemsStorage.getProducts?.() || [];
          const matched = catalog.find((p) => (r.itemId && p.id === r.itemId) || (r.item && (p.name === r.item || p.itemName === r.item)));
          if (matched && matched.purchasePrice && !isNaN(parseFloat(matched.purchasePrice)) && parseFloat(matched.purchasePrice) > 0) {
            pCost = parseFloat(matched.purchasePrice);
          } else if (matched && matched.buyingPrice && !isNaN(parseFloat(matched.buyingPrice)) && parseFloat(matched.buyingPrice) > 0) {
            pCost = parseFloat(matched.buyingPrice);
          }
        } catch (e) {
          // ignore
        }
      }
      if (isNaN(pCost) || pCost <= 0) {
        const uPrice = parseFloat(r.pricePerUnit || r.rate || r.unitPrice || (r.qty && r.amount ? r.amount / r.qty : 0)) || 0;
        pCost = uPrice * 0.75;
      }
      cost += q * pCost;
    });
    const rev = parseFloat(finalTotal) || 0;
    const profit = Math.max(0, rev - cost);
    const margin = rev > 0 ? ((profit / rev) * 100).toFixed(1) : '0.0';
    return { profit: profit.toFixed(2), margin };
  }, [currentTab.rows, finalTotal]);

  const getInvoiceRecord = () => {
    // No placeholder name: an invoice without a customer is blocked on Save.
    const party = (billingName || partySearch || '').trim();
    const finalDoc = String(invoiceNo || currentTab.invoiceNo || currentTab.invoiceDocNo || '').trim() || 'INV-0001';
    const targetId = currentTab.isConversion
      ? Date.now()
      : (currentTab.originalRecordId ?? currentTab.id ?? Date.now());

    const numFinalTotal = parseFloat(finalTotal) || 0;
    const numRawTotal = rawTotal !== undefined && rawTotal !== null ? parseFloat(rawTotal) : numFinalTotal;
    const roundOffAmt = isRoundOff ? Number((numFinalTotal - numRawTotal).toFixed(2)) : 0;

    const resolvedSaleType = saleType || currentTab.saleType || (effectiveBalance > 0 ? 'Credit' : 'Cash');
    // A mode of payment only makes sense when money was actually received; otherwise it is a credit sale.
    const resolvedPaymentType = effectiveReceived > 0 ? (paymentType || 'Cash') : 'Credit';
    const resolvedStatus = (() => {
      if (numFinalTotal > 0 && effectiveReceived >= numFinalTotal) {
        return 'Paid';
      }
      if (effectiveReceived > 0) {
        return 'Partial';
      }
      return 'Unpaid';
    })();

    const isNewDocument = Boolean(currentTab.isConversion) || (!currentTab.originalRecordId && !currentTab.originalDocNo);
    return {
      id: targetId,
      isNewDocument,
      autoNumber: isNewDocument && currentTab.autoNumber !== false,
      originalRecordId: currentTab.isConversion ? null : (currentTab.originalRecordId || null),
      origDocNo: currentTab.isConversion ? null : (currentTab.originalDocNo || null),
      originalDocNo: currentTab.isConversion ? null : (currentTab.originalDocNo || null),
      docNo: finalDoc,
      invoiceNo: finalDoc,
      invoiceNum: finalDoc,
      party,
      partyId: currentTab.partyId || null,
      customerName: party,
      billingName: party,
      phone: phoneNo,
      billingAddress,
      shippingAddress,
      stateOfSupply,
      godown: currentTab.godown || 'Main Godown',
      poNo: currentTab.poNo || '',
      poDate: currentTab.poDate || '',
      ewayBillNo: currentTab.ewayBillNo || currentTab.eWayBillNumber || '',
      supplyType: currentTab.supplyType || '',
      ...(currentTab.vehicleNo ? { vehicleNo: currentTab.vehicleNo } : {}),
      isWholesale: Boolean(currentTab.isWholesale),
      saleType: resolvedSaleType,
      date: formatDateDisplay(invoiceDate),
      dueDate: dueDate ? formatDateDisplay(dueDate) : formatDateDisplay(invoiceDate),
      // The term that produced the due date is saved with the invoice (credit sales only).
      paymentTerms: resolvedSaleType === 'Credit' ? (currentTab.paymentTerms || '') : '',
      time: invoiceTime,
      total: numFinalTotal,
      grandTotal: numFinalTotal,
      isRoundOff: Boolean(isRoundOff),
      roundOff: Boolean(isRoundOff),
      applyRoundOff: Boolean(isRoundOff),
      roundOffAmount: roundOffAmt,
      received: effectiveReceived,
      paidAmount: effectiveReceived,
      balance: effectiveBalance,
      status: resolvedStatus,
      paymentType: resolvedPaymentType,
      paymentMode: resolvedPaymentType,
      accountId: resolvedPaymentType === 'Credit' ? null : extractAccountIdFromPaymentMode(resolvedPaymentType),
      chequeRefNo: resolvedPaymentType === 'Cheque' ? chequeRefNo : '',
      transaction: 'Sale',
      priceTaxType,
      overallDiscountPercent: currentTab.overallDiscountPercent || '',
      overallDiscountAmount: String(finalDiscount ? finalDiscount.toFixed(2) : (currentTab.overallDiscountAmount || '')),
      discount: finalDiscount,
      subtotal: subtotalSum,
      rows: currentTab.rows,
      items: currentTab.rows,
      tableRows: currentTab.rows,
      uploadedImages,
      uploadedDocs,
      description,
      notes: description,
      terms,
      additionalField1: currentTab.additionalField1 || '',
      dateField2: currentTab.dateField2 || '',
      additionalCharges: currentTab.additionalChargesTotal || 0,
      shippingCharge: currentTab.shippingCharge || '',
      packagingCharge: currentTab.packagingCharge || '',
      otherCharge: currentTab.otherCharge || '',
      customFields: {
        ...(currentTab.additionalField1 ? { [settings.additionalField1Text || 'Additional Field 1']: currentTab.additionalField1 } : {}),
        ...(currentTab.dateField2 ? { [settings.dateField2Text || 'Date Field 2']: currentTab.dateField2 } : {}),
      },
    };
  };

  return (
    <>
      {/* BOTTOM ACTION & SUMMARY SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-2">
        {/* Left Buttons: Payment Type (for Credit) + Terms, Description, Image, Document */}
        <div className="lg:col-span-7 space-y-4">
          {saleType === 'Credit' && settings.linkPaymentsInvoices !== false && (
            <div className="space-y-2">
              <div className="w-52 border border-slate-300 rounded-lg p-2.5 bg-white space-y-1">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Payment Type
                </label>
                <select
                  value={paymentType}
                  onChange={(e) => {
                    const nextMode = e.target.value;
                    if (nextMode === 'Credit') {
                      updateCurrentTab({
                        paymentType: 'Credit',
                        isReceivedChecked: false,
                        receivedAmount: '',
                      });
                    } else if (nextMode === 'Cheque' && !isReceivedChecked && !receivedAmount) {
                      updateCurrentTab({
                        paymentType: nextMode,
                        isReceivedChecked: true,
                        receivedAmount: '',
                      });
                    } else {
                      setPaymentType(nextMode);
                    }
                  }}
                  className="w-full bg-transparent font-bold text-slate-800 text-xs outline-none cursor-pointer"
                >
                  <option value="Cash">Cash</option>
                  <option value="Credit">Credit</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Net Banking">Net Banking</option>
                  <option value="UPI">UPI</option>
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
              </div>

              {paymentType === 'Cheque' && (
                <div className="w-52 border border-slate-300 rounded-lg p-2.5 bg-white space-y-1 animate-in fade-in duration-150">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Cheque Reference No. *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. CHQ-982341"
                    value={chequeRefNo}
                    onChange={(e) => setChequeRefNo(e.target.value)}
                    className="w-full bg-transparent font-semibold text-slate-800 text-xs outline-none font-mono"
                  />
                </div>
              )}

              <button
                type="button"
                className="flex items-center gap-1 text-xs font-bold text-sky-600 hover:text-sky-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Payment type</span>
              </button>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex flex-wrap items-start gap-3">
              {/* 1. ADD TERMS & CONDITIONS BOX */}
              {!showTermsInput && !terms ? (
                <button
                  type="button"
                  onClick={() => setShowTermsInput(true)}
                  className="w-56 h-[104px] bg-white border border-slate-200 hover:border-slate-300 rounded p-3 flex items-start gap-2 text-slate-400 hover:text-slate-600 font-bold text-[11px] tracking-wider transition cursor-pointer text-left"
                >
                  <ListCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <span>ADD TERMS &amp; CONDITIONS</span>
                </button>
              ) : (
                <div className="w-56 h-[104px] bg-white border border-slate-300 rounded p-2.5 flex flex-col justify-between text-xs transition">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                    <span className="flex items-center gap-1">
                      <ListCheck className="w-3 h-3 text-slate-400" />
                      TERMS &amp; CONDITIONS
                    </span>
                    {terms && (
                      <button
                        type="button"
                        onClick={() => {
                          setTerms('');
                          setShowTermsInput(false);
                        }}
                        className="text-slate-400 hover:text-red-500 text-[10px] cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Enter Terms & Conditions..."
                    value={terms}
                    autoFocus={showTermsInput && !terms}
                    onChange={(e) => setTerms(e.target.value)}
                    className="w-full flex-1 bg-transparent resize-none text-[11px] text-slate-700 outline-none font-medium placeholder:text-slate-300 mt-1"
                  />
                </div>
              )}

              {/* 2. STACK OF 3 ACTION BUTTONS: ADD DESCRIPTION, ADD IMAGE, ADD DOCUMENT */}
              <div className="flex flex-col gap-2 w-48">
                <button
                  type="button"
                  onClick={() => setShowDescInput(!showDescInput)}
                  className={`flex items-center gap-2 bg-white border px-3 py-1.5 rounded font-bold text-[11px] tracking-wider transition cursor-pointer text-left ${
                    showDescInput || description
                      ? 'border-sky-400 text-sky-700 bg-sky-50/40'
                      : 'border-slate-200 hover:border-slate-300 text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <FileText className="w-4 h-4 shrink-0 text-slate-400" />
                  <span>ADD DESCRIPTION</span>
                </button>

                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="flex items-center gap-2 bg-white border border-slate-200 hover:border-slate-300 px-3 py-1.5 rounded font-bold text-[11px] tracking-wider text-slate-400 hover:text-slate-600 transition cursor-pointer text-left"
                >
                  <Camera className="w-4 h-4 shrink-0 text-slate-400" />
                  <span>ADD IMAGE</span>
                  {uploadedImages.length > 0 && (
                    <span className="ml-auto bg-sky-100 text-sky-700 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">
                      {uploadedImages.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => docInputRef.current?.click()}
                  className="flex items-center gap-2 bg-white border border-slate-200 hover:border-slate-300 px-3 py-1.5 rounded font-bold text-[11px] tracking-wider text-slate-400 hover:text-slate-600 transition cursor-pointer text-left"
                >
                  <FileText className="w-4 h-4 shrink-0 text-slate-400" />
                  <span>ADD DOCUMENT</span>
                  {uploadedDocs.length > 0 && (
                    <span className="ml-auto bg-sky-100 text-sky-700 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">
                      {uploadedDocs.length}
                    </span>
                  )}
                </button>

                {/* Hidden inputs */}
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleImageUpload}
                />
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.txt"
                  multiple
                  className="hidden"
                  onChange={handleDocUpload}
                />
              </div>
            </div>

            {/* Expandable description box */}
            {(showDescInput || description) && (
              <div className="w-full max-w-md bg-white border border-slate-200 rounded p-2.5 shadow-2xs animate-in fade-in duration-100">
                <div className="flex items-center justify-between mb-1 text-[11px] font-bold text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    Invoice Description / Notes
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDescInput(false)}
                    className="text-slate-400 hover:text-slate-600 text-[10px] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <textarea
                  rows={2}
                  placeholder="Enter public note or description for this invoice..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-50/60 border border-slate-200 rounded p-2 text-xs outline-none focus:border-sky-500 font-medium text-slate-800"
                />
              </div>
            )}

            {/* Uploaded attachments list */}
            {(uploadedImages.length > 0 || uploadedDocs.length > 0) && (
              <div className="w-full max-w-md flex flex-wrap gap-2 pt-1">
                {uploadedImages.map((img, idx) => (
                  <div
                    key={`img-${idx}`}
                    className="flex items-center gap-1.5 bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-medium px-2 py-0.5 rounded"
                  >
                    <Camera className="w-3 h-3 text-sky-600" />
                    <span className="max-w-[120px] truncate" title={img.name}>{img.name}</span>
                    <button
                      type="button"
                      onClick={() => setUploadedImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-sky-600 hover:text-red-500 ml-1 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {uploadedDocs.map((doc, idx) => (
                  <div
                    key={`doc-${idx}`}
                    className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-medium px-2 py-0.5 rounded"
                  >
                    <FileText className="w-3 h-3 text-slate-600" />
                    <span className="max-w-[120px] truncate" title={doc.name}>{doc.name}</span>
                    <button
                      type="button"
                      onClick={() => setUploadedDocs((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-500 hover:text-red-500 ml-1 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Totals Box */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-3 shadow-2xs">
          {/* Overall Discount (Settings ▸ Transaction ▸ Transaction-wise Discount; kept visible while it holds a value) */}
          {(settings.transactionWiseDiscount !== false || Number(overallDiscountPercent) > 0 || Number(overallDiscountAmount) > 0) && (
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-600">Discount</span>
            <div className="flex items-center gap-2">
              <div className="relative">
                <input
                  type="text"
                  placeholder="%"
                  value={overallDiscountPercent}
                  onChange={(e) => handleOverallDiscountPercentChange(e.target.value)}
                  className="w-16 border border-slate-300 rounded px-2 py-1 text-right text-xs outline-none focus:border-sky-500"
                />
              </div>
              <span className="text-slate-400">-</span>
              <input
                type="text"
                placeholder="₹"
                value={
                  overallDiscountAmount !== ''
                    ? overallDiscountAmount
                    : (overallDiscountPercent && subtotalSum > 0
                        ? ((subtotalSum * (parseFloat(overallDiscountPercent) || 0)) / 100).toFixed(2)
                        : '')
                }
                onChange={(e) => handleOverallDiscountAmountChange(e.target.value)}
                className="w-24 border border-slate-300 rounded px-2 py-1 text-right text-xs outline-none focus:border-sky-500 font-semibold"
              />
            </div>
          </div>

          )}

          {/* Overall Tax (Settings ▸ Transaction ▸ Transaction-wise Tax; kept visible while it holds a value) */}
          {(settings.transactionWiseTax !== false || Number(overallTaxAmount) > 0) && (
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-600">Tax</span>
            <div className="flex items-center gap-2">
              <select
                value={overallTaxType}
                onChange={(e) => setOverallTaxType(e.target.value)}
                className="border border-slate-300 rounded px-2 py-1 text-xs outline-none bg-white font-semibold cursor-pointer"
              >
                {activeGstRates.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}
                  </option>
                ))}
              </select>
              <span className="font-extrabold text-slate-800 w-12 text-right">
                {overallTaxAmount ? overallTaxAmount.toFixed(2) : 0}
              </span>
            </div>
          </div>
          )}

          {/* Additional Charges */}
          {Number(currentTab?.additionalChargesTotal || 0) > 0 && (
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 py-1 border-t border-slate-100">
              <span className="flex items-center gap-1">
                <span>Additional Charges</span>
                <span className="text-[10px] text-slate-400 font-normal">
                  ({[
                    currentTab?.shippingCharge ? `Shipping: ₹${currentTab.shippingCharge}` : '',
                    currentTab?.packagingCharge ? `Pkg: ₹${currentTab.packagingCharge}` : '',
                    currentTab?.otherCharge ? `Other: ₹${currentTab.otherCharge}` : '',
                  ].filter(Boolean).join(', ')})
                </span>
              </span>
              <span className="font-extrabold text-slate-900">
                + ₹ {Number(currentTab.additionalChargesTotal).toFixed(2)}
              </span>
            </div>
          )}

          {/* Round Off & Total */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={isRoundOff}
                onChange={(e) => setIsRoundOff(e.target.checked)}
                className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600"
              />
              <span>Round Off</span>
            </label>

            <div className="flex items-center gap-3">
              <span className="font-extrabold text-sm text-slate-900">
                Total
              </span>
              <input
                type="text"
                readOnly
                value={finalTotal ? Number(finalTotal).toFixed(2) : '0.00'}
                className="w-36 bg-slate-50 border border-slate-300 rounded px-3 py-1.5 text-right font-black text-sm text-slate-900 outline-none"
              />
            </div>
          </div>

          {/* Received & Balance fields */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            {settings.linkPaymentsInvoices !== false && (
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={isCash ? true : isReceivedChecked}
                    disabled={isCash}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      if (checked) {
                        updateCurrentTab({
                          isReceivedChecked: true,
                          receivedAmount: finalTotal ? finalTotal.toFixed(2) : '0.00',
                        });
                      } else {
                        updateCurrentTab({
                          isReceivedChecked: false,
                          receivedAmount: '',
                        });
                      }
                    }}
                    className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer disabled:opacity-75"
                  />
                  <span>
                    Received {isCash && <span className="text-[11px] font-normal text-emerald-600">(Cash Sale)</span>}
                  </span>
                </label>

                <input
                  type="number"
                  placeholder="0"
                  readOnly={isCash}
                  value={
                    isCash
                      ? (finalTotal ? finalTotal.toFixed(2) : '0.00')
                      : (isReceivedChecked && receivedAmount === ''
                          ? (finalTotal ? finalTotal.toFixed(2) : '0.00')
                          : receivedAmount)
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    const num = parseFloat(val);
                    updateCurrentTab({
                      receivedAmount: val,
                      isReceivedChecked: !isNaN(num) && num > 0,
                    });
                  }}
                  className={`w-36 border border-slate-300 rounded px-3 py-1.5 text-right font-bold text-sm text-slate-900 outline-none focus:border-sky-500 ${
                    isCash ? 'bg-slate-50 cursor-not-allowed text-emerald-700 font-extrabold' : ''
                  }`}
                />
              </div>
            )}

            <div className="flex items-center justify-between font-bold text-xs">
              <span className="text-slate-700">Balance</span>
              <span className="text-slate-900 font-extrabold pr-2">
                {effectiveBalance.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM FIXED FOOTER WITH ACTION BUTTONS */}
      <div className="h-14 bg-white border-t border-slate-200 px-6 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
        >
          Cancel
        </button>

        <div className="flex items-center gap-2.5">
          {/* Profit & Margin Button */}
          {settings.showProfitSaleInvoice ? (
            <button
              type="button"
              onClick={() => setShowMarginModal(true)}
              className="h-9 px-3 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 flex items-center gap-1.5 text-emerald-700 transition shadow-2xs cursor-pointer font-bold text-xs"
              title="Invoice Profit & Margin"
            >
              <TrendingUp className="w-4 h-4 stroke-[2.2] text-emerald-600" />
              <span>Profit: ₹{estimatedProfit.profit} ({estimatedProfit.margin}%)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowMarginModal(true)}
              className="w-9 h-9 rounded border border-sky-300 bg-sky-50/70 hover:bg-sky-100 flex items-center justify-center text-sky-600 transition shadow-2xs cursor-pointer"
              title="Invoice Profit & Margin"
            >
              <TrendingUp className="w-4 h-4 stroke-[2.2]" />
            </button>
          )}

          {/* Share Dropdown Button */}
          <div className="relative" ref={shareMenuRef}>
            <button
              type="button"
              onClick={() => setShowShareMenu((prev) => !prev)}
              className="h-9 px-3.5 bg-white border border-sky-300 hover:bg-sky-50/40 text-sky-600 font-bold text-xs rounded shadow-2xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <span>Share</span>
              <ChevronDown className={`w-3.5 h-3.5 text-sky-600 transition-transform ${showShareMenu ? 'rotate-180' : ''}`} />
            </button>

            {showShareMenu && (
              <div className="absolute right-0 bottom-full mb-2 w-52 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 text-xs animate-in fade-in slide-in-from-bottom-2 duration-150">
                <button
                  type="button"
                  onClick={() => {
                    setShowShareMenu(false);
                    const record = getInvoiceRecord();
                    openPreview(record, 'sale');
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-purple-50 text-slate-700 hover:text-[#753c8d] font-medium flex items-center gap-2.5 cursor-pointer transition"
                >
                  <Eye className="w-3.5 h-3.5 text-purple-600" />
                  <span>Preview Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowShareMenu(false);
                    const record = getInvoiceRecord();
                    printDocument(record, 'sale');
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-2.5 cursor-pointer transition"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  <span>Print / Save as PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowShareMenu(false);
                    const party = billingName || partySearch || 'Customer';
                    shareDocumentWithPdf({
                      channel: 'whatsapp',
                      type: 'sale',
                      row: {
                        ...getInvoiceRecord(),
                        id: currentTab?.id,
                        refNo: invoiceNo,
                        type: 'Sale Invoice',
                        partyId: currentTab?.partyId,
                        partyName: party,
                        phone: phoneNo || '',
                        date: invoiceDate,
                        total: parseFloat(finalTotal || 0),
                        balance: Math.max(0, parseFloat(finalTotal || 0) - parseFloat(effectiveReceived || 0)),
                      },
                    });
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 font-medium flex items-center gap-2.5 cursor-pointer transition"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>Share via WhatsApp (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowShareMenu(false);
                    const party = billingName || partySearch || 'Customer';
                    shareDocumentWithPdf({
                      channel: 'email',
                      type: 'sale',
                      row: {
                        ...getInvoiceRecord(),
                        id: currentTab?.id,
                        refNo: invoiceNo,
                        type: 'Sale Invoice',
                        partyId: currentTab?.partyId,
                        partyName: party,
                        phone: phoneNo || '',
                        date: invoiceDate,
                        total: parseFloat(finalTotal || 0),
                        balance: Math.max(0, parseFloat(finalTotal || 0) - parseFloat(effectiveReceived || 0)),
                      },
                    });
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-2.5 cursor-pointer transition"
                >
                  <Mail className="w-3.5 h-3.5 text-slate-500" />
                  <span>Share via Email (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowShareMenu(false);
                    const party = billingName || partySearch || 'Customer';
                    navigator.clipboard?.writeText(`Sale #${invoiceNo} | ${party} | Amount: ₹${parseFloat(finalTotal || 0).toFixed(2)}`);
                    setSaveMenuFeedbackToast('Invoice summary copied to clipboard!');
                    setTimeout(() => setSaveMenuFeedbackToast(''), 3000);
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-2.5 cursor-pointer transition"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy Summary</span>
                </button>
              </div>
            )}
          </div>

          {/* Save Button (Solid Blue #1976d2) */}
          <button
            type="button"
            disabled={isSaving}
            onClick={async () => {
              if (isSaving) return;
              setIsSaving(true);
              try {
                const invoiceRecord = getInvoiceRecord();

                // A customer is mandatory: the selected one, an existing one typed by name, or (unless blocked by
                // settings) a new name that is created as a party below. Nothing is filled in automatically.
                const partyCheck = requireParty({
                  partyId: currentTab.partyId,
                  partyName: invoiceRecord.party,
                  kind: 'customer',
                  allowNewName: !settingsStorage.getSetting('blockNewPartiesTxn', false),
                });
                if (!partyCheck.ok) return;
                invoiceRecord.party = partyCheck.partyName;
                invoiceRecord.customerName = partyCheck.partyName;
                invoiceRecord.billingName = partyCheck.partyName;
                invoiceRecord.partyId = partyCheck.partyId;

                // GST cannot be split without a known state of supply: block, never guess INTRA.
                if (supply && !supply.ok) {
                  alert(`Sale invoice not saved.\n\n${supply.message}`);
                  return;
                }

                // Item row checks: dates and serial numbers.
                const rowCheck = validateItemRows(currentTab.rows, invoiceDate);
                if (rowCheck.errors.length > 0) {
                  alert(`Sale invoice not saved.\n\n${rowCheck.errors.join('\n')}`);
                  return;
                }
                if (rowCheck.warnings.length > 0 && !window.confirm(`${rowCheck.warnings.join('\n')}\n\nSave anyway?`)) {
                  return;
                }

                // Optional setting: merge identical item + batch lines before saving.
                if (settingsStorage.getSetting('mergeIdenticalLines', false)) {
                  const merged = mergeIdenticalRows(currentTab.rows);
                  invoiceRecord.rows = merged;
                  invoiceRecord.items = merged;
                  invoiceRecord.tableRows = merged;
                }

                // Check Stop Sale on Negative Stock setting
                if (settingsStorage.getSetting('stopSaleNegativeStock', false)) {
                  const itemsList = currentTab?.items || currentTab?.rows || [];
                  const stockViolations = itemsList.filter((item) => {
                    if (!item.item && !item.name) return false;
                    const currentStock = Number(item.stock ?? item.openingStock ?? 0);
                    const qty = Number(item.quantity ?? 1);
                    return currentStock <= 0 || qty > currentStock;
                  });

                  if (stockViolations.length > 0) {
                    const names = stockViolations.map((it) => it.item || it.name || 'Item').join(', ');
                    alert(`Stop Sale on Negative Stock: Cannot create invoice.\n\nThe following item(s) have zero or insufficient stock: ${names}.\n\nPlease replenish inventory or disable "Stop Sale on Negative Stock" in General Settings.`);
                    setIsSaving(false);
                    return;
                  }
                }
                // Settings ▸ Item ▸ Show Low Stock Dialog: when selling more than is in stock is allowed, warn first.
                if (!settingsStorage.getSetting('stopSaleNegativeStock', false) && settingsStorage.getSetting('showLowStockDialog', true)) {
                  const lowStock = (currentTab?.items || currentTab?.rows || []).filter((item) => {
                    if (!item.item && !item.name) return false;
                    if (item.stock === undefined && item.openingStock === undefined) return false; // services / unknown stock
                    const currentStock = Number(item.stock ?? item.openingStock ?? 0);
                    const qty = Number(item.quantity ?? item.qty ?? 1);
                    return qty > currentStock;
                  });
                  if (lowStock.length > 0) {
                    const names = lowStock.map((it) => `${it.item || it.name || 'Item'} (in stock: ${Number(it.stock ?? it.openingStock ?? 0)})`).join(', ');
                    if (!window.confirm(`Low stock: ${names}.\n\nThis sale will take stock below zero. Save anyway?`)) {
                      setIsSaving(false);
                      return;
                    }
                  }
                }
                {
                  try {
                    const savedParty = await partiesStorage.addParty({
                      name: invoiceRecord.party.trim(),
                      phone: invoiceRecord.phone || '',
                      billingAddress: invoiceRecord.billingAddress || '',
                      shippingAddress: invoiceRecord.shippingAddress || '',
                      state: invoiceRecord.stateOfSupply || '',
                    });
                    // The explicitly selected party wins; a new name takes the id of the party just created.
                    if (!invoiceRecord.partyId && savedParty?.id) {
                      invoiceRecord.partyId = savedParty.id;
                    }
                  } catch (pErr) {
                    console.warn('Party auto-save notice:', pErr);
                  }
                }
                if (currentTab.isConversion && currentTab.sourceDocId
                  && ['estimate', 'proforma', 'challan', 'sale-order'].includes(currentTab.sourceDocType)) {
                  // The server links the invoice and marks the source converted (once).
                  invoiceRecord.conversionSourceId = currentTab.sourceDocId;
                }
                await salesStorage.saveSaleInvoice(invoiceRecord);
                salesStorage.clearSaleInvoiceDraftTabs();
                if (currentTab.isConversion && currentTab.sourceDocType && currentTab.sourceDocId) {
                  if (currentTab.sourceDocType === 'estimate') {
                    salesStorage.markEstimateConverted(currentTab.sourceDocId);
                  } else if (currentTab.sourceDocType === 'proforma') {
                    salesStorage.markProformaConverted(currentTab.sourceDocId);
                  } else if (currentTab.sourceDocType === 'challan') {
                    salesStorage.markDeliveryChallanConverted(currentTab.sourceDocId);
                  } else if (currentTab.sourceDocType === 'sale-order') {
                    salesStorage.markSaleOrderConverted(currentTab.sourceDocId);
                  }
                }
                if (onSave) onSave(invoiceRecord);
                onClose();
              } catch (err) {
                if (isPartySelectionError(err)) {
                  notifyPartyError(partyErrorMessage(err));
                  return;
                }
                console.error('Failed to save sale invoice:', err);
                alert(`Sale invoice not saved.\n\n${describeSaveError(err)}`);
              } finally {
                setIsSaving(false);
              }
            }}
            className={`h-9 px-8 font-bold text-xs rounded shadow-sm transition flex items-center justify-center ${
              isSaving
                ? 'bg-slate-400 text-white cursor-not-allowed opacity-75'
                : 'bg-[#1976d2] hover:bg-[#1565c0] text-white cursor-pointer active:scale-95'
            }`}
          >
            {isSaving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </>
  );
}
