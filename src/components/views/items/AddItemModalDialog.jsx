import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDateDisplay } from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import ItemModals from './ItemModals';

/**
 * AddItemModalDialog
 * A reusable modal dialog that wraps the full Item Section "Add Item" modal (ItemModals)
 * so it can be opened directly from any transaction form (Sale Invoice, Estimate, Purchase Bill, etc.)
 * without losing any entered transaction form data.
 */
export default function AddItemModalDialog({
  isOpen,
  initialName = '',
  initialCategory = 'General',
  targetGodown = 'Main Godown',
  onClose,
  onSave,
}) {
  const [modalType, setModalType] = useState(isOpen ? 'ADD_PRODUCT' : null);
  const [categories, setCategories] = useState(() => itemsStorage.getCategories());
  const [unitList, setUnitList] = useState(() => itemsStorage.getUnits());
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [modalCategorySearch, setModalCategorySearch] = useState('');

  // Auxiliary forms needed by ItemModals
  const [serviceForm, setServiceForm] = useState({ name: '', code: '', price: '', sac: '' });
  const [categoryForm, setCategoryForm] = useState({ name: '' });
  const [unitForm, setUnitForm] = useState({ fullName: '', shortName: '' });
  const [conversionForm, setConversionForm] = useState({ base: '', equals: '' });
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustType, setAdjustType] = useState('ADD');
  const [adjustGodown, setAdjustGodown] = useState('Main Godown');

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
    trackingType: 'none',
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
    godownStock: { 'Main Godown': 0 },
    atPrice: '',
    asOfDate: formatDateDisplay(new Date()),
    minStock: '',
    location: '',
    batchNo: '',
    serialNo: '',
    modelNo: '',
    expDate: '',
    mfgDate: '',
    size: '',
    count: '',
    customField1: '',
    customField2: '',
    onlinePrice: '',
    description: '',
    rawMaterials: [
      { id: 1, name: '', qty: '', unit: 'None', purchasePrice: 0, estimatedCost: 0 },
      { id: 2, name: '', qty: '', unit: 'None', purchasePrice: 0, estimatedCost: 0 },
    ],
    additionalCosts: [],
    additionalCostPaymentType: 'Cash',
    showAdditionalCosts: false,
    activeTab: 'Pricing',
  });

  useEffect(() => {
    if (isOpen) {
      setModalType('ADD_PRODUCT');
      const cleanGodown = (targetGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
      const cat =
        initialCategory &&
        initialCategory !== 'ALL' &&
        initialCategory !== 'Items not in any Category'
          ? initialCategory
          : 'General';
      const prods = itemsStorage.getProducts() || [];
      const generatedCode = String(prods.length + 1).padStart(11, '0');

      setProductForm({
        itemType: 'Product',
        name: (initialName || '').trim(),
        hsn: '',
        code: generatedCode,
        category: cat,
        categories: [cat],
        unit: 'NONE',
        secondaryUnit: 'NONE',
        image: null,
        trackingType: 'none',
        batchNo: '',
        serialNo: '',
        modelNo: '',
        expDate: '',
        mfgDate: '',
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
        godownStock: {
          'Main Godown': 0,
          'Warehouse 1': 0,
          'Warehouse 2': 0,
          [cleanGodown]: 0,
        },
        atPrice: '',
        asOfDate: formatDateDisplay(new Date()),
        minStock: '',
        location: '',
        onlinePrice: '',
        description: '',
        rawMaterials: [
          { id: 1, name: '', qty: '', unit: 'None', purchasePrice: 0, estimatedCost: 0 },
          { id: 2, name: '', qty: '', unit: 'None', purchasePrice: 0, estimatedCost: 0 },
        ],
        additionalCosts: [],
        additionalCostPaymentType: 'Cash',
        showAdditionalCosts: false,
        activeTab: 'Pricing',
      });
    } else {
      setModalType(null);
    }
  }, [isOpen, initialName, initialCategory, targetGodown]);

  const handleModalClose = (val) => {
    setModalType(val);
    if (!val && onClose) {
      onClose();
    }
  };

  const handleSaveProduct = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!productForm.name.trim()) {
      alert('Please enter an Item Name');
      return;
    }

    const qtyNum = Number(productForm.qty) || 0;
    const status = qtyNum > 5 ? 'In Stock' : qtyNum > 0 ? 'Low Stock' : 'Out of Stock';

    const catList =
      Array.isArray(productForm.categories) && productForm.categories.length > 0
        ? productForm.categories
        : productForm.category
        ? String(productForm.category)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : ['General'];
    const formattedCategory = catList.join(', ');

    const cleanGodown = (targetGodown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
    const currentGodownStock = { ...(productForm.godownStock || {}) };
    if (currentGodownStock[cleanGodown] === undefined) {
      currentGodownStock[cleanGodown] = qtyNum;
    }

    const formattedItem = {
      id: Date.now(),
      name: productForm.name.trim().toUpperCase(),
      code: productForm.code || `ITM-${Date.now().toString().slice(-3)}`,
      category: formattedCategory || 'General',
      categories: catList.length > 0 ? catList : ['General'],
      hsn: productForm.hsn || '',
      qty: qtyNum,
      godownStock: currentGodownStock,
      unit: productForm.unit && productForm.unit !== 'NONE' ? productForm.unit : 'NOS',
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
      mrp: productForm.mrp || '',
      discMrpSale: productForm.discMrpSale || '',
      discMrpWholesale: productForm.discMrpWholesale || '',
      calculateTaxOnMrp: productForm.calculateTaxOnMrp,
      salesPrice: `₹ ${Number(productForm.salesPrice || 0).toFixed(2)}`,
      salesTaxType: productForm.salesTaxType,
      discountVal: productForm.discountVal,
      discountType: productForm.discountType,
      wholesalePrice: productForm.wholesalePrice
        ? `₹ ${Number(productForm.wholesalePrice || 0).toFixed(2)}`
        : '',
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
      status,
    };

    await itemsStorage.saveProduct(formattedItem);

    if (onSave) {
      onSave(formattedItem);
    }
    setModalType(null);
    if (onClose) {
      onClose();
    }
  };

  const handleSaveCategory = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!categoryForm.name.trim()) return;
    const newCat = { id: `cat_${Date.now()}`, name: categoryForm.name.trim() };
    const updated = itemsStorage.saveCategory(newCat);
    setCategories(updated);
    setProductForm((prev) => ({
      ...prev,
      category: newCat.name,
      categories: [...(prev.categories || []), newCat.name],
    }));
    setCategoryForm({ name: '' });
    setModalType('ADD_PRODUCT');
  };

  const handleSaveUnit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!unitForm.shortName.trim()) return;
    const shortName = unitForm.shortName.trim();
    const fullName = (unitForm.fullName.trim() || shortName).toUpperCase();
    const newUnit = {
      fullName,
      shortName,
    };
    const updated = await itemsStorage.saveUnit(newUnit);
    setUnitList([...updated]);
    setProductForm((prev) => ({
      ...prev,
      unit: shortName,
    }));
    setUnitForm({ fullName: '', shortName: '' });
    setModalType('ADD_PRODUCT');
  };

  if (!isOpen && !modalType) return null;

  return createPortal(
    <ItemModals
      modalType={modalType}
      setModalType={handleModalClose}
      productForm={productForm}
      setProductForm={setProductForm}
      handleSaveProduct={handleSaveProduct}
      adjustType={adjustType}
      setAdjustType={setAdjustType}
      adjustQty={adjustQty}
      setAdjustQty={setAdjustQty}
      handleAdjustItem={() => {}}
      adjustGodown={adjustGodown}
      setAdjustGodown={setAdjustGodown}
      selectedGodown={targetGodown}
      selectedProduct={{}}
      serviceForm={serviceForm}
      setServiceForm={setServiceForm}
      handleSaveService={() => {}}
      categoryForm={categoryForm}
      setCategoryForm={setCategoryForm}
      handleSaveCategory={handleSaveCategory}
      unitForm={unitForm}
      setUnitForm={setUnitForm}
      handleSaveUnit={handleSaveUnit}
      conversionForm={conversionForm}
      setConversionForm={setConversionForm}
      handleSaveConversion={() => {}}
      isCategoryDropdownOpen={isCategoryDropdownOpen}
      setIsCategoryDropdownOpen={setIsCategoryDropdownOpen}
      modalCategorySearch={modalCategorySearch}
      setModalCategorySearch={setModalCategorySearch}
      categories={categories}
      setCategories={setCategories}
      unitList={unitList}
      selectedUnit={productForm.unit}
    />,
    document.body
  );
}
