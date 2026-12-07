import {
  ChevronDown,
  ChevronRight,
  Minus,
  Settings,
  X
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { getCatalogItemsForGodown } from '../../../data/catalogItems';
import useGodowns from '../../../hooks/useGodowns';
import useBankAccounts from '../../../hooks/useBankAccounts';
import accountsStorage from '../../../utils/accountsStorage';
import { formatDateDisplay, getCurrentLocalDisplayTimeString } from '../../../utils/dateUtils';
import { encodeBankAccountMode, extractAccountIdFromPaymentMode, formatBankAccountLabel } from '../../../utils/paymentModes';
import itemsStorage from '../../../utils/itemsStorage';
import partiesStorage from '../../../utils/partiesStorage';
import withDraftScope, { useUnsavedTabs } from '../../common/withDraftScope';
import salesStorage from '../../../utils/salesStorage';
import settingsStorage from '../../../utils/settingsStorage';
import { PARTY_MESSAGES, isValidPartyId, notifyPartyError, requireParty } from '../../../utils/partyValidation';
import { ensureUniqueTabNumbers, getNextUniqueTabNumber } from '../../../utils/tabUtils';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import AppDatePicker from '../../common/AppDatePicker';
import AppTimePicker from '../../common/AppTimePicker';
import { printDocument } from '../../../documents/documentService';

// Helper to create an independent tab data object
const createInitialTab = (id, name, withSample = false) => ({
  id,
  name,
  billItems: withSample
    ? [
        {
          id: 1,
          itemCode: '38695037421',
          itemName: 'Sample Item',
          qty: 1.0,
          unit: 'NOS',
          priceWithoutTax: 100.0,
          discount: 0.0,
          taxApplied: 0.0,
          batch: '-',
          expDate: '-',
          mfgDate: '-',
          model: '-',
          size: '-',
          mrp: 100.0,
          freeQty: 0.0,
          total: 100.0,
        },
      ]
    : [],
  selectedRowIndex: 0,
  customerSearch: '',
  paymentMode: 'Cash',
  amountReceived: '',
  billDate: formatDateDisplay(new Date()),
  billTime: getCurrentLocalDisplayTimeString(),
  isTimeManual: false,
  billDiscount: 0,
  additionalCharges: 0,
  loyaltyPoints: 0,
  remarks: '',
});

function TaxzillaPosView({ onNavigateToCreateSale, onNavigateToCreatePurchase, onNavigateToSettings }) {
  // Tabs management with independent per-tab data (persisted in salesStorage)
  const [tabs, setTabs] = useState(() => {
    const saved = salesStorage.getPosDraftTabs();
    if (Array.isArray(saved) && saved.length > 0) return ensureUniqueTabNumbers(saved, '#');
    return [createInitialTab(1, '#1', false)];
  });
  const [activeTabId, setActiveTabId] = useState(() => {
    const saved = salesStorage.getPosDraftTabs();
    if (Array.isArray(saved) && saved.length > 0) return saved[0].id;
    return 1;
  });
  const [catalogVersion, setCatalogVersion] = useState(0);

  // Live real-time clock for POS bills unless manually set
  useEffect(() => {
    const timer = setInterval(() => {
      const nowTime = getCurrentLocalDisplayTimeString();
      setTabs((prevTabs) => {
        if (!Array.isArray(prevTabs) || prevTabs.length === 0) return prevTabs;
        let changed = false;
        const updated = prevTabs.map((t) => {
          if (!t.isTimeManual && t.billTime !== nowTime) {
            changed = true;
            return { ...t, billTime: nowTime };
          }
          return t;
        });
        return changed ? updated : prevTabs;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Parties list for customer search dropdown
  const [partiesList, setPartiesList] = useState(() => partiesStorage.getParties() || []);
  useEffect(() => {
    const handlePartiesUpdate = () => setPartiesList(partiesStorage.getParties() || []);
    window.addEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
    return () => window.removeEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
  }, []);

  useEffect(() => {
    const handleStorageChange = () => setCatalogVersion((v) => v + 1);
    window.addEventListener(itemsStorage.EVENT_NAME, handleStorageChange);
    window.addEventListener('taxzilla_sales_data_updated', handleStorageChange);
    return () => {
      window.removeEventListener(itemsStorage.EVENT_NAME, handleStorageChange);
      window.removeEventListener('taxzilla_sales_data_updated', handleStorageChange);
    };
  }, []);

  // Sync draft tabs to storage whenever tabs state updates
  useUnsavedTabs(tabs);
  useEffect(() => {
    if (Array.isArray(tabs) && tabs.length > 0) {
      salesStorage.savePosDraftTabs(tabs);
    }
  }, [tabs]);

  // Active Tab & Tab Data Helper
  const currentTab =
    (Array.isArray(tabs) && tabs.find((t) => t.id === activeTabId)) ||
    (Array.isArray(tabs) && tabs[0]) ||
    createInitialTab(1, '#1', false);

  const updateCurrentTab = (updater) => {
    setTabs((prev) => {
      const list = Array.isArray(prev) && prev.length > 0 ? prev : [createInitialTab(activeTabId || 1, '#1', false)];
      const hasActive = list.some((t) => t.id === activeTabId);
      const targetId = hasActive ? activeTabId : list[0].id;
      return list.map((tab) => {
        if (tab.id === targetId) {
          const updates = typeof updater === 'function' ? updater(tab) : updater;
          return { ...tab, ...updates };
        }
        return tab;
      });
    });
  };

  // Active tab's current bill state
  const billItems = currentTab.billItems || [];
  const selectedRowIndex = currentTab.selectedRowIndex || 0;
  const customerSearch = currentTab.customerSearch || '';
  const paymentMode = currentTab.paymentMode || 'Cash';
  const amountReceived = currentTab.amountReceived || '';
  const billDate = currentTab.billDate || formatDateDisplay(new Date());
  const billTime = currentTab.billTime || getCurrentLocalDisplayTimeString();

  const setBillItems = (newItems) => {
    updateCurrentTab((tab) => ({
      billItems: typeof newItems === 'function' ? newItems(tab.billItems || []) : newItems,
    }));
  };

  const setSelectedRowIndex = (idx) => {
    updateCurrentTab({ selectedRowIndex: idx });
  };

  const setCustomerSearch = (val) => {
    updateCurrentTab({ customerSearch: val });
  };

  const setPaymentMode = (val) => {
    updateCurrentTab({ paymentMode: val });
  };

  const setAmountReceived = (val) => {
    updateCurrentTab({ amountReceived: val });
  };

  const setBillDate = (val) => {
    updateCurrentTab({ billDate: val });
  };

  const setBillTime = (val) => {
    updateCurrentTab({ billTime: val, isTimeManual: true });
  };

  // Active Modal & Selection state
  const [activeModal, setActiveModal] = useState(null); // 'qty' | 'price' | 'itemDisc' | 'addCharges' | 'billDisc' | 'loyalty' | 'remarks' | 'breakup'
  const [modalInputValue, setModalInputValue] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef(null);

  // Customer dropdown & Add Customer modal
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [isAddCustomerModalOpen, setIsAddCustomerModalOpen] = useState(false);

  // Settings drawer state
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Discount modal state (% vs ₹)
  const [discountPercent, setDiscountPercent] = useState('');
  const [discountRupee, setDiscountRupee] = useState('');

  const { godowns } = useGodowns();
  const bankAccounts = useBankAccounts();
  const DEFAULT_POS_SETTINGS = {
    godown: 'Godown: Main Godown',
    billDiscount: true,
    billTax: true,
    freeItemQuantity: true,
    enableLoyaltyPoints: true,
    showWholesalePriceToggle: false,
    roundOfTotal: true,
    roundNearest: 'Nearest',
    roundTo: '1',
    searchAcrossSampleItems: false,
    directQuantityChange: true,
    primaryAction: 'saveAndPrint',
    pricing: 'withoutTax',
    cashPayment: true,
    creditPayment: true,
    chequePayment: true,
  };

  // POS settings: keys shared with Settings come from this firm's app settings (so Settings ▸
  // Transaction/Party changes apply here); POS-only preferences live in the firm's 'pos' namespace.
  const POS_SHARED_KEYS = {
    freeItemQuantity: 'freeItemQuantity',
    enableLoyaltyPoints: 'enableLoyaltyPoint',
    showWholesalePriceToggle: 'wholesalePrice',
    roundOfTotal: 'roundOffTotal',
    roundNearest: 'roundNearest',
    roundTo: 'roundTo',
  };
  const loadPosSettings = () => {
    const app = settingsStorage.getSettings();
    const posOnly = settingsStorage.getNamespace('pos', {}) || {};
    const shared = {};
    Object.entries(POS_SHARED_KEYS).forEach(([posKey, appKey]) => {
      if (app[appKey] !== undefined) shared[posKey] = app[appKey];
    });
    return { ...DEFAULT_POS_SETTINGS, ...posOnly, ...shared };
  };
  const [settings, setSettings] = useState(loadPosSettings);

  useEffect(() => {
    const reload = () => setSettings(loadPosSettings());
    const unsubscribe = settingsStorage.subscribe(reload);
    window.addEventListener('taxzilla_settings_ns_updated', reload);
    return () => {
      unsubscribe();
      window.removeEventListener('taxzilla_settings_ns_updated', reload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSetting = (key, val) => {
    setSettings((prev) => ({ ...prev, [key]: val }));
    if (POS_SHARED_KEYS[key]) {
      settingsStorage.updateSetting(POS_SHARED_KEYS[key], val);
    } else {
      const posOnly = settingsStorage.getNamespace('pos', {}) || {};
      settingsStorage.setNamespace('pos', { ...posOnly, [key]: val });
    }
  };

  // Wholesale Mode State
  const [isWholesalePriceMode, setIsWholesalePriceMode] = useState(false);

  // New Customer Form State (for Add Customer modal [Ctrl+D])
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newBillingAddress, setNewBillingAddress] = useState('');
  const [newShippingAddress, setNewShippingAddress] = useState('');
  const [sameAsBilling, setSameAsBilling] = useState(false);

  // Derived Calculations
  const subTotal = billItems.reduce(
    (sum, item) => sum + (parseFloat(item.total) || 0),
    0
  );
  const billDiscount = settings.billDiscount ? (parseFloat(currentTab.billDiscount) || 0) : 0;
  const loyaltyDiscount = settings.enableLoyaltyPoints ? (parseFloat(currentTab.loyaltyPoints) || 0) : 0;
  const additionalCharges = parseFloat(currentTab.additionalCharges) || 0;
  const unroundedTotal = Math.max(0, subTotal - billDiscount - loyaltyDiscount + additionalCharges);

  let roundOffAmount = 0;
  let totalAmount = unroundedTotal;

  if (settings.roundOfTotal && unroundedTotal > 0) {
    const step = parseFloat(settings.roundTo) || 1;
    if (settings.roundNearest === 'Up') {
      totalAmount = Math.ceil(unroundedTotal / step) * step;
    } else if (settings.roundNearest === 'Down') {
      totalAmount = Math.floor(unroundedTotal / step) * step;
    } else {
      totalAmount = Math.round(unroundedTotal / step) * step;
    }
    roundOffAmount = totalAmount - unroundedTotal;
  }

  const totalItems = billItems.length;
  const totalQty = billItems.reduce(
    (sum, item) => sum + (parseFloat(item.qty) || 0),
    0
  );
  const changeToReturn = Math.max(
    0,
    (parseFloat(amountReceived) || totalAmount) - totalAmount
  );

  const handleOpenUnitModal = () => {
    const currentUnit = (billItems[selectedRowIndex]?.unit || 'NOS').toUpperCase();
    setModalInputValue(currentUnit);
    setActiveModal('unit');
  };

  const applyUnitChange = (unitToApply) => {
    const targetUnit = (unitToApply || modalInputValue || 'NOS').trim().toUpperCase() || 'NOS';
    if (billItems.length > 0 && billItems[selectedRowIndex]) {
      const updated = [...billItems];
      updated[selectedRowIndex] = {
        ...updated[selectedRowIndex],
        unit: targetUnit,
      };
      setBillItems(updated);
    } else {
      const newItem = {
        id: Date.now(),
        itemCode: `38695${Math.floor(100000 + Math.random() * 900000)}`,
        itemName: 'Sample Item',
        qty: 1.0,
        unit: targetUnit,
        priceWithoutTax: 100.0,
        discount: 0.0,
        taxApplied: 0.0,
        taxPercent: 0.0,
        batch: '-',
        expDate: '-',
        mfgDate: '-',
        model: '-',
        size: '-',
        mrp: 100.0,
        freeQty: 0.0,
        total: 100.0,
      };
      setBillItems([newItem]);
      setSelectedRowIndex(0);
    }
    setActiveModal(null);
  };

  // Keybindings listener for shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ctrl+D: Add Customer Modal
      if (e.ctrlKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setIsAddCustomerModalOpen(true);
        setIsCustomerDropdownOpen(false);
        return;
      }

      // Avoid intercepting when modals are open unless ESC/Enter
      if (activeModal || isAddCustomerModalOpen || isSettingsOpen) {
        if (e.key === 'Escape') {
          setActiveModal(null);
          setIsAddCustomerModalOpen(false);
          setIsSettingsOpen(false);
        }
        return;
      }

      // F1: Search Item
      if (e.key === 'F1') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      // F2: Change Quantity
      else if (e.key === 'F2') {
        e.preventDefault();
        setModalInputValue(billItems[selectedRowIndex]?.qty || 1);
        setActiveModal('qty');
      }
      // F3: Item Discount
      else if (e.key === 'F3') {
        e.preventDefault();
        setModalInputValue(billItems[selectedRowIndex]?.discount || 0);
        setDiscountRupee(billItems[selectedRowIndex]?.discount || '');
        setDiscountPercent('');
        setActiveModal('itemDisc');
      }
      // F4: Remove Item
      else if (e.key === 'F4') {
        e.preventDefault();
        handleRemoveCurrentItem();
      }
      // F6: Change Unit
      else if (e.key === 'F6') {
        e.preventDefault();
        handleOpenUnitModal();
      }
      // F8: Additional Charges
      else if (e.key === 'F8') {
        e.preventDefault();
        setModalInputValue(currentTab.additionalCharges || '');
        setActiveModal('addCharges');
      }
      // F9: Bill Discount
      else if (e.key === 'F9') {
        e.preventDefault();
        if (settings.billDiscount) {
          setModalInputValue(currentTab.billDiscount || '');
          setActiveModal('billDisc');
        }
      }
      // F10: Loyalty Points
      else if (e.key === 'F10') {
        e.preventDefault();
        if (settings.enableLoyaltyPoints) {
          setModalInputValue(currentTab.loyaltyPoints || '');
          setActiveModal('loyalty');
        }
      }
      // F11: Search Customer
      else if (e.key === 'F11') {
        e.preventDefault();
        const custInput = document.getElementById('customer-search-input');
        custInput?.focus();
        setIsCustomerDropdownOpen(true);
      }
      // F12: Remarks
      else if (e.key === 'F12') {
        e.preventDefault();
        setModalInputValue(currentTab.remarks || '');
        setActiveModal('remarks');
      }
      // Ctrl+S: Save Bill (Save & New or primary action)
      else if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (settings.primaryAction === 'saveAndNew') {
          handleSaveAndNewBill();
        } else {
          handleSaveAndPrint();
        }
      }
      // Ctrl+T: New Bill
      else if (e.ctrlKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleAddNewTab();
      }
      // Ctrl+W: Close Tab
      else if (e.ctrlKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        handleCloseTab(activeTabId);
      }
      // Ctrl+P: Save & Print Bill
      else if (e.ctrlKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handleSaveAndPrint();
      }
      // Ctrl+M: Other/Credit Payments
      else if (e.ctrlKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        updateCurrentTab({ paymentMode: 'Credit' });
      }
      // Ctrl+F: Full Breakup
      else if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setActiveModal('breakup');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModal, isAddCustomerModalOpen, isSettingsOpen, billItems, selectedRowIndex, activeTabId, currentTab, totalAmount, amountReceived, paymentMode]);

  // Tab Handlers
  const handleAddNewTab = () => {
    const nextNum = getNextUniqueTabNumber(tabs);
    const newId = Date.now();
    const newTab = createInitialTab(newId, `#${nextNum}`, false);
    setTabs((prev) => [...(Array.isArray(prev) ? prev : []), newTab]);
    setActiveTabId(newId);
  };

  const handleCloseTab = (idToClose) => {
    if (!tabs || tabs.length <= 1) {
      const freshTab = createInitialTab(1, '#1', false);
      setTabs([freshTab]);
      setActiveTabId(freshTab.id);
      return;
    }
    const updated = tabs.filter((t) => t.id !== idToClose);
    setTabs(updated);
    if (activeTabId === idToClose) {
      setActiveTabId(updated[updated.length - 1].id);
    }
  };

  // Filtered Catalog Provider (respects Godown and searchAcrossSampleItems setting)
  const getAvailableCatalogItems = () => {
    const currentGodown = (settings.godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
    if (settings.searchAcrossSampleItems) {
      return getCatalogItemsForGodown(currentGodown, { onlyInStock: false });
    }
    const storedItems = itemsStorage.getItems() || [];
    return storedItems.map((item) => ({
      ...item,
      code: item.code || item.barcode || item.id,
      salePrice: item.salePrice || item.price || item.mrp || 100,
      mrp: item.mrp || item.salePrice || 100,
      stockInGodown: itemsStorage.getProductStock(item, currentGodown),
    }));
  };

  // Direct Quantity Change Handlers
  const handleDirectQtyStep = (index, delta) => {
    if (index < 0 || index >= billItems.length) return;
    const item = billItems[index];
    const newQty = Math.max(0.01, (parseFloat(item.qty) || 1) + delta);
    handleDirectQtyChange(index, newQty);
  };

  const handleDirectQtyChange = (index, newQtyVal) => {
    if (index < 0 || index >= billItems.length) return;
    const newQty = Math.max(0.01, parseFloat(newQtyVal) || 1);
    const updated = [...billItems];
    const target = { ...updated[index] };
    const unitPrice = parseFloat(target.priceWithoutTax) || 0;
    const discount = parseFloat(target.discount) || 0;
    const curTaxPct = settings.billTax ? (parseFloat(target.taxPercent) || 0) : 0;

    target.qty = newQty;
    if (settings.pricing === 'withTax' && curTaxPct > 0) {
      const fullBase = newQty * (parseFloat(target.mrp || unitPrice) || unitPrice);
      target.taxApplied = Number((fullBase - (fullBase / (1 + curTaxPct / 100))).toFixed(2));
      target.total = Math.max(0, fullBase - discount);
    } else {
      target.taxApplied = settings.billTax ? Number(((newQty * unitPrice * curTaxPct) / 100).toFixed(2)) : 0;
      target.total = Math.max(0, newQty * unitPrice + target.taxApplied - discount);
    }

    updated[index] = target;
    updateCurrentTab({
      billItems: updated,
      selectedRowIndex: index,
    });
  };

  // Item Handlers
  const handleSelectCatalogItem = (catItem) => {
    if (!catItem) return;
    const isWholesale = isWholesalePriceMode && catItem.wholesalePrice;
    const baseSalePrice = parseFloat(isWholesale ? catItem.wholesalePrice : catItem.salePrice) || 100.0;
    const mrp = parseFloat(catItem.mrp) || baseSalePrice;
    const currentGodown = (settings.godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
    const availableStock = catItem.stockInGodown !== undefined
      ? catItem.stockInGodown
      : (catItem.stock !== undefined ? catItem.stock : itemsStorage.getProductStock(catItem, currentGodown));
    const availStock = availableStock !== undefined && availableStock !== null && !isNaN(availableStock)
      ? Number(availableStock)
      : null;

    const taxPct = settings.billTax ? (parseFloat(catItem.taxPercent) || 0.0) : 0.0;
    let priceWithoutTax = baseSalePrice;
    let taxApplied = 0.0;
    let initialTotal = baseSalePrice;

    if (settings.pricing === 'withTax' && taxPct > 0) {
      priceWithoutTax = Number((baseSalePrice / (1 + taxPct / 100)).toFixed(2));
      taxApplied = Number((baseSalePrice - priceWithoutTax).toFixed(2));
      initialTotal = baseSalePrice;
    } else {
      priceWithoutTax = baseSalePrice;
      taxApplied = settings.billTax ? Number(((baseSalePrice * taxPct) / 100).toFixed(2)) : 0.0;
      initialTotal = priceWithoutTax + taxApplied;
    }

    // Check if this item already exists in billItems
    const existingIndex = billItems.findIndex(
      (it) =>
        (it.itemCode && catItem.code && String(it.itemCode).toLowerCase() === String(catItem.code).toLowerCase()) ||
        (it.itemName && catItem.name && String(it.itemName).toLowerCase() === String(catItem.name).toLowerCase())
    );

    if (existingIndex >= 0) {
      const updated = [...billItems];
      const target = { ...updated[existingIndex] };
      const newQty = (parseFloat(target.qty) || 0) + 1;
      const unitPrice = parseFloat(target.priceWithoutTax) || priceWithoutTax;
      const discount = parseFloat(target.discount) || 0;
      const curTaxPct = settings.billTax ? (parseFloat(target.taxPercent) || 0) : 0;
      target.qty = newQty;
      if (settings.pricing === 'withTax' && curTaxPct > 0) {
        const fullBase = newQty * (parseFloat(target.mrp || unitPrice) || unitPrice);
        target.taxApplied = Number((fullBase - (fullBase / (1 + curTaxPct / 100))).toFixed(2));
        target.total = Math.max(0, fullBase - discount);
      } else {
        target.taxApplied = settings.billTax ? Number(((newQty * unitPrice * curTaxPct) / 100).toFixed(2)) : 0;
        target.total = Math.max(0, newQty * unitPrice + target.taxApplied - discount);
      }
      updated[existingIndex] = target;
      updateCurrentTab({
        billItems: updated,
        selectedRowIndex: existingIndex,
      });
    } else {
      let initialQty = 1.0;
      const newItem = {
        id: Date.now() + Math.random(),
        availableStock: availStock,
        itemCode: catItem.code || `38695${Math.floor(100000 + Math.random() * 900000)}`,
        hsn: catItem.hsnSac || catItem.hsn || catItem.hsnCode || '',
        itemName: catItem.name,
        qty: initialQty,
        unit: catItem.unit || 'NOS',
        priceWithoutTax: priceWithoutTax,
        discount: 0.0,
        taxApplied: taxApplied,
        taxPercent: taxPct,
        batch: catItem.batchNo || '-',
        serial: catItem.serialNo || catItem.code || '-',
        count: catItem.count || '-',
        expDate: catItem.expDate || '-',
        mfgDate: catItem.mfgDate || '-',
        model: catItem.modelNo || '-',
        size: catItem.size || '-',
        mrp: mrp,
        freeQty: 0.0,
        total: initialTotal,
      };
      const nextItems = [...billItems, newItem];
      updateCurrentTab({
        billItems: nextItems,
        selectedRowIndex: nextItems.length - 1,
      });
    }
    setSearchQuery('');
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
  };

  const handleAddItemFromSearch = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = searchQuery.trim().toLowerCase();
      if (!q) return;

      const godownCatalog = getAvailableCatalogItems();
      const matched = godownCatalog.find(
        (i) =>
          (i.code && String(i.code).toLowerCase() === q) ||
          (i.barcode && String(i.barcode).toLowerCase() === q) ||
          (i.serialNo && String(i.serialNo).toLowerCase() === q) ||
          (i.name && String(i.name).toLowerCase() === q)
      ) || godownCatalog.find(
        (i) =>
          (i.code && String(i.code).toLowerCase().includes(q)) ||
          (i.name && String(i.name).toLowerCase().includes(q)) ||
          (i.modelNo && String(i.modelNo).toLowerCase().includes(q))
      );

      if (matched) {
        handleSelectCatalogItem(matched);
      } else {
        const newItem = {
          id: Date.now() + Math.random(),
          itemCode: `38695${Math.floor(100000 + Math.random() * 900000)}`,
          itemName: searchQuery.trim(),
          qty: 1.0,
          unit: 'NOS',
          priceWithoutTax: 100.0,
          discount: 0.0,
          taxApplied: 0.0,
          taxPercent: 0.0,
          batch: '-',
          expDate: '-',
          mfgDate: '-',
          model: '-',
          size: '-',
          mrp: 100.0,
          freeQty: 0.0,
          total: 100.0,
        };
        const nextItems = [...billItems, newItem];
        updateCurrentTab({
          billItems: nextItems,
          selectedRowIndex: nextItems.length - 1,
        });
        setSearchQuery('');
        setTimeout(() => {
          searchInputRef.current?.focus();
        }, 50);
      }
    }
  };

  const handleRemoveCurrentItem = () => {
    if (billItems.length === 0) return;
    const updated = billItems.filter((_, idx) => idx !== selectedRowIndex);
    const nextIdx = Math.max(0, Math.min(selectedRowIndex, updated.length - 1));
    updateCurrentTab({
      billItems: updated,
      selectedRowIndex: nextIdx,
    });
  };

  const savePosBill = async (shouldPrint = false, overridePaymentMode = null) => {
    const effectiveMode = overridePaymentMode || paymentMode;
    if (billItems.length === 0) {
      alert('Please add at least one item before saving the bill.');
      searchInputRef.current?.focus();
      return;
    }

    // Check Stop Sale on Negative Stock setting
    if (settingsStorage.getSetting('stopSaleNegativeStock', false)) {
      const stockViolations = billItems.filter((item) => {
        const available = Number(item.availableStock ?? item.currentStock ?? item.stock ?? item.openingStock ?? 0);
        const qty = Number(item.qty || 1);
        return available <= 0 || qty > available;
      });

      if (stockViolations.length > 0) {
        const names = stockViolations.map((it) => it.itemName || 'Item').join(', ');
        alert(`Stop Sale on Negative Stock: Cannot complete POS sale.\n\nThe following item(s) have zero or insufficient stock: ${names}.\n\nPlease update inventory or disable "Stop Sale on Negative Stock" in General Settings.`);
        return;
      }
    }

    // The search box shows "Name (phone)"; the party name is only "Name". Saving the display text would
    // create/lookup a second party called "Guna (3962532563)".
    const typedCustomer = (customerSearch || '').trim().replace(/\s*\(\+?[\d\s-]{6,}\)\s*$/, '').trim();

    // A customer is mandatory: an existing party of this firm or (unless blocked by settings) a new name that is created
    // as a party now. No "Walk-in Customer" default.
    const partyCheck = requireParty({
      partyName: typedCustomer,
      kind: 'customer',
      allowNewName: !settingsStorage.getSetting('blockNewPartiesTxn', false),
    });
    if (!partyCheck.ok) return;
    let posPartyId = partyCheck.partyId;
    if (partyCheck.isNew) {
      try {
        const created = await partiesStorage.addParty({ name: partyCheck.partyName, partyType: 'Customer' });
        posPartyId = created?.id || null;
      } catch (err) {
        console.warn('[POS] Customer save notice:', err);
      }
      if (!isValidPartyId(String(posPartyId || ''))) {
        notifyPartyError(PARTY_MESSAGES.customerInvalid);
        return;
      }
    }
    const posCustomerName = partyCheck.partyName;
    const matchedPartyRecord = (partiesStorage.getParties?.() || []).find(
      (p) => (posPartyId && String(p.id) === String(posPartyId)) ||
        (p.name && p.name.trim().toLowerCase() === posCustomerName.toLowerCase())
    );

    const billNo = salesStorage.getNextPosBillNumber
      ? salesStorage.getNextPosBillNumber()
      : `POS-${Date.now().toString().slice(-4)}`;

    const totalQty = billItems.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
    const posRecord = {
      id: Date.now(),
      billNo: billNo,
      docNo: billNo,
      customerName: posCustomerName,
      partyId: posPartyId,
      party: posCustomerName,
      partyName: posCustomerName,
      billingName: posCustomerName,
      phone: matchedPartyRecord?.phone && matchedPartyRecord.phone !== '-' ? matchedPartyRecord.phone : '',
      billingAddress: matchedPartyRecord?.billingAddress || '',
      shippingAddress: matchedPartyRecord?.shippingAddress || matchedPartyRecord?.billingAddress || '',
      partyGstin: matchedPartyRecord?.gstin || '',
      stateOfSupply: matchedPartyRecord?.stateCode || matchedPartyRecord?.state || '',
      totalQty,
      billDate: currentTab.billDate || formatDateDisplay(new Date()),
      billTime: currentTab.billTime || getCurrentLocalDisplayTimeString(),
      subTotal: subTotal,
      billDiscount: billDiscount,
      additionalCharges: additionalCharges,
      loyaltyPoints: loyaltyDiscount,
      roundOff: roundOffAmount,
      roundOffAmount: roundOffAmount,
      totalAmount: totalAmount,
      total: totalAmount,
      grandTotal: totalAmount,
      amountReceived: effectiveMode === 'Credit' ? 0 : (parseFloat(amountReceived) || totalAmount),
      paymentMode: effectiveMode,
      accountId: extractAccountIdFromPaymentMode(effectiveMode),
      items: billItems.map((item, idx) => ({
        id: item.id || idx + 1,
        name: item.itemName,
        item: item.itemName,
        itemName: item.itemName,
        itemCode: item.itemCode,
        code: item.itemCode,
        hsn: item.hsn || item.hsnSac || '',
        hsnSac: item.hsn || item.hsnSac || '',
        qty: Number(item.qty) || 1,
        unit: item.unit || 'NOS',
        price: Number(item.priceWithoutTax) || 0,
        pricePerUnit: Number(item.priceWithoutTax) || 0,
        priceWithoutTax: Number(item.priceWithoutTax) || 0,
        discount: Number(item.discount) || 0,
        discountAmount: Number(item.discount) || 0,
        taxApplied: Number(item.taxApplied) || 0,
        taxPercent: Number(item.taxPercent) || 0,
        batch: item.batch || '-',
        expDate: item.expDate || '-',
        mfgDate: item.mfgDate || '-',
        model: item.model || '-',
        size: item.size || '-',
        mrp: Number(item.mrp) || Number(item.priceWithoutTax) || 0,
        freeQty: Number(item.freeQty) || 0,
        total: Number(item.total) || 0,
        amount: Number(item.total) || 0,
      })),
    };

    // Save to salesStorage (which also records as a sale invoice)
    if (salesStorage.savePosSale) {
      await salesStorage.savePosSale(posRecord);
    } else if (salesStorage.saveSaleInvoice) {
      await salesStorage.saveSaleInvoice({
        ...posRecord,
        transaction: 'Sale',
        type: 'sale',
        status: effectiveMode === 'Credit' ? 'Unpaid' : 'Paid',
      });
    }
    if (effectiveMode !== 'Credit') {
      accountsStorage.syncFromBackend().catch(() => {});
    }

    if (shouldPrint) {
      try {
        const previewDoc = {
          ...posRecord,
          // savePosSale updates billNo if the server already had this POS number from another terminal.
          docNo: posRecord.billNo || billNo,
          invoiceNo: posRecord.billNo || billNo,
          transaction: 'Sale',
          party: posRecord.customerName,
          billingName: posRecord.customerName,
          date: posRecord.billDate,
          time: posRecord.billTime,
          paymentType: posRecord.paymentMode,
          receivedAmount: posRecord.amountReceived,
          total: posRecord.totalAmount,
          rows: posRecord.items,
        };
        printDocument(previewDoc, 'sale', { afterSave: true });
      } catch (err) {
        console.warn('Print notice:', err);
      }
    }

    // Reset active tab for next bill
    const freshTab = createInitialTab(activeTabId, currentTab.name, false);
    updateCurrentTab(() => freshTab);
    setSearchQuery('');
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 100);
  };

  const handleSaveAndPrint = () => savePosBill(true);
  const handleSaveAndNewBill = () => savePosBill(false);

  return (
    <div className="flex-1 bg-[#F3F4F6] font-sans flex flex-col h-full overflow-hidden select-none">
      {/* Top Header Tab Bar (#1 Ctrl+W , + New Bill [Ctrl+T]) */}
      <div className="bg-slate-200/80 border-b border-slate-300 px-3 py-1.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1.5">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              className={`flex items-center gap-2 px-3 py-1 rounded-t-lg text-xs font-bold transition cursor-pointer border-t border-x ${
                activeTabId === tab.id
                  ? 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                  : 'bg-slate-100/60 border-transparent text-slate-500 hover:bg-slate-200/60'
              }`}
            >
              <span>{tab.name}</span>
              <span className="text-[10px] text-slate-400 font-normal">
                Ctrl+W
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCloseTab(tab.id);
                }}
                className="hover:text-rose-600 transition"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={handleAddNewTab}
            className="flex items-center gap-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 px-3 py-1 rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer ml-1"
          >
            <span>+ New Bill [Ctrl+T]</span>
          </button>
        </div>

        {/* Right Window Action Icons */}
        <div className="flex items-center gap-3 text-slate-500">
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="hover:text-slate-800 transition cursor-pointer"
            title="PoS Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button type="button" className="hover:text-slate-800 transition">
            <Minus className="w-4 h-4" />
          </button>
          <button type="button" className="hover:text-slate-800 transition">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Optional Wholesale Price Toggle Subheader */}
      {settings.showWholesalePriceToggle && (
        <div className="bg-slate-100 border-b border-slate-200 px-6 py-2 flex items-center gap-3 shrink-0 text-xs font-semibold text-slate-700">
          <span>Sell in Wholesale price</span>
          <input
            type="checkbox"
            checked={isWholesalePriceMode}
            onChange={(e) => {
              const checked = e.target.checked;
              setIsWholesalePriceMode(checked);
              // Recalculate bill items if switched
              const catalogItems = getAvailableCatalogItems();
              const updated = billItems.map((item) => {
                const catItem = catalogItems.find(
                  (c) => c.id === item.id || c.code === item.itemCode || c.name === item.itemName
                );
                const unitPrice = checked
                  ? Number(catItem?.wholesalePrice ?? catItem?.salePrice ?? item.priceWithoutTax)
                  : Number(catItem?.salePrice ?? item.priceWithoutTax);
                const discount = Number(item.discount || 0);
                const curTaxPct = settings.billTax ? Number(item.taxPercent || 0) : 0;
                let taxApplied = 0;
                let total = 0;
                if (settings.pricing === 'withTax' && curTaxPct > 0) {
                  const fullBase = item.qty * unitPrice;
                  taxApplied = Number((fullBase - (fullBase / (1 + curTaxPct / 100))).toFixed(2));
                  total = Math.max(0, fullBase - discount);
                } else {
                  taxApplied = settings.billTax ? Number(((item.qty * unitPrice * curTaxPct) / 100).toFixed(2)) : 0;
                  total = Math.max(0, item.qty * unitPrice + taxApplied - discount);
                }
                return {
                  ...item,
                  priceWithoutTax: unitPrice,
                  taxApplied,
                  total,
                };
              });
              updateCurrentTab({ billItems: updated });
            }}
            className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
          />
        </div>
      )}

      {/* Main Split Layout: Left Table Area (Fixed Header + Scrollable Body) + Right Checkout Bar */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden max-w-[1920px] w-full mx-auto">
        {/* Left Side: Search Bar + Horizontal Scrollable Table + Bottom Shortcuts Grid */}
        <div className="flex-1 flex flex-col bg-white overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-300 min-w-0">
          {/* Item Search Bar [F1] */}
          <div className="p-2 border-b border-slate-200 bg-white shrink-0 relative z-20">
            <div className="relative">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleAddItemFromSearch}
                placeholder="Search by Item Name, Barcode, Item Code [F1]..."
                className="w-full bg-white border-2 border-sky-500 rounded-md pl-3 pr-10 py-1.5 text-xs text-slate-800 outline-none font-medium shadow-2xs"
              />
              {/* Barcode scanner icon on the right side */}
              <div className="absolute right-2.5 top-2 text-sky-600 flex items-center justify-center pointer-events-none">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                  <rect x="7" y="7" width="10" height="10" rx="1" strokeDasharray="2 2" />
                </svg>
              </div>
            </div>

            {/* Interactive Search Results Dropdown Overlay */}
            {searchQuery.trim() && (() => {
              const q = searchQuery.trim().toLowerCase();
              const currentGodown = (settings.godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
              const godownCatalog = getCatalogItemsForGodown(currentGodown, { onlyInStock: false }).map((item) => {
                const baseStock = Number(item.stockInGodown !== undefined ? item.stockInGodown : item.stock) || 0;
                const usedInCart = (billItems || []).reduce((acc, curr) => {
                  const isMatch =
                    (item.code && (curr.code === item.code || curr.itemCode === item.code)) ||
                    (item.name && (
                      (curr.name && curr.name.toLowerCase() === item.name.toLowerCase()) ||
                      (curr.itemName && curr.itemName.toLowerCase() === item.name.toLowerCase())
                    ));
                  return acc + (isMatch ? (parseFloat(curr.qty) || 0) : 0);
                }, 0);
                const liveStock = baseStock - usedInCart;
                return {
                  ...item,
                  baseStock,
                  usedInCart,
                  stockInGodown: liveStock,
                  stock: liveStock,
                  stockColor: liveStock > 0 ? 'text-emerald-600' : 'text-rose-500',
                };
              });
              const filteredCatalog = godownCatalog.filter((item) =>
                item.name.toLowerCase().includes(q) ||
                item.code.toLowerCase().includes(q) ||
                (item.category && item.category.toLowerCase().includes(q))
              );

              return (
                <div className="absolute left-2 right-2 top-11 bg-white border border-sky-300 rounded-md shadow-xl overflow-hidden z-30 max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-sky-50 border-b border-sky-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider sticky top-0 z-10">
                      <tr>
                        <th className="py-2 px-3 border-r border-sky-200/60 w-32">ITEM CODE</th>
                        <th className="py-2 px-3 border-r border-sky-200/60">ITEM NAME</th>
                        <th className="py-2 px-3 border-r border-sky-200/60 text-center w-24">MODEL NO.</th>
                        <th className="py-2 px-3 border-r border-sky-200/60 text-center w-28 truncate">STOCK ({currentGodown})</th>
                        <th className="py-2 px-3 border-r border-sky-200/60 text-right w-28">SALE PRICE(₹)</th>
                        <th className="py-2 px-3 border-r border-sky-200/60 text-right w-32">PURCHASE PRICE(₹)</th>
                        <th className="py-2 px-3 text-right w-24">MRP(₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCatalog.map((item, idx) => {
                        const nameLower = item.name.toLowerCase();
                        const matchIdx = nameLower.indexOf(q);

                        return (
                          <tr
                            key={item.code || item.id || idx}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectCatalogItem(item);
                            }}
                            className="hover:bg-sky-100/70 transition cursor-pointer text-slate-800"
                          >
                            <td className="py-2.5 px-3 border-r border-slate-200/60 font-mono text-slate-700 font-semibold">
                              {item.code}
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200/60 font-medium">
                              {matchIdx >= 0 ? (
                                <>
                                  <span>{item.name.slice(0, matchIdx)}</span>
                                  <span className="font-extrabold text-sky-700 bg-sky-200/60 px-0.5 rounded">
                                    {item.name.slice(matchIdx, matchIdx + q.length)}
                                  </span>
                                  <span>{item.name.slice(matchIdx + q.length)}</span>
                                </>
                              ) : (
                                <span className="font-bold text-slate-900">{item.name}</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200/60 text-center text-slate-600">
                              {item.modelNo || '-'}
                            </td>
                            <td className={`py-2.5 px-3 border-r border-slate-200/60 text-center font-bold ${item.stockColor || 'text-slate-700'}`}>
                              {item.stockInGodown !== undefined ? item.stockInGodown : (item.stock !== undefined ? item.stock : '-')}
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200/60 text-right font-mono font-bold text-slate-900">
                              {item.salePrice}
                            </td>
                            <td className="py-2.5 px-3 border-r border-slate-200/60 text-right font-mono text-slate-600">
                              {item.purchasePrice !== undefined ? item.purchasePrice : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                              {item.mrp || item.salePrice}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredCatalog.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-400">
                            No matching items found in catalog. Press <kbd className="px-1.5 py-0.5 bg-slate-100 border rounded font-mono text-[10px]">Enter</kbd> to add "{searchQuery}" as custom item.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>

          {/* Table Container with Fixed Sticky Header and Scrollable Body */}
          <div className="flex-1 overflow-x-auto overflow-y-auto bg-white relative">
            <table className="w-full text-left text-xs border-collapse min-w-[1200px]">
              {/* Fixed Header Bar */}
              <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-10 text-center">
                    #
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-32">
                    ITEM CODE
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 min-w-[200px]">
                    ITEM NAME
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-16 text-right">
                    QTY
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-16 text-center">
                    UNIT
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-28 text-right">
                    PRICE/UNIT(₹) <br />
                    <span className="text-[9px] font-normal normal-case text-slate-400">
                      {settings.pricing === 'withTax' ? 'With Tax' : 'Without Tax'}
                    </span>
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-24 text-right">
                    DISCOUNT (₹)
                  </th>
                  {settings.billTax && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-24 text-right">
                      TAX APPLIED(₹)
                    </th>
                  )}
                  <th className="py-2.5 px-3 border-r border-slate-200 w-20 text-center">
                    BATCH ...
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-20 text-center">
                    EXP. DA...
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-20 text-center">
                    MFG. D...
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-24 text-center">
                    MODEL ...
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-16 text-center">
                    SIZE
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-20 text-right">
                    MRP(₹)
                  </th>
                  {settings.freeItemQuantity && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-20 text-right">
                      FREE QTY
                    </th>
                  )}
                  <th className="py-2.5 px-3 text-right w-24 pr-4">TOTAL(₹)</th>
                </tr>
              </thead>

              {/* Scrollable Data Body */}
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {billItems.length > 0 ? (
                  billItems.map((item, index) => {
                    const isSelected = selectedRowIndex === index;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedRowIndex(index)}
                        className={`transition cursor-pointer ${
                          isSelected
                            ? 'bg-sky-100/70 text-slate-900 font-semibold'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3 border-r border-slate-200 text-center text-slate-500 font-mono">
                          {index + 1}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-slate-600">
                          {item.itemCode}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 font-bold text-slate-800">
                          {item.itemName}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-right font-bold text-slate-800">
                          {settings.directQuantityChange ? (
                            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleDirectQtyStep(index, -1)}
                                className="w-5 h-5 flex items-center justify-center rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold leading-none cursor-pointer"
                                title="Decrease quantity"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                step="1"
                                min="1"
                                value={item.qty}
                                onChange={(e) => handleDirectQtyChange(index, e.target.value)}
                                className="w-14 text-right font-bold text-slate-900 border border-slate-200 rounded px-1 py-0.5 text-xs outline-none focus:border-sky-500 font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => handleDirectQtyStep(index, 1)}
                                className="w-5 h-5 flex items-center justify-center rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold leading-none cursor-pointer"
                                title="Increase quantity"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRowIndex(index);
                                setModalInputValue(item.qty || 1);
                                setActiveModal('qty');
                              }}
                              className="hover:bg-sky-200/80 cursor-pointer text-sky-800 underline decoration-dashed underline-offset-4"
                              title="Click to change quantity [F2]"
                            >
                              {item.qty.toFixed(2)}
                            </span>
                          )}
                        </td>
                        <td
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRowIndex(index);
                            handleOpenUnitModal();
                          }}
                          className="py-2.5 px-3 border-r border-slate-200 text-center font-bold text-sky-700 hover:bg-sky-200/80 cursor-pointer underline decoration-dashed underline-offset-4"
                          title="Click to change unit [F6]"
                        >
                          {item.unit}
                        </td>
                        <td
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRowIndex(index);
                            setModalInputValue(item.priceWithoutTax);
                            setActiveModal('price');
                          }}
                          className="py-2.5 px-3 border-r border-slate-200 text-right font-mono hover:bg-sky-200/80 cursor-pointer font-bold text-sky-700 underline decoration-dashed underline-offset-4"
                          title="Click to change item price"
                        >
                          {item.priceWithoutTax.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono">
                          {item.discount.toFixed(2)}
                        </td>
                        {settings.billTax && (
                          <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono">
                            {item.taxApplied.toFixed(2)}
                          </td>
                        )}
                        <td className="py-2.5 px-3 border-r border-slate-200 text-center text-slate-400">
                          {item.batch}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-center text-slate-400">
                          {item.expDate}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-center text-slate-400">
                          {item.mfgDate}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-center text-slate-400">
                          {item.model}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-center text-slate-400">
                          {item.size}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono">
                          {item.mrp.toFixed(2)}
                        </td>
                        {settings.freeItemQuantity && (
                          <td
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRowIndex(index);
                              setModalInputValue(item.freeQty || 0);
                              setActiveModal('freeQty');
                            }}
                            className="py-2.5 px-3 border-r border-slate-200 text-right font-mono hover:bg-sky-200/80 cursor-pointer text-sky-800 underline decoration-dashed underline-offset-4"
                            title="Click to change free quantity"
                          >
                            {item.freeQty.toFixed(2)}
                          </td>
                        )}
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 pr-4 font-mono">
                          {item.total.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={20}
                      className="py-12 text-center text-slate-400 text-xs"
                    >
                      <div className="flex flex-col items-center justify-center gap-2">
                        <span>No items added yet. Search or press [F1] to scan barcode.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Bottom Shortcuts Grid (F2 to F12 buttons exactly matching image) */}
          <div className="p-2.5 bg-slate-100 border-t border-slate-300 space-y-2 shrink-0">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalInputValue(billItems[selectedRowIndex]?.qty || 1);
                  setActiveModal('qty');
                }}
                className="bg-sky-100/80 hover:bg-sky-200/80 border border-sky-300 text-sky-900 font-bold text-xs py-2 px-3 rounded-lg shadow-2xs transition text-center cursor-pointer"
              >
                Change Quantity [F2]
              </button>

              <button
                type="button"
                onClick={() => {
                  setModalInputValue(billItems[selectedRowIndex]?.discount || 0);
                  setDiscountRupee(billItems[selectedRowIndex]?.discount || '');
                  setDiscountPercent('');
                  setActiveModal('itemDisc');
                }}
                className="bg-sky-100/80 hover:bg-sky-200/80 border border-sky-300 text-sky-900 font-bold text-xs py-2 px-3 rounded-lg shadow-2xs transition text-center cursor-pointer"
              >
                Item Discount [F3]
              </button>

              <button
                type="button"
                onClick={handleRemoveCurrentItem}
                className="bg-sky-100/80 hover:bg-sky-200/80 border border-sky-300 text-sky-900 font-bold text-xs py-2 px-3 rounded-lg shadow-2xs transition text-center cursor-pointer"
              >
                Remove Item [F4]
              </button>

              <button
                type="button"
                onClick={handleOpenUnitModal}
                className="bg-sky-100/80 hover:bg-sky-200/80 border border-sky-300 text-sky-900 font-bold text-xs py-2 px-3 rounded-lg shadow-2xs transition text-center cursor-pointer"
              >
                Change Unit [F6]
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalInputValue(currentTab.additionalCharges || '');
                  setActiveModal('addCharges');
                }}
                className="bg-sky-100/80 hover:bg-sky-200/80 border border-sky-300 text-sky-900 font-bold text-xs py-2 px-3 rounded-lg shadow-2xs transition text-center cursor-pointer"
              >
                Additional Charges [F8]
              </button>

              {settings.billDiscount ? (
                <button
                  type="button"
                  onClick={() => {
                    setModalInputValue(currentTab.billDiscount || '');
                    setActiveModal('billDisc');
                  }}
                  className="bg-sky-100/80 hover:bg-sky-200/80 border border-sky-300 text-sky-900 font-bold text-xs py-2 px-3 rounded-lg shadow-2xs transition text-center cursor-pointer"
                >
                  Bill Discount [F9]
                </button>
              ) : (
                <div className="bg-slate-50 border border-dashed border-slate-200 text-slate-400 font-medium text-xs py-2 px-3 rounded-lg text-center select-none flex items-center justify-center">
                  Discount Off
                </div>
              )}

              {settings.enableLoyaltyPoints ? (
                <button
                  type="button"
                  onClick={() => {
                    setModalInputValue(currentTab.loyaltyPoints || '');
                    setActiveModal('loyalty');
                  }}
                  className="bg-sky-100/80 hover:bg-sky-200/80 border border-sky-300 text-sky-900 font-bold text-xs py-2 px-3 rounded-lg shadow-2xs transition text-center cursor-pointer"
                >
                  Loyalty Points [F10]
                </button>
              ) : (
                <div className="bg-slate-50 border border-dashed border-slate-200 text-slate-400 font-medium text-xs py-2 px-3 rounded-lg text-center select-none flex items-center justify-center">
                  Loyalty Off
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setModalInputValue(currentTab.remarks || '');
                  setActiveModal('remarks');
                }}
                className="bg-sky-100/80 hover:bg-sky-200/80 border border-sky-300 text-sky-900 font-bold text-xs py-2 px-3 rounded-lg shadow-2xs transition text-center cursor-pointer"
              >
                Remarks [F12]
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: Customer Details & Payment Box */}
        <div className="w-full lg:w-84 bg-white flex flex-col justify-between overflow-y-auto shrink-0 border-l-0 lg:border-l border-slate-300 p-3 sm:p-4 space-y-4 font-sans">
          <div className="space-y-4">
            {/* Date & Time Header Bar */}
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <AppDatePicker
                  value={billDate}
                  onChange={(d) => updateCurrentTab({ billDate: d })}
                  outputFormat="DD/MM/YYYY"
                  align="left"
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium bg-white hover:border-slate-300 justify-between"
                />
              </div>
              <div className="w-32">
                <AppTimePicker
                  value={billTime}
                  onChange={(t) => updateCurrentTab({ billTime: t, isTimeManual: true })}
                  outputFormat="12h"
                  align="right"
                  className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-800 font-medium bg-white hover:border-slate-300 justify-between"
                />
              </div>
            </div>

            {/* Customer Search Bar [F11] with Active Blue Border & Dropdown Overlay */}
            <div className="relative z-20">
              <div className="relative">
                <input
                  id="customer-search-input"
                  type="text"
                  data-party-field="customer"
                  aria-required="true"
                  value={customerSearch}
                  onFocus={() => setIsCustomerDropdownOpen(true)}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value);
                    setIsCustomerDropdownOpen(true);
                  }}
                  placeholder="Search for a customer by name, phone number"
                  className="w-full bg-white border-2 border-sky-500 rounded-lg pl-3 pr-8 py-2 text-xs text-slate-700 outline-none font-medium shadow-2xs"
                />
                <ChevronDown
                  onClick={() => setIsCustomerDropdownOpen(!isCustomerDropdownOpen)}
                  className="w-4 h-4 absolute right-3 top-2.5 text-sky-600 cursor-pointer"
                />
              </div>

              {/* Customer Dropdown Overlay  */}
              {isCustomerDropdownOpen && (
                <div className="absolute left-0 right-0 top-11 bg-white border border-sky-300 rounded-lg shadow-xl overflow-hidden z-30 font-sans max-h-60 overflow-y-auto">
                  <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                    <span>Name</span>
                    <span>Phone Number</span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {partiesList
                      .filter((p) => {
                        const term = (customerSearch || '').trim().toLowerCase();
                        if (!term) return true;
                        return (
                          (p.name && p.name.toLowerCase().includes(term)) ||
                          (p.phone && p.phone.includes(term))
                        );
                      })
                      .slice(0, 8)
                      .map((p) => (
                        <div
                          key={p.id || p.name}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setCustomerSearch(`${p.name} ${p.phone ? `(${p.phone})` : ''}`.trim());
                            setIsCustomerDropdownOpen(false);
                          }}
                          className="flex items-center justify-between px-3 py-2 hover:bg-sky-50 transition cursor-pointer text-xs"
                        >
                          <span className="font-semibold text-slate-800">{p.name}</span>
                          <span className="text-slate-500 font-mono text-[11px]">{p.phone || '-'}</span>
                        </div>
                      ))}
                  </div>

                  <div className="p-2.5 bg-sky-50/80 border-t border-slate-200">
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setIsAddCustomerModalOpen(true);
                        setIsCustomerDropdownOpen(false);
                      }}
                      className="w-full py-2 bg-white hover:bg-slate-50 border border-sky-300 text-slate-900 font-bold text-xs rounded-lg shadow-2xs transition cursor-pointer text-center"
                    >
                      + Add Customer [Ctrl+D]
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Total Summary Box with Full Breakup Link [Ctrl+F] */}
            <div className="bg-[#753c8d]/5 border border-[#753c8d]/20 rounded-xl p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#753c8d] text-white flex items-center justify-center font-bold">
                  📄
                </div>
                <div>
                  <div className="text-sm font-extrabold text-slate-900">
                    Total ₹ {totalAmount.toFixed(2)}
                  </div>
                  {settings.roundOfTotal && Math.abs(roundOffAmount) > 0.001 && (
                    <div className="text-[10px] text-slate-500 font-mono">
                      Round off: {roundOffAmount > 0 ? '+' : ''}₹{roundOffAmount.toFixed(2)}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500 font-medium">
                    Items: {totalItems}, Quantity: {totalQty}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModal('breakup')}
                className="text-right text-xs font-bold text-sky-600 hover:text-sky-700 transition flex items-center gap-0.5 cursor-pointer"
              >
                <span>Full Breakup <br /> [Ctrl+F]</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Payment Mode & Amount Received Inputs */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Payment Mode
                </label>
                <div className="relative">
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 bg-white appearance-none cursor-pointer outline-none focus:border-sky-500"
                  >
                    <option value="Cash">Cash</option>
                    {settings.creditPayment !== false && <option value="Credit">Credit</option>}
                    {settings.chequePayment && <option value="Cheque">Cheque</option>}
                    <option value="UPI">UPI / QR</option>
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
                  <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Amount Received
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs font-extrabold text-slate-700">
                    ₹
                  </span>
                  <input
                    type="number"
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(e.target.value)}
                    placeholder={totalAmount > 0 ? totalAmount.toFixed(2) : '0.00'}
                    className="w-full border border-sky-400 rounded-lg pl-7 pr-3 py-1.5 text-xs font-bold text-slate-900 bg-sky-50/30 text-right outline-none focus:bg-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Area: Change to Return + Save & Print Buttons */}
          <div className="space-y-2.5 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Change to Return:</span>
              <span className="text-sm font-extrabold text-slate-900 font-mono">
                ₹ {changeToReturn.toFixed(2)}
              </span>
            </div>

            {settings.primaryAction === 'saveAndNew' ? (
              <>
                <button
                  type="button"
                  onClick={handleSaveAndNewBill}
                  className="w-full bg-[#6EE7B7] hover:bg-emerald-400 text-slate-900 font-black text-xs py-3 rounded-lg shadow-2xs transition cursor-pointer text-center"
                >
                  Save & New Bill [Ctrl+S]
                </button>
                <button
                  type="button"
                  onClick={handleSaveAndPrint}
                  className="w-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-xs py-2 rounded-lg transition cursor-pointer text-center"
                >
                  Save & Print Bill [Ctrl+P]
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleSaveAndPrint}
                className="w-full bg-[#6EE7B7] hover:bg-emerald-400 text-slate-900 font-black text-xs py-3 rounded-lg shadow-2xs transition cursor-pointer text-center"
              >
                Save & Print Bill [Ctrl+P]
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                updateCurrentTab({ paymentMode: 'Credit' });
                savePosBill(settings.primaryAction !== 'saveAndNew', 'Credit');
              }}
              className="w-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-xs py-2.5 rounded-lg transition cursor-pointer text-center"
            >
              Other/Credit Payments [Ctrl+M]
            </button>
          </div>
        </div>
      </div>

      

      {/* POPUP MODAL DIALOGS FOR SHORTCUTS */}
      {activeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-sm overflow-hidden font-sans">
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50">
              <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                {activeModal === 'qty' && 'Change Quantity [F2]'}
                {activeModal === 'freeQty' && 'Change Free Quantity'}
                {activeModal === 'price' && 'Change Item Price'}
                {activeModal === 'unit' && 'Change Unit [F6]'}
                {activeModal === 'itemDisc' && 'Item Discount [F3]'}
                {activeModal === 'addCharges' && 'Additional Charges [F8]'}
                {activeModal === 'billDisc' && 'Bill Discount [F9]'}
                {activeModal === 'loyalty' && 'Loyalty Points [F10]'}
                {activeModal === 'remarks' && 'Bill Remarks [F12]'}
                {activeModal === 'breakup' && 'Full Bill Breakup [Ctrl+F]'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {activeModal === 'unit' ? (
                <div className="space-y-4">
                  {billItems.length > 0 && billItems[selectedRowIndex] ? (
                    <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg">
                      <div className="text-xs font-bold text-slate-700">
                        Item: <span className="text-slate-900 font-extrabold">{billItems[selectedRowIndex]?.itemName}</span>
                      </div>
                      <div className="text-xs font-semibold text-slate-600 mt-1">
                        Current Unit: <span className="text-sky-700 font-bold">{billItems[selectedRowIndex]?.unit || 'NOS'}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-sky-50 border border-sky-200 p-2.5 rounded-lg text-slate-600 text-xs">
                      Choose a unit below to apply to this bill.
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-2 uppercase tracking-wide">
                      Select Unit
                    </label>
                    <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto p-1 border border-slate-200 rounded-lg bg-slate-50/50">
                      {[
                        'NOS', 'PCS', 'BOX', 'BAG',
                        'KG', 'LTR', 'MTR', 'PKT',
                        'SET', 'UNT', 'DOZ', 'CTN',
                        'CAN', 'BUN', 'ROL', 'PRS',
                        'GMS', 'KGS', 'QTL', 'TON'
                      ].map((u) => {
                        const isSelected = (modalInputValue || '').trim().toUpperCase() === u;
                        return (
                          <button
                            key={u}
                            type="button"
                            onClick={() => setModalInputValue(u)}
                            onDoubleClick={() => applyUnitChange(u)}
                            className={`py-2 px-1 text-center rounded text-xs font-bold transition cursor-pointer ${
                              isSelected
                                ? 'bg-[#753c8d] text-white shadow-xs ring-2 ring-[#753c8d]/30'
                                : 'bg-white hover:bg-sky-100 text-slate-700 border border-slate-200 hover:border-sky-300'
                            }`}
                          >
                            {u}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Or Enter Custom Unit:
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. CARTON, BUNDLE"
                      value={modalInputValue}
                      onChange={(e) => setModalInputValue(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyUnitChange(modalInputValue);
                        }
                      }}
                      className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-bold outline-none focus:border-sky-500 uppercase"
                      autoFocus
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-4 py-1.5 rounded-lg border border-slate-300 cursor-pointer text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => applyUnitChange(modalInputValue)}
                      className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold px-5 py-1.5 rounded-lg shadow cursor-pointer text-xs"
                    >
                      Apply Unit
                    </button>
                  </div>
                </div>
              ) : activeModal === 'itemDisc' ? (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-bold text-slate-700">
                      Item Name: <span className="text-slate-900 font-extrabold">{billItems[selectedRowIndex]?.itemName || 'Sample Item'}</span>
                    </div>
                    <div className="text-xs font-bold text-slate-700 mt-1">
                      Item Value: <span className="text-slate-900 font-extrabold">₹ {billItems[selectedRowIndex]?.priceWithoutTax?.toFixed(2) || '100.00'}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <div className="flex-1">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Discount in %
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">
                          %
                        </span>
                        <input
                          type="number"
                          placeholder="Discount in %"
                          value={discountPercent}
                          onChange={(e) => {
                            setDiscountPercent(e.target.value);
                            const val = parseFloat(e.target.value) || 0;
                            const itemVal = billItems[selectedRowIndex]?.priceWithoutTax || 100;
                            setDiscountRupee(((itemVal * val) / 100).toFixed(2));
                          }}
                          className="w-full border border-sky-400 rounded-lg pl-7 pr-3 py-1.5 text-xs outline-none focus:bg-white bg-sky-50/20"
                        />
                      </div>
                    </div>

                    <span className="text-xs font-bold text-slate-400 pt-5">OR</span>

                    <div className="flex-1">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Discount in ₹
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">
                          ₹
                        </span>
                        <input
                          type="number"
                          placeholder="Discount in ₹"
                          value={discountRupee}
                          onChange={(e) => {
                            setDiscountRupee(e.target.value);
                            const val = parseFloat(e.target.value) || 0;
                            const itemVal = billItems[selectedRowIndex]?.priceWithoutTax || 100;
                            setDiscountPercent(((val / itemVal) * 100).toFixed(2));
                          }}
                          className="w-full border border-slate-300 rounded-lg pl-7 pr-3 py-1.5 text-xs outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const newDisc = parseFloat(discountRupee) || 0;
                        if (billItems.length > 0 && billItems[selectedRowIndex]) {
                          const updated = [...billItems];
                          updated[selectedRowIndex].discount = newDisc;
                          updated[selectedRowIndex].total = Math.max(
                            0,
                            updated[selectedRowIndex].qty *
                              updated[selectedRowIndex].priceWithoutTax -
                            newDisc
                          );
                          setBillItems(updated);
                        } else {
                          const basePrice = 100.0;
                          const newItem = {
                            id: Date.now(),
                            itemCode: `38695${Math.floor(100000 + Math.random() * 900000)}`,
                            itemName: 'Sample Item',
                            qty: 1.0,
                            unit: 'NOS',
                            priceWithoutTax: basePrice,
                            discount: newDisc,
                            taxApplied: 0.0,
                            taxPercent: 0.0,
                            batch: '-',
                            expDate: '-',
                            mfgDate: '-',
                            model: '-',
                            size: '-',
                            mrp: 100.0,
                            freeQty: 0.0,
                            total: Math.max(0, basePrice - newDisc),
                          };
                          setBillItems([newItem]);
                          setSelectedRowIndex(0);
                        }
                        setActiveModal(null);
                      }}
                      className="flex-1 py-2 bg-[#6EE7B7] hover:bg-emerald-400 text-slate-900 font-extrabold text-xs rounded-lg shadow cursor-pointer transition text-center"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg border border-slate-300 transition cursor-pointer text-center"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : activeModal === 'breakup' ? (
                <div className="space-y-2 font-mono">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>₹ {subTotal.toFixed(2)}</span>
                  </div>
                  {additionalCharges > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Additional Charges:</span>
                      <span>+ ₹ {additionalCharges.toFixed(2)}</span>
                    </div>
                  )}
                  {billDiscount > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>Bill Discount:</span>
                      <span>- ₹ {billDiscount.toFixed(2)}</span>
                    </div>
                  )}
                  {loyaltyDiscount > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>Loyalty Points:</span>
                      <span>- ₹ {loyaltyDiscount.toFixed(2)}</span>
                    </div>
                  )}
                  {settings.roundOfTotal && Math.abs(roundOffAmount) > 0.001 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Round Off ({settings.roundNearest}):</span>
                      <span>{roundOffAmount > 0 ? '+' : ''}₹ {roundOffAmount.toFixed(2)}</span>
                    </div>
                  )}
                  <hr />
                  <div className="flex justify-between font-bold text-slate-900 text-sm">
                    <span>Grand Total:</span>
                    <span>₹ {totalAmount.toFixed(2)}</span>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    {activeModal === 'qty' && 'Enter Quantity'}
                    {activeModal === 'freeQty' && 'Enter Free Quantity'}
                    {activeModal === 'price' && 'Enter Item Price (₹)'}
                    {activeModal === 'addCharges' && 'Enter Additional Charges (₹)'}
                    {activeModal === 'billDisc' && 'Enter Bill Discount (₹)'}
                    {activeModal === 'loyalty' && 'Enter Loyalty Points'}
                    {activeModal === 'remarks' && 'Enter Bill Remarks'}
                  </label>
                  <input
                    type={activeModal === 'remarks' ? 'text' : 'number'}
                    min={0}
                    value={modalInputValue}
                    onChange={(e) => {
                      setModalInputValue(e.target.value);
                    }}
                    autoFocus
                    className="w-full border border-slate-300 rounded px-3 py-2 text-xs outline-none focus:border-sky-500 font-bold"
                  />
                </div>
              )}

              {activeModal !== 'itemDisc' && activeModal !== 'unit' && (
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="bg-slate-100 text-slate-700 font-semibold px-4 py-1.5 rounded-lg border border-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeModal === 'qty') {
                        let newQty = parseFloat(modalInputValue);
                        if (isNaN(newQty) || newQty <= 0) {
                          newQty = 1;
                        }
                        if (billItems.length > 0 && billItems[selectedRowIndex]) {
                          const updated = [...billItems];
                          updated[selectedRowIndex].qty = newQty;
                          updated[selectedRowIndex].total = Math.max(
                            0,
                            newQty * updated[selectedRowIndex].priceWithoutTax - updated[selectedRowIndex].discount
                          );
                          setBillItems(updated);
                        } else {
                          const newItem = {
                            id: Date.now(),
                            itemCode: `38695${Math.floor(100000 + Math.random() * 900000)}`,
                            itemName: 'Sample Item',
                            qty: newQty,
                            unit: 'NOS',
                            priceWithoutTax: 100.0,
                            discount: 0.0,
                            taxApplied: 0.0,
                            taxPercent: 0.0,
                            batch: '-',
                            expDate: '-',
                            mfgDate: '-',
                            model: '-',
                            size: '-',
                            mrp: 100.0,
                            freeQty: 0.0,
                            total: newQty * 100.0,
                          };
                          setBillItems([newItem]);
                          setSelectedRowIndex(0);
                        }
                      } else if (activeModal === 'price') {
                        const newPrice = parseFloat(modalInputValue) || 0;
                        if (billItems.length > 0 && billItems[selectedRowIndex]) {
                          const updated = [...billItems];
                          updated[selectedRowIndex].priceWithoutTax = newPrice;
                          updated[selectedRowIndex].total = Math.max(
                            0,
                            updated[selectedRowIndex].qty * newPrice - updated[selectedRowIndex].discount
                          );
                          setBillItems(updated);
                        } else {
                          const newItem = {
                            id: Date.now(),
                            itemCode: `38695${Math.floor(100000 + Math.random() * 900000)}`,
                            itemName: 'Sample Item',
                            qty: 1.0,
                            unit: 'NOS',
                            priceWithoutTax: newPrice,
                            discount: 0.0,
                            taxApplied: 0.0,
                            taxPercent: 0.0,
                            batch: '-',
                            expDate: '-',
                            mfgDate: '-',
                            model: '-',
                            size: '-',
                            mrp: newPrice || 100.0,
                            freeQty: 0.0,
                            total: newPrice,
                          };
                          setBillItems([newItem]);
                          setSelectedRowIndex(0);
                        }
                      } else if (activeModal === 'freeQty') {
                        const newFree = Math.max(0, parseFloat(modalInputValue) || 0);
                        if (billItems.length > 0 && billItems[selectedRowIndex]) {
                          const updated = [...billItems];
                          updated[selectedRowIndex] = {
                            ...updated[selectedRowIndex],
                            freeQty: newFree,
                          };
                          updateCurrentTab({ billItems: updated });
                        }
                      } else if (activeModal === 'addCharges') {
                        updateCurrentTab({ additionalCharges: parseFloat(modalInputValue) || 0 });
                      } else if (activeModal === 'billDisc') {
                        updateCurrentTab({ billDiscount: parseFloat(modalInputValue) || 0 });
                      } else if (activeModal === 'loyalty') {
                        updateCurrentTab({ loyaltyPoints: parseFloat(modalInputValue) || 0 });
                      } else if (activeModal === 'remarks') {
                        updateCurrentTab({ remarks: modalInputValue });
                      }
                      setActiveModal(null);
                    }}
                    className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold px-5 py-1.5 rounded-lg shadow cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD CUSTOMER MODAL DIALOG [Ctrl+D] */}
      {isAddCustomerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-lg overflow-hidden font-sans">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-extrabold text-slate-900">
                Add Customer
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddCustomerModalOpen(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 transition"
                >
                  <X className="w-5 h-5 inline mr-1" /> [Esc]
                </button>
              </div>
            </div>

            {/* Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCustomerName.trim()) return;
                const formattedCust = `${newCustomerName.trim()} ${newCustomerPhone ? `(${newCustomerPhone})` : ''}`.trim();
                try {
                  partiesStorage.addParty({
                    name: newCustomerName.trim(),
                    phone: newCustomerPhone.trim(),
                    billingAddress: newBillingAddress.trim(),
                    shippingAddress: sameAsBilling ? newBillingAddress.trim() : newShippingAddress.trim(),
                    partyType: 'Customer',
                  });
                } catch (err) {}
                setCustomerSearch(formattedCust);
                setIsAddCustomerModalOpen(false);
                setNewCustomerName('');
                setNewCustomerPhone('');
                setNewBillingAddress('');
                setNewShippingAddress('');
              }}
              className="p-6 space-y-4 text-xs"
            >
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Customer Name<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Customer Name"
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    className="w-full border border-sky-400 rounded-lg px-3 py-2 outline-none focus:bg-white bg-sky-50/20"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    inputMode="tel"
                    placeholder="+91 Phone No. (or 10 digits)"
                    value={newCustomerPhone}
                    maxLength={getPhoneMaxLength(newCustomerPhone)}
                    onChange={(e) => setNewCustomerPhone(formatPhoneInput(e.target.value))}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Billing Address
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Billing Address"
                    value={newBillingAddress}
                    onChange={(e) => setNewBillingAddress(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg p-2.5 outline-none resize-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Shipping Address
                  </label>
                  <textarea
                    rows={3}
                    disabled={sameAsBilling}
                    placeholder="Shipping Address"
                    value={sameAsBilling ? newBillingAddress : newShippingAddress}
                    onChange={(e) => setNewShippingAddress(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg p-2.5 outline-none resize-none disabled:bg-slate-50 disabled:text-slate-400"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="same-address"
                  checked={sameAsBilling}
                  onChange={(e) => setSameAsBilling(e.target.checked)}
                  className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                />
                <label
                  htmlFor="same-address"
                  className="text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Same as billing address
                </label>
              </div>

              <div className="pt-4 grid grid-cols-2 gap-3">
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg shadow cursor-pointer transition text-center"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddCustomerModalOpen(false)}
                  className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg border border-slate-200 transition cursor-pointer text-center"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      

      {/* POS SETTINGS DRAWER OVERLAY */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-100 bg-slate-950/40 backdrop-blur-xs flex justify-end">
          <div className="w-80 bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200 font-sans text-xs text-slate-700">
            <div>
              {/* Header */}
              <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">
                  Settings
                </h2>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 flex items-center gap-1 transition"
                >
                  <X className="w-4 h-4" /> <span>[Esc]</span>
                </button>
              </div>

              {/* Settings Form Body */}
              <div className="p-4 space-y-6">
                {/* Section: General */}
                <div className="space-y-3">
                  <h3 className="font-extrabold text-slate-900 text-xs">
                    General
                  </h3>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Store
                    </label>
                    <select
                      value={settings.godown}
                      onChange={(e) => updateSetting('godown', e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 bg-white font-medium outline-none cursor-pointer"
                    >
                      {godowns.map((g) => (
                        <option key={g.id || g.name} value={`Godown: ${g.name}`}>
                          Godown: {g.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.billDiscount}
                        onChange={(e) => updateSetting('billDiscount', e.target.checked)}
                        className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-800">
                        Bill Discount
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.billTax}
                        onChange={(e) => updateSetting('billTax', e.target.checked)}
                        className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-800">
                        Bill Tax
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.freeItemQuantity}
                        onChange={(e) => updateSetting('freeItemQuantity', e.target.checked)}
                        className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-800">
                        Free Item Quantity
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.enableLoyaltyPoints}
                        onChange={(e) => updateSetting('enableLoyaltyPoints', e.target.checked)}
                        className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-800">
                        Enable Loyalty Points
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.showWholesalePriceToggle}
                        onChange={(e) => updateSetting('showWholesalePriceToggle', e.target.checked)}
                        className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-800">
                        Show 'Wholesale Price' toggle on Invoice
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.roundOfTotal}
                        onChange={(e) => updateSetting('roundOfTotal', e.target.checked)}
                        className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-800">
                        Round of Total
                      </span>
                    </label>
                  </div>

                  {settings.roundOfTotal && (
                    <div className="grid grid-cols-2 gap-2 pl-6 pt-1">
                      <select
                        value={settings.roundNearest}
                        onChange={(e) => updateSetting('roundNearest', e.target.value)}
                        className="border border-slate-300 rounded px-2 py-1 text-xs"
                      >
                        <option>Nearest</option>
                        <option>Up</option>
                        <option>Down</option>
                      </select>
                      <select
                        value={settings.roundTo}
                        onChange={(e) => updateSetting('roundTo', e.target.value)}
                        className="border border-slate-300 rounded px-2 py-1 text-xs"
                      >
                        <option>1</option>
                        <option>5</option>
                        <option>10</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Section: PoS Settings */}
                <div className="space-y-3 pt-2">
                  <h3 className="font-extrabold text-slate-900 text-xs">
                    PoS Settings
                  </h3>

                  <div className="space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.searchAcrossSampleItems}
                        onChange={(e) => updateSetting('searchAcrossSampleItems', e.target.checked)}
                        className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-800">
                        Search Across Sample Items
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.directQuantityChange}
                        onChange={(e) => updateSetting('directQuantityChange', e.target.checked)}
                        className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-800">
                        Direct Quantity Change
                      </span>
                    </label>
                  </div>

                  {/* Primary Action For Bill */}
                  <div className="pt-2 space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-600">
                      Primary Action For Bill
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="primaryAction"
                        checked={settings.primaryAction === 'saveAndPrint'}
                        onChange={() => updateSetting('primaryAction', 'saveAndPrint')}
                        className="accent-sky-600 cursor-pointer"
                      />
                      <span className="font-medium text-slate-700">
                        Save & Print Bill
                      </span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="primaryAction"
                        checked={settings.primaryAction === 'saveAndNew'}
                        onChange={() => updateSetting('primaryAction', 'saveAndNew')}
                        className="accent-sky-600 cursor-pointer"
                      />
                      <span className="font-medium text-slate-700">
                        Save & New Bill
                      </span>
                    </label>
                  </div>

                  {/* Pricing */}
                  <div className="pt-2 space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-600">
                      Pricing
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="pricing"
                        checked={settings.pricing === 'withoutTax'}
                        onChange={() => updateSetting('pricing', 'withoutTax')}
                        className="accent-sky-600 cursor-pointer"
                      />
                      <span className="font-medium text-slate-700">
                        Price Is Without Tax
                      </span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="pricing"
                        checked={settings.pricing === 'withTax'}
                        onChange={() => updateSetting('pricing', 'withTax')}
                        className="accent-sky-600 cursor-pointer"
                      />
                      <span className="font-medium text-slate-700">
                        Price Is With Tax
                      </span>
                    </label>
                  </div>

                  {/* Payment Modes */}
                  <div className="pt-2 space-y-1.5">
                    {(() => {
                      const creditEnabled = settings.creditPayment !== false;
                      const totalModes = 3 + bankAccounts.length;
                      const selectedModes = 1 + (creditEnabled ? 1 : 0) + (settings.chequePayment ? 1 : 0) + bankAccounts.length;
                      return (
                        <label className="block text-[11px] font-bold text-slate-600">
                          Payment Modes ({selectedModes}/{totalModes} selected)
                        </label>
                      );
                    })()}
                    <label className="flex items-center gap-2 text-slate-400">
                      <input
                        type="checkbox"
                        checked
                        disabled
                        className="w-4 h-4 rounded border-slate-300 accent-slate-400"
                      />
                      <span>Cash</span>
                    </label>
                    <label className="flex items-center justify-between">
                      <div className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.creditPayment !== false}
                          onChange={(e) => updateSetting('creditPayment', e.target.checked)}
                          className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                        />
                        <span className="font-semibold text-slate-800">
                          Credit
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateSetting('creditPayment', settings.creditPayment === false)}
                        className="text-[10px] text-rose-500 hover:text-rose-600 font-semibold cursor-pointer"
                      >
                        {settings.creditPayment !== false ? 'Remove as Default' : 'Add as Default'}
                      </button>
                    </label>
                    <label className="flex items-center justify-between">
                      <div className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.chequePayment}
                          onChange={(e) => updateSetting('chequePayment', e.target.checked)}
                          className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                        />
                        <span className="font-semibold text-slate-800">
                          Cheque
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateSetting('chequePayment', !settings.chequePayment)}
                        className="text-[10px] text-rose-500 hover:text-rose-600 font-semibold cursor-pointer"
                      >
                        {settings.chequePayment ? 'Remove as Default' : 'Add as Default'}
                      </button>
                    </label>
                    {bankAccounts.map((acc) => (
                      <label key={acc.id} className="flex items-center justify-between text-slate-700">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked
                            disabled
                            className="w-4 h-4 rounded border-slate-300 accent-sky-600"
                          />
                          <span className="font-semibold text-slate-800 truncate max-w-[160px]" title={formatBankAccountLabel(acc)}>
                            {formatBankAccountLabel(acc)}
                          </span>
                        </div>
                        <span className="text-[10px] font-semibold text-emerald-600">Bank</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  if (onNavigateToSettings) {
                    onNavigateToSettings('TRANSACTION');
                  } else if (onNavigateToCreateSale) {
                    onNavigateToCreateSale(); 
                  }
                }}
                className="w-full flex items-center justify-center gap-2 text-sky-600 hover:text-sky-700 font-extrabold text-xs cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>More Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default withDraftScope(TaxzillaPosView, { key: 'pos', clearDraft: () => salesStorage.clearPosDraftTabs(), keepsDraft: true });
