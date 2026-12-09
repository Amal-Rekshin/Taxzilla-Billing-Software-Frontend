import {
  Calculator,
  Calendar,
  ChevronRight,
  ChevronUp,
  DollarSign,
  Info,
  Maximize2,
  Minus,
  Plus,
  Settings,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getLiveCatalogItems } from '../../../data/catalogItems';
import { getActiveGstRates, getTaxRateNumber, INDIAN_STATES } from '../../../data/taxRates';
import { normalizeUnit } from '../../../data/units';
import useDocumentNumberPreview from '../../../hooks/useDocumentNumberPreview';
import useGodowns from '../../../hooks/useGodowns';
import {
  formatToTimeInput,
  getCurrentLocalDateString,
  getCurrentLocalTimeString,
} from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import partiesStorage, { normalizePhoneForComparison } from '../../../utils/partiesStorage';
import withDraftScope, { useUnsavedTabs } from '../../common/withDraftScope';
import salesStorage, { cleanNumber, cleanNumberStr, isMockDraftRow, sanitizeDraftRows } from '../../../utils/salesStorage';
import settingsStorage from '../../../utils/settingsStorage';
import { computeDueDate } from '../../../utils/dueDate';
import { defaultStateForParty, evaluateSupply } from '../../../utils/supplyCheck';
import { splitLineGst } from '../../../utils/taxCalculationService';
import { ensureUniqueTabNumbers, getNextUniqueTabNumber } from '../../../utils/tabUtils';
import QuickCalculatorModal from '../../common/QuickCalculatorModal';
import AddItemModalDialog from '../items/AddItemModalDialog';
import PartyModalDialog from '../parties/PartyModalDialog';
import InvoiceHeader from './InvoiceHeader';
import InvoiceItemGrid from './InvoiceItemGrid';
import InvoiceSummary from './InvoiceSummary';

export const createEmptyRow = (id = 1, priceTaxType = 'Without Tax') => ({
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
  discOnMrp: '',
  size: '',
  qty: 1,
  freeQty: 0,
  unit: 'NOS',
  pricePerUnit: '',
  purchasePrice: '',
  taxIncluded: priceTaxType === 'With Tax',
  discountPercent: '',
  discountAmount: '',
  taxPercent: '',
  taxAmount: '',
  amount: '',
});

const createInitialInvoiceData = (id, number = null) => {
  const todayStr = getCurrentLocalDateString();
  const timeStr = getCurrentLocalTimeString();
  const nextInvoiceNo = number || (salesStorage.getNextSaleInvoiceNumber ? salesStorage.getNextSaleInvoiceNumber() : 'INV-0001');

  const isCashDefault = settingsStorage.getSetting('cashSaleByDefault', false);
  const defTerm = settingsStorage.getSetting('defaultPaymentTerm', 'Due on Receipt');
  const stdTerms = settingsStorage.getSetting('termsAndConditions', true)
    ? settingsStorage.getSetting('termsAndConditionsText', '')
    : '';
  const defPriceTax = settingsStorage.getSetting('inclusiveExclusiveTaxRate', false) ? 'With Tax' : 'Without Tax';

  return {
    id,
    title: `Sale #${id || 1}`,
    saleType: isCashDefault ? 'Cash' : 'Credit',
    isWholesale: false,
    partySearch: '',
    showPartyDropdown: false,
    billingName: '',
    phoneNo: '',
    billingAddress: '',
    shippingAddress: '',
    poNo: '',
    poDate: '',
    invoiceNo: nextInvoiceNo,
    invoiceDocNo: nextInvoiceNo,
    // The number is the server's preview until the user types over it.
    autoNumber: true,
    invoiceDate: todayStr,
    invoiceTime: timeStr,
    paymentTerms: defTerm,
    dueDate: todayStr,
    terms: stdTerms,
    stateOfSupply: '',
    godown: 'Main Godown',
    paymentType: 'Cash',
    chequeRefNo: '',
    isReceivedChecked: isCashDefault,
    receivedAmount: '',
    priceTaxType: defPriceTax,
    rows: [
      {
        id: 1,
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
        qty: 1,
        freeQty: 0,
        unit: 'NOS',
        pricePerUnit: '',
        taxIncluded: false,
        discountPercent: '',
        discountAmount: '',
        taxPercent: '',
        taxAmount: '',
        amount: '',
      },
      {
        id: 2,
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
        freeQty: 0,
        unit: 'NOS',
        pricePerUnit: '',
        taxIncluded: false,
        discountPercent: '',
        discountAmount: '',
        taxPercent: '',
        taxAmount: '',
        amount: '',
      },
    ],
    overallDiscountPercent: '',
    overallDiscountAmount: '',
    overallTaxType: 'None',
    isRoundOff: settingsStorage.getSetting('roundOffTotal', true),
    roundOffAmount: '0.00',
    terms: '',
    description: '',
    showTermsInput: false,
    showDescInput: false,
    uploadedImages: [],
    uploadedDocs: [],
    visibleColumns: {
      itemCategory: true,
      itemCode: true,
      hsnSac: true,
      description: true,
      discount: true,
      discOnMrp: true,
    },
  };
};

