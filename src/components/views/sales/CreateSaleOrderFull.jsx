import {
  Calculator,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Plus,
  Printer,
  Search,
  UserCheck,
  X
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { getCatalogItemsForGodown } from '../../../data/catalogItems';
import { useActiveGstRates, DEFAULT_INDIAN_STATES, getTaxRateNumber, INDIAN_STATES, useIndianStates } from '../../../data/taxRates';
import { normalizeUnit } from '../../../data/units';
import useDocumentNumberPreview from '../../../hooks/useDocumentNumberPreview';
import useGodowns from '../../../hooks/useGodowns';
import { calculateRowValues } from '../../../hooks/useVoucherRows';
import {
  formatToTimeInput,
  getCurrentLocalDateString,
  getCurrentLocalTimeString,
} from '../../../utils/dateUtils';
import partiesStorage, { GST_CODE_TO_STATE } from '../../../utils/partiesStorage';
import withDraftScope, { useUnsavedTabs } from '../../common/withDraftScope';
import salesStorage, { describeSaveError, isMockDraftRow, sanitizeDraftRows } from '../../../utils/salesStorage';
import { isPartySelectionError, notifyPartyError, partyErrorMessage, requireParty } from '../../../utils/partyValidation';
import { ensureUniqueTabNumbers, getNextUniqueTabNumber } from '../../../utils/tabUtils';
import { formatGstinInput, formatPhoneInput, getPhoneMaxLength, GSTIN_MAX_LENGTH, isValidGstin } from '../../../utils/validationUtils';
import DocumentNumberHint from '../../common/DocumentNumberHint';
import { usePartySelectPopup } from '../../common/MasterSelectPopup';
import QuickCalculatorModal from '../../common/QuickCalculatorModal';
import { printDocument } from '../../../documents/documentService';
import TransactionGrid from '../../common/TransactionGrid';
import PartyModalDialog from '../parties/PartyModalDialog';

// Create empty item row
const createEmptyRow = (id, taxMode = 'Without Tax') => ({
  id,
  category: 'ALL',
  itemCode: '',
  item: '',
  description: '',
  hsn: '',
  serialNo: '',
  count: '',
  batchNo: '',
  modelNo: '',
  expDate: '',
  mfgDate: '',
  mrp: '',
  size: '',
  qty: '',
  freeQty: '',
  unit: 'NOS',
  pricePerUnit: '',
  priceWithoutTax: taxMode === 'Without Tax',
  discountPercent: '',
  discountAmount: '',
  taxPercent: 'Select',
  taxAmount: '',
  amount: '',
});

// Format date helper (YYYY-MM-DD for standard HTML5 date inputs)
const getTodayFormatted = () => {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${year}-${month}-${day}`;
};

const getDueDateFormatted = (daysAhead = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${year}-${month}-${day}`;
};

const toIsoDateString = (val) => {
  if (!val) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(val)) {
    const [d, m, y] = val.split('/');
    return `${y}-${m}-${d}`;
  }
  if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
    const [d, m, y] = val.split('-');
    return `${y}-${m}-${d}`;
  }
  return '';
};

// Create tab data
const createInitialOrderTab = (id, num = null, editData = null, existingTabs = []) => {
  let initialRows = [
    createEmptyRow(1, 'Without Tax'),
    createEmptyRow(2, 'Without Tax'),
  ];

  if (editData?.rows && Array.isArray(editData.rows) && editData.rows.length > 0) {
    const cleanRows = sanitizeDraftRows(
      editData.rows.filter((r) => !isMockDraftRow(r))
    );
    if (cleanRows.length > 0) {
      initialRows = cleanRows;
    }
  } else if (editData?.items && Array.isArray(editData.items) && editData.items.length > 0) {
    const cleanRows = sanitizeDraftRows(
      editData.items.filter((r) => !isMockDraftRow(r))
    );
    if (cleanRows.length > 0) {
      initialRows = cleanRows;
    }
  } else if (editData?.finishedGood || editData?.itemName) {
    initialRows = [
      {
        ...createEmptyRow(1, 'Without Tax'),
        item: editData.finishedGood || editData.itemName || '',
        qty: String(editData.qty || ''),
        unit: 'NOS',
        pricePerUnit: String(editData.total || ''),
        amount: String(editData.total || ''),
      }
    ];
  }

  const nextRawNum = num != null
    ? String(num)
    : (editData?.orderNo
        ? String(editData.orderNo).replace(/^SO-0*/i, '').trim()
        : String(salesStorage.getNextSaleOrderRawNumber ? salesStorage.getNextSaleOrderRawNumber(0, existingTabs) : '1'));

  const orderNumStr = editData?.orderNo
    ? String(editData.orderNo).replace(/^SO-0*/i, '').trim()
    : String(nextRawNum);

  const tabName = editData ? (editData.orderNo ? `Edit ${editData.orderNo}` : `Sale Order #${orderNumStr}`) : `Sale Order #${orderNumStr}`;
  const docNo = editData?.orderNo || (salesStorage.getNextSaleOrderNumber ? salesStorage.getNextSaleOrderNumber(0, existingTabs) : `SO-${String(orderNumStr).padStart(3, '0')}`);

  return {
    id,
    originalRecordId: editData?.id || null,
    name: tabName,
    partyId: editData?.partyId || null,
    partyName: editData?.partyName || editData?.party || '',
    billingName: editData?.billingName || editData?.partyName || editData?.party || '',
    phoneNo: editData?.phoneNo || editData?.phone || '',
    email: editData?.email || '',
    gstin: editData?.gstin || '',
    billingAddress: editData?.billingAddress || '',
    shippingAddress: editData?.shippingAddress || editData?.billingAddress || '',
    partyBalance: editData?.partyBalance || editData?.balance || '',
    partyStatus: editData?.partyStatus || editData?.status || '',
    partyType: editData?.partyType || editData?.type || 'CUSTOMER',
    orderNo: orderNumStr,
    orderDocNo: docNo,
    orderPrefix: (String(docNo).match(/^(.*?)\d+$/) || [null, 'SO-'])[1],
    autoNumber: !editData?.id,
    invoiceDate: editData?.date || getCurrentLocalDateString(),
    dueDate: editData?.dueDate || editData?.date || getCurrentLocalDateString(),
    orderTime: editData?.time ? formatToTimeInput(editData.time) : getCurrentLocalTimeString(),
    stateOfSupply: editData?.stateOfSupply || 'Select',
    selectedGodown: editData?.godown || 'Main Godown',
    priceTaxType: editData?.priceTaxType || 'Without Tax',
    showTermsInput: Boolean(editData?.terms),
    terms: editData?.terms || '',
    showDescInput: Boolean(editData?.description),
    description: editData?.description || '',
    advanceAmount: editData?.advance !== undefined && editData?.advance !== null ? String(editData.advance) : '',
    attachedImages: editData?.attachedImages || [],
    attachedDocs: editData?.attachedDocs || [],
    rows: initialRows,
    billDiscountPercent: editData?.billDiscountPercent || '',
    billDiscountAmount: editData?.billDiscountAmount || '',
    taxType: editData?.taxType || 'None',
    roundOff: true,
  };
};

