import { FolderTree, Package, Ruler, Wrench } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import useDebounce from '../../hooks/useDebounce';
import PageSectionHeader from '../common/PageSectionHeader';
import TopNavbar from '../common/TopNavbar';
import CategoryTabSection from './items/CategoryTabSection';
import GodownManagementView from './items/GodownManagementView';
import ItemModals from './items/ItemModals';
import ProductsTabSection from './items/ProductsTabSection';
import ServicesTabSection from './items/ServicesTabSection';
import UnitsTabSection from './items/UnitsTabSection';

import { formatDateDisplay } from '../../utils/dateUtils';
import itemsStorage from '../../utils/itemsStorage';
import settingsStorage from '../../utils/settingsStorage';

const getTabFromRoute = (route) => {
  if (route === 'godown-management') return 'GODOWN';
  if (route === 'item-categories') return 'CATEGORY';
  if (route === 'item-units') return 'UNITS';
  if (route === 'item-services') return 'SERVICES';
  return 'PRODUCTS';
};

const ITEM_TAB_META = {
  PRODUCTS: { label: 'Products', icon: Package },
  SERVICES: { label: 'Services', icon: Wrench },
  CATEGORY: { label: 'Categories', icon: FolderTree },
  UNITS: { label: 'Units', icon: Ruler },
};

