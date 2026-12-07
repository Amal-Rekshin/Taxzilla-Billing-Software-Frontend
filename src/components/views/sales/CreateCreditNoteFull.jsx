import {
  Calculator,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  Clock,
  FileText,
  List,
  Phone,
  Plus,
  Printer,
  Radio,
  ScanLine,
  Settings,
  Share2,
  Trash2,
  X,
  Zap
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getCatalogItemsForGodown } from '../../../data/catalogItems';
import { useActiveGstRates, getTaxRateNumber, INDIAN_STATES } from '../../../data/taxRates';
import { getAvailableUnits, normalizeUnit } from '../../../data/units';
import useDocumentNumberPreview from '../../../hooks/useDocumentNumberPreview';
import useGodowns from '../../../hooks/useGodowns';
import useBankAccounts from '../../../hooks/useBankAccounts';
import { encodeBankAccountMode, formatBankAccountLabel } from '../../../utils/paymentModes';
import {
  formatDateDisplay,
  formatToTimeInput,
  getCurrentLocalDateString,
  getCurrentLocalTimeString,
} from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import partiesStorage from '../../../utils/partiesStorage';
import withDraftScope, { useUnsavedTabs } from '../../common/withDraftScope';
import salesStorage, { describeSaveError, isMockDraftRow, sanitizeDraftRows } from '../../../utils/salesStorage';
import { isPartySelectionError, notifyPartyError, partyErrorMessage, requireParty } from '../../../utils/partyValidation';
import { buildReturnPrefillRows, validateReturnQuantities } from '../../../utils/returnQuantities';
import settingsStorage from '../../../utils/settingsStorage';
import { ensureUniqueTabNumbers, getNextUniqueTabNumber } from '../../../utils/tabUtils';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import AppMonthPicker from '../../common/AppMonthPicker';
import DocumentNumberHint from '../../common/DocumentNumberHint';
import { ItemSelectPopup, usePartySelectPopup } from '../../common/MasterSelectPopup';
import QuickCalculatorModal from '../../common/QuickCalculatorModal';
import AddItemModalDialog from '../items/AddItemModalDialog';
import PartyModalDialog from '../parties/PartyModalDialog';

// Helper to create empty or pre-filled row
const createInitialRow = (id, isLightning = false, isConfirmed = false, overrides = {}) => ({
  id,
  isLightning,
  isConfirmed,
  category: 'ALL',
  item: '',
  itemCode: '',
  hsn: '',
  serialNo: '',
  description: '',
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
  priceWithoutTax: true,
  discountPercent: '',
  discountAmount: '',
  taxPercent: 'Select',
  taxAmount: '',
  amount: '',
  ...overrides
});

const createInitialCreditNoteTab = (id, num = null, editData = null, existingTabs = [], mode = 'sale-return') => {
  const isPurchaseReturn = mode === 'purchase-return';
  const noteLabel = isPurchaseReturn ? 'Debit Note' : 'Credit Note';
  // Convert To Return: editData is the SOURCE INVOICE/BILL (not an existing note) and must never be edited in place.
  const isFromInvoice = Boolean(editData?.isConversion && editData?.sourceInvoiceId);
  if (isFromInvoice) {
    editData = {
      ...editData,
      id: null,
      refNo: '',
      invoiceNumber: editData.sourceInvoiceNo,
      invoiceDate: editData.date,
      date: undefined,
      rows: buildReturnPrefillRows(
        editData,
        isPurchaseReturn ? salesStorage.getPurchaseReturns() : salesStorage.getSaleReturns()
      ),
      items: undefined,
    };
  }
  const nextRawNum = num != null
    ? String(num)
    : (editData?.refNo
        ? String(editData.refNo).replace(/^[A-Za-z]+-0*/i, '')
        : (isPurchaseReturn
            ? (salesStorage.getNextDebitNoteRawNumber ? salesStorage.getNextDebitNoteRawNumber(0, existingTabs) : '1')
            : (salesStorage.getNextCreditNoteRawNumber ? salesStorage.getNextCreditNoteRawNumber(0, existingTabs) : '1')));
  const docNo = editData?.refNo || editData?.invoiceNumber || '';
  const tabName = isFromInvoice
    ? `Return of ${editData.invoiceNumber}`
    : (editData ? (docNo ? `Edit ${docNo}` : `${noteLabel} #${nextRawNum}`) : `${noteLabel} #${nextRawNum}`);

  let cleanRows = [];
  if (Array.isArray(editData?.rows) && editData.rows.length > 0) {
    cleanRows = sanitizeDraftRows(editData.rows.filter((r) => !isMockDraftRow(r)));
  } else if (Array.isArray(editData?.items) && editData.items.length > 0) {
    cleanRows = sanitizeDraftRows(editData.items.filter((r) => !isMockDraftRow(r)));
  }

  if (cleanRows.length === 0) {
    cleanRows = [
      createInitialRow(1, true, false),
      createInitialRow(2, false, false),
      createInitialRow(3, false, false),
    ];
  }

  return {
    id,
    originalRecordId: editData?.id || null,
    autoNumber: !editData?.id,
    originalInvoiceId: isFromInvoice ? editData.sourceInvoiceId : (editData?.originalInvoiceId || editData?.convertedFromId || null),
    name: tabName,
    partyName: editData?.partyName || editData?.party || '',
    partyId: editData?.partyId || null,
    phoneNo: editData?.phone || editData?.phoneNo || '',
    returnNo: nextRawNum,
    invoiceNumber: editData?.invoiceNumber || '',
    invoiceDate: editData?.invoiceDate || 'DD/MM/YYYY',
    creditNoteDate: editData?.date || getCurrentLocalDateString(),
    creditNoteTime: editData?.time ? formatToTimeInput(editData.time) : getCurrentLocalTimeString(),
    stateOfSupply: editData?.stateOfSupply || 'Select',
    selectedGodown: editData?.godown || 'Main Godown',
    paymentType: 'Cash',
    chequeRefNo: editData?.chequeRefNo || '',
    descriptionText: editData?.description || '',
    attachedImages: [],
    attachedDocs: [],
    priceTaxType: 'Without Tax',
    rows: cleanRows,
    billDiscountPercent: '',
    billDiscountAmount: '',
    taxType: 'None',
    roundOff: true,
    receivedAmount: '',
  };
};

const initialAddPartyState = {
  name: '',
  gstin: '',
  phone: '',
  partyGroup: 'General',
  gstType: 'Unregistered/Consumer',
  state: 'State',
  email: '',
  billingAddress: '',
  shippingAddress: '',
  openingBalance: '',
  asOfDate: formatDateDisplay(new Date()),
  creditLimitType: 'no-limit',
  creditLimitValue: '',
  additionalField1_enabled: false,
  additionalField1_value: '',
  additionalField2_enabled: false,
  additionalField2_value: '',
  additionalField3_enabled: false,
  additionalField3_value: '',
  additionalField4_enabled: false,
  additionalField4_value: '',
  additionalField4_date: '',
};

