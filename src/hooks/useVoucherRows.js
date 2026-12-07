import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { getTaxRateNumber } from '../data/taxRates.js';
import { getCatalogItemsForGodown } from '../data/catalogItems.js';
import itemsStorage from '../utils/itemsStorage.js';
import { calculateLineValues } from '../utils/taxCalculationService.js';

/**
 * Creates an empty voucher row schema
 */
export const createEmptyRow = (id = Date.now(), priceTaxType = 'Without Tax') => ({
  id,
  itemCategory: 'ALL',
  item: '',
  itemCode: '',
  hsnSac: '',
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
  priceWithoutTax: priceTaxType === 'Without Tax',
  discountPercent: '',
  discountAmount: '',
  taxPercent: 'Select',
  taxAmount: '',
  amount: '',
  availableStock: null,
});

/**
 * Calculates row financial values based on quantity, rate, discount, and tax
 */
export function calculateRowValues(row, field, value, priceTaxType = 'Without Tax') {
  const updated = { ...row, [field]: value };
  if (field === 'category') updated.itemCategory = value;
  if (field === 'itemCategory') updated.category = value;
  if (field === 'hsn') updated.hsnSac = value;
  if (field === 'hsnSac') updated.hsn = value;

  const qty = parseFloat(field === 'qty' ? value : updated.qty) || 0;
  const price = parseFloat(field === 'pricePerUnit' ? value : updated.pricePerUnit) || 0;
  const subtotal = qty * price;

  // Handle discount percent vs discount amount synchronization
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
  } else if ((field === 'qty' || field === 'pricePerUnit') && updated.discountPercent) {
    // If quantity or price changes, re-synchronize discount amount from active percent
    const discPct = parseFloat(updated.discountPercent);
    if (!isNaN(discPct) && discPct > 0 && subtotal > 0) {
      updated.discountAmount = ((subtotal * discPct) / 100).toFixed(2);
    }
  }

  const lineCalc = calculateLineValues({
    qty,
    pricePerUnit: price,
    discountPercent: updated.discountPercent,
    discountAmount: updated.discountAmount,
    taxPercent: updated.taxPercent,
    priceTaxType,
    cessRate: updated.cessRate,
    cessAmount: updated.cessAmount,
    isExempt: Boolean(updated.exempt),
  });

  if (field !== 'taxAmount') {
    updated.taxAmount = lineCalc.taxAmount > 0 ? lineCalc.taxAmount.toFixed(2) : '';
  }
  if (field !== 'amount') {
    updated.amount = lineCalc.totalAmount > 0 ? lineCalc.totalAmount.toFixed(2) : '';
  }
  updated.taxableAmount = lineCalc.taxableAmount;

  // Calculate total pieces = count (pieces per box) * qty (boxes sold), e.g. 12 * 3 = 36 pieces
  const countPerBox = parseFloat(field === 'count' ? value : updated.count);
  const effectiveCount = (!isNaN(countPerBox) && countPerBox > 0) ? countPerBox : 1;
  updated.totalPieces = qty > 0 ? (effectiveCount * qty) : 0;

  return updated;
}

/**
 * Calculates sum totals across all voucher rows
 */
export function calculateVoucherTotals(rows = []) {
  return rows.reduce(
    (acc, r) => {
      const rowAmt = parseFloat(r.amount) || 0;
      const rowQty = parseFloat(r.qty) || 0;
      const rowFreeQty = parseFloat(r.freeQty) || 0;
      const rowTax = parseFloat(r.taxAmount) || 0;
      const rowDisc = parseFloat(r.discountAmount) || 0;
      const rowTaxable = parseFloat(r.taxableAmount) || 0;

      // Packaging piece calculation: Total pieces = Count (pieces per box) * QTY (boxes sold)
      const countVal = parseFloat(r.count);
      const effectiveCount = (!isNaN(countVal) && countVal > 0) ? countVal : 1;
      const rowPieces = rowQty > 0 ? (effectiveCount * rowQty) : ((!isNaN(countVal) && countVal > 0) ? countVal : 0);

      acc.totalCountSum += rowPieces;
      acc.totalQtySum += rowQty;
      acc.totalFreeQtySum += rowFreeQty;
      acc.totalTaxSum += rowTax;
      acc.totalDiscountSum += rowDisc;
      acc.totalTaxableSum += rowTaxable;
      acc.subtotalSum += rowAmt;
      return acc;
    },
    {
      totalCountSum: 0,
      totalQtySum: 0,
      totalFreeQtySum: 0,
      totalDiscountSum: 0,
      totalTaxSum: 0,
      totalTaxableSum: 0,
      subtotalSum: 0,
    }
  );
}

/**
 * useVoucherRows Hook
 * Reusable row management, calculations, autocomplete popovers, and stock bounding
 */