export default function ItemsView({ activeSubRoute, onNavigateToCreateSale, onNavigateToCreatePurchase, onTabNavigate }) {
  const [itemSettings, setItemSettings] = useState(() => settingsStorage.getSettings());
  useEffect(() => {
    return settingsStorage.subscribe((updated) => {
      setItemSettings((prev) => ({ ...prev, ...updated }));
    });
  }, []);

  const availableTabs = useMemo(() => {
    const tabs = [];
    if (itemSettings.itemType !== 'Service Only') tabs.push('PRODUCTS');
    if (itemSettings.itemType !== 'Product Only') tabs.push('SERVICES');
    tabs.push('CATEGORY');
    if (itemSettings.itemsUnit !== false) tabs.push('UNITS');
    return tabs;
  }, [itemSettings.itemType, itemSettings.itemsUnit]);

  const [activeTab, setActiveTab] = useState(() => {
    const rTab = getTabFromRoute(activeSubRoute);
    return availableTabs.includes(rTab) ? rTab : (availableTabs[0] || 'PRODUCTS');
  });
  const [prevRoute, setPrevRoute] = useState(activeSubRoute);
  const [itemsSearchTerm, setItemsSearchTerm] = useState('');
  const debouncedItemsSearch = useDebounce(itemsSearchTerm, 250);

  if (prevRoute !== activeSubRoute) {
    setPrevRoute(activeSubRoute);
    const rTab = getTabFromRoute(activeSubRoute);
    setActiveTab(availableTabs.includes(rTab) ? rTab : (availableTabs[0] || 'PRODUCTS'));
  }

  // --- 1. PRODUCTS & TRANSACTIONS STATE ---
  const [products, setProducts] = useState(() => itemsStorage.getProducts());
  const [selectedProductId, setSelectedProductId] = useState(() => {
    const list = itemsStorage.getProducts();
    return list.length > 0 ? list[0].id : null;
  });
  const [transactions, setTransactions] = useState(() => itemsStorage.getTransactions());

  // --- 2. SERVICES STATE ---
  const [services, setServices] = useState(() => itemsStorage.getServices());

  // --- 3. CATEGORY STATE ---
  const [categories, setCategories] = useState(() => itemsStorage.getCategories());
  const [selectedCategoryId, setSelectedCategoryId] = useState('general');

  // --- 4. UNITS STATE ---
  const [unitList, setUnitList] = useState(() => itemsStorage.getUnits());
  const [selectedUnit, setSelectedUnit] = useState('BAGS');
  const [conversions, setConversions] = useState(() => itemsStorage.getConversions());

  // --- 5. GODOWN STOCK STATE ---
  const [selectedGodown, setSelectedGodown] = useState('All Godowns');
  const [adjustGodown, setAdjustGodown] = useState('Main Godown');

  // On-mount synchronization with backend database
  useEffect(() => {
    let isMounted = true;
    itemsStorage.syncFromBackend().then((res) => {
      if (!isMounted) return;
      if (res?.products && Array.isArray(res.products)) {
        setProducts(res.products);
        setSelectedProductId((prev) => {
          if (prev && res.products.some((p) => String(p.id) === String(prev))) return prev;
          return res.products[0]?.id || null;
        });
      }
      if (res?.services) setServices(res.services);
      if (res?.categories) setCategories(res.categories);
      if (res?.units) {
        setUnitList([...res.units]);
        setSelectedUnit((prev) => {
          if (prev && res.units.some((u) => (u.fullName || u.name) === prev)) return prev;
          return res.units[0]?.fullName || res.units[0]?.name || '';
        });
      }
      if (res?.conversions) {
        setConversions({ ...res.conversions });
      }
      if (res?.transactions) setTransactions(res.transactions);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Reactively synchronize state if storage changes
  useEffect(() => {
    const handleItemsUpdate = (e) => {
      const key = e.detail?.key;
      const isAll = !key || key === 'all';
      if (isAll || key === itemsStorage.KEYS.PRODUCTS || key.includes('sale') || key.includes('purchase')) {
        const prods = itemsStorage.getProducts();
        setProducts(prods);
        setSelectedProductId((prev) => {
          if (prev && prods.some((p) => String(p.id) === String(prev))) return prev;
          return prods[0]?.id || null;
        });
      }
      if (isAll || key === itemsStorage.KEYS.TRANSACTIONS || key.includes('sale') || key.includes('purchase')) {
        setTransactions(itemsStorage.getTransactions());
      }
      if (isAll || key === itemsStorage.KEYS.SERVICES) {
        setServices(itemsStorage.getServices());
      }
      if (isAll || key === itemsStorage.KEYS.CATEGORIES) {
        setCategories(itemsStorage.getCategories());
      }
      if (isAll || key === itemsStorage.KEYS.UNITS) {
        const currentUnits = itemsStorage.getUnits();
        setUnitList([...currentUnits]);
        setSelectedUnit((prev) => {
          if (prev && currentUnits.some((u) => (u.fullName || u.name) === prev)) return prev;
          return currentUnits[0]?.fullName || currentUnits[0]?.name || '';
        });
      }
      if (isAll || key === itemsStorage.KEYS.CONVERSIONS) {
        setConversions(itemsStorage.getConversions());
      }
    };
    window.addEventListener(itemsStorage.EVENT_NAME, handleItemsUpdate);
    window.addEventListener('taxzilla_sales_data_updated', handleItemsUpdate);
    return () => {
      window.removeEventListener(itemsStorage.EVENT_NAME, handleItemsUpdate);
      window.removeEventListener('taxzilla_sales_data_updated', handleItemsUpdate);
    };
  }, []);

  // --- MODALS & DROPDOWNS STATE ---
  const [modalType, setModalType] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [dropdownOpenId, setDropdownOpenId] = useState(null);

  // Custom Category Dropdown State
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [modalCategorySearch, setModalCategorySearch] = useState('');

  // Form Inputs
  const [productForm, setProductForm] = useState({
    itemType: 'Product',
    name: '',
    hsn: '',
    code: '',
    category: 'General',
    categories: ['General'],
    unit: 'NONE',
    secondaryUnit: 'NONE',
    image: null,
    trackingType: 'none', // 'none' | 'batch' | 'serial'
    batchNo: '',
    serialNo: '',
    modelNo: '',
    expDate: '',
    mfgDate: '',
    size: '',
    count: '',
    customField1: '',
    customField2: '',
    // Pricing Tab
    mrp: '',
    discMrpSale: '',
    discMrpWholesale: '',
    calculateTaxOnMrp: false,
    salesPrice: '',
    salesTaxType: 'Without Tax',
    discountVal: '',
    discountType: 'Percentage',
    wholesalePrice: '',
    wholesaleTaxType: 'Without Tax',
    minWholesaleQty: '',
    purchasePrice: '',
    purchaseTaxType: 'Without Tax',
    taxRate: 'None',
    // Stock Tab
    qty: 0,
    atPrice: '',
    asOfDate: formatDateDisplay(new Date()),
    minStock: '',
    location: '',
    // Online Store Tab
    onlinePrice: '',
    description: '',
    // Manufacturing Tab
    rawMaterials: [
      { id: 1, name: '', qty: '', unit: 'None', purchasePrice: 0, estimatedCost: 0 }
    ],
    additionalCosts: [],
    additionalCostPaymentType: 'Cash',
    showAdditionalCosts: false,
    // Tabs
    activeTab: 'Pricing'
  });
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustType, setAdjustType] = useState('ADD');
  const [serviceForm, setServiceForm] = useState({ name: '', code: '', price: '', sac: '' });
  const [categoryForm, setCategoryForm] = useState({ name: '' });
  const [unitForm, setUnitForm] = useState({ fullName: '', shortName: '' });
  const [conversionForm, setConversionForm] = useState({ base: '', equals: '' });

  // Selected Product Reference
  const safeProducts = Array.isArray(products) ? products : [];
  const selectedProduct = safeProducts.find(p => p && String(p.id) === String(selectedProductId)) || safeProducts[0] || {};

  // Handlers
  const handleOpenAddProduct = (presetCategory = 'General') => {
    const initialCategory = typeof presetCategory === 'string' && presetCategory !== 'Items not in any Category' ? presetCategory : 'General';
    setProductForm({
      itemType: 'Product',
      name: '',
      hsn: '',
      code: `0000000000${safeProducts.length + 1}`,
      category: initialCategory,
      categories: [initialCategory],
      unit: 'NONE',
      secondaryUnit: 'NONE',
      image: null,
      trackingType: 'none',
      size: '',
      count: '',
      customField1: '',
      customField2: '',
      mrp: '',
      discMrpSale: '',
      discMrpWholesale: '',
      calculateTaxOnMrp: false,
      salesPrice: '',
      salesTaxType: 'Without Tax',
      discountVal: '',
      discountType: 'Percentage',
      wholesalePrice: '',
      wholesaleTaxType: 'Without Tax',
      minWholesaleQty: '',
      purchasePrice: '',
      purchaseTaxType: 'Without Tax',
      taxRate: 'None',
      qty: 0,
      godownStock: { 'Main Godown': 0, 'Warehouse 1': 0, 'Warehouse 2': 0 },
      atPrice: '',
      asOfDate: formatDateDisplay(new Date()),
      minStock: '',
      location: '',
      onlinePrice: '',
      description: '',
      rawMaterials: [
        { id: 1, name: '', qty: '', unit: 'None', purchasePrice: 0, estimatedCost: 0 }
      ],
      additionalCosts: [],
      additionalCostPaymentType: 'Cash',
      showAdditionalCosts: false,
      activeTab: 'Pricing'
    });
    setEditingItem(null);
    setModalType('ADD_PRODUCT');
  };

  const handleOpenEditProduct = (item) => {
    setEditingItem(item);
    const itemCategories = Array.isArray(item.categories) && item.categories.length > 0
      ? item.categories
      : (item.category ? String(item.category).split(',').map(s => s.trim()).filter(Boolean) : ['General']);

    setProductForm({
      itemType: item.itemType || 'Product',
      name: item.name,
      hsn: item.hsn || '',
      code: item.code || '',
      category: itemCategories.join(', '),
      categories: itemCategories,
      unit: item.unit || 'NONE',
      secondaryUnit: item.secondaryUnit || 'NONE',
      image: item.image || null,
      trackingType: item.trackingType || 'none',
      batchNo: item.batchNo || '',
      serialNo: item.serialNo || '',
      modelNo: item.modelNo || '',
      expDate: item.expDate || '',
      mfgDate: item.mfgDate || '',
      size: item.size || '',
      count: item.count || '',
      customField1: item.customField1 || '',
      customField2: item.customField2 || '',
      mrp: item.mrp || '',
      discMrpSale: item.discMrpSale || '',
      discMrpWholesale: item.discMrpWholesale || '',
      calculateTaxOnMrp: !!item.calculateTaxOnMrp,
      salesPrice: item.salesPrice ? String(item.salesPrice).replace(/[^0-9.]/g, '') : '',
      salesTaxType: item.salesTaxType || 'Without Tax',
      discountVal: item.discountVal || '',
      discountType: item.discountType || 'Percentage',
      wholesalePrice: item.wholesalePrice ? String(item.wholesalePrice).replace(/[^0-9.]/g, '') : '',
      wholesaleTaxType: item.wholesaleTaxType || 'Without Tax',
      minWholesaleQty: item.minWholesaleQty || '',
      purchasePrice: item.purchasePrice ? String(item.purchasePrice).replace(/[^0-9.]/g, '') : '',
      purchaseTaxType: item.purchaseTaxType || 'Without Tax',
      // The dropdown holds labels such as "GST@18%"; the item stores the number (and the chosen label).
      taxRate: itemsStorage.taxRateLabelFor(item),
      qty: item.qty || 0,
      godownStock: item.godownStock || itemsStorage.normalizeProductGodownStock(item),
      atPrice: item.atPrice || '',
      asOfDate: item.asOfDate || formatDateDisplay(new Date()),
      minStock: item.minStock || '',
      location: item.location || '',
      onlinePrice: item.onlinePrice || '',
      description: item.description || '',
      rawMaterials: item.rawMaterials && item.rawMaterials.length > 0 ? item.rawMaterials : [
        { id: 1, name: '', qty: '', unit: 'None', purchasePrice: 0, estimatedCost: 0 },
      ],
      additionalCosts: item.additionalCosts || [],
      additionalCostPaymentType: item.additionalCostPaymentType || 'Cash',
      showAdditionalCosts: Boolean(item.additionalCosts && item.additionalCosts.length > 0),
      activeTab: 'Pricing'
    });
    setModalType('EDIT_PRODUCT');
    setDropdownOpenId(null);
  };

  const handleDeleteProduct = async (id) => {
    if (confirm('Are you sure you want to delete this product?')) {
      const remaining = await itemsStorage.deleteProduct(id);
      setProducts(remaining);
      if (selectedProductId === id && remaining.length > 0) {
        setSelectedProductId(remaining[0].id);
      }
      setDropdownOpenId(null);
    }
  };

  const handleSaveProduct = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!productForm.name || !productForm.name.trim()) {
      alert('Please enter an Item Name');
      return;
    }
    const qtyNum = Number(productForm.qty || 0);
    const status = qtyNum > 5 ? 'In Stock' : qtyNum > 0 ? 'Low Stock' : 'Out of Stock';

    const catList = Array.isArray(productForm.categories) && productForm.categories.length > 0
      ? productForm.categories
      : (productForm.category ? String(productForm.category).split(',').map(s => s.trim()).filter(Boolean) : ['General']);
    const formattedCategory = catList.join(', ');

    const formattedItem = {
      id: editingItem ? editingItem.id : (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `prod_${Date.now()}`),
      name: productForm.name.trim().toUpperCase(),
      code: productForm.code || `ITM-${Date.now().toString().slice(-3)}`,
      category: formattedCategory || 'General',
      categories: catList.length > 0 ? catList : ['General'],
      hsn: productForm.hsn || '',
      qty: qtyNum,
      godownStock: productForm.godownStock || itemsStorage.normalizeProductGodownStock({ qty: qtyNum }),
      unit: productForm.unit,
      secondaryUnit: productForm.secondaryUnit,
      image: productForm.image,
      trackingType: productForm.trackingType,
      batchNo: productForm.batchNo || '',
      serialNo: productForm.serialNo || '',
      modelNo: productForm.modelNo || '',
      expDate: productForm.expDate || '',
      mfgDate: productForm.mfgDate || '',
      size: productForm.size || '',
      count: productForm.count || '',
      customField1: productForm.customField1 || '',
      customField2: productForm.customField2 || '',
      mrp: productForm.mrp,
      discMrpSale: productForm.discMrpSale,
      discMrpWholesale: productForm.discMrpWholesale,
      calculateTaxOnMrp: productForm.calculateTaxOnMrp,
      salesPrice: `₹ ${Number(productForm.salesPrice || 0).toFixed(2)}`,
      salesTaxType: productForm.salesTaxType,
      discountVal: productForm.discountVal,
      discountType: productForm.discountType,
      wholesalePrice: productForm.wholesalePrice ? `₹ ${Number(productForm.wholesalePrice || 0).toFixed(2)}` : '',
      wholesaleTaxType: productForm.wholesaleTaxType,
      minWholesaleQty: productForm.minWholesaleQty,
      purchasePrice: `₹ ${Number(productForm.purchasePrice || 0).toFixed(2)}`,
      purchaseTaxType: productForm.purchaseTaxType,
      taxRate: productForm.taxRate,
      atPrice: productForm.atPrice,
      asOfDate: productForm.asOfDate,
      minStock: productForm.minStock,
      location: productForm.location,
      onlinePrice: productForm.onlinePrice,
      description: productForm.description,
      rawMaterials: productForm.rawMaterials,
      additionalCosts: productForm.additionalCosts || [],
      additionalCostPaymentType: productForm.additionalCostPaymentType || 'Cash',
      showAdditionalCosts: productForm.showAdditionalCosts || false,
      status
    };

    let updated;
    try {
      updated = await itemsStorage.saveProduct(formattedItem);
    } catch (err) {
      alert(`Could not save the item: ${err?.message || 'unknown error'}. Your changes were not saved.`);
      return;
    }
    setProducts(updated);
    if (!editingItem) {
      setSelectedProductId(formattedItem.id || updated[0]?.id || null);
    }
    setModalType(null);
    setEditingItem(null);
  };

  const handleAdjustItem = async (e) => {
    e.preventDefault();
    const num = Number(adjustQty);
    if (!num) return;
    const targetGodown = adjustGodown || (selectedGodown !== 'All Godowns' ? selectedGodown : 'Main Godown');
    const qtyDelta = adjustType === 'ADD' ? num : -num;

    const updated = await itemsStorage.adjustStock(
      selectedProductId,
      qtyDelta,
      null,
      `Stock Adjustment (${targetGodown})`,
      targetGodown
    );
    setProducts(Array.isArray(updated) ? updated : itemsStorage.getProducts());
    setTransactions(itemsStorage.getTransactions());

    setModalType(null);
    setAdjustQty('');
  };

  const handleSaveService = async (e) => {
    e.preventDefault();
    const preservedCategory = editingItem?.category || serviceForm.category || 'Services';
    const newService = {
      id: editingItem ? editingItem.id : Date.now(),
      name: serviceForm.name,
      code: serviceForm.code || `SRV-00${services.length + 1}`,
      price: `₹ ${Number(serviceForm.price || 0).toFixed(2)}`,
      sac: serviceForm.sac || '998719',
      category: preservedCategory,
      categories: Array.isArray(editingItem?.categories) && editingItem.categories.length > 0
        ? editingItem.categories
        : [preservedCategory],
      categoryId: editingItem?.categoryId,
    };
    let updated;
    try {
      updated = await itemsStorage.saveService(newService);
    } catch (err) {
      alert(`Could not save the service: ${err?.message || 'unknown error'}. Your changes were not saved.`);
      return;
    }
    setServices(updated);
    setModalType(null);
    setEditingItem(null);
  };

  const handleDeleteService = async (id) => {
    if (confirm('Are you sure you want to delete this service?')) {
      const updated = await itemsStorage.deleteService(id);
      setServices(updated);
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) return;
    if (editingItem) {
      // Saved on the server first (previously the rename only changed this browser and was lost on reload).
      let updated;
      try {
        updated = await itemsStorage.renameCategory(editingItem.id, categoryForm.name.trim());
      } catch (err) {
        alert(`Could not rename the category: ${err?.message || 'unknown error'}`);
        return;
      }
      setCategories([...updated]);
      setProducts(itemsStorage.getProducts());
    } else {
      const newCat = {
        id: `cat_${Date.now()}`,
        name: categoryForm.name.trim(),
        count: 0
      };
      const updated = itemsStorage.saveCategory(newCat);
      setCategories(updated);
      setSelectedCategoryId(newCat.id);
    }
    setModalType(null);
    setDropdownOpenId(null);
    setEditingItem(null);
  };

  const handleDeleteCategory = (id) => {
    if (id === 'not_in_any' || id === 'general' || String(id).toLowerCase() === 'general') {
      return alert('Default category cannot be deleted.');
    }
    if (confirm('Are you sure you want to delete this category?')) {
      const updated = itemsStorage.deleteCategory(id);
      setCategories(updated);
      setProducts(itemsStorage.getProducts());
      if (selectedCategoryId === id) setSelectedCategoryId('not_in_any');
      setDropdownOpenId(null);
    }
  };

  const handleMoveItemsToCategory = (productIds, targetCategoryName) => {
    const updated = itemsStorage.moveItemsToCategory(productIds, targetCategoryName);
    setProducts(updated);
    setServices(itemsStorage.getServices());
    setCategories(itemsStorage.getCategories());
  };

  const handleSaveUnit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!unitForm.fullName.trim() || !unitForm.shortName.trim()) return;
    const newUnit = {
      id: editingItem ? editingItem.id : undefined,
      fullName: unitForm.fullName.trim().toUpperCase(),
      shortName: unitForm.shortName.trim(),
    };
    const previousName = editingItem ? (editingItem.fullName || editingItem.name) : undefined;
    const updated = await itemsStorage.saveUnit(newUnit, previousName);
    setUnitList([...updated]);
    setSelectedUnit(newUnit.fullName);
    setUnitForm({ fullName: '', shortName: '' });
    setEditingItem(null);
    setModalType(null);
  };

  const handleDeleteUnit = async (unitOrName) => {
    const fullName =
      typeof unitOrName === 'object' && unitOrName !== null
        ? unitOrName.fullName || unitOrName.name
        : String(unitOrName || '');
    const unitId =
      typeof unitOrName === 'object' && unitOrName !== null ? unitOrName.id : null;

    if (!fullName && !unitId) return;

    if (confirm(`Delete unit ${fullName}?`)) {
      const updated = await itemsStorage.deleteUnit(unitId || fullName);
      setUnitList([...updated]);
      if (selectedUnit === fullName) {
        setSelectedUnit(updated[0]?.fullName || updated[0]?.name || '');
      }
      setDropdownOpenId(null);
    }
  };

  const handleSaveConversion = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!selectedUnit) return;
    const rateNum = Number(conversionForm.rate);
    const targetName = (conversionForm.targetUnitName || '').trim();
    const equalsText = (conversionForm.equals || '').trim() || (
      targetName ? `${Number.isFinite(rateNum) && rateNum > 0 ? rateNum : 1} ${targetName}` : ''
    );
    if (!equalsText) return;

    const targetUnitObj = unitList.find(
      (u) => (u.fullName || u.name || '').trim().toUpperCase() === targetName.toUpperCase()
    );
    const baseUnitObj = unitList.find(
      (u) => (u.fullName || u.name || '').trim().toUpperCase() === String(selectedUnit).trim().toUpperCase()
    );

    const newConv = {
      id: conversionForm.id || undefined,
      baseUnitId: baseUnitObj?.id || null,
      baseUnitName: String(selectedUnit).trim().toUpperCase(),
      targetUnitId: targetUnitObj?.id || null,
      targetUnitName: targetName || equalsText,
      rate: Number.isFinite(rateNum) && rateNum > 0 ? rateNum : 1,
      base: (conversionForm.base || '').trim() || `1 ${selectedUnit}`,
      equals: equalsText,
    };
    const updated = await itemsStorage.saveConversion(selectedUnit, newConv);
    setConversions({ ...updated });
    setConversionForm({ base: '', equals: '', rate: '', targetUnitName: '' });
    setModalType(null);
  };

  const handleDeleteConversion = async (convId) => {
    if (!selectedUnit || !convId) return;
    const updated = await itemsStorage.deleteConversion(selectedUnit, convId);
    setConversions({ ...updated });
  };

  const handleLoadStandardUnits = async () => {
    const standardUnits = [
      { fullName: 'PIECES', shortName: 'Pcs' },
      { fullName: 'NUMBERS', shortName: 'Nos' },
      { fullName: 'KILOGRAMS', shortName: 'Kg' },
      { fullName: 'GRAMS', shortName: 'Gm' },
      { fullName: 'LITRE', shortName: 'Ltr' },
      { fullName: 'BOX', shortName: 'Box' },
      { fullName: 'BAGS', shortName: 'Bag' },
      { fullName: 'DOZEN', shortName: 'Dzn' },
      { fullName: 'METERS', shortName: 'Mtr' },
      { fullName: 'PACKS', shortName: 'Pac' },
    ];
    let latest = unitList;
    for (const u of standardUnits) {
      latest = await itemsStorage.saveUnit(u);
    }
    setUnitList([...latest]);
    if (!selectedUnit && latest.length > 0) {
      setSelectedUnit(latest[0]?.fullName || latest[0]?.name || '');
    }
  };

  if (activeTab === 'GODOWN' || activeSubRoute === 'godown-management') {
    return <GodownManagementView onNavigateToCreateSale={onNavigateToCreateSale} />;
  }

  const displayedProducts = products.filter(p => {
    if (!debouncedItemsSearch.trim()) return true;
    const q = debouncedItemsSearch.toLowerCase();
    const catStr = Array.isArray(p.categories) ? p.categories.join(' ') : (p.category || '');
    return (
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.code && p.code.toLowerCase().includes(q)) ||
      catStr.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 bg-[#eef2f6] flex flex-col h-full font-sans overflow-hidden">
      {/* Top Navbar */}
      <TopNavbar
        searchValue={itemsSearchTerm}
        onSearchChange={(e) => setItemsSearchTerm(e.target.value)}
        searchPlaceholder="Search Items by Name, Code, Category..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      {/* Section header with module tabs (route-synced through onTabNavigate) */}
      <div className="px-3 pt-3 shrink-0">
        <PageSectionHeader
          icon={Package}
          title="Items"
          description="Manage your products, services, categories and units of measure."
          tabs={availableTabs.map((tab) => ({ id: tab, ...ITEM_TAB_META[tab] }))}
          activeTab={activeTab}
          onTabChange={(tab) => {
            setActiveTab(tab);
            onTabNavigate?.(tab);
          }}
          tabsLabel="Item sections"
          tabPanelId="items-tab-panel"
        />
      </div>

      {/* Content Area */}
      <div id="items-tab-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`} className={`flex-1 p-1.5 sm:p-3 flex flex-col min-h-0 ${['PRODUCTS', 'CATEGORY', 'UNITS'].includes(activeTab) ? 'overflow-hidden' : 'overflow-y-auto'}`}>
        {/* 1. PRODUCTS TAB */}
        {activeTab === 'PRODUCTS' && (
          <ProductsTabSection
            products={displayedProducts}
            setProducts={setProducts}
            selectedProductId={selectedProductId}
            setSelectedProductId={setSelectedProductId}
            transactions={transactions}
            handleOpenAddProduct={handleOpenAddProduct}
            handleOpenEditProduct={handleOpenEditProduct}
            handleDeleteProduct={handleDeleteProduct}
            setModalType={setModalType}
            dropdownOpenId={dropdownOpenId}
            setDropdownOpenId={setDropdownOpenId}
            selectedGodown={selectedGodown}
            setSelectedGodown={(g) => {
              setSelectedGodown(g);
              if (g !== 'All Godowns') setAdjustGodown(g);
            }}
            categories={categories}
            onNavigateToCreateSale={onNavigateToCreateSale}
            onNavigateToCreatePurchase={onNavigateToCreatePurchase}
          />
        )}

        {/* 2. SERVICES TAB */}
        {activeTab === 'SERVICES' && (
          <ServicesTabSection
            services={services}
            setServiceForm={setServiceForm}
            setModalType={setModalType}
            setEditingItem={setEditingItem}
            handleDeleteService={handleDeleteService}
          />
        )}

        {/* 3. CATEGORY TAB */}
        {activeTab === 'CATEGORY' && (
          <CategoryTabSection
            categories={categories}
            selectedCategoryId={selectedCategoryId}
            setSelectedCategoryId={setSelectedCategoryId}
            products={products}
            services={services}
            setCategoryForm={setCategoryForm}
            setServiceForm={setServiceForm}
            setEditingItem={setEditingItem}
            setModalType={setModalType}
            dropdownOpenId={dropdownOpenId}
            setDropdownOpenId={setDropdownOpenId}
            handleDeleteCategory={handleDeleteCategory}
            handleOpenAddProduct={handleOpenAddProduct}
            handleOpenEditProduct={handleOpenEditProduct}
            handleDeleteProduct={handleDeleteProduct}
            handleDeleteService={handleDeleteService}
            handleMoveItemsToCategory={handleMoveItemsToCategory}
            onNavigateToCreateSale={onNavigateToCreateSale}
            onNavigateToCreatePurchase={onNavigateToCreatePurchase}
          />
        )}

        {/* 4. UNITS TAB */}
        {activeTab === 'UNITS' && (
          <UnitsTabSection
            unitList={unitList}
            selectedUnit={selectedUnit}
            setSelectedUnit={setSelectedUnit}
            conversions={conversions}
            setConversions={setConversions}
            setUnitForm={setUnitForm}
            setConversionForm={setConversionForm}
            setModalType={setModalType}
            dropdownOpenId={dropdownOpenId}
            setDropdownOpenId={setDropdownOpenId}
            handleDeleteUnit={handleDeleteUnit}
            handleDeleteConversion={handleDeleteConversion}
            handleLoadStandardUnits={handleLoadStandardUnits}
            setEditingItem={setEditingItem}
          />
        )}
      </div>

      {/* MODAL DIALOGS */}
      <ItemModals
        modalType={modalType}
        setModalType={setModalType}
        productForm={productForm}
        setProductForm={setProductForm}
        handleSaveProduct={handleSaveProduct}
        adjustType={adjustType}
        setAdjustType={setAdjustType}
        adjustQty={adjustQty}
        setAdjustQty={setAdjustQty}
        handleAdjustItem={handleAdjustItem}
        adjustGodown={adjustGodown}
        setAdjustGodown={setAdjustGodown}
        selectedGodown={selectedGodown}
        selectedProduct={selectedProduct}
        serviceForm={serviceForm}
        setServiceForm={setServiceForm}
        handleSaveService={handleSaveService}
        categoryForm={categoryForm}
        setCategoryForm={setCategoryForm}
        handleSaveCategory={handleSaveCategory}
        unitForm={unitForm}
        setUnitForm={setUnitForm}
        handleSaveUnit={handleSaveUnit}
        conversionForm={conversionForm}
        setConversionForm={setConversionForm}
        handleSaveConversion={handleSaveConversion}
        isCategoryDropdownOpen={isCategoryDropdownOpen}
        setIsCategoryDropdownOpen={setIsCategoryDropdownOpen}
        modalCategorySearch={modalCategorySearch}
        setModalCategorySearch={setModalCategorySearch}
        categories={categories}
        setCategories={setCategories}
        unitList={unitList}
        selectedUnit={selectedUnit}
      />
    </div>
  );
}