function CreateCreditNoteFull({ onClose, onSave, editData = null, mode = 'sale-return' }) {
  const isPurchaseReturn = mode === 'purchase-return';
  const noteTitle = isPurchaseReturn ? 'Debit Note' : 'Credit Note';
  const noteTabPrefix = isPurchaseReturn ? 'Debit Note #' : 'Credit Note #';
  const activeGstRates = useActiveGstRates();
  const bankAccounts = useBankAccounts();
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

  // Tabs state with independent per-tab data isolation
  const [tabs, setTabs] = useState(() => {
    if (editData) return [createInitialCreditNoteTab(1, null, editData, [], mode)];
    const rawSaved = isPurchaseReturn
      ? salesStorage.getDebitNoteDraftTabs()
      : salesStorage.getCreditNoteDraftTabs();
    const saved = ensureUniqueTabNumbers(rawSaved, noteTabPrefix);
    if (saved && Array.isArray(saved) && saved.length > 0) return saved;
    const initialRaw = isPurchaseReturn
      ? (salesStorage.getNextDebitNoteRawNumber ? salesStorage.getNextDebitNoteRawNumber() : '1')
      : (salesStorage.getNextCreditNoteRawNumber ? salesStorage.getNextCreditNoteRawNumber() : '1');
    return [createInitialCreditNoteTab(1, initialRaw, null, [], mode)];
  });
  const [activeTabId, setActiveTabId] = useState(() => (tabs && tabs[0]?.id) || 1);
  const [isSaving, setIsSaving] = useState(false);

  // Sync draft tabs to storage cache
  useUnsavedTabs(tabs);
  useEffect(() => {
    if (!editData && tabs && tabs.length > 0) {
      if (isPurchaseReturn) salesStorage.saveDebitNoteDraftTabs(tabs);
      else salesStorage.saveCreditNoteDraftTabs(tabs);
    }
  }, [tabs, editData, isPurchaseReturn]);

  // Current active tab object
  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0] || createInitialCreditNoteTab(1, '1', editData, [], mode);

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

  // Form Meta state extracted from current active tab
  const {
    partyName = '',
    phoneNo = '',
    returnNo = '1',
    invoiceNumber = '',
    invoiceDate = 'DD/MM/YYYY',
    creditNoteDate = '13/10/2026',
    creditNoteTime = '09:54 AM',
    stateOfSupply = 'Select',
    selectedGodown = 'Main Godown',
    paymentType = 'Cash',
    chequeRefNo = '',
    descriptionText = '',
    attachedImages = [],
    attachedDocs = [],
    priceTaxType = 'Without Tax',
    rows = [],
    billDiscountPercent = '',
    billDiscountAmount = '',
    taxType = 'None',
    roundOff = true,
    receivedAmount = '',
  } = currentTab;

  // Setters routing to current active tab
  const setPartyName = (val) => updateCurrentTab({ partyName: val });
  const setPhoneNo = (val) => updateCurrentTab({ phoneNo: val });
  const setReturnNo = (val) => updateCurrentTab({ returnNo: val, autoNumber: false });

  // New credit notes show the server's next number (firm prefix and padding) until the user types their own.
  const numberIsAuto = !currentTab.originalRecordId && currentTab.autoNumber !== false;
  useDocumentNumberPreview({
    docType: isPurchaseReturn ? 'PURCHASE_RETURN' : 'SALE_RETURN',
    enabled: numberIsAuto,
    offset: Math.max(0, tabs.filter((t) => !t.originalRecordId).findIndex((t) => t.id === currentTab.id)),
    tabKey: currentTab.id,
    onPreview: (next) => {
      const m = String(next).match(/^(.*?)(\d+)$/);
      if (!m) return;
      const raw = String(Number(m[2]));
      if (raw === currentTab.returnNo && m[1] === currentTab.returnPrefix) return;
      updateCurrentTab({ returnNo: raw, returnPrefix: m[1], returnPad: m[2].length, name: `${noteTabPrefix}${raw}` });
    },
  });
  const setInvoiceNumber = (val) => updateCurrentTab({ invoiceNumber: val });
  const setInvoiceDate = (val) => updateCurrentTab({ invoiceDate: val });
  const setCreditNoteDate = (val) => updateCurrentTab({ creditNoteDate: val });
  const setCreditNoteTime = (val) => updateCurrentTab({ creditNoteTime: val });
  const setStateOfSupply = (val) => updateCurrentTab({ stateOfSupply: val });
  const { godowns } = useGodowns();
  const setSelectedGodown = (val) => updateCurrentTab({ selectedGodown: val });
  const setPaymentType = (val) => updateCurrentTab({ paymentType: val });
  const setChequeRefNo = (val) => updateCurrentTab({ chequeRefNo: val });
  const setDescriptionText = (val) => updateCurrentTab({ descriptionText: val });
  const setAttachedImages = (val) => updateCurrentTab((t) => ({ attachedImages: typeof val === 'function' ? val(t.attachedImages) : val }));
  const setAttachedDocs = (val) => updateCurrentTab((t) => ({ attachedDocs: typeof val === 'function' ? val(t.attachedDocs) : val }));
  const setPriceTaxType = (val) => updateCurrentTab({ priceTaxType: val });
  const setBillDiscountPercent = (val) => updateCurrentTab({ billDiscountPercent: val });
  const setBillDiscountAmount = (val) => updateCurrentTab({ billDiscountAmount: val });
  const setTaxType = (val) => updateCurrentTab({ taxType: val });
  const setRoundOff = (val) => updateCurrentTab((t) => ({ roundOff: typeof val === 'function' ? val(t.roundOff) : val }));
  const setReceivedAmount = (val) => updateCurrentTab({ receivedAmount: val });
  const setRows = (newRowsOrUpdater) => {
    updateCurrentTab((t) => ({
      rows: typeof newRowsOrUpdater === 'function' ? newRowsOrUpdater(t.rows) : newRowsOrUpdater,
    }));
  };

  const [showGodownDropdown, setShowGodownDropdown] = useState(false);
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [pendingNewItemRowId, setPendingNewItemRowId] = useState(null);
  const [pendingNewItemName, setPendingNewItemName] = useState('');
  const [itemPopupRowId, setItemPopupRowId] = useState(null);

  // Party dropdown state
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const partyDropdownRef = useRef(null);

  const [partiesList, setPartiesList] = useState(() => partiesStorage.getParties());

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
  const partyInputRef = useRef(null);

  // Party Modal state
  const [showAddPartyModal, setShowAddPartyModal] = useState(false);
  const [addPartyForm, setAddPartyForm] = useState(initialAddPartyState);

  // Calculator modal state
  const [showCalculator, setShowCalculator] = useState(false);
  const [calcInput, setCalcInput] = useState('');
  const [calcResult, setCalcResult] = useState('');

  // Settings modal state
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Share dropdown state
  const [showShareMenu, setShowShareMenu] = useState(false);

  // Description / Image / Document state
  const [showDescriptionModal, setShowDescriptionModal] = useState(false);
  const imageInputRef = useRef(null);
  const docInputRef = useRef(null);

  // Column Customization Dropdown State 
  const [showColumnDropdown, setShowColumnDropdown] = useState(false);
  const [columnDropdownRect, setColumnDropdownRect] = useState(null);
  const columnBtnRef = useRef(null);
  const columnDropdownRef = useRef(null);
  const [visibleColumns, setVisibleColumns] = useState({
    itemCategory: true,
    itemCode: true,
    hsnSac: true,
    description: true,
    discount: true,
    discOnMrp: true,
  });

  // Close column dropdown on outside click or scroll
  useEffect(() => {
    if (!showColumnDropdown) return;
    const handleOutsideClick = (e) => {
      if (
        columnDropdownRef.current &&
        !columnDropdownRef.current.contains(e.target) &&
        (!columnBtnRef.current || !columnBtnRef.current.contains(e.target))
      ) {
        setShowColumnDropdown(false);
      }
    };
    const handleScrollOrResize = () => {
      if (columnBtnRef.current) {
        const rect = columnBtnRef.current.getBoundingClientRect();
        if (rect.bottom < 50 || rect.top > window.innerHeight - 20) {
          setShowColumnDropdown(false);
        } else {
          setColumnDropdownRect(rect);
        }
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [showColumnDropdown]);

  // Price Tax Type Dropdown State ('Without Tax' | 'With Tax')
  const [showPriceTaxDropdown, setShowPriceTaxDropdown] = useState(false);
  const [priceTaxDropdownRect, setPriceTaxDropdownRect] = useState(null);
  const priceTaxBtnRef = useRef(null);
  const priceTaxDropdownRef = useRef(null);

  // Close price tax dropdown on outside click or scroll
  useEffect(() => {
    if (!showPriceTaxDropdown) return;
    const handleOutsideClick = (e) => {
      if (
        priceTaxDropdownRef.current &&
        !priceTaxDropdownRef.current.contains(e.target) &&
        (!priceTaxBtnRef.current || !priceTaxBtnRef.current.contains(e.target))
      ) {
        setShowPriceTaxDropdown(false);
      }
    };
    const handleScrollOrResize = () => {
      if (priceTaxBtnRef.current) {
        const rect = priceTaxBtnRef.current.getBoundingClientRect();
        if (rect.bottom < 50 || rect.top > window.innerHeight - 20) {
          setShowPriceTaxDropdown(false);
        } else {
          setPriceTaxDropdownRect(rect);
        }
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [showPriceTaxDropdown]);

  // Tab management
  const handleAddTab = () => {
    const newId = Date.now();
    const nextRawNum = isPurchaseReturn
      ? (salesStorage.getNextDebitNoteRawNumber ? salesStorage.getNextDebitNoteRawNumber(0, tabs) : String(tabs.length + 1))
      : (salesStorage.getNextCreditNoteRawNumber ? salesStorage.getNextCreditNoteRawNumber(0, tabs) : String(tabs.length + 1));
    const newTab = createInitialCreditNoteTab(newId, nextRawNum, null, tabs, mode);
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newId);
  };

  const handleCloseTab = (tabId, e) => {
    if (e) e.stopPropagation();
    if (tabs.length === 1) {
      if (onClose) onClose({ discardDraft: true });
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

  // Helper to calculate row subtotal, tax, discount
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
    setShowPriceTaxDropdown(false);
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

  // Add empty row
  const handleAddRow = () => {
    const nextId = Math.max(...rows.map((r) => Number(r.id) || 0), 0) + 1;
    setRows([...rows, createInitialRow(nextId, false, false)]);
  };

  // Delete row (only available once confirmed or via trash icon)
  const handleRemoveRow = (id) => {
    if (rows.length === 1) {
      setRows([createInitialRow(1, true, false)]);
      return;
    }
    setRows(rows.filter(r => r.id !== id));
  };

  // Confirm row (tick button): calculates value, confirms product, adds new row if needed
  const handleConfirmRow = (rowId) => {
    setRows((prev) => {
      const targetRow = prev.find((r) => r.id === rowId);
      if (!targetRow) return prev;

      const qty = parseFloat(targetRow.qty) || 1;
      const price = parseFloat(targetRow.pricePerUnit) || 0;
      const baseRow = {
        ...targetRow,
        qty: String(qty),
        pricePerUnit: targetRow.pricePerUnit || (price > 0 ? String(price) : '0'),
      };
      const calc = calculateRowValues(baseRow, priceTaxType);

      const updatedRows = prev.map((r) => {
        if (r.id === rowId) {
          return {
            ...baseRow,
            ...calc,
            isConfirmed: true
          };
        }
        return r;
      });

      // Automatically add a new row below it if there isn't an unconfirmed blank row
      const hasUnconfirmedBlank = updatedRows.some(
        (r) => !r.isConfirmed && (!r.item || r.item.trim() === '')
      );

      if (!hasUnconfirmedBlank) {
        const nextId = Math.max(...updatedRows.map((r) => Number(r.id) || 0), 0) + 1;
        updatedRows.push(createInitialRow(nextId, false, false));
      }

      return updatedRows;
    });
  };

  // Clear or reset row details (X button)
  const handleClearOrRemoveRow = (rowId) => {
    setRows((prev) => {
      const targetRow = prev.find((r) => r.id === rowId);
      // If there are multiple rows and this row is an empty unconfirmed row, remove it
      if (prev.length > 1 && (!targetRow?.item || targetRow.item.trim() === '')) {
        return prev.filter((r) => r.id !== rowId);
      }
      // Otherwise reset/clear the item details on this row
      return prev.map((r) => {
        if (r.id === rowId) {
          return createInitialRow(r.id, r.isLightning, false);
        }
        return r;
      });
    });
  };

  // When user selects an item from the catalog popover
  const handleSelectItem = (rowId, itm) => {
    setActiveItemDropdown(null);
    setRows((prev) => {
      return prev.map((r) => {
        if (r.id !== rowId) return r;
        const qty = parseFloat(r.qty) || 1;
        const rawPrice = itm.salePrice ?? itm.salesPrice ?? itm.price ?? 0;
        const price = parseFloat(rawPrice) || 0;
        const discPct = parseFloat(r.discountPercent) || 0;
        const gross = qty * price;
        const disc = discPct ? (gross * discPct) / 100 : 0;
        const taxable = Math.max(0, gross - disc);
        const taxRate = getTaxRateNumber(itm.taxPercent);
        const tax = (taxable * taxRate) / 100;
        const amt = (taxable + tax).toFixed(2);

        const cat = itm.category || itm.itemCategory || r.category || 'General';
        const hsnVal = itm.hsnSac || itm.sac || itm.hsn || r.hsnSac || r.hsn || '';
        const discOnMrpVal = String(itm.discOnMrp ?? itm.discMrpSale ?? itm.discOnMrpSale ?? r.discOnMrp ?? '');
        const countVal = (itm.count !== undefined && itm.count !== null && String(itm.count) !== '0') ? String(itm.count) : (r.count || '');
        const mrpVal = itm.mrp !== undefined && itm.mrp !== null && String(itm.mrp) !== '' ? String(itm.mrp) : (r.mrp || '');
        const isItemService = Boolean(itm.isService || itm.type === 'Service');

        return {
          ...r,
          item: itm.name,
          category: cat,
          itemCategory: cat,
          itemCode: itm.code || itm.itemCode || r.itemCode || '',
          hsn: hsnVal,
          hsnSac: hsnVal,
          serialNo: itm.serialNo || '',
          description: itm.description || itm.name || r.description || '',
          count: countVal,
          batchNo: itm.batchNo || '',
          modelNo: itm.modelNo || '',
          expDate: itm.expDate || '',
          mfgDate: itm.mfgDate || '',
          mrp: mrpVal,
          discOnMrp: discOnMrpVal,
          size: itm.size || '',
          qty: String(qty),
          unit: normalizeUnit(itm.unit || 'NOS'),
          pricePerUnit: String(price || '0'),
          taxPercent: itm.taxPercent ? `GST@${itm.taxPercent}%` : 'Select',
          taxAmount: tax ? tax.toFixed(2) : '0',
          amount: amt,
          isConfirmed: false,
          isService: isItemService,
        };
      });
    });
  };

  // Row field changes
  const handleRowChange = (id, field, value) => {
    setRows((prev) =>
      prev.map((row) => {
        if (String(row.id) === String(id)) {
          const updated = { ...row, [field]: value };
          const q = parseFloat(field === 'qty' ? value : updated.qty) || 0;
          const p = parseFloat(field === 'pricePerUnit' ? value : updated.pricePerUnit) || 0;
          const gross = q * p;

          if (field === 'discountPercent') {
            const pct = parseFloat(value);
            if (!isNaN(pct) && pct > 0 && gross > 0) {
              updated.discountAmount = ((gross * pct) / 100).toFixed(2);
            } else if (value === '' || pct === 0) {
              updated.discountAmount = '';
            }
          } else if (field === 'discountAmount') {
            const amt = parseFloat(value);
            if (!isNaN(amt) && amt > 0 && gross > 0) {
              updated.discountPercent = ((amt / gross) * 100).toFixed(2);
            } else if (value === '' || amt === 0) {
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

  const handlePartySelect = (party) => {
    if (!party) return;
    updateCurrentTab({
      partyName: party.name,
      partyId: party.id || null,
      phoneNo: party.phone && party.phone !== '-' ? party.phone : '',
      ...(party.state ? { stateOfSupply: party.state } : {}),
    });
    setShowPartyDropdown(false);
  };

  const handleAddNewCustomer = () => {
    setShowPartyDropdown(false);
    const initialName = (partyName || '').trim();
    setAddPartyForm({
      ...initialAddPartyState,
      name: initialName,
      phone: phoneNo && phoneNo !== '-' ? phoneNo : '',
      state: stateOfSupply && stateOfSupply !== 'Select' ? stateOfSupply : 'State',
      asOfDate: formatDateDisplay(new Date()),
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
      gstin: addPartyForm.gstin ? addPartyForm.gstin.trim() : '',
      phone: addPartyForm.phone ? addPartyForm.phone.trim() : '-',
      partyGroup: addPartyForm.partyGroup || 'General',
      gstType: addPartyForm.gstType || 'Unregistered/Consumer',
      city: addPartyForm.state !== 'State' ? addPartyForm.state : '',
      state: addPartyForm.state !== 'State' ? addPartyForm.state : '',
      stateCode: addPartyForm.stateCode || '',
      email: addPartyForm.email ? addPartyForm.email.trim() : '-',
      billingAddress: addPartyForm.billingAddress || '',
      shippingAddress: addPartyForm.shippingAddress || '',
      balance: opBal.toFixed(2),
      openingBalance: addPartyForm.openingBalance || '0',
      asOfDate: addPartyForm.asOfDate || formatDateDisplay(new Date()),
      creditLimitType: addPartyForm.creditLimitType || 'no-limit',
      creditLimitValue: addPartyForm.creditLimitValue || '',
      status: opBal > 0 ? 'Receivable' : opBal < 0 ? 'Payable' : 'Clear',
      additionalField1_enabled: addPartyForm.additionalField1_enabled,
      additionalField1_value: addPartyForm.additionalField1_value,
      additionalField2_enabled: addPartyForm.additionalField2_enabled,
      additionalField2_value: addPartyForm.additionalField2_value,
      additionalField3_enabled: addPartyForm.additionalField3_enabled,
      additionalField3_value: addPartyForm.additionalField3_value,
      additionalField4_enabled: addPartyForm.additionalField4_enabled,
      additionalField4_value: addPartyForm.additionalField4_value,
      additionalField4_date: addPartyForm.additionalField4_date,
      txns: [],
    };

    try {
      const savedParty = await partiesStorage.addParty(createdObj);
      const freshParties = partiesStorage.getParties();
      setPartiesList(freshParties);

      const targetParty = savedParty || freshParties.find((p) => p.name === createdObj.name);
      if (targetParty) {
        handlePartySelect(targetParty);
      }

      if (isSaveAndNew) {
        setAddPartyForm({
          ...initialAddPartyState,
          asOfDate: formatDateDisplay(new Date()),
        });
      } else {
        setShowAddPartyModal(false);
      }
    } catch (err) {
      alert(`Could not save party: ${err?.message || err}`);
    }
  };

  const { openPartyPopup, partyPopup } = usePartySelectPopup({
    partyType: isPurchaseReturn ? 'SUPPLIER' : 'CUSTOMER',
    onSelect: handlePartySelect,
    onCreateNew: handleAddNewCustomer,
  });

  return (
    <div className="fixed inset-0 z-50 bg-[#f4f6f8] flex flex-col font-sans overflow-hidden select-none">
      {/* 1. TOP HEADER & TABS BAR */}
      <div className="bg-[#e9edf0] border-b border-slate-300 px-3 pt-2 pb-0 flex items-center justify-between shrink-0">
        {/* Left Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-t-md text-xs font-semibold cursor-pointer border-t border-x transition-colors ${
                activeTabId === tab.id
                  ? 'bg-white border-slate-300 text-slate-800 shadow-2xs'
                  : 'bg-slate-300/70 border-transparent text-slate-600 hover:bg-slate-300'
              }`}
            >
              <span>{tab.name}</span>
              <button
                type="button"
                onClick={(e) => handleCloseTab(tab.id, e)}
                className="hover:bg-slate-400/30 rounded p-0.5 text-slate-500 hover:text-slate-800 transition cursor-pointer"
                title="Close Tab"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={handleAddTab}
            className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 transition cursor-pointer mb-1 ml-1"
            title="Add Tab"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
          </button>
        </div>

        {/* Center: Customer Support Banner */}
        <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-600 font-medium">
          <span className="text-slate-500 font-normal">Customer Support :</span>
          <span className="text-blue-600 font-semibold cursor-pointer hover:underline flex items-center gap-1">
            <Phone className="w-3 h-3" />
            +91-9333911911 +917795687633
          </span>
          <span className="text-blue-600 font-semibold cursor-pointer hover:underline flex items-center gap-1 pl-1">
            <Radio className="w-3 h-3" />
            Get Instant Online Support
          </span>
        </div>

        {/* Right Utility Bar */}
        <div className="flex items-center gap-3 text-xs pb-1">
          <button
            type="button"
            onClick={() => setShowCalculator((prev) => !prev)}
            className="p-1 hover:bg-slate-300/60 rounded text-slate-600 transition cursor-pointer"
            title="Calculator"
          >
            <Calculator className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="p-1 hover:bg-slate-300/60 rounded text-slate-600 transition cursor-pointer"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1 hover:bg-rose-100 rounded text-slate-600 hover:text-rose-600 transition cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* 2. SUB-HEADER: Title & Godown */}
      <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex items-center justify-between shrink-0 shadow-2xs">
        <h1 className="text-xl font-bold text-slate-800 tracking-tight">{noteTitle}</h1>
        <div className="relative">
          <select
            value={(selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim()}
            onChange={(e) => setSelectedGodown(e.target.value)}
            className="border border-slate-300 rounded bg-white px-3 py-1 pr-8 font-semibold text-xs text-slate-700 appearance-none cursor-pointer outline-none hover:bg-slate-50 shadow-2xs"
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
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-2 pointer-events-none" />
        </div>
      </div>

      {/* 3. FORM BODY */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#f8f9fa]">
        {/* Top Header Controls / Inputs */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-wrap items-start justify-between gap-6">
          {/* Left: Party Info */}
          <div className="flex items-center gap-3 flex-1 min-w-[340px] max-w-xl">
            {/* Search by Name/Phone * */}
            <div ref={partyDropdownRef} className="relative flex-1">
              <div
                onClick={() => setShowPartyDropdown(true)}
                className="w-full border border-slate-300 hover:border-slate-400 focus-within:border-blue-500 rounded px-3 py-1.5 text-xs flex items-center justify-between cursor-pointer bg-white"
              >
                <input
                  ref={partyInputRef}
                  type="text"
                  placeholder={isPurchaseReturn ? 'Search Supplier by Name/Phone *' : 'Search by Name/Phone *'}
                  data-party-field={isPurchaseReturn ? 'supplier' : 'customer'}
                  aria-required="true"
                  value={partyName}
                  onFocus={() => setShowPartyDropdown(true)}
                  onChange={(e) => {
                    // Typing replaces the selection: a previously picked party is not saved under the new text.
                    updateCurrentTab({ partyName: e.target.value, partyId: null });
                    setShowPartyDropdown(true);
                  }}
                  onDoubleClick={() => {
                    setShowPartyDropdown(false);
                    openPartyPopup();
                  }}
                  title={isPurchaseReturn ? 'Double-click to search suppliers' : 'Double-click to search customers'}
                  aria-label={isPurchaseReturn ? 'Supplier' : 'Customer'}
                  className="w-full bg-transparent outline-none text-xs font-medium text-slate-800 placeholder:text-slate-400 cursor-text"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowPartyDropdown((prev) => !prev);
                  }}
                  className="p-0.5 text-slate-400 hover:text-slate-600"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Party Autocomplete Dropdown */}
              {showPartyDropdown && (
                <div className="absolute left-0 top-full mt-1 w-full bg-white border border-slate-200 rounded-md shadow-xl z-50 p-2 text-xs">
                  <button
                    type="button"
                    onClick={handleAddNewCustomer}
                    className="flex items-center gap-1.5 text-blue-600 hover:text-blue-700 font-bold mb-2 cursor-pointer w-full text-left p-1 rounded hover:bg-blue-50 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {partyName && partyName.trim()
                        ? `Add "${partyName.trim()}" as ${isPurchaseReturn ? 'Supplier' : 'Customer'}`
                        : (isPurchaseReturn ? 'Add Supplier' : 'Add Customer')}
                    </span>
                  </button>
                  <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                    {partiesList
                      .filter((p) =>
                        !partyName ||
                        (p.name && p.name.toLowerCase().includes(partyName.toLowerCase())) ||
                        (p.phone && p.phone.includes(partyName))
                      )
                      .map((p, idx) => (
                        <div
                          key={p.id || idx}
                          onClick={() => handlePartySelect(p)}
                          className="p-2 hover:bg-blue-50 flex items-center justify-between cursor-pointer rounded transition"
                        >
                          <div>
                            <div className="font-bold text-slate-800">{p.name}</div>
                            <div className="text-[10px] text-slate-400">{p.phone && p.phone !== '-' ? p.phone : 'No phone'}</div>
                          </div>
                          <div className="text-[11px] font-semibold text-slate-600">
                            {p.balance ? (String(p.balance).startsWith('₹') ? p.balance : `₹ ${p.balance}`) : '₹ 0.00'}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Phone No. */}
            <div className="flex-1">
              <input
                type="text"
                inputMode="tel"
                placeholder="+91 Phone No. (or 10 digits)"
                value={phoneNo}
                maxLength={getPhoneMaxLength(phoneNo)}
                onChange={(e) => setPhoneNo(formatPhoneInput(e.target.value))}
                className="w-full border border-slate-300 rounded px-3 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 bg-white placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Right: Return No, Invoice No, Dates & Time  */}
          <div className="flex flex-col items-end gap-1.5 text-xs font-medium text-slate-600">
            {/* Return No. */}
            <div className="flex items-center gap-3">
              <span className="text-slate-500 inline-flex items-center">
                Return No.
                <DocumentNumberHint auto={numberIsAuto} />
              </span>
              <input
                type="text"
                aria-label={`${noteTitle} Number`}
                value={returnNo}
                onChange={(e) => setReturnNo(e.target.value)}
                className="w-20 border-b border-slate-300 text-right font-bold text-slate-800 outline-none focus:border-blue-500 bg-transparent py-0.5"
              />
            </div>

            {/* Invoice / Bill Number */}
            <div className="flex items-center gap-3">
              <span className="text-slate-500">{isPurchaseReturn ? 'Bill Number' : 'Invoice Number'}</span>
              <input
                type="text"
                placeholder=""
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-36 border border-slate-200 rounded px-2 py-0.5 text-xs outline-none focus:border-blue-500 bg-white text-right font-medium"
              />
            </div>

            {/* Invoice / Bill Date */}
            <div className="flex items-center gap-3">
              <span className="text-slate-500">{isPurchaseReturn ? 'Bill Date' : 'Invoice Date'}</span>
              <div className="relative">
                <input
                  type="text"
                  placeholder="DD/MM/YYYY"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-36 border border-slate-200 rounded px-2.5 py-0.5 text-xs outline-none focus:border-blue-500 bg-white text-right font-medium pr-7 text-slate-700"
                />
                <Calendar className="w-3.5 h-3.5 text-blue-500 absolute right-2 top-1" />
              </div>
            </div>

            {/* Date */}
            <div className="flex items-center gap-3">
              <span className="text-slate-500">Date</span>
              <div className="relative">
                <input
                  type="text"
                  value={creditNoteDate}
                  onChange={(e) => setCreditNoteDate(e.target.value)}
                  className="w-36 border border-slate-200 rounded px-2.5 py-0.5 text-xs outline-none focus:border-blue-500 bg-white text-right font-semibold text-slate-800 pr-7"
                />
                <Calendar className="w-3.5 h-3.5 text-blue-500 absolute right-2 top-1" />
              </div>
            </div>

            {/* Time */}
            <div className="flex items-center gap-3">
              <span className="text-slate-500">Time</span>
              <div className="relative">
                <input
                  type="text"
                  value={creditNoteTime}
                  onChange={(e) => setCreditNoteTime(e.target.value)}
                  className="w-28 border border-slate-200 rounded px-2 py-0.5 text-xs outline-none focus:border-blue-500 bg-white text-right font-medium pr-6 text-slate-700"
                />
                <Clock className="w-3.5 h-3.5 text-slate-400 absolute right-1.5 top-1" />
              </div>
            </div>

            {/* State of supply */}
            <div className="flex items-center gap-3">
              <span className="text-slate-500">State of supply</span>
              <div className="relative">
                <select
                  value={stateOfSupply}
                  onChange={(e) => setStateOfSupply(e.target.value)}
                  className="border border-slate-200 rounded px-2.5 py-0.5 text-xs outline-none focus:border-blue-500 bg-white text-slate-700 cursor-pointer pr-6 appearance-none font-medium"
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
                <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-1.5 pointer-events-none" />
              </div>
            </div>
          </div>
        </div>

        {/* 4. ITEMS TABLE GRID */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[1300px]">
              <thead>
                {/* Upper Header Row */}
                <tr className="bg-[#f8fafc] border-b border-slate-200 text-[11px] font-bold text-[#1e3a5f] uppercase tracking-wider">
                  {/* Barcode icon */}
                  <th className="p-2 border-r border-slate-200 w-10 text-center" rowSpan={2}>
                    <ScanLine className="w-4 h-4 text-emerald-600 mx-auto" />
                  </th>

                  {/* CATEGORY */}
                  {visibleColumns.itemCategory && (
                    <th className="p-2 border-r border-slate-200 w-24 text-center" rowSpan={2}>
                      CATEGORY
                    </th>
                  )}

                  {/* ITEM */}
                  <th className="p-2 border-r border-slate-200 min-w-[200px]" rowSpan={2}>
                    ITEM
                  </th>

                  {/* ITEM CODE */}
                  {visibleColumns.itemCode && (
                    <th className="p-2 border-r border-slate-200 w-24 text-center" rowSpan={2}>
                      ITEM CODE
                    </th>
                  )}

                  {/* HSN CODE */}
                  {visibleColumns.hsnSac && (
                    <th className="p-2 border-r border-slate-200 w-24 text-center" rowSpan={2}>
                      HSN CODE
                    </th>
                  )}

                  {/* SERIAL NO. */}
                  <th className="p-2 border-r border-slate-200 w-24 text-center" rowSpan={2}>
                    SERIAL NO.
                  </th>

                  {/* DESCRIPTION */}
                  {visibleColumns.description && (
                    <th className="p-2 border-r border-slate-200 w-32" rowSpan={2}>
                      DESCRIPTION
                    </th>
                  )}

                  {/* COUNT */}
                  <th className="p-2 border-r border-slate-200 w-16 text-center" rowSpan={2}>
                    COUNT
                  </th>

                  {/* BATCH NO. */}
                  <th className="p-2 border-r border-slate-200 w-24 text-center" rowSpan={2}>
                    BATCH NO.
                  </th>

                  {/* MODEL NO. */}
                  <th className="p-2 border-r border-slate-200 w-24 text-center" rowSpan={2}>
                    MODEL NO.
                  </th>

                  {/* EXP. DATE */}
                  <th className="p-2 border-r border-slate-200 min-w-[105px] w-[110px] text-center" rowSpan={2}>
                    EXP. DATE
                  </th>

                  {/* MFG. DATE */}
                  <th className="p-2 border-r border-slate-200 min-w-[105px] w-[110px] text-center" rowSpan={2}>
                    MFG. DATE
                  </th>

                  {/* MRP */}
                  <th className="p-2 border-r border-slate-200 w-20 text-right" rowSpan={2}>
                    MRP
                  </th>

                  {/* DISC. ON MRP (%) */}
                  {visibleColumns.discOnMrp && (
                    <th className="p-2 border-r border-slate-200 w-24 text-center" rowSpan={2}>
                      DISC. ON MRP (%)
                    </th>
                  )}

                  {/* SIZE */}
                  <th className="p-2 border-r border-slate-200 w-16 text-center" rowSpan={2}>
                    SIZE
                  </th>

                  {/* QTY */}
                  <th className="p-2 border-r border-slate-200 w-16 text-right" rowSpan={2}>
                    QTY
                  </th>

                  {/* FREE QTY */}
                  <th className="p-2 border-r border-slate-200 w-20 text-right" rowSpan={2}>
                    FREE QTY
                  </th>

                  {/* UNIT */}
                  <th className="p-2 border-r border-slate-200 min-w-[95px] text-center" rowSpan={2}>
                    UNIT
                  </th>

                  {/* PRICE/UNIT */}
                  <th className="p-2 border-r border-slate-200 w-28 text-center" rowSpan={1}>
                    PRICE/UNIT
                  </th>

                  {/* DISCOUNT */}
                  {visibleColumns.discount && (
                    <th className="p-2 border-r border-slate-200 w-28 text-center" colSpan={2}>
                      DISCOUNT
                    </th>
                  )}

                  {/* TAX */}
                  <th className="p-2 border-r border-slate-200 w-28 text-center" colSpan={2}>
                    TAX
                  </th>

                  {/* AMOUNT */}
                  <th className="p-2 border-r border-slate-200 w-28 text-right" rowSpan={2}>
                    AMOUNT
                  </th>

                  {/* Action Column + Column Customizer Button */}
                  <th className="p-2 w-10 text-center relative" rowSpan={2}>
                    <button
                      ref={columnBtnRef}
                      type="button"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setColumnDropdownRect(rect);
                        setShowColumnDropdown((prev) => !prev);
                      }}
                      className="w-5 h-5 rounded-full border-2 border-[#1976d2] text-[#1976d2] hover:bg-blue-50 flex items-center justify-center mx-auto transition cursor-pointer"
                      title="Customize Columns"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                    </button>
                  </th>
                </tr>

                {/* Sub-Header Row: Without Tax, % and AMOUNT sub-headers */}
                <tr className="bg-[#f8fafc] border-b border-slate-200 text-[10px] text-slate-500 font-semibold uppercase">
                  {/* Under PRICE/UNIT */}
                  <th className="p-1 border-r border-slate-200 text-center font-normal relative">
                    <div className="relative inline-block">
                      <button
                        ref={priceTaxBtnRef}
                        type="button"
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setPriceTaxDropdownRect(rect);
                          setShowPriceTaxDropdown((prev) => !prev);
                        }}
                        className="flex items-center justify-center gap-0.5 text-slate-700 hover:text-blue-600 text-[10px] font-medium cursor-pointer py-0.5 px-1.5 rounded hover:bg-slate-100 transition"
                      >
                        <span>{priceTaxType}</span>
                        <ChevronDown className="w-3 h-3 text-slate-500" />
                      </button>
                    </div>
                  </th>

                  {/* Under DISCOUNT */}
                  {visibleColumns.discount && (
                    <>
                      <th className="p-1 border-r border-slate-200 text-center w-12">%</th>
                      <th className="p-1 border-r border-slate-200 text-center w-16">AMOUNT</th>
                    </>
                  )}

                  {/* Under TAX */}
                  <th className="p-1 border-r border-slate-200 text-center w-14">%</th>
                  <th className="p-1 border-r border-slate-200 text-center w-14">AMOUNT</th>
                </tr>
              </thead>

              {/* Table Body */}
              <tbody className="divide-y divide-slate-150">
                {rows.map((row, index) => (
                  <tr
                    key={row.id}
                    className={`transition ${
                      row.isLightning ? 'bg-sky-50/20 hover:bg-sky-50/40' : 'hover:bg-blue-50/20'
                    }`}
                  >
                    {/* Index / Icon */}
                    <td className="p-2 border-r border-slate-200 text-center font-bold text-slate-500">
                      {row.isLightning ? (
                        <Zap className="w-3.5 h-3.5 text-blue-500 fill-blue-500 mx-auto" />
                      ) : (
                        <span>{index}</span>
                      )}
                    </td>

                    {/* CATEGORY */}
                    {visibleColumns.itemCategory && (
                      <td className="p-1 border-r border-slate-200">
                        <div className="relative flex items-center">
                          <select
                            value={row.category || 'ALL'}
                            onChange={(e) => handleRowChange(row.id, 'category', e.target.value)}
                            className="w-full bg-transparent outline-none text-xs font-bold text-slate-700 cursor-pointer pr-4 appearance-none"
                          >
                            <option value="ALL">ALL</option>
                            {availableCategories.map((c) => (
                              <option key={c.id} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-3 h-3 text-slate-400 absolute right-0 pointer-events-none" />
                        </div>
                      </td>
                    )}

                    {/* ITEM */}
                    <td className="p-1 border-r border-slate-200">
                      <input
                        ref={(el) => {
                          if (el) itemInputRefs.current[row.id] = el;
                          else delete itemInputRefs.current[row.id];
                        }}
                        type="text"
                        placeholder=""
                        value={row.item}
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setActiveItemDropdown({ rowId: row.id, rect });
                        }}
                        onFocus={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setActiveItemDropdown({ rowId: row.id, rect });
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          handleRowChange(row.id, 'item', val);
                          const rect = e.currentTarget.getBoundingClientRect();
                          setActiveItemDropdown({ rowId: row.id, rect });
                        }}
                        onDoubleClick={() => {
                          setActiveItemDropdown(null);
                          setItemPopupRowId(row.id);
                        }}
                        title="Double-click to search products"
                        aria-label="Item"
                        className="w-full bg-transparent outline-none px-1 text-xs font-medium text-slate-800 cursor-text select-text uppercase truncate"
                      />
                    </td>

                    {/* ITEM CODE */}
                    {visibleColumns.itemCode && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          value={row.itemCode}
                          onChange={(e) => handleRowChange(row.id, 'itemCode', e.target.value)}
                          className="w-full bg-transparent outline-none px-1 text-xs text-slate-700 font-mono text-center"
                        />
                      </td>
                    )}

                    {/* HSN CODE */}
                    {visibleColumns.hsnSac && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          value={row.hsn}
                          onChange={(e) => handleRowChange(row.id, 'hsn', e.target.value)}
                          className="w-full bg-transparent outline-none px-1 text-xs text-slate-700 font-mono text-center"
                        />
                      </td>
                    )}

                    {/* SERIAL NO. */}
                    <td className="p-1 border-r border-slate-200 text-center">
                      <button
                        type="button"
                        className="text-slate-400 hover:text-slate-600 inline-flex items-center justify-center cursor-pointer p-0.5"
                        title="Serial / Batch Details"
                      >
                        <List className="w-3.5 h-3.5" />
                      </button>
                    </td>

                    {/* DESCRIPTION */}
                    {visibleColumns.description && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) => handleRowChange(row.id, 'description', e.target.value)}
                          className="w-full bg-transparent outline-none px-1 text-xs text-slate-700"
                        />
                      </td>
                    )}

                    {/* COUNT */}
                    <td className="p-1 border-r border-slate-200">
                      <div className="flex flex-col items-center justify-center">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={row.count !== undefined && row.count !== null ? String(row.count) : ''}
                          placeholder="Count"
                          onChange={(e) => handleRowChange(row.id, 'count', e.target.value)}
                          className="w-full bg-transparent outline-none px-1 text-xs text-center"
                          title="Count (pieces per box/pack)"
                        />
                        {(() => {
                          const c = parseFloat(row.count);
                          const q = parseFloat(row.qty);
                          if (!isNaN(c) && c > 0 && !isNaN(q) && q > 0) {
                            return (
                              <span
                                className="text-[10px] text-blue-600 font-bold tracking-tight bg-blue-50 px-1 py-0.5 rounded border border-blue-100 whitespace-nowrap"
                                title={`${c} pcs/box × ${q} boxes = ${c * q} total pieces`}
                              >
                                = {c * q} pcs
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </td>

                    {/* BATCH NO. */}
                    <td className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={row.batchNo}
                        onChange={(e) => handleRowChange(row.id, 'batchNo', e.target.value)}
                        className="w-full bg-transparent outline-none px-1 text-xs text-center"
                      />
                    </td>

                    {/* MODEL NO. */}
                    <td className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={row.modelNo}
                        onChange={(e) => handleRowChange(row.id, 'modelNo', e.target.value)}
                        className="w-full bg-transparent outline-none px-1 text-xs text-center"
                      />
                    </td>

                    {/* EXP. DATE */}
                    <td className="p-1 border-r border-slate-200 min-w-[105px] w-[110px]">
                      <AppMonthPicker
                        value={row.expDate || ''}
                        placeholder="MM/YYYY"
                        onChange={(val) => handleRowChange(row.id, 'expDate', val)}
                        className="w-full bg-transparent outline-none px-1 text-xs text-center font-normal hover:bg-slate-50 focus:bg-white focus:ring-1 focus:ring-blue-500 rounded"
                      />
                    </td>

                    {/* MFG. DATE */}
                    <td className="p-1 border-r border-slate-200 min-w-[105px] w-[110px]">
                      <AppMonthPicker
                        value={row.mfgDate || ''}
                        placeholder="MM/YYYY"
                        onChange={(val) => handleRowChange(row.id, 'mfgDate', val)}
                        className="w-full bg-transparent outline-none px-1 text-xs text-center font-normal hover:bg-slate-50 focus:bg-white focus:ring-1 focus:ring-blue-500 rounded"
                      />
                    </td>

                    {/* MRP */}
                    <td className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={row.mrp}
                        onChange={(e) => handleRowChange(row.id, 'mrp', e.target.value)}
                        className="w-full bg-transparent outline-none px-1 text-xs text-right font-medium"
                      />
                    </td>

                    {/* DISC. ON MRP (%) */}
                    {visibleColumns.discOnMrp && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          value={row.discOnMrp}
                          onChange={(e) => handleRowChange(row.id, 'discOnMrp', e.target.value)}
                          className="w-full bg-transparent outline-none px-1 text-xs text-center"
                        />
                      </td>
                    )}

                    {/* SIZE */}
                    <td className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={row.size}
                        onChange={(e) => handleRowChange(row.id, 'size', e.target.value)}
                        className="w-full bg-transparent outline-none px-1 text-xs text-center"
                      />
                    </td>

                    {/* QTY */}
                    <td className="p-1 border-r border-slate-200">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={row.qty}
                        onChange={(e) => handleRowChange(row.id, 'qty', e.target.value)}
                        className="w-full bg-transparent outline-none px-1 text-xs text-right font-bold text-slate-800"
                      />
                    </td>

                    {/* FREE QTY */}
                    <td className="p-1 border-r border-slate-200">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={row.freeQty}
                        onChange={(e) => handleRowChange(row.id, 'freeQty', e.target.value)}
                        className="w-full bg-transparent outline-none px-1 text-xs text-right text-slate-600"
                      />
                    </td>

                    {/* UNIT */}
                    <td className="p-1 border-r border-slate-200">
                      <div className="relative flex items-center">
                        <select
                          value={normalizeUnit(row.unit)}
                          onChange={(e) => handleRowChange(row.id, 'unit', e.target.value)}
                          className="w-full bg-transparent outline-none text-xs font-semibold text-slate-700 cursor-pointer pr-3 appearance-none"
                        >
                          {getAvailableUnits().map((u) => (
                            <option key={u.value} value={u.value}>
                              {u.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-3 h-3 text-slate-400 absolute right-0 pointer-events-none" />
                      </div>
                    </td>

                    {/* PRICE/UNIT */}
                    <td className="p-1 border-r border-slate-200">
                      <input
                        type="number"
                        value={row.pricePerUnit}
                        onChange={(e) => handleRowChange(row.id, 'pricePerUnit', e.target.value)}
                        className="w-full bg-transparent outline-none px-1 text-xs text-right font-semibold text-slate-800"
                      />
                    </td>

                    {/* DISCOUNT */}
                    {visibleColumns.discount && (
                      <>
                        <td className="p-1 border-r border-slate-200">
                          <input
                            type="text"
                            value={row.discountPercent}
                            onChange={(e) => handleRowChange(row.id, 'discountPercent', e.target.value)}
                            className="w-full bg-transparent outline-none px-1 text-xs text-center"
                          />
                        </td>
                        <td className="p-1 border-r border-slate-200">
                          <input
                            type="text"
                            value={row.discountAmount}
                            onChange={(e) => handleRowChange(row.id, 'discountAmount', e.target.value)}
                            className="w-full bg-transparent outline-none px-1 text-xs text-right"
                          />
                        </td>
                      </>
                    )}

                    {/* TAX */}
                    <td className="p-1 border-r border-slate-200">
                      <div className="relative flex items-center">
                        <select
                          value={row.taxPercent}
                          onChange={(e) => handleRowChange(row.id, 'taxPercent', e.target.value)}
                          className="w-full bg-transparent outline-none text-xs text-slate-700 cursor-pointer pr-3 appearance-none font-medium"
                        >
                          <option value="Select">Select</option>
                          {activeGstRates.map((rate) => (
                            <option key={rate} value={rate}>
                              {rate}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-3 h-3 text-slate-400 absolute right-0 pointer-events-none" />
                      </div>
                    </td>
                    <td className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={row.taxAmount}
                        onChange={(e) => handleRowChange(row.id, 'taxAmount', e.target.value)}
                        className="w-full bg-transparent outline-none px-1 text-xs text-right text-slate-700"
                      />
                    </td>

                    {/* AMOUNT */}
                    <td className="p-1 border-r border-slate-200 font-bold text-slate-900 text-right pr-2">
                      {row.amount || ''}
                    </td>

                    {/* ROW ACTION BUTTONS: Blue solid checkmark [✓] vs Delete [🗑️] */}
                    <td className="p-1 text-center align-middle">
                      {row.isConfirmed ? (
                        /* Once product is confirmed, show only delete button */
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.id)}
                          className="text-slate-400 hover:text-rose-600 transition p-1 rounded hover:bg-rose-50 cursor-pointer inline-flex items-center justify-center"
                          title="Delete row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        /* Before confirmation: solid blue tick button [✓] and clear [✕] */
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleConfirmRow(row.id)}
                            className="w-7 h-7 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white flex items-center justify-center cursor-pointer shadow-xs transition active:scale-95"
                            title="Confirm product and calculate"
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                          </button>

                          {row.item && (
                            <button
                              type="button"
                              onClick={() => handleClearOrRemoveRow(row.id)}
                              className="w-6 h-6 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer transition"
                              title="Clear item details"
                            >
                              <X className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* Table Footer: Total Row  */}
              <tfoot className="bg-[#f8fafc] border-t border-slate-200 text-xs font-bold text-slate-800">
                <tr>
                  {/* Under Barcode */}
                  <td className="p-2 border-r border-slate-200"></td>

                  {/* Under CATEGORY */}
                  {visibleColumns.itemCategory && (
                    <td className="p-2 border-r border-slate-200"></td>
                  )}

                  {/* Under ITEM: ADD ROW button and TOTAL label */}
                  <td className="p-2 border-r border-slate-200">
                    <div className="flex items-center gap-6">
                      <button
                        type="button"
                        onClick={handleAddRow}
                        className="bg-sky-50 border border-sky-400 text-sky-600 hover:bg-sky-100 font-bold px-3 py-1 rounded text-xs transition cursor-pointer"
                      >
                        ADD ROW
                      </button>
                      <span className="text-slate-700 uppercase tracking-wider font-extrabold text-[11px]">
                        TOTAL
                      </span>
                    </div>
                  </td>

                  {/* Under ITEM CODE */}
                  {visibleColumns.itemCode && (
                    <td className="p-2 border-r border-slate-200"></td>
                  )}

                  {/* Under HSN CODE */}
                  {visibleColumns.hsnSac && (
                    <td className="p-2 border-r border-slate-200"></td>
                  )}

                  {/* Under SERIAL NO. */}
                  <td className="p-2 border-r border-slate-200"></td>

                  {/* Under DESCRIPTION */}
                  {visibleColumns.description && (
                    <td className="p-2 border-r border-slate-200"></td>
                  )}

                  {/* Under COUNT: displays 0 */}
                  <td className="p-2 border-r border-slate-200 text-center font-bold">
                    {totalCountSum}
                  </td>

                  {/* Under BATCH NO. */}
                  <td className="p-2 border-r border-slate-200"></td>

                  {/* Under MODEL NO. */}
                  <td className="p-2 border-r border-slate-200"></td>

                  {/* Under EXP. DATE */}
                  <td className="p-2 border-r border-slate-200"></td>

                  {/* Under MFG. DATE */}
                  <td className="p-2 border-r border-slate-200"></td>

                  {/* Under MRP */}
                  <td className="p-2 border-r border-slate-200"></td>

                  {/* Under DISC. ON MRP */}
                  {visibleColumns.discOnMrp && (
                    <td className="p-2 border-r border-slate-200"></td>
                  )}

                  {/* Under SIZE */}
                  <td className="p-2 border-r border-slate-200"></td>

                  {/* Under QTY: displays total */}
                  <td className="p-2 border-r border-slate-200 text-right font-bold">
                    {totalQtySum}
                  </td>

                  {/* Under FREE QTY: displays total */}
                  <td className="p-2 border-r border-slate-200 text-right font-bold">
                    {totalFreeQtySum}
                  </td>

                  {/* Under UNIT */}
                  <td className="p-2 border-r border-slate-200"></td>

                  {/* Under PRICE/UNIT */}
                  <td className="p-2 border-r border-slate-200"></td>

                  {/* Under DISCOUNT: % and AMOUNT */}
                  {visibleColumns.discount && (
                    <>
                      <td className="p-2 border-r border-slate-200"></td>
                      <td className="p-2 border-r border-slate-200 text-right font-bold">
                        {totalDiscountSum.toFixed(2) === '0.00' ? '0' : totalDiscountSum.toFixed(2)}
                      </td>
                    </> 
                  )}

                  {/* Under TAX: % and AMOUNT */}
                  <td className="p-2 border-r border-slate-200"></td>
                  <td className="p-2 border-r border-slate-200 text-right font-bold">
                    {totalTaxSum.toFixed(2) === '0.00' ? '' : totalTaxSum.toFixed(2)}
                  </td>

                  {/* Under AMOUNT */}
                  <td className="p-2 border-r border-slate-200 text-right font-bold text-slate-900 pr-2">
                    {subTotal.toFixed(2) === '0.00' ? '' : subTotal.toFixed(2)}
                  </td>

                  {/* Under Action */}
                  <td className="p-2"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        

        {/* 5. BOTTOM ACTION & SUMMARY PANEL  */}
        <div className="flex flex-wrap items-start justify-between gap-6 pt-2">
          {/* Left Actions & Payment Type */}
          <div className="space-y-3">
            {/* Payment Type Input Box */}
            <div className="bg-[#f1f3f5] border border-slate-300 rounded p-2.5 w-52 space-y-1 shadow-2xs">
              <label className="block text-[11px] text-slate-500 font-medium">Payment Type</label>
              <div className="relative">
                <select
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none cursor-pointer pr-6 appearance-none"
                >
                  <option value="Cash">Cash</option>
                  <option value="Credit">Credit</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Bank Transfer">Bank Transfer</option>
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
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2 top-1.5 pointer-events-none" />
              </div>
            </div>

            {paymentType === 'Cheque' && (
              <div className="bg-[#f1f3f5] border border-slate-300 rounded p-2.5 w-52 space-y-1 shadow-2xs animate-in fade-in duration-150">
                <label className="block text-[11px] text-slate-500 font-medium">Cheque Reference No. *</label>
                <input
                  type="text"
                  placeholder="e.g. CHQ-982341"
                  value={chequeRefNo}
                  onChange={(e) => setChequeRefNo(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 font-mono"
                />
              </div>
            )}

            <button
              type="button"
              className="text-blue-600 hover:text-blue-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Payment type</span>
            </button>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDescriptionModal(true)}
                className="flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold px-3 py-1.5 rounded transition shadow-2xs cursor-pointer w-44"
              >
                <Plus className="w-3.5 h-3.5 text-slate-400" />
                <span>ADD DESCRIPTION</span>
              </button>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold px-3 py-1.5 rounded transition shadow-2xs cursor-pointer w-44"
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
                  if (e.target.files?.[0]) {
                    setAttachedImages([...attachedImages, e.target.files[0].name]);
                  }
                }}
              />

              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold px-3 py-1.5 rounded transition shadow-2xs cursor-pointer w-44"
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>ADD DOCUMENT</span>
              </button>
              <input
                ref={docInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    setAttachedDocs([...attachedDocs, e.target.files[0].name]);
                  }
                }}
              />
            </div>
          </div>

          {/* Right Totals Box */}
          <div className="w-80 space-y-2 text-xs font-medium text-slate-700">
            {/* Discount Row */}
            <div className="flex items-center justify-between">
              <span>Discount</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder=""
                  value={billDiscountPercent}
                  onChange={(e) => {
                    setBillDiscountPercent(e.target.value);
                    const p = parseFloat(e.target.value) || 0;
                    setBillDiscountAmount(((subTotal * p) / 100).toFixed(2));
                  }}
                  className="w-14 border border-slate-300 rounded px-1.5 py-0.5 text-right text-xs outline-none bg-white"
                />
                <span className="text-slate-400">%</span>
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
                  className="w-20 border border-slate-300 rounded px-1.5 py-0.5 text-right text-xs outline-none bg-white"
                />
              </div>
            </div>

            {/* Tax Row */}
            <div className="flex items-center justify-between">
              <span>Tax</span>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <select
                    value={taxType}
                    onChange={(e) => setTaxType(e.target.value)}
                    className="border border-slate-300 rounded px-2.5 py-0.5 text-xs outline-none bg-white cursor-pointer pr-5 appearance-none font-medium"
                  >
                    {activeGstRates.map((rate) => (
                      <option key={rate} value={rate}>
                        {rate}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1 top-1.5 pointer-events-none" />
                </div>
                <input
                  type="text"
                  readOnly
                  value={billTaxAmount ? billTaxAmount.toFixed(2) : ''}
                  className="w-20 border border-slate-300 rounded px-1.5 py-0.5 text-right text-xs bg-slate-50 text-slate-700 outline-none font-bold"
                />
              </div>
            </div>

            {/* Round Off Row */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={roundOff}
                  onChange={(e) => setRoundOff(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer accent-blue-600"
                />
                <span className="text-slate-600 font-semibold">Round Off</span>
              </label>

              <input
                type="text"
                readOnly
                value={roundOff ? roundOffDiff : '0.00'}
                className="w-20 border border-slate-300 rounded px-1.5 py-0.5 text-right text-xs bg-white text-slate-700 outline-none font-semibold"
              />
            </div>

            {/* Total Row */}
            <div className="flex items-center justify-between pt-1">
              <span className="font-bold text-slate-800 text-sm">Total</span>
              <input
                type="text"
                readOnly
                value={finalTotal()}
                className="w-40 border border-slate-300 rounded px-3 py-1.5 text-right text-sm font-bold text-slate-900 bg-white outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 6. BOTTOM ACTION BAR */}
      <div className="bg-white border-t border-slate-200 px-6 py-3 flex items-center justify-end gap-3 shrink-0 shadow-md">
        {/* Share Button with Dropdown Chevron */}
        <div className="relative inline-flex rounded shadow-2xs">
          <button
            type="button"
            onClick={() => setShowShareMenu(!showShareMenu)}
            className="bg-white border border-slate-300 text-blue-600 font-bold text-xs px-4 py-2 rounded-l hover:bg-slate-50 transition cursor-pointer flex items-center gap-1.5"
          >
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={() => setShowShareMenu(!showShareMenu)}
            className="bg-white border-t border-b border-r border-slate-300 text-blue-600 px-2 py-2 rounded-r hover:bg-slate-50 transition cursor-pointer"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {showShareMenu && (
            <div className="absolute right-0 bottom-full mb-1 bg-white border border-slate-200 rounded shadow-lg py-1 w-36 text-xs z-50">
              <button
                type="button"
                className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-700 flex items-center gap-2 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-blue-500" />
                <span>WhatsApp</span>
              </button>
              <button
                type="button"
                className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-700 flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-500" />
                <span>Print PDF</span>
              </button>
            </div>
          )}
        </div>

        {/* Save Button */}
        <button
          type="button"
          onClick={async () => {
            if (isSaving) return;
            // Party is mandatory and must be an existing party of this firm.
            const partyCheck = requireParty({
              partyId: currentTab.partyId,
              partyName,
              kind: isPurchaseReturn ? 'supplier' : 'customer',
            });
            if (!partyCheck.ok) return;
            const tot = parseFloat(finalTotal()) || 0;
            const rec = parseFloat(receivedAmount) || tot;
            const defaultPrefix = isPurchaseReturn ? 'DN' : 'CN';
            const configuredPrefix = isPurchaseReturn
              ? (settingsStorage.getSetting('prefixes', {})?.debitNote || 'DN')
              : (settingsStorage.getSetting('prefixes', {})?.creditNote || 'CN');
            const previewPrefix = currentTab.returnPrefix;
            const docNumber = previewPrefix !== undefined && /^\d+$/.test(String(returnNo || '').trim())
              ? `${previewPrefix}${String(returnNo).trim().padStart(currentTab.returnPad || (isPurchaseReturn ? 4 : 3), '0')}`
              : (String(returnNo).startsWith(`${configuredPrefix}-`) || String(returnNo).startsWith(`${defaultPrefix}-`)
                ? String(returnNo)
                : `${configuredPrefix}-${String(returnNo || '1').padStart(isPurchaseReturn ? 4 : 3, '0')}`);
            const noteRecord = {
              id: currentTab.originalRecordId || editData?.id || undefined,
              isNewDocument: !(currentTab.originalRecordId || editData?.id),
              autoNumber: numberIsAuto,
                returnNo: docNumber,
                refNo: docNumber,
                docNo: docNumber,
                ...(isPurchaseReturn ? { debitNoteNo: docNumber } : { creditNoteNo: docNumber }),
                date: creditNoteDate || '13/10/2026',
                time: creditNoteTime || '09:54 AM',
                partyName: partyCheck.partyName,
                party: partyCheck.partyName,
                partyId: partyCheck.partyId,
                categoryName: 'General',
                type: noteTitle,
                total: tot,
                receivedPaid: rec,
                balance: Math.max(0, tot - rec),
                status: rec >= tot && tot > 0 ? 'Paid' : (rec > 0 ? 'Partial' : 'Unpaid'),
                paymentType,
                chequeRefNo: paymentType === 'Cheque' ? chequeRefNo : '',
                phone: phoneNo,
                invoiceNumber,
                invoiceDate,
                originalInvoiceId: currentTab.originalInvoiceId || undefined,
                originalInvoiceNo: currentTab.originalInvoiceId ? invoiceNumber : undefined,
                rows: rows.filter((r) => r.item.trim() !== '')
              };
              if (!isPurchaseReturn && currentTab.originalInvoiceId) {
                const sourceInvoice = salesStorage.getAllSaleInvoices().find((i) => String(i.id) === String(currentTab.originalInvoiceId));
                if (sourceInvoice) {
                  const others = salesStorage.getSaleReturns().filter((r) => String(r.id) !== String(noteRecord.id || ''));
                  const qtyErrors = validateReturnQuantities(noteRecord.rows, sourceInvoice, others);
                  if (qtyErrors.length > 0) {
                    alert(`Cannot save this return:\n\n• ${qtyErrors.join('\n• ')}`);
                    return;
                  }
                }
              }
              if (isSaving) return;
              setIsSaving(true);
              try {
                if (isPurchaseReturn) {
                  await salesStorage.savePurchaseReturn(noteRecord);
                } else {
                  await salesStorage.saveSaleReturn(noteRecord);
                }
                if (tabs.length > 1) {
                  alert(`${noteTitle} ${noteRecord.refNo} saved successfully!`);
                  const remaining = tabs.filter((t) => t.id !== currentTab.id);
                  setTabs(remaining);
                  setActiveTabId(remaining[remaining.length - 1].id);
                } else {
                  if (isPurchaseReturn) salesStorage.clearDebitNoteDraftTabs();
                  else salesStorage.clearCreditNoteDraftTabs();
                  if (onSave) onSave(noteRecord);
                  else if (onClose) onClose();
                }
              } catch (err) {
                if (isPartySelectionError(err)) {
                  notifyPartyError(partyErrorMessage(err));
                  return;
                }
                console.error(`Failed to save ${noteTitle.toLowerCase()}:`, err);
                alert(`${noteTitle} not saved.\n\n${describeSaveError(err)}`);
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

      {/* FLOATING ITEM DROPDOWN POPOVER VIA PORTAL */}
      {activeItemDropdown &&
        createPortal(
          (() => {
            const activeRow = rows.find((r) => r.id === activeItemDropdown.rowId);
            if (!activeRow) return null;

            const rect = activeItemDropdown.rect;
            const popoverWidth = Math.min(760, typeof window !== 'undefined' ? window.innerWidth - 32 : 760);
            const popoverHeight = 300;
            const margin = 8;

            let left = rect.left;
            if (left + popoverWidth > window.innerWidth - margin) {
              left = Math.max(margin, window.innerWidth - popoverWidth - margin);
            }
            if (left < margin) left = margin;

            let top = rect.bottom + 4;
            if (top + popoverHeight > window.innerHeight - margin) {
              top = Math.max(margin, rect.top - popoverHeight - 4);
            }

            const currentGodown = (activeRow.godown || selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
            const itemQuery = (activeRow.item || '').trim().toLowerCase();
            const godownCatalog = getCatalogItemsForGodown(currentGodown, { onlyInStock: false }).map((itm) => {
              const baseStock = Number(itm.stockInGodown !== undefined ? itm.stockInGodown : itm.stock) || 0;
              const itmName = (itm.name || '').trim().toLowerCase();
              const itmCode = (itm.code || '').trim().toLowerCase();

              let usedInGrid = 0;
              for (const r of rows) {
                if (!r || String(r.id) === String(activeRow.id)) continue;
                if (!r.item && !r.itemCode) continue;

                const rGodown = (r.godown || selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
                if (rGodown.toLowerCase() !== currentGodown.toLowerCase()) continue;

                const rName = (r.item || '').trim().toLowerCase();
                const rCode = (r.itemCode || '').trim().toLowerCase();
                const isMatch =
                  (itm.id && (String(r.itemId) === String(itm.id) || String(r.productId) === String(itm.id))) ||
                  (itmCode && rCode && itmCode === rCode) ||
                  (itmName && rName && itmName === rName) ||
                  (itmName && rName && (itmName.startsWith(rName) || rName.startsWith(itmName)));

                if (isMatch) {
                  usedInGrid += (parseFloat(r.qty) || 0) + (parseFloat(r.freeQty) || 0);
                }
              }
              const liveRemaining = baseStock + usedInGrid;
              return {
                ...itm,
                baseStock,
                usedInGrid,
                stock: liveRemaining,
                stockInGodown: liveRemaining,
                stockColor: liveRemaining > 0 ? 'text-emerald-600' : 'text-rose-500',
              };
            });
            const selectedCat = (activeRow.itemCategory || activeRow.category || 'ALL').trim();
            const hasCategoryFilter = selectedCat && selectedCat.toUpperCase() !== 'ALL';

            // Filter by selected category first
            let categoryFilteredItems = godownCatalog;
            if (hasCategoryFilter) {
              categoryFilteredItems = godownCatalog.filter((itm) => {
                const itmCat = (itm.category || itm.itemCategory || '').trim().toLowerCase();
                return itmCat === selectedCat.toLowerCase();
              });
            }

            // Filter by typed text across name, code, category, HSN, etc.
            let filteredItems = categoryFilteredItems;
            if (itemQuery) {
              const q = itemQuery.toLowerCase();
              filteredItems = categoryFilteredItems.filter((itm) =>
                (itm.name && itm.name.toLowerCase().includes(q)) ||
                (itm.code && itm.code.toLowerCase().includes(q)) ||
                (itm.category && itm.category.toLowerCase().includes(q)) ||
                (itm.hsn && itm.hsn.toLowerCase().includes(q)) ||
                (itm.description && itm.description.toLowerCase().includes(q))
              );
            }

            return (
              <div
                id="item-suggestions-popover"
                style={{
                  position: 'fixed',
                  top: `${top}px`,
                  left: `${left}px`,
                  width: `${popoverWidth}px`,
                  zIndex: 9999,
                }}
                className="bg-white border border-slate-200 rounded-lg shadow-2xl p-2.5 font-sans text-xs animate-in fade-in duration-100 z-[9999] pointer-events-auto"
              >
                <div className="flex items-center justify-between gap-2 mb-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const rawName = (activeRow.item || '').trim();
                        setPendingNewItemRowId(activeRow.id);
                        setPendingNewItemName(rawName);
                        setActiveItemDropdown(null);
                        setIsAddItemModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded font-bold cursor-pointer text-xs border border-blue-200/80 transition shadow-2xs whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add "{activeRow.item?.trim() || 'New Item'}"</span>
                    </button>
                    <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded border border-slate-200 whitespace-nowrap">
                      Godown: <span className="text-slate-800 font-bold">{currentGodown}</span>
                    </span>

                    {/* Category Filter Selector in Popover */}
                    <div className="inline-flex items-center gap-1 bg-white hover:bg-slate-50 rounded px-2 py-1 border border-slate-200 transition shadow-2xs whitespace-nowrap">
                      <span className="text-[11px] font-semibold text-slate-500">Category:</span>
                      <select
                        value={selectedCat}
                        onChange={(e) => {
                          const newCat = e.target.value;
                          handleRowChange(activeRow.id, 'itemCategory', newCat);
                          handleRowChange(activeRow.id, 'category', newCat);
                        }}
                        className="text-[11px] font-bold text-blue-700 bg-transparent outline-none cursor-pointer"
                      >
                        <option value="ALL">ALL Categories ({godownCatalog.length})</option>
                        {(availableCategories || []).map((c) => {
                          const count = godownCatalog.filter(
                            (itm) => (itm.category || itm.itemCategory || '').trim().toLowerCase() === c.name.trim().toLowerCase()
                          ).length;
                          return (
                            <option key={c.id || c.name} value={c.name}>
                              {c.name} {count > 0 ? `(${count})` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(itemQuery || hasCategoryFilter) && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          if (itemQuery) handleRowChange(activeRow.id, 'item', '');
                          if (hasCategoryFilter) {
                            handleRowChange(activeRow.id, 'itemCategory', 'ALL');
                            handleRowChange(activeRow.id, 'category', 'ALL');
                          }
                        }}
                        className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-0.5 rounded transition whitespace-nowrap"
                      >
                        Show All ({godownCatalog.length})
                      </button>
                    )}
                    <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded whitespace-nowrap">
                      {filteredItems.length} Products
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setActiveItemDropdown(null)}
                      className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1 rounded cursor-pointer transition"
                      title="Close"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(240px, 1fr) 115px 115px 95px 110px',
                    gap: '8px',
                    alignItems: 'center',
                  }}
                  className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 py-2 px-3 uppercase tracking-wider rounded-t select-none"
                >
                  <span className="truncate">ITEM / DETAILS</span>
                  <span className="text-right whitespace-nowrap">SALE PRICE</span>
                  <span className="text-right whitespace-nowrap">PURCHASE PRICE</span>
                  <span className="text-right whitespace-nowrap">MFG COST</span>
                  <span className="text-right whitespace-nowrap" title={`Stock in ${currentGodown}`}>STOCK</span>
                </div>

                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {filteredItems.map((itm, idx) => (
                    <div
                      key={idx}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelectItem(activeRow.id, itm)}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'minmax(240px, 1fr) 115px 115px 95px 110px',
                        gap: '8px',
                        alignItems: 'center',
                      }}
                      className="py-2.5 px-3 hover:bg-blue-50/80 cursor-pointer transition group"
                    >
                      <div className="flex flex-col min-w-0 pr-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-800 text-[12px] group-hover:text-blue-600 transition truncate max-w-[220px]">
                            {itm.name}
                          </span>
                          {itm.category && (
                            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200/80 whitespace-nowrap">
                              {itm.category}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono flex items-center gap-2 mt-0.5 flex-wrap">
                          {itm.code && <span>Code: <span className="text-slate-700 font-semibold">{itm.code}</span></span>}
                          {itm.hsn && <span>HSN: <span className="text-slate-700">{itm.hsn}</span></span>}
                          <span className="text-slate-500">Unit: <span className="font-semibold text-slate-700">{itm.unit || 'NOS'}</span></span>
                        </div>
                      </div>
                      <div className="text-right font-bold text-slate-900 text-xs">
                        ₹ {Number(itm.salePrice ?? 0).toFixed(2)}
                      </div>
                      <div className="text-right font-semibold text-slate-700 text-xs">
                        ₹ {Number(itm.purchasePrice ?? 0).toFixed(2)}
                      </div>
                      <div className="text-right text-slate-500 text-xs">
                        {itm.mfgCost && Number(itm.mfgCost) > 0 ? `₹ ${Number(itm.mfgCost).toFixed(2)}` : '—'}
                      </div>
                      <div className="flex justify-end">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                            Number(itm.stockInGodown ?? itm.stock) > 0
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-600 border border-rose-200'
                          }`}
                          title={`Stock in ${currentGodown}: ${itm.stockInGodown ?? itm.stock}`}
                        >
                          <span>{itm.stockInGodown ?? itm.stock}</span>
                          <span className="text-[9px] font-medium opacity-80">{itm.unit || 'Nos'}</span>
                        </span>
                      </div>
                    </div>
                  ))}
                  {filteredItems.length === 0 && (
                    <div className="py-4 text-center text-slate-400 font-medium">
                      <div>
                        No matching items found
                        {hasCategoryFilter ? ` in category "${selectedCat}"` : ''}
                        {activeRow.item ? ` for "${activeRow.item}"` : ''}
                      </div>
                      <div className="flex items-center justify-center gap-2 mt-2">
                        {hasCategoryFilter && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              handleRowChange(activeRow.id, 'itemCategory', 'ALL');
                              handleRowChange(activeRow.id, 'category', 'ALL');
                            }}
                            className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-xs cursor-pointer border border-blue-200"
                          >
                            Show All Categories ({godownCatalog.length})
                          </button>
                        )}
                        {itemQuery && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleRowChange(activeRow.id, 'item', '')}
                            className="px-2.5 py-1 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 font-bold text-xs cursor-pointer"
                          >
                            Clear Typed Search
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })(),
          document.body
        )}

      {/* COLUMN CUSTOMIZE POPOVER VIA PORTAL */}
      {showColumnDropdown && columnDropdownRect &&
        createPortal(
          (() => {
            const popoverHeight = 280;
            let top = columnDropdownRect.bottom + 6;
            if (top + popoverHeight > window.innerHeight - 8) {
              top = Math.max(8, columnDropdownRect.top - popoverHeight - 6);
            }
            return (
              <div
                ref={columnDropdownRef}
                style={{
                  position: 'fixed',
                  top: `${top}px`,
                  right: `${Math.max(12, window.innerWidth - columnDropdownRect.right)}px`,
                }}
                className="bg-white border border-slate-200 rounded-lg shadow-2xl z-[9999] p-3.5 w-52 text-left space-y-2.5 font-normal text-xs normal-case animate-in fade-in duration-100 pointer-events-auto"
              >
                <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={visibleColumns.itemCategory}
                    onChange={(e) =>
                      setVisibleColumns({ ...visibleColumns, itemCategory: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
                  />
                  <span className="font-medium text-slate-800">Item Category</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={visibleColumns.itemCode}
                    onChange={(e) =>
                      setVisibleColumns({ ...visibleColumns, itemCode: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
                  />
                  <span className="font-medium text-slate-800">Item Code</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={visibleColumns.hsnSac}
                    onChange={(e) =>
                      setVisibleColumns({ ...visibleColumns, hsnSac: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
                  />
                  <span className="font-medium text-slate-800">HSN/SAC Code</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={visibleColumns.description}
                    onChange={(e) =>
                      setVisibleColumns({ ...visibleColumns, description: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
                  />
                  <span className="font-medium text-slate-800">Description</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={visibleColumns.discount}
                    onChange={(e) =>
                      setVisibleColumns({ ...visibleColumns, discount: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
                  />
                  <span className="font-medium text-slate-800">Discount</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={visibleColumns.discOnMrp}
                    onChange={(e) =>
                      setVisibleColumns({ ...visibleColumns, discOnMrp: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
                  />
                  <span className="font-medium text-slate-800">Disc. on MRP (%)</span>
                </label>

                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowColumnDropdown(false);
                      setShowSettingsModal(true);
                    }}
                    className="flex items-center gap-2 text-blue-600 hover:text-blue-700 font-semibold cursor-pointer w-full text-xs"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>More Settings</span>
                  </button>
                </div>
              </div>
            );
          })(),
          document.body
        )}

      {/* PRICE TAX TYPE DROPDOWN VIA PORTAL */}
      {showPriceTaxDropdown && priceTaxDropdownRect &&
        createPortal(
          (() => {
            const popoverWidth = 112;
            let left = priceTaxDropdownRect.left + priceTaxDropdownRect.width / 2 - popoverWidth / 2;
            if (left < 8) left = 8;
            if (left + popoverWidth > window.innerWidth - 8) {
              left = window.innerWidth - popoverWidth - 8;
            }
            let top = priceTaxDropdownRect.bottom + 4;
            if (top + 80 > window.innerHeight - 8) {
              top = Math.max(8, priceTaxDropdownRect.top - 74);
            }
            return (
              <div
                ref={priceTaxDropdownRef}
                style={{
                  position: 'fixed',
                  top: `${top}px`,
                  left: `${left}px`,
                }}
                className="bg-white border border-slate-200 rounded-md shadow-xl z-[9999] py-1 w-28 text-left normal-case animate-in fade-in duration-100 pointer-events-auto"
              >
                <button
                  type="button"
                  onClick={() => {
                    handlePriceTaxTypeChange('Without Tax');
                    setShowPriceTaxDropdown(false);
                  }}
                  className={`w-full px-2.5 py-1.5 text-xs text-left flex items-center justify-between hover:bg-blue-50 cursor-pointer ${
                    priceTaxType === 'Without Tax'
                      ? 'font-bold text-blue-600 bg-blue-50/50'
                      : 'text-slate-700 font-normal'
                  }`}
                >
                  <span>Without Tax</span>
                  {priceTaxType === 'Without Tax' && <Check className="w-3 h-3 stroke-[3]" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handlePriceTaxTypeChange('With Tax');
                    setShowPriceTaxDropdown(false);
                  }}
                  className={`w-full px-2.5 py-1.5 text-xs text-left flex items-center justify-between hover:bg-blue-50 cursor-pointer ${
                    priceTaxType === 'With Tax'
                      ? 'font-bold text-blue-600 bg-blue-50/50'
                      : 'text-slate-700 font-normal'
                  }`}
                >
                  <span>With Tax</span>
                  {priceTaxType === 'With Tax' && <Check className="w-3 h-3 stroke-[3]" />}
                </button>
              </div>
            );
          })(),
          document.body
        )}

      {/* POPUP: ADD DESCRIPTION MODAL */}
      {showDescriptionModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center px-4 py-3 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-slate-800 text-sm">Add Description</h3>
              <button
                type="button"
                onClick={() => setShowDescriptionModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <textarea
                rows={4}
                value={descriptionText}
                onChange={(e) => setDescriptionText(e.target.value)}
                placeholder="Enter notes or additional description for this credit note..."
                className="w-full border border-slate-300 rounded p-2.5 text-xs text-slate-800 outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 bg-slate-50 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowDescriptionModal(false)}
                className="px-4 py-1.5 rounded text-xs font-semibold text-slate-600 hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setShowDescriptionModal(false)}
                className="px-4 py-1.5 rounded text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP: CALCULATOR MODAL */}
      <QuickCalculatorModal isOpen={showCalculator} onClose={() => setShowCalculator(false)} />

      {/* POPUP: MORE SETTINGS MODAL */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center px-4 py-3 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <Settings className="w-4 h-4 text-blue-600" />
                Credit Note Table & Print Settings
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-4 text-xs">
              <div>
                <h4 className="font-bold text-slate-700 mb-2">Visible Table Columns</h4>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries({
                    itemCategory: 'Item Category',
                    itemCode: 'Item Code',
                    hsnSac: 'HSN/SAC Code',
                    description: 'Description',
                    discount: 'Discount',
                    discOnMrp: 'Disc. on MRP (%)'
                  }).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer p-1.5 rounded hover:bg-slate-50 border border-slate-100">
                      <input
                        type="checkbox"
                        checked={visibleColumns[key]}
                        onChange={(e) => setVisibleColumns({ ...visibleColumns, [key]: e.target.checked })}
                        className="rounded text-blue-600 accent-blue-600 cursor-pointer"
                      />
                      <span className="font-medium text-slate-800">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <h4 className="font-bold text-slate-700 mb-2">Additional Options</h4>
                <div className="space-y-1.5 text-slate-600">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" defaultChecked className="accent-blue-600 rounded" />
                    <span>Auto calculate taxes on selection</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" defaultChecked className="accent-blue-600 rounded" />
                    <span>Add empty row on product confirmation</span>
                  </label>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 bg-slate-50 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-1.5 rounded text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ADD ITEM MODAL DIALOG */}
      <AddItemModalDialog
        isOpen={isAddItemModalOpen}
        initialName={pendingNewItemName}
        targetGodown={selectedGodown || 'Main Godown'}
        onClose={() => {
          setIsAddItemModalOpen(false);
          setPendingNewItemRowId(null);
        }}
        onSave={(newItem) => {
          if (pendingNewItemRowId) {
            handleRowChange(pendingNewItemRowId, 'item', newItem.name);
            handleRowChange(pendingNewItemRowId, 'itemCode', newItem.code || '');
            if (newItem.hsn) handleRowChange(pendingNewItemRowId, 'hsn', newItem.hsn);
            if (newItem.unit && newItem.unit !== 'NONE') handleRowChange(pendingNewItemRowId, 'unit', newItem.unit);
            if (newItem.salesPrice) {
              const rawPrice = String(newItem.salesPrice).replace(/[^0-9.]/g, '');
              handleRowChange(pendingNewItemRowId, 'pricePerUnit', rawPrice);
            }
            if (newItem.taxRate && newItem.taxRate !== 'None') {
              handleRowChange(pendingNewItemRowId, 'taxPercent', newItem.taxRate);
            }
          }
          setIsAddItemModalOpen(false);
          setPendingNewItemRowId(null);
        }}
      />
      {/* ADD NEW PARTY / CUSTOMER POPUP MODAL */}
      {partyPopup}
      <ItemSelectPopup
        isOpen={itemPopupRowId !== null}
        godown={selectedGodown}
        onClose={() => setItemPopupRowId(null)}
        onSelect={(itm) => {
          if (itemPopupRowId !== null) handleSelectItem(itemPopupRowId, itm);
        }}
        onCreateNew={settingsStorage.getSetting('blockNewItemsTxn', false) ? undefined : (name) => {
          const rowId = itemPopupRowId;
          setItemPopupRowId(null);
          setPendingNewItemRowId(rowId);
          setPendingNewItemName(name || '');
          setIsAddItemModalOpen(true);
        }}
      />
      <PartyModalDialog
        isOpen={showAddPartyModal}
        mode="add"
        formData={addPartyForm}
        setFormData={setAddPartyForm}
        onClose={() => setShowAddPartyModal(false)}
        onSave={handleSaveNewParty}
        onOpenSettings={() => {
          setShowAddPartyModal(false);
        }}
      />
    </div>
  );
}

export default withDraftScope(CreateCreditNoteFull, { key: (p) => (p.mode === 'purchase-return' ? 'debitNote' : 'creditNote'), clearDraft: (p) => (p.mode === 'purchase-return' ? salesStorage.clearDebitNoteDraftTabs() : salesStorage.clearCreditNoteDraftTabs()) });
