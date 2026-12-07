import {
  Calculator,
  Calendar,
  Camera,
  ChevronDown,
  Clock,
  FileText,
  Forward,
  Image as ImageIcon,
  Plus,
  Printer,
  Settings,
  X
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { getCatalogItemsForGodown } from '../../../data/catalogItems';
import { useActiveGstRates, getTaxRateNumber, INDIAN_STATES } from '../../../data/taxRates';
import useDocumentNumberPreview from '../../../hooks/useDocumentNumberPreview';
import useGodowns from '../../../hooks/useGodowns';
import {
  formatToDisplayTime,
  getCurrentLocalDateString,
  getCurrentLocalDisplayTimeString
} from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import partiesStorage from '../../../utils/partiesStorage';
import withDraftScope, { useUnsavedTabs } from '../../common/withDraftScope';
import salesStorage, { describeSaveError, isMockDraftRow, sanitizeDraftRows } from '../../../utils/salesStorage';
import { isPartySelectionError, notifyPartyError, partyErrorMessage, requireParty } from '../../../utils/partyValidation';
import { ensureUniqueTabNumbers, getNextUniqueTabNumber } from '../../../utils/tabUtils';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import DocumentNumberHint from '../../common/DocumentNumberHint';
import { usePartySelectPopup } from '../../common/MasterSelectPopup';
import QuickCalculatorModal from '../../common/QuickCalculatorModal';
import { printDocument } from '../../../documents/documentService';
import TransactionGrid from '../../common/TransactionGrid';

// Helper to format/ensure standard ISO (YYYY-MM-DD) for date inputs
const toIsoDateString = (val) => {
  if (!val) return getCurrentLocalDateString();
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(val)) {
    const [d, m, y] = val.split('/');
    return `${y}-${m}-${d}`;
  }
  if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
    const [d, m, y] = val.split('-');
    return `${y}-${m}-${d}`;
  }
  return getCurrentLocalDateString();
};

// Helper to create empty row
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
  discOnMrp: '',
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

const createInitialChallanTab = (id, num = null, editData = null, existingTabs = []) => {
  let cleanRows = [];
  if (Array.isArray(editData?.rows) && editData.rows.length > 0) {
    cleanRows = sanitizeDraftRows(editData.rows.filter((r) => !isMockDraftRow(r)));
  } else if (Array.isArray(editData?.items) && editData.items.length > 0) {
    cleanRows = sanitizeDraftRows(editData.items.filter((r) => !isMockDraftRow(r)));
  }

  if (cleanRows.length === 0) {
    cleanRows = [
      createEmptyRow(1, 'Without Tax'),
      createEmptyRow(2, 'Without Tax')
    ];
  }

  const nextRawNum = num != null
    ? String(num)
    : (editData?.challanNo
        ? String(editData.challanNo).replace(/^DC-0*/i, '').trim()
        : String(salesStorage.getNextDeliveryChallanRawNumber ? salesStorage.getNextDeliveryChallanRawNumber(0, existingTabs) : '1'));

  const challanNumStr = editData?.challanNo
    ? String(editData.challanNo).replace(/^DC-0*/i, '').trim()
    : String(nextRawNum);

  const tabName = editData ? (editData.challanNo ? `Edit ${editData.challanNo}` : `Delivery Challan #${challanNumStr}`) : `Delivery Challan #${challanNumStr}`;
  const docNo = editData?.challanNo || (salesStorage.getNextDeliveryChallanNumber ? salesStorage.getNextDeliveryChallanNumber(0, existingTabs) : `DC-${String(challanNumStr).padStart(4, '0')}`);

  return {
    id,
    originalRecordId: editData?.id || null,
    name: tabName,
    partyName: editData?.partyName || editData?.party || '',
    partyId: editData?.partyId || null,
    billingName: editData?.billingName || editData?.partyName || editData?.party || '',
    phoneNo: editData?.phoneNo || editData?.phone || '',
    challanNo: docNo,
    challanDocNo: docNo,
    challanPrefix: (String(docNo).match(/^(.*?)\d+$/) || [null, 'DC-'])[1],
    autoNumber: !editData?.id,
    isTimeManual: Boolean(editData?.time),
    invoiceDate: editData?.date || getCurrentLocalDateString(),
    challanTime: editData?.time ? formatToDisplayTime(editData.time) : getCurrentLocalDisplayTimeString(),
    dueDate: editData?.dueDate || editData?.date || getCurrentLocalDateString(),
    vehicleNo: editData?.vehicleNo || '',
    stateOfSupply: editData?.stateOfSupply || 'Select',
    selectedGodown: editData?.godown || 'Main Godown',
    priceTaxType: editData?.priceTaxType || 'Without Tax',
    showTermsInput: Boolean(editData?.terms),
    terms: editData?.terms || '',
    showDescInput: Boolean(editData?.description),
    description: editData?.description || '',
    attachedImages: editData?.attachedImages || [],
    attachedDocs: editData?.attachedDocs || [],
    rows: cleanRows,
    billDiscountPercent: editData?.billDiscountPercent || '',
    billDiscountAmount: editData?.billDiscountAmount || '',
    taxType: editData?.taxType || 'None',
    roundOff: editData?.roundOff ?? true,
  };
};

