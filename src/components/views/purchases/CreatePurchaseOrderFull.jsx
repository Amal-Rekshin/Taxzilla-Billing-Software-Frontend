import {
  Check,
  ChevronDown,
  FileText,
  Plus,
  Search,
  ShoppingCart,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useActiveGstRates, getTaxRateNumber, INDIAN_STATES } from '../../../data/taxRates';
import useDocumentNumberPreview from '../../../hooks/useDocumentNumberPreview';
import useGodowns from '../../../hooks/useGodowns';
import { createEmptyRow } from '../../../hooks/useVoucherRows';
import {
  formatToTimeInput,
  getCurrentLocalDateString,
  getCurrentLocalTimeString,
} from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import partiesStorage, { GST_CODE_TO_STATE } from '../../../utils/partiesStorage';
import withDraftScope, { useUnsavedTabs } from '../../common/withDraftScope';
import salesStorage, { describeSaveError, isMockDraftRow, sanitizeDraftRows } from '../../../utils/salesStorage';
import { isPartySelectionError, notifyPartyError, partyErrorMessage, requireParty } from '../../../utils/partyValidation';
import { ensureUniqueTabNumbers, getNextUniqueTabNumber } from '../../../utils/tabUtils';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import AppDatePicker from '../../common/AppDatePicker';
import DocumentNumberHint from '../../common/DocumentNumberHint';
import { usePartySelectPopup } from '../../common/MasterSelectPopup';
import TransactionGrid from '../../common/TransactionGrid';
import PartyModalDialog from '../parties/PartyModalDialog';

const createInitialOrderTab = (id, num = '1') => {
  const today = getCurrentLocalDateString();
  const time = getCurrentLocalTimeString();
  const offset = Math.max(0, (parseInt(num, 10) || 1) - 1);
  const nextOrderNumber = salesStorage.getNextPurchaseOrderNumber
    ? salesStorage.getNextPurchaseOrderNumber(offset)
    : `PO-${String(num).padStart(4, '0')}`;

  return {
    id,
    name: `PO #${num}`,
    partyName: '',
    phoneNo: '',
    poNo: nextOrderNumber,
    orderNo: nextOrderNumber,
    autoNumber: true,
    orderDate: today,
    orderTime: time,
    paymentTerms: 'Due on Receipt',
    dueDate: today,
    stateOfSupply: 'Select',
    selectedGodown: 'Main Godown',
    categoryName: 'Purchase Order',
    category: 'Purchase Order',
    rows: [
      createEmptyRow(1, 'Without Tax'),
      createEmptyRow(2, 'Without Tax'),
    ],
    billDiscountPercent: '',
    billDiscountAmount: '',
    taxType: 'None',
    roundOff: true,
    roundOffValue: '',
    terms: '1. Goods should be delivered as per agreed delivery schedule.\n2. Invoices must reference this PO number.',
    showTermsInput: false,
    showDescriptionInput: false,
    description: '',
    advance: '',
  };
};