export function useVoucherRows(options = {}) {
  const {
    initialRows = null,
    externalRows = null,
    onRowsChange = null,
    defaultPriceTaxType = 'Without Tax',
    godown = 'Main Godown',
    isPurchase = false,
  } = options;

  // Local state if externalRows not provided
  const [internalRows, setInternalRows] = useState(() => {
    if (initialRows && Array.isArray(initialRows) && initialRows.length > 0) {
      return initialRows;
    }
    return [createEmptyRow(1, defaultPriceTaxType), createEmptyRow(2, defaultPriceTaxType)];
  });

  const rows = externalRows !== null && externalRows !== undefined ? externalRows : internalRows;

  const setRows = useCallback(
    (updater) => {
      if (onRowsChange) {
        onRowsChange(updater);
      } else {
        setInternalRows((prev) => (typeof updater === 'function' ? updater(prev) : updater));
      }
    },
    [onRowsChange]
  );

  // Price tax type (Without Tax / With Tax)
  const [priceTaxType, setPriceTaxType] = useState(defaultPriceTaxType);

  // Column visibility
  const [visibleColumns, setVisibleColumns] = useState({
    itemCategory: true,
    itemCode: false,
    hsnSac: true,
    description: true,
    discOnMrp: false,
    discount: true,
  });

  // Dropdown portals
  const [showColumnDropdown, setShowColumnDropdown] = useState(false);
  const [columnDropdownRect, setColumnDropdownRect] = useState(null);
  const columnDropdownRef = useRef(null);

  const [showPriceTaxDropdown, setShowPriceTaxDropdown] = useState(false);
  const [priceTaxDropdownRect, setPriceTaxDropdownRect] = useState(null);
  const priceTaxDropdownRef = useRef(null);
  const priceTaxBtnRef = useRef(null);

  // Autocomplete dropdown
  const [activeItemDropdown, setActiveItemDropdown] = useState(null);
  const itemInputRefs = useRef({});

  // Add Item Modal
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [pendingNewItemRowId, setPendingNewItemRowId] = useState(null);
  const [pendingNewItemName, setPendingNewItemName] = useState('');

  // Categories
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

  // Close dropdowns on outside scroll or click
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

  const [catalogVersion, setCatalogVersion] = useState(0);
  useEffect(() => {
    const handleStorageChange = () => setCatalogVersion((v) => v + 1);
    window.addEventListener(itemsStorage.EVENT_NAME, handleStorageChange);
    window.addEventListener('taxzilla_sales_data_updated', handleStorageChange);
    return () => {
      window.removeEventListener(itemsStorage.EVENT_NAME, handleStorageChange);
      window.removeEventListener('taxzilla_sales_data_updated', handleStorageChange);
    };
  }, []);

  // Stock lookup
  const getRowAvailableStock = useCallback(
    (row) => {
      if (!row || (!row.item && !row.itemCode)) return null;
      const currentGodown = (row.godown || godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
      const catalog = getCatalogItemsForGodown(currentGodown, { onlyInStock: false });
      const rowItemName = (row.item || '').trim().toLowerCase();
      const rowItemCode = (row.itemCode || '').trim().toLowerCase();
      const found = catalog.find((itm) => {
        const itmName = (itm.name || '').trim().toLowerCase();
        const itmCode = (itm.code || '').trim().toLowerCase();
        return (
          (rowItemCode && itmCode === rowItemCode) ||
          (rowItemName && itmName === rowItemName) ||
          (rowItemName && itmName && (itmName.startsWith(rowItemName) || rowItemName.startsWith(itmName)))
        );
      });
      let baseStock = null;
      if (found) {
        const gStock = itemsStorage.getProductStock(found, currentGodown);
        if (gStock !== null && gStock !== undefined && !isNaN(gStock)) {
          baseStock = Number(gStock);
        }
      } else if (row.availableStock !== undefined && row.availableStock !== null && !isNaN(row.availableStock)) {
        baseStock = Number(row.availableStock);
      }
      if (baseStock === null) return null;

      let priorQty = 0;
      let currentRowQty = (parseFloat(row.qty) || 0) + (parseFloat(row.freeQty) || 0);
      let foundCurrent = false;

      for (const r of rows) {
        if (!r || (!r.item && !r.itemCode)) continue;
        const rName = (r.item || '').trim().toLowerCase();
        const rCode = (r.itemCode || '').trim().toLowerCase();
        const isSame =
          (rowItemCode && rCode === rowItemCode) ||
          (rowItemName && rName === rowItemName) ||
          (rowItemName && rName && (rName.startsWith(rowItemName) || rowItemName.startsWith(rName)));

        if (isSame) {
          const q = (parseFloat(r.qty) || 0) + (parseFloat(r.freeQty) || 0);
          if (String(r.id) === String(row.id)) {
            foundCurrent = true;
          } else if (!foundCurrent) {
            priorQty += q;
          }
        }
      }

      const sign = isPurchase ? +1 : -1;
      return baseStock + (sign * (priorQty + currentRowQty));
    },
    [rows, godown, isPurchase, catalogVersion]
  );

  // Row Manipulation Handlers
  const addRow = useCallback(() => {
    setRows((prev) => [...prev, createEmptyRow(Date.now(), priceTaxType)]);
  }, [priceTaxType, setRows]);

  const removeRow = useCallback(
    (rowId) => {
      setRows((prev) => {
        const filtered = prev.filter((r) => String(r.id) !== String(rowId));
        return filtered.length > 0 ? filtered : [createEmptyRow(Date.now(), priceTaxType)];
      });
    },
    [priceTaxType, setRows]
  );

  const handleRowChange = useCallback(
    (rowId, field, value) => {
      setRows((prev) =>
        prev.map((r) => {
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

          return calculateRowValues(r, field, sanitizedValue, priceTaxType);
        })
      );
    },
    [priceTaxType, setRows]
  );

  const handleSelectItem = useCallback(
    (rowId, itm) => {
      setActiveItemDropdown(null);
      setRows((prev) =>
        prev.map((r) => {
          if (r.id !== rowId) return r;
          const currentGodown = (r.godown || godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
          const availableStock =
            itm.stockInGodown !== undefined
              ? itm.stockInGodown
              : itm.stock !== undefined
              ? itm.stock
              : itemsStorage.getProductStock(itm, currentGodown);

          let qty = parseFloat(r.qty) || 1;
          let freeQty = parseFloat(r.freeQty) || 0;

          const rawPrice = isPurchase
            ? ((itm.purchasePrice && Number(itm.purchasePrice) > 0) ? itm.purchasePrice : (itm.salePrice || itm.salesPrice || itm.price || 0))
            : (itm.salePrice || itm.salesPrice || itm.price || 0);
          const price = parseFloat(rawPrice) || 0;

          const cat = itm.category || itm.itemCategory || r.category || 'General';
          const hsnVal = itm.hsnSac || itm.hsn || r.hsnSac || r.hsn || '';
          const discOnMrpVal = String(itm.discOnMrp ?? itm.discMrpSale ?? itm.discOnMrpSale ?? r.discOnMrp ?? '');
          const countVal = (itm.count !== undefined && itm.count !== null && String(itm.count) !== '0') ? String(itm.count) : (r.count || '');
          const mrpVal = itm.mrp !== undefined && itm.mrp !== null && String(itm.mrp) !== '' ? String(itm.mrp) : (r.mrp || '');
          const isItemService = Boolean(itm.isService || itm.type === 'Service');

          const updated = {
            ...r,
            availableStock: isItemService ? null : availableStock,
            item: itm.name,
            category: cat,
            itemCategory: cat,
            itemCode: itm.code || itm.itemCode || r.itemCode || '',
            hsn: hsnVal,
            hsnSac: hsnVal,
            serialNo: itm.serialNo || '',
            count: countVal,
            unit: itm.unit || r.unit || 'NOS',
            qty: String(qty),
            freeQty: String(freeQty),
            pricePerUnit: (price > 0 || rawPrice === 0 || rawPrice === '0') ? String(price) : (r.pricePerUnit || ''),
            taxPercent: (itm.taxPercent || itm.taxRate) ? `GST@${itm.taxPercent || itm.taxRate}%` : r.taxPercent || 'None',
            batchNo: itm.batchNo || '',
            modelNo: itm.modelNo || '',
            expDate: itm.expDate || '',
            mfgDate: itm.mfgDate || '',
            mrp: mrpVal,
            discOnMrp: discOnMrpVal,
            size: itm.size || '',
            description: itm.description || r.description || '',
            isService: isItemService,
          };

          return calculateRowValues(updated, 'qty', String(qty), priceTaxType);
        })
      );
    },
    [godown, isPurchase, priceTaxType, setRows]
  );

  const handlePriceTaxTypeChange = useCallback(
    (newType) => {
      setPriceTaxType(newType);
      setShowPriceTaxDropdown(false);
      setRows((prev) =>
        prev.map((r) => {
          const updated = { ...r, priceWithoutTax: newType === 'Without Tax' };
          return calculateRowValues(updated, 'pricePerUnit', updated.pricePerUnit || '', newType);
        })
      );
    },
    [setRows]
  );

  // Totals
  const totals = useMemo(() => calculateVoucherTotals(rows), [rows]);

  return {
    rows,
    setRows,
    addRow,
    removeRow,
    handleRowChange,
    handleSelectItem,
    getRowAvailableStock,
    priceTaxType,
    setPriceTaxType,
    handlePriceTaxTypeChange,
    visibleColumns,
    setVisibleColumns,
    showColumnDropdown,
    setShowColumnDropdown,
    columnDropdownRef,
    columnDropdownRect,
    setColumnDropdownRect,
    showPriceTaxDropdown,
    setShowPriceTaxDropdown,
    priceTaxDropdownRef,
    priceTaxDropdownRect,
    setPriceTaxDropdownRect,
    priceTaxBtnRef,
    activeItemDropdown,
    setActiveItemDropdown,
    itemInputRefs,
    isAddItemModalOpen,
    setIsAddItemModalOpen,
    pendingNewItemRowId,
    setPendingNewItemRowId,
    pendingNewItemName,
    setPendingNewItemName,
    availableCategories,
    ...totals,
  };
}

export default useVoucherRows;
