import {
  Calculator,
  Camera,
  ChevronDown,
  FileText,
  Settings,
  X
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useActiveGstRates, getTaxRateNumber, INDIAN_STATES } from '../../../data/taxRates';
import useDocumentNumberPreview from '../../../hooks/useDocumentNumberPreview';
import useGodowns from '../../../hooks/useGodowns';
import useBankAccounts from '../../../hooks/useBankAccounts';
import { encodeBankAccountMode, extractAccountIdFromPaymentMode, formatBankAccountLabel } from '../../../utils/paymentModes';
import { createEmptyRow } from '../../../hooks/useVoucherRows';
import {
  formatToTimeInput,
  getCurrentLocalDateString,
  getCurrentLocalTimeString,
} from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import partiesStorage from '../../../utils/partiesStorage';
import { IMPORT_TYPES } from '../../../utils/documentExtras';
import settingsStorage from '../../../utils/settingsStorage';
import withDraftScope, { useUnsavedTabs } from '../../common/withDraftScope';
import salesStorage, { describeSaveError, isMockDraftRow, sanitizeDraftRows } from '../../../utils/salesStorage';
import { isPartySelectionError, notifyPartyError, partyErrorMessage, requireParty } from '../../../utils/partyValidation';
import { ensureUniqueTabNumbers, extractTabNumber, getNextUniqueTabNumber } from '../../../utils/tabUtils';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import AppDatePicker from '../../common/AppDatePicker';
import DocumentNumberHint from '../../common/DocumentNumberHint';
import { usePartySelectPopup } from '../../common/MasterSelectPopup';
import QuickCalculatorModal from '../../common/QuickCalculatorModal';
import TransactionGrid from '../../common/TransactionGrid';

const createInitialPurchaseTab = (id, num = '1') => {
  const today = getCurrentLocalDateString();
  const time = getCurrentLocalTimeString();
  const offset = Math.max(0, (parseInt(num, 10) || 1) - 1);
  const nextBillNumber = salesStorage.getNextPurchaseBillNumber
    ? salesStorage.getNextPurchaseBillNumber(offset)
    : `PUR-${String(num).padStart(4, '0')}`;
  return {
    id,
    name: `Purchase #${num}`,
    partyName: '',
    phoneNo: '',
    billingAddress: '',
    shippingAddress: '',
    poNo: '',
    poDate: '',
    billNumber: nextBillNumber,
    autoNumber: true,
    billDate: today,
    billTime: time,
    paymentTerms: 'Due on Receipt',
    dueDate: today,
    stateOfSupply: 'Select',
    reverseCharge: false,
    importType: '',
    selectedGodown: 'Main Godown',
    categoryName: 'General Purchase',
    category: 'General Purchase',
    rows: [
      createEmptyRow(1, 'Without Tax'),
      createEmptyRow(2, 'Without Tax'),
    ],
    chequeRefNo: '',
    paymentType: 'Cash',
    billDiscountPercent: '',
    billDiscountAmount: '',
    taxType: 'None',
    roundOff: true,
    roundOffValue: '',
    terms: '',
    showTermsInput: false,
    showDescriptionInput: false,
    description: '',
    paidAmount: '',
    paidAmountTouched: false,
    attachedImages: [],
    attachedDocs: [],
  };
};

const createPurchaseTabFromExisting = (data, id = 1) => {
  const isDuplicate = Boolean(data.isDuplicate);
  const isConv = Boolean(data.isConversion || data.isFromPO || isDuplicate);
  const docNo = isConv ? '' : (data.billNumber || data.billNo || '');
  const tabName = isDuplicate
    ? `Duplicate Bill (${data.duplicateOf || 'New'})`
    : (isConv ? `Convert PO to Bill (${data.poNo || 'Draft'})` : (docNo ? `Edit ${docNo}` : `Purchase #${id}`));

  const rawRows = Array.isArray(data.rows) && data.rows.length > 0
    ? data.rows
    : (Array.isArray(data.items) && data.items.length > 0 ? data.items : []);

  const cleanRows = sanitizeDraftRows(rawRows.filter((r) => !isMockDraftRow(r)));

  const finalRows = cleanRows.length > 0
    ? cleanRows
    : [createEmptyRow(1, 'Without Tax'), createEmptyRow(2, 'Without Tax')];

  const assignedBillNumber = docNo || (salesStorage.getNextPurchaseBillNumber ? salesStorage.getNextPurchaseBillNumber(Math.max(0, id - 1)) : `PUR-${String(id).padStart(4, '0')}`);

  return {
    id,
    name: tabName,
    partyName: data.partyName || data.party || '',
    partyId: data.partyId || null,
    phoneNo: data.phoneNo || data.phone || '',
    billingAddress: data.billingAddress || data.address || '',
    shippingAddress: data.shippingAddress || '',
    poNo: data.poNo || '',
    poDate: data.poDate || '',
    billNumber: assignedBillNumber,
    billDate: data.date || data.billDate || getCurrentLocalDateString(),
    billTime: data.time || data.billTime ? formatToTimeInput(data.time || data.billTime) : getCurrentLocalTimeString(),
    paymentTerms: data.paymentTerms || 'Due on Receipt',
    dueDate: data.dueDate || getCurrentLocalDateString(),
    stateOfSupply: data.stateOfSupply || 'Select',
    reverseCharge: Boolean(data.reverseCharge),
    importType: data.importType || '',
    selectedGodown: data.selectedGodown || data.godown || 'Main Godown',
    categoryName: data.categoryName || data.category || 'General Purchase',
    category: data.categoryName || data.category || 'General Purchase',
    rows: finalRows,
    paymentType: data.paymentType || data.paymentMode || 'Cash',
    chequeRefNo: data.chequeRefNo || '',
    billDiscountPercent: String(data.billDiscountPercent || ''),
    billDiscountAmount: String(data.billDiscountAmount || ''),
    taxType: data.taxType || 'None',
    roundOff: data.roundOff !== false,
    roundOffValue: data.roundOffValue || '',
    terms: data.terms || '',
    showTermsInput: Boolean(data.terms),
    showDescriptionInput: Boolean(data.description),
    description: data.description || '',
    paidAmount: data.receivedPaid !== undefined && data.receivedPaid !== null ? String(data.receivedPaid) : (data.paidAmount !== undefined ? String(data.paidAmount) : ''),
    paidAmountTouched: data.receivedPaid !== undefined || data.paidAmount !== undefined,
    attachedImages: Array.isArray(data.attachedImages) ? data.attachedImages : [],
    attachedDocs: Array.isArray(data.attachedDocs) ? data.attachedDocs : [],
    isConversion: isConv,
    sourceDocType: data.sourceDocType || (data.isFromPO ? 'purchase-order' : null),
    sourceDocId: data.sourceDocId || (data.isFromPO ? data.id : null),
    isEditing: !isConv && Boolean(data.id || docNo),
    originalRecordId: isConv ? null : data.id,
  };
};