const parseToDateInput = (dateStr) => {
  if (!dateStr) {
    return getCurrentLocalDateString();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const parts = String(dateStr).split(/[-/]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
    } else if (parts[2].length === 4) {
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }
  return getCurrentLocalDateString();
};

const formatDateDisplay = (dateInput) => {
  if (!dateInput) return '';
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [y, m, d] = dateInput.split('-');
    return `${d}/${m}/${y}`;
  }
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const createInvoiceDataFromExisting = (row, id = 1) => {
  const party = row.party || row.customerName || row.billingName || '';
  const docNo = row.docNo || row.invoiceNum || row.invoiceNo || 'INV-0001';
  const total = Number(row.total || 0);
  const received = Number(row.received !== undefined ? row.received : (row.status === 'Paid' ? total : 0));
  const balance = Number(row.balance !== undefined ? row.balance : (total - received));

  let lookupPhone = row.phone || row.phoneNo || '';
  let lookupAddress = row.billingAddress || row.address || '';
  let lookupState = row.stateOfSupply || row.state || '';

  try {
    const savedParties = partiesStorage.getParties();
    const matchedParty = savedParties.find(
      (p) => p.name && party && (p.name.toLowerCase() === party.toLowerCase())
    );
    if (matchedParty) {
      if (!lookupPhone && matchedParty.phone && matchedParty.phone !== '-') {
        lookupPhone = matchedParty.phone;
      }
      if (!lookupAddress && matchedParty.billingAddress) {
        lookupAddress = matchedParty.billingAddress;
      }
      if (!lookupState && matchedParty.state && matchedParty.state !== 'State') {
        lookupState = matchedParty.state;
      }
    }
  } catch (e) {}

  let rows = [];
  if (Array.isArray(row.rows) && row.rows.length > 0) {
    rows = sanitizeDraftRows(row.rows.filter((r) => !isMockDraftRow(r)));
  } else if (Array.isArray(row.items) && row.items.length > 0) {
    rows = row.items
      .filter((it) => !isMockDraftRow(it))
      .map((it, idx) => {
        const cleanPrice = cleanNumberStr(it.pricePerUnit || it.rate || it.price || '0');
        const cleanQty = cleanNumber(it.qty, 1);
        const cleanAmt = cleanNumberStr(it.amount || it.total || (cleanQty * cleanNumber(cleanPrice)));
        return {
          id: idx + 1,
          category: it.category || it.itemCategory || 'ALL',
          item: it.item || it.name || it.itemName || '',
          itemCode: it.itemCode || it.code || '',
          hsn: it.hsn || it.hsnSac || '',
          serialNo: it.serialNo || '',
          description: it.description || '',
          count: it.count !== undefined && it.count !== null ? String(it.count) : '',
          batchNo: it.batchNo || '',
          modelNo: it.modelNo || '',
          expDate: it.expDate || '',
          mfgDate: it.mfgDate || '',
          mrp: cleanNumberStr(it.mrp || cleanPrice),
          discOnMrp: cleanNumberStr(it.discOnMrp || ''),
          size: it.size || '',
          qty: cleanQty,
          freeQty: Number(it.freeQty || 0),
          unit: normalizeUnit(it.unit || 'NOS'),
          pricePerUnit: cleanPrice,
          taxIncluded: Boolean(it.taxIncluded),
          discountPercent: cleanNumberStr(it.discountPercent || ''),
          discountAmount: cleanNumberStr(it.discountAmount || ''),
          taxPercent: cleanNumberStr(it.taxPercent || it.taxRate || it.tax || '0'),
          taxAmount: cleanNumberStr(it.taxAmount || '0'),
          amount: cleanAmt,
        };
      });
  }

  if (rows.length === 0) {
    rows = [
      createEmptyRow(1, 'Without Tax'),
    ];
  }

  const isConv = Boolean(row.isConversion || row.isDuplicate);
  const nextInvoiceNumber = salesStorage.getNextSaleInvoiceNumber ? salesStorage.getNextSaleInvoiceNumber() : 'INV-0001';
  const finalInvoiceNo = isConv ? nextInvoiceNumber : (row.docNo || row.invoiceNo || row.invoiceNum || docNo);
  const finalDocNo = isConv ? nextInvoiceNumber : (row.docNo || row.invoiceNo || row.invoiceNum || docNo);
  const tabTitle = row.isDuplicate ? `Duplicate of ${row.duplicateOf || 'invoice'}` : isConv ? `Convert to Sale (${row.poNo || row.refNo || row.orderNo || row.challanNo || 'Draft'})` : `Edit ${finalDocNo}`;

  return {
    id: id || Date.now(),
    title: tabTitle,
    isConversion: isConv,
    sourceDocType: row.sourceDocType || null,
    sourceDocId: row.sourceDocId || null,
    saleType: balance > 0 ? 'Credit' : 'Cash',
    isWholesale: Boolean(row.isWholesale),
    partySearch: party,
    showPartyDropdown: false,
    billingName: party,
    phoneNo: lookupPhone,
    billingAddress: lookupAddress,
    shippingAddress: row.shippingAddress || '',
    poNo: row.poNo || row.refNo || row.orderNo || row.challanNo || row.proformaNo || '',
    poDate: row.poDate || '',
    invoiceNo: finalInvoiceNo,
    invoiceDocNo: finalDocNo,
    invoiceDate: parseToDateInput(row.date || row.rawDate),
    invoiceTime: formatToTimeInput(row.time),
    paymentTerms: row.paymentTerms || (balance > 0 ? '30 Days' : 'Due on Receipt'),
    dueDate: parseToDateInput(row.dueDate || row.date || row.rawDate),
    stateOfSupply: lookupState,
    supplyType: row.supplyType || '',
    vehicleNo: row.vehicleNo || '',
    ewayBillNo: isConv ? '' : (row.ewayBillNo || row.eWayBillNumber || ''),
    godown: row.godown || 'Main Godown',
    paymentType: row.paymentMode || row.paymentType || 'Cash',
    chequeRefNo: row.chequeRefNo || '',
    isReceivedChecked: received > 0 || row.status === 'Paid',
    receivedAmount: received > 0 ? String(received) : (row.status === 'Paid' ? String(total) : ''),
    priceTaxType: row.priceTaxType || 'Without Tax',
    rows,
    overallDiscountPercent: cleanNumberStr(row.overallDiscountPercent || ''),
    overallDiscountAmount: cleanNumberStr(row.overallDiscountAmount || ''),
    overallTaxType: row.overallTaxType || 'None',
    isRoundOff: typeof row.isRoundOff === 'boolean'
      ? row.isRoundOff
      : (row.applyRoundOff !== undefined
          ? Boolean(row.applyRoundOff)
          : (row.roundOff !== undefined && Number(row.roundOff) !== 0)),
    roundOffAmount: cleanNumberStr(row.roundOffAmount || row.roundOff || '0.00'),
    terms: row.terms || '',
    description: row.description || row.notes || '',
    showTermsInput: Boolean(row.terms),
    showDescInput: Boolean(row.description || row.notes),
    isEditing: !isConv,
    originalRecordId: isConv ? null : (row.id ?? row.tempId ?? row._id ?? null),
    originalDocNo: isConv ? null : (row.origDocNo || row.docNo || row.invoiceNo || row.invoiceNum || null),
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

function CreateSaleInvoiceFull({ onClose, onSave, editInvoiceData = null }) {
  const navigate = useNavigate();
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

  // Tabs management: Each tab maintains unique, independent data
  const [tabs, setTabs] = useState(() => {
    if (editInvoiceData) {
      return [createInvoiceDataFromExisting(editInvoiceData, 1)];
    }
    const saved = ensureUniqueTabNumbers(salesStorage.getSaleInvoiceDraftTabs(), 'Sale #');
    if (saved && Array.isArray(saved) && saved.length > 0) {
      const currentTime = getCurrentLocalTimeString();
      const currentDate = getCurrentLocalDateString();
      return saved.map((t, idx) => {
        let invNo = t.invoiceNo;
        if (!t.isEditing && (!invNo || invNo === '1')) {
          invNo = salesStorage.getNextSaleInvoiceNumber ? salesStorage.getNextSaleInvoiceNumber(idx) : 'INV-0001';
        }
        return {
          ...t,
          invoiceNo: invNo,
          invoiceDocNo: t.invoiceDocNo || invNo,
          invoiceTime: t.isEditing ? formatToTimeInput(t.invoiceTime) : currentTime,
          invoiceDate: t.isEditing ? parseToDateInput(t.invoiceDate) : (t.invoiceDate || currentDate),
          rows: (t.rows || []).map((r) => {
            if (r.item === 'Sample Item' || r.amount === '248512.32' || r.pricePerUnit === '21132') {
              return {
                ...r,
                item: '',
                count: '',
                batchNo: '',
                modelNo: '',
                expDate: '',
                mfgDate: '',
                mrp: '',
                size: '',
                qty: 1,
                freeQty: 0,
                pricePerUnit: '',
                discountPercent: '',
                discountAmount: '',
                taxPercent: '',
                taxAmount: '',
                amount: '',
              };
            }
            return r;
          }),
        };
      });
    }
    return [createInitialInvoiceData(1)];
  });
  const [activeTabId, setActiveTabId] = useState(() => {
    if (editInvoiceData) return 1;
    const saved = salesStorage.getSaleInvoiceDraftTabs();
    if (saved && Array.isArray(saved) && saved.length > 0) return saved[0].id;
    return 1;
  });
  const [isMinimized, setIsMinimized] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [pendingNewItemRowId, setPendingNewItemRowId] = useState(null);
  const [pendingNewItemName, setPendingNewItemName] = useState('');
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const partyDropdownRef = useRef(null);

  // Dynamic party list from centralized partiesStorage
  const [partiesList, setPartiesList] = useState(() => partiesStorage.getParties());
  const [showAddPartyModal, setShowAddPartyModal] = useState(false);
  const [addPartyForm, setAddPartyForm] = useState(initialAddPartyState);

  useEffect(() => {
    const handlePartiesUpdate = () => {
      setPartiesList(partiesStorage.getParties());
    };
    window.addEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
    return () => window.removeEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
  }, []);

  // Click outside to close party dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (partyDropdownRef.current && !partyDropdownRef.current.contains(e.target)) {
        setShowPartyDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [prevEditDataId, setPrevEditDataId] = useState(() => editInvoiceData?.id || editInvoiceData?.docNo || null);
  const currentEditKey = editInvoiceData ? (editInvoiceData.id || editInvoiceData.docNo || editInvoiceData.invoiceNo) : null;
  if (editInvoiceData && currentEditKey !== prevEditDataId) {
    setPrevEditDataId(currentEditKey);
    const editTab = createInvoiceDataFromExisting(editInvoiceData, 1);
    setTabs([editTab]);
    setActiveTabId(editTab.id);
    setIsMinimized(false);
  }

  // Persist draft tabs temporarily while user is creating invoices
  useUnsavedTabs(tabs);
  useEffect(() => {
    if (!editInvoiceData && tabs && tabs.length > 0) {
      salesStorage.saveSaleInvoiceDraftTabs(tabs);
    }
  }, [tabs, editInvoiceData]);

  // Active tab data helper - ensure it ALWAYS finds the tab or falls back to tabs[0]
  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0] || createInitialInvoiceData(1);
  const currentTabId = currentTab.id;

  // Sync activeTabId if mismatched with currentTab
  if (currentTab && activeTabId !== currentTab.id) {
    setActiveTabId(currentTab.id);
  }

  // Helper to update fields on the currently active tab
  const updateCurrentTab = (updates) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === currentTabId ? { ...t, ...updates } : t))
    );
  };

  // Tab values unpacked for clean reactive usage
  const saleType = currentTab.saleType;
  const setSaleType = (val) => updateCurrentTab({ saleType: val });

  const isWholesale = currentTab.isWholesale;
  const setIsWholesale = (val) => {
    updateCurrentTab({ isWholesale: val });
    setRows((prev) =>
      prev.map((r) => {
        if (!r.item && !r.itemCode) return r;
        const found = combinedCatalogItems.find(
          (itm) => (itm.name || '').toLowerCase() === (r.item || '').toLowerCase() || (itm.code && itm.code === r.itemCode)
        );
        if (!found) return r;
        let price = parseFloat(found.salePrice) || 0;
        if (val) {
          const ws = parseFloat(found.wholesalePrice);
          if (!isNaN(ws) && ws > 0) price = ws;
        }
        const updated = {
          ...r,
          pricePerUnit: String(price),
        };
        const calc = calculateRowValues(updated, priceTaxType);
        return { ...updated, ...calc };
      })
    );
  };

  const partySearch = currentTab.partySearch;

  const billingName = currentTab.billingName;
  const setBillingName = (val) => updateCurrentTab({ billingName: val });

  const phoneNo = currentTab.phoneNo;
  const setPhoneNo = (val) => {
    updateCurrentTab({ phoneNo: val });
    const clean = normalizePhoneForComparison(val);
    if (clean && clean.length >= 10) {
      const match = (partiesList || []).find((p) => normalizePhoneForComparison(p.phone) === clean);
      if (match && (!currentTab.partySearch || currentTab.partySearch === 'Customer')) {
        updateCurrentTab({
          phoneNo: val,
          partySearch: match.name,
          billingName: match.name,
          billingAddress: match.billingAddress || currentTab.billingAddress,
          shippingAddress: match.shippingAddress || currentTab.shippingAddress,
          stateOfSupply: match.state || currentTab.stateOfSupply,
        });
      }
    }
  };

  const billingAddress = currentTab.billingAddress;
  const setBillingAddress = (val) => updateCurrentTab({ billingAddress: val });

  const shippingAddress = currentTab.shippingAddress;
  const setShippingAddress = (val) => updateCurrentTab({ shippingAddress: val });

  const poNo = currentTab.poNo;
  const setPoNo = (val) => updateCurrentTab({ poNo: val });

  const poDate = currentTab.poDate;
  const setPoDate = (val) => updateCurrentTab({ poDate: val });

  const invoiceNo = currentTab.invoiceNo;
  const setInvoiceNo = (val) => updateCurrentTab({ invoiceNo: val, invoiceDocNo: val, autoNumber: false });

  // New invoices (including conversions) show the server's next number until the user types their own.
  const isNewInvoiceTab = (t) => Boolean(t) && !t.originalRecordId && !t.originalDocNo;
  const numberIsAuto = isNewInvoiceTab(currentTab) && currentTab.autoNumber !== false;
  useDocumentNumberPreview({
    docType: 'SALE_INVOICE',
    enabled: numberIsAuto,
    offset: Math.max(0, tabs.filter(isNewInvoiceTab).findIndex((t) => t.id === currentTab.id)),
    tabKey: currentTab.id,
    onPreview: (next) => {
      if (next !== currentTab.invoiceNo) updateCurrentTab({ invoiceNo: next, invoiceDocNo: next });
    },
  });

  const invoiceDate = currentTab.invoiceDate;
  // Changing the invoice date moves the due date with it, using the selected payment term.
  const setInvoiceDate = (val) => {
    const patch = { invoiceDate: val };
    const due = computeDueDate(val, currentTab.paymentTerms);
    if (due) patch.dueDate = due;
    updateCurrentTab(patch);
  };

  const invoiceTime = currentTab.invoiceTime;
  const setInvoiceTime = (val) => updateCurrentTab({ invoiceTime: val });

  const paymentTerms = currentTab.paymentTerms;
  // Picking a payment term ("Net 14 days", "15 Days", "Due on Receipt") sets the due date from the invoice date
  const setPaymentTerms = (val) => {
    const patch = { paymentTerms: val };
    const due = computeDueDate(currentTab.invoiceDate, val);
    if (due) patch.dueDate = due;
    updateCurrentTab(patch);
  };

  const dueDate = currentTab.dueDate;
  const setDueDate = (val) => updateCurrentTab({ dueDate: val });

  const stateOfSupply = currentTab.stateOfSupply;
  const setStateOfSupply = (val) => updateCurrentTab({ stateOfSupply: val });

  // GST needs a known state of supply: an unknown one is warned about here and blocks Save (no guessed INTRA).
  const supply = useMemo(
    () => evaluateSupply({
      stateOfSupply,
      partyName: currentTab.billingName || currentTab.partySearch,
      partyId: currentTab.partyId,
    }),
    // partiesList changes when a party's state is edited elsewhere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stateOfSupply, currentTab.billingName, currentTab.partySearch, currentTab.partyId, partiesList]
  );

  const { godowns } = useGodowns();
  const godown = currentTab.godown;

  const paymentType = currentTab.paymentType;
  const setPaymentType = (val) => updateCurrentTab({ paymentType: val });

  const chequeRefNo = currentTab.chequeRefNo || '';
  const setChequeRefNo = (val) => updateCurrentTab({ chequeRefNo: val });

  const isReceivedChecked = currentTab.isReceivedChecked;

  const receivedAmount = currentTab.receivedAmount;

  const rows = currentTab.rows;
  const setRows = (newRowsOrUpdater) => {
    if (typeof newRowsOrUpdater === 'function') {
      updateCurrentTab({ rows: newRowsOrUpdater(currentTab.rows) });
    } else {
      updateCurrentTab({ rows: newRowsOrUpdater });
    }
  };

  const priceTaxType = currentTab.priceTaxType || 'Without Tax';
  const setPriceTaxType = (val) => updateCurrentTab({ priceTaxType: val });

  const overallDiscountPercent = currentTab.overallDiscountPercent || '';
  const overallDiscountAmount = currentTab.overallDiscountAmount || '';

  const handleOverallDiscountPercentChange = (val) => {
    const numPct = parseFloat(val);
    const amt = (!isNaN(numPct) && numPct > 0 && subtotalSum > 0)
      ? ((subtotalSum * numPct) / 100).toFixed(2)
      : '';
    updateCurrentTab({
      overallDiscountPercent: val,
      overallDiscountAmount: amt,
    });
  };

  const handleOverallDiscountAmountChange = (val) => {
    const numAmt = parseFloat(val);
    const pct = (!isNaN(numAmt) && numAmt > 0 && subtotalSum > 0)
      ? ((numAmt / subtotalSum) * 100).toFixed(2)
      : '';
    updateCurrentTab({
      overallDiscountAmount: val,
      overallDiscountPercent: pct,
    });
  };

  const overallTaxType = currentTab.overallTaxType;
  const setOverallTaxType = (val) => updateCurrentTab({ overallTaxType: val });

  const isRoundOff = currentTab.isRoundOff;
  const setIsRoundOff = (val) => updateCurrentTab({ isRoundOff: val });

  const terms = currentTab.terms;
  const setTerms = (val) => updateCurrentTab({ terms: val });

  const description = currentTab.description;
  const setDescription = (val) => updateCurrentTab({ description: val });

  const showTermsInput = currentTab.showTermsInput;
  const setShowTermsInput = (val) => updateCurrentTab({ showTermsInput: val });

  const showDescInput = currentTab.showDescInput;
  const setShowDescInput = (val) => updateCurrentTab({ showDescInput: val });

  const handleSelectParty = (p) => {
    if (!p) return;
    const isCashSale = p.name === 'Cash Sale';
    const partyName = p.name;
    const phone = p.phone && p.phone !== '-' ? p.phone : '';
    const billingAddr = p.billingAddress || (p.city && p.city !== '-' ? p.city : '');
    const shippingAddr = p.shippingAddress || billingAddr;
    const state = p.state || (p.city && INDIAN_STATES.includes(p.city) ? p.city : '') || defaultStateForParty(p);

    updateCurrentTab({
      partySearch: partyName,
      billingName: partyName,
      // Always the party actually picked (a real party may be called "Cash Sale"); never cleared to a default.
      partyId: p.id || null,
      phoneNo: phone,
      billingAddress: billingAddr,
      shippingAddress: shippingAddr,
      stateOfSupply: state,
      ...(isCashSale ? {
        saleType: 'Cash',
        paymentType: 'Cash',
        isReceivedChecked: true,
      } : {}),
    });
    setShowPartyDropdown(false);
  };

  const handlePartySearchChange = (value) => {
    updateCurrentTab({
      partySearch: value,
      billingName: value,
      // Typing replaces the selection: a previously picked party must not be saved under the new text.
      partyId: null,
    });
    setShowPartyDropdown(true);
  };

  const handleAddNewCustomer = () => {
    if (settingsStorage.getSetting('blockNewPartiesTxn', false)) {
      alert('Adding new parties directly from transaction forms is blocked by "Block New Parties from Txn Form" in General Settings. Please register parties in the Parties section.');
      return;
    }
    setShowPartyDropdown(false);
    const initialName = (partySearch || '').trim();
    setAddPartyForm({
      ...initialAddPartyState,
      name: initialName,
      phone: phoneNo && phoneNo !== '-' ? phoneNo : '',
      billingAddress: billingAddress || '',
      shippingAddress: shippingAddress || '',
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
        handleSelectParty(targetParty);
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

  const filteredParties = (partiesList || []).filter((p) => {
    if (!partySearch || !partySearch.trim()) return true;
    const q = partySearch.trim().toLowerCase();
    return (
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.phone && p.phone.includes(q))
    );
  });

  const handleAddNewTab = () => {
    const nextNum = getNextUniqueTabNumber(tabs);
    const newId = Date.now();
    const currentTime = getCurrentLocalTimeString();
    const currentDate = getCurrentLocalDateString();
    const nextOffset = Math.max(0, nextNum - 1);
    const nextInvNo = salesStorage.getNextSaleInvoiceNumber ? salesStorage.getNextSaleInvoiceNumber(nextOffset) : `INV-${String(nextNum).padStart(4, '0')}`;
    const newTab = {
      ...createInitialInvoiceData(newId, nextInvNo),
      title: `Sale #${nextNum}`,
      invoiceNo: nextInvNo,
      invoiceDocNo: nextInvNo,
      invoiceDate: currentDate,
      invoiceTime: currentTime,
      dueDate: currentDate,
      rows: [
        {
          id: 1,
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
          qty: 1,
          freeQty: 0,
          unit: 'NOS',
          pricePerUnit: '',
          taxIncluded: false,
          discountPercent: '',
          discountAmount: '',
          taxPercent: '',
          taxAmount: '',
          amount: '',
        },
      ],
    };
    setTabs([...tabs, newTab]);
    setActiveTabId(newId);
    setIsMinimized(false);
  };

  const handleCloseTab = (e, tabIdToClose) => {
    e.stopPropagation();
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

  // Settings Drawer state
  const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState(false);
  const [drawerModal, setDrawerModal] = useState(null); // 'paymentTerms' | 'additionalCharges'
  const [isAddFieldsExpanded, setIsAddFieldsExpanded] = useState(true);
  const [additionalField1Enabled, setAdditionalField1Enabled] = useState(() =>
    settingsStorage.getSetting('additionalField1Enabled', false)
  );
  const [additionalField1Text, setAdditionalField1Text] = useState(() =>
    settingsStorage.getSetting('additionalField1Text', 'Additional Field 1')
  );
  const [dateField2Enabled, setDateField2Enabled] = useState(() =>
    settingsStorage.getSetting('dateField2Enabled', false)
  );
  const [dateField2Text, setDateField2Text] = useState(() =>
    settingsStorage.getSetting('dateField2Text', 'Date Field 2')
  );
  const [dateFormat, setDateFormat] = useState(() =>
    settingsStorage.getSetting('dateFormat', 'dd/mm/yy')
  );
  const [drawerSettings, setDrawerSettings] = useState(() => ({
    salePrefix: settingsStorage.getSetting('salePrefix', false),
    transactionMessage: settingsStorage.getSetting('transactionMessage', true),
    addFieldsToInvoice: settingsStorage.getSetting('addFieldsToInvoice', false),
    quickEntry: settingsStorage.getSetting('quickEntry', false),
    showWholesaleToggle: settingsStorage.getSetting('showWholesalePriceToggle', settingsStorage.getSetting('wholesalePrice', true)),
    linkPaymentToInvoices: settingsStorage.getSetting('linkPaymentsInvoices', true),
    dueDatesAndPaymentTerms: settingsStorage.getSetting('dueDatesPaymentTerms', true),
    billingType: settingsStorage.getSetting('billingType', 'Full Sale'),
  }));

  const [paymentTermsList, setPaymentTermsList] = useState(() =>
    settingsStorage.getSetting('paymentTermsList', ['Due on Receipt', 'Net 7', 'Net 15', 'Net 30', 'Net 45', 'Net 60'])
  );
  const [defaultPaymentTerm, setDefaultPaymentTerm] = useState(() =>
    settingsStorage.getSetting('defaultPaymentTerm', 'Due on Receipt')
  );
  const [newPaymentTerm, setNewPaymentTerm] = useState('');

  const [shippingCharge, setShippingCharge] = useState(() => currentTab.shippingCharge || '');
  const [packagingCharge, setPackagingCharge] = useState(() => currentTab.packagingCharge || '');
  const [otherCharge, setOtherCharge] = useState(() => currentTab.otherCharge || '');

  useEffect(() => {
    const unsub = settingsStorage.subscribe((updated) => {
      setDrawerSettings((prev) => ({
        ...prev,
        salePrefix: updated.salePrefix !== undefined ? updated.salePrefix : prev.salePrefix,
        transactionMessage: updated.transactionMessage !== undefined ? updated.transactionMessage : prev.transactionMessage,
        quickEntry: updated.quickEntry !== undefined ? updated.quickEntry : prev.quickEntry,
        showWholesaleToggle: updated.showWholesalePriceToggle !== undefined ? updated.showWholesalePriceToggle : (updated.wholesalePrice !== undefined ? updated.wholesalePrice : prev.showWholesaleToggle),
        linkPaymentToInvoices: updated.linkPaymentsInvoices !== undefined ? updated.linkPaymentsInvoices : prev.linkPaymentToInvoices,
        dueDatesAndPaymentTerms: updated.dueDatesPaymentTerms !== undefined ? updated.dueDatesPaymentTerms : prev.dueDatesAndPaymentTerms,
        billingType: updated.billingType !== undefined ? updated.billingType : prev.billingType,
      }));
      if (updated.additionalField1Enabled !== undefined) setAdditionalField1Enabled(updated.additionalField1Enabled);
      if (updated.additionalField1Text !== undefined) setAdditionalField1Text(updated.additionalField1Text);
      if (updated.dateField2Enabled !== undefined) setDateField2Enabled(updated.dateField2Enabled);
      if (updated.dateField2Text !== undefined) setDateField2Text(updated.dateField2Text);
      if (updated.dateFormat !== undefined) setDateFormat(updated.dateFormat);
      if (updated.paymentTermsList !== undefined) setPaymentTermsList(updated.paymentTermsList);
      if (updated.defaultPaymentTerm !== undefined) setDefaultPaymentTerm(updated.defaultPaymentTerm);
    });
    return unsub;
  }, []);
  const [saveMenuFeedbackToast, setSaveMenuFeedbackToast] = useState('');

  // Column customization state
  const visibleColumns = currentTab.visibleColumns || {
    itemCategory: true,
    itemCode: true,
    hsnSac: true,
    description: true,
    discount: true,
    discOnMrp: true,
  };
  const setVisibleColumns = (val) => updateCurrentTab({ visibleColumns: val });
  const [showColumnDropdown, setShowColumnDropdown] = useState(false);
  const [columnDropdownRect, setColumnDropdownRect] = useState(null);
  const columnDropdownRef = useRef(null);

  // Price tax dropdown state (Without Tax / With Tax)
  const [showPriceTaxDropdown, setShowPriceTaxDropdown] = useState(false);
  const [priceTaxDropdownRect, setPriceTaxDropdownRect] = useState(null);
  const priceTaxDropdownRef = useRef(null);
  const priceTaxBtnRef = useRef(null);

  // Attachments state
  const uploadedImages = currentTab.uploadedImages || [];
  const setUploadedImages = (val) => {
    const nextVal = typeof val === 'function' ? val(currentTab.uploadedImages || []) : val;
    updateCurrentTab({ uploadedImages: nextVal });
  };
  const uploadedDocs = currentTab.uploadedDocs || [];
  const setUploadedDocs = (val) => {
    const nextVal = typeof val === 'function' ? val(currentTab.uploadedDocs || []) : val;
    updateCurrentTab({ uploadedDocs: nextVal });
  };
  const imageInputRef = useRef(null);
  const docInputRef = useRef(null);

  const handleImageUpload = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files).map((f) => ({
        name: f.name,
        size: (f.size / 1024).toFixed(1) + ' KB',
        file: f,
      }));
      setUploadedImages((prev) => [...prev, ...files]);
      e.target.value = '';
    }
  };

  const handleDocUpload = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files).map((f) => ({
        name: f.name,
        size: (f.size / 1024).toFixed(1) + ' KB',
        file: f,
      }));
      setUploadedDocs((prev) => [...prev, ...files]);
      e.target.value = '';
    }
  };

  // Footer Share Menu & Margin modal state
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showMarginModal, setShowMarginModal] = useState(false);
  const shareMenuRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (columnDropdownRef.current && !columnDropdownRef.current.contains(e.target)) {
        setShowColumnDropdown(false);
      }
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target)) {
        setShowShareMenu(false);
      }
      if (
        priceTaxDropdownRef.current &&
        !priceTaxDropdownRef.current.contains(e.target) &&
        priceTaxBtnRef.current &&
        !priceTaxBtnRef.current.contains(e.target)
      ) {
        setShowPriceTaxDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Active item dropdown state for floating portal (prevents clipping by table overflow)
  const [activeItemDropdown, setActiveItemDropdown] = useState(null); // { rowId, rect: { top, left, width, bottom } }
  const itemInputRefs = useRef({});

  // Auto-close item dropdown or update position on scroll/click outside
  useEffect(() => {
    if (!activeItemDropdown) return;
    const handleScrollOrResize = () => {
      const inputEl = itemInputRefs.current[activeItemDropdown.rowId];
      if (inputEl) {
        const rect = inputEl.getBoundingClientRect();
        // If scrolled completely out of view, close it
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
      if (activeInput && activeInput.contains(e.target)) {
        return; // User clicked inside the active input; keep open and allow full typing/selecting
      }
      if (popoverEl && popoverEl.contains(e.target)) {
        return; // User clicked inside the suggestions popover
      }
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

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: prev.length + 1,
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
        qty: 1,
        freeQty: 0,
        unit: 'NOS',
        pricePerUnit: '',
        taxIncluded: priceTaxType === 'With Tax',
        discountPercent: '',
        discountAmount: '',
        taxPercent: '',
        taxAmount: '',
        amount: '',
      },
    ]);
  };

  // Helper to calculate row subtotal, tax, discount based on priceTaxType
  const calculateRowValues = (row, taxMode = priceTaxType, editingField = null) => {
    const q = cleanNumber(row.qty, 1);
    const p = cleanNumber(row.pricePerUnit, 0);
    const gross = q * p;

    let discAmt = 0;
    if (editingField === 'discountAmount') {
      discAmt = cleanNumber(row.discountAmount, 0);
    } else if (editingField === 'discountPercent') {
      discAmt = gross > 0 ? (gross * cleanNumber(row.discountPercent, 0)) / 100 : 0;
    } else if (row.discountAmount) {
      discAmt = cleanNumber(row.discountAmount, 0);
    } else if (row.discountPercent) {
      discAmt = gross > 0 ? (gross * cleanNumber(row.discountPercent, 0)) / 100 : 0;
    }

    let taxRate = 0;
    if (row.taxPercent && row.taxPercent !== 'Select') {
      taxRate = getTaxRateNumber(row.taxPercent);
    }

    let taxable, taxAmt, totalAmt;

    // Same rule as the server (GstCalculator): equal CGST/SGST halves per line for an intra-state supply.
    const isInterState = supply?.type === 'INTER';
    if (taxMode === 'With Tax') {
      const discountedGross = Math.max(0, gross - discAmt);
      const g = splitLineGst({ rate: taxRate, isInterState, inclusiveNet: discountedGross });
      taxable = g.taxable;
      taxAmt = g.tax;
      totalAmt = discountedGross.toFixed(2);
    } else {
      taxable = Math.max(0, gross - discAmt);
      taxAmt = taxRate > 0 ? splitLineGst({ taxable, rate: taxRate, isInterState }).tax : 0;
      totalAmt = (taxable + taxAmt).toFixed(2);
    }

    const res = {
      taxAmount: editingField === 'taxAmount' ? row.taxAmount : (taxAmt > 0 ? taxAmt.toFixed(2) : '0.00'),
      amount: gross > 0 ? totalAmt : (row.amount || ''),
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

  // Intra <-> inter-state changes how a line's GST is rounded (equal halves vs IGST): refresh row tax once.
  const supplyTypeRef = useRef(supply.type);
  useEffect(() => {
    if (supplyTypeRef.current === supply.type) return;
    supplyTypeRef.current = supply.type;
    setRows((prev) => prev.map((row) => (row.qty || row.pricePerUnit ? { ...row, ...calculateRowValues(row, priceTaxType) } : row)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supply.type]);

  // Handle Price Tax Type Switch ('Without Tax' | 'With Tax')
  const handlePriceTaxTypeChange = (newType) => {
    if (newType === priceTaxType) {
      setShowPriceTaxDropdown(false);
      return;
    }
    setPriceTaxType(newType);
    setShowPriceTaxDropdown(false);

    setRows((prev) =>
      prev.map((row) => {
        const p = cleanNumber(row.pricePerUnit, 0);
        let taxRate = 0;
        if (row.taxPercent && row.taxPercent !== 'Select') {
          taxRate = getTaxRateNumber(row.taxPercent);
        }

        let updatedPrice = row.pricePerUnit;
        if (p > 0 && taxRate > 0) {
          if (newType === 'With Tax' && priceTaxType === 'Without Tax') {
            const withTaxPrice = p * (1 + taxRate / 100);
            updatedPrice = String(Math.round(withTaxPrice * 100) / 100);
          } else if (newType === 'Without Tax' && priceTaxType === 'With Tax') {
            const withoutTaxPrice = p / (1 + taxRate / 100);
            updatedPrice = String(Math.round(withoutTaxPrice * 100) / 100);
          }
        }

        const updatedRow = {
          ...row,
          pricePerUnit: updatedPrice,
          taxIncluded: newType === 'With Tax',
        };

        if (updatedRow.qty || updatedRow.pricePerUnit) {
          const calc = calculateRowValues(updatedRow, newType);
          return { ...updatedRow, ...calc };
        }
        return updatedRow;
      })
    );
  };

  const [catalogVersion, setCatalogVersion] = useState(0);
  useEffect(() => {
    const handleStorageChange = () => setCatalogVersion((v) => v + 1);
    window.addEventListener(itemsStorage.EVENT_NAME, handleStorageChange);
    return () => window.removeEventListener(itemsStorage.EVENT_NAME, handleStorageChange);
  }, []);

  const combinedCatalogItems = useMemo(() => {
    return getLiveCatalogItems();
  }, [catalogVersion]);

  const getRowAvailableStock = (r) => {
    if (!r || (!r.item && !r.itemCode)) return null;
    const currentGodown = (r.godown || godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
    const rName = (r.item || '').trim().toLowerCase();
    const rCode = (r.itemCode || '').trim().toLowerCase();
    const found = combinedCatalogItems.find(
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
      const gStock = itemsStorage.getProductStock(found, currentGodown);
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

  const handleGodownChange = (val) => {
    updateCurrentTab({ godown: val });
    const cleanG = (val || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
    setRows((prev) =>
      prev.map((r) => {
        if (!r.item) return r;
        const found = combinedCatalogItems.find(
          (itm) => (itm.name || '').toLowerCase() === (r.item || '').toLowerCase() || (itm.code && itm.code === r.itemCode)
        );
        if (!found) return r;
        const avail = itemsStorage.getProductStock(found, cleanG);
        return {
          ...r,
          availableStock: avail !== null && avail !== undefined && !isNaN(avail) ? Number(avail) : r.availableStock
        };
        return r;
      })
    );
  };

  const handleSelectItem = (rowId, itm) => {
    setActiveItemDropdown(null);
    setRows((prev) => {
      const updatedList = prev.map((r) => {
        if (r.id !== rowId) return r;
        const currentGodown = (r.godown || godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
        const isItemService = Boolean(itm.isService || itm.type === 'Service');
        const availableStock = isItemService
          ? null
          : (itm.stockInGodown !== undefined
              ? itm.stockInGodown
              : (itm.stock !== undefined ? itm.stock : itemsStorage.getProductStock(itm, currentGodown)));

        let qty = parseFloat(r.qty) || 1;
        let freeQty = itm.freeQty !== undefined ? itm.freeQty : (r.freeQty || 0);

        let catalogPrice = parseFloat(itm.salePrice ?? itm.salesPrice ?? itm.price ?? 0) || 0;
        if (isWholesale) {
          const ws = parseFloat(itm.wholesalePrice);
          if (!isNaN(ws) && ws > 0) {
            catalogPrice = ws;
          }
        }

        let resolvedTaxPercent = '';
        if (itm.taxPercent !== undefined && itm.taxPercent !== null && itm.taxPercent !== '') {
          const num = getTaxRateNumber(itm.taxPercent);
          if (num > 0) {
            resolvedTaxPercent = `GST@${num}%`;
            if (!getActiveGstRates().includes(resolvedTaxPercent)) {
              resolvedTaxPercent = `GST@${Math.round(num)}%`;
            }
          } else if (String(itm.taxPercent).toLowerCase() === 'exempt') {
            resolvedTaxPercent = 'Exempt';
          } else {
            resolvedTaxPercent = 'GST@0%';
          }
        } else if (r.taxPercent) {
          resolvedTaxPercent = r.taxPercent;
        }

        const taxRate = getTaxRateNumber(resolvedTaxPercent);

        let unitPrice = catalogPrice;
        if (priceTaxType === 'With Tax' && taxRate > 0) {
          unitPrice = Math.round(catalogPrice * (1 + taxRate / 100) * 100) / 100;
        }

        // Match category with availableCategories if possible
        let matchedCategory = itm.category || itm.itemCategory || r.category || 'General';
        const foundCat = availableCategories.find(
          (c) => c.name.toLowerCase() === (itm.category || itm.itemCategory || '').toLowerCase()
        );
        if (foundCat) matchedCategory = foundCat.name;

        const hsnVal = itm.hsnSac || itm.sac || itm.hsn || r.hsnSac || r.hsn || '';
        const discOnMrpVal = String(itm.discOnMrp ?? itm.discMrpSale ?? itm.discOnMrpSale ?? r.discOnMrp ?? '');
        const countVal = (itm.count !== undefined && itm.count !== null && String(itm.count) !== '0') ? String(itm.count) : (r.count || '');
        const mrpVal = itm.mrp !== undefined && itm.mrp !== null && String(itm.mrp) !== '' ? String(itm.mrp) : (r.mrp || '');

        const baseRow = {
          ...r,
          productId: itm.id || r.productId || null,
          itemId: itm.id || r.itemId || null,
          isService: isItemService,
          availableStock: availableStock,
          item: itm.name,
          category: matchedCategory,
          itemCategory: matchedCategory,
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
          freeQty: freeQty,
          unit: normalizeUnit(itm.unit || itm.unitName || 'NOS'),
          pricePerUnit: String(unitPrice || '0'),
          purchasePrice: itm.purchasePrice !== undefined && itm.purchasePrice !== null ? itm.purchasePrice : (r.purchasePrice || ''),
          taxIncluded: priceTaxType === 'With Tax',
          taxPercent: resolvedTaxPercent,
          showDropdown: false,
        };

        const calc = calculateRowValues(baseRow, priceTaxType);
        return {
          ...baseRow,
          ...calc,
        };
      });

      // Check if the next row is empty or if this is the last row; if so, create a new row automatically!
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
          discOnMrp: '',
          size: '',
          qty: 1,
          freeQty: 0,
          unit: 'NOS',
          pricePerUnit: '',
          taxIncluded: priceTaxType === 'With Tax',
          discountPercent: '',
          discountAmount: '',
          taxPercent: '',
          taxAmount: '',
          amount: '',
          showDropdown: false,
        });
      }

      return updatedList;
    });
  };

  const handleRowChange = (id, field, value) => {
    setRows((prev) =>
      prev.map((r) => {
        if (String(r.id) !== String(id)) return r;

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
        if (field === 'category') updated.itemCategory = sanitizedValue;
        if (field === 'itemCategory') updated.category = sanitizedValue;
        if (field === 'hsn') updated.hsnSac = sanitizedValue;
        if (field === 'hsnSac') updated.hsn = sanitizedValue;

        const qty = cleanNumber(field === 'qty' ? value : updated.qty, 0);
        const price = cleanNumber(field === 'pricePerUnit' ? value : updated.pricePerUnit, 0);
        const gross = qty * price;

        if (field === 'discountPercent') {
          const p = cleanNumber(value, 0);
          if (p > 0 && gross > 0) {
            updated.discountAmount = ((gross * p) / 100).toFixed(2);
          } else if (value === '' || p === 0) {
            updated.discountAmount = '';
          }
        } else if (field === 'discountAmount') {
          const a = cleanNumber(value, 0);
          if (a > 0 && gross > 0) {
            updated.discountPercent = ((a / gross) * 100).toFixed(2);
          } else if (value === '' || a === 0) {
            updated.discountPercent = '';
          }
        } else if (field === 'qty' || field === 'pricePerUnit') {
          if (updated.discountPercent && gross > 0) {
            updated.discountAmount = ((gross * cleanNumber(updated.discountPercent, 0)) / 100).toFixed(2);
          } else if (updated.discountAmount && gross > 0) {
            updated.discountPercent = ((cleanNumber(updated.discountAmount, 0) / gross) * 100).toFixed(2);
          }
        } else if (field === 'discOnMrp') {
          const m = parseFloat(updated.mrp) || 0;
          const d = parseFloat(value) || 0;
          if (m > 0) {
            const unitPrice = Math.max(0, m - d);
            updated.pricePerUnit = String(unitPrice.toFixed(2));
          }
        }

        if (['qty', 'pricePerUnit', 'discountPercent', 'discountAmount', 'taxPercent', 'taxAmount', 'mrp', 'discOnMrp'].includes(field)) {
          const calc = calculateRowValues(updated, priceTaxType, field);
          return { ...updated, ...calc };
        }

        return updated;
      })
    );
  };

  const subtotalSum = rows.reduce(
    (sum, r) => sum + (parseFloat(r.amount) || 0),
    0
  );
  const totalCountSum = rows.reduce((sum, r) => {
    const c = parseFloat(r.count);
    const effectiveCount = (!isNaN(c) && c > 0) ? c : 1;
    const q = parseFloat(r.qty) || 0;
    return sum + (q > 0 ? (effectiveCount * q) : ((!isNaN(c) && c > 0) ? c : 0));
  }, 0);
  const totalQtySum = rows.reduce(
    (sum, r) => sum + (parseFloat(r.qty) || 0),
    0
  );
  const totalFreeQtySum = rows.reduce(
    (sum, r) => sum + (parseFloat(r.freeQty) || 0),
    0
  );
  const totalDiscountSum = rows.reduce(
    (sum, r) => sum + (parseFloat(r.discountAmount) || 0),
    0
  );
  const totalTaxSum = rows.reduce(
    (sum, r) => sum + (parseFloat(r.taxAmount) || 0),
    0
  );

  let finalDiscount = 0;
  if (overallDiscountAmount && !isNaN(parseFloat(overallDiscountAmount))) {
    finalDiscount = parseFloat(overallDiscountAmount) || 0;
  } else if (overallDiscountPercent && !isNaN(parseFloat(overallDiscountPercent))) {
    const pct = parseFloat(overallDiscountPercent) || 0;
    finalDiscount = subtotalSum > 0 ? (subtotalSum * pct) / 100 : 0;
  }
  finalDiscount = Math.min(subtotalSum, Math.max(0, finalDiscount));

  const overallTaxRate = getTaxRateNumber(overallTaxType);
  const afterDiscount = Math.max(0, subtotalSum - finalDiscount);
  const overallTaxAmount = overallTaxRate > 0 ? (afterDiscount * overallTaxRate) / 100 : 0;
  const additionalChargesTotal = (parseFloat(currentTab.shippingCharge || 0) || 0) +
    (parseFloat(currentTab.packagingCharge || 0) || 0) +
    (parseFloat(currentTab.otherCharge || 0) || 0);
  const rawTotal = afterDiscount + overallTaxAmount + additionalChargesTotal;
  const roundMode = settingsStorage.getSetting('roundNearest', 'Nearest');
  const roundStep = Number(settingsStorage.getSetting('roundTo', '1')) || 1;
  let finalTotal = rawTotal;
  if (isRoundOff) {
    if (roundMode === 'Up') {
      finalTotal = Math.ceil(rawTotal / roundStep) * roundStep;
    } else if (roundMode === 'Down') {
      finalTotal = Math.floor(rawTotal / roundStep) * roundStep;
    } else {
      finalTotal = Math.round(rawTotal / roundStep) * roundStep;
    }
  }

  const isCash = saleType === 'Cash';
  const currentReceivedNum = parseFloat(receivedAmount);
  const effectiveReceived = isCash
    ? (finalTotal || 0)
    : (isReceivedChecked
        ? (!isNaN(currentReceivedNum) ? currentReceivedNum : (finalTotal || 0))
        : (!isNaN(currentReceivedNum) && currentReceivedNum > 0 ? currentReceivedNum : 0));
  const effectiveBalance = isCash
    ? 0
    : Math.max(0, (finalTotal || 0) - effectiveReceived);

  if (isMinimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 bg-white border border-slate-300 rounded-xl shadow-2xl p-2 px-3 animate-in fade-in slide-in-from-bottom-3 duration-200">
        <div className="flex items-center gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTabId(tab.id);
                setIsMinimized(false);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                tab.id === activeTabId
                  ? 'bg-[#753c8d] text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <span>{tab.title || `Sale #${tab.invoiceNo || '1'}`}</span>
              <span className="text-[10px] opacity-75">
                {tab.billingName || tab.partySearch || 'Empty'}
              </span>
            </button>
          ))}
        </div>
        <div className="h-4 w-px bg-slate-200 mx-1" />
        <button
          onClick={handleAddNewTab}
          title="New Tab"
          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-[#753c8d] transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          onClick={() => setIsMinimized(false)}
          title="Maximize"
          className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 transition cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          onClick={onClose}
          title="Close All"
          className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-100 font-sans text-xs text-slate-800 select-none overflow-hidden">
      {/* 1. TOP TITLE / TAB HEADER BAR */}
      <div className="h-10 bg-white border-b border-slate-200 flex items-center justify-between px-3">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-[70vw] scrollbar-none">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-t-md border border-b-0 font-bold transition cursor-pointer ${
                  isActive
                    ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-2xs'
                    : 'bg-white border-transparent hover:bg-slate-50 text-slate-500'
                }`}
              >
                <span>{tab.title || `Sale #${tab.invoiceNo || '1'}`}</span>
                <button
                  type="button"
                  onClick={(e) => handleCloseTab(e, tab.id)}
                  className="text-slate-400 hover:text-rose-500 rounded p-0.5 cursor-pointer"
                  title="Close tab"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={handleAddNewTab}
            title="Create new Sale tab with unique invoice data"
            className="w-6 h-6 rounded-full bg-[#753c8d] hover:bg-[#632d78] text-white flex items-center justify-center font-bold shadow-xs transition active:scale-95 cursor-pointer ml-1 shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        <div className="flex items-center gap-3 text-slate-600">
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            title="Minimize Invoice"
            className="p-1.5 rounded-md hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowCalculator((prev) => !prev)}
            className="p-1.5 rounded-md hover:bg-slate-100 hover:text-[#753c8d] transition cursor-pointer"
            title="Calculator"
          >
            <Calculator className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsSettingsDrawerOpen(!isSettingsDrawerOpen)}
            title="Settings"
            className="p-1.5 rounded-md hover:bg-slate-100 hover:text-[#753c8d] transition cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className="p-1.5 rounded-md hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer font-bold"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. INVOICE HEADER: Title, Credit/Cash, Wholesale, Godown, Party & Meta Details */}
      <InvoiceHeader
        currentTab={currentTab}
        saleType={saleType}
        updateCurrentTab={updateCurrentTab}
        isWholesale={isWholesale}
        setIsWholesale={setIsWholesale}
        godown={godown}
        handleGodownChange={handleGodownChange}
        godowns={godowns}
        partySearch={partySearch}
        handlePartySearchChange={handlePartySearchChange}
        showPartyDropdown={showPartyDropdown}
        setShowPartyDropdown={setShowPartyDropdown}
        partyDropdownRef={partyDropdownRef}
        handleAddNewCustomer={handleAddNewCustomer}
        filteredParties={filteredParties}
        handleSelectParty={handleSelectParty}
        billingName={billingName}
        setBillingName={setBillingName}
        billingAddress={billingAddress}
        setBillingAddress={setBillingAddress}
        shippingAddress={shippingAddress}
        setShippingAddress={setShippingAddress}
        phoneNo={phoneNo}
        setPhoneNo={setPhoneNo}
        poNo={poNo}
        setPoNo={setPoNo}
        poDate={poDate}
        setPoDate={setPoDate}
        invoiceNo={invoiceNo}
        setInvoiceNo={setInvoiceNo}
        numberIsAuto={numberIsAuto}
        invoiceDate={invoiceDate}
        setInvoiceDate={setInvoiceDate}
        invoiceTime={invoiceTime}
        setInvoiceTime={setInvoiceTime}
        paymentTerms={paymentTerms}
        setPaymentTerms={setPaymentTerms}
        dueDate={dueDate}
        setDueDate={setDueDate}
        stateOfSupply={stateOfSupply}
        setStateOfSupply={setStateOfSupply}
        supplyWarning={supply.ok ? '' : supply.message}
        finalTotal={finalTotal}
      />

      {/* 3. CONTENT AREA (SCROLLABLE) */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* ITEMS TABLE & PORTALS */}
        <InvoiceItemGrid
          rows={rows}
          setRows={setRows}
          visibleColumns={visibleColumns}
          setVisibleColumns={setVisibleColumns}
          showColumnDropdown={showColumnDropdown}
          setShowColumnDropdown={setShowColumnDropdown}
          columnDropdownRef={columnDropdownRef}
          columnDropdownRect={columnDropdownRect}
          setColumnDropdownRect={setColumnDropdownRect}
          showPriceTaxDropdown={showPriceTaxDropdown}
          setShowPriceTaxDropdown={setShowPriceTaxDropdown}
          priceTaxDropdownRef={priceTaxDropdownRef}
          priceTaxDropdownRect={priceTaxDropdownRect}
          setPriceTaxDropdownRect={setPriceTaxDropdownRect}
          priceTaxBtnRef={priceTaxBtnRef}
          priceTaxType={priceTaxType}
          handlePriceTaxTypeChange={handlePriceTaxTypeChange}
          availableCategories={availableCategories}
          itemInputRefs={itemInputRefs}
          activeItemDropdown={activeItemDropdown}
          setActiveItemDropdown={setActiveItemDropdown}
          handleRowChange={handleRowChange}
          getRowAvailableStock={getRowAvailableStock}
          addRow={addRow}
          totalCountSum={totalCountSum}
          totalQtySum={totalQtySum}
          totalFreeQtySum={totalFreeQtySum}
          totalDiscountSum={totalDiscountSum}
          totalTaxSum={totalTaxSum}
          subtotalSum={subtotalSum}
          setIsSettingsDrawerOpen={setIsSettingsDrawerOpen}
          combinedCatalogItems={combinedCatalogItems}
          godown={godown}
          setPendingNewItemRowId={setPendingNewItemRowId}
          setPendingNewItemName={setPendingNewItemName}
          setIsAddItemModalOpen={setIsAddItemModalOpen}
          handleSelectItem={handleSelectItem}
          isWholesale={isWholesale}
        />

        {/* BOTTOM ACTION & SUMMARY SECTION */}
        <InvoiceSummary
          saleType={saleType}
          paymentType={paymentType}
          setPaymentType={setPaymentType}
          chequeRefNo={chequeRefNo}
          setChequeRefNo={setChequeRefNo}
          showTermsInput={showTermsInput}
          setShowTermsInput={setShowTermsInput}
          terms={terms}
          setTerms={setTerms}
          showDescInput={showDescInput}
          setShowDescInput={setShowDescInput}
          description={description}
          setDescription={setDescription}
          imageInputRef={imageInputRef}
          handleImageUpload={handleImageUpload}
          uploadedImages={uploadedImages}
          setUploadedImages={setUploadedImages}
          docInputRef={docInputRef}
          handleDocUpload={handleDocUpload}
          uploadedDocs={uploadedDocs}
          setUploadedDocs={setUploadedDocs}
          overallDiscountPercent={overallDiscountPercent}
          handleOverallDiscountPercentChange={handleOverallDiscountPercentChange}
          overallDiscountAmount={overallDiscountAmount}
          handleOverallDiscountAmountChange={handleOverallDiscountAmountChange}
          subtotalSum={subtotalSum}
          overallTaxType={overallTaxType}
          setOverallTaxType={setOverallTaxType}
          overallTaxAmount={overallTaxAmount}
          isRoundOff={isRoundOff}
          setIsRoundOff={setIsRoundOff}
          rawTotal={rawTotal}
          finalTotal={finalTotal}
          isCash={isCash}
          isReceivedChecked={isReceivedChecked}
          receivedAmount={receivedAmount}
          effectiveReceived={effectiveReceived}
          effectiveBalance={effectiveBalance}
          updateCurrentTab={updateCurrentTab}
          onClose={onClose}
          setShowMarginModal={setShowMarginModal}
          shareMenuRef={shareMenuRef}
          showShareMenu={showShareMenu}
          setShowShareMenu={setShowShareMenu}
          billingName={billingName}
          partySearch={partySearch}
          invoiceNo={invoiceNo}
          setSaveMenuFeedbackToast={setSaveMenuFeedbackToast}
          currentTab={currentTab}
          phoneNo={phoneNo}
          billingAddress={billingAddress}
          shippingAddress={shippingAddress}
          stateOfSupply={stateOfSupply}
          supply={supply}
          invoiceDate={invoiceDate}
          dueDate={dueDate}
          invoiceTime={invoiceTime}
          priceTaxType={priceTaxType}
          finalDiscount={finalDiscount}
          onSave={onSave}
        />
      </div>

      {/* PROFIT & MARGIN MODAL */}
      {showMarginModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50/60">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-sky-100 flex items-center justify-center text-sky-600">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-800">Invoice Profit &amp; Margin</h3>
                  <p className="text-[11px] text-slate-400">Estimated margin based on item costs</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMarginModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {(() => {
                const totalSales = parseFloat(finalTotal) || 0;

                const getRowUnitPrice = (r) => {
                  const raw = r.pricePerUnit !== undefined && r.pricePerUnit !== '' ? r.pricePerUnit : (r.rate || r.unitPrice || r.price || 0);
                  const num = parseFloat(raw);
                  if (!isNaN(num) && num > 0) return num;
                  const qty = parseFloat(r.qty) || 1;
                  const amt = parseFloat(r.amount || 0);
                  return qty > 0 && amt > 0 ? amt / qty : 0;
                };

                const getRowPurchaseCost = (r) => {
                  const pPrice = parseFloat(r.purchasePrice);
                  if (!isNaN(pPrice) && pPrice > 0) {
                    return pPrice;
                  }
                  try {
                    const catalog = itemsStorage.getProducts?.() || [];
                    const matched = catalog.find((p) => (r.itemId && p.id === r.itemId) || (r.item && (p.name === r.item || p.itemName === r.item)));
                    if (matched && matched.purchasePrice !== undefined && !isNaN(parseFloat(matched.purchasePrice)) && parseFloat(matched.purchasePrice) > 0) {
                      return parseFloat(matched.purchasePrice);
                    }
                    if (matched && matched.buyingPrice !== undefined && !isNaN(parseFloat(matched.buyingPrice)) && parseFloat(matched.buyingPrice) > 0) {
                      return parseFloat(matched.buyingPrice);
                    }
                  } catch (e) {
                    // ignore
                  }
                  const unitP = getRowUnitPrice(r);
                  return unitP > 0 ? unitP * 0.75 : 0;
                };

                let totalCost = 0;
                rows.forEach((r) => {
                  if (!r.item && !r.itemName) return;
                  const qty = parseFloat(r.qty) || 0;
                  const itemCost = getRowPurchaseCost(r);
                  totalCost += itemCost * qty;
                });
                const grossProfit = Math.max(0, totalSales - totalCost);
                const marginPercent = totalSales > 0 ? ((grossProfit / totalSales) * 100).toFixed(1) : '0.0';

                return (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-slate-50 rounded-lg p-3 border border-slate-100 text-center">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Revenue</div>
                        <div className="font-black text-sm text-slate-800 mt-1">₹ {totalSales.toFixed(2)}</div>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-3 border border-slate-100 text-center">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Est. Cost</div>
                        <div className="font-black text-sm text-slate-800 mt-1">₹ {totalCost.toFixed(2)}</div>
                      </div>
                      <div className="bg-emerald-50 rounded-lg p-3 border border-emerald-100 text-center">
                        <div className="text-[10px] font-bold text-emerald-600 uppercase tracking-wide">Est. Profit</div>
                        <div className="font-black text-sm text-emerald-700 mt-1">₹ {grossProfit.toFixed(2)}</div>
                        <div className="text-[10px] font-extrabold text-emerald-600 mt-0.5">{marginPercent}% margin</div>
                      </div>
                    </div>

                    <div className="border border-slate-100 rounded-lg overflow-hidden max-h-56 overflow-y-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100 sticky top-0">
                          <tr>
                            <th className="px-3 py-2 text-left">Item</th>
                            <th className="px-3 py-2 text-right">Qty</th>
                            <th className="px-3 py-2 text-right">Price</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rows.filter((r) => r.item).length === 0 ? (
                            <tr>
                              <td colSpan={4} className="px-3 py-4 text-center text-slate-400 italic">No items added yet</td>
                            </tr>
                          ) : (
                            rows.filter((r) => r.item).map((r, i) => (
                              <tr key={i} className="hover:bg-slate-50/50">
                                <td className="px-3 py-2 text-slate-800 font-semibold">{r.item}</td>
                                <td className="px-3 py-2 text-right text-slate-600">{r.qty || 1}</td>
                                <td className="px-3 py-2 text-right text-slate-600">₹{getRowUnitPrice(r).toFixed(2)}</td>
                                <td className="px-3 py-2 text-right font-bold text-slate-800">₹{parseFloat(r.amount || 0).toFixed(2)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-end">
              <button
                type="button"
                onClick={() => setShowMarginModal(false)}
                className="px-4 py-1.5 bg-[#1976d2] hover:bg-[#1565c0] text-white font-bold text-xs rounded transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Menu Toast Feedback */}
      {saveMenuFeedbackToast && (
        <div className="fixed bottom-16 right-6 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 animate-in fade-in duration-150">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>{saveMenuFeedbackToast}</span>
        </div>
      )}



      {/* SLIDE-OVER SETTINGS DRAWER */}
      {isSettingsDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px] transition-opacity">
          <div className="w-80 bg-white h-full shadow-2xl flex flex-col justify-between font-sans border-l border-slate-200 animate-in slide-in-from-right duration-200">
            {/* Header */}
            <div>
              <div className="h-12 border-b border-slate-200 px-4 flex items-center justify-between bg-white">
                <h2 className="text-sm font-bold text-slate-800 tracking-tight">Settings</h2>
                <button
                  onClick={() => setIsSettingsDrawerOpen(false)}
                  className="text-slate-400 hover:text-slate-600 rounded p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Items List */}
              <div className="p-4 space-y-4 text-xs overflow-y-auto max-h-[calc(100vh-120px)]">
                {/* Sale Prefix */}
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-slate-800">Sale Prefix</span>
                  <input
                    type="checkbox"
                    checked={drawerSettings.salePrefix}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setDrawerSettings({ ...drawerSettings, salePrefix: val });
                      settingsStorage.updateSetting('salePrefix', val);
                    }}
                    className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                  />
                </label>

                {/* Transaction Message */}
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-slate-800">Transaction Message</span>
                  <input
                    type="checkbox"
                    checked={drawerSettings.transactionMessage}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setDrawerSettings({ ...drawerSettings, transactionMessage: val });
                      settingsStorage.updateSetting('transactionMessage', val);
                    }}
                    className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                  />
                </label>

                {/* Add fields to invoice accordion */}
                <div className="space-y-2 border-y border-slate-100 py-2">
                  <button
                    type="button"
                    onClick={() => setIsAddFieldsExpanded(!isAddFieldsExpanded)}
                    className="w-full flex items-center justify-between font-bold text-slate-900 cursor-pointer text-left"
                  >
                    <span className="text-xs font-bold text-slate-900">Add fields to invoice</span>
                    {isAddFieldsExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    )}
                  </button>

                  {isAddFieldsExpanded && (
                    <div className="space-y-3 pt-2 pl-1 pr-1 bg-slate-50/50 rounded-lg p-2.5">
                      {/* Additional Field 1 */}
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          placeholder="Additional Field 1"
                          value={additionalField1Text}
                          onChange={(e) => {
                            setAdditionalField1Text(e.target.value);
                            settingsStorage.updateSetting('additionalField1Text', e.target.value);
                          }}
                          className="flex-1 bg-white border border-slate-300 rounded-md px-3 py-1.5 text-xs text-slate-700 outline-none focus:border-sky-500"
                        />
                        <input
                          type="checkbox"
                          checked={additionalField1Enabled}
                          onChange={(e) => {
                            setAdditionalField1Enabled(e.target.checked);
                            settingsStorage.updateSetting('additionalField1Enabled', e.target.checked);
                          }}
                          className="w-4 h-4 rounded border-slate-300 accent-sky-600 cursor-pointer"
                        />
                      </div>

                      {/* Date Field 2 & Date Format */}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Date Field 2"
                          value={dateField2Text}
                          onChange={(e) => {
                            setDateField2Text(e.target.value);
                            settingsStorage.updateSetting('dateField2Text', e.target.value);
                          }}
                          className="w-32 bg-white border border-slate-300 rounded-md px-3 py-1.5 text-xs text-slate-700 outline-none focus:border-sky-500"
                        />

                        <div className="flex-1 relative">
                          <label className="block text-[9px] font-semibold text-slate-400 bg-white px-1 absolute -top-1.5 left-2 z-10">
                            Date Format
                          </label>
                          <select
                            value={dateFormat}
                            onChange={(e) => {
                              setDateFormat(e.target.value);
                              settingsStorage.updateSetting('dateFormat', e.target.value);
                            }}
                            className="w-full bg-white border border-slate-300 rounded-md px-2 py-1.5 text-xs text-slate-700 outline-none cursor-pointer"
                          >
                            <option value="dd/mm/yy">dd/mm/yy</option>
                            <option value="mm/dd/yy">mm/dd/yy</option>
                            <option value="yyyy-mm-dd">yyyy-mm-dd</option>
                          </select>
                        </div>

                        <input
                          type="checkbox"
                          checked={dateField2Enabled}
                          onChange={(e) => {
                            setDateField2Enabled(e.target.checked);
                            settingsStorage.updateSetting('dateField2Enabled', e.target.checked);
                          }}
                          className="w-4 h-4 rounded border-slate-300 accent-sky-600 cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Entry */}
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-800">Quick Entry</span>
                    <Info className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <input
                    type="checkbox"
                    checked={drawerSettings.quickEntry}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setDrawerSettings({ ...drawerSettings, quickEntry: val });
                      settingsStorage.updateSetting('quickEntry', val);
                    }}
                    className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                  />
                </label>

                {/* Show Wholesale Price toggle */}
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-800">Show 'Wholesale Price' toggle on Invoice</span>
                    <Info className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <input
                    type="checkbox"
                    checked={drawerSettings.showWholesaleToggle}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setDrawerSettings({ ...drawerSettings, showWholesaleToggle: val });
                      settingsStorage.updateSetting('wholesalePrice', val);
                      settingsStorage.updateSetting('showWholesalePriceToggle', val);
                      settingsStorage.updateSetting('showWholesaleToggle', val);
                      if (!val) setIsWholesale(false);
                    }}
                    className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                  />
                </label>

                {/* Link payment to invoices */}
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-800">Link payment to invoices</span>
                    <Info className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <input
                    type="checkbox"
                    checked={drawerSettings.linkPaymentToInvoices}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setDrawerSettings({ ...drawerSettings, linkPaymentToInvoices: val });
                      settingsStorage.updateSetting('linkPaymentsInvoices', val);
                    }}
                    className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                  />
                </label>

                {/* Due dates & payment terms */}
                <div className="space-y-1">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-800">Due dates &amp; payment terms</span>
                      <Info className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <input
                      type="checkbox"
                      checked={drawerSettings.dueDatesAndPaymentTerms}
                      onChange={(e) => {
                        const val = e.target.checked;
                        setDrawerSettings({ ...drawerSettings, dueDatesAndPaymentTerms: val });
                        settingsStorage.updateSetting('dueDatesPaymentTerms', val);
                        settingsStorage.updateSetting('dueDatesAndPaymentTerms', val);
                      }}
                      className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                    />
                  </label>
                  <div
                    onClick={() => setDrawerModal('paymentTerms')}
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-600 hover:text-sky-700 cursor-pointer pl-0.5 transition"
                  >
                    <span>Set Payment terms</span>
                    <span className="text-slate-400 font-normal">(Default - {defaultPaymentTerm || 'Due on Receipt'})</span>
                  </div>
                </div>

                {/* Additional charges */}
                <button
                  type="button"
                  onClick={() => setDrawerModal('additionalCharges')}
                  className="w-full flex items-center justify-between font-semibold text-slate-800 hover:text-sky-600 cursor-pointer text-left py-1 transition"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Additional charges</span>
                    {additionalChargesTotal > 0 && (
                      <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.2 rounded font-bold">
                        ₹ {additionalChargesTotal.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                {/* Print Settings */}
                <button
                  type="button"
                  onClick={() => navigate('/settings?tab=print')}
                  className="w-full flex items-center justify-between font-semibold text-slate-800 hover:text-sky-600 cursor-pointer text-left py-1 transition"
                >
                  <span>Print Settings</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                {/* Billing Type Radio */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Billing Type
                  </span>

                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="radio"
                      name="drawerBillingType"
                      checked={drawerSettings.billingType === 'Lite Sale'}
                      onChange={() => {
                        setDrawerSettings({ ...drawerSettings, billingType: 'Lite Sale' });
                        settingsStorage.updateSetting('billingType', 'Lite Sale');
                        navigate('/pos');
                      }}
                      className="w-4 h-4 text-sky-600 accent-sky-600 cursor-pointer"
                    />
                    <span className="font-semibold text-slate-700">Lite Sale (POS)</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="radio"
                      name="drawerBillingType"
                      checked={drawerSettings.billingType === 'Full Sale'}
                      onChange={() => {
                        setDrawerSettings({ ...drawerSettings, billingType: 'Full Sale' });
                        settingsStorage.updateSetting('billingType', 'Full Sale');
                      }}
                      className="w-4 h-4 text-sky-600 accent-sky-600 cursor-pointer"
                    />
                    <span className="font-semibold text-slate-700">Full Sale</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Drawer Footer: More Settings */}
            <div className="p-4 border-t border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => navigate('/settings?tab=transaction')}
                className="w-full flex items-center justify-center gap-2 text-sky-600 hover:text-sky-700 font-extrabold text-xs cursor-pointer py-1 transition"
              >
                <Settings className="w-4 h-4" />
                <span>More Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD NEW ITEM MODAL (Directly embedded from Item section so invoice data is 100% preserved) */}
      <AddItemModalDialog
        isOpen={isAddItemModalOpen}
        initialName={pendingNewItemName}
        initialCategory={
          pendingNewItemRowId
            ? ((rows.find((r) => r.id === pendingNewItemRowId)?.category) || 'General')
            : 'General'
        }
        targetGodown={godown || 'Main Godown'}
        onClose={() => {
          setIsAddItemModalOpen(false);
          setPendingNewItemRowId(null);
        }}
        onSave={(newItem) => {
          if (pendingNewItemRowId) {
            handleRowChange(pendingNewItemRowId, 'item', newItem.name);
            handleRowChange(pendingNewItemRowId, 'itemCode', newItem.code || '');
            const hsnVal = newItem.hsn || newItem.hsnSac || '';
            if (hsnVal) {
              handleRowChange(pendingNewItemRowId, 'hsn', hsnVal);
              handleRowChange(pendingNewItemRowId, 'hsnSac', hsnVal);
            }
            const catVal = newItem.category || (Array.isArray(newItem.categories) && newItem.categories[0]) || 'General';
            if (catVal) {
              handleRowChange(pendingNewItemRowId, 'category', catVal);
              handleRowChange(pendingNewItemRowId, 'itemCategory', catVal);
            }
            if (newItem.batchNo) handleRowChange(pendingNewItemRowId, 'batchNo', newItem.batchNo);
            if (newItem.serialNo) handleRowChange(pendingNewItemRowId, 'serialNo', newItem.serialNo);
            if (newItem.modelNo) handleRowChange(pendingNewItemRowId, 'modelNo', newItem.modelNo);
            if (newItem.expDate) handleRowChange(pendingNewItemRowId, 'expDate', newItem.expDate);
            if (newItem.mfgDate) handleRowChange(pendingNewItemRowId, 'mfgDate', newItem.mfgDate);
            if (newItem.size) handleRowChange(pendingNewItemRowId, 'size', newItem.size);
            if (newItem.count) handleRowChange(pendingNewItemRowId, 'count', String(newItem.count));
            const discVal = newItem.discOnMrp ?? newItem.discMrpSale ?? newItem.discOnMrpSale;
            if (discVal !== undefined && discVal !== null && discVal !== '') {
              handleRowChange(pendingNewItemRowId, 'discOnMrp', String(discVal));
            }
            if (newItem.unit && newItem.unit !== 'NONE') {
              handleRowChange(pendingNewItemRowId, 'unit', newItem.unit);
            }
            if (newItem.salesPrice) {
              const rawPrice = String(newItem.salesPrice).replace(/[^0-9.]/g, '');
              handleRowChange(pendingNewItemRowId, 'pricePerUnit', rawPrice);
            }
            if (newItem.taxRate && newItem.taxRate !== 'None') {
              handleRowChange(pendingNewItemRowId, 'taxPercent', newItem.taxRate);
            }
            if (newItem.mrp) {
              handleRowChange(pendingNewItemRowId, 'mrp', newItem.mrp);
            }
            if (newItem.description) {
              handleRowChange(pendingNewItemRowId, 'description', newItem.description);
            }
          }
          setIsAddItemModalOpen(false);
          setPendingNewItemRowId(null);
        }}
      />

      {/* ADD NEW PARTY / CUSTOMER POPUP MODAL */}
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

      {/* QUICK CALCULATOR MODAL */}
      <QuickCalculatorModal isOpen={showCalculator} onClose={() => setShowCalculator(false)} />

      {/* DRAWER MODAL 1: Payment Terms Modal */}
      {drawerModal === 'paymentTerms' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 font-sans">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#753c8d]" />
                <h3 className="font-bold text-sm text-slate-900">Set Payment Terms</h3>
              </div>
              <button
                type="button"
                onClick={() => setDrawerModal(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Choose the default payment term and configure available options for invoices.
              </p>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {paymentTermsList.map((term, index) => (
                  <div
                    key={index}
                    className={`flex items-center justify-between p-2.5 rounded-xl border transition ${
                      defaultPaymentTerm === term
                        ? 'bg-sky-50/60 border-sky-400'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer flex-1">
                      <input
                        type="radio"
                        name="defaultTermRadio"
                        checked={defaultPaymentTerm === term}
                        onChange={() => setDefaultPaymentTerm(term)}
                        className="w-4 h-4 text-sky-600 accent-sky-600 cursor-pointer"
                      />
                      <span className="font-bold text-xs text-slate-800">{term}</span>
                      {defaultPaymentTerm === term && (
                        <span className="text-[10px] bg-sky-100 text-sky-700 px-2 py-0.5 rounded-full font-bold">
                          DEFAULT
                        </span>
                      )}
                    </label>
                    {term !== 'Due on Receipt' && (
                      <button
                        type="button"
                        onClick={() => {
                          const updated = paymentTermsList.filter((t) => t !== term);
                          setPaymentTermsList(updated);
                          if (defaultPaymentTerm === term) setDefaultPaymentTerm('Due on Receipt');
                        }}
                        className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Add New Term */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  placeholder="New payment term (e.g. Net 10)"
                  value={newPaymentTerm}
                  onChange={(e) => setNewPaymentTerm(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-500 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newPaymentTerm.trim() && !paymentTermsList.includes(newPaymentTerm.trim())) {
                      setPaymentTermsList([...paymentTermsList, newPaymentTerm.trim()]);
                      setNewPaymentTerm('');
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg cursor-pointer transition"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDrawerModal(null)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  settingsStorage.updateSetting('paymentTermsList', paymentTermsList);
                  settingsStorage.updateSetting('defaultPaymentTerm', defaultPaymentTerm);
                  updateCurrentTab({ paymentTerms: defaultPaymentTerm });
                  setDrawerModal(null);
                }}
                className="px-4 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#632d78] text-white rounded-lg shadow-xs cursor-pointer transition"
              >
                Save Terms
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DRAWER MODAL 2: Additional Charges Modal */}
      {drawerModal === 'additionalCharges' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 font-sans">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-[#753c8d]" />
                <h3 className="font-bold text-sm text-slate-900">Additional Charges</h3>
              </div>
              <button
                type="button"
                onClick={() => setDrawerModal(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Enter delivery, packaging, and extra handling charges to add to this invoice.
              </p>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Shipping / Freight Charges (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={shippingCharge}
                    onChange={(e) => setShippingCharge(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-500 focus:bg-white font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Packaging Charges (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={packagingCharge}
                    onChange={(e) => setPackagingCharge(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-500 focus:bg-white font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Other / Handling Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={otherCharge}
                    onChange={(e) => setOtherCharge(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-500 focus:bg-white font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDrawerModal(null)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const s = parseFloat(shippingCharge) || 0;
                  const p = parseFloat(packagingCharge) || 0;
                  const o = parseFloat(otherCharge) || 0;
                  const total = s + p + o;
                  updateCurrentTab({
                    shippingCharge,
                    packagingCharge,
                    otherCharge,
                    additionalChargesTotal: total,
                  });
                  setDrawerModal(null);
                }}
                className="px-4 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#632d78] text-white rounded-lg shadow-xs cursor-pointer transition"
              >
                Apply Charges
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default withDraftScope(CreateSaleInvoiceFull, { key: 'saleInvoice', clearDraft: () => salesStorage.clearSaleInvoiceDraftTabs(), editProp: 'editInvoiceData' });
