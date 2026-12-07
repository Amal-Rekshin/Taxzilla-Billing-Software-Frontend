import {
  Calculator,
  Camera,
  Check,
  ChevronDown,
  FileText,
  Plus,
  Printer,
  Search,
  Settings,
  Share2,
  X
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { getCatalogItemsForGodown } from '../../../data/catalogItems';
import { useActiveGstRates, getTaxRateNumber, INDIAN_STATES } from '../../../data/taxRates';
import { normalizeUnit } from '../../../data/units';
import useDocumentNumberPreview from '../../../hooks/useDocumentNumberPreview';
import useGodowns from '../../../hooks/useGodowns';
import {
  formatDateDisplay,
  formatToDisplayTime,
  getCurrentLocalDateString,
  getCurrentLocalDisplayTimeString
} from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import partiesStorage from '../../../utils/partiesStorage';
import withDraftScope, { useUnsavedTabs } from '../../common/withDraftScope';
import salesStorage, { describeSaveError, isMockDraftRow, sanitizeDraftRows } from '../../../utils/salesStorage';
import { isPartySelectionError, notifyPartyError, partyErrorMessage, requireParty } from '../../../utils/partyValidation';
import { shareDocumentWithPdf } from '../../../utils/reportDocumentShare';
import { ensureUniqueTabNumbers, getNextUniqueTabNumber } from '../../../utils/tabUtils';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import AppDatePicker from '../../common/AppDatePicker';
import AppTimePicker from '../../common/AppTimePicker';
import DocumentNumberHint from '../../common/DocumentNumberHint';
import { usePartySelectPopup } from '../../common/MasterSelectPopup';
import QuickCalculatorModal from '../../common/QuickCalculatorModal';
import { printDocument } from '../../../documents/documentService';
import TransactionGrid from '../../common/TransactionGrid';
import PartyModalDialog from '../parties/PartyModalDialog';

const createDefaultRow = (id, isLightning = false, defaultPrice = '') => ({
  id,
  isLightning,
  category: 'ALL',
  item: '',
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
  pricePerUnit: defaultPrice,
  discountPercent: '',
  discountAmount: '',
  taxPercent: 'Select',
  taxAmount: '',
  amount: ''
});

const createInitialProformaTab = (id, num = null, existingTabs = []) => {
  const nextFormatted = num || (salesStorage.getNextProformaNumber ? salesStorage.getNextProformaNumber(0, existingTabs) : 'PI-001');
  return {
    id,
    name: `Proforma #${nextFormatted}`,
    partyName: '',
    billingName: '',
    phoneNo: '',
    refNo: nextFormatted,
    autoNumber: true,
    isTimeManual: false,
    invoiceDate: getCurrentLocalDateString(),
    invoiceTime: getCurrentLocalDisplayTimeString(),
    stateOfSupply: 'Select',
    selectedGodown: 'Main Godown',
    rows: [
      createDefaultRow('lightning', true, ''),
      createDefaultRow(1, false, ''),
      createDefaultRow(2, false, '')
    ],
    billDiscountPercent: '',
    billDiscountAmount: '',
    taxType: 'None',
    roundOff: true,
    terms: '',
    showTermsInput: false,
    description: '',
    showDescInput: false,
    attachedImages: [],
    attachedDocs: []
  };
};

const createProformaTabFromExisting = (data, id = 1) => {
  const isDuplicate = Boolean(data.isDuplicate);
  const docNo = isDuplicate ? '' : (data.proformaNo || data.docNo || data.refNo || '');
  const nextNumber = salesStorage.getNextProformaNumber ? salesStorage.getNextProformaNumber(Math.max(0, id - 1)) : 'PI-001';
  const tabName = isDuplicate ? `Duplicate Proforma (${data.duplicateOf || 'New'})` : (docNo ? `Edit ${docNo}` : `Proforma #${id}`);

  let cleanRows = [];
  if (Array.isArray(data.rows) && data.rows.length > 0) {
    cleanRows = sanitizeDraftRows(data.rows.filter((r) => !isMockDraftRow(r)));
  } else if (Array.isArray(data.items) && data.items.length > 0) {
    cleanRows = sanitizeDraftRows(data.items.filter((r) => !isMockDraftRow(r)));
  }

  if (cleanRows.length === 0) {
    cleanRows = [
      createDefaultRow('lightning', true, ''),
      createDefaultRow(1, false, '')
    ];
  }

  return {
    id,
    name: tabName,
    partyName: data.partyName || data.party || '',
    partyId: data.partyId || null,
    billingName: data.billingName || data.partyName || data.party || '',
    phoneNo: data.phoneNo || data.phone || '',
    refNo: docNo || nextNumber,
    isExisting: !isDuplicate && Boolean(data.id),
    isTimeManual: !isDuplicate && Boolean(data.time),
    invoiceDate: data.date || getCurrentLocalDateString(),
    invoiceTime: data.time ? formatToDisplayTime(data.time) : getCurrentLocalDisplayTimeString(),
    stateOfSupply: data.stateOfSupply || 'Select',
    selectedGodown: data.godown || 'Main Godown',
    rows: cleanRows,
    billDiscountPercent: String(data.discount || ''),
    billDiscountAmount: '',
    taxType: 'None',
    roundOff: true,
    terms: data.terms || '',
    showTermsInput: Boolean(data.terms),
    description: data.description || '',
    showDescInput: Boolean(data.description),
    attachedImages: [],
    attachedDocs: []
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

function CreateProformaInvoiceFull({ onClose, onSave, editData = null }) {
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

  // Multi-tab State with draft persistence
  const [tabs, setTabs] = useState(() => {
    if (editData) return [createProformaTabFromExisting(editData, 1)];
    const saved = ensureUniqueTabNumbers(salesStorage.getProformaDraftTabs(), 'Proforma #');
    if (saved && Array.isArray(saved) && saved.length > 0) return saved;
    return [createInitialProformaTab(1, '1')];
  });
  const [activeTabId, setActiveTabId] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [pendingNewItemRowId, setPendingNewItemRowId] = useState(null);
  const [pendingNewItemName, setPendingNewItemName] = useState('');
  const [showAddPartyModal, setShowAddPartyModal] = useState(false);
  const [addPartyForm, setAddPartyForm] = useState(initialAddPartyState);

  useUnsavedTabs(tabs);
  useEffect(() => {
    if (!editData && tabs && tabs.length > 0) {
      salesStorage.saveProformaDraftTabs(tabs);
    }
  }, [tabs, editData]);

  const [prevEditDataId, setPrevEditDataId] = useState(() => editData?.id || null);
  if (editData && editData.id !== prevEditDataId) {
    setPrevEditDataId(editData.id);
    setTabs([createProformaTabFromExisting(editData, 1)]);
  }

  // Active Tab Helper
  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  const updateCurrentTab = (updater) => {
    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id === activeTabId) {
          return typeof updater === 'function' ? updater(tab) : { ...tab, ...updater };
        }
        return tab;
      })
    );
  };

  // UI Modals & Popovers
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const [partySearchQuery, setPartySearchQuery] = useState('');
  const partyDropdownRef = useRef(null);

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

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (partyDropdownRef.current && !partyDropdownRef.current.contains(e.target)) {
        setShowPartyDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Live ticking time for active tab if user hasn't manually customized time
  useEffect(() => {
    const timer = setInterval(() => {
      const nowTime = getCurrentLocalDisplayTimeString();
      setTabs((prevTabs) =>
        prevTabs.map((t) => {
          if (!t.isTimeManual) {
            return { ...t, invoiceTime: nowTime };
          }
          return t;
        })
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const getProformaPreviewRefNo = (val) => {
    if (!val || String(val).trim() === '') {
      return salesStorage.getNextProformaNumber ? salesStorage.getNextProformaNumber() : 'PI-001';
    }
    const str = String(val).trim();
    if (/^PI-/i.test(str)) {
      const match = str.match(/^PI-?0*(\d+)$/i);
      return match ? `PI-${match[1].padStart(3, '0')}` : str.toUpperCase();
    }
    if (/^\d+$/.test(str)) {
      return `PI-${str.padStart(3, '0')}`;
    }
    return str;
  };

  const previewRefNo = getProformaPreviewRefNo(currentTab.refNo);

  // New proforma invoices show the server's next number until the user types their own.
  const numberIsAuto = !currentTab.isExisting && currentTab.autoNumber !== false;
  useDocumentNumberPreview({
    docType: 'PROFORMA',
    enabled: numberIsAuto,
    offset: Math.max(0, tabs.filter((t) => !t.isExisting).findIndex((t) => t.id === currentTab.id)),
    tabKey: currentTab.id,
    onPreview: (next) => {
      if (next !== currentTab.refNo) updateCurrentTab({ refNo: next });
    },
  });

  const handleSelectParty = (p) => {
    if (!p) return;
    const isCashSale = p.name === 'Cash Sale';
    const state = p.state || (p.city && INDIAN_STATES.includes(p.city) ? p.city : currentTab.stateOfSupply);
    updateCurrentTab({
      partyName: p.name,
      partyId: p.id || null,
      billingName: isCashSale ? '' : p.name,
      phoneNo: p.phone === '-' ? '' : (p.phone || ''),
      stateOfSupply: state,
    });
    setShowPartyDropdown(false);
  };

  const handleAddNewCustomer = () => {
    setShowPartyDropdown(false);
    const initialName = (partySearchQuery || currentTab.partyName || '').trim();
    setAddPartyForm({
      ...initialAddPartyState,
      name: initialName,
      phone: currentTab.phoneNo && currentTab.phoneNo !== '-' ? currentTab.phoneNo : '',
      state: currentTab.stateOfSupply && currentTab.stateOfSupply !== 'Select' ? currentTab.stateOfSupply : 'State',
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
        updateCurrentTab({
          partyName: targetParty.name,
          partyId: targetParty.id || null,
          billingName: targetParty.name,
          phoneNo: targetParty.phone && targetParty.phone !== '-' ? targetParty.phone : '',
          stateOfSupply: targetParty.state || currentTab.stateOfSupply,
        });
        setPartySearchQuery(targetParty.name);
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
  const { godowns } = useGodowns();
  const [showGodownDropdown, setShowGodownDropdown] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [showColumnDropdown, setShowColumnDropdown] = useState(false);

  // Simple Calculator State
  const [calcInput, setCalcInput] = useState('');
  const [calcResult, setCalcResult] = useState('');

  // Floating Item Dropdown State
  const [activeItemDropdown, setActiveItemDropdown] = useState(null); // { rowId, rect }
  const itemInputRefs = useRef({});

  // Hidden File Inputs
  const imageInputRef = useRef(null);
  const docInputRef = useRef(null);

  // Auto-close item dropdown on scroll or resize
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
  const handleAddNewTab = () => {
    const newId = Date.now();
    const nextFormatted = salesStorage.getNextProformaNumber ? salesStorage.getNextProformaNumber(0, tabs) : 'PI-001';
    const newTab = createInitialProformaTab(newId, nextFormatted, tabs);
    setTabs([...tabs, newTab]);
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
    updateCurrentTab((tab) => {
      const nonLightningRows = tab.rows.filter((r) => !r.isLightning);
      const nextNum = nonLightningRows.length + 1;
      const newRowId = Date.now();
      const newRow = createDefaultRow(newRowId, false, '0.00');
      return {
        ...tab,
        rows: [...tab.rows, newRow]
      };
    });
  };

  const handleRemoveRow = (rowId) => {
    updateCurrentTab((tab) => {
      const updatedRows = tab.rows.filter((r) => r.id !== rowId);
      return { ...tab, rows: updatedRows };
    });
  };

  const getRowAvailableStock = (r) => {
    if (!r || !r.item) return null;
    const currentGodown = (r.godown || currentTab?.selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
    const catalog = getCatalogItemsForGodown(currentGodown, { onlyInStock: false });
    const found = catalog.find(
      (itm) => (itm.name || '').toLowerCase() === (r.item || '').toLowerCase() || (itm.code && itm.code === r.itemCode)
    );
    if (found) {
      const gStock = found.stockInGodown !== undefined ? found.stockInGodown : found.stock;
      if (gStock !== null && gStock !== undefined && !isNaN(gStock)) {
        return Number(gStock);
      }
    }
    if (r.availableStock !== undefined && r.availableStock !== null && !isNaN(r.availableStock)) {
      return Number(r.availableStock);
    }
    return null;
  };

  const handleGodownChange = (val) => {
    const cleanG = (val || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
    const catalog = getCatalogItemsForGodown(cleanG, { onlyInStock: false });
    updateCurrentTab((tab) => {
      const updatedRows = (tab.rows || []).map((r) => {
        if (!r.item) return r;
        const found = catalog.find(
          (itm) => (itm.name || '').toLowerCase() === (r.item || '').toLowerCase() || (itm.code && itm.code === r.itemCode)
        );
        if (!found) return r;
        const avail = found.stockInGodown !== undefined ? found.stockInGodown : found.stock;
        return { ...r, availableStock: avail != null && !isNaN(avail) ? Number(avail) : r.availableStock };
        return r;
      });
      return { ...tab, selectedGodown: val, rows: updatedRows };
    });
  };

  const handleRowChange = (rowId, field, value) => {
    updateCurrentTab((tab) => {
      const updatedRows = tab.rows.map((r) => {
        if (String(r.id) !== String(rowId)) return r;

        let sanitizedValue = value;
        if (field === 'qty' || field === 'freeQty') {
          if (sanitizedValue !== '') {
            const num = parseFloat(sanitizedValue);
            if (!isNaN(num) && num < 0) {
              sanitizedValue = '0';
            }
          }
        }

        const updated = { ...r, [field]: sanitizedValue };

        // Real-time recalculation
        const q = parseFloat(field === 'qty' ? sanitizedValue : updated.qty) || 0;
        const p = parseFloat(field === 'pricePerUnit' ? sanitizedValue : updated.pricePerUnit) || 0;
        const subtotal = q * p;

        let discAmt = 0;
        if (field === 'discountPercent') {
          const discPct = parseFloat(value) || 0;
          discAmt = discPct ? (subtotal * discPct) / 100 : 0;
          updated.discountAmount = discAmt ? discAmt.toFixed(2) : '';
        } else if (field === 'discountAmount') {
          discAmt = parseFloat(value) || 0;
          const discPct = subtotal > 0 ? (discAmt / subtotal) * 100 : 0;
          updated.discountPercent = discPct ? discPct.toFixed(2) : '';
        } else {
          const discPct = parseFloat(updated.discountPercent) || 0;
          discAmt = discPct
            ? (subtotal * discPct) / 100
            : parseFloat(updated.discountAmount) || 0;
        }

        const taxable = Math.max(0, subtotal - discAmt);
        const taxRate = getTaxRateNumber(updated.taxPercent);

        const taxAmt = taxRate > 0 ? (taxable * taxRate) / 100 : 0;
        updated.taxAmount = taxAmt > 0 ? taxAmt.toFixed(2) : '0';

        const finalRowAmt = taxable + taxAmt;
        updated.amount = finalRowAmt > 0 ? finalRowAmt.toFixed(2) : '0';

        return updated;
      });

      return { ...tab, rows: updatedRows };
    });
  };

  const handleSelectItem = (rowId, itm) => {
    setActiveItemDropdown(null);
    updateCurrentTab((tab) => {
      const updatedRows = tab.rows.map((r) => {
        if (r.id !== rowId) return r;
        const currentGodown = (r.godown || tab.selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
        const isItemService = Boolean(itm.isService || itm.type === 'Service');
        const availableStock = isItemService
          ? null
          : (itm.stockInGodown !== undefined 
              ? itm.stockInGodown 
              : (itm.stock !== undefined ? itm.stock : null));

        let qty = parseFloat(r.qty) || 1;
        let freeQty = parseFloat(r.freeQty) || 0;

        const rawPrice = itm.salePrice ?? itm.salesPrice ?? itm.price ?? 0;
        const price = parseFloat(rawPrice) || 0;
        const discPct = parseFloat(r.discountPercent) || 0;
        const discAmt = discPct ? (qty * price * discPct) / 100 : 0;
        const taxRate = getTaxRateNumber(itm.taxPercent);
        const taxable = Math.max(0, qty * price - discAmt);
        const tax = (taxable * taxRate) / 100;
        const finalAmt = (taxable + tax).toFixed(2);

        const cat = itm.category || itm.itemCategory || r.category || 'General';
        const hsnVal = itm.hsnSac || itm.sac || itm.hsn || r.hsnSac || r.hsn || '';
        const discOnMrpVal = String(itm.discOnMrp ?? itm.discMrpSale ?? itm.discOnMrpSale ?? r.discOnMrp ?? '');
        const countVal = (itm.count !== undefined && itm.count !== null && String(itm.count) !== '0') ? String(itm.count) : (r.count || '');
        const mrpVal = itm.mrp !== undefined && itm.mrp !== null && String(itm.mrp) !== '' ? String(itm.mrp) : (r.mrp || '');

        return {
          ...r,
          availableStock: availableStock,
          item: itm.name,
          category: cat,
          itemCategory: cat,
          itemCode: itm.code || itm.itemCode || r.itemCode || '',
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
          unit: normalizeUnit(itm.unit || 'NOS'),
          pricePerUnit: String(price || '0.00'),
          taxPercent: itm.taxPercent ? `GST@${itm.taxPercent}%` : 'GST@0%',
          taxAmount: tax > 0 ? tax.toFixed(2) : '0',
          amount: finalAmt > 0 ? finalAmt : '0',
          isService: isItemService,
        };
      });

      return { ...tab, rows: updatedRows };
    });
  };

  // Calculations
  const totalCount = currentTab.rows.reduce((sum, r) => {
    const c = parseFloat(r.count);
    const effectiveCount = (!isNaN(c) && c > 0) ? c : 1;
    const q = parseFloat(r.qty) || 0;
    return sum + (q > 0 ? (effectiveCount * q) : ((!isNaN(c) && c > 0) ? c : 0));
  }, 0);
  const totalQty = currentTab.rows.reduce(
    (sum, r) => sum + (parseFloat(r.qty) || 0),
    0
  );
  const totalFreeQty = currentTab.rows.reduce(
    (sum, r) => sum + (parseFloat(r.freeQty) || 0),
    0
  );
  const subTotal = currentTab.rows.reduce(
    (sum, r) => sum + (parseFloat(r.amount) || 0),
    0
  );

  // Overall Discount calculation
  let overallDiscount = 0;
  if (currentTab.billDiscountAmount) {
    overallDiscount = parseFloat(currentTab.billDiscountAmount) || 0;
  } else if (currentTab.billDiscountPercent) {
    const pct = parseFloat(currentTab.billDiscountPercent) || 0;
    overallDiscount = (subTotal * pct) / 100;
  }

  const taxableAfterDiscount = Math.max(0, subTotal - overallDiscount);

  // Overall Tax
  let overallTaxAmount = 0;
  const overallTaxRate = getTaxRateNumber(currentTab.taxType);
  if (overallTaxRate > 0) {
    overallTaxAmount = (taxableAfterDiscount * overallTaxRate) / 100;
  }

  const grandTotalBeforeRound = taxableAfterDiscount + overallTaxAmount;
  const finalTotal = currentTab.roundOff
    ? Math.round(grandTotalBeforeRound)
    : grandTotalBeforeRound;
  const roundOffDiff = (finalTotal - grandTotalBeforeRound).toFixed(2);

  /** The proforma as it is on screen, for printing and sharing. */
  const proformaRecord = () => ({
    id: editData?.id || null,
    refNo: previewRefNo,
    proformaNo: previewRefNo,
    docNo: previewRefNo,
    party: currentTab.partyName,
    partyName: currentTab.billingName || currentTab.partyName,
    partyId: currentTab.partyId,
    phone: currentTab.phoneNo,
    date: currentTab.invoiceDate,
    time: currentTab.invoiceTime,
    dueDate: currentTab.dueDate || currentTab.invoiceDate,
    stateOfSupply: currentTab.stateOfSupply,
    total: finalTotal,
    description: currentTab.description || '',
    terms: currentTab.terms || '',
    rows: currentTab.rows.filter((r) => r.item.trim() !== '' || parseFloat(r.amount) > 0),
    linesLoaded: true,
  });

  // Save handler
  const handleSaveProforma = async () => {
    if (isSaving) return;
    // A customer is mandatory and must be an existing party of this firm (no "Cash Sale" default).
    const partyCheck = requireParty({
      partyId: currentTab.partyId,
      partyName: currentTab.partyName,
      kind: 'customer',
    });
    if (!partyCheck.ok) return;
    setIsSaving(true);
    try {
      const validRows = currentTab.rows.filter(
        (r) => r.item.trim() !== '' || parseFloat(r.amount) > 0
      );

      const proformaData = {
        id: editData?.id || Date.now(),
        isNewDocument: !currentTab.isExisting,
        autoNumber: numberIsAuto,
        refNo: previewRefNo,
        proformaNo: previewRefNo,
        proformaInvoiceNo: previewRefNo,
        docNo: previewRefNo,
        invoiceNumber: previewRefNo,
        party: partyCheck.partyName,
        partyName: partyCheck.partyName,
        partyId: partyCheck.partyId,
        billingName: currentTab.billingName,
        phone: currentTab.phoneNo,
        phoneNo: currentTab.phoneNo,
        date: currentTab.invoiceDate,
        time: currentTab.invoiceTime,
        dueDate: currentTab.invoiceDate,
        stateOfSupply: currentTab.stateOfSupply,
        godown: currentTab.selectedGodown,
        total: finalTotal,
        totalAmount: finalTotal,
        subTotal,
        discount: overallDiscount,
        tax: overallTaxAmount,
        status: editData?.status || 'Open',
        rows: validRows
      };

      await salesStorage.saveProforma(proformaData);

      if (onSave) {
        onSave(proformaData);
      } else if (onClose) {
        onClose();
      }
    } catch (err) {
      if (isPartySelectionError(err)) {
        notifyPartyError(partyErrorMessage(err));
        return;
      }
      console.error('Failed to save proforma invoice:', err);
      alert(`Proforma invoice not saved.\n\n${describeSaveError(err)}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Calculator Buttons
  const handleCalcClick = (val) => {
    if (val === 'C') {
      setCalcInput('');
      setCalcResult('');
    } else if (val === '=') {
      try {
        // Safe evaluation of simple arithmetic
        // eslint-disable-next-line no-eval
        const res = Function(`'use strict'; return (${calcInput})`)();
        setCalcResult(String(res));
      } catch {
        setCalcResult('Error');
      }
    } else {
      setCalcInput((prev) => prev + val);
    }
  };

  const { openPartyPopup, partyPopup } = usePartySelectPopup({
    partyType: 'CUSTOMER',
    onSelect: handleSelectParty,
    onCreateNew: handleAddNewCustomer,
  });

  return (
    <div className="fixed inset-0 bg-white z-50 flex flex-col font-sans text-xs text-slate-800 overflow-hidden select-none">
      
      {/* 1. TOP TABS BAR */}
      <div className="bg-[#f0f2f5] border-b border-slate-300 px-4 pt-2 flex justify-between items-center shrink-0">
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
                  onClick={(e) => handleCloseTab(e, tab.id)}
                  className="text-slate-400 hover:text-slate-700 hover:bg-slate-200/80 rounded p-0.5 transition cursor-pointer"
                  title="Close Tab"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
          
          {/* Purple Plus Button to Add New Tab */}
          <button
            type="button"
            onClick={handleAddNewTab}
            className="w-6 h-6 rounded-full bg-[#753c8d] text-white font-bold flex items-center justify-center text-xs ml-1 hover:bg-[#632d78] transition cursor-pointer shadow-2xs"
            title="Add New Proforma Tab"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* Top Right Quick Actions */}
        <div className="flex items-center gap-3 text-slate-500 pb-1">
          <button
            type="button"
            onClick={() => setShowCalculator(!showCalculator)}
            className="hover:text-slate-800 transition cursor-pointer"
            title="Calculator"
          >
            <Calculator className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => alert('Proforma Invoice Settings')}
            className="hover:text-slate-800 transition cursor-pointer"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="hover:text-slate-800 hover:bg-slate-300/60 p-1 rounded transition cursor-pointer"
            title="Close Page"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. SUBHEADER: Title & Godown */}
      <div className="px-6 py-3 border-b border-slate-200 flex justify-between items-center bg-white shrink-0">
        <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
          Proforma Invoice
        </h1>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowGodownDropdown(!showGodownDropdown)}
            className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-300 rounded-md font-bold text-xs flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
          >
            <span>Godown: {(currentTab.selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '')}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {showGodownDropdown && (
            <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded-lg shadow-xl z-50 py-1 text-xs font-semibold max-h-60 overflow-y-auto">
              {(godowns && godowns.length > 0 ? godowns : [{ id: 'default-main-godown', name: 'Main Godown' }]).map((g) => {
                const name = (typeof g === 'string' ? g : (g?.name || 'Main Godown')).replace(/^Godown:\s*/i, '').trim();
                const isSelected = (currentTab.selectedGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim().toLowerCase() === name.toLowerCase();
                return (
                  <div
                    key={g.id || name}
                    onClick={() => {
                      handleGodownChange(name);
                      setShowGodownDropdown(false);
                    }}
                    className="px-3 py-2 hover:bg-sky-50 cursor-pointer flex items-center justify-between"
                  >
                    <span>{name}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-sky-600" />}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 3. SCROLLABLE FORM & TABLE BODY */}
      <div className="flex-1 overflow-y-auto bg-slate-100/50 p-6 space-y-6">
        
        {/* UPPER FORM METADATA GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Party Search & Details (Left side - cols 8) */}
          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-3 gap-3">
            
            {/* Box 1: Party Selection / Search */}
            <div ref={partyDropdownRef} className="relative">
              <div
                data-party-field="customer"
                tabIndex={0}
                role="button"
                aria-required="true"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setShowPartyDropdown(!showPartyDropdown);
                  }
                }}
                onClick={() => setShowPartyDropdown(!showPartyDropdown)}
                onDoubleClick={() => {
                  setShowPartyDropdown(false);
                  openPartyPopup();
                }}
                title="Double-click to search customers"
                aria-label="Customer"
                className="w-full px-3 py-2 bg-white border-2 border-sky-500 rounded-md text-xs font-semibold text-slate-800 flex items-center justify-between cursor-pointer shadow-2xs hover:border-sky-600"
              >
                <span className="truncate">{currentTab.partyName || 'Select Customer / Party'}</span>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </div>

              {/* Party selection dropdown */}
              {showPartyDropdown && (
                <div className="absolute left-0 top-full mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-50 p-2 text-xs">
                  <div className="relative mb-2">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search Party..."
                      value={partySearchQuery}
                      onChange={(e) => setPartySearchQuery(e.target.value)}
                      className="w-full pl-8 pr-2 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:border-sky-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddNewCustomer}
                    className="flex items-center gap-1.5 text-sky-600 hover:text-sky-700 font-bold mb-2 cursor-pointer w-full text-left p-1 rounded hover:bg-sky-50 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{partySearchQuery && partySearchQuery.trim() ? `Add "${partySearchQuery.trim()}" as Customer` : 'Add Customer'}</span>
                  </button>
                  <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                    {partiesList
                      .filter((p) =>
                        !partySearchQuery ||
                        (p.name && p.name.toLowerCase().includes(partySearchQuery.toLowerCase())) ||
                        (p.phone && p.phone.includes(partySearchQuery))
                      )
                      .map((p, idx) => (
                        <div
                          key={p.id || idx}
                          onClick={() => handleSelectParty(p)}
                          className="p-2 hover:bg-sky-50 flex items-center justify-between cursor-pointer rounded transition"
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

            {/* Box 2: Billing Name */}
            <input
              type="text"
              placeholder="Billing Name(Optional)"
              value={currentTab.billingName}
              onChange={(e) => updateCurrentTab({ billingName: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-medium focus:outline-none focus:border-sky-500 shadow-2xs placeholder:text-slate-400"
            />

            {/* Box 3: Phone No. */}
            <input
              type="text"
              inputMode="tel"
              placeholder="+91 Phone No. (or 10 digits)"
              value={currentTab.phoneNo}
              maxLength={getPhoneMaxLength(currentTab.phoneNo)}
              onChange={(e) => updateCurrentTab({ phoneNo: formatPhoneInput(e.target.value) })}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-medium focus:outline-none focus:border-sky-500 shadow-2xs placeholder:text-slate-400"
            />
          </div>

          {/* Invoice Summary Meta Panel (Right side - cols 4) */}
          <div className="lg:col-span-4 space-y-2 text-[11px] text-slate-600 font-semibold pl-0 lg:pl-8">
            
            {/* Ref No. */}
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center">
                Ref No.
                <DocumentNumberHint auto={numberIsAuto} />
              </span>
              <div className="relative">
                <input
                  type="text"
                  aria-label="Proforma Number"
                  value={currentTab.refNo}
                  placeholder="PI-001"
                  onChange={(e) => updateCurrentTab({ refNo: e.target.value, autoNumber: false })}
                  className="w-36 border-b border-slate-300 bg-transparent text-right font-bold text-slate-900 focus:outline-none focus:border-sky-500 py-0.5"
                />
              </div>
            </div>

            {/* Invoice Date */}
            <div className="flex items-center justify-between">
              <span>Invoice Date</span>
              <div className="flex items-center justify-end">
                <AppDatePicker
                  value={currentTab.invoiceDate}
                  onChange={(d) => updateCurrentTab({ invoiceDate: d })}
                  outputFormat="DD/MM/YYYY"
                  align="right"
                  className="font-bold text-slate-900 text-xs"
                />
              </div>
            </div>

            {/* Time */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span>Time</span>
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
              <div className="flex items-center justify-end gap-1">
                <AppTimePicker
                  value={currentTab.invoiceTime}
                  onChange={(t) => updateCurrentTab({ invoiceTime: t, isTimeManual: true })}
                  outputFormat="12h"
                  align="right"
                  className="font-bold text-slate-900"
                />
                {/* {currentTab.isTimeManual && (
                  <button
                    type="button"
                    onClick={() => updateCurrentTab({ isTimeManual: false, invoiceTime: getCurrentLocalDisplayTimeString() })}
                    className="text-[9px] text-sky-600 hover:text-sky-800 underline ml-1 cursor-pointer font-medium"
                    title="Reset to Live Time"
                  >
                    Reset
                  </button>
                )} */}
              </div>
            </div>

            {/* State of supply */}
            <div className="flex items-center justify-between">
              <span>State of supply</span>
              <div className="relative w-40">
                <select
                  value={currentTab.stateOfSupply}
                  onChange={(e) => updateCurrentTab({ stateOfSupply: e.target.value })}
                  className="w-full bg-transparent font-bold text-slate-900 focus:outline-none appearance-none pr-5 cursor-pointer"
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
                <ChevronDown className="w-3.5 h-3.5 absolute right-0 top-0.5 text-slate-400 pointer-events-none" />
              </div>
            </div>
          </div>
        </div>

        {/* 4. MAIN ITEMS TABLE */}
        <TransactionGrid
          rows={currentTab.rows}
          setRows={(updater) =>
            updateCurrentTab((tab) => ({
              ...tab,
              rows: typeof updater === 'function' ? updater(tab.rows) : updater,
            }))
          }
          godown={currentTab?.selectedGodown || "Main Godown"}
          totalCountSum={totalCount}
          totalQtySum={totalQty}
          totalFreeQtySum={totalFreeQty}
          subtotalSum={subTotal}
        />

        {/* 5. BOTTOM DETAILS & SUMMARY GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Buttons: Terms, Description, Image, Document */}
          <div className="lg:col-span-7 space-y-4">
            
            {/* Action Buttons Row */}
            <div className="flex flex-wrap items-center gap-3">
              {/* ADD TERMS & CONDITIONS Button */}
              <button
                type="button"
                onClick={() => updateCurrentTab({ showTermsInput: !currentTab.showTermsInput })}
                className="px-4 py-2 bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-600 font-semibold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>ADD TERMS &amp; CONDITIONS</span>
              </button>

              {/* + ADD DESCRIPTION */}
              <button
                type="button"
                onClick={() => updateCurrentTab({ showDescInput: !currentTab.showDescInput })}
                className="px-4 py-2 bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-600 font-semibold text-xs flex items-center gap-1 shadow-2xs transition cursor-pointer"
              >
                <span>+ ADD DESCRIPTION</span>
              </button>

              {/* ADD IMAGE */}
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="px-4 py-2 bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-600 font-semibold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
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
                    updateCurrentTab({
                      attachedImages: [...currentTab.attachedImages, file.name]
                    });
                  }
                }}
              />

              {/* ADD DOCUMENT */}
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="px-4 py-2 bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-600 font-semibold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>ADD DOCUMENT</span>
              </button>
              <input
                ref={docInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    const file = e.target.files[0];
                    updateCurrentTab({
                      attachedDocs: [...currentTab.attachedDocs, file.name]
                    });
                  }
                }}
              />
            </div>

            {/* Attached Badges */}
            {(currentTab.attachedImages.length > 0 || currentTab.attachedDocs.length > 0) && (
              <div className="flex flex-wrap gap-2 pt-1">
                {currentTab.attachedImages.map((img, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 bg-sky-50 text-sky-700 border border-sky-200 px-2 py-0.5 rounded text-[11px] font-semibold"
                  >
                    <Camera className="w-3 h-3" />
                    <span>{img}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentTab({
                          attachedImages: currentTab.attachedImages.filter((_, idx) => idx !== i)
                        })
                      }
                      className="hover:text-red-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {currentTab.attachedDocs.map((doc, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded text-[11px] font-semibold"
                  >
                    <FileText className="w-3 h-3" />
                    <span>{doc}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentTab({
                          attachedDocs: currentTab.attachedDocs.filter((_, idx) => idx !== i)
                        })
                      }
                      className="hover:text-red-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Terms Input Expansion */}
            {currentTab.showTermsInput && (
              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1.5 shadow-2xs">
                <label className="block text-[11px] font-bold text-slate-700">
                  Terms &amp; Conditions
                </label>
                <textarea
                  rows="3"
                  value={currentTab.terms}
                  onChange={(e) => updateCurrentTab({ terms: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded text-xs focus:outline-none focus:border-sky-500 resize-none font-medium text-slate-700"
                ></textarea>
              </div>
            )}

            {/* Description Input Expansion */}
            {currentTab.showDescInput && (
              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1.5 shadow-2xs">
                <label className="block text-[11px] font-bold text-slate-700">
                  Proforma Description / Notes
                </label>
                <textarea
                  rows="2"
                  value={currentTab.description}
                  onChange={(e) => updateCurrentTab({ description: e.target.value })}
                  placeholder="Enter notes or additional details..."
                  className="w-full p-2 border border-slate-200 rounded text-xs focus:outline-none focus:border-sky-500 resize-none font-medium text-slate-700"
                ></textarea>
              </div>
            )}
          </div>

          {/* Right Calculations Box */}
          <div className="lg:col-span-5 space-y-3 text-xs font-semibold text-slate-700">
            
            {/* Discount */}
            <div className="flex items-center justify-between">
              <span>Discount</span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="(%)"
                  value={currentTab.billDiscountPercent}
                  onChange={(e) => {
                    const pct = e.target.value;
                    const numPct = parseFloat(pct) || 0;
                    const amt = numPct ? ((subTotal * numPct) / 100).toFixed(2) : '';
                    updateCurrentTab({
                      billDiscountPercent: pct,
                      billDiscountAmount: amt
                    });
                  }}
                  className="w-16 px-2 py-1 bg-white border border-slate-300 rounded text-center text-xs focus:outline-none focus:border-sky-500"
                />
                <span className="text-slate-400 font-bold">-</span>
                <input
                  type="text"
                  placeholder="(₹)"
                  value={currentTab.billDiscountAmount}
                  onChange={(e) => {
                    const amt = e.target.value;
                    const numAmt = parseFloat(amt) || 0;
                    const pct = subTotal > 0 ? ((numAmt / subTotal) * 100).toFixed(2) : '';
                    updateCurrentTab({
                      billDiscountAmount: amt,
                      billDiscountPercent: pct
                    });
                  }}
                  className="w-20 px-2 py-1 bg-white border border-slate-300 rounded text-right text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            {/* Tax */}
            <div className="flex items-center justify-between">
              <span>Tax</span>
              <div className="flex items-center gap-3">
                <select
                  value={currentTab.taxType}
                  onChange={(e) => updateCurrentTab({ taxType: e.target.value })}
                  className="px-3 py-1 bg-white border border-slate-300 rounded text-xs focus:outline-none cursor-pointer font-bold"
                >
                  {activeGstRates.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}
                    </option>
                  ))}
                </select>
                <span className="font-bold text-slate-900 w-16 text-right">
                  {overallTaxAmount ? overallTaxAmount.toFixed(2) : '0'}
                </span>
              </div>
            </div>

            {/* Round Off */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={currentTab.roundOff}
                  onChange={(e) => updateCurrentTab({ roundOff: e.target.checked })}
                  className="w-4 h-4 accent-[#753c8d] rounded cursor-pointer"
                />
                <span>Round Off</span>
              </label>
              <input
                type="text"
                readOnly
                value={roundOffDiff}
                className="w-20 px-2 py-1 bg-slate-50 border border-slate-300 rounded text-right text-xs font-mono text-slate-600 outline-none"
              />
            </div>

            {/* Final Total */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <span className="text-base font-extrabold text-slate-900">Total</span>
              <input
                type="text"
                readOnly
                value={`₹ ${finalTotal.toFixed(2)}`}
                className="w-40 px-3 py-1.5 bg-white border border-slate-300 rounded text-right text-base font-extrabold text-slate-900 focus:outline-none shadow-2xs"
              />
            </div>
          </div>
        </div>

      </div>

      {/* 6. BOTTOM STICKY ACTION BAR */}
      <div className="border-t border-slate-200 px-6 py-3 bg-white flex justify-end items-center shadow-md gap-3 shrink-0">
        
        {/* Share Button & Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowShareMenu(!showShareMenu)}
            className="px-4 py-2 bg-white border border-slate-300 hover:border-slate-400 text-slate-700 hover:bg-slate-50 font-bold text-xs rounded-md transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <span>Share</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {showShareMenu && (
            <div className="absolute right-0 bottom-full mb-1 w-48 bg-white border border-slate-200 rounded-lg shadow-xl py-1 z-50 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setShowShareMenu(false);
                  shareDocumentWithPdf({
                    channel: 'whatsapp',
                    type: 'proforma',
                    row: {
                      ...proformaRecord(),
                      id: currentTab.id,
                      refNo: previewRefNo,
                      type: 'Proforma Invoice',
                      partyId: currentTab.partyId,
                      partyName: currentTab.billingName || currentTab.partyName || 'Customer',
                      phone: currentTab.phoneNo || '',
                      date: currentTab.invoiceDate,
                      total: finalTotal,
                    },
                  });
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Share via WhatsApp (PDF)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowShareMenu(false);
                  shareDocumentWithPdf({
                    channel: 'email',
                    type: 'proforma',
                    row: {
                      ...proformaRecord(),
                      id: currentTab.id,
                      refNo: previewRefNo,
                      type: 'Proforma Invoice',
                      partyId: currentTab.partyId,
                      partyName: currentTab.billingName || currentTab.partyName || 'Customer',
                      phone: currentTab.phoneNo || '',
                      date: currentTab.invoiceDate,
                      total: finalTotal,
                    },
                  });
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                <span>Share via Email (PDF)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowShareMenu(false);
                  printDocument(proformaRecord(), 'proforma');
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <Printer className="w-3.5 h-3.5 text-sky-600" />
                <span>Print Invoice</span>
              </button>
            </div>
          )}
        </div>

        {/* Save Button (Purple matching theme) */}
        <button
          type="button"
          onClick={handleSaveProforma}
          disabled={isSaving}
          className={`px-8 py-2 font-extrabold text-xs rounded-md shadow-md transition ${
            isSaving
              ? 'bg-slate-400 text-white cursor-not-allowed opacity-75'
              : 'bg-[#753c8d] hover:bg-[#632d78] text-white hover:shadow-lg active:scale-95 cursor-pointer'
          }`}
        >
          {isSaving ? 'Saving...' : 'Save'}
        </button>
      </div>

      {/* ADD NEW PARTY / CUSTOMER POPUP MODAL */}
      {partyPopup}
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

      {/* 8. INTERACTIVE CALCULATOR MODAL */}
      <QuickCalculatorModal isOpen={showCalculator} onClose={() => setShowCalculator(false)} />
    </div>
  );
}

export default withDraftScope(CreateProformaInvoiceFull, { key: 'proforma', clearDraft: () => salesStorage.clearProformaDraftTabs() });