function CreateSaleOrderFull({ onClose, onSave, editData = null }) {
  const activeGstRates = useActiveGstRates();
  // Tabs state with independent data isolation
  const [tabs, setTabs] = useState(() => {
    if (editData) {
      return [createInitialOrderTab(1, null, editData, 0)];
    }
    const savedDrafts = ensureUniqueTabNumbers(salesStorage.getSaleOrderDraftTabs(), 'Sale Order #');
    if (savedDrafts && Array.isArray(savedDrafts) && savedDrafts.length > 0) {
      const existingOrders = salesStorage.getSaleOrders() || [];
      const existingOrderNos = new Set();
      existingOrders.forEach((o) => {
        if (o.orderNo) existingOrderNos.add(String(o.orderNo).trim().toLowerCase());
        if (o.orderDocNo) existingOrderNos.add(String(o.orderDocNo).trim().toLowerCase());
        const raw = String(o.orderNo || '').replace(/^SO-0*/i, '').trim();
        if (raw) existingOrderNos.add(raw);
      });

      return savedDrafts.map((t, idx) => {
        const nextRaw = String(salesStorage.getNextSaleOrderRawNumber ? salesStorage.getNextSaleOrderRawNumber(idx) : (idx + 1));
        const nextDoc = salesStorage.getNextSaleOrderNumber ? salesStorage.getNextSaleOrderNumber(idx) : `SO-${String(nextRaw).padStart(3, '0')}`;
        const currentRaw = String(t.orderNo || '').trim();
        const currentDoc = String(t.orderDocNo || `SO-${currentRaw}`).trim().toLowerCase();

        const isConflict = !t.originalRecordId && (existingOrderNos.has(currentDoc) || existingOrderNos.has(currentRaw) || !currentRaw || currentRaw === '1');
        const finalRaw = isConflict ? nextRaw : (currentRaw || nextRaw);
        const finalDoc = isConflict ? nextDoc : (t.orderDocNo || nextDoc);

        return {
          ...t,
          orderNo: finalRaw,
          orderDocNo: finalDoc,
          name: (!isConflict && t.name) ? t.name : `Sale Order #${finalRaw}`,
        };
      });
    }
    return [createInitialOrderTab(1, null, null, 0)];
  });

  const [activeTabId, setActiveTabId] = useState(() => tabs[0]?.id || 1);
  const [isSaving, setIsSaving] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const { godowns } = useGodowns();
  const { states: fetchedStates } = useIndianStates();
  const availableStates = (fetchedStates && fetchedStates.length > 0)
    ? fetchedStates
    : (INDIAN_STATES && INDIAN_STATES.length > 0 ? INDIAN_STATES : DEFAULT_INDIAN_STATES);

  // Sync editData if prop changes
  const [prevEditDataId, setPrevEditDataId] = useState(() => editData?.id || null);
  if (editData && editData.id !== prevEditDataId) {
    setPrevEditDataId(editData.id);
    const editTab = createInitialOrderTab(Date.now(), null, editData, 0);
    setTabs([editTab]);
    setActiveTabId(editTab.id);
  }

  // Persist draft tabs when not in edit mode
  useUnsavedTabs(tabs);
  useEffect(() => {
    if (!editData && tabs.length > 0) {
      salesStorage.saveSaleOrderDraftTabs(tabs);
    }
  }, [tabs, editData]);

  // Active tab object
  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0] || createInitialOrderTab(1, '1', editData);

  // Scoped updater for active tab
  const updateCurrentTab = (updates) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id === currentTab.id) {
          const applied = typeof updates === 'function' ? updates(t) : updates;
          return { ...t, ...applied };
        }
        return t;
      })
    );
  };

  // Extract fields from current active tab
  const {
    partyId = null,
    partyName = '',
    billingName = '',
    phoneNo = '',
    email = '',
    gstin = '',
    billingAddress = '',
    shippingAddress = '',
    partyBalance = '',
    partyStatus = '',
    partyType = 'CUSTOMER',
    orderNo = '1',
    invoiceDate = getTodayFormatted(),
    dueDate = getDueDateFormatted(10),
    orderTime = '10:00 AM',
    stateOfSupply = 'Select',
    selectedGodown = 'Main Godown',
    priceTaxType = 'Without Tax',
    showTermsInput = false,
    terms = '',
    showDescInput = false,
    description = '',
    advanceAmount = '',
    attachedImages = [],
    attachedDocs = [],
    rows = [],
    billDiscountPercent = '',
    billDiscountAmount = '',
    taxType = 'None',
    roundOff = true,
  } = currentTab;

  // Setters scoped to current tab
  const setPartyName = (val) => updateCurrentTab({ partyName: val });
  const setBillingName = (val) => updateCurrentTab({ billingName: val });
  const setPhoneNo = (val) => updateCurrentTab({ phoneNo: val });
  const setEmail = (val) => updateCurrentTab({ email: val });
  const setGstin = (val) => updateCurrentTab({ gstin: formatGstinInput(val) });
  const setBillingAddress = (val) => updateCurrentTab({ billingAddress: val });
  const setShippingAddress = (val) => updateCurrentTab({ shippingAddress: val });
  const orderPrefix = currentTab.orderPrefix ?? 'SO-';
  const setOrderNo = (val) => {
    const cleanNum = String(val).replace(/^SO-0*/i, '').trim();
    updateCurrentTab({
      orderNo: val,
      orderDocNo: `${orderPrefix}${val}`,
      name: `Sale Order #${cleanNum || val}`,
      autoNumber: false,
    });
  };

  // New sale orders show the server's next number (firm prefix and padding) until the user types their own.
  const numberIsAuto = !currentTab.originalRecordId && currentTab.autoNumber !== false;
  useDocumentNumberPreview({
    docType: 'SALE_ORDER',
    enabled: numberIsAuto,
    offset: Math.max(0, tabs.filter((t) => !t.originalRecordId).findIndex((t) => t.id === currentTab.id)),
    tabKey: currentTab.id,
    onPreview: (next) => {
      if (next === currentTab.orderDocNo) return;
      const m = String(next).match(/^(.*?)(\d+)$/);
      const raw = m ? String(Number(m[2])) : next;
      updateCurrentTab({
        orderDocNo: next,
        orderNo: raw,
        orderPrefix: m ? m[1] : '',
        name: `Sale Order #${raw}`,
      });
    },
  });
  const setInvoiceDate = (val) => updateCurrentTab({ invoiceDate: val });
  const setDueDate = (val) => updateCurrentTab({ dueDate: val });
  const setOrderTime = (val) => updateCurrentTab({ orderTime: val });
  const setStateOfSupply = (val) => updateCurrentTab({ stateOfSupply: val });
  const handlePriceTaxTypeChange = (newType) => {
    updateCurrentTab((t) => {
      const updatedRows = (t.rows || []).map((r) => {
        const updated = {
          ...r,
          priceWithoutTax: newType === 'Without Tax',
        };
        return calculateRowValues(updated, 'pricePerUnit', updated.pricePerUnit || '', newType);
      });
      return {
        priceTaxType: newType,
        rows: updatedRows,
      };
    });
  };
  const setPriceTaxType = handlePriceTaxTypeChange;
  const setSelectedGodown = (val) => {
    const cleanG = (val || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
    const catalog = getCatalogItemsForGodown(cleanG, { onlyInStock: false });
    const updatedRows = (rows || []).map((r) => {
      if (!r.item) return r;
      const found = catalog.find(
        (itm) => (itm.name || '').toLowerCase() === (r.item || '').toLowerCase() || (itm.code && itm.code === r.itemCode)
      );
      if (!found) return r;
      const avail = found.stockInGodown !== undefined ? found.stockInGodown : found.stock;
      return { ...r, availableStock: avail != null && !isNaN(avail) ? Number(avail) : r.availableStock };
    });
    updateCurrentTab({ selectedGodown: val, rows: updatedRows });
  };
  const setShowTermsInput = (val) => updateCurrentTab((t) => ({ showTermsInput: typeof val === 'function' ? val(t.showTermsInput) : val }));
  const setTerms = (val) => updateCurrentTab({ terms: val });
  const setShowDescInput = (val) => updateCurrentTab((t) => ({ showDescInput: typeof val === 'function' ? val(t.showDescInput) : val }));
  const setDescription = (val) => updateCurrentTab({ description: val });
  const setAdvanceAmount = (val) => updateCurrentTab({ advanceAmount: val });
  const setAttachedImages = (val) => updateCurrentTab((t) => ({ attachedImages: typeof val === 'function' ? val(t.attachedImages) : val }));
  const setAttachedDocs = (val) => updateCurrentTab((t) => ({ attachedDocs: typeof val === 'function' ? val(t.attachedDocs) : val }));
  const setBillDiscountPercent = (val) => updateCurrentTab({ billDiscountPercent: val });
  const setBillDiscountAmount = (val) => updateCurrentTab({ billDiscountAmount: val });
  const setTaxType = (val) => updateCurrentTab({ taxType: val });
  const setRoundOff = (val) => updateCurrentTab((t) => ({ roundOff: typeof val === 'function' ? val(t.roundOff) : val }));
  const setRows = (newRowsOrUpdater) => {
    updateCurrentTab((t) => ({
      rows: typeof newRowsOrUpdater === 'function' ? newRowsOrUpdater(t.rows) : newRowsOrUpdater,
    }));
  };

  // Parties from central storage with reactive sync
  const [partiesList, setPartiesList] = useState(() => partiesStorage.getParties());
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const [showDetailedAddresses, setShowDetailedAddresses] = useState(false);
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [pendingNewItemRowId, setPendingNewItemRowId] = useState(null);
  const [pendingNewItemName, setPendingNewItemName] = useState('');
  const partyInputRef = useRef(null);
  const partyDropdownRef = useRef(null);

  // Add Party Modal state
  const [showAddPartyModal, setShowAddPartyModal] = useState(false);
  const [addPartyForm, setAddPartyForm] = useState({
    name: '',
    phone: '',
    state: 'State',
    stateCode: '',
    gstin: '',
    billingAddress: '',
    shippingAddress: '',
    openingBalance: '0',
  });

  // Sync parties from backend on mount and subscribe to updates
  useEffect(() => {
    partiesStorage.syncFromBackend().then((fresh) => {
      if (fresh && fresh.length > 0) {
        setPartiesList(fresh);
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const handlePartiesUpdate = () => {
      setPartiesList(partiesStorage.getParties());
    };
    window.addEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
    return () => window.removeEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (partyDropdownRef.current && !partyDropdownRef.current.contains(e.target)) {
        setShowPartyDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Floating item dropdown autocomplete
  const [activeItemDropdown, setActiveItemDropdown] = useState(null); // { rowId, rect }
  const itemInputRefs = useRef({});
  const imageInputRef = useRef(null);
  const docInputRef = useRef(null);

  useEffect(() => {
    if (!activeItemDropdown) return;
    const handleScrollOrResize = () => {
      const inputEl = itemInputRefs.current[activeItemDropdown.rowId];
      if (inputEl) {
        const rect = inputEl.getBoundingClientRect();
        if (rect.bottom < 60 || rect.top > window.innerHeight - 40) {
          setActiveItemDropdown(null);
        } else {
          setActiveItemDropdown((prev) => (prev ? { ...prev, rect } : null));
        }
      } else {
        setActiveItemDropdown(null);
      }
    };

    const handleDocumentMouseDown = (e) => {
      const activeInput = itemInputRefs.current[activeItemDropdown.rowId];
      const popoverEl = document.getElementById('item-suggestions-popover');
      if (activeInput && activeInput.contains(e.target)) return;
      if (popoverEl && popoverEl.contains(e.target)) return;
      setActiveItemDropdown(null);
    };

    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('mousedown', handleDocumentMouseDown);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousedown', handleDocumentMouseDown);
    };
  }, [activeItemDropdown]);

  // Tab Handlers
  const handleAddTab = () => {
    const newId = Date.now();
    const nextRawNum = String(salesStorage.getNextSaleOrderRawNumber ? salesStorage.getNextSaleOrderRawNumber(0, tabs) : tabs.length + 1);
    const nextDocNo = salesStorage.getNextSaleOrderNumber ? salesStorage.getNextSaleOrderNumber(0, tabs) : `SO-${String(nextRawNum).padStart(3, '0')}`;
    const newTab = {
      ...createInitialOrderTab(newId, nextRawNum, null, tabs),
      orderNo: nextRawNum,
      orderDocNo: nextDocNo,
      name: `Sale Order #${nextRawNum}`,
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newId);
  };

  const handleCloseTab = (e, tabId) => {
    e.stopPropagation();
    if (tabs.length === 1) {
      if (onClose) onClose();
      return;
    }
    const filtered = tabs.filter((t) => t.id !== tabId);
    setTabs(filtered);
    if (activeTabId === tabId) {
      setActiveTabId(filtered[filtered.length - 1].id);
    }
  };

  // Row Manipulation
  const handleAddRow = () => {
    setRows((prev) => [...prev, createEmptyRow(Date.now(), priceTaxType)]);
  };

  const handleRemoveRow = (rowId) => {
    setRows((prev) => {
      const filtered = prev.filter((r) => String(r.id) !== String(rowId));
      return filtered.length > 0 ? filtered : [createEmptyRow(Date.now(), priceTaxType)];
    });
  };

  const getRowAvailableStock = (r) => {
    if (!r || (!r.item && !r.itemCode)) return null;
    const currentGodown = (r.godown || selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
    const catalog = getCatalogItemsForGodown(currentGodown, { onlyInStock: false });
    const rName = (r.item || '').trim().toLowerCase();
    const rCode = (r.itemCode || '').trim().toLowerCase();
    const found = catalog.find(
      (itm) => {
        const itmName = (itm.name || '').trim().toLowerCase();
        const itmCode = (itm.code || '').trim().toLowerCase();
        return (
          (rCode && itmCode === rCode) ||
          (rName && itmName === rName) ||
          (rName && itmName && (itmName.startsWith(rName) || rName.startsWith(itmName)))
        );
      }
    );
    let baseStock = null;
    if (found) {
      const gStock = found.stockInGodown !== undefined ? found.stockInGodown : found.stock;
      if (gStock !== null && gStock !== undefined && !isNaN(gStock)) {
        baseStock = Number(gStock);
      }
    } else if (r.availableStock !== undefined && r.availableStock !== null && !isNaN(r.availableStock)) {
      baseStock = Number(r.availableStock);
    }
    if (baseStock === null) return null;

    let priorQty = 0;
    let currentRowQty = (parseFloat(r.qty) || 0) + (parseFloat(r.freeQty) || 0);
    let foundCurrent = false;

    for (const other of rows) {
      if (!other || (!other.item && !other.itemCode)) continue;
      const oName = (other.item || '').trim().toLowerCase();
      const oCode = (other.itemCode || '').trim().toLowerCase();
      const isSame =
        (rCode && oCode === rCode) ||
        (rName && oName === rName) ||
        (rName && oName && (oName.startsWith(rName) || rName.startsWith(oName)));
      if (isSame) {
        const q = (parseFloat(other.qty) || 0) + (parseFloat(other.freeQty) || 0);
        if (String(other.id) === String(r.id)) {
          foundCurrent = true;
        } else if (!foundCurrent) {
          priorQty += q;
        }
      }
    }

    return baseStock - priorQty - currentRowQty;
  };

  const handleRowChange = (rowId, field, value) => {
    setRows((prev) =>
      prev.map((row) => {
        if (String(row.id) !== String(rowId)) return row;

        let sanitizedValue = value;
        if (field === 'qty') {
          if (sanitizedValue !== '') {
            const num = parseFloat(sanitizedValue);
            if (!isNaN(num) && num < 0) {
              sanitizedValue = '0';
            }
          }
        }

        return calculateRowValues(row, field, sanitizedValue, priceTaxType);
      })
    );
  };

  const handleSelectItem = (rowId, itm) => {
    setRows((prev) => {
      const updatedList = prev.map((r) => {
        if (String(r.id) !== String(rowId)) return r;
        const currentGodown = (r.godown || selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
        const isItemService = Boolean(itm.isService || itm.type === 'Service');
        const availableStock = isItemService
          ? null
          : (itm.stockInGodown !== undefined
              ? itm.stockInGodown
              : (itm.stock !== undefined ? itm.stock : null));

        let qty = parseFloat(r.qty) || 1;
        const rawPrice = itm.salePrice ?? itm.salesPrice ?? itm.price ?? itm.purchasePrice ?? 0;
        const price = parseFloat(rawPrice) || 0;
        const cat = itm.category || itm.itemCategory || r.category || 'General';
        const hsnVal = itm.hsnSac || itm.sac || itm.hsn || r.hsnSac || r.hsn || '';
        const discOnMrpVal = String(itm.discOnMrp ?? itm.discMrpSale ?? itm.discOnMrpSale ?? r.discOnMrp ?? '');
        const countVal = (itm.count !== undefined && itm.count !== null && String(itm.count) !== '0') ? String(itm.count) : (r.count || '');
        const mrpVal = itm.mrp !== undefined && itm.mrp !== null && String(itm.mrp) !== '' ? String(itm.mrp) : (r.mrp || '');

        const updated = {
          ...r,
          availableStock: availableStock,
          item: itm.name,
          category: cat,
          itemCategory: cat,
          itemCode: itm.code || itm.itemCode || '',
          hsn: hsnVal,
          hsnSac: hsnVal,
          serialNo: itm.serialNo || '',
          batchNo: itm.batchNo || '',
          modelNo: itm.modelNo || '',
          expDate: itm.expDate || '',
          mfgDate: itm.mfgDate || '',
          mrp: mrpVal,
          discOnMrp: discOnMrpVal,
          size: itm.size || '',
          count: countVal,
          unit: normalizeUnit(itm.unit || 'NOS'),
          qty: String(qty),
          pricePerUnit: String(price),
          taxPercent: itm.taxPercent ? `GST@${itm.taxPercent}%` : (r.taxPercent || 'Select'),
          priceWithoutTax: priceTaxType === 'Without Tax',
          isService: isItemService,
        };
        return calculateRowValues(updated, 'qty', String(qty), priceTaxType);
      });

      // Auto append new empty row if last
      const currentIndex = updatedList.findIndex((r) => String(r.id) === String(rowId));
      if (currentIndex === updatedList.length - 1) {
        const nextId = Math.max(...updatedList.map((r) => Number(r.id) || 0), 0) + 1;
        updatedList.push(createEmptyRow(nextId, priceTaxType));
      }

      return updatedList;
    });
    setActiveItemDropdown(null);
  };

  const handleSelectParty = (pty) => {
    if (!pty) return;
    const pName = pty.name || '';
    const pPhone = pty.phone && pty.phone !== '-' ? pty.phone : '';
    const pEmail = pty.email && pty.email !== '-' ? pty.email : '';
    const pBillingAddr = pty.billingAddress || (pty.city && pty.city !== '-' ? pty.city : '');
    const pShippingAddr = pty.shippingAddress || pBillingAddr;
    const pGstin = pty.gstin || '';
    const pBal = pty.balance !== undefined ? String(pty.balance) : (pty.currentBalance !== undefined ? String(pty.currentBalance) : '0.00');
    const numBal = Number(pBal || 0);
    const pStatus = pty.status || (numBal > 0 ? 'Receivable' : numBal < 0 ? 'Payable' : 'Clear');

    let resolvedState = stateOfSupply;
    if (pty.state || pty.stateCode) {
      const pState = pty.state || pty.stateCode;
      const matched = availableStates.find(
        (s) => (s.name || '').toLowerCase() === String(pState).toLowerCase() || s.code === pState || s.code === pty.stateCode
      );
      resolvedState = matched ? (matched.name || matched) : (GST_CODE_TO_STATE[pty.stateCode] || pState);
    }

    updateCurrentTab({
      partyId: pty.id || null,
      partyName: pName,
      billingName: pName,
      phoneNo: pPhone,
      email: pEmail,
      billingAddress: pBillingAddr,
      shippingAddress: pShippingAddr,
      gstin: pGstin,
      stateOfSupply: resolvedState,
      partyBalance: pBal,
      partyStatus: pStatus,
      partyType: pty.type || 'CUSTOMER',
    });
    setShowPartyDropdown(false);
  };

  const handleClearSelectedParty = () => {
    setShowDetailedAddresses(false);
    updateCurrentTab({
      partyId: null,
      partyName: '',
      billingName: '',
      phoneNo: '',
      email: '',
      billingAddress: '',
      shippingAddress: '',
      gstin: '',
      partyBalance: '',
      partyStatus: '',
      partyType: 'CUSTOMER',
    });
  };

  const handleAddNewCustomer = () => {
    setShowPartyDropdown(false);
    const initialName = (partyName || '').trim();
    setAddPartyForm({
      name: initialName,
      phone: phoneNo && phoneNo !== '-' ? phoneNo : '',
      state: stateOfSupply && stateOfSupply !== 'Select' ? stateOfSupply : 'State',
      stateCode: '',
      gstin: gstin || '',
      billingAddress: billingAddress || '',
      shippingAddress: shippingAddress || '',
      openingBalance: '0',
      asOfDate: getCurrentLocalDateString(),
    });
    setShowAddPartyModal(true);
  };

  const handleSaveNewParty = async (isSaveAndNew = false) => {
    if (!addPartyForm.name || !addPartyForm.name.trim()) {
      alert('Party Name is required.');
      return;
    }
    const opBal = parseFloat(String(addPartyForm.openingBalance || '0').replace(/[^0-9.-]/g, '')) || 0;
    const createdObj = {
      name: addPartyForm.name.trim(),
      gstin: addPartyForm.gstin ? addPartyForm.gstin.trim().toUpperCase() : '',
      phone: addPartyForm.phone ? addPartyForm.phone.trim() : '-',
      city: addPartyForm.state !== 'State' ? addPartyForm.state : '',
      state: addPartyForm.state !== 'State' ? addPartyForm.state : '',
      stateCode: addPartyForm.stateCode || '',
      email: addPartyForm.email ? addPartyForm.email.trim() : '-',
      billingAddress: addPartyForm.billingAddress || '',
      shippingAddress: addPartyForm.shippingAddress || '',
      balance: opBal.toFixed(2),
      openingBalance: addPartyForm.openingBalance || '0',
      status: opBal > 0 ? 'Receivable' : opBal < 0 ? 'Payable' : 'Clear',
      type: 'CUSTOMER',
    };

    try {
      const saved = await partiesStorage.addParty(createdObj);
      const freshParties = partiesStorage.getParties();
      setPartiesList(freshParties);

      const targetParty = saved || freshParties.find((p) => p.name === createdObj.name);
      if (targetParty) {
        handleSelectParty(targetParty);
      }
      if (!isSaveAndNew) {
        setShowAddPartyModal(false);
      }
    } catch (err) {
      alert(`Could not save party: ${err?.message || err}`);
    }
  };

  // File Attachments
  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files || []);
    const newImgs = files.map((f) => ({
      id: Date.now() + Math.random(),
      name: f.name,
      url: URL.createObjectURL(f),
    }));
    setAttachedImages((prev) => [...prev, ...newImgs]);
  };

  const handleDocUpload = (e) => {
    const files = Array.from(e.target.files || []);
    const newDocs = files.map((f) => ({
      id: Date.now() + Math.random(),
      name: f.name,
      size: `${(f.size / 1024).toFixed(1)} KB`,
    }));
    setAttachedDocs((prev) => [...prev, ...newDocs]);
  };

  // Grand Totals Calculation
  const totalItemCount = rows.filter((r) => r.item && r.item.trim() !== '').length;
  const totalCountSum = rows.reduce((acc, r) => {
    const c = parseFloat(r.count);
    const effectiveCount = (!isNaN(c) && c > 0) ? c : 1;
    const q = parseFloat(r.qty) || 0;
    return acc + (q > 0 ? (effectiveCount * q) : ((!isNaN(c) && c > 0) ? c : 0));
  }, 0);
  const totalQuantity = rows.reduce((acc, r) => acc + (parseFloat(r.qty) || 0), 0);
  const rowsSubtotal = rows.reduce((acc, r) => acc + (parseFloat(r.amount) || 0), 0);
  const totalDiscount = rows.reduce((acc, r) => acc + (parseFloat(r.discountAmount) || 0), 0);
  const totalTax = rows.reduce((acc, r) => acc + (parseFloat(r.taxAmount) || 0), 0);

  let overallDiscount = 0;
  if (billDiscountPercent) {
    overallDiscount = (rowsSubtotal * (parseFloat(billDiscountPercent) || 0)) / 100;
  } else if (billDiscountAmount) {
    overallDiscount = parseFloat(billDiscountAmount) || 0;
  }

  const taxableAmount = Math.max(0, rowsSubtotal - overallDiscount);
  const overallTaxRate = getTaxRateNumber(taxType);
  const overallTaxAmount = overallTaxRate > 0 ? (taxableAmount * overallTaxRate) / 100 : 0;

  const rawTotal = taxableAmount + overallTaxAmount;
  const finalTotal = roundOff ? Math.round(rawTotal) : parseFloat(rawTotal.toFixed(2));
  const roundOffDiff = (finalTotal - rawTotal).toFixed(2);

  const advanceVal = parseFloat(advanceAmount) || 0;
  const balanceVal = Math.max(0, finalTotal - advanceVal);

  // Save Sale Order
  const handleSave = async (stayOnPage = false, andPrint = false) => {
    if (isSaving) return;
    // A customer is mandatory and must be an existing party of this firm (no "Cash Sale" default).
    const partyCheck = requireParty({ partyId: currentTab.partyId, partyName, kind: 'customer' });
    if (!partyCheck.ok) return;
    setIsSaving(true);
    try {
      const finalParty = partyCheck.partyName;
      const validRows = rows.filter((r) => r.item && r.item.trim() !== '');

      const record = {
        id: currentTab.originalRecordId || Date.now(),
        isNewDocument: !currentTab.originalRecordId,
        autoNumber: numberIsAuto,
        orderNo: currentTab.orderDocNo || `SO-${String(orderNo).padStart(3, '0')}`,
        orderNumber: currentTab.orderDocNo || `SO-${String(orderNo).padStart(3, '0')}`,
        docNo: currentTab.orderDocNo || `SO-${String(orderNo).padStart(3, '0')}`,
        refNo: currentTab.orderDocNo || `SO-${String(orderNo).padStart(3, '0')}`,
        partyId: partyCheck.partyId,
        partyName: finalParty,
        party: finalParty,
        billingName: billingName.trim() || finalParty,
        phone: phoneNo,
        phoneNo,
        email,
        gstin,
        billingAddress,
        shippingAddress,
        partyBalance,
        partyStatus,
        partyType,
        date: invoiceDate,
        dueDate: dueDate || invoiceDate,
        time: orderTime,
        stateOfSupply,
        godown: selectedGodown,
        priceTaxType,
        terms,
        description,
        attachedImages,
        attachedDocs,
        total: finalTotal,
        totalAmount: finalTotal,
        advance: advanceVal,
        balance: balanceVal,
        status: advanceVal >= finalTotal && finalTotal > 0 ? 'Completed' : 'Open',
        firm: editData?.firm || 'Main Branch / Firm A',
        itemsCount: validRows.length || 1,
        rows: validRows.length > 0 ? validRows : rows,
        billDiscountPercent,
        billDiscountAmount,
        taxType,
      };

      const saved = await salesStorage.saveSaleOrder(record);
      // The saved order is printed, with the number the server gave it.
      if (andPrint) printDocument({ ...record, ...(saved && typeof saved === 'object' ? { id: saved.id ?? record.id, orderNo: saved.orderNo || saved.docNo || record.orderNo, docNo: saved.docNo || saved.orderNo || record.docNo } : {}) , linesLoaded: true }, 'sale-order', { afterSave: true });

      if (stayOnPage) {
        alert(`Sale Order #${record.orderNo} saved! Starting new order...`);
        handleAddTab();
      } else {
        if (tabs.length > 1) {
          alert(`Sale Order #${record.orderNo} saved!`);
          const remaining = tabs.filter((t) => t.id !== currentTab.id);
          setTabs(remaining);
          setActiveTabId(remaining[remaining.length - 1].id);
        } else {
          salesStorage.clearSaleOrderDraftTabs();
          if (onSave) onSave(record);
          else if (onClose) onClose();
        }
      }
    } catch (err) {
      if (isPartySelectionError(err)) {
        notifyPartyError(partyErrorMessage(err));
        return;
      }
      console.error('Failed to save sale order:', err);
      alert(`Sale order not saved.\n\n${describeSaveError(err)}`);
    } finally {
      setIsSaving(false);
    }
  };

  const filteredParties = partiesList.filter((p) => {
    if (!partyName || !partyName.trim()) return true;
    const q = partyName.trim().toLowerCase();
    const nameMatch = (p.name || '').toLowerCase().includes(q);
    const phoneDigits = (p.phone || '').replace(/\D/g, '');
    const cleanQ = q.replace(/\D/g, '');
    const phoneMatch = cleanQ.length >= 2 && phoneDigits.includes(cleanQ);
    const gstinMatch = (p.gstin || '').toLowerCase().includes(q);
    const cityMatch = (p.city || '').toLowerCase().includes(q) || (p.state || '').toLowerCase().includes(q);
    const emailMatch = (p.email || '').toLowerCase().includes(q);
    return nameMatch || phoneMatch || gstinMatch || cityMatch || emailMatch;
  });

  const selectedPartyObj = partiesList.find(
    (p) => (partyId && p.id === partyId) || ((p.name || '').trim().toLowerCase() === (partyName || '').trim().toLowerCase() && partyName.trim() !== '')
  );

  const { openPartyPopup, partyPopup } = usePartySelectPopup({
    partyType: 'CUSTOMER',
    onSelect: handleSelectParty,
    onCreateNew: handleAddNewCustomer,
  });

  return (
    <div className="fixed inset-0 z-40 bg-slate-50 flex flex-col font-sans select-none overflow-hidden animate-in fade-in duration-150">
      {/* 1. TOP HEADER BAR WITH DRAFT TABS & UTILITIES */}
      <div className="h-12 bg-white border-b border-slate-200 px-4 flex items-center justify-between shrink-0 shadow-2xs">
        {/* Left: Module Badge & Tabs */}
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1">
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 border border-purple-200 rounded-md">
            <span className="w-2 h-2 rounded-full bg-[#753c8d] animate-pulse"></span>
            <span className="text-xs font-black text-[#753c8d] tracking-wide uppercase">Sale Order</span>
          </div>

          <div className="flex items-center gap-1">
            {tabs.map((tab) => {
              const isActive = tab.id === activeTabId;
              return (
                <div
                  key={tab.id}
                  onClick={() => setActiveTabId(tab.id)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-t-md text-xs font-bold border transition cursor-pointer ${
                    isActive
                      ? 'bg-purple-100/60 border-purple-300 text-[#753c8d] shadow-2xs'
                      : 'bg-slate-50 border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  <span className="truncate max-w-[120px]">{tab.name}</span>
                  <button
                    type="button"
                    onClick={(e) => handleCloseTab(e, tab.id)}
                    className="p-0.5 rounded-full hover:bg-purple-200/60 text-slate-400 hover:text-rose-600 transition"
                  >
                    <X className="w-3 h-3 stroke-[2.5]" />
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={handleAddTab}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold bg-slate-100 hover:bg-purple-50 text-slate-600 hover:text-[#753c8d] border border-slate-200 hover:border-purple-200 transition cursor-pointer"
              title="Open New Sale Order Tab"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Tab</span>
            </button>
          </div>
        </div>

        {/* Right: Quick Tools & Close */}
        <div className="flex items-center gap-2">
          {/* Godown Selector */}
          <div className="relative">
            <select
              value={(selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim()}
              onChange={(e) => setSelectedGodown(e.target.value)}
              className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-[#753c8d] border border-purple-200 rounded-md font-semibold text-xs appearance-none pr-7 cursor-pointer outline-none transition shadow-2xs"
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
            <ChevronDown className="w-3.5 h-3.5 text-[#753c8d] absolute right-2 top-2 pointer-events-none" />
          </div>

          <button
            type="button"
            onClick={() => setShowCalculator(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:text-purple-700 hover:bg-purple-50 border border-slate-200 transition cursor-pointer"
            title="Calculator"
          >
            <Calculator className="w-3.5 h-3.5 text-purple-600" />
            <span>Calculator</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* 2. MAIN SCROLLABLE FORM BODY */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Top Info Cards Grid */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Box: Party Details (Col 7) */}
            <div className="lg:col-span-7 space-y-3 pr-0 lg:pr-3 lg:border-r border-slate-200">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#753c8d]" />
                  <span>Party Details</span>
                </label>
                <div className="flex items-center gap-2">
                  {selectedPartyObj ? (
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      {selectedPartyObj.type || 'Customer'} Selected
                    </span>
                  ) : partyName ? (
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      Party Entered
                    </span>
                  ) : null}
                  {(selectedPartyObj || partyName) && (
                    <button
                      type="button"
                      onClick={handleClearSelectedParty}
                      className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Party Autocomplete Search Box */}
              <div className="relative" ref={partyDropdownRef}>
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    ref={partyInputRef}
                    type="text"
                    data-party-field="customer"
                    aria-required="true"
                    value={partyName}
                    onChange={(e) => {
                      // Typing replaces the selection: a previously picked party is not saved under the new text.
                      updateCurrentTab({ partyName: e.target.value, partyId: null });
                      setShowPartyDropdown(true);
                    }}
                    onFocus={() => setShowPartyDropdown(true)}
                    onDoubleClick={() => {
                      setShowPartyDropdown(false);
                      openPartyPopup();
                    }}
                    title="Double-click to search customers"
                    aria-label="Customer"
                    placeholder="Search or Enter Customer / Party Name *"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#753c8d] rounded-lg pl-9 pr-16 py-2 text-xs font-bold text-slate-800 placeholder-slate-400 outline-none transition shadow-2xs"
                  />
                  <div className="absolute right-2.5 top-2 flex items-center gap-1">
                    {partyName && (
                      <button
                        type="button"
                        onClick={handleClearSelectedParty}
                        className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                        title="Clear Input"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowPartyDropdown((prev) => !prev)}
                      className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                      title="Toggle party list"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Dropdown suggestions with full details */}
                {showPartyDropdown && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl max-h-72 overflow-y-auto z-40 divide-y divide-slate-100 text-xs animate-in fade-in zoom-in-95 duration-100">
                    {/* Header: Add New Customer Quick Action */}
                    <div className="p-2 bg-purple-50/50 border-b border-purple-100/70">
                      <button
                        type="button"
                        onClick={handleAddNewCustomer}
                        className="flex items-center gap-2 text-[#753c8d] hover:text-[#5e2d73] font-bold px-2.5 py-1.5 rounded-lg hover:bg-purple-100/70 transition w-full text-left cursor-pointer"
                      >
                        <div className="w-5 h-5 rounded-md bg-[#753c8d] text-white flex items-center justify-center shrink-0">
                          <Plus className="w-3.5 h-3.5 stroke-[3]" />
                        </div>
                        <span className="text-xs">
                          {partyName && partyName.trim() ? `Add "${partyName.trim()}" as New Customer` : 'Add New Customer'}
                        </span>
                      </button>
                    </div>

                    {/* Party rows list */}
                    <div className="divide-y divide-slate-100">
                      {filteredParties.map((p) => {
                        const numBal = Number(p.balance !== undefined ? p.balance : (p.currentBalance || 0));
                        return (
                          <div
                            key={p.id || p.name}
                            onClick={() => handleSelectParty(p)}
                            className="p-3 hover:bg-purple-50/80 cursor-pointer flex items-start justify-between gap-3 transition group"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div className="w-7 h-7 rounded-full bg-purple-100 text-[#753c8d] font-black flex items-center justify-center text-xs shrink-0 mt-0.5">
                                {p.name ? p.name.charAt(0).toUpperCase() : 'P'}
                              </div>
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-black text-slate-800 group-hover:text-[#753c8d] text-xs truncate">
                                    {p.name}
                                  </span>
                                  <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded uppercase ${
                                    p.type === 'SUPPLIER' ? 'bg-amber-100 text-amber-800' : 'bg-purple-100 text-[#753c8d]'
                                  }`}>
                                    {p.type || 'CUSTOMER'}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                                  {p.phone && p.phone !== '-' && (
                                    <span className="font-mono">📞 {p.phone}</span>
                                  )}
                                  {p.email && p.email !== '-' && (
                                    <span>✉️ {p.email}</span>
                                  )}
                                  {p.gstin && (
                                    <span className="bg-slate-100 text-slate-700 font-mono text-[10px] px-1 rounded border border-slate-200">
                                      GSTIN: {p.gstin}
                                    </span>
                                  )}
                                </div>
                                {(p.billingAddress || p.state) && (
                                  <p className="text-[10px] text-slate-400 truncate max-w-sm">
                                    📍 {[p.billingAddress, p.state].filter(Boolean).join(', ')}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Balance indicator */}
                            <div className="text-right shrink-0">
                              {numBal !== 0 ? (
                                <div>
                                  <span className={`text-xs font-bold ${
                                    numBal > 0 ? 'text-emerald-600' : 'text-rose-600'
                                  }`}>
                                    ₹ {Math.abs(numBal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </span>
                                  <p className={`text-[9px] font-bold uppercase tracking-wider ${
                                    numBal > 0 ? 'text-emerald-500' : 'text-rose-500'
                                  }`}>
                                    {p.status || (numBal > 0 ? 'Receivable' : 'Payable')}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-[11px] font-medium text-slate-400">
                                  ₹ 0.00 (Clear)
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {filteredParties.length === 0 && (
                        <div className="p-4 text-center text-slate-400 text-xs">
                          {partiesList.length === 0 ? (
                            <div className="space-y-1">
                              <p className="font-semibold text-slate-600">No parties found in database</p>
                              <p className="text-[11px] text-slate-400">Click "+ Add New Customer" above to create your first party.</p>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <p className="font-semibold text-slate-600">No matching party found for "{partyName}"</p>
                              <p className="text-[11px] text-slate-400">Click "+ Add New Customer" above to quickly create it.</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Selected Party Full Details Summary Card */}
              {selectedPartyObj ? (
                <div className="bg-purple-50/70 border border-purple-200/90 rounded-xl p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900">{selectedPartyObj.name}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-200/70 text-purple-900 uppercase">
                          {selectedPartyObj.type || 'CUSTOMER'}
                        </span>
                        {selectedPartyObj.gstin && (
                          <span className="text-[10px] font-mono bg-white text-purple-800 border border-purple-300 px-1.5 py-0.5 rounded font-bold">
                            GSTIN: {selectedPartyObj.gstin}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                        {phoneNo && phoneNo !== '-' && (
                          <span className="font-mono">📞 {phoneNo}</span>
                        )}
                        {email && email !== '-' && (
                          <span>✉️ {email}</span>
                        )}
                        {(billingAddress || selectedPartyObj.state) && (
                          <span className="truncate max-w-xs">📍 {[billingAddress, selectedPartyObj.state].filter(Boolean).join(', ')}</span>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Current Balance</span>
                      <span className={`text-xs font-black ${
                        Number(selectedPartyObj.currentBalance || selectedPartyObj.balance || 0) > 0
                          ? 'text-emerald-700'
                          : Number(selectedPartyObj.currentBalance || selectedPartyObj.balance || 0) < 0
                          ? 'text-rose-700'
                          : 'text-slate-600'
                      }`}>
                        ₹ {Math.abs(Number(selectedPartyObj.currentBalance || selectedPartyObj.balance || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        <span className="text-[9px] font-bold ml-1 uppercase">
                          {selectedPartyObj.status || (Number(selectedPartyObj.currentBalance || selectedPartyObj.balance || 0) > 0 ? 'Receivable' : Number(selectedPartyObj.currentBalance || selectedPartyObj.balance || 0) < 0 ? 'Payable' : 'Clear')}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Override Details Toggle */}
                  <div className="pt-1.5 border-t border-purple-200/60 flex items-center justify-between text-[11px]">
                    <button
                      type="button"
                      onClick={() => setShowDetailedAddresses((prev) => !prev)}
                      className="text-[#753c8d] hover:text-[#5e2d73] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {showDetailedAddresses ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      <span>{showDetailedAddresses ? 'Hide Override Details' : '+ Edit / Override Billing & Shipping Details'}</span>
                    </button>
                    {showDetailedAddresses && (
                      <span className="text-[10px] text-slate-400 italic">Editing details for this order only</span>
                    )}
                  </div>
                </div>
              ) : null}

              {/* Show editable input fields ONLY when no party is selected OR when user clicks Edit/Override */}
              {(!selectedPartyObj || showDetailedAddresses) && (
                <div className="space-y-3 pt-1">
                  {/* Billing Name & Phone Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">Billing Name</label>
                      <input
                        type="text"
                        value={billingName}
                        onChange={(e) => setBillingName(e.target.value)}
                        placeholder="Enter Billing Name"
                        className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#753c8d] rounded-md px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none transition"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">Phone Number</label>
                      <input
                        type="text"
                        value={phoneNo}
                        maxLength={getPhoneMaxLength(phoneNo)}
                        onChange={(e) => setPhoneNo(formatPhoneInput(e.target.value))}
                        placeholder="+91xxxxxxxxxx or 10-digit phone"
                        className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#753c8d] rounded-md px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none transition"
                      />
                    </div>
                  </div>

                  {/* Collapsible Address & GSTIN Details (only for non-selected parties) */}
                  {!selectedPartyObj && (
                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={() => setShowDetailedAddresses((prev) => !prev)}
                        className="flex items-center gap-1.5 text-[11px] font-bold text-[#753c8d] hover:text-[#5e2d73] transition cursor-pointer"
                      >
                        {showDetailedAddresses ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        <span>{showDetailedAddresses ? 'Hide Address & GSTIN Details' : '+ Add Address & GSTIN Details'}</span>
                      </button>
                    </div>
                  )}

                  {/* Address & GSTIN Form Inputs */}
                  {showDetailedAddresses && (
                    <div className="space-y-2.5 p-3 bg-slate-50 rounded-lg border border-slate-200 animate-in fade-in duration-100">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1">Party GSTIN</label>
                          <input
                            type="text"
                            value={gstin}
                            maxLength={GSTIN_MAX_LENGTH}
                            onChange={(e) => setGstin(formatGstinInput(e.target.value))}
                            placeholder="15-character GSTIN (e.g. 29ABCDE1234F1Z5)"
                            className={`w-full bg-white border focus:border-[#753c8d] rounded px-2.5 py-1 text-xs font-mono font-bold uppercase outline-none ${
                              gstin && !isValidGstin(gstin) ? 'border-amber-400 text-slate-900 bg-amber-50/20' : 'border-slate-300 text-slate-800'
                            }`}
                          />
                          {gstin && !isValidGstin(gstin) && (
                            <span className="text-[9px] text-amber-600 mt-0.5 block">
                              {gstin.length < GSTIN_MAX_LENGTH
                                ? `GSTIN must be 15 characters (${gstin.length}/${GSTIN_MAX_LENGTH})`
                                : 'Invalid GSTIN pattern (e.g. 29AABCU9603R1ZM)'}
                            </span>
                          )}
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1">Party Email</label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="customer@example.com"
                            className="w-full bg-white border border-slate-300 focus:border-[#753c8d] rounded px-2.5 py-1 text-xs font-medium text-slate-800 outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1">Billing Address</label>
                          <textarea
                            rows={2}
                            value={billingAddress}
                            onChange={(e) => setBillingAddress(e.target.value)}
                            placeholder="Building, street, area, pincode..."
                            className="w-full bg-white border border-slate-300 focus:border-[#753c8d] rounded p-2 text-xs font-medium text-slate-800 outline-none resize-none"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[10px] font-bold text-slate-500">Shipping Address</label>
                            <button
                              type="button"
                              onClick={() => setShippingAddress(billingAddress)}
                              className="text-[10px] text-purple-700 hover:underline cursor-pointer"
                            >
                              Same as billing
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            value={shippingAddress}
                            onChange={(e) => setShippingAddress(e.target.value)}
                            placeholder="Delivery destination address..."
                            className="w-full bg-white border border-slate-300 focus:border-[#753c8d] rounded p-2 text-xs font-medium text-slate-800 outline-none resize-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Box: Order Meta Details (Col 5) */}
            <div className="lg:col-span-5 space-y-3">
              <label className="text-xs font-black text-slate-700 uppercase tracking-wider block">
                Order Details
              </label>

              <div className="grid grid-cols-2 gap-3">
                {/* Order No */}
                <div>
                  <label className="flex items-center text-[11px] font-bold text-slate-500 mb-1">
                    Order No
                    <DocumentNumberHint auto={numberIsAuto} />
                  </label>
                  <div className="relative">
                    <span className="absolute left-2.5 top-2 text-xs font-bold text-purple-700">{orderPrefix}</span>
                    <input
                      type="text"
                      aria-label="Sale Order Number"
                      value={orderNo}
                      onChange={(e) => setOrderNo(e.target.value)}
                      style={{ paddingLeft: `${0.9 + Math.max(orderPrefix.length, 1) * 0.42}rem` }}
                      className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#753c8d] rounded-md pr-3 py-1.5 text-xs font-bold text-slate-900 outline-none transition"
                    />
                  </div>
                </div>

                {/* State of Supply */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">State of Supply</label>
                  <div className="relative">
                    <select
                      value={stateOfSupply}
                      onChange={(e) => setStateOfSupply(e.target.value)}
                      className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#753c8d] rounded-md px-3 py-1.5 pr-7 text-xs font-bold text-slate-800 outline-none appearance-none cursor-pointer transition"
                    >
                      <option value="Select">Select State</option>
                      {availableStates.map((st) => {
                        const code = st.code || '';
                        const name = st.name || st;
                        const label = code ? `${code} - ${name}` : name;
                        return (
                          <option key={code || name} value={name}>
                            {label}
                          </option>
                        );
                      })}
                      {stateOfSupply && stateOfSupply !== 'Select' && !availableStates.some((s) => s.name === stateOfSupply || s.code === stateOfSupply) && (
                        <option value={stateOfSupply}>{stateOfSupply}</option>
                      )}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                  </div>
                </div>

                {/* Order Date */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Order Date</label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
                    <input
                      type="date"
                      value={toIsoDateString(invoiceDate)}
                      onChange={(e) => setInvoiceDate(e.target.value)}
                      className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#753c8d] rounded-md pl-8 pr-2 py-1.5 text-xs font-bold text-slate-800 outline-none transition"
                    />
                  </div>
                </div>

                {/* Due Date */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Due Date</label>
                  <div className="relative">
                    <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
                    <input
                      type="date"
                      value={toIsoDateString(dueDate)}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#753c8d] rounded-md pl-8 pr-2 py-1.5 text-xs font-bold text-slate-800 outline-none transition"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. ITEMS / PRODUCTS TABLE */}
        <TransactionGrid
          rows={rows}
          setRows={setRows}
          priceTaxType={priceTaxType}
          handlePriceTaxTypeChange={handlePriceTaxTypeChange}
          handleRowChange={handleRowChange}
          handleSelectItem={handleSelectItem}
          totalCountSum={totalCountSum}
          totalQtySum={totalQuantity}
          totalDiscountSum={totalDiscount}
          totalTaxSum={totalTax}
          subtotalSum={rowsSubtotal}
          godown={selectedGodown || "Main Godown"}
        />

        {/* 4. BOTTOM SECTION: NOTES, TERMS & TOTAL CALCULATIONS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pb-14">
          {/* Left Side: Terms, Notes, Attachments (Col 7) */}
          <div className="lg:col-span-7 space-y-3">
            {/* Terms and Conditions Toggle */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Terms and Conditions</span>
                <button
                  type="button"
                  onClick={() => setShowTermsInput(!showTermsInput)}
                  className="text-xs font-bold text-[#753c8d] hover:underline cursor-pointer"
                >
                  {showTermsInput ? 'Hide Terms' : '+ Add Terms'}
                </button>
              </div>
              {showTermsInput && (
                <textarea
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  placeholder="Enter terms and conditions (e.g. 50% advance required, goods delivered within 7 days)..."
                  className="w-full bg-slate-50 focus:bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 outline-none focus:border-[#753c8d] h-20 transition resize-none"
                />
              )}
            </div>

            {/* Description / Notes Toggle */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Description / Order Notes</span>
                <button
                  type="button"
                  onClick={() => setShowDescInput(!showDescInput)}
                  className="text-xs font-bold text-[#753c8d] hover:underline cursor-pointer"
                >
                  {showDescInput ? 'Hide Notes' : '+ Add Description'}
                </button>
              </div>
              {showDescInput && (
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Add any internal order remarks or instructions..."
                  className="w-full bg-slate-50 focus:bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 outline-none focus:border-[#753c8d] h-18 transition resize-none"
                />
              )}
            </div>

            {/* Attachments */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs flex items-center gap-3">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleImageUpload}
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 transition cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-slate-500" />
                <span>Attach Images ({attachedImages.length})</span>
              </button>

              <input
                ref={docInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleDocUpload}
              />
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                <span>Attach Documents ({attachedDocs.length})</span>
              </button>
            </div>
          </div>

          {/* Right Side: Totals, Advance, Balance (Col 5) */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3">
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider pb-1 border-b border-slate-100">
              Payment &amp; Totals
            </h4>

            {/* Row 1: Overall Discount */}
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Discount on Order</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  placeholder="%"
                  value={billDiscountPercent}
                  onChange={(e) => {
                    const pct = e.target.value;
                    setBillDiscountPercent(pct);
                    const numPct = parseFloat(pct) || 0;
                    setBillDiscountAmount(numPct && rowsSubtotal > 0 ? ((rowsSubtotal * numPct) / 100).toFixed(2) : '');
                  }}
                  className="w-14 bg-slate-50 border border-slate-300 rounded px-2 py-1 text-right text-xs outline-none focus:border-[#753c8d]"
                />
                <span className="text-slate-400 font-bold">-</span>
                <input
                  type="number"
                  placeholder="₹"
                  value={billDiscountAmount}
                  onChange={(e) => {
                    const amt = e.target.value;
                    setBillDiscountAmount(amt);
                    const numAmt = parseFloat(amt) || 0;
                    setBillDiscountPercent(numAmt && rowsSubtotal > 0 ? ((numAmt / rowsSubtotal) * 100).toFixed(2) : '');
                  }}
                  className="w-18 bg-slate-50 border border-slate-300 rounded px-2 py-1 text-right text-xs outline-none focus:border-[#753c8d]"
                />
              </div>
            </div>

            {/* Row 2: Tax Type */}
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Tax Type</span>
              <div className="flex items-center gap-2">
                <select
                  value={taxType}
                  onChange={(e) => setTaxType(e.target.value)}
                  className="bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs font-semibold text-slate-800 outline-none cursor-pointer"
                >
                  <option value="None">None (0%)</option>
                  {activeGstRates.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}
                    </option>
                  ))}
                </select>
                <span className="w-16 text-right font-bold text-slate-800">
                  ₹ {overallTaxAmount.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Row 3: Round Off */}
            <div className="flex items-center justify-between text-xs pt-1">
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={roundOff}
                  onChange={(e) => setRoundOff(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#753c8d] rounded cursor-pointer"
                />
                <span>Round Off</span>
              </label>
              <span className="text-slate-500 font-mono text-[11px]">{roundOffDiff}</span>
            </div>

            {/* Row 4: Total Order Amount (Big Box) */}
            <div className="bg-purple-50/70 border border-purple-200 rounded-lg p-3 flex items-center justify-between mt-2">
              <span className="text-sm font-black text-slate-900">Total Amount</span>
              <span className="text-lg font-black text-[#753c8d]">
                ₹ {finalTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            {/* Row 5: Advance Paid Input */}
            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
              <div>
                <span className="font-bold text-slate-800">Advance Received</span>
                <p className="text-[10px] text-slate-400">Advance deposit for this order</p>
              </div>
              <div className="relative">
                <span className="absolute left-2.5 top-1.5 text-xs font-bold text-slate-400">₹</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-32 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#753c8d] rounded-md pl-6 pr-2.5 py-1.5 text-right font-bold text-emerald-700 text-xs outline-none transition"
                />
              </div>
            </div>

            {/* Row 6: Balance Due */}
            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
              <span className="font-bold text-slate-800">Balance Due</span>
              <span className="text-sm font-black text-amber-700">
                ₹ {balanceVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 5. STICKY BOTTOM ACTION BAR */}
      <div className="h-14 bg-white border-t border-slate-200 px-6 flex items-center justify-between shrink-0 shadow-lg z-20">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
          <span>Order Total:</span>
          <span className="text-base font-black text-[#753c8d]">
            ₹ {finalTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-slate-500">Advance: <strong className="text-emerald-700">₹ {advanceVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>
          <span className="text-slate-300">|</span>
          <span className="text-slate-500">Balance: <strong className="text-amber-700">₹ {balanceVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() => handleSave(true)}
            className="px-4 py-2 rounded-md bg-purple-50 hover:bg-purple-100 text-[#753c8d] font-bold text-xs border border-purple-200 transition cursor-pointer"
          >
            Save &amp; New
          </button>

          <button
            type="button"
            onClick={() => {
              handleSave(false, true);
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>Save &amp; Print</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave(false)}
            disabled={isSaving}
            className={`font-black text-xs px-8 py-2 rounded-md shadow-md transition ${
              isSaving
                ? 'bg-slate-400 text-white cursor-not-allowed opacity-75'
                : 'bg-[#753c8d] hover:bg-[#632d78] text-white active:scale-95 cursor-pointer'
            }`}
          >
            {isSaving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      {/* QUICK CALCULATOR MODAL */}
      {showCalculator && (
        <QuickCalculatorModal onClose={() => setShowCalculator(false)} />
      )}

      {/* ADD / EDIT PARTY MODAL */}
      {partyPopup}
      <PartyModalDialog
        isOpen={showAddPartyModal}
        mode="add"
        formData={addPartyForm}
        setFormData={setAddPartyForm}
        onClose={() => setShowAddPartyModal(false)}
        onSave={handleSaveNewParty}
      />
    </div>
  );
}

export default withDraftScope(CreateSaleOrderFull, { key: 'saleOrder', clearDraft: () => salesStorage.clearSaleOrderDraftTabs() });
