import {
  Calculator,
  Camera,
  ChevronDown,
  FileText,
  ListCollapse,
  Phone,
  Plus,
  Settings,
  X
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { getCatalogItemsForGodown } from '../../../data/catalogItems';
import { useActiveGstRates, getTaxRateNumber, INDIAN_STATES } from '../../../data/taxRates';
import { normalizeUnit } from '../../../data/units';
import useDocumentNumberPreview from '../../../hooks/useDocumentNumberPreview';
import useGodowns from '../../../hooks/useGodowns';
import { formatDateDisplay, formatToDisplayTime, getCurrentLocalDisplayTimeString } from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import partiesStorage from '../../../utils/partiesStorage';
import withDraftScope, { useUnsavedTabs } from '../../common/withDraftScope';
import salesStorage, { describeSaveError, isMockDraftRow, sanitizeDraftRows } from '../../../utils/salesStorage';
import { isPartySelectionError, notifyPartyError, partyErrorMessage, requireParty } from '../../../utils/partyValidation';
import { ensureUniqueTabNumbers, getNextUniqueTabNumber } from '../../../utils/tabUtils';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import AppDatePicker from '../../common/AppDatePicker';
import AppTimePicker from '../../common/AppTimePicker';
import DocumentNumberHint from '../../common/DocumentNumberHint';
import { usePartySelectPopup } from '../../common/MasterSelectPopup';
import QuickCalculatorModal from '../../common/QuickCalculatorModal';
import TransactionGrid from '../../common/TransactionGrid';
import PartyModalDialog from '../parties/PartyModalDialog';

const createInitialRow = (id, isFirst = false, isConfirmed = false) => ({
  id,
  isFirst,
  isConfirmed,
  category: 'ALL',
  item: '',
  itemCode: '',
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
  priceWithoutTax: true,
  discountPercent: '',
  discountAmount: '',
  taxPercent: 'Select',
  taxAmount: '',
  amount: ''
});

const createInitialTabData = (id, num = null, existingTabs = []) => {
  const nextFormatted = num || (salesStorage.getNextEstimateNumber ? salesStorage.getNextEstimateNumber(0, existingTabs) : 'EST-001');
  return {
    id,
    name: `Estimate #${nextFormatted}`,
    partyName: '',
    billingName: '',
    phoneNo: '',
    refNo: nextFormatted,
    autoNumber: true,
    isTimeManual: false,
    invoiceDate: formatDateDisplay(new Date()),
    invoiceTime: getCurrentLocalDisplayTimeString(),
    stateOfSupply: 'Select',
    godown: 'Main Godown',
    rows: [
      createInitialRow(1, true, false),
      createInitialRow(2, false, false)
    ],
    overallDiscountPercent: '',
    overallDiscountAmount: '',
    overallTaxType: 'None',
    isRoundOff: true,
    roundOffAmount: '0.00',
    terms: '',
    showTerms: false,
    description: '',
    showDesc: false,
    images: [],
    documents: []
  };
};

const createTabDataFromExisting = (data, id = 1) => {
  const isDuplicate = Boolean(data.isDuplicate);
  const docNo = isDuplicate ? '' : (data.refNo || data.estimateNumber || data.docNo || '');
  const nextNumber = salesStorage.getNextEstimateNumber ? salesStorage.getNextEstimateNumber(Math.max(0, id - 1)) : 'EST-001';
  const tabName = isDuplicate ? `Duplicate Estimate (${data.duplicateOf || 'New'})` : (docNo ? `Edit ${docNo}` : `Estimate #${id}`);

  let cleanRows = [];
  if (Array.isArray(data.rows) && data.rows.length > 0) {
    cleanRows = sanitizeDraftRows(data.rows.filter((r) => !isMockDraftRow(r)));
  } else if (Array.isArray(data.items) && data.items.length > 0) {
    cleanRows = sanitizeDraftRows(data.items.filter((r) => !isMockDraftRow(r)));
  }

  if (cleanRows.length === 0) {
    cleanRows = [
      createInitialRow(1, true, false),
      createInitialRow(2, false, false)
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
    invoiceDate: data.date ? formatDateDisplay(data.date) : formatDateDisplay(new Date()),
    invoiceTime: data.time ? formatToDisplayTime(data.time) : getCurrentLocalDisplayTimeString(),
    stateOfSupply: data.stateOfSupply || 'Select',
    godown: data.godown || 'Main Godown',
    rows: cleanRows,
    overallDiscountPercent: String(data.overallDiscountPercent || ''),
    overallDiscountAmount: String(data.overallDiscountAmount || ''),
    overallTaxType: data.overallTaxType || 'None',
    isRoundOff: true,
    roundOffAmount: '0.00',
    terms: data.terms || '',
    showTerms: Boolean(data.terms),
    description: data.description || '',
    showDesc: Boolean(data.description),
    images: [],
    documents: []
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

function CreateEstimateFull({ onClose, onSave, editData = null }) {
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

  // Tabs state with draft persistence
  const [tabs, setTabs] = useState(() => {
    if (editData) return [createTabDataFromExisting(editData, 1)];
    const saved = ensureUniqueTabNumbers(salesStorage.getEstimateDraftTabs(), 'Estimate #');
    if (saved && Array.isArray(saved) && saved.length > 0) {
      return saved;
    }
    return [createInitialTabData(1, '1')];
  });
  const [activeTabId, setActiveTabId] = useState(1);
  const [showCalculator, setShowCalculator] = useState(false);
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [pendingNewItemRowId, setPendingNewItemRowId] = useState(null);
  const [pendingNewItemName, setPendingNewItemName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showAddPartyModal, setShowAddPartyModal] = useState(false);
  const [addPartyForm, setAddPartyForm] = useState(initialAddPartyState);

  useUnsavedTabs(tabs);
  useEffect(() => {
    if (!editData && tabs && tabs.length > 0) {
      salesStorage.saveEstimateDraftTabs(tabs);
    }
  }, [tabs, editData]);

  const [prevEditDataId, setPrevEditDataId] = useState(() => editData?.id || null);
  if (editData && editData.id !== prevEditDataId) {
    setPrevEditDataId(editData.id);
    setTabs([createTabDataFromExisting(editData, 1)]);
  }

  // Active tab helper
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

  // State for party dropdown
  const { godowns } = useGodowns();
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const partyInputRef = useRef(null);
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

  const getEstimatePreviewRefNo = (val) => {
    if (!val || String(val).trim() === '') {
      return salesStorage.getNextEstimateNumber ? salesStorage.getNextEstimateNumber() : 'EST-001';
    }
    const str = String(val).trim();
    if (/^EST-/i.test(str)) {
      const match = str.match(/^EST-?0*(\d+)$/i);
      return match ? `EST-${match[1].padStart(3, '0')}` : str.toUpperCase();
    }
    if (/^\d+$/.test(str)) {
      return `EST-${str.padStart(3, '0')}`;
    }
    return str;
  };

  const previewRefNo = getEstimatePreviewRefNo(currentTab.refNo);

  // New estimates show the server's next number until the user types their own.
  const numberIsAuto = !currentTab.isExisting && currentTab.autoNumber !== false;
  useDocumentNumberPreview({
    docType: 'ESTIMATE',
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
    const initialName = (currentTab.partyName || '').trim();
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

  // State for item autocomplete dropdown
  const [activeItemDropdown, setActiveItemDropdown] = useState(null); // { rowId, rect }
  const itemInputRefs = useRef({});

  // Hidden file inputs
  const imageInputRef = useRef(null);
  const docInputRef = useRef(null);

  // Close item dropdown on scroll or outside click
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
    const nextFormatted = salesStorage.getNextEstimateNumber ? salesStorage.getNextEstimateNumber(0, tabs) : 'EST-001';
    const newTab = createInitialTabData(newId, nextFormatted, tabs);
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
      // If the last row is already an empty unconfirmed row, don't duplicate
      const lastRow = tab.rows[tab.rows.length - 1];
      if (lastRow && !lastRow.isConfirmed && (!lastRow.item || lastRow.item.trim() === '')) {
        return tab;
      }
      const nextId = Date.now();
      return {
        ...tab,
        rows: [...tab.rows, createInitialRow(nextId, false, false)]
      };
    });
  };

  const handleConfirmRow = (rowId) => {
    updateCurrentTab((tab) => {
      const targetRow = tab.rows.find((r) => r.id === rowId);
      if (!targetRow) return tab;

      // Recalculate row values properly
      const qty = parseFloat(targetRow.qty) || 1;
      const price = parseFloat(targetRow.pricePerUnit) || 0;
      const subtotal = qty * price;

      let discAmt = 0;
      if (targetRow.discountPercent) {
        discAmt = (subtotal * (parseFloat(targetRow.discountPercent) || 0)) / 100;
      } else if (targetRow.discountAmount) {
        discAmt = parseFloat(targetRow.discountAmount) || 0;
      }

      const taxable = Math.max(0, subtotal - discAmt);
      const taxRate = getTaxRateNumber(targetRow.taxPercent);

      const taxAmt = taxRate > 0 ? (taxable * taxRate) / 100 : 0;
      const finalAmt = (taxable + taxAmt).toFixed(2);

      const updatedRows = tab.rows.map((r) => {
        if (r.id === rowId) {
          return {
            ...r,
            qty: String(qty),
            pricePerUnit: r.pricePerUnit || (price > 0 ? String(price) : '0'),
            discountAmount: discAmt > 0 ? discAmt.toFixed(2) : r.discountAmount,
            taxAmount: taxAmt > 0 ? taxAmt.toFixed(2) : r.taxAmount,
            amount: finalAmt,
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
        const nextId = Date.now() + 1;
        updatedRows.push(createInitialRow(nextId, false, false));
      }

      return { ...tab, rows: updatedRows };
    });
  };

  const handleClearOrRemoveRow = (rowId) => {
    updateCurrentTab((tab) => {
      const targetRow = tab.rows.find((r) => r.id === rowId);
      // If there are multiple rows and this row is an empty row at the end, remove it
      if (tab.rows.length > 1 && (!targetRow?.item || targetRow.item.trim() === '')) {
        return {
          ...tab,
          rows: tab.rows.filter((r) => r.id !== rowId)
        };
      }
      // Otherwise reset/clear the item details on this row
      return {
        ...tab,
        rows: tab.rows.map((r) => {
          if (r.id === rowId) {
            return createInitialRow(r.id, r.isFirst, false);
          }
          return r;
        })
      };
    });
  };

  const handleRemoveRow = (rowId) => {
    updateCurrentTab((tab) => {
      if (tab.rows.length === 1) {
        return {
          ...tab,
          rows: [createInitialRow(Date.now(), true, false)]
        };
      }
      return {
        ...tab,
        rows: tab.rows.filter((r) => r.id !== rowId)
      };
    });
  };

  const getRowAvailableStock = (r) => {
    if (!r || (!r.item && !r.itemCode)) return null;
    const currentGodown = (r.godown || currentTab?.godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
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

    for (const other of (currentTab?.rows || [])) {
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

        // Recalculate amount
        const qty = parseFloat(field === 'qty' ? sanitizedValue : updated.qty) || 0;
        const price = parseFloat(field === 'pricePerUnit' ? sanitizedValue : updated.pricePerUnit) || 0;
        let subtotal = qty * price;

        if (field === 'discountPercent') {
          const discPct = parseFloat(value);
          if (!isNaN(discPct) && discPct > 0 && subtotal > 0) {
            updated.discountAmount = ((subtotal * discPct) / 100).toFixed(2);
          } else if (value === '' || discPct === 0) {
            updated.discountAmount = '';
          }
        } else if (field === 'discountAmount') {
          const discAmt = parseFloat(value);
          if (!isNaN(discAmt) && discAmt > 0 && subtotal > 0) {
            updated.discountPercent = ((discAmt / subtotal) * 100).toFixed(2);
          } else if (value === '' || discAmt === 0) {
            updated.discountPercent = '';
          }
        }

        let discAmt = 0;
        if (field === 'discountAmount') {
          discAmt = parseFloat(value) || 0;
        } else if (field === 'discountPercent') {
          discAmt = subtotal > 0 ? (subtotal * (parseFloat(value) || 0)) / 100 : 0;
        } else if (updated.discountAmount) {
          discAmt = parseFloat(updated.discountAmount) || 0;
        } else if (updated.discountPercent) {
          discAmt = subtotal > 0 ? (subtotal * (parseFloat(updated.discountPercent) || 0)) / 100 : 0;
        }

        const afterDiscount = Math.max(0, subtotal - discAmt);
        const taxRate = getTaxRateNumber(updated.taxPercent);
        const taxAmt = taxRate > 0 ? (afterDiscount * taxRate) / 100 : 0;
        if (field !== 'taxAmount') {
          if (taxRate > 0) {
            updated.taxAmount = taxAmt.toFixed(2);
          } else {
            updated.taxAmount = '';
          }
        }

        const finalRowAmt = afterDiscount + taxAmt;
        if (field !== 'amount') {
          updated.amount = finalRowAmt > 0 ? finalRowAmt.toFixed(2) : '';
        }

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
        const currentGodown = (r.godown || tab.godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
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
        const subtotal = Math.max(0, qty * price - discAmt);
        const tax = (subtotal * taxRate) / 100;
        const finalAmt = (subtotal + tax).toFixed(2);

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
          itemCode: itm.code || itm.itemCode || '',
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
          pricePerUnit: String(price || '0'),
          taxPercent: itm.taxPercent ? `GST@${itm.taxPercent}%` : 'Select',
          taxAmount: tax > 0 ? tax.toFixed(2) : '',
          amount: finalAmt,
          isConfirmed: false,
          isService: isItemService,
        };
      });

      return { ...tab, rows: updatedRows };
    });
  };

  // Calculations for Totals
  const totalCount = currentTab.rows.reduce((sum, r) => {
    const c = parseFloat(r.count);
    const effectiveCount = (!isNaN(c) && c > 0) ? c : 1;
    const q = parseFloat(r.qty) || 0;
    return sum + (q > 0 ? (effectiveCount * q) : ((!isNaN(c) && c > 0) ? c : 0));
  }, 0);
  const totalQty = currentTab.rows.reduce((sum, r) => sum + (parseFloat(r.qty) || 0), 0);
  const totalFreeQty = currentTab.rows.reduce((sum, r) => sum + (parseFloat(r.freeQty) || 0), 0);
  const totalRowDiscount = currentTab.rows.reduce((sum, r) => sum + (parseFloat(r.discountAmount) || 0), 0);
  const totalRowTax = currentTab.rows.reduce((sum, r) => sum + (parseFloat(r.taxAmount) || 0), 0);
  const rawSubtotal = currentTab.rows.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);

  // Overall Discount calculation
  let overallDiscount = 0;
  if (currentTab.overallDiscountAmount) {
    overallDiscount = parseFloat(currentTab.overallDiscountAmount) || 0;
  } else if (currentTab.overallDiscountPercent) {
    const pct = parseFloat(currentTab.overallDiscountPercent) || 0;
    overallDiscount = (rawSubtotal * pct) / 100;
  }

  const afterOverallDiscount = Math.max(0, rawSubtotal - overallDiscount);

  // Overall Tax
  let overallTaxAmount = 0;
  const overallTaxRate = getTaxRateNumber(currentTab.overallTaxType);
  if (overallTaxRate > 0) {
    overallTaxAmount = (afterOverallDiscount * overallTaxRate) / 100;
  }

  const finalComputedTotal = afterOverallDiscount + overallTaxAmount;
  const roundedTotal = currentTab.isRoundOff ? Math.round(finalComputedTotal) : finalComputedTotal;
  const roundOffDiff = (roundedTotal - finalComputedTotal).toFixed(2);

  // Save handler
  const handleSave = async () => {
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
      const estimateRecord = {
      id: editData?.id || Date.now(),
      isNewDocument: !currentTab.isExisting,
      autoNumber: numberIsAuto,
      refNo: previewRefNo,
      estimateNo: previewRefNo,
      estimateNumber: previewRefNo,
      docNo: previewRefNo,
      date: currentTab.invoiceDate,
      time: currentTab.invoiceTime,
      party: partyCheck.partyName,
      partyName: partyCheck.partyName,
      partyId: partyCheck.partyId,
      billingName: currentTab.billingName,
      phoneNo: currentTab.phoneNo,
      total: roundedTotal,
      totalAmount: roundedTotal,
      grandTotal: roundedTotal,
      isRoundOff: Boolean(currentTab.isRoundOff),
      roundOff: Boolean(currentTab.isRoundOff),
      applyRoundOff: Boolean(currentTab.isRoundOff),
      roundOffAmount: Number(roundOffDiff),
      rows: currentTab.rows.filter((r) => r.item.trim() !== '' || r.amount !== ''),
      status: editData?.status || 'Open'
    };

    await salesStorage.saveEstimate(estimateRecord);

    if (tabs.length > 1) {
      alert(`Estimate ${estimateRecord.refNo} saved successfully!`);
      const remaining = tabs.filter((t) => t.id !== currentTab.id);
      setTabs(remaining);
      setActiveTabId(remaining[remaining.length - 1].id);
    } else {
      if (onSave) {
        onSave(estimateRecord);
      } else if (onClose) {
        onClose();
      }
    }
  } catch (err) {
    if (isPartySelectionError(err)) {
      notifyPartyError(partyErrorMessage(err));
      return;
    }
    console.error('Failed to save estimate:', err);
    alert(`Estimate not saved.\n\n${describeSaveError(err)}`);
  } finally {
    setIsSaving(false);
  }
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
      return { ...tab, godown: val, rows: updatedRows };
    });
  };

  const { openPartyPopup, partyPopup } = usePartySelectPopup({
    partyType: 'CUSTOMER',
    onSelect: handleSelectParty,
    onCreateNew: handleAddNewCustomer,
  });

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#f5f6f8] font-sans text-xs text-slate-800 select-none overflow-hidden">
      
      {/* 1. TOP TITLE / TAB HEADER BAR */}
      <div className="h-10 bg-[#eef1f5] border-b border-slate-300 flex items-center justify-between px-3 shrink-0">
        
        {/* Left: Tab Pill + New Tab (+) Button */}
        <div className="flex items-center gap-1">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-t-md text-xs font-semibold cursor-pointer border-t border-x transition ${
                  isActive
                    ? 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                    : 'bg-transparent border-transparent text-slate-600 hover:bg-slate-200/60'
                }`}
              >
                <span>{tab.name}</span>
                <button
                  type="button"
                  onClick={(e) => handleCloseTab(e, tab.id)}
                  className="text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded p-0.5 transition cursor-pointer"
                  title="Close Tab"
                >
                  <X className="w-3 h-3 stroke-[2.5]" />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={handleAddNewTab}
            title="Add New Estimate Tab"
            className="w-5 h-5 rounded-full bg-[#1976d2] hover:bg-[#1565c0] text-white flex items-center justify-center font-bold text-xs ml-1 shadow-xs transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
          </button>
        </div>

        {/* Center: Customer Support Banner */}
        <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-600 font-medium">
          <span className="text-slate-700 font-semibold">Customer Support :</span>
          <span className="flex items-center gap-1 text-[#1976d2]">
            <Phone className="w-3 h-3 fill-current stroke-none" />
            <a href="tel:+919333911911" className="hover:underline font-semibold">+91-9333911911</a>
            <a href="tel:+917795687633" className="hover:underline font-semibold ml-1">+917795687633</a>
          </span>
          <span className="text-sky-500 font-bold mx-1">((•))</span>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              alert('Connecting to instant online support...');
            }}
            className="text-[#1976d2] font-semibold hover:underline"
          >
            Get Instant Online Support
          </a>
        </div>

        {/* Right: Quick Tools & Close Page */}
        <div className="flex items-center gap-3 text-slate-500">
          <button
            type="button"
            onClick={() => setShowCalculator((prev) => !prev)}
            className="hover:text-slate-800 transition cursor-pointer"
            title="Calculator"
          >
            <Calculator className="w-4 h-4" />
          </button>
          <button
            type="button"
            className="hover:text-slate-800 transition cursor-pointer"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-full bg-slate-300/70 hover:bg-slate-400/80 text-slate-600 hover:text-slate-900 flex items-center justify-center transition cursor-pointer"
            title="Close Page"
          >
            <X className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* 2. SUB-HEADER BAR: Estimate/Quotation Title & Godown */}
      <div className="h-12 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">
          Estimate/Quotation
        </h1>

        <div className="relative">
          <select
            value={(currentTab.godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim()}
            onChange={(e) => handleGodownChange(e.target.value)}
            className="px-3 py-1 bg-[#eaf3fe] hover:bg-sky-100 text-[#1976d2] border border-[#b9d7fb] rounded font-semibold text-xs appearance-none pr-8 cursor-pointer outline-none transition shadow-2xs"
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
          <ChevronDown className="w-3.5 h-3.5 text-[#1976d2] absolute right-2.5 top-2 pointer-events-none" />
        </div>
      </div>

      {/* 3. SCROLLABLE BODY */}
      <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-[#f8f9fa]">
        
        {/* UPPER FORM METADATA ROW */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Side: 3 Input Boxes (Search Party, Billing Name, Phone No.) */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
            
            {/* Box 1: Search by Name/Phone * */}
            <div ref={partyDropdownRef} className="relative">
              <div
                onClick={() => setShowPartyDropdown(true)}
                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs font-medium flex items-center justify-between cursor-pointer hover:border-slate-400 focus-within:border-sky-500 shadow-2xs"
              >
                <input
                  ref={partyInputRef}
                  type="text"
                  placeholder="Search by Name/Phone *"
                  data-party-field="customer"
                  aria-required="true"
                  value={currentTab.partyName}
                  onFocus={() => setShowPartyDropdown(true)}
                  onChange={(e) => {
                    // Typing replaces the selection (partyId cleared): the save resolves the text to an existing party.
                    updateCurrentTab({ partyName: e.target.value, billingName: e.target.value, partyId: null });
                    setShowPartyDropdown(true);
                  }}
                  onDoubleClick={() => {
                    setShowPartyDropdown(false);
                    openPartyPopup();
                  }}
                  title="Double-click to search customers"
                  aria-label="Customer"
                  className="w-full bg-transparent outline-none placeholder:text-slate-400 font-semibold text-slate-800"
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
                  <ChevronDown className="w-4 h-4 shrink-0" />
                </button>
              </div>

              {/* Party dropdown list */}
              {showPartyDropdown && (
                <div className="absolute left-0 top-full mt-1 w-full bg-white border border-slate-200 rounded-md shadow-xl z-50 p-2 text-xs">
                  <button
                    type="button"
                    onClick={handleAddNewCustomer}
                    className="flex items-center gap-1.5 text-sky-600 hover:text-sky-700 font-bold mb-2 cursor-pointer w-full text-left p-1 rounded hover:bg-sky-50 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{currentTab.partyName && currentTab.partyName.trim() ? `Add "${currentTab.partyName.trim()}" as Customer` : 'Add Customer'}</span>
                  </button>
                  <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                    {partiesList
                      .filter((p) =>
                        !currentTab.partyName ||
                        (p.name && p.name.toLowerCase().includes(currentTab.partyName.toLowerCase())) ||
                        (p.phone && p.phone.includes(currentTab.partyName))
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

            {/* Box 2: Billing Name(Optional) */}
            <input
              type="text"
              placeholder="Billing Name(Optional)"
              value={currentTab.billingName}
              onChange={(e) => updateCurrentTab({ billingName: e.target.value })}
              className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs font-medium outline-none focus:border-sky-500 shadow-2xs placeholder:text-slate-400"
            />

            {/* Box 3: Phone No. */}
            <input
              type="text"
              inputMode="tel"
              placeholder="+91 Phone No. (or 10 digits)"
              value={currentTab.phoneNo}
              maxLength={getPhoneMaxLength(currentTab.phoneNo)}
              onChange={(e) => updateCurrentTab({ phoneNo: formatPhoneInput(e.target.value) })}
              className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs font-medium outline-none focus:border-sky-500 shadow-2xs placeholder:text-slate-400"
            />
          </div>

          {/* Right Side: Meta Summary Fields (Ref No, Invoice Date, Time, State of Supply) */}
          <div className="lg:col-span-4 space-y-1.5 text-xs font-medium text-slate-600 pl-0 lg:pl-8">
            
            {/* Ref No. */}
            <div className="flex items-center justify-between">
              <span className="text-slate-500 inline-flex items-center">
                Ref No.
                <DocumentNumberHint auto={numberIsAuto} />
              </span>
              <div className="relative">
                <input
                  type="text"
                  aria-label="Estimate Number"
                  value={currentTab.refNo}
                  placeholder="EST-001"
                  onChange={(e) => updateCurrentTab({ refNo: e.target.value, autoNumber: false })}
                  className="w-36 bg-transparent text-right font-bold text-slate-900 outline-none border-b border-dashed border-slate-300 focus:border-sky-500 py-0.5"
                />
              </div>
            </div>

            {/* Invoice Date */}
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Invoice Date</span>
              <div className="flex items-center justify-end">
                <AppDatePicker
                  value={currentTab.invoiceDate}
                  onChange={(d) => updateCurrentTab({ invoiceDate: d })}
                  outputFormat="DD/MM/YYYY"
                  align="right"
                  className="font-bold text-slate-900"
                />
              </div>
            </div>

            {/* Time */}
            <div className="flex items-center justify-between">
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
              <span className="text-slate-500">State of supply</span>
              <div className="relative">
                <select
                  value={currentTab.stateOfSupply}
                  onChange={(e) => updateCurrentTab({ stateOfSupply: e.target.value })}
                  className="bg-transparent text-right font-bold text-slate-800 pr-5 outline-none cursor-pointer appearance-none"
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
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-0 top-1 pointer-events-none" />
              </div>
            </div>
          </div>
        </div>

        {/* 4. ITEMS TABLE */}
        <TransactionGrid
          rows={currentTab.rows}
          setRows={(updater) =>
            updateCurrentTab((tab) => ({
              ...tab,
              rows: typeof updater === 'function' ? updater(tab.rows) : updater,
            }))
          }
          godown={currentTab.godown || "Main Godown"}
          totalCountSum={totalCount}
          totalQtySum={totalQty}
          totalFreeQtySum={totalFreeQty}
          totalDiscountSum={totalRowDiscount}
          totalTaxSum={totalRowTax}
          subtotalSum={rawSubtotal}
        />

        {/* 5. BOTTOM SECTION: Action Buttons & Calculation Block */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-2">
          
          {/* Left Buttons: Terms, Description, Image, Document */}
          <div className="lg:col-span-6 flex flex-wrap gap-4 items-start">
            
            {/* Column 1: ADD TERMS & CONDITIONS */}
            <div>
              <button
                type="button"
                onClick={() => updateCurrentTab({ showTerms: !currentTab.showTerms })}
                className="flex items-center gap-2 border border-slate-300 rounded-lg px-4 py-2 bg-white text-slate-500 font-semibold text-xs hover:border-slate-400 shadow-2xs transition cursor-pointer"
              >
                <ListCollapse className="w-4 h-4 text-slate-400" />
                <span>ADD TERMS &amp; CONDITIONS</span>
              </button>

              {currentTab.showTerms && (
                <div className="mt-2 w-72">
                  <textarea
                    placeholder="Enter terms and conditions..."
                    value={currentTab.terms}
                    onChange={(e) => updateCurrentTab({ terms: e.target.value })}
                    rows={3}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs outline-none focus:border-sky-500 shadow-2xs resize-none"
                  />
                </div>
              )}
            </div>

            {/* Column 2: Stack of 3 buttons (ADD DESCRIPTION, ADD IMAGE, ADD DOCUMENT) */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => updateCurrentTab({ showDesc: !currentTab.showDesc })}
                className="flex items-center gap-2 border border-slate-300 rounded-lg px-4 py-2 bg-white text-slate-500 font-semibold text-xs hover:border-slate-400 shadow-2xs transition cursor-pointer w-44"
              >
                <FileText className="w-4 h-4 text-slate-400" />
                <span>ADD DESCRIPTION</span>
              </button>

              {currentTab.showDesc && (
                <div className="w-64 pb-2">
                  <textarea
                    placeholder="Enter invoice description..."
                    value={currentTab.description}
                    onChange={(e) => updateCurrentTab({ description: e.target.value })}
                    rows={2}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-sky-500 shadow-2xs resize-none"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="flex items-center gap-2 border border-slate-300 rounded-lg px-4 py-2 bg-white text-slate-500 font-semibold text-xs hover:border-slate-400 shadow-2xs transition cursor-pointer w-44"
              >
                <Camera className="w-4 h-4 text-slate-400" />
                <span>ADD IMAGE</span>
              </button>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    alert(`Image attached: ${e.target.files[0].name}`);
                  }
                }}
              />

              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="flex items-center gap-2 border border-slate-300 rounded-lg px-4 py-2 bg-white text-slate-500 font-semibold text-xs hover:border-slate-400 shadow-2xs transition cursor-pointer w-44"
              >
                <FileText className="w-4 h-4 text-slate-400" />
                <span>ADD DOCUMENT</span>
              </button>
              <input
                ref={docInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    alert(`Document attached: ${e.target.files[0].name}`);
                  }
                }}
              />
            </div>
          </div>

          {/* Right Calculations Box */}
          <div className="lg:col-span-6 space-y-3 font-semibold text-slate-700">
            
            {/* Row 1: Discount (%) - (₹) */}
            <div className="flex items-center justify-end gap-3 text-xs">
              <span className="text-slate-600 font-bold">Discount</span>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <input
                    type="text"
                    value={currentTab.overallDiscountPercent}
                    onChange={(e) => {
                      const pct = e.target.value;
                      const numPct = parseFloat(pct) || 0;
                      const amt = numPct && rawSubtotal > 0 ? ((rawSubtotal * numPct) / 100).toFixed(2) : '';
                      updateCurrentTab({ overallDiscountPercent: pct, overallDiscountAmount: amt });
                    }}
                    className="w-16 bg-white border border-slate-300 rounded px-2 py-1 text-right text-xs outline-none focus:border-sky-500"
                  />
                  <span className="ml-1 text-slate-500 font-medium">(%)</span>
                </div>
                <span className="text-slate-400 font-bold">-</span>
                <div className="relative">
                  <input
                    type="text"
                    value={currentTab.overallDiscountAmount}
                    onChange={(e) => {
                      const amt = e.target.value;
                      const numAmt = parseFloat(amt) || 0;
                      const pct = numAmt && rawSubtotal > 0 ? ((numAmt / rawSubtotal) * 100).toFixed(2) : '';
                      updateCurrentTab({ overallDiscountAmount: amt, overallDiscountPercent: pct });
                    }}
                    className="w-20 bg-white border border-slate-300 rounded px-2 py-1 text-right text-xs outline-none focus:border-sky-500"
                  />
                  <span className="ml-1 text-slate-500 font-medium">(₹)</span>
                </div>
              </div>
            </div>

            {/* Row 2: Tax dropdown + Amount */}
            <div className="flex items-center justify-end gap-4 text-xs">
              <span className="text-slate-600 font-bold">Tax</span>
              <div className="flex items-center gap-4">
                <div className="relative">
                  <select
                    value={currentTab.overallTaxType}
                    onChange={(e) => updateCurrentTab({ overallTaxType: e.target.value })}
                    className="bg-white border border-slate-300 rounded px-3 py-1 pr-6 text-xs font-bold text-slate-700 outline-none appearance-none cursor-pointer"
                  >
                    {activeGstRates.map((rate) => (
                      <option key={rate} value={rate}>
                        {rate}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2 top-1.5 pointer-events-none" />
                </div>
                <span className="w-16 text-right font-bold text-slate-800">
                  {overallTaxAmount ? overallTaxAmount.toFixed(2) : 0}
                </span>
              </div>
            </div>

            {/* Row 3: Round Off + Total */}
            <div className="flex items-center justify-end gap-4 pt-1">
              {/* Checkbox Round Off */}
              <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={currentTab.isRoundOff}
                  onChange={(e) => updateCurrentTab({ isRoundOff: e.target.checked })}
                  className="w-4 h-4 accent-[#1976d2] rounded cursor-pointer"
                />
                <span>Round Off</span>
              </label>

              {/* Adjustment amount input */}
              <input
                type="text"
                readOnly
                value={roundOffDiff}
                className="w-14 bg-white border border-slate-300 rounded px-2 py-1 text-right text-xs text-slate-600 outline-none font-medium"
              />

              {/* Total Label */}
              <span className="text-base font-bold text-slate-900 ml-2">Total</span>

              {/* Final Total Big Box */}
              <input
                type="text"
                readOnly
                value={roundedTotal ? roundedTotal.toLocaleString('en-IN') : ''}
                className="w-44 bg-white border border-slate-300 rounded px-3 py-1.5 text-right font-extrabold text-base text-slate-900 outline-none shadow-2xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 6. BOTTOM STICKY ACTION BAR */}
      <div className="h-14 bg-white border-t border-slate-200 px-6 flex items-center justify-end gap-3 shrink-0 shadow-sm">
        {/* Share Button */}
        <button
          type="button"
          onClick={() => alert('Share Estimate via WhatsApp / Email')}
          className="flex items-center gap-1.5 border border-blue-400 hover:border-blue-500 bg-white hover:bg-blue-50 text-[#1976d2] font-bold text-xs px-4 py-2 rounded-md shadow-2xs transition cursor-pointer"
        >
          <span>Share</span>
          <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
        </button>

        {/* Save Button */}
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className={`font-bold text-xs px-8 py-2 rounded-md shadow-sm transition ${
            isSaving
              ? 'bg-slate-400 text-white cursor-not-allowed opacity-75'
              : 'bg-[#1976d2] hover:bg-[#1565c0] text-white active:scale-95 cursor-pointer'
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

      {/* QUICK CALCULATOR MODAL */}
      <QuickCalculatorModal isOpen={showCalculator} onClose={() => setShowCalculator(false)} />
    </div>
  );
}

export default withDraftScope(CreateEstimateFull, { key: 'estimate', clearDraft: () => salesStorage.clearEstimateDraftTabs() });