const createOrderTabFromExisting = (data, id = 1) => {
  const isDuplicate = Boolean(data.isDuplicate);
  const docNo = isDuplicate
    ? (salesStorage.getNextPurchaseOrderNumber ? salesStorage.getNextPurchaseOrderNumber(Math.max(0, id - 1)) : `PO-${String(id).padStart(4, '0')}`)
    : (data.poNo || data.orderNo || data.docNo || (salesStorage.getNextPurchaseOrderNumber ? salesStorage.getNextPurchaseOrderNumber(Math.max(0, id - 1)) : `PO-${String(id).padStart(4, '0')}`));
  const tabName = isDuplicate ? `Duplicate PO (${data.duplicateOf || 'New'})` : (docNo ? `Edit ${docNo}` : `PO #${id}`);

  const rawRows = Array.isArray(data.rows) && data.rows.length > 0
    ? data.rows
    : (Array.isArray(data.items) && data.items.length > 0 ? data.items : []);

  const cleanRows = sanitizeDraftRows(rawRows.filter((r) => !isMockDraftRow(r)));
  const finalRows = cleanRows.length > 0
    ? cleanRows
    : [createEmptyRow(1, 'Without Tax'), createEmptyRow(2, 'Without Tax')];

  return {
    id,
    name: tabName,
    partyName: data.partyName || data.party || '',
    partyId: data.partyId || null,
    phoneNo: data.phoneNo || data.phone || '',
    poNo: docNo,
    orderNo: docNo,
    orderDate: data.date || data.orderDate || getCurrentLocalDateString(),
    orderTime: data.time || data.orderTime ? formatToTimeInput(data.time || data.orderTime) : getCurrentLocalTimeString(),
    paymentTerms: data.paymentTerms || 'Due on Receipt',
    dueDate: data.dueDate || getCurrentLocalDateString(),
    stateOfSupply: data.stateOfSupply || data.placeOfSupply || 'Select',
    selectedGodown: data.selectedGodown || data.godown || 'Main Godown',
    categoryName: data.categoryName || data.category || 'Purchase Order',
    category: data.categoryName || data.category || 'Purchase Order',
    rows: finalRows,
    billDiscountPercent: String(data.billDiscountPercent || ''),
    billDiscountAmount: String(data.billDiscountAmount || ''),
    taxType: data.taxType || 'None',
    roundOff: data.roundOff !== false,
    roundOffValue: data.roundOffValue || '',
    terms: data.terms || '',
    showTermsInput: Boolean(data.terms),
    showDescriptionInput: Boolean(data.description),
    description: data.description || data.notes || '',
    advance: isDuplicate ? '' : String(data.advance || data.paid || ''),
    isEditing: !isDuplicate && Boolean(data.id),
    originalRecordId: isDuplicate ? null : (data.id || null),
  };
};