function CreatePurchaseBillFull({ onClose, onSave, editData = null }) {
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

  const effectiveEditData = editData || salesStorage.getActiveEditPurchase();

  // Tabs management (#1, #2...) with independent per-tab state
  const [tabs, setTabs] = useState(() => {
    if (effectiveEditData) {
      return [createPurchaseTabFromExisting(effectiveEditData, 1)];
    }
    const saved = ensureUniqueTabNumbers(salesStorage.getPurchaseDraftTabs(), 'Purchase #');
    if (saved && Array.isArray(saved) && saved.length > 0) {
      return saved.map((t, idx) => {
        let bNo = t.billNumber;
        if (!t.isEditing && !bNo) {
          const tabNum = extractTabNumber(t) || (idx + 1);
          const offset = Math.max(0, tabNum - 1);
          bNo = salesStorage.getNextPurchaseBillNumber
            ? salesStorage.getNextPurchaseBillNumber(offset)
            : `PUR-${String(tabNum).padStart(4, '0')}`;
        }
        return {
          ...t,
          billNumber: bNo || '',
        };
      });
    }
    return [createInitialPurchaseTab(1, '1')];
  });
  const [activeTabId, setActiveTabId] = useState(() => (tabs && tabs[0]?.id) || 1);

  // Synchronize draft tabs to storage for persistence
  useUnsavedTabs(tabs);
  useEffect(() => {
    // A saved bill being edited is never a draft.
    if (!effectiveEditData && tabs && tabs.length > 0) {
      salesStorage.savePurchaseDraftTabs(tabs);
    }
  }, [tabs, effectiveEditData]);

  // Current active tab object
  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0] || createInitialPurchaseTab(1, '1');

  // Generic updater scoped to active tab
  const updateCurrentTab = (updates) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === currentTab.id ? { ...t, ...updates } : t))
    );
  };

  // Dynamic parties from centralized storage
  const [partiesList, setPartiesList] = useState(() => partiesStorage.getParties());

  useEffect(() => {
    const handlePartiesUpdate = () => {
      setPartiesList(partiesStorage.getParties());
    };
    window.addEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
    return () => window.removeEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
  }, []);

  // Form field getters from currentTab
  const {
    partyName = '',
    phoneNo = '',
    poNo = '',
    poDate = '',
    billNumber = '',
    billDate = getCurrentLocalDateString(),
    billTime = getCurrentLocalTimeString(),
    paymentTerms = 'Due on Receipt',
    dueDate = getCurrentLocalDateString(),
    stateOfSupply = 'Select',
    selectedGodown = 'Main Godown',
    categoryName = 'General Purchase',
    rows = [],
    paymentType = 'Cash',
    chequeRefNo = '',
    billDiscountPercent = '',
    billDiscountAmount = '',
    taxType = 'None',
    roundOff = true,
    roundOffValue = '',
    terms = '',
    showTermsInput = false,
    showDescriptionInput = false,
    description = '',
    billingAddress = '',
    shippingAddress = '',
    paidAmount = '',
    paidAmountTouched = false,
    attachedImages = [],
    attachedDocs = [],
  } = currentTab;

  // Setters routing to current active tab
  const setPartyName = (val) => updateCurrentTab({ partyName: val });
  const setPhoneNo = (val) => updateCurrentTab({ phoneNo: val });
  const setBillingAddress = (val) => updateCurrentTab({ billingAddress: val });
  const setShippingAddress = (val) => updateCurrentTab({ shippingAddress: val });
  const setPaidAmount = (val) => updateCurrentTab({ paidAmount: val, paidAmountTouched: true });
  const setAttachedImages = (val) =>
    updateCurrentTab({ attachedImages: typeof val === 'function' ? val(attachedImages) : val });
  const setAttachedDocs = (val) =>
    updateCurrentTab({ attachedDocs: typeof val === 'function' ? val(attachedDocs) : val });
  const setPoNo = (val) => updateCurrentTab({ poNo: val });
  const setPoDate = (val) => updateCurrentTab({ poDate: val });
  const setBillNumber = (val) => updateCurrentTab({ billNumber: val, autoNumber: false });

  // New bills (including PO conversions) show the server's next number until the user types their own
  // (for example the supplier's bill number).
  const numberIsAuto = !currentTab.originalRecordId && currentTab.autoNumber !== false;
  useDocumentNumberPreview({
    docType: 'PURCHASE_BILL',
    enabled: numberIsAuto,
    offset: Math.max(0, tabs.filter((t) => !t.originalRecordId).findIndex((t) => t.id === currentTab.id)),
    tabKey: currentTab.id,
    onPreview: (next) => {
      if (next !== currentTab.billNumber) updateCurrentTab({ billNumber: next });
    },
  });
  const setBillDate = (val) => updateCurrentTab({ billDate: val });
  const setBillTime = (val) => updateCurrentTab({ billTime: val });
  const setPaymentTerms = (val) => updateCurrentTab({ paymentTerms: val });
  const setDueDate = (val) => updateCurrentTab({ dueDate: val });
  const setStateOfSupply = (val) => updateCurrentTab({ stateOfSupply: val });
  const setCategoryName = (val) => updateCurrentTab({ categoryName: val, category: val });
  const { godowns } = useGodowns();
  const bankAccounts = useBankAccounts();
  const setSelectedGodown = (val) => updateCurrentTab({ selectedGodown: val });
  const setPaymentType = (val) => updateCurrentTab({ paymentType: val });
  const setChequeRefNo = (val) => updateCurrentTab({ chequeRefNo: val });
  const setBillDiscountPercent = (val) => updateCurrentTab({ billDiscountPercent: val });
  const setBillDiscountAmount = (val) => updateCurrentTab({ billDiscountAmount: val });
  const setTaxType = (val) => updateCurrentTab({ taxType: val });
  const setRoundOff = (val) =>
    updateCurrentTab({ roundOff: typeof val === 'function' ? val(roundOff) : val });
  const setRoundOffValue = (val) => updateCurrentTab({ roundOffValue: val });
  const setTerms = (val) => updateCurrentTab({ terms: val });
  const setShowTermsInput = (val) =>
    updateCurrentTab({ showTermsInput: typeof val === 'function' ? val(showTermsInput) : val });
  const setShowDescriptionInput = (val) =>
    updateCurrentTab({
      showDescriptionInput: typeof val === 'function' ? val(showDescriptionInput) : val,
    });
  const setDescription = (val) => updateCurrentTab({ description: val });

  const setRows = (newRowsOrUpdater) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== currentTab.id) return t;
        const currentRows = t.rows || [];
        const nextRows = typeof newRowsOrUpdater === 'function' ? newRowsOrUpdater(currentRows) : newRowsOrUpdater;
        return { ...t, rows: nextRows };
      })
    );
  };

  const applySupplier = (val, matched) => {
    // Only a supplier picked from the list carries an id; free text is resolved (or rejected) on save.
    const updates = { partyName: val, partyId: matched?.id || null };
    if (matched) {
      if (matched.phone && matched.phone !== '-') {
        updates.phoneNo = matched.phone;
      }
      if (matched.state) {
        updates.stateOfSupply = matched.state;
      }
      if (matched.billingAddress || matched.address) {
        updates.billingAddress = matched.billingAddress || matched.address;
      }
      if (matched.shippingAddress) {
        updates.shippingAddress = matched.shippingAddress;
      }
    }
    updateCurrentTab(updates);
  };
  const handlePartyChange = (e) => {
    const val = e.target.value;
    applySupplier(val, partiesList.find((p) => p.name === val));
  };
  const handleSelectSupplier = (p) => {
    if (p) applySupplier(p.name, p);
  };
  const { openPartyPopup, partyPopup } = usePartySelectPopup({
    partyType: 'SUPPLIER',
    onSelect: handleSelectSupplier,
  });

  const [showCalculator, setShowCalculator] = useState(false);
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [pendingNewItemRowId, setPendingNewItemRowId] = useState(null);
  const [pendingNewItemName, setPendingNewItemName] = useState('');

  // Column Customization Dropdown State 
  const [showColumnDropdown, setShowColumnDropdown] = useState(false);
  const [columnDropdownRect, setColumnDropdownRect] = useState(null);
  const columnDropdownRef = useRef(null);
  const columnButtonRef = useRef(null);
  const [visibleColumns, setVisibleColumns] = useState({
    itemCategory: true,
    itemCode: false,
    hsnSac: true,
    description: false,
    discount: true,
  });

  // Auto-close column customization dropdown or update position on scroll/resize
  useEffect(() => {
    if (!showColumnDropdown) return;
    const handleOutsideClick = (e) => {
      if (
        columnDropdownRef.current &&
        !columnDropdownRef.current.contains(e.target) &&
        columnButtonRef.current &&
        !columnButtonRef.current.contains(e.target)
      ) {
        setShowColumnDropdown(false);
      }
    };
    const updatePosition = () => {
      if (columnButtonRef.current) {
        const rect = columnButtonRef.current.getBoundingClientRect();
        setColumnDropdownRect(rect);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [showColumnDropdown]);

  // Fast Lightning Entry row state
  const [fastEntryItem, setFastEntryItem] = useState('');
  const [fastEntryCategory, setFastEntryCategory] = useState('ALL');
  const fastEntryInputRef = useRef(null);

  // Active item dropdown state for floating portal (prevents clipping by table overflow)
  const [activeItemDropdown, setActiveItemDropdown] = useState(null); // { rowId, rect }
  const itemInputRefs = useRef({});

  // Auto-close item dropdown or update position on scroll/click outside
  useEffect(() => {
    if (!activeItemDropdown) return;
    const handleScrollOrResize = () => {
      const inputEl =
        activeItemDropdown.rowId === 'fast_entry'
          ? fastEntryInputRef.current
          : itemInputRefs.current[activeItemDropdown.rowId];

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
      const activeInput =
        activeItemDropdown.rowId === 'fast_entry'
          ? fastEntryInputRef.current
          : itemInputRefs.current[activeItemDropdown.rowId];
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

  // Row Management Handlers
  const handleAddRow = () => {
    const newRow = {
      id: Date.now(),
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
      amount: ''
    };
    setRows([...rows, newRow]);
  };

  const handleRemoveRow = (id) => {
    if (rows.length > 1) {
      setRows(rows.filter(r => r.id !== id));
    }
  };

  const handleSelectFastEntryItem = (itm) => {
    setActiveItemDropdown(null);
    setFastEntryItem('');
    setRows((prev) => {
      const updatedList = [...prev];
      const emptyIndex = updatedList.findIndex((r) => !r.item || !r.item.trim());

      const qty = 1;
      const price = parseFloat(itm.purchasePrice) || 0;
      const taxRate = getTaxRateNumber(itm.taxPercent);
      const subtotal = qty * price;
      const tax = (subtotal * taxRate) / 100;
      const amt = (subtotal + tax).toFixed(2);

      const populatedRow = {
        category: itm.category || fastEntryCategory || 'ALL',
        item: itm.name,
        itemCode: itm.code || '',
        hsn: itm.hsn || '',
        serialNo: itm.code || '',
        description: itm.description || itm.name || '',
        count: (itm.count && itm.count !== '0') ? itm.count : (itm.stock !== undefined ? String(itm.stock) : ''),
        batchNo: itm.batchNo || '',
        modelNo: itm.modelNo || '',
        expDate: itm.expDate || '',
        mfgDate: itm.mfgDate || '',
        mrp: itm.mrp ? String(itm.mrp) : '',
        size: itm.size || '',
        qty: qty,
        freeQty: '',
        unit: itm.unit || 'NOS',
        pricePerUnit: String(itm.purchasePrice || '0'),
        priceWithoutTax: true,
        discountPercent: '',
        discountAmount: '',
        taxPercent: itm.taxPercent ? `GST@${itm.taxPercent}%` : 'Select',
        taxAmount: tax ? tax.toFixed(2) : '0',
        amount: amt,
      };

      const createBlankRow = (id) => ({
        id,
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
      });

      if (emptyIndex !== -1) {
        updatedList[emptyIndex] = {
          ...updatedList[emptyIndex],
          ...populatedRow,
        };
        if (emptyIndex === updatedList.length - 1) {
          const nextId = Math.max(...updatedList.map((r) => r.id), 0) + 1;
          updatedList.push(createBlankRow(nextId));
        }
      } else {
        const nextId = Math.max(...updatedList.map((r) => r.id), 0) + 1;
        updatedList.push({
          ...populatedRow,
          id: nextId,
        });
        updatedList.push(createBlankRow(nextId + 1));
      }

      return updatedList;
    });
  };

  const handleSelectItem = (rowId, itm) => {
    setActiveItemDropdown(null);
    setRows((prev) => {
      const updatedList = prev.map((r) => {
        if (r.id !== rowId) return r;
        const qty = parseFloat(r.qty) || 1;
        const rawPrice = (itm.purchasePrice && Number(itm.purchasePrice) > 0)
          ? itm.purchasePrice
          : (itm.salePrice || itm.salesPrice || itm.price || itm.purchasePrice || 0);
        const price = parseFloat(rawPrice) || 0;
        const discPct = parseFloat(r.discountPercent) || 0;
        const disc = discPct ? (qty * price * discPct) / 100 : 0;
        const taxRate = getTaxRateNumber(itm.taxPercent);
        const subtotal = Math.max(0, qty * price - disc);
        const tax = (subtotal * taxRate) / 100;
        const amt = (subtotal + tax).toFixed(2);

        const cat = itm.category || itm.itemCategory || r.itemCategory || r.category || 'General';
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
          description: itm.description || itm.name || '',
          count: countVal,
          batchNo: itm.batchNo || '',
          modelNo: itm.modelNo || '',
          expDate: itm.expDate || '',
          mfgDate: itm.mfgDate || '',
          mrp: mrpVal,
          discOnMrp: discOnMrpVal,
          size: itm.size || '',
          qty: qty,
          unit: itm.unit || 'NOS',
          pricePerUnit: String(price || '0'),
          taxPercent: itm.taxPercent ? `GST@${itm.taxPercent}%` : 'Select',
          taxAmount: tax ? tax.toFixed(2) : '0',
          amount: amt,
          isService: isItemService,
        };
      });

      const currentIndex = updatedList.findIndex((r) => r.id === rowId);
      const isLastRow = currentIndex === updatedList.length - 1;
      const nextRow = !isLastRow ? updatedList[currentIndex + 1] : null;

      if (isLastRow || (nextRow && nextRow.item.trim() !== '')) {
        const nextId = Math.max(...updatedList.map((r) => r.id), 0) + 1;
        updatedList.push({
          id: nextId,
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
        });
      }

      return updatedList;
    });
  };

  const handleRowChange = (id, field, value) => {
    setRows(rows.map(r => {
      if (String(r.id) !== String(id)) return r;
      const updated = { ...r, [field]: value };
      
      const q = parseFloat(field === 'qty' ? value : updated.qty) || 0;
      const p = parseFloat(field === 'pricePerUnit' ? value : updated.pricePerUnit) || 0;
      const gross = q * p;

      if (field === 'discountPercent') {
        const dp = parseFloat(value);
        if (!isNaN(dp) && dp > 0 && gross > 0) {
          updated.discountAmount = ((gross * dp) / 100).toFixed(2);
        } else if (value === '' || dp === 0) {
          updated.discountAmount = '';
        }
      } else if (field === 'discountAmount') {
        const da = parseFloat(value);
        if (!isNaN(da) && da > 0 && gross > 0) {
          updated.discountPercent = ((da / gross) * 100).toFixed(2);
        } else if (value === '' || da === 0) {
          updated.discountPercent = '';
        }
      }

      let discAmt = 0;
      if (field === 'discountAmount') {
        discAmt = parseFloat(value) || 0;
      } else if (field === 'discountPercent') {
        discAmt = gross > 0 ? (gross * (parseFloat(value) || 0)) / 100 : 0;
      } else if (updated.discountAmount) {
        discAmt = parseFloat(updated.discountAmount) || 0;
      } else if (updated.discountPercent) {
        discAmt = gross > 0 ? (gross * (parseFloat(updated.discountPercent) || 0)) / 100 : 0;
      }

      const subtotal = Math.max(0, gross - discAmt);
      const taxRate = getTaxRateNumber(updated.taxPercent);
      const taxAmt = taxRate > 0 ? (subtotal * taxRate) / 100 : 0;

      if (field !== 'taxAmount') {
        updated.taxAmount = taxAmt > 0 ? taxAmt.toFixed(2) : '';
      }
      const finalAmt = subtotal + taxAmt;
      if (field !== 'amount') {
        updated.amount = finalAmt > 0 ? finalAmt.toFixed(2) : '';
      }
      return updated;
    }));
  };

  // Calculations
  const subTotal = rows.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);
  const totalCount = rows.reduce((sum, r) => {
    const c = parseFloat(r.count);
    const effectiveCount = (!isNaN(c) && c > 0) ? c : 1;
    const q = parseFloat(r.qty) || 0;
    return sum + (q > 0 ? (effectiveCount * q) : ((!isNaN(c) && c > 0) ? c : 0));
  }, 0);
  const totalQty = rows.reduce((sum, r) => sum + (parseFloat(r.qty) || 0), 0);
  const totalFreeQty = rows.reduce((sum, r) => sum + (parseFloat(r.freeQty) || 0), 0);
  const totalDiscountSum = rows.reduce((sum, r) => sum + (parseFloat(r.discountAmount) || 0), 0);
  const totalTaxSum = rows.reduce((sum, r) => sum + (parseFloat(r.taxAmount) || 0), 0);

  const billTaxRate = getTaxRateNumber(taxType);
  let afterDiscount = subTotal;
  if (billDiscountAmount) {
    afterDiscount -= parseFloat(billDiscountAmount) || 0;
  } else if (billDiscountPercent) {
    afterDiscount -= (afterDiscount * (parseFloat(billDiscountPercent) || 0)) / 100;
  }

  const billTaxAmount = billTaxRate > 0 ? (afterDiscount * billTaxRate) / 100 : 0;
  const grandTotal = Math.round((afterDiscount + billTaxAmount) * 100) / 100;
  const finalTotal = roundOff ? Math.round(grandTotal) : grandTotal;
  const rawRoundOff = roundOff ? (finalTotal - grandTotal) : 0;
  const roundOffDiff = (Math.abs(rawRoundOff) < 0.0001 ? 0 : rawRoundOff).toFixed(2);
  const effectivePaidAmount = paidAmountTouched
    ? Math.max(0, Math.min(finalTotal, parseFloat(paidAmount) || 0))
    : (paymentType === 'Credit' ? 0 : finalTotal);
  const balanceAmount = Math.max(0, Math.round((finalTotal - effectivePaidAmount) * 100) / 100);
  const computedStatus =
    finalTotal > 0 && balanceAmount <= 0.01
      ? 'Paid'
      : (effectivePaidAmount > 0 ? 'Partial' : 'Unpaid');

  const billUploadInputRef = useRef(null);
  const billDocInputRef = useRef(null);
  const [showShareMenu, setShowShareMenu] = useState(false);

  const handleFileAttachment = (files, targetType) => {
    const fileList = Array.from(files || []);
    if (fileList.length === 0) return;
    fileList.forEach((file) => {
      const entry = { name: file.name, size: file.size, type: file.type };
      if (targetType === 'image') {
        setAttachedImages((prev) => [...prev, entry]);
      } else {
        setAttachedDocs((prev) => [...prev, entry]);
      }
    });
  };

  const savingRef = useRef(false);
  const handleSavePurchase = async () => {
    if (savingRef.current) return;
    // A party is mandatory and must be an existing party of this firm (no "Cash Purchase" default).
    const partyCheck = requireParty({ partyId: currentTab.partyId, partyName, kind: 'party' });
    if (!partyCheck.ok) return;
    const purchaseData = {
      id: currentTab.originalRecordId || Date.now(),
      isNewDocument: !currentTab.originalRecordId,
      autoNumber: numberIsAuto,
      phone: phoneNo,
      phoneNo,
      billingAddress,
      shippingAddress,
      stateOfSupply,
      reverseCharge: Boolean(currentTab.reverseCharge),
      importType: currentTab.importType || '',
      godown: selectedGodown,
      poNo,
      poDate,
      dueDate,
      paymentTerms,
      time: billTime,
      description,
      terms,
      billNumber: billNumber || (salesStorage.getNextPurchaseBillNumber ? salesStorage.getNextPurchaseBillNumber() : 'PUR-0001'),
      billNo: billNumber || (salesStorage.getNextPurchaseBillNumber ? salesStorage.getNextPurchaseBillNumber() : 'PUR-0001'),
      partyName: partyCheck.partyName,
      party: partyCheck.partyName,
      partyId: partyCheck.partyId,
      date: billDate || new Date().toLocaleDateString('en-GB'),
      categoryName: categoryName || 'General Purchase',
      category: categoryName || 'General Purchase',
      type: 'Purchase Bill',
      total: finalTotal,
      grandTotal: finalTotal,
      paidAmount: effectivePaidAmount,
      received: effectivePaidAmount,
      receivedPaid: effectivePaidAmount,
      balance: balanceAmount,
      roundOff: Boolean(roundOff),
      isRoundOff: Boolean(roundOff),
      applyRoundOff: Boolean(roundOff),
      roundOffValue: roundOffDiff,
      roundOffAmount: Number(roundOffDiff),
      status: computedStatus,
      paymentType,
      accountId: paymentType === 'Credit' ? null : extractAccountIdFromPaymentMode(paymentType),
      chequeRefNo: paymentType === 'Cheque' ? chequeRefNo : '',
      attachedImages,
      attachedDocs,
      rows,
      // Made from a purchase order: the server links the bill and marks the order converted (once).
      ...(currentTab.isConversion && currentTab.sourceDocType === 'purchase-order' && currentTab.sourceDocId
        ? { conversionSourceId: currentTab.sourceDocId } : {}),
    };

    savingRef.current = true;
    try {
      await salesStorage.savePurchaseBill(purchaseData);
    } catch (err) {
      if (isPartySelectionError(err)) {
        notifyPartyError(partyErrorMessage(err));
        return;
      }
      console.error('Failed to save purchase bill:', err);
      alert(`Purchase bill not saved.\n\n${describeSaveError(err)}`);
      return;
    } finally {
      savingRef.current = false;
    }
    if (currentTab.isConversion && currentTab.sourceDocType === 'purchase-order' && currentTab.sourceDocId) {
      salesStorage.markPurchaseOrderConverted(currentTab.sourceDocId);
    }
    salesStorage.clearActiveEditPurchase();

    if (tabs.length > 1) {
      const remaining = tabs.filter((t) => t.id !== currentTab.id);
      setTabs(remaining);
      setActiveTabId(remaining[remaining.length - 1].id);
    } else {
      salesStorage.clearPurchaseDraftTabs();
      if (onSave) {
        onSave(purchaseData);
      } else if (onClose) {
        onClose();
      }
    }
  };

  // Tab management handlers
  const handleAddNewTab = () => {
    const nextNum = getNextUniqueTabNumber(tabs);
    const newId = Date.now();
    const newTab = createInitialPurchaseTab(newId, String(nextNum));
    setTabs([...tabs, newTab]);
    setActiveTabId(newId);
  };

  const handleCloseTab = (tabIdToClose, e) => {
    if (e) e.stopPropagation();
    // If only one tab remains, closing it closes the full Purchase Bill window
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

  return (
    <div className="fixed inset-0 bg-white z-50 flex flex-col font-sans text-xs text-slate-800 overflow-hidden select-none">
     {/* 2. Tabs Bar */}
      <div className="bg-slate-200/70 border-b border-slate-300 px-4 pt-2 flex justify-between items-center">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                className={`px-3 py-1.5 rounded-t-md text-xs font-bold flex items-center gap-2 cursor-pointer transition select-none ${
                  isActive
                    ? 'bg-white text-slate-900 border-t border-x border-slate-300 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-300/60'
                }`}
              >
                <span>{tab.name}</span>
                <button
                  type="button"
                  onClick={(e) => handleCloseTab(tab.id, e)}
                  className="text-slate-400 hover:text-slate-700 hover:bg-slate-200/80 rounded p-0.5 transition cursor-pointer"
                  title="Close Tab"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={handleAddNewTab}
            className="w-6 h-6 rounded-full bg-[#753c8d] text-white font-bold flex items-center justify-center text-xs ml-1 hover:bg-[#5e2f73] transition cursor-pointer shadow-2xs"
            title="Add New Purchase Tab"
          >
            +
          </button>
        </div>

        <div className="flex items-center gap-3 text-slate-500 pb-1">
          <button
            type="button"
            onClick={() => setShowCalculator((prev) => !prev)}
            className="hover:text-slate-800 transition cursor-pointer"
            title="Calculator"
          >
            <Calculator className="w-4 h-4" />
          </button>
          <button className="hover:text-slate-800 cursor-pointer" title="Settings"><Settings className="w-4 h-4" /></button>
          <button onClick={onClose} className="hover:text-slate-800 hover:bg-slate-300/60 p-1 rounded transition cursor-pointer" title="Close Page"><X className="w-4 h-4" /></button>
        </div>
      </div>

      {/* 3. Title & Godown Header Bar */}
      <div className="px-6 py-3 border-b border-slate-200 flex justify-between items-center bg-white">
        <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">Purchase</h1>

        <div className="relative">
          <select
            value={(selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim()}
            onChange={(e) => setSelectedGodown(e.target.value)}
            className="px-3 py-1.5 bg-[#f7effa] hover:bg-purple-100 text-[#753c8d] border border-purple-200 rounded-md font-bold text-xs appearance-none pr-8 cursor-pointer outline-none transition"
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
          <ChevronDown className="w-3.5 h-3.5 text-[#753c8d] absolute right-2.5 top-2.5 pointer-events-none" />
        </div>
      </div>

      {/* 4. Main Scrollable Form Area */}
      <div className="flex-1 overflow-y-auto bg-slate-100/50 p-6 space-y-6">
        
        {/* Top Party & Invoice Details Form Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          
          {/* Column 1: Party Search & Phone */}
          <div className="space-y-4">
            <div>
              <div className="relative">
                <input
                  type="text"
                  list="purchase-bill-suppliers"
                  data-party-field="party"
                  aria-required="true"
                  value={partyName}
                  onChange={handlePartyChange}
                  onDoubleClick={openPartyPopup}
                  placeholder="Search by Name/Phone *"
                  title="Double-click to search suppliers"
                  aria-label="Supplier"
                  className="w-full px-3 py-2 pr-8 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-800 focus:outline-none focus:border-sky-500"
                />
                <datalist id="purchase-bill-suppliers">
                  {partiesList.map((p) => (
                    <option key={p.id || p.name} value={p.name}>
                      {p.phone && p.phone !== '-' ? p.phone : ''}
                    </option>
                  ))}
                </datalist>
                <ChevronDown className="w-4 h-4 absolute right-3 top-2.5 text-slate-400 pointer-events-none" />
              </div>
            </div>

            <div>
              <input
                type="text"
                inputMode="tel"
                placeholder="+91 Phone No. (or 10 digits)"
                value={phoneNo}
                maxLength={getPhoneMaxLength(phoneNo)}
                onChange={(e) => setPhoneNo(formatPhoneInput(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <textarea
                rows="2"
                placeholder="Billing Address"
                aria-label="Billing Address"
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs focus:outline-none focus:border-sky-500 resize-none"
              />
              <textarea
                rows="2"
                placeholder="Shipping Address"
                aria-label="Shipping Address"
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs focus:outline-none focus:border-sky-500 resize-none"
              />
            </div>
          </div>

          {/* Column 2: PO No & PO Date */}
          <div className="space-y-4">
            <div>
              <input
                type="text"
                placeholder="PO No."
                value={poNo}
                onChange={(e) => setPoNo(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="border border-slate-300 rounded-md bg-white px-2.5 py-1.5 flex items-center justify-between focus-within:border-sky-500 hover:border-slate-400 transition min-h-[34px]">
              <span className="text-[11px] text-slate-500 font-medium shrink-0 mr-1">PO Date:</span>
              <AppDatePicker
                value={poDate}
                onChange={(d) => setPoDate(d)}
                outputFormat="YYYY-MM-DD"
                align="right"
                placeholder="Select Date"
                className="font-medium text-slate-800 text-xs w-full"
              />
            </div>
          </div>

          {/* Column 3: Bill Summary Meta Panel */}
          <div className="space-y-2 text-[11px] text-slate-600 font-medium">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center">
                Bill Number
                <DocumentNumberHint auto={numberIsAuto} />
              </span>
              <input
                type="text"
                aria-label="Bill Number"
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder={salesStorage.getNextPurchaseBillNumber ? salesStorage.getNextPurchaseBillNumber() : 'PUR-0001'}
                className="w-40 border-b border-slate-300 bg-transparent text-right font-bold text-slate-900 focus:outline-none focus:border-sky-500 py-0.5 placeholder:text-slate-400 placeholder:font-normal"
              />
            </div>

            <div className="flex items-center justify-between">
              <span>Bill Date</span>
              <AppDatePicker
                value={billDate}
                onChange={(d) => setBillDate(d)}
                outputFormat="YYYY-MM-DD"
                align="right"
                className="text-right font-bold text-slate-900 text-xs"
              />
            </div>

            <div className="flex items-center justify-between">
              <span>Time</span>
              <div className="relative w-40">
                <input
                  type="time"
                  value={billTime}
                  onChange={(e) => setBillTime(e.target.value)}
                  className="w-full bg-transparent text-right font-bold text-slate-900 focus:outline-none pr-6"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span>Payment Terms</span>
              <div className="relative w-40">
                <select
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="w-full bg-transparent text-right font-bold text-slate-900 focus:outline-none appearance-none cursor-pointer pr-4"
                >
                  <option value="Due on Receipt">Due on Receipt</option>
                  <option value="Net 15">Net 15</option>
                  <option value="Net 30">Net 30</option>
                  <option value="Net 45">Net 45</option>
                  <option value="Net 60">Net 60</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span>Due Date</span>
              <AppDatePicker
                value={dueDate}
                onChange={(d) => setDueDate(d)}
                outputFormat="YYYY-MM-DD"
                align="right"
                className="text-right font-bold text-slate-900 text-xs"
              />
            </div>

            <div className="flex items-center justify-between">
              <span>State of supply</span>
              <div className="relative w-40">
                <select
                  value={stateOfSupply}
                  onChange={(e) => setStateOfSupply(e.target.value)}
                  className="w-full bg-transparent text-right font-bold text-slate-900 focus:outline-none appearance-none cursor-pointer pr-4"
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
                {/* <ChevronDown className="w-3 h-3 absolute right-0 top-1 text-slate-500 pointer-events-none" /> */}
              </div>
            </div>

            {(settingsStorage.getSetting('reverseCharge', false) || currentTab.reverseCharge) && (
              <label className="flex items-center justify-between cursor-pointer">
                <span>Reverse charge (RCM)</span>
                <input
                  type="checkbox"
                  checked={Boolean(currentTab.reverseCharge)}
                  onChange={(e) => updateCurrentTab({ reverseCharge: e.target.checked })}
                  className="w-4 h-4 cursor-pointer"
                />
              </label>
            )}

            {settingsStorage.getSetting('enableGst', true) !== false && (
              <label className="flex items-center justify-between">
                <span>Import</span>
                <select
                  aria-label="Import type"
                  value={currentTab.importType || ''}
                  onChange={(e) => updateCurrentTab({ importType: e.target.value })}
                  className="w-40 bg-transparent text-right font-bold text-slate-900 focus:outline-none cursor-pointer"
                >
                  {IMPORT_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            )}

            <div className="flex items-center justify-between">
              <span>Category</span>
              <div className="relative w-40">
                <select
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  className="w-full bg-transparent text-right font-bold text-slate-900 focus:outline-none appearance-none cursor-pointer pr-4"
                >
                  <option value="General Purchase">General Purchase</option>
                  {availableCategories.map((c) => (
                    <option key={c.id || c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

        </div>

        {/* Items Data Grid Table */}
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
          godown={selectedGodown || "Main Godown"}
        />

        {/* Bottom Form Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          
          {/* Left Box: Terms & Conditions */}
          <div>
            {!showTermsInput ? (
              <button
                onClick={() => setShowTermsInput(true)}
                className="w-full p-4 bg-white border border-slate-200 rounded-lg text-slate-400 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-slate-50 transition cursor-pointer"
              >
                <FileText className="w-4 h-4" /> ADD TERMS & CONDITIONS
              </button>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                <label className="block text-[11px] font-bold text-slate-700">Terms & Conditions</label>
                <textarea
                  rows="3"
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded text-xs focus:outline-none focus:border-sky-500"
                ></textarea>
              </div>
            )}
          </div>

          {/* Middle Box: Payment Type & Upload Buttons */}
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">Payment Type</label>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value)}
                className="w-full p-2 bg-white border border-slate-300 rounded-md text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value="Cash">Cash</option>
                <option value="Credit">Credit</option>
                <option value="Cheque">Cheque</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="UPI">UPI / Online</option>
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
              <div className="animate-in fade-in duration-150">
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  Cheque Reference No. *
                </label>
                <input
                  type="text"
                  placeholder="Enter Cheque / Ref No."
                  value={chequeRefNo}
                  onChange={(e) => setChequeRefNo(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-800 focus:outline-none focus:border-sky-500 font-mono"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => updateCurrentTab({ paymentType: 'Credit', paidAmount: '0', paidAmountTouched: true })}
              className="text-[#753c8d] hover:underline text-[11px] font-bold block cursor-pointer"
            >
              + Mark as Credit / Partial Payment
            </button>

            <input
              ref={billUploadInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFileAttachment(e.target.files, 'image');
                e.target.value = '';
              }}
            />
            <input
              ref={billDocInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFileAttachment(e.target.files, 'doc');
                e.target.value = '';
              }}
            />

            <div className="grid grid-cols-3 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDescriptionInput((prev) => !prev)}
                className="p-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-md text-slate-600 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
              >
                + ADD DESCRIPTION
              </button>
              <button
                type="button"
                onClick={() => billUploadInputRef.current?.click()}
                className="p-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-md text-slate-600 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-slate-400" /> ADD IMAGE ({attachedImages.length})
              </button>
              <button
                type="button"
                onClick={() => billDocInputRef.current?.click()}
                className="p-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-md text-slate-600 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" /> ADD DOCUMENT ({attachedDocs.length})
              </button>
            </div>

            {showDescriptionInput && (
              <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1">
                <label className="block text-[10px] font-bold text-slate-600">Description / Notes</label>
                <textarea
                  rows="2"
                  placeholder="Enter purchase notes or remarks..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
            )}

            {(attachedImages.length > 0 || attachedDocs.length > 0) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {attachedImages.map((img, i) => (
                  <span key={`img-${i}`} className="inline-flex items-center gap-1 px-2 py-0.5 bg-sky-50 border border-sky-200 rounded text-[10px] text-sky-700">
                    {img.name}
                    <button type="button" onClick={() => setAttachedImages((prev) => prev.filter((_, idx) => idx !== i))} className="hover:text-rose-600">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                {attachedDocs.map((doc, i) => (
                  <span key={`doc-${i}`} className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 border border-emerald-200 rounded text-[10px] text-emerald-700">
                    {doc.name}
                    <button type="button" onClick={() => setAttachedDocs((prev) => prev.filter((_, idx) => idx !== i))} className="hover:text-rose-600">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Right Box: Discount, Tax & Grand Total */}
          <div className="space-y-3 text-xs font-semibold text-slate-700">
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
              <span>Tax</span>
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
                <span className="font-bold text-slate-900">{billTaxAmount ? billTaxAmount.toFixed(2) : '0'}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={roundOff}
                  onChange={(e) => setRoundOff(e.target.checked)}
                  className="rounded text-sky-600 focus:ring-sky-500 cursor-pointer"
                />
                <span>Round Off</span>
              </label>
              <input
                type="text"
                readOnly
                value={roundOff ? roundOffDiff : '0.00'}
                className="w-20 px-2 py-1 bg-slate-100 border border-slate-300 rounded text-right text-xs font-mono text-slate-600"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <span className="text-sm font-extrabold text-slate-900">Total</span>
              <input
                type="text"
                readOnly
                value={`₹ ${finalTotal.toFixed(2)}`}
                className="w-36 px-3 py-1.5 bg-white border border-slate-300 rounded text-right text-sm font-extrabold text-slate-900 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-bold text-slate-700">Paid Amount</span>
              <input
                type="number"
                min="0"
                step="0.01"
                aria-label="Paid Amount"
                value={paidAmountTouched ? paidAmount : String(effectivePaidAmount)}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-36 px-3 py-1 bg-white border border-slate-300 rounded text-right text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Balance Due</span>
              <span className={`font-extrabold text-xs ${balanceAmount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                ₹ {balanceAmount.toFixed(2)} ({computedStatus})
              </span>
            </div>
          </div>

        </div>

      </div>

      {/* 5. Footer Action Bar */}
      <div className="border-t border-slate-200 px-6 py-3 bg-white flex justify-between items-center shadow-md">
        <button
          type="button"
          onClick={() => billUploadInputRef.current?.click()}
          className="px-4 py-2 bg-white border border-purple-200 hover:bg-[#f7effa] text-[#753c8d] font-bold text-xs rounded-md shadow-2xs transition flex items-center gap-1.5 cursor-pointer"
        >
          <Camera className="w-4 h-4" /> Upload Bill
        </button>

        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowShareMenu((prev) => !prev)}
              className="px-4 py-2 bg-white border border-purple-200 text-[#753c8d] hover:bg-[#f7effa] font-bold text-xs rounded-md transition flex items-center gap-1 cursor-pointer"
            >
              <span>Share</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {showShareMenu && (
              <div className="absolute right-0 bottom-full mb-1 bg-white border border-slate-200 rounded-md shadow-lg py-1 w-40 text-xs z-50">
                <button
                  type="button"
                  onClick={() => {
                    setShowShareMenu(false);
                    const msg = encodeURIComponent(`Purchase Bill ${billNumber || ''} for ${partyName || 'Supplier'} - Total ₹${finalTotal.toFixed(2)}`);
                    window.open(`https://wa.me/?text=${msg}`, '_blank', 'noopener,noreferrer');
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-700 cursor-pointer"
                >
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowShareMenu(false);
                    window.print?.();
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-700 cursor-pointer"
                >
                  Print PDF
                </button>
              </div>
            )}
          </div>

          <button
            onClick={handleSavePurchase}
            className="px-8 py-2 bg-[#753c8d] hover:bg-[#5e2f73] text-white font-extrabold text-xs rounded-md shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer"
          >
            Save
          </button>
        </div>
      </div>

      {/* QUICK CALCULATOR MODAL */}
      <QuickCalculatorModal isOpen={showCalculator} onClose={() => setShowCalculator(false)} />
      {partyPopup}
    </div>
  );
}

export default withDraftScope(CreatePurchaseBillFull, { key: 'purchase', clearDraft: () => salesStorage.clearPurchaseDraftTabs() });