function CreateDeliveryChallanFull({ onClose, onSave, editData = null }) {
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

  // Tabs state with independent data isolation and draft persistence
  const [tabs, setTabs] = useState(() => {
    if (editData) return [createInitialChallanTab(1, null, editData, 0)];
    const saved = ensureUniqueTabNumbers(salesStorage.getDeliveryChallanDraftTabs(), 'Delivery Challan #');
    if (saved && Array.isArray(saved) && saved.length > 0) {
      const existingChallans = salesStorage.getDeliveryChallans() || [];
      const existingChallanNos = new Set();
      existingChallans.forEach((c) => {
        if (c.challanNo) existingChallanNos.add(String(c.challanNo).trim().toLowerCase());
        const raw = String(c.challanNo || '').replace(/^DC-0*/i, '').trim();
        if (raw) existingChallanNos.add(raw);
      });

      return saved.map((t, idx) => {
        const nextRaw = String(salesStorage.getNextDeliveryChallanRawNumber ? salesStorage.getNextDeliveryChallanRawNumber(idx) : (idx + 1));
        const nextDoc = salesStorage.getNextDeliveryChallanNumber ? salesStorage.getNextDeliveryChallanNumber(idx) : `DC-${String(nextRaw).padStart(4, '0')}`;
        const currentRaw = String(t.challanNo || '').trim();
        const currentDoc = String(t.challanDocNo || `DC-${currentRaw}`).trim().toLowerCase();

        const isConflict = !t.originalRecordId && (existingChallanNos.has(currentDoc) || existingChallanNos.has(currentRaw) || !currentRaw);
        const finalRaw = isConflict ? nextRaw : (currentRaw || nextRaw);
        const finalDoc = isConflict ? nextDoc : (t.challanDocNo || nextDoc);

        return {
          ...t,
          challanNo: finalRaw,
          challanDocNo: finalDoc,
          name: (!isConflict && t.name) ? t.name : `Delivery Challan #${finalRaw}`,
        };
      });
    }
    return [createInitialChallanTab(1, null, null, 0)];
  });
  const [activeTabId, setActiveTabId] = useState(1);
  const [showCalculator, setShowCalculator] = useState(false);
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [pendingNewItemRowId, setPendingNewItemRowId] = useState(null);
  const [pendingNewItemName, setPendingNewItemName] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useUnsavedTabs(tabs);
  useEffect(() => {
    if (!editData && tabs && tabs.length > 0) {
      salesStorage.saveDeliveryChallanDraftTabs(tabs);
    }
  }, [tabs, editData]);

  // Active tab object
  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0] || createInitialChallanTab(1, '1', editData);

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
    partyName = '',
    billingName = '',
    phoneNo = '',
    challanNo = '1',
    invoiceDate = getCurrentLocalDateString(),
    challanTime = '06:41 PM',
    dueDate = getCurrentLocalDateString(),
    stateOfSupply = 'Select',
    selectedGodown = 'Main Godown',
    priceTaxType = 'Without Tax',
    showTermsInput = false,
    terms = '',
    showDescInput = false,
    description = '',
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
  const setChallanNo = (val) => updateCurrentTab((t) => ({ challanNo: val, autoNumber: false, name: t.originalRecordId ? `Edit ${val}` : `Delivery Challan #${val}` }));
  const setInvoiceDate = (val) => updateCurrentTab({ invoiceDate: val });
  const setChallanTime = (val) => updateCurrentTab({ challanTime: val });
  const setDueDate = (val) => updateCurrentTab({ dueDate: val });
  const setStateOfSupply = (val) => updateCurrentTab({ stateOfSupply: val });
  const { godowns } = useGodowns();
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
      return r;
    });
    updateCurrentTab({ selectedGodown: val, rows: updatedRows });
  };
  const setPriceTaxType = (val) => updateCurrentTab({ priceTaxType: val });
  const setShowTermsInput = (val) => updateCurrentTab((t) => ({ showTermsInput: typeof val === 'function' ? val(t.showTermsInput) : val }));
  const setTerms = (val) => updateCurrentTab({ terms: val });
  const setShowDescInput = (val) => updateCurrentTab((t) => ({ showDescInput: typeof val === 'function' ? val(t.showDescInput) : val }));
  const setDescription = (val) => updateCurrentTab({ description: val });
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

  // Column Customization Dropdown State
  const [showColumnDropdown, setShowColumnDropdown] = useState(false);
  const [columnDropdownRect, setColumnDropdownRect] = useState(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const columnDropdownRef = useRef(null);
  const [visibleColumns, setVisibleColumns] = useState({
    itemCategory: true,
    itemCode: true,
    hsnSac: true,
    description: true,
    discount: true,
    discOnMrp: true,
  });

  // Auto-close column dropdown on outside click
  useEffect(() => {
    if (!showColumnDropdown) return;
    const handleOutsideClick = (e) => {
      if (columnDropdownRef.current && !columnDropdownRef.current.contains(e.target)) {
        setShowColumnDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showColumnDropdown]);

  // Live ticking time for active tab if user hasn't manually customized time
  useEffect(() => {
    const timer = setInterval(() => {
      const nowTime = getCurrentLocalDisplayTimeString();
      setTabs((prevTabs) =>
        prevTabs.map((t) => {
          if (!t.isTimeManual) {
            return { ...t, challanTime: nowTime };
          }
          return t;
        })
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const getChallanPreviewNo = (val) => {
    if (!val || String(val).trim() === '') {
      return salesStorage.getNextDeliveryChallanNumber ? salesStorage.getNextDeliveryChallanNumber() : 'DC-0001';
    }
    const str = String(val).trim();
    if (/^DC-/i.test(str)) {
      const match = str.match(/^DC-?0*(\d+)$/i);
      return match ? `DC-${match[1].padStart(4, '0')}` : str.toUpperCase();
    }
    if (/^\d+$/.test(str)) {
      return `DC-${str.padStart(4, '0')}`;
    }
    return str;
  };

  const previewChallanNo = getChallanPreviewNo(challanNo);

  // New challans show the server's next number (firm prefix and padding) until the user types their own.
  const numberIsAuto = !currentTab.originalRecordId && currentTab.autoNumber !== false;
  useDocumentNumberPreview({
    docType: 'DELIVERY_CHALLAN',
    enabled: numberIsAuto,
    offset: Math.max(0, tabs.filter((t) => !t.originalRecordId).findIndex((t) => t.id === currentTab.id)),
    tabKey: currentTab.id,
    onPreview: (next) => {
      if (next === currentTab.challanNo) return;
      const m = String(next).match(/^(.*?)\d+$/);
      updateCurrentTab({ challanNo: next, challanDocNo: next, challanPrefix: m ? m[1] : '', name: `Delivery Challan #${next}` });
    },
  });

  /** Number to save: as typed, or with the firm's prefix and padding when only digits were typed. */
  const resolveChallanNo = () => {
    const raw = String(challanNo || '').trim();
    if (!raw) return previewChallanNo;
    if (/^\d+$/.test(raw)) return `${currentTab.challanPrefix ?? 'DC-'}${raw.padStart(4, '0')}`;
    return raw;
  };

  const imageInputRef = useRef(null);
  const docInputRef = useRef(null);

  // Dynamic parties from centralized storage
  const [partiesList, setPartiesList] = useState(() => partiesStorage.getParties());

  useEffect(() => {
    partiesStorage.syncFromBackend().then((fresh) => {
      if (fresh && fresh.length > 0) setPartiesList(fresh);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const handlePartiesUpdate = () => {
      setPartiesList(partiesStorage.getParties());
    };
    window.addEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
    return () => window.removeEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
  }, []);

  // Tab management
  const handleAddTab = () => {
    const newId = Date.now();
    const nextRawNum = salesStorage.getNextDeliveryChallanRawNumber ? salesStorage.getNextDeliveryChallanRawNumber(0, tabs) : String(tabs.length + 1);
    const nextDocNo = salesStorage.getNextDeliveryChallanNumber ? salesStorage.getNextDeliveryChallanNumber(0, tabs) : `DC-${String(nextRawNum).padStart(4, '0')}`;
    const newTab = {
      ...createInitialChallanTab(newId, String(nextRawNum), null, tabs),
      challanNo: nextDocNo,
      challanDocNo: nextDocNo,
      name: `Delivery Challan #${nextRawNum}`,
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newId);
  };

  const handleCloseTab = (tabId, e) => {
    if (e) e.stopPropagation();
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

  // Active item dropdown state for floating portal (prevents clipping by table overflow)
  const [activeItemDropdown, setActiveItemDropdown] = useState(null); // { rowId, rect }
  const itemInputRefs = useRef({});

  // Auto-close item dropdown or update position on scroll/click outside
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

  // Helper to calculate row subtotal, tax, discount based on priceTaxType
  const calculateRowValues = (row, taxMode = priceTaxType, editingField = null) => {
    const q = parseFloat(row.qty) || 0;
    const p = parseFloat(row.pricePerUnit) || 0;
    const gross = q * p;

    let discAmt = 0;
    if (editingField === 'discountAmount') {
      discAmt = parseFloat(row.discountAmount) || 0;
    } else if (editingField === 'discountPercent') {
      discAmt = gross > 0 ? (gross * (parseFloat(row.discountPercent) || 0)) / 100 : 0;
    } else if (row.discountAmount) {
      discAmt = parseFloat(row.discountAmount) || 0;
    } else if (row.discountPercent) {
      discAmt = gross > 0 ? (gross * (parseFloat(row.discountPercent) || 0)) / 100 : 0;
    }

    let taxRate = 0;
    if (row.taxPercent && row.taxPercent !== 'Select') {
      taxRate = getTaxRateNumber(row.taxPercent);
    }

    let taxable, taxAmt, totalAmt;

    if (taxMode === 'With Tax') {
      const discountedGross = Math.max(0, gross - discAmt);
      taxable = taxRate > 0 ? (discountedGross * 100) / (100 + taxRate) : discountedGross;
      taxAmt = discountedGross - taxable;
      totalAmt = discountedGross.toFixed(2);
    } else {
      taxable = Math.max(0, gross - discAmt);
      taxAmt = taxRate > 0 ? (taxable * taxRate) / 100 : 0;
      totalAmt = (taxable + taxAmt).toFixed(2);
    }

    const res = {
      taxAmount: editingField === 'taxAmount' ? row.taxAmount : (taxAmt > 0 ? taxAmt.toFixed(2) : ''),
      amount: gross > 0 ? totalAmt : (row.amount || '')
    };

    if (editingField !== 'discountAmount' && editingField !== 'discountPercent') {
      if (row.discountPercent && gross > 0) {
        res.discountAmount = ((gross * (parseFloat(row.discountPercent) || 0)) / 100).toFixed(2);
      } else if (row.discountAmount) {
        res.discountAmount = row.discountAmount;
      }
    }

    return res;
  };

  // Handle Price Tax Type Switch ('Without Tax' | 'With Tax')
  const handlePriceTaxTypeChange = (newType) => {
    setPriceTaxType(newType);
    setRows((prev) =>
      prev.map((row) => {
        const updated = { ...row, priceWithoutTax: newType === 'Without Tax' };
        if (row.qty || row.pricePerUnit) {
          const calc = calculateRowValues(updated, newType);
          return { ...updated, ...calc };
        }
        return updated;
      })
    );
  };

  // Item Row handlers
  const handleAddRow = () => {
    const nextId = Math.max(...rows.map((r) => Number(r.id) || 0), 0) + 1;
    setRows([
      ...rows,
      createEmptyRow(nextId, priceTaxType)
    ]);
  };

  const handleRemoveRow = (id) => {
    if (rows.length === 1) {
      setRows([createEmptyRow(1, priceTaxType)]);
      return;
    }
    setRows(rows.filter(r => r.id !== id));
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
        if (other.id === r.id) {
          foundCurrent = true;
        } else if (!foundCurrent) {
          priorQty += q;
        }
      }
    }

    return baseStock - priorQty - currentRowQty;
  };

  const handleSelectItem = (rowId, itm) => {
    setActiveItemDropdown(null);
    setRows((prev) => {
      const updatedList = prev.map((r) => {
        if (r.id !== rowId) return r;
        const currentGodown = (r.godown || selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
        const availableStock = itm.stockInGodown !== undefined
          ? itm.stockInGodown
          : (itm.stock !== undefined ? itm.stock : null);

        let qty = parseFloat(r.qty) || 1;
        let freeQty = parseFloat(r.freeQty) || 0;

        const discPct = parseFloat(r.discountPercent) || 0;
        const taxRateStr = itm.taxPercent ? `GST@${itm.taxPercent}%` : 'Select';

        const cat = itm.category || itm.itemCategory || r.category || 'General';
        const hsnVal = itm.hsnSac || itm.sac || itm.hsn || r.hsnSac || r.hsn || '';
        const discOnMrpVal = String(itm.discOnMrp ?? itm.discMrpSale ?? itm.discOnMrpSale ?? r.discOnMrp ?? '');
        const countVal = (itm.count !== undefined && itm.count !== null && String(itm.count) !== '0') ? String(itm.count) : (r.count || '');
        const mrpVal = itm.mrp !== undefined && itm.mrp !== null && String(itm.mrp) !== '' ? String(itm.mrp) : (r.mrp || '');
        const isItemService = Boolean(itm.isService || itm.type === 'Service');

        const baseRow = {
          ...r,
          availableStock: isItemService ? null : availableStock,
          item: itm.name,
          category: cat,
          itemCategory: cat,
          itemCode: itm.code || itm.itemCode || r.itemCode || '',
          description: itm.description || itm.name || r.description || '',
          hsn: hsnVal,
          hsnSac: hsnVal,
          serialNo: itm.serialNo || '',
          count: countVal,
          batchNo: itm.batchNo || '',
          modelNo: itm.modelNo || '',
          expDate: itm.expDate || '',
          mfgDate: itm.mfgDate || '',
          mrp: mrpVal,
          discOnMrp: discOnMrpVal,
          size: itm.size || '',
          qty: String(qty),
          freeQty: String(freeQty),
          unit: itm.unit || 'NOS',
          pricePerUnit: String(itm.salePrice ?? itm.salesPrice ?? itm.price ?? '0'),
          priceWithoutTax: priceTaxType === 'Without Tax',
          discountPercent: discPct ? String(discPct) : (r.discountPercent || ''),
          taxPercent: taxRateStr,
          isService: isItemService,
        };

        const calc = calculateRowValues(baseRow, priceTaxType);
        return {
          ...baseRow,
          ...calc,
        };
      });

      const currentIndex = updatedList.findIndex((r) => r.id === rowId);
      const isLastRow = currentIndex === updatedList.length - 1;
      const nextRow = !isLastRow ? updatedList[currentIndex + 1] : null;

      if (isLastRow || (nextRow && (nextRow.item || '').trim() !== '')) {
        const nextId = Math.max(...updatedList.map((r) => Number(r.id) || 0), 0) + 1;
        updatedList.push(createEmptyRow(nextId, priceTaxType));
      }

      return updatedList;
    });
  };

  const handleRowChange = (id, field, value) => {
    setRows(
      rows.map(row => {
        if (String(row.id) === String(id)) {
          let sanitizedValue = value;
          if (field === 'qty' || field === 'freeQty') {
            if (sanitizedValue !== '') {
              const num = parseFloat(sanitizedValue);
              if (!isNaN(num) && num < 0) {
                sanitizedValue = '0';
              }
            }
          }

          const updated = { ...row, [field]: sanitizedValue };
          const q = parseFloat(field === 'qty' ? sanitizedValue : updated.qty) || 0;
          const p = parseFloat(field === 'pricePerUnit' ? sanitizedValue : updated.pricePerUnit) || 0;
          const gross = q * p;

          if (field === 'discountPercent') {
            const d = parseFloat(value);
            if (!isNaN(d) && d > 0 && gross > 0) {
              updated.discountAmount = ((gross * d) / 100).toFixed(2);
            } else if (value === '' || d === 0) {
              updated.discountAmount = '';
            }
          } else if (field === 'discountAmount') {
            const discAmt = parseFloat(value);
            if (!isNaN(discAmt) && discAmt > 0 && gross > 0) {
              updated.discountPercent = ((discAmt / gross) * 100).toFixed(2);
            } else if (value === '' || discAmt === 0) {
              updated.discountPercent = '';
            }
          }
          if (['qty', 'pricePerUnit', 'discountPercent', 'discountAmount', 'taxPercent', 'taxAmount'].includes(field)) {
            const calc = calculateRowValues(updated, priceTaxType, field);
            return { ...updated, ...calc };
          }
          return updated;
        }
        return row;
      })
    );
  };

  // Total summary calculations
  const totalCountSum = rows.reduce((acc, r) => {
    const c = parseFloat(r.count);
    const effectiveCount = (!isNaN(c) && c > 0) ? c : 1;
    const q = parseFloat(r.qty) || 0;
    return acc + (q > 0 ? (effectiveCount * q) : ((!isNaN(c) && c > 0) ? c : 0));
  }, 0);
  const totalQtySum = rows.reduce((acc, r) => acc + (parseFloat(r.qty) || 0), 0);
  const totalFreeQtySum = rows.reduce((acc, r) => acc + (parseFloat(r.freeQty) || 0), 0);
  const totalDiscountSum = rows.reduce((acc, r) => acc + (parseFloat(r.discountAmount) || 0), 0);
  const totalTaxSum = rows.reduce((acc, r) => acc + (parseFloat(r.taxAmount) || 0), 0);
  const subTotal = rows.reduce((acc, r) => acc + (parseFloat(r.amount) || 0), 0);

  const billTaxRate = getTaxRateNumber(taxType);
  const afterDiscount = Math.max(0, subTotal - (parseFloat(billDiscountAmount) || 0));
  const billTaxAmount = billTaxRate > 0 ? (afterDiscount * billTaxRate) / 100 : 0;
  const grandTotal = Math.round((afterDiscount + billTaxAmount) * 100) / 100;

  const finalTotal = () => {
    return roundOff ? Math.round(grandTotal).toFixed(2) : grandTotal.toFixed(2);
  };
  const rawRoundOff = roundOff ? (Math.round(grandTotal) - grandTotal) : 0;
  const roundOffDiff = (Math.abs(rawRoundOff) < 0.0001 ? 0 : rawRoundOff).toFixed(2);

  const applyParty = (name, selected) => {
    updateCurrentTab({
      partyName: name,
      // Only a party picked from the list carries an id; free text is resolved (or rejected) on save.
      partyId: selected?.id || null,
      billingName: name === 'Cash Sale' ? '' : name,
      ...(selected ? { phoneNo: selected.phone && selected.phone !== '-' ? selected.phone : '' } : {}),
      ...(selected?.state ? { stateOfSupply: selected.state } : {}),
    });
  };
  const handlePartySelect = (e) => {
    const val = e.target.value;
    applyParty(val, partiesList.find((p) => p.name === val));
  };
  const handleSelectPartyRecord = (p) => {
    if (p) applyParty(p.name, p);
  };

  // Share dropdown state
  const [showShareMenu, setShowShareMenu] = useState(false);
  const shareMenuRef = useRef(null);

  // Auto-close share menu on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target)) {
        setShowShareMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleShare = async () => {
    setShowShareMenu(false);
    const summaryText = `Delivery Challan #${challanNo || '1'}\nParty: ${partyName || 'Cash Sale'}\nDate: ${invoiceDate}\nTotal: ₹${finalTotal()}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Delivery Challan #${challanNo || '1'}`,
          text: summaryText,
          url: window.location.href,
        });
      } catch {
        // user cancelled
      }
    } else {
      try {
        await navigator.clipboard.writeText(summaryText);
        alert(`Delivery Challan details copied to clipboard!\n\n${summaryText}`);
      } catch {
        alert(summaryText);
      }
    }
  };

  const handlePrint = () => {
    setShowShareMenu(false);
    const totVal = parseFloat(finalTotal()) || 0;
    const finalChallanNo = resolveChallanNo();
    const challanRecord = {
      id: currentTab.originalRecordId || editData?.id || Date.now(),
      originalRecordId: currentTab.originalRecordId || editData?.id || null,
      docNo: finalChallanNo,
      challanNo: finalChallanNo,
      partyId: currentTab.partyId || null,
      partyName,
      party: partyName,
      linesLoaded: true,
      date: invoiceDate,
      time: challanTime,
      dueDate,
      vehicleNo: currentTab.vehicleNo || '',
      stateOfSupply,
      priceTaxType,
      terms,
      description,
      rows: rows.filter((r) => (r.item || '').trim() !== ''),
      total: totVal,
    };
    printDocument(challanRecord, 'challan');
  };

  // A customer is mandatory and must be an existing party of this firm (no "Cash Sale" default).
  const checkChallanParty = () => requireParty({ partyId: currentTab.partyId, partyName, kind: 'customer' });

  const handleSaveAndNew = async () => {
    setShowShareMenu(false);
    const partyCheck = checkChallanParty();
    if (!partyCheck.ok) return;
    const totVal = parseFloat(finalTotal()) || 0;
    const finalChallanNo = resolveChallanNo();
    const challanRecord = {
      id: currentTab.originalRecordId || editData?.id || undefined,
      originalRecordId: currentTab.originalRecordId || editData?.id || null,
      isNewDocument: !(currentTab.originalRecordId || editData?.id),
      autoNumber: numberIsAuto,
      challanNo: finalChallanNo,
      refNo: finalChallanNo,
      docNo: finalChallanNo,
      partyName: partyCheck.partyName,
      party: partyCheck.partyName,
      partyId: partyCheck.partyId,
      billingName: billingName || partyCheck.partyName,
      phoneNo: phoneNo || '',
      date: invoiceDate,
      time: challanTime,
      dueDate,
      stateOfSupply,
      priceTaxType,
      terms,
      description,
      attachedImages,
      attachedDocs,
      total: totVal,
      totalAmount: totVal,
      vehicleNo: currentTab.vehicleNo || '',
      status: editData?.status || 'Delivered',
      rows: rows.filter((r) => (r.item || '').trim() !== '')
    };
    try {
      await salesStorage.saveDeliveryChallan(challanRecord);
    } catch (err) {
      if (isPartySelectionError(err)) {
        notifyPartyError(partyErrorMessage(err));
        return;
      }
      console.error('Failed to save delivery challan:', err);
      alert(`Delivery challan not saved.\n\n${describeSaveError(err)}`);
      return;
    }
    if (onSave) onSave(challanRecord);
    else if (onClose) onClose();

    // Reset fields for new challan
    const nextNum = salesStorage.getNextDeliveryChallanRawNumber ? salesStorage.getNextDeliveryChallanRawNumber(0) : String((parseInt(challanNo) || 1) + 1);
    const nextDocNo = salesStorage.getNextDeliveryChallanNumber ? salesStorage.getNextDeliveryChallanNumber(0) : `DC-${String(nextNum).padStart(4, '0')}`;
    updateCurrentTab({
      originalRecordId: null,
      autoNumber: true,
      name: `Delivery Challan #${nextNum}`,
      challanNo: nextDocNo,
      challanDocNo: nextDocNo,
      vehicleNo: '',
      partyName: '',
      billingName: '',
      phoneNo: '',
      billDiscountPercent: '',
      billDiscountAmount: '',
      taxType: 'None',
      priceTaxType: 'Without Tax',
      terms: '',
      showTermsInput: false,
      description: '',
      showDescInput: false,
      attachedImages: [],
      attachedDocs: [],
      rows: [createEmptyRow(1, 'Without Tax'), createEmptyRow(2, 'Without Tax')]
    });
    alert(`Delivery Challan #${challanRecord.challanNo} saved! Ready for #${nextNum}.`);
  };

  // Keyboard shortcut listener (Alt+R: Share, Alt+P: Print, Alt+N: Save & New)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.altKey && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        handleShare();
      } else if (e.altKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        handlePrint();
      } else if (e.altKey && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        handleSaveAndNew();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [challanNo, partyName, invoiceDate, rows, subTotal, taxType, billDiscountAmount]);

  const { openPartyPopup, partyPopup } = usePartySelectPopup({
    partyType: 'CUSTOMER',
    onSelect: handleSelectPartyRecord,
  });

  return (
    <div className="fixed inset-0 z-50 bg-slate-100 flex flex-col font-sans overflow-hidden select-none">
      {/* 1. TOP HEADER & TABS BAR */}
      <div className="bg-slate-200 border-b border-slate-300 px-3 pt-2 pb-0 flex items-center justify-between shrink-0">
        {/* Left Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-t-md text-xs font-semibold cursor-pointer border-t border-x transition-colors ${
                activeTabId === tab.id
                  ? 'bg-white border-slate-300 text-slate-800 shadow-2xs'
                  : 'bg-slate-300/70 border-transparent text-slate-600 hover:bg-slate-300'
              }`}
            >
              <span>{tab.name}</span>
              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => handleCloseTab(tab.id, e)}
                  className="hover:bg-slate-400/30 rounded p-0.5 text-slate-500 hover:text-slate-800"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={handleAddTab}
            className="w-6 h-6 rounded-full bg-[#753c8d] text-white flex items-center justify-center hover:bg-[#632d78] transition cursor-pointer mb-1 ml-1"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
          </button>
        </div>

        {/* Right Utility Bar */}
        <div className="flex items-center gap-4 text-xs pb-1">
          
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowCalculator((prev) => !prev)}
              className="p-1 hover:bg-slate-300/50 rounded text-slate-600 transition cursor-pointer"
              title="Calculator"
            >
              <Calculator className="w-4 h-4" />
            </button>
            <button type="button" className="p-1 hover:bg-slate-300/50 rounded text-slate-600">
              <Settings className="w-4 h-4" />
            </button>

            {/* Godown Selector */}
            <div className="relative">
              <select
                value={(selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim()}
                onChange={(e) => setSelectedGodown(e.target.value)}
                className="border border-slate-300 rounded bg-white px-2.5 py-1 pr-7 text-[11px] font-bold text-slate-700 appearance-none cursor-pointer outline-none hover:bg-slate-50 shadow-2xs"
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
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2 top-1.5 pointer-events-none" />
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1 hover:bg-rose-100 rounded text-slate-600 hover:text-rose-600 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. FORM BODY */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
        {/* Title */}
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-slate-800 tracking-tight">Delivery Challan</h1>
        </div>

        {/* Top Header Controls / Inputs */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-wrap items-start justify-between gap-4">
          {/* Left: Party Info */}
          <div className="flex items-center gap-3 flex-1 min-w-[360px]">
            <div className="relative flex-1">
              <label className="absolute -top-2.5 left-3 bg-white px-1 text-[11px] font-semibold text-blue-600 z-10">
                Party <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  list="delivery-challan-parties"
                  data-party-field="customer"
                  aria-required="true"
                  value={partyName}
                  onChange={handlePartySelect}
                  onDoubleClick={openPartyPopup}
                  placeholder="Select Party"
                  title="Double-click to search customers"
                  aria-label="Customer"
                  className="w-full border-2 border-blue-500 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none bg-white pr-8"
                />
                <datalist id="delivery-challan-parties">
                  {partiesList.map((p) => (
                    <option key={p.id || p.name} value={p.name}>
                      {p.phone && p.phone !== '-' ? p.phone : ''}
                    </option>
                  ))}
                </datalist>
                <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            </div>

            <div className="flex-1">
              <input
                type="text"
                placeholder="Billing Name(Optional)"
                value={billingName}
                onChange={(e) => setBillingName(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-700 outline-none focus:border-blue-500 bg-white"
              />
            </div>

            <div className="flex-1">
              <input
                type="text"
                inputMode="tel"
                placeholder="+91 Phone No. (or 10 digits)"
                value={phoneNo}
                maxLength={getPhoneMaxLength(phoneNo)}
                onChange={(e) => setPhoneNo(formatPhoneInput(e.target.value))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-700 outline-none focus:border-blue-500 bg-white"
              />
            </div>
          </div>

          {/* Right: Challan No, Invoice Date, Time, Due Date & State of supply */}
          <div className="flex flex-col items-end gap-2 text-xs font-medium text-slate-600">
            <div className="flex items-center gap-3">
              <span className="text-slate-500 inline-flex items-center">
                Challan No.
                <DocumentNumberHint auto={numberIsAuto} />
              </span>
              <input
                type="text"
                aria-label="Challan Number"
                value={challanNo}
                placeholder="DC-0001"
                onChange={(e) => setChallanNo(e.target.value)}
                className="w-28 border-b border-slate-300 text-right font-bold text-slate-800 outline-none focus:border-blue-500 bg-transparent py-0.5"
              />
            </div>

            <div className="flex items-center gap-3">
              <span className="text-slate-500">Invoice Date</span>
              <div className="relative">
                <input
                  type="date"
                  value={toIsoDateString(invoiceDate)}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-36 border border-slate-200 rounded px-2.5 py-1 text-xs outline-none focus:border-blue-500 bg-white text-right font-semibold text-slate-800 pr-7"
                />
                <Calendar className="w-3.5 h-3.5 text-blue-500 absolute right-2 top-1.5" />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Time</span>
                {/* {!currentTab.isTimeManual && (
                  <span
                    className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full uppercase tracking-wider"
                    title="Real-time live clock active"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    Live
                  </span>
                )} */}
              </div>
              <div className="relative flex items-center gap-1">
                <input
                  type="text"
                  value={challanTime}
                  onChange={(e) => updateCurrentTab({ challanTime: e.target.value, isTimeManual: true })}
                  className="w-28 border border-slate-200 rounded px-2 py-1 text-xs outline-none focus:border-blue-500 bg-white text-right font-medium pr-6"
                />
                <Clock className="w-3.5 h-3.5 text-slate-400 absolute right-1.5 top-1.5 pointer-events-none" />
                {/* {currentTab.isTimeManual && (
                  <button
                    type="button"
                    onClick={() => updateCurrentTab({ isTimeManual: false, challanTime: getCurrentLocalDisplayTimeString() })}
                    className="text-[9px] text-sky-600 hover:text-sky-800 underline ml-1 cursor-pointer font-medium"
                    title="Reset to Live Time"
                  >
                    Reset
                  </button>
                )} */}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-slate-500">Due Date</span>
              <div className="relative">
                <input
                  type="text"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-36 border border-slate-200 rounded px-2.5 py-1 text-xs outline-none focus:border-blue-500 bg-white text-right font-semibold text-slate-800 pr-7"
                />
                <Calendar className="w-3.5 h-3.5 text-blue-500 absolute right-2 top-1.5" />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <label htmlFor="challan-vehicle-no" className="text-slate-500">Vehicle / Transport No</label>
              <input
                id="challan-vehicle-no"
                type="text"
                maxLength={50}
                value={currentTab.vehicleNo || ''}
                onChange={(e) => updateCurrentTab({ vehicleNo: e.target.value })}
                className="w-36 border border-slate-200 rounded px-2.5 py-1 text-xs outline-none focus:border-blue-500 bg-white text-right font-medium text-slate-800"
              />
            </div>

            <div className="flex items-center gap-3">
              <span className="text-slate-500">State of supply</span>
              <select
                value={stateOfSupply}
                onChange={(e) => setStateOfSupply(e.target.value)}
                className="border border-slate-200 rounded px-2 py-1 text-xs outline-none focus:border-blue-500 bg-white text-slate-700 cursor-pointer font-medium"
              >
                <option value="Select">Select</option>
                {INDIAN_STATES.map((st) => {
                  const code = st.code || '';
                  const name = st.name || st;
                  const label = code ? `${code} - ${name}` : name;
                  return (
                    <option key={code || name} value={name}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        {/* 3. ITEMS TABLE GRID */}
        <TransactionGrid
          rows={rows}
          setRows={setRows}
          visibleColumns={visibleColumns}
          setVisibleColumns={setVisibleColumns}
          showColumnDropdown={showColumnDropdown}
          setShowColumnDropdown={setShowColumnDropdown}
          columnDropdownRef={columnDropdownRef}
          columnDropdownRect={columnDropdownRect}
          setColumnDropdownRect={setColumnDropdownRect}
          priceTaxType={priceTaxType}
          handlePriceTaxTypeChange={handlePriceTaxTypeChange}
          availableCategories={availableCategories}
          itemInputRefs={itemInputRefs}
          activeItemDropdown={activeItemDropdown}
          setActiveItemDropdown={setActiveItemDropdown}
          handleRowChange={handleRowChange}
          getRowAvailableStock={getRowAvailableStock}
          addRow={handleAddRow}
          removeRow={handleRemoveRow}
          handleSelectItem={handleSelectItem}
          totalCountSum={totalCountSum}
          totalQtySum={totalQtySum}
          totalFreeQtySum={totalFreeQtySum}
          totalDiscountSum={totalDiscountSum}
          totalTaxSum={totalTaxSum}
          subtotalSum={subTotal}
          godown={selectedGodown || "Main Godown"}
        />

        {/* 4. BOTTOM ACTION & SUMMARY PANEL */}
        <div className="flex flex-wrap items-start justify-between gap-6 pt-2">
          {/* Left Actions: Terms, Description, Image, Document */}
          <div className="flex-1 max-w-lg space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowTermsInput(!showTermsInput)}
                className={`flex items-center gap-2 border px-3 py-1.5 rounded-lg text-xs font-semibold transition shadow-2xs cursor-pointer ${
                  showTermsInput
                    ? 'border-blue-500 bg-blue-50/50 text-blue-700'
                    : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-600'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>ADD TERMS & CONDITIONS</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDescInput(!showDescInput)}
                className={`flex items-center gap-2 border px-3 py-1.5 rounded-lg text-xs font-semibold transition shadow-2xs cursor-pointer ${
                  showDescInput
                    ? 'border-blue-500 bg-blue-50/50 text-blue-700'
                    : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-600'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>ADD DESCRIPTION</span>
              </button>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold px-3 py-1.5 rounded-lg transition shadow-2xs cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-slate-400" />
                <span>ADD IMAGE</span>
              </button>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    const file = e.target.files[0];
                    setAttachedImages((prev) => [...prev, file.name]);
                  }
                }}
              />

              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold px-3 py-1.5 rounded-lg transition shadow-2xs cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                <span>ADD DOCUMENT</span>
              </button>
              <input
                ref={docInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    const file = e.target.files[0];
                    setAttachedDocs((prev) => [...prev, file.name]);
                  }
                }}
              />
            </div>

            {/* Attached Badges */}
            {(attachedImages.length > 0 || attachedDocs.length > 0) && (
              <div className="flex flex-wrap gap-2 pt-1">
                {attachedImages.map((img, i) => (
                  <span
                    key={`img-${i}`}
                    className="inline-flex items-center gap-1.5 bg-sky-50 text-sky-700 border border-sky-200 px-2.5 py-1 rounded text-[11px] font-semibold"
                  >
                    <Camera className="w-3 h-3 text-sky-500" />
                    <span className="truncate max-w-[140px]">{img}</span>
                    <button
                      type="button"
                      onClick={() => setAttachedImages((prev) => prev.filter((_, idx) => idx !== i))}
                      className="hover:text-rose-600 cursor-pointer ml-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                {attachedDocs.map((doc, i) => (
                  <span
                    key={`doc-${i}`}
                    className="inline-flex items-center gap-1.5 bg-purple-50 text-purple-700 border border-purple-200 px-2.5 py-1 rounded text-[11px] font-semibold"
                  >
                    <FileText className="w-3 h-3 text-purple-500" />
                    <span className="truncate max-w-[140px]">{doc}</span>
                    <button
                      type="button"
                      onClick={() => setAttachedDocs((prev) => prev.filter((_, idx) => idx !== i))}
                      className="hover:text-rose-600 cursor-pointer ml-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {showTermsInput && (
              <div className="animate-in fade-in duration-100">
                <textarea
                  placeholder="Enter Terms and Conditions..."
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  rows={3}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs outline-none focus:border-blue-500 font-medium shadow-2xs resize-none"
                />
              </div>
            )}

            {showDescInput && (
              <div className="animate-in fade-in duration-100">
                <textarea
                  placeholder="Enter Challan Description..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs outline-none focus:border-blue-500 font-medium shadow-2xs resize-none"
                />
              </div>
            )}
          </div>

          {/* Right Totals Box */}
          <div className="w-72 space-y-2.5 text-xs font-medium text-slate-700">
            {/* Discount Row */}
            <div className="flex items-center justify-between">
              <span>Discount</span>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  placeholder=""
                  value={billDiscountPercent}
                  onChange={(e) => {
                    setBillDiscountPercent(e.target.value);
                    const p = parseFloat(e.target.value) || 0;
                    setBillDiscountAmount(((subTotal * p) / 100).toFixed(2));
                  }}
                  className="w-12 border border-slate-300 rounded px-1.5 py-0.5 text-right text-xs outline-none bg-white"
                />
                <span className="text-slate-400">(%)</span>
                <span>-</span>
                <input
                  type="text"
                  placeholder=""
                  value={billDiscountAmount}
                  onChange={(e) => {
                    const amt = e.target.value;
                    setBillDiscountAmount(amt);
                    const numAmt = parseFloat(amt) || 0;
                    const pct = subTotal > 0 && numAmt > 0 ? ((numAmt / subTotal) * 100).toFixed(2) : '';
                    setBillDiscountPercent(pct);
                  }}
                  className="w-16 border border-slate-300 rounded px-1.5 py-0.5 text-right text-xs outline-none bg-white"
                />
                <span className="text-slate-400">(₹)</span>
              </div>
            </div>

            {/* Tax Row */}
            <div className="flex items-center justify-between">
              <span>Tax</span>
              <div className="flex items-center gap-2">
                <select
                  value={taxType}
                  onChange={(e) => setTaxType(e.target.value)}
                  className="border border-slate-300 rounded px-2 py-0.5 text-xs outline-none bg-white cursor-pointer font-medium"
                >
                  {activeGstRates.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}
                    </option>
                  ))}
                </select>
                <span className="font-bold text-slate-800 w-12 text-right">
                  {billTaxAmount ? billTaxAmount.toFixed(2) : '0'}
                </span>
              </div>
            </div>

            {/* Round Off Row */}
            <div className="flex items-center justify-between pt-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={roundOff}
                  onChange={(e) => setRoundOff(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                />
                <span className="text-slate-600 font-semibold">Round Off</span>
              </label>

              <div className="w-16 bg-white border border-slate-200 rounded px-2 py-0.5 text-right font-semibold text-slate-700">
                {roundOff ? roundOffDiff : '0.00'}
              </div>
            </div>

            

            {/* Total Row */}
            <div className="flex items-center justify-between pt-1">
              <span className="font-bold text-slate-800 text-sm">Total</span>
              <input
                type="text"
                readOnly
                value={finalTotal()}
                className="w-36 border border-slate-300 rounded px-3 py-1 text-right text-sm font-bold text-slate-900 bg-white outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 5. BOTTOM ACTION BAR */}
      <div className="bg-white border-t border-slate-200 px-6 py-3 flex items-center justify-end gap-3 shrink-0 shadow-md">
        {/* Share Split Button & Popup */}
        <div ref={shareMenuRef} className="relative inline-flex rounded shadow-2xs">
          <button
            type="button"
            onClick={handleShare}
            className="bg-white border border-slate-300 text-blue-600 font-bold text-xs px-4 py-2 rounded-l hover:bg-slate-50 transition cursor-pointer flex items-center gap-1"
          >
            <span>Sha<span className="underline font-semibold">r</span>e</span>
          </button>
          <button
            type="button"
            onClick={() => setShowShareMenu(!showShareMenu)}
            className="bg-white border-t border-b border-r border-slate-300 text-blue-600 px-2 py-2 rounded-r hover:bg-slate-50 transition cursor-pointer"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {/* Share Menu Popup matching design */}
          {showShareMenu && (
            <div className="absolute right-0 bottom-full mb-1.5 w-48 bg-white border border-slate-200 rounded-lg shadow-xl z-50 py-1 font-sans text-xs divide-y divide-slate-100 animate-in fade-in slide-in-from-bottom-2 duration-150">
              <div className="py-0.5">
                <button
                  type="button"
                  onClick={handleShare}
                  className="w-full px-4 py-2.5 text-left text-slate-800 hover:bg-slate-50 flex items-center justify-between transition cursor-pointer font-medium group"
                >
                  <span>Sha<span className="underline font-semibold">r</span>e</span>
                  <Forward className="w-4 h-4 text-slate-500 group-hover:text-blue-600 transition" />
                </button>

                <button
                  type="button"
                  onClick={handlePrint}
                  className="w-full px-4 py-2.5 text-left text-slate-800 hover:bg-slate-50 flex items-center justify-between transition cursor-pointer font-medium group"
                >
                  <span><span className="underline font-semibold">P</span>rint</span>
                  <Printer className="w-4 h-4 text-slate-500 group-hover:text-blue-600 transition" />
                </button>
              </div>

              <div className="py-0.5">
                <button
                  type="button"
                  onClick={handleSaveAndNew}
                  className="w-full px-4 py-2.5 text-left text-slate-800 hover:bg-slate-50 flex items-center transition cursor-pointer font-medium"
                >
                  <span>Save & <span className="underline font-semibold">N</span>ew</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Save Button */}
        <button
          type="button"
          onClick={async () => {
            if (isSaving) return;
            const partyCheck = checkChallanParty();
            if (!partyCheck.ok) return;
            const totVal = parseFloat(finalTotal()) || 0;
            const finalChallanNo = resolveChallanNo();
            const record = {
              id: currentTab.originalRecordId || editData?.id || undefined,
              originalRecordId: currentTab.originalRecordId || editData?.id || null,
              isNewDocument: !(currentTab.originalRecordId || editData?.id),
              autoNumber: numberIsAuto,
              challanNo: finalChallanNo,
              refNo: finalChallanNo,
              docNo: finalChallanNo,
              partyName: partyCheck.partyName,
              party: partyCheck.partyName,
              partyId: partyCheck.partyId,
              billingName: billingName || partyCheck.partyName,
              phoneNo: phoneNo || '',
              date: invoiceDate,
              time: challanTime,
              dueDate,
              stateOfSupply,
              priceTaxType,
              terms,
              description,
              attachedImages,
              attachedDocs,
              total: totVal,
              totalAmount: totVal,
              vehicleNo: currentTab.vehicleNo || '',
              status: editData?.status || 'Delivered',
              rows: rows.filter((r) => (r.item || '').trim() !== '')
            };
            if (isSaving) return;
            setIsSaving(true);
            try {
              await salesStorage.saveDeliveryChallan(record);
              if (tabs.length > 1) {
                alert(`Delivery Challan #${record.challanNo} saved!`);
                const remaining = tabs.filter((t) => t.id !== currentTab.id);
                setTabs(remaining);
                setActiveTabId(remaining[remaining.length - 1].id);
              } else {
                salesStorage.clearDeliveryChallanDraftTabs();
                if (onSave) onSave(record);
                else if (onClose) onClose();
              }
            } catch (err) {
              if (isPartySelectionError(err)) {
                notifyPartyError(partyErrorMessage(err));
                return;
              }
              console.error('Failed to save delivery challan:', err);
              alert(`Delivery challan not saved.\n\n${describeSaveError(err)}`);
            } finally {
              setIsSaving(false);
            }
          }}
          disabled={isSaving}
          className={`font-bold text-xs px-8 py-2 rounded shadow-sm transition ${
            isSaving
              ? 'bg-slate-400 text-white cursor-not-allowed opacity-75'
              : 'bg-[#1976d2] hover:bg-[#1565c0] text-white cursor-pointer active:scale-95'
          }`}
        >
          {isSaving ? 'Saving...' : 'Save'}
        </button>
      </div>

      {/* QUICK CALCULATOR MODAL */}
      <QuickCalculatorModal isOpen={showCalculator} onClose={() => setShowCalculator(false)} />
      {partyPopup}
    </div>
  );
}

export default withDraftScope(CreateDeliveryChallanFull, { key: 'deliveryChallan', clearDraft: () => salesStorage.clearDeliveryChallanDraftTabs() });