function CreatePurchaseOrderFull({ onClose, onSave, editData = null }) {
  const activeGstRates = useActiveGstRates();
  const [availableCategories, setAvailableCategories] = useState(() =>
    itemsStorage.getCategories().filter((c) => c.id !== 'not_in_any')
  );

  useEffect(() => {
    const handleCatUpdate = () => {
      setAvailableCategories(itemsStorage.getCategories().filter((c) => c.id !== 'not_in_any'));
    };
    window.addEventListener(itemsStorage.EVENT_NAME, handleCatUpdate);
    return () => window.removeEventListener(itemsStorage.EVENT_NAME, handleCatUpdate);
  }, []);

  const effectiveEditData = editData || salesStorage.getActiveEditPurchaseOrder();

  const [tabs, setTabs] = useState(() => {
    if (effectiveEditData) {
      return [createOrderTabFromExisting(effectiveEditData, 1)];
    }
    const savedDrafts = salesStorage.getPurchaseOrderDraftTabs();
    if (Array.isArray(savedDrafts) && savedDrafts.length > 0) {
      return ensureUniqueTabNumbers(savedDrafts);
    }
    return [createInitialOrderTab(1, '1')];
  });

  const [activeTabId, setActiveTabId] = useState(() => tabs[0]?.id || 1);
  const currentTab = useMemo(() => tabs.find((t) => t.id === activeTabId) || tabs[0], [tabs, activeTabId]);

  useUnsavedTabs(tabs);
  useEffect(() => {
    if (!effectiveEditData && tabs.length > 0) {
      salesStorage.savePurchaseOrderDraftTabs(tabs);
    }
  }, [tabs, effectiveEditData]);

  const updateCurrentTab = (updates) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTabId ? { ...t, ...updates } : t))
    );
  };

  const { godowns } = useGodowns();
  const [partiesList, setPartiesList] = useState(() => partiesStorage.getParties() || []);
  const [isPartyModalOpen, setIsPartyModalOpen] = useState(false);
  const [partySearchQuery, setPartySearchQuery] = useState('');
  const [isPartyDropdownOpen, setIsPartyDropdownOpen] = useState(false);
  const partySearchRef = useRef(null);

  useEffect(() => {
    const handlePartyUpdate = () => {
      setPartiesList(partiesStorage.getParties() || []);
    };
    window.addEventListener(partiesStorage.EVENT_NAME, handlePartyUpdate);
    return () => window.removeEventListener(partiesStorage.EVENT_NAME, handlePartyUpdate);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (partySearchRef.current && !partySearchRef.current.contains(e.target)) {
        setIsPartyDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Current tab fields
  const partyName = currentTab.partyName || '';
  const phoneNo = currentTab.phoneNo || '';
  const poNo = currentTab.poNo || currentTab.orderNo || '';
  const orderDate = currentTab.orderDate || getCurrentLocalDateString();
  const orderTime = currentTab.orderTime || getCurrentLocalTimeString();
  const paymentTerms = currentTab.paymentTerms || 'Due on Receipt';
  const dueDate = currentTab.dueDate || getCurrentLocalDateString();
  const stateOfSupply = currentTab.stateOfSupply || 'Select';
  const selectedGodown = currentTab.selectedGodown || 'Main Godown';
  const categoryName = currentTab.categoryName || 'Purchase Order';
  const rows = currentTab.rows || [];
  const billDiscountPercent = currentTab.billDiscountPercent || '';
  const billDiscountAmount = currentTab.billDiscountAmount || '';
  const taxType = currentTab.taxType || 'None';
  const roundOff = currentTab.roundOff !== false;
  const terms = currentTab.terms || '';
  const showTermsInput = currentTab.showTermsInput || false;
  const showDescriptionInput = currentTab.showDescriptionInput || false;
  const description = currentTab.description || '';
  const advance = currentTab.advance || '';

  const setRows = (newRows) => updateCurrentTab({ rows: typeof newRows === 'function' ? newRows(rows) : newRows });
  const setPartyName = (val) => updateCurrentTab({ partyName: val });
  const setPhoneNo = (val) => updateCurrentTab({ phoneNo: val });
  const setPoNo = (val) => updateCurrentTab({ poNo: val, orderNo: val, autoNumber: false });

  // New purchase orders show the server's next number until the user types their own.
  const numberIsAuto = !currentTab.originalRecordId && currentTab.autoNumber !== false;
  useDocumentNumberPreview({
    docType: 'PURCHASE_ORDER',
    enabled: numberIsAuto,
    offset: Math.max(0, tabs.filter((t) => !t.originalRecordId).findIndex((t) => t.id === currentTab.id)),
    tabKey: currentTab.id,
    onPreview: (next) => {
      if (next !== (currentTab.poNo || currentTab.orderNo)) updateCurrentTab({ poNo: next, orderNo: next });
    },
  });
  const setOrderDate = (val) => updateCurrentTab({ orderDate: val });
  const setOrderTime = (val) => updateCurrentTab({ orderTime: val });
  const setPaymentTerms = (val) => updateCurrentTab({ paymentTerms: val });
  const setDueDate = (val) => updateCurrentTab({ dueDate: val });
  const setStateOfSupply = (val) => updateCurrentTab({ stateOfSupply: val });
  const setSelectedGodown = (val) => updateCurrentTab({ selectedGodown: val });
  const setCategoryName = (val) => updateCurrentTab({ categoryName: val });
  const setBillDiscountPercent = (val) => updateCurrentTab({ billDiscountPercent: val });
  const setBillDiscountAmount = (val) => updateCurrentTab({ billDiscountAmount: val });
  const setTaxType = (val) => updateCurrentTab({ taxType: val });
  const setRoundOff = (val) => updateCurrentTab({ roundOff: val });
  const setTerms = (val) => updateCurrentTab({ terms: val });
  const setShowTermsInput = (val) => updateCurrentTab({ showTermsInput: val });
  const setShowDescriptionInput = (val) => updateCurrentTab({ showDescriptionInput: val });
  const setDescription = (val) => updateCurrentTab({ description: val });
  const setAdvance = (val) => updateCurrentTab({ advance: val });

  const handlePartySelect = (p) => {
    updateCurrentTab({
      partyName: p.name,
      partyId: p.id || null,
      phoneNo: p.phone && p.phone !== '-' ? p.phone : phoneNo,
      stateOfSupply: p.state || (p.gstin ? GST_CODE_TO_STATE[p.gstin.slice(0, 2)] : stateOfSupply),
    });
    setIsPartyDropdownOpen(false);
    setPartySearchQuery('');
  };

  const { openPartyPopup, partyPopup } = usePartySelectPopup({
    partyType: 'SUPPLIER',
    onSelect: handlePartySelect,
    onCreateNew: () => setIsPartyModalOpen(true),
  });

  const handleAddNewPartySuccess = (newParty) => {
    setIsPartyModalOpen(false);
    if (newParty && newParty.name) {
      handlePartySelect(newParty);
    }
  };

  // Calculations
  const totalCount = rows.reduce((acc, r) => acc + (parseFloat(r.count) || 0), 0);
  const totalQty = rows.reduce((acc, r) => acc + (parseFloat(r.qty) || 0), 0);
  const totalFreeQty = rows.reduce((acc, r) => acc + (parseFloat(r.freeQty) || 0), 0);
  const totalDiscountSum = rows.reduce((acc, r) => acc + (parseFloat(r.discountAmount) || 0), 0);
  const totalTaxSum = rows.reduce((acc, r) => acc + (parseFloat(r.taxAmount) || 0), 0);
  const subTotal = rows.reduce((acc, r) => acc + (parseFloat(r.amount) || 0), 0);

  const discountVal = parseFloat(billDiscountAmount) || 0;
  const taxableAmount = Math.max(0, subTotal - discountVal);
  const taxRateNum = getTaxRateNumber(taxType);
  const billTaxAmount = (taxableAmount * taxRateNum) / 100;
  const rawTotal = taxableAmount + billTaxAmount;

  const finalTotal = roundOff ? Math.round(rawTotal) : parseFloat(rawTotal.toFixed(2));
  const roundOffDiff = roundOff ? (finalTotal - rawTotal).toFixed(2) : '0.00';

  const advanceVal = parseFloat(advance) || 0;
  const balanceVal = Math.max(0, finalTotal - advanceVal);

  const savingRef = useRef(false);
  const handleSave = async (stayOnPage = false) => {
    if (savingRef.current) return;
    // A party is mandatory and must be an existing party of this firm.
    const partyCheck = requireParty({ partyId: currentTab.partyId, partyName, kind: 'party' });
    if (!partyCheck.ok) return;

    const validRows = rows.filter(
      (r) => r.item || r.name || r.itemCode || parseFloat(r.amount || 0) > 0
    );

    const poDocNumber = poNo.trim() || salesStorage.getNextPurchaseOrderNumber();

    const poData = {
      id: currentTab.isEditing && currentTab.originalRecordId ? currentTab.originalRecordId : (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `po-${Date.now()}`),
      isNewDocument: !currentTab.originalRecordId,
      autoNumber: numberIsAuto,
      poNo: poDocNumber,
      orderNo: poDocNumber,
      docNo: poDocNumber,
      billNumber: poDocNumber,
      number: poDocNumber,
      date: orderDate,
      orderDate,
      time: orderTime,
      dueDate,
      paymentTerms,
      partyName: partyCheck.partyName,
      party: partyCheck.partyName,
      partyId: partyCheck.partyId,
      phoneNo,
      stateOfSupply,
      selectedGodown,
      godown: selectedGodown,
      categoryName: categoryName || 'Purchase Order',
      category: categoryName || 'Purchase Order',
      type: 'Purchase Order',
      transaction: 'Purchase Order',
      total: finalTotal,
      grandTotal: finalTotal,
      subtotal: subTotal,
      discountTotal: discountVal,
      taxableTotal: taxableAmount,
      totalTax: billTaxAmount,
      advance: advanceVal,
      balance: balanceVal,
      roundOff: Boolean(roundOff),
      roundOffValue: roundOffDiff,
      status: 'Open',
      terms,
      description,
      notes: description,
      rows: validRows.length > 0 ? validRows : rows,
      items: validRows.length > 0 ? validRows : rows,
      billDiscountPercent,
      billDiscountAmount,
      taxType,
    };

    savingRef.current = true;
    try {
      await salesStorage.savePurchaseOrder(poData);
    } catch (err) {
      if (isPartySelectionError(err)) {
        notifyPartyError(partyErrorMessage(err));
        return;
      }
      console.error('Failed to save purchase order:', err);
      alert(`Purchase order not saved.\n\n${describeSaveError(err)}`);
      return;
    } finally {
      savingRef.current = false;
    }
    salesStorage.clearActiveEditPurchaseOrder();

    if (stayOnPage) {
      handleAddNewTab();
    } else {
      if (tabs.length > 1) {
        const remaining = tabs.filter((t) => t.id !== currentTab.id);
        setTabs(remaining);
        setActiveTabId(remaining[remaining.length - 1].id);
      } else {
        salesStorage.clearPurchaseOrderDraftTabs();
        if (onSave) onSave(poData);
        else if (onClose) onClose();
      }
    }
  };

  const handleAddNewTab = () => {
    const nextNum = getNextUniqueTabNumber(tabs);
    const newId = Date.now();
    const newTab = createInitialOrderTab(newId, String(nextNum));
    setTabs([...tabs, newTab]);
    setActiveTabId(newId);
  };

  const handleCloseTab = (tabIdToClose, e) => {
    if (e) e.stopPropagation();
    if (tabs.length === 1) {
      if (onClose) onClose();
      return;
    }
    const filtered = tabs.filter((t) => t.id !== tabIdToClose);
    setTabs(filtered);
    if (activeTabId === tabIdToClose) {
      setActiveTabId(filtered[filtered.length - 1].id);
    }
  };

  const filteredParties = useMemo(() => {
    if (!partySearchQuery.trim()) return partiesList;
    const q = partySearchQuery.toLowerCase();
    return partiesList.filter(
      (p) =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.phone && p.phone.includes(q))
    );
  }, [partiesList, partySearchQuery]);

  return (
    <div className="fixed inset-0 bg-white z-50 flex flex-col font-sans text-xs text-slate-800 overflow-hidden select-none">
      {/* 1. Tabs Bar */}
      <div className="bg-slate-200/70 border-b border-slate-300 px-4 pt-2 flex justify-between items-center">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-t text-xs font-semibold cursor-pointer border-t border-l border-r transition ${
                  isActive
                    ? 'bg-white text-purple-700 border-slate-300 shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-50 border-transparent'
                }`}
              >
                <span>{tab.name || `PO #${tab.id}`}</span>
                <button
                  type="button"
                  onClick={(e) => handleCloseTab(tab.id, e)}
                  className="w-4 h-4 rounded-full flex items-center justify-center hover:bg-slate-200 text-slate-400 hover:text-red-500 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={handleAddNewTab}
            className="w-7 h-7 ml-1 rounded-full flex items-center justify-center bg-slate-300/80 hover:bg-slate-400/80 text-slate-700 transition cursor-pointer"
            title="Add New Purchase Order Tab"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1 hover:bg-slate-300/70 rounded-full text-slate-500 hover:text-slate-800 transition cursor-pointer"
          title="Close Purchase Order Window"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 2. Sub-Header Toolbar */}
      <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex justify-between items-center shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-purple-100 text-purple-700 rounded-lg flex items-center justify-center font-bold">
              <ShoppingCart className="w-4 h-4" />
            </div>
            <span className="font-extrabold text-sm text-slate-900 tracking-tight">
              {currentTab.isEditing ? 'Edit Purchase Order' : 'Purchase Order'}
            </span>
          </div>
          <span className="text-slate-300">|</span>
          <span className="text-xs text-slate-500 font-medium">Issue purchase order to vendor</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <select
              value={(selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim()}
              onChange={(e) => setSelectedGodown(e.target.value)}
              className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-300 rounded-md font-bold text-xs appearance-none pr-8 cursor-pointer outline-none transition"
            >
              {(godowns && godowns.length > 0 ? godowns : [{ id: 'default-main-godown', name: 'Main Godown' }]).map((g) => {
                const name = (typeof g === 'string' ? g : (g?.name || 'Main Godown')).replace(/^Godown:\s*/i, '').trim();
                return (
                  <option key={g.id || name} value={name}>
                    Godown: {name}
                  </option>
                );
              })}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-purple-700 absolute right-2.5 top-2.5 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* 3. Main Form Area */}
      <div className="flex-1 overflow-y-auto bg-slate-100/50 p-6 space-y-6">
        {/* Top Details Card */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Column 1: Supplier / Party Search */}
          <div className="space-y-4" ref={partySearchRef}>
            <div className="relative">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Supplier / Party *
              </label>
              <div
                data-party-field="party"
                tabIndex={0}
                role="button"
                aria-required="true"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setIsPartyDropdownOpen(!isPartyDropdownOpen);
                  }
                }}
                onClick={() => setIsPartyDropdownOpen(!isPartyDropdownOpen)}
                onDoubleClick={() => {
                  setIsPartyDropdownOpen(false);
                  openPartyPopup();
                }}
                title="Double-click to search suppliers"
                aria-label="Supplier"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-800 flex items-center justify-between cursor-pointer hover:border-purple-500"
              >
                <span className={partyName ? 'text-slate-900 font-bold' : 'text-slate-400'}>
                  {partyName || 'Select Supplier / Vendor *'}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </div>

              {isPartyDropdownOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-300 rounded-lg shadow-xl z-50 overflow-hidden">
                  <div className="p-2 border-b border-slate-200 flex items-center gap-2">
                    <Search className="w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Type supplier name or phone..."
                      value={partySearchQuery}
                      onChange={(e) => setPartySearchQuery(e.target.value)}
                      autoFocus
                      className="w-full text-xs outline-none bg-transparent"
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                    {filteredParties.map((p) => (
                      <div
                        key={p.id || p.name}
                        onClick={() => handlePartySelect(p)}
                        className="px-3 py-2 hover:bg-purple-50 cursor-pointer flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900">{p.name}</div>
                          {p.phone && <div className="text-[10px] text-slate-500">{p.phone}</div>}
                        </div>
                        {p.balance !== undefined && (
                          <div className="text-[11px] font-semibold text-slate-600">
                            Bal: ₹{Number(p.balance).toLocaleString('en-IN')}
                          </div>
                        )}
                      </div>
                    ))}
                    {filteredParties.length === 0 && (
                      <div className="p-3 text-center text-slate-400 text-xs">No suppliers found</div>
                    )}
                  </div>
                  <div className="p-2 bg-slate-50 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPartyDropdownOpen(false);
                        setIsPartyModalOpen(true);
                      }}
                      className="w-full py-1 text-center text-xs font-bold text-purple-700 hover:bg-purple-100 rounded transition cursor-pointer"
                    >
                      + Add New Party / Vendor
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Phone Number
              </label>
              <input
                type="text"
                inputMode="tel"
                placeholder="+91 Phone No. (or 10 digits)"
                value={phoneNo}
                maxLength={getPhoneMaxLength(phoneNo)}
                onChange={(e) => setPhoneNo(formatPhoneInput(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs focus:outline-none focus:border-purple-500"
              />
            </div>
          </div>

          {/* Column 2: PO No & Order Date */}
          <div className="space-y-4">
            <div>
              <label className="flex items-center text-[11px] font-bold text-slate-700 mb-1">
                Order No. / PO No. *
                <DocumentNumberHint auto={numberIsAuto} />
              </label>
              <input
                type="text"
                aria-label="Purchase Order Number"
                placeholder="PO-0001"
                value={poNo}
                onChange={(e) => setPoNo(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-bold text-purple-700 font-mono focus:outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Order Date
              </label>
              <div className="bg-white border border-slate-300 rounded-md px-3 py-1.5 flex items-center justify-between">
                <AppDatePicker
                  value={orderDate}
                  onChange={(d) => setOrderDate(d)}
                  outputFormat="YYYY-MM-DD"
                  className="font-bold text-slate-900 text-xs w-full cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Column 3: Due Date, State of Supply, Category */}
          <div className="bg-white p-4 border border-slate-200 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-600">Due / Delivery Date</span>
              <AppDatePicker
                value={dueDate}
                onChange={(d) => setDueDate(d)}
                outputFormat="YYYY-MM-DD"
                align="right"
                className="text-right font-bold text-slate-900 text-xs cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-600">State of Supply</span>
              <div className="relative w-44">
                <select
                  value={stateOfSupply}
                  onChange={(e) => setStateOfSupply(e.target.value)}
                  className="w-full bg-transparent text-right font-bold text-slate-900 focus:outline-none appearance-none cursor-pointer pr-4"
                >
                  <option value="Select">Select State</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st.code || st.name} value={st.name}>
                      {st.name} ({st.code})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 absolute right-0 top-1 text-slate-400 pointer-events-none" />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-600">Category</span>
              <div className="relative w-44">
                <select
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  className="w-full bg-transparent text-right font-bold text-slate-900 focus:outline-none appearance-none cursor-pointer pr-4"
                >
                  <option value="Purchase Order">Purchase Order</option>
                  <option value="General Purchase">General Purchase</option>
                  {availableCategories.map((c) => (
                    <option key={c.id || c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 absolute right-0 top-1 text-slate-400 pointer-events-none" />
              </div>
            </div>
          </div>
        </div>

        {/* 4. Items Data Grid Table */}
        <TransactionGrid
          isPurchase={true}
          rows={rows}
          setRows={setRows}
          totalCountSum={totalCount}
          totalQtySum={totalQty}
          totalFreeQtySum={totalFreeQty}
          totalDiscountSum={totalDiscountSum}
          totalTaxSum={totalTaxSum}
          subtotalSum={subTotal}
          godown={selectedGodown || 'Main Godown'}
        />

        {/* 5. Bottom Form Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left Box: Terms & Conditions */}
          <div>
            {!showTermsInput ? (
              <button
                type="button"
                onClick={() => setShowTermsInput(true)}
                className="w-full p-4 bg-white border border-slate-200 rounded-lg text-slate-500 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-slate-50 transition cursor-pointer"
              >
                <FileText className="w-4 h-4 text-purple-600" /> ADD TERMS & CONDITIONS
              </button>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                <label className="block text-[11px] font-bold text-slate-700">Terms & Conditions</label>
                <textarea
                  rows="3"
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded text-xs focus:outline-none focus:border-purple-500"
                ></textarea>
              </div>
            )}
          </div>

          {/* Middle Box: Description / Notes */}
          <div>
            {!showDescriptionInput ? (
              <button
                type="button"
                onClick={() => setShowDescriptionInput(true)}
                className="w-full p-4 bg-white border border-slate-200 rounded-lg text-slate-500 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-slate-50 transition cursor-pointer"
              >
                <FileText className="w-4 h-4 text-purple-600" /> ADD NOTES / DESCRIPTION
              </button>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                <label className="block text-[11px] font-bold text-slate-700">Order Notes / Delivery Instructions</label>
                <textarea
                  rows="3"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Delivery address instructions, payment terms, or reference notes..."
                  className="w-full p-2 border border-slate-200 rounded text-xs focus:outline-none focus:border-purple-500"
                ></textarea>
              </div>
            )}
          </div>

          {/* Right Box: Discount, Tax & Grand Total */}
          <div className="bg-white p-4 border border-slate-200 rounded-lg space-y-3 text-xs font-semibold text-slate-700">
            <div className="flex items-center justify-between">
              <span>Subtotal</span>
              <span className="font-bold text-slate-900">
                ₹ {subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span>Discount</span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="(%)"
                  value={billDiscountPercent}
                  onChange={(e) => {
                    const pct = e.target.value;
                    setBillDiscountPercent(pct);
                    const numPct = parseFloat(pct) || 0;
                    setBillDiscountAmount(numPct && subTotal > 0 ? ((subTotal * numPct) / 100).toFixed(2) : '');
                  }}
                  className="w-16 px-2 py-1 bg-white border border-slate-300 rounded text-center text-xs focus:outline-none"
                />
                <span>-</span>
                <input
                  type="text"
                  placeholder="(₹)"
                  value={billDiscountAmount}
                  onChange={(e) => {
                    const amt = e.target.value;
                    setBillDiscountAmount(amt);
                    const numAmt = parseFloat(amt) || 0;
                    setBillDiscountPercent(numAmt && subTotal > 0 ? ((numAmt / subTotal) * 100).toFixed(2) : '');
                  }}
                  className="w-20 px-2 py-1 bg-white border border-slate-300 rounded text-right text-xs focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span>Tax Rate</span>
              <div className="flex items-center gap-3">
                <select
                  value={taxType}
                  onChange={(e) => setTaxType(e.target.value)}
                  className="px-2 py-1 bg-white border border-slate-300 rounded text-xs focus:outline-none cursor-pointer"
                >
                  {activeGstRates.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}
                    </option>
                  ))}
                </select>
                <span className="font-bold text-slate-900">
                  ₹ {billTaxAmount ? billTaxAmount.toFixed(2) : '0.00'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={roundOff}
                  onChange={(e) => setRoundOff(e.target.checked)}
                  className="w-4 h-4 text-purple-600 rounded cursor-pointer"
                />
                <span>Round Off</span>
              </label>
              <span className="text-slate-500 font-mono text-xs">{roundOffDiff}</span>
            </div>

            <div className="border-t border-slate-200 pt-2 flex items-center justify-between text-sm font-extrabold text-slate-900">
              <span>Total Amount</span>
              <span className="text-purple-700 text-base">
                ₹ {finalTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Sticky Footer Actions Bar */}
      <div className="bg-white border-t border-slate-300 px-6 py-3 flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
          <span>Items: <strong className="text-slate-900">{rows.filter((r) => r.item || r.name).length}</strong></span>
          <span>Qty: <strong className="text-slate-900">{totalQty}</strong></span>
          <span>Grand Total: <strong className="text-purple-700 text-sm">₹ {finalTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-700 font-bold text-xs transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="px-5 py-2 border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-lg font-bold text-xs transition cursor-pointer"
          >
            Save & New
          </button>
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="px-6 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-extrabold text-xs shadow-md transition cursor-pointer flex items-center gap-1.5"
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>Save Purchase Order</span>
          </button>
        </div>
      </div>

      {/* Modal Dialogs */}
      {partyPopup}
      {isPartyModalOpen && (
        <PartyModalDialog
          isOpen={isPartyModalOpen}
          onClose={() => setIsPartyModalOpen(false)}
          onSave={handleAddNewPartySuccess}
        />
      )}
    </div>
  );
}

export default withDraftScope(CreatePurchaseOrderFull, { key: 'purchaseOrder', clearDraft: () => salesStorage.clearPurchaseOrderDraftTabs() });
