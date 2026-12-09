import {
  Check,
  ChevronDown,
  Plus,
  ScanLine,
  Settings,
  X,
  Zap
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getCatalogItemsForGodown, getLiveCatalogItems, SHARED_CATALOG_ITEMS } from '../../data/catalogItems';
import { COMMON_GST_RATES, useActiveGstRates } from '../../data/taxRates';
import { getAvailableUnits, normalizeUnit } from '../../data/units';
import { calculateRowValues, calculateVoucherTotals, createEmptyRow } from '../../hooks/useVoucherRows';
import itemsStorage from '../../utils/itemsStorage';
import salesStorage from '../../utils/salesStorage';
import settingsStorage from '../../utils/settingsStorage';
import AddItemModalDialog from '../views/items/AddItemModalDialog';
import AppMonthPicker from './AppMonthPicker';
import { ItemSelectPopup } from './MasterSelectPopup';

/**
 * Reusable TransactionGrid Component
 * Supports Sale Invoice, Sale Order, Delivery Challan, Estimate, Proforma, and Purchase Bills
 */
/** Item 11: the item picker lists at most this many matches; typing narrows the list. */
const ITEM_PICKER_LIMIT = 200;

export default function TransactionGrid(props) {
  // If voucherRows is passed, extract properties from it; otherwise use props directly
  const vr = props.voucherRows || {};

  const isPurchase = props.isPurchase || vr.isPurchase || false;
  const isWholesale = props.isWholesale !== undefined ? props.isWholesale : (vr.isWholesale !== undefined ? vr.isWholesale : false);
  const godown = props.godown || vr.godown || 'Main Godown';

  const [gridSettings, setGridSettings] = useState(() => settingsStorage.getSettings());
  useEffect(() => {
    return settingsStorage.subscribe((updated) => setGridSettings((prev) => ({ ...prev, ...updated })));
  }, []);
  const currencySymbol = gridSettings.currency || '₹';
  const activeGstRates = useActiveGstRates();

  // Internal fallbacks for state
  const [internalRows, setInternalRows] = useState(() => [
    createEmptyRow(1, 'Without Tax'),
    createEmptyRow(2, 'Without Tax'),
  ]);
  const rows = props.rows !== undefined ? props.rows : (vr.rows !== undefined ? vr.rows : internalRows);
  const setRows = props.setRows || vr.setRows || setInternalRows;

  const [internalVisibleColumns, setInternalVisibleColumns] = useState({
    itemCategory: true,
    itemCode: false,
    hsnSac: true,
    description: true,
    discOnMrp: false,
    discount: true,
  });
  const columnPrefs = props.visibleColumns || vr.visibleColumns || internalVisibleColumns;
  const setColumnPrefs = props.setVisibleColumns || vr.setVisibleColumns || setInternalVisibleColumns;
  // Firm settings decide whether a column may exist at all (Settings ▸ Taxes ▸ HSN/SAC, Settings ▸ Item ▸
  // Item-wise Discount); the column chooser only shows or hides the columns the firm uses.
  const hsnEnabled = gridSettings.enableHsnSac !== false;
  const lineDiscountEnabled = gridSettings.itemWiseDiscount !== false;
  const visibleColumns = useMemo(
    () => ({
      ...columnPrefs,
      hsnSac: !!columnPrefs.hsnSac && hsnEnabled,
      discount: !!columnPrefs.discount && lineDiscountEnabled,
    }),
    [columnPrefs, hsnEnabled, lineDiscountEnabled]
  );
  const setVisibleColumns = useCallback((next) => setColumnPrefs?.({ ...columnPrefs, ...next }), [columnPrefs, setColumnPrefs]);
  // Settings ▸ Item ▸ Quantity decimal places (0–4) for typed decimal rounding on blur;
  // spinner stepping stays whole (step="1") across all quantity inputs.
  const qtyDecimals = Math.min(4, Math.max(0, parseInt(gridSettings.itemQtyDecimals ?? 2, 10) || 0));

  const [internalShowCol, setInternalShowCol] = useState(false);
  const [internalColRect, setInternalColRect] = useState(null);
  const internalColRef = useRef(null);
  const showColumnDropdown = props.showColumnDropdown !== undefined ? props.showColumnDropdown : (vr.showColumnDropdown !== undefined ? vr.showColumnDropdown : internalShowCol);
  const setShowColumnDropdown = props.setShowColumnDropdown || vr.setShowColumnDropdown || setInternalShowCol;
  const columnDropdownRef = props.columnDropdownRef || vr.columnDropdownRef || internalColRef;
  const columnDropdownRect = props.columnDropdownRect !== undefined ? props.columnDropdownRect : (vr.columnDropdownRect !== undefined ? vr.columnDropdownRect : internalColRect);
  const setColumnDropdownRect = props.setColumnDropdownRect || vr.setColumnDropdownRect || setInternalColRect;

  const [internalShowPriceTax, setInternalShowPriceTax] = useState(false);
  const [internalPriceTaxRect, setInternalPriceTaxRect] = useState(null);
  const internalPriceTaxRef = useRef(null);
  const internalPriceTaxBtnRef = useRef(null);
  const showPriceTaxDropdown = props.showPriceTaxDropdown !== undefined ? props.showPriceTaxDropdown : (vr.showPriceTaxDropdown !== undefined ? vr.showPriceTaxDropdown : internalShowPriceTax);
  const setShowPriceTaxDropdown = props.setShowPriceTaxDropdown || vr.setShowPriceTaxDropdown || setInternalShowPriceTax;
  const priceTaxDropdownRef = props.priceTaxDropdownRef || vr.priceTaxDropdownRef || internalPriceTaxRef;
  const priceTaxDropdownRect = props.priceTaxDropdownRect !== undefined ? props.priceTaxDropdownRect : (vr.priceTaxDropdownRect !== undefined ? vr.priceTaxDropdownRect : internalPriceTaxRect);
  const setPriceTaxDropdownRect = props.setPriceTaxDropdownRect || vr.setPriceTaxDropdownRect || setInternalPriceTaxRect;
  const priceTaxBtnRef = props.priceTaxBtnRef || vr.priceTaxBtnRef || internalPriceTaxBtnRef;

  const [internalPriceTaxType, setInternalPriceTaxType] = useState('Without Tax');
  const priceTaxType = props.priceTaxType || vr.priceTaxType || internalPriceTaxType;
  const defaultHandlePriceTaxTypeChange = useCallback(
    (newType) => {
      setInternalPriceTaxType(newType);
      setShowPriceTaxDropdown(false);
      setRows((prev) =>
        prev.map((r) => {
          const updated = { ...r, priceWithoutTax: newType === 'Without Tax' };
          return calculateRowValues(updated, 'pricePerUnit', updated.pricePerUnit || '', newType);
        })
      );
    },
    [setShowPriceTaxDropdown, setRows]
  );
  const handlePriceTaxTypeChange = props.handlePriceTaxTypeChange || vr.handlePriceTaxTypeChange || defaultHandlePriceTaxTypeChange;

  const [internalCategories] = useState(() =>
    itemsStorage.getCategories().filter((c) => c.id !== 'not_in_any')
  );
  const availableCategories = props.availableCategories || vr.availableCategories || internalCategories;

  const internalItemInputRefs = useRef({});
  const itemInputRefs = props.itemInputRefs || vr.itemInputRefs || internalItemInputRefs;

  const [internalActiveItemDropdown, setInternalActiveItemDropdown] = useState(null);
  const activeItemDropdown = props.activeItemDropdown !== undefined ? props.activeItemDropdown : (vr.activeItemDropdown !== undefined ? vr.activeItemDropdown : internalActiveItemDropdown);
  const setActiveItemDropdown = props.setActiveItemDropdown || vr.setActiveItemDropdown || setInternalActiveItemDropdown;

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

  const combinedCatalogItems = useMemo(() => {
    const liveItems = (typeof getLiveCatalogItems === 'function' ? getLiveCatalogItems() : (itemsStorage.getLiveCatalogItems?.() || []));
    const seenNames = new Set(liveItems.map((p) => (p.name || '').trim().toLowerCase()));
    const seenCodes = new Set(liveItems.map((p) => (p.code || p.itemCode || '').trim().toLowerCase()).filter(Boolean));

    const extraFromProps = (props.combinedCatalogItems || []).filter((itm) => {
      const n = (itm.name || '').trim().toLowerCase();
      const c = (itm.code || itm.itemCode || '').trim().toLowerCase();
      return (!n || !seenNames.has(n)) && (!c || !seenCodes.has(c));
    });

    extraFromProps.forEach((itm) => {
      const n = (itm.name || '').trim().toLowerCase();
      const c = (itm.code || itm.itemCode || '').trim().toLowerCase();
      if (n) seenNames.add(n);
      if (c) seenCodes.add(c);
    });

    const sharedList = Array.isArray(SHARED_CATALOG_ITEMS)
      ? SHARED_CATALOG_ITEMS
      : Array.from(SHARED_CATALOG_ITEMS || []);
    const extraShared = sharedList.filter((itm) => {
      const n = (itm.name || '').trim().toLowerCase();
      const c = (itm.code || itm.itemCode || '').trim().toLowerCase();
      return (!n || !seenNames.has(n)) && (!c || !seenCodes.has(c));
    });

    return [...liveItems, ...extraFromProps, ...extraShared];
  }, [props.combinedCatalogItems, catalogVersion]);

  const getLast5SalePrices = useCallback((itemName) => {
    if (!itemName) return [];
    const invoices = salesStorage.getSaleInvoices ? salesStorage.getSaleInvoices() : [];
    const prices = [];
    for (const inv of invoices) {
      if (Array.isArray(inv.rows)) {
        for (const r of inv.rows) {
          if (r.item && r.item.toLowerCase() === itemName.toLowerCase()) {
            const p = Number(r.pricePerUnit || r.price || 0);
            if (p > 0 && !prices.includes(p)) {
              prices.push(p);
              if (prices.length >= 5) return prices;
            }
          }
        }
      }
    }
    if (prices.length === 0) {
      const itm = combinedCatalogItems.find((i) => i.name?.toLowerCase() === itemName.toLowerCase());
      if (itm && (itm.salePrice || itm.price)) {
        const base = Number(itm.salePrice || itm.price);
        if (base > 0) prices.push(base);
      }
    }
    return prices;
  }, [combinedCatalogItems]);

  const getLast5PurchasePrices = useCallback((itemName) => {
    if (!itemName) return [];
    const purchases = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
    const prices = [];
    for (const bill of purchases) {
      if (Array.isArray(bill.rows)) {
        for (const r of bill.rows) {
          if (r.item && r.item.toLowerCase() === itemName.toLowerCase()) {
            const p = Number(r.pricePerUnit || r.price || 0);
            if (p > 0 && !prices.includes(p)) {
              prices.push(p);
              if (prices.length >= 5) return prices;
            }
          }
        }
      }
    }
    if (prices.length === 0) {
      const itm = combinedCatalogItems.find((i) => i.name?.toLowerCase() === itemName.toLowerCase());
      if (itm && itm.purchasePrice) {
        const base = Number(itm.purchasePrice);
        if (base > 0) prices.push(base);
      }
    }
    return prices;
  }, [combinedCatalogItems]);

  const defaultHandleRowChange = useCallback(
    (rowId, field, value, customUpdatedRow = null) => {
      setRows((prev) =>
        prev.map((r) => {
          if (String(r.id) !== String(rowId)) return r;
          let target = customUpdatedRow || r;

          if (field === 'category') target = { ...target, itemCategory: value, category: value };
          if (field === 'itemCategory') target = { ...target, itemCategory: value, category: value };
          if (field === 'hsn') target = { ...target, hsnSac: value, hsn: value };
          if (field === 'hsnSac') target = { ...target, hsnSac: value, hsn: value };

          if (field === 'itemCode' && value && value.trim()) {
            const cleanCode = value.trim().toLowerCase();
            const matched = combinedCatalogItems.find(
              (itm) => (itm.code || itm.itemCode || '').trim().toLowerCase() === cleanCode
            );
            if (matched) {
              const currentGodown = (target.godown || godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
              const avail = matched.stockInGodown !== undefined ? matched.stockInGodown : (matched.stock !== undefined ? matched.stock : null);
              const wsNum = parseFloat(matched.wholesalePrice);
              const hasWs = !isNaN(wsNum) && wsNum > 0;
              const effectiveSalePrice = isWholesale ? (hasWs ? wsNum : (matched.salePrice ?? matched.salesPrice ?? 0)) : (matched.salePrice ?? matched.salesPrice ?? 0);
              const price = isPurchase ? (matched.purchasePrice ?? matched.salePrice ?? 0) : effectiveSalePrice;
              const cat = matched.category || matched.itemCategory || target.itemCategory || target.category || 'General';
              const hsnVal = matched.hsnSac || matched.hsn || target.hsnSac || target.hsn || '';
              const discOnMrpVal = String(matched.discOnMrp ?? matched.discMrpSale ?? matched.discOnMrpSale ?? target.discOnMrp ?? '');
              const countVal = (matched.count !== undefined && matched.count !== null && String(matched.count) !== '0') ? String(matched.count) : (target.count || '');
              const mrpVal = matched.mrp !== undefined && matched.mrp !== null && String(matched.mrp) !== '' ? String(matched.mrp) : (target.mrp || '');

              target = {
                ...target,
                item: matched.name || target.item || '',
                availableStock: avail,
                category: cat,
                itemCategory: cat,
                description: matched.description || target.description || matched.name || '',
                hsn: hsnVal,
                hsnSac: hsnVal,
                serialNo: matched.serialNo || '',
                unit: normalizeUnit(matched.unit || matched.unitName || target.unit || 'NOS'),
                pricePerUnit: String(price),
                purchasePrice: matched.purchasePrice !== undefined && matched.purchasePrice !== null ? matched.purchasePrice : (target.purchasePrice || ''),
                taxPercent: matched.taxPercent ? `GST@${matched.taxPercent}%` : (target.taxPercent || 'Select'),
                count: countVal,
                batchNo: matched.batchNo || '',
                modelNo: matched.modelNo || '',
                expDate: matched.expDate || '',
                mfgDate: matched.mfgDate || '',
                mrp: mrpVal,
                discOnMrp: discOnMrpVal,
                size: matched.size || '',
              };
            }
          }
          return calculateRowValues(target, field, value, priceTaxType);
        })
      );
    },
    [combinedCatalogItems, godown, isPurchase, priceTaxType, setRows, isWholesale]
  );
  const handleRowChange = props.handleRowChange || vr.handleRowChange || defaultHandleRowChange;

  const getLiveRowStock = useCallback(
    (row, rowIndex = -1) => {
      if (!row || (!row.item && !row.itemCode)) {
        return {
          baseStock: null,
          availableBeforeRow: null,
          currentRowQty: 0,
          remainingStock: null,
          totalGridQty: 0,
        };
      }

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
      }
      if (baseStock === null && props.getRowAvailableStock) {
        const pVal = props.getRowAvailableStock(row);
        if (pVal !== null && pVal !== undefined && !isNaN(pVal)) baseStock = Number(pVal);
      }
      if (baseStock === null && vr.getRowAvailableStock) {
        const vVal = vr.getRowAvailableStock(row);
        if (vVal !== null && vVal !== undefined && !isNaN(vVal)) baseStock = Number(vVal);
      }
      if (baseStock === null && row.availableStock !== undefined && row.availableStock !== null && !isNaN(row.availableStock)) {
        baseStock = Number(row.availableStock);
      }

      if (baseStock === null) {
        return {
          baseStock: null,
          availableBeforeRow: null,
          currentRowQty: 0,
          remainingStock: null,
          totalGridQty: 0,
        };
      }

      const currentRowQty = (parseFloat(row.qty) || 0) + (parseFloat(row.freeQty) || 0);
      let priorQty = 0;
      let totalGridQty = 0;
      let foundCurrent = false;

      rows.forEach((r, idx) => {
        if (!r || (!r.item && !r.itemCode)) return;
        const rName = (r.item || '').trim().toLowerCase();
        const rCode = (r.itemCode || '').trim().toLowerCase();
        const isSame =
          (rowItemCode && rCode === rowItemCode) ||
          (rowItemName && rName === rowItemName) ||
          (rowItemName && rName && (rName.startsWith(rowItemName) || rowItemName.startsWith(rName)));

        if (isSame) {
          const q = (parseFloat(r.qty) || 0) + (parseFloat(r.freeQty) || 0);
          totalGridQty += q;
          const isThisRow = (rowIndex >= 0 && idx === rowIndex) ||
            (row.id !== undefined && row.id !== null && String(r.id) === String(row.id));
          if (isThisRow) {
            foundCurrent = true;
          } else if (!foundCurrent) {
            priorQty += q;
          }
        }
      });

      const sign = isPurchase ? +1 : -1;
      const availableBeforeRow = baseStock + (sign * priorQty);
      const remainingStock = availableBeforeRow + (sign * currentRowQty);

      return {
        baseStock,
        availableBeforeRow,
        currentRowQty,
        remainingStock,
        totalGridQty,
      };
    },
    [rows, godown, isPurchase, catalogVersion, props.getRowAvailableStock, vr.getRowAvailableStock]
  );

  const defaultGetRowAvailableStock = useCallback(
    (row) => {
      const info = getLiveRowStock(row);
      if (info.baseStock !== null) {
        return info.remainingStock;
      }
      return null;
    },
    [getLiveRowStock]
  );
  const getRowAvailableStock = defaultGetRowAvailableStock;

  const defaultAddRow = useCallback(() => {
    setRows((prev) => [...prev, createEmptyRow(Date.now(), priceTaxType)]);
  }, [priceTaxType, setRows]);
  const addRow = props.addRow || vr.addRow || defaultAddRow;

  const defaultRemoveRow = useCallback(
    (rowId) => {
      setRows((prev) => (prev.length > 1 ? prev.filter((r) => String(r.id) !== String(rowId)) : prev));
    },
    [setRows]
  );
  const removeRow = props.removeRow || vr.removeRow || defaultRemoveRow;

  // Internal totals if not passed
  const calculatedTotals = useMemo(() => calculateVoucherTotals(rows), [rows]);
  const totalCountSum = props.totalCountSum !== undefined ? props.totalCountSum : (vr.totalCountSum !== undefined ? vr.totalCountSum : calculatedTotals.totalCountSum);
  const totalQtySum = props.totalQtySum !== undefined ? props.totalQtySum : (vr.totalQtySum !== undefined ? vr.totalQtySum : calculatedTotals.totalQtySum);
  const totalFreeQtySum = props.totalFreeQtySum !== undefined ? props.totalFreeQtySum : (vr.totalFreeQtySum !== undefined ? vr.totalFreeQtySum : calculatedTotals.totalFreeQtySum);
  const totalDiscountSum = props.totalDiscountSum !== undefined ? props.totalDiscountSum : (vr.totalDiscountSum !== undefined ? vr.totalDiscountSum : calculatedTotals.totalDiscountSum);
  const totalTaxSum = props.totalTaxSum !== undefined ? props.totalTaxSum : (vr.totalTaxSum !== undefined ? vr.totalTaxSum : calculatedTotals.totalTaxSum);
  const subtotalSum = props.subtotalSum !== undefined ? props.subtotalSum : (vr.subtotalSum !== undefined ? vr.subtotalSum : calculatedTotals.subtotalSum);

  const [internalIsAddItemOpen, setInternalIsAddItemOpen] = useState(false);
  const [internalPendingRowId, setInternalPendingRowId] = useState(null);
  const [internalPendingName, setInternalPendingName] = useState('');
  const isAddItemModalOpen = props.isAddItemModalOpen !== undefined ? props.isAddItemModalOpen : (vr.isAddItemModalOpen !== undefined ? vr.isAddItemModalOpen : internalIsAddItemOpen);
  const setIsAddItemModalOpen = props.setIsAddItemModalOpen || vr.setIsAddItemModalOpen || setInternalIsAddItemOpen;
  const pendingNewItemRowId = props.pendingNewItemRowId !== undefined ? props.pendingNewItemRowId : (vr.pendingNewItemRowId !== undefined ? vr.pendingNewItemRowId : internalPendingRowId);
  const setPendingNewItemRowId = props.setPendingNewItemRowId || vr.setPendingNewItemRowId || setInternalPendingRowId;
  const pendingNewItemName = props.pendingNewItemName !== undefined ? props.pendingNewItemName : (vr.pendingNewItemName !== undefined ? vr.pendingNewItemName : internalPendingName);
  const setPendingNewItemName = props.setPendingNewItemName || vr.setPendingNewItemName || setInternalPendingName;

  const defaultHandleSelectItem = useCallback(
    (rowId, itm) => {
      setActiveItemDropdown(null);
      setRows((prev) => {
        const updatedList = prev.map((r) => {
          if (String(r.id) !== String(rowId)) return r;
          const currentGodown = (r.godown || godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
          const avail = itm.stockInGodown !== undefined ? itm.stockInGodown : (itm.stock !== undefined ? itm.stock : null);
          let q = parseFloat(r.qty) || 1;
          let fq = parseFloat(r.freeQty) || 0;
          const unit = normalizeUnit(itm.unit || itm.unitName || r.unit || 'NOS');
          const wsNum = parseFloat(itm.wholesalePrice);
          const hasWs = !isNaN(wsNum) && wsNum > 0;
          const effectiveSalePrice = isWholesale ? (hasWs ? wsNum : (itm.salePrice ?? itm.salesPrice ?? itm.price ?? 0)) : (itm.salePrice ?? itm.salesPrice ?? itm.price ?? 0);
          const price = isPurchase
            ? ((itm.purchasePrice && Number(itm.purchasePrice) > 0) ? itm.purchasePrice : (itm.salePrice || itm.salesPrice || itm.price || 0))
            : effectiveSalePrice;
          const cat = itm.category || itm.itemCategory || r.itemCategory || r.category || 'General';
          const hsnVal = itm.hsnSac || itm.sac || itm.hsn || r.hsnSac || r.hsn || '';
          const discOnMrpVal = String(itm.discOnMrp ?? itm.discMrpSale ?? itm.discOnMrpSale ?? r.discOnMrp ?? '');
          const countVal = (itm.count !== undefined && itm.count !== null && String(itm.count) !== '0') ? String(itm.count) : (r.count || '');
          const mrpVal = itm.mrp !== undefined && itm.mrp !== null && String(itm.mrp) !== '' ? String(itm.mrp) : (r.mrp || '');
          const isItemService = Boolean(itm.isService || itm.type === 'Service');

          const updated = {
            ...r,
            availableStock: isItemService ? null : avail,
            itemId: itm.id || r.itemId || null,
            productId: itm.id || r.productId || null,
            item: itm.name || r.item || '',
            category: cat,
            itemCategory: cat,
            itemCode: itm.code || itm.itemCode || r.itemCode || '',
            description: itm.description || r.description || itm.name || '',
            hsn: hsnVal,
            hsnSac: hsnVal,
            serialNo: itm.serialNo || '',
            unit,
            pricePerUnit: String(price),
            purchasePrice: itm.purchasePrice !== undefined && itm.purchasePrice !== null ? itm.purchasePrice : (r.purchasePrice || ''),
            taxPercent: itm.taxPercent ? `GST@${itm.taxPercent}%` : (r.taxPercent || 'Select'),
            qty: String(q),
            isService: isItemService,
            freeQty: String(fq),
            count: countVal,
            batchNo: itm.batchNo || '',
            modelNo: itm.modelNo || '',
            expDate: itm.expDate || '',
            mfgDate: itm.mfgDate || '',
            mrp: mrpVal,
            discOnMrp: discOnMrpVal,
            size: itm.size || '',
          };
          return calculateRowValues(updated, 'qty', String(q), priceTaxType);
        });

        // Auto append new empty row if this is the last row or next row has item (same as Sales)
        const currentIndex = updatedList.findIndex((r) => String(r.id) === String(rowId));
        const isLastRow = currentIndex === updatedList.length - 1;
        const nextRow = !isLastRow ? updatedList[currentIndex + 1] : null;

        if (isLastRow || (nextRow && nextRow.item && nextRow.item.trim() !== '')) {
          const nextId = Math.max(...updatedList.map((r) => Number(r.id) || 0), 0) + 1;
          updatedList.push(createEmptyRow(nextId, priceTaxType));
        }

        return updatedList;
      });
    },
    [godown, isPurchase, priceTaxType, setActiveItemDropdown, setRows, isWholesale]
  );
  const handleSelectItem = props.handleSelectItem || vr.handleSelectItem || defaultHandleSelectItem;

  // Double-click on an item name opens the product search popup for that row.
  const [itemPopupRowId, setItemPopupRowId] = useState(null);
  const openItemPopup = useCallback((rowId) => {
    setActiveItemDropdown?.(null);
    setItemPopupRowId(rowId);
  }, [setActiveItemDropdown]);

  // Auto-close item dropdown on scroll or outside click
  useEffect(() => {
    if (!activeItemDropdown) return;
    const handleScrollOrResize = () => {
      const inputEl = itemInputRefs.current?.[activeItemDropdown.rowId];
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
      const activeInput = itemInputRefs.current?.[activeItemDropdown.rowId];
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
  }, [activeItemDropdown, itemInputRefs, setActiveItemDropdown]);

  // Auto-close column customization dropdown on outside click
  useEffect(() => {
    if (!showColumnDropdown) return;
    const handleOutsideClick = (e) => {
      if (columnDropdownRef.current && !columnDropdownRef.current.contains(e.target)) {
        setShowColumnDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showColumnDropdown, columnDropdownRef, setShowColumnDropdown]);

  // Auto-close priceTaxDropdown on outside click
  useEffect(() => {
    if (!showPriceTaxDropdown) return;
    const handleOutsideClick = (e) => {
      if (
        priceTaxDropdownRef.current &&
        !priceTaxDropdownRef.current.contains(e.target) &&
        priceTaxBtnRef.current &&
        !priceTaxBtnRef.current.contains(e.target)
      ) {
        setShowPriceTaxDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showPriceTaxDropdown, priceTaxDropdownRef, priceTaxBtnRef, setShowPriceTaxDropdown]);

  return (
    <>
      {/* ITEMS TABLE */}
      <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto shadow-xs">
        <table className="w-full text-left text-[11px] border-collapse min-w-[1400px]">
          <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider">
            <tr>
              <th className="py-2.5 px-2 w-8 text-center border-r border-slate-200">
                <ScanLine className="w-4 h-4 text-emerald-600 mx-auto" />
              </th>
              {visibleColumns.itemCategory && (
                <th className="py-2.5 px-2 border-r border-slate-200 min-w-[90px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>CATEGORY</span>
                    <button
                      type="button"
                      onClick={() => setVisibleColumns({ ...visibleColumns, itemCategory: false })}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Hide Category column"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </th>
              )}
              <th className="py-2.5 px-3 min-w-[150px] border-r border-slate-200">
                ITEM
              </th>
              {visibleColumns.itemCode && (
                <th className="py-2.5 px-2 border-r border-slate-200 min-w-[80px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>ITEM CODE</span>
                    <button
                      type="button"
                      onClick={() => setVisibleColumns({ ...visibleColumns, itemCode: false })}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Hide Item Code column"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </th>
              )}
              {visibleColumns.hsnSac && (
                <th className="py-2.5 px-2 border-r border-slate-200 min-w-[80px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>HSN CODE</span>
                    <button
                      type="button"
                      onClick={() => setVisibleColumns({ ...visibleColumns, hsnSac: false })}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Hide HSN Code column"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </th>
              )}
              {gridSettings.serialNoImei !== false && (
                <th className="py-2.5 px-2 border-r border-slate-200 min-w-[95px]">
                  {(gridSettings.serialLabel || 'SERIAL NO.').toUpperCase()}
                </th>
              )}
              {visibleColumns.description && (
                <th className="py-2.5 px-2 border-r border-slate-200 min-w-[130px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>DESCRIPTION</span>
                    <button
                      type="button"
                      onClick={() => setVisibleColumns({ ...visibleColumns, description: false })}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Hide Description column"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </th>
              )}
              {gridSettings.countText && (
                <th className="py-2.5 px-2 border-r border-slate-200 text-center min-w-[65px]">
                  {(gridSettings.countCustomText || 'COUNT').toUpperCase()}
                </th>
              )}
              {gridSettings.batchNo !== false && (
                <th className="py-2.5 px-2 border-r border-slate-200 min-w-[95px]">
                  {(gridSettings.batchLabel || 'BATCH NO.').toUpperCase()}
                </th>
              )}
              <th className="py-2.5 px-2 border-r border-slate-200 min-w-[95px]">
                MODEL NO.
              </th>
              {gridSettings.expDate !== false && (
                <th className="py-2.5 px-2 border-r border-slate-200 min-w-[105px] w-[110px] text-center">
                  {(gridSettings.expLabel || 'EXP. DATE').toUpperCase()}
                </th>
              )}
              {gridSettings.mfgDate !== false && (
                <th className="py-2.5 px-2 border-r border-slate-200 min-w-[105px] w-[110px] text-center">
                  {(gridSettings.mfgLabel || 'MFG. DATE').toUpperCase()}
                </th>
              )}
              {gridSettings.mrpPrice !== false && (
                <th className="py-2.5 px-2 border-r border-slate-200 min-w-[75px] text-right">
                  {(gridSettings.mrpLabel || 'MRP').toUpperCase()}
                </th>
              )}
              {visibleColumns.discOnMrp && (
                <th className="py-2.5 px-2 border-r border-slate-200 min-w-[95px]">
                  <div className="flex items-center justify-between gap-1">
                    <span>DISC. ON MRP (%)</span>
                    <button
                      type="button"
                      onClick={() => setVisibleColumns({ ...visibleColumns, discOnMrp: false })}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Hide Disc. on MRP column" >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </th>
              )}
              <th className="py-2.5 px-2 border-r border-slate-200 min-w-[75px]">SIZE</th>
              <th className="py-2.5 px-2 w-16 border-r border-slate-200 text-center">
                QTY
              </th>
              {gridSettings.freeItemQuantity && (
                <th className="py-2.5 px-2 w-16 border-r border-slate-200 text-center">
                  FREE QTY
                </th>
              )}
              <th className="py-2.5 px-2 border-r border-slate-200 min-w-[100px] text-center">UNIT</th>
              <th className="py-2.5 px-2 border-r border-slate-200">
                <div className="flex flex-col items-center">
                  <span>PRICE/UNIT</span>
                  <button
                    ref={priceTaxBtnRef}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      setPriceTaxDropdownRect?.(rect);
                      setShowPriceTaxDropdown?.((prev) => !prev);
                    }}
                    className="text-[9px] text-slate-500 hover:text-blue-600 font-semibold uppercase flex items-center gap-0.5 cursor-pointer hover:bg-slate-100 px-1 py-0.5 rounded transition"
                  >
                    <span>{priceTaxType}</span>
                    <ChevronDown className="w-2.5 h-2.5 text-slate-500" />
                  </button>
                </div>
              </th>
              {visibleColumns.discount && (
                <th className="py-2.5 px-2 border-r border-slate-200 text-center min-w-[110px]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="flex-1 text-center">DISCOUNT</span>
                    <button
                      type="button"
                      onClick={() => setVisibleColumns({ ...visibleColumns, discount: false })}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Hide Discount column"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="flex items-center justify-around border-t border-slate-200 pt-0.5 mt-0.5 text-[9px] text-slate-500 font-semibold">
                    <span>%</span>
                    <span>AMOUNT</span>
                  </div>
                </th>
              )}
              {gridSettings.itemWiseTax !== false && (
                <th className="py-2.5 px-2 border-r border-slate-200 text-center min-w-[110px]">
                  <div className="text-center">TAX</div>
                  <div className="flex items-center justify-around border-t border-slate-200 pt-0.5 mt-0.5 text-[9px] text-slate-500 font-semibold">
                    <span>%</span>
                    <span>AMOUNT</span>
                  </div>
                </th>
              )}
              <th className="py-2.5 px-3 border-r border-slate-200 text-right">
                AMOUNT
              </th>
              <th className="py-2.5 px-2 w-9 text-center relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setColumnDropdownRect?.(rect);
                    setShowColumnDropdown?.((prev) => !prev);
                  }}
                  className="text-slate-400 hover:text-blue-600 p-1 rounded hover:bg-slate-100 transition cursor-pointer"
                  title="Customize Columns"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, idx) => (
              <tr key={`${row.id != null ? row.id : 'grid-row'}-${idx}`} className="hover:bg-slate-50/60 transition group">
                <td className="py-1 px-2 text-center text-slate-400 font-bold border-r border-slate-100">
                  {idx + 1}
                </td>
                {visibleColumns.itemCategory && (
                  <td className="py-1 px-1 border-r border-slate-100">
                    <select
                      value={row.itemCategory || row.category || 'ALL'}
                      onChange={(e) => {
                        handleRowChange?.(row.id, 'itemCategory', e.target.value);
                        handleRowChange?.(row.id, 'category', e.target.value);
                      }}
                      className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                    >
                      <option value="ALL">ALL</option>
                      {availableCategories.map((c) => (
                        <option key={c.id || c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </td>
                )}
                <td className="py-1 px-2 border-r border-slate-100 relative">
                  <div className="flex items-center justify-between gap-1.5">
                    <input
                      ref={(el) => {
                        if (itemInputRefs?.current) {
                          itemInputRefs.current[row.id] = el;
                        }
                      }}
                      type="text"
                      value={row.item || ''}
                      placeholder="Enter item name..."
                      onChange={(e) => handleRowChange?.(row.id, 'item', e.target.value)}
                      onFocus={(e) => {
                        try { e.target.select(); } catch (_) {}
                        const rect = e.target.getBoundingClientRect();
                        setActiveItemDropdown?.({ rowId: row.id, rect });
                      }}
                      onDoubleClick={() => openItemPopup(row.id)}
                      title="Double-click to search products"
                      aria-label={`Item for row ${idx + 1}`}
                      className="w-full bg-transparent px-1.5 py-1 text-slate-800 font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                    />
                  </div>
                </td>
                {visibleColumns.itemCode && (
                  <td className="py-1 px-1 border-r border-slate-100">
                    <input
                      type="text"
                      value={row.itemCode || ''}
                      placeholder="Code"
                      onChange={(e) => handleRowChange?.(row.id, 'itemCode', e.target.value)}
                      className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                    />
                  </td>
                )}
                {visibleColumns.hsnSac && (
                  <td className="py-1 px-1 border-r border-slate-100">
                    <input
                      type="text"
                      value={row.hsnSac || row.hsn || ''}
                      placeholder="HSN"
                      onChange={(e) => {
                        handleRowChange?.(row.id, 'hsnSac', e.target.value);
                        handleRowChange?.(row.id, 'hsn', e.target.value);
                      }}
                      className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                    />
                  </td>
                )}
                {gridSettings.serialNoImei !== false && (
                  <td className="py-1 px-1 border-r border-slate-100 min-w-[95px]">
                    <input
                      type="text"
                      value={row.serialNo || ''}
                      placeholder={gridSettings.serialLabel || 'S/N'}
                      onChange={(e) => handleRowChange?.(row.id, 'serialNo', e.target.value)}
                      className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                    />
                  </td>
                )}
                {visibleColumns.description && (
                  <td className="py-1 px-1 border-r border-slate-100 min-w-[130px]">
                    <input
                      type="text"
                      value={row.description || ''}
                      placeholder="Description"
                      onChange={(e) => handleRowChange?.(row.id, 'description', e.target.value)}
                      className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                    />
                  </td>
                )}
                {gridSettings.countText && (
                  <td className="py-1 px-1 border-r border-slate-100 text-center min-w-[65px]">
                    {(() => {
                      const c = parseFloat(row.count);
                      const q = parseFloat(row.qty);
                      const hasCount = !isNaN(c) && c > 0;
                      const hasQty = !isNaN(q) && q > 0;
                      const totalPieces = hasCount && hasQty ? (c * q) : (hasQty ? q : 0);
                      return (
                        <div className="flex flex-col items-center justify-center">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={row.count !== undefined && row.count !== null ? String(row.count) : ''}
                            placeholder={gridSettings.countCustomText || 'Count'}
                            onChange={(e) => handleRowChange?.(row.id, 'count', e.target.value)}
                            className="w-full text-center bg-transparent px-1 py-0.5 text-slate-700 font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                            title={`${gridSettings.countCustomText || 'Count'} (pieces per box/pack)`}
                          />
                        </div>
                      );  
                    })()}
                  </td>
                )}
                {gridSettings.batchNo !== false && (
                  <td className="py-1 px-1 border-r border-slate-100 min-w-[95px]">
                    <input
                      type="text"
                      value={row.batchNo || ''}
                      placeholder={gridSettings.batchLabel || 'Batch'}
                      onChange={(e) => handleRowChange?.(row.id, 'batchNo', e.target.value)}
                      className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                    />
                  </td>
                )}
                <td className="py-1 px-1 border-r border-slate-100 min-w-[95px]">
                  <input
                    type="text"
                    value={row.modelNo || ''}
                    placeholder="Model"
                    onChange={(e) => handleRowChange?.(row.id, 'modelNo', e.target.value)}
                    className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                  />
                </td>
                {gridSettings.expDate !== false && (
                  <td className="py-1 px-1 border-r border-slate-100 min-w-[105px] w-[110px]">
                    <AppMonthPicker
                      value={row.expDate || ''}
                      placeholder="MM/YYYY"
                      onChange={(val) => handleRowChange?.(row.id, 'expDate', val)}
                      className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200 text-xs text-center font-normal"
                    />
                  </td>
                )}
                {gridSettings.mfgDate !== false && (
                  <td className="py-1 px-1 border-r border-slate-100 min-w-[105px] w-[110px]">
                    <AppMonthPicker
                      value={row.mfgDate || ''}
                      placeholder="MM/YYYY"
                      onChange={(val) => handleRowChange?.(row.id, 'mfgDate', val)}
                      className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200 text-xs text-center font-normal"
                    />
                  </td>
                )}
                {gridSettings.mrpPrice !== false && (
                  <td className="py-1 px-1 border-r border-slate-100 min-w-[75px]">
                    <input
                      type="number"
                      value={row.mrp || ''}
                      placeholder="0.00"
                      onChange={(e) => handleRowChange?.(row.id, 'mrp', e.target.value)}
                      className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                    />
                  </td>
                )}
                {visibleColumns.discOnMrp && (
                  <td className="py-1 px-1 border-r border-slate-100 min-w-[95px]">
                    <input
                      type="number"
                      value={row.discOnMrp || ''}
                      placeholder="0%"
                      onChange={(e) => handleRowChange?.(row.id, 'discOnMrp', e.target.value)}
                      className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                    />
                  </td>
                )}
                <td className="py-1 px-1 border-r border-slate-100 min-w-[75px]">
                  <input
                    type="text"
                    value={row.size || ''}
                    placeholder="Size"
                    onChange={(e) => handleRowChange?.(row.id, 'size', e.target.value)}
                    className="w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                  />
                </td>
                <td className="py-1 px-1 border-r border-slate-100 text-center">
                  <input
                    type="number"
                    value={row.qty || ''}
                    placeholder="1"
                    min="0"
                    step="1"
                    onChange={(e) => handleRowChange?.(row.id, 'qty', e.target.value)}
                    onBlur={(e) => {
                      // Round to the firm's quantity precision once the user leaves the cell.
                      const n = Number(e.target.value);
                      if (e.target.value !== '' && Number.isFinite(n)) {
                        const rounded = String(Number(n.toFixed(qtyDecimals)));
                        if (rounded !== String(e.target.value)) handleRowChange?.(row.id, 'qty', rounded);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (gridSettings.quickEntry && e.key === 'Enter' && idx === rows.length - 1) {
                        addRow();
                      }
                    }}
                    className="w-full text-center bg-transparent px-1 py-1 text-slate-800 font-bold outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                  />
                </td>
                {gridSettings.freeItemQuantity && (
                  <td className="py-1 px-1 border-r border-slate-100 text-center">
                    <input
                      type="number"
                      value={row.freeQty || ''}
                      placeholder="0"
                      min="0"
                      step="1"
                      onChange={(e) => handleRowChange?.(row.id, 'freeQty', e.target.value)}
                      onKeyDown={(e) => {
                        if (gridSettings.quickEntry && e.key === 'Enter' && idx === rows.length - 1) {
                          addRow();
                        }
                      }}
                      className="w-full text-center bg-transparent px-1 py-1 text-slate-600 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                    />
                  </td>
                )}
                <td className="py-1 px-1 border-r border-slate-100 text-center">
                  <select
                    value={normalizeUnit(row.unit || 'NOS')}
                    onChange={(e) => handleRowChange?.(row.id, 'unit', e.target.value)}
                    className="w-full bg-transparent text-center px-1 py-1 text-slate-700 font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                  >
                    {getAvailableUnits().map((u) => {
                      const val = typeof u === 'string' ? u : u.value || u.shortName || 'NOS';
                      const label = typeof u === 'string' ? u : u.shortName || u.label || u.value;
                      return (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </td>
                <td className="py-1 px-1 border-r border-slate-100 text-right">
                  <input
                    type="number"
                    value={row.pricePerUnit || ''}
                    placeholder="0.00"
                    onChange={(e) => handleRowChange?.(row.id, 'pricePerUnit', e.target.value)}
                    onKeyDown={(e) => {
                      if (gridSettings.quickEntry && e.key === 'Enter' && idx === rows.length - 1) {
                        addRow();
                      }
                    }}
                    className="w-full text-right bg-transparent px-1 py-1 text-slate-800 font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                  />
                  {/* Settings ▸ Transaction ▸ Items Table: "Show last 5 Sale/Purchase Price of Items" */}
                  {gridSettings.showLast5SalePrice && row.item && (
                    <div className="flex flex-wrap items-center justify-end gap-1 mt-0.5">
                      <span className="text-[9px] text-slate-400 font-medium">Last 5 Sale:</span>
                      {getLast5SalePrices(row.item).map((p, pIdx) => (
                        <button
                          key={`${p}-${pIdx}`}
                          type="button"
                          onClick={() => handleRowChange?.(row.id, 'pricePerUnit', String(p))}
                          className="px-1 py-0.2 text-[9px] font-bold bg-sky-50 text-sky-700 hover:bg-sky-100 rounded border border-sky-200 cursor-pointer transition"
                          title="Apply this sale price"
                        >
                          ₹{p}
                        </button>
                      ))}
                    </div>
                  )}
                  {gridSettings.showLast5PurchasePrice && row.item && (
                    <div className="flex flex-wrap items-center justify-end gap-1 mt-0.5">
                      <span className="text-[9px] text-slate-400 font-medium">Last 5 Pur:</span>
                      {getLast5PurchasePrices(row.item).map((p, pIdx) => (
                        <button
                          key={`${p}-${pIdx}`}
                          type="button"
                          onClick={() => handleRowChange?.(row.id, 'pricePerUnit', String(p))}
                          className="px-1 py-0.2 text-[9px] font-bold bg-amber-50 text-amber-700 hover:bg-amber-100 rounded border border-amber-200 cursor-pointer transition"
                          title="Apply this purchase price"
                        >
                          ₹{p}
                        </button>
                      ))}
                    </div>
                  )}
                </td>
                {visibleColumns.discount && (
                  <td className="py-1 px-1 border-r border-slate-100">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        value={row.discountPercent || ''}
                        placeholder="%"
                        onChange={(e) => handleRowChange?.(row.id, 'discountPercent', e.target.value)}
                        className="w-1/2 text-center bg-transparent px-0.5 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                      />
                      <span className="text-slate-300">/</span>
                      <input
                        type="number"
                        value={row.discountAmount || ''}
                        placeholder="₹"
                        onChange={(e) => handleRowChange?.(row.id, 'discountAmount', e.target.value)}
                        onKeyDown={(e) => {
                          if (gridSettings.quickEntry && e.key === 'Enter' && idx === rows.length - 1) {
                            addRow();
                          }
                        }}
                        className="w-1/2 text-right bg-transparent px-0.5 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                      />
                    </div>
                  </td>
                )}
                {gridSettings.itemWiseTax !== false && (
                  <td className="py-1 px-1 border-r border-slate-100">
                    <div className="flex items-center gap-1">
                      <select
                        value={row.taxPercent || 'None'}
                        onChange={(e) => handleRowChange?.(row.id, 'taxPercent', e.target.value)}
                        className="w-1/2 bg-transparent text-[10px] px-0.5 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                      >
                        <option value="None">None</option>
                        {activeGstRates.filter((r) => r !== 'None').map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <span className="text-slate-300">/</span>
                      <input
                        type="number"
                        value={row.taxAmount || ''}
                        placeholder="0.00"
                        onChange={(e) => handleRowChange?.(row.id, 'taxAmount', e.target.value)}
                        onKeyDown={(e) => {
                          if (gridSettings.quickEntry && e.key === 'Enter' && idx === rows.length - 1) {
                            addRow();
                          }
                        }}
                        className="w-1/2 text-right bg-transparent px-0.5 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200"
                      />
                    </div>
                  </td>
                )}
                <td className="py-1 px-3 border-r border-slate-100 text-right font-extrabold text-slate-900">
                  {currencySymbol} {parseFloat(row.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-1 px-1 text-center">
                  <button
                    type="button"
                    onClick={() => removeRow?.(row.id)}
                    className="text-slate-300 hover:text-rose-500 p-1 rounded transition opacity-0 group-hover:opacity-100 cursor-pointer"
                    title="Delete row"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>

          {/* TABLE TOTALS FOOTER */}
          <tfoot className="bg-slate-50/80 border-t-2 border-slate-200 font-bold text-slate-700">
            <tr>
              <td className="py-2.5 px-2 text-center border-r border-slate-200">
                <span className="text-[10px] text-slate-500">TOTAL</span>
              </td>
              {visibleColumns.itemCategory && <td className="border-r border-slate-200"></td>}
              <td className="py-2 px-3 border-r border-slate-200">
                <span className="text-slate-500 font-normal text-xs">Total Items: </span>
                <span className="text-slate-900 font-black">{rows.filter((r) => r.item && String(r.item).trim()).length}</span>
              </td>
              {visibleColumns.itemCode && <td className="border-r border-slate-200"></td>}
              {visibleColumns.hsnSac && <td className="border-r border-slate-200"></td>}
              {gridSettings.serialNoImei !== false && <td className="border-r border-slate-200"></td>}
              {visibleColumns.description && <td className="border-r border-slate-200"></td>}
              {/* COUNT TOTAL FOOTER (Total Pieces = Sum of Count × Qty) */}
              {gridSettings.countText && (
                <td className="py-2 px-1 text-center border-r border-slate-200" title="Total Pieces (Sum of Count × Qty)">
                  <span className="text-slate-900 font-black">{totalCountSum}</span>
                  <span className="text-[10px] text-slate-500 font-normal ml-0.5">pcs</span>
                </td>
              )}
              {gridSettings.batchNo !== false && <td className="border-r border-slate-200"></td>}
              <td className="border-r border-slate-200"></td>
              {gridSettings.expDate !== false && <td className="border-r border-slate-200"></td>}
              {gridSettings.mfgDate !== false && <td className="border-r border-slate-200"></td>}
              {gridSettings.mrpPrice !== false && <td className="border-r border-slate-200"></td>}
              {visibleColumns.discOnMrp && <td className="border-r border-slate-200"></td>}
              <td className="border-r border-slate-200"></td>
              <td className="py-2 px-1 text-center border-r border-slate-200 text-slate-900 font-black">
                {totalQtySum}
              </td>
              {gridSettings.freeItemQuantity && (
                <td className="py-2 px-1 text-center border-r border-slate-200 text-slate-600 font-semibold">
                  {totalFreeQtySum}
                </td>
              )}
              <td className="border-r border-slate-200"></td>
              <td className="border-r border-slate-200"></td>
              {visibleColumns.discount && (
                <td className="py-2 px-1 text-right border-r border-slate-200 text-slate-800 pr-2">
                  {currencySymbol} {totalDiscountSum.toFixed(2)}
                </td>
              )}
              {gridSettings.itemWiseTax !== false && (
                <td className="py-2 px-1 text-right border-r border-slate-200 text-slate-800 pr-2">
                  {currencySymbol} {totalTaxSum.toFixed(2)}
                </td>
              )}
              <td className="py-2 px-3 text-right border-r border-slate-200 text-slate-900 font-black text-xs text-nowrap">
                {currencySymbol} {subtotalSum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* ADD ROW & SHORTCUT BAR */}
      <div className="flex items-center justify-between py-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={addRow}
            className="flex items-center gap-1.5 px-4 py-2 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-md font-bold text-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Row</span>
          </button>
        </div>
        <div className="flex items-center gap-2 text-[10px] text-slate-400 font-medium">
          <Zap className="w-3.5 h-3.5 text-amber-500" />
          <span>Press Tab to navigate through cells</span>
        </div>
      </div>

      {/* Floating Portal: Price/Unit Tax Type Dropdown */}
      {showPriceTaxDropdown && priceTaxDropdownRect &&
        createPortal(
          <div
            ref={priceTaxDropdownRef}
            style={{
              position: 'fixed',
              top: priceTaxDropdownRect.bottom + 4,
              left: Math.max(8, priceTaxDropdownRect.left - 16),
              zIndex: 9999,
            }}
            className="bg-white border border-slate-200 rounded-lg shadow-xl py-1 w-32 text-left normal-case animate-in fade-in duration-100 pointer-events-auto font-sans"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                handlePriceTaxTypeChange?.('Without Tax');
                setShowPriceTaxDropdown?.(false);
              }}
              className={`w-full px-3 py-1.5 text-xs text-left flex items-center justify-between hover:bg-blue-50 cursor-pointer ${
                priceTaxType === 'Without Tax'
                  ? 'font-bold text-blue-600 bg-blue-50/50'
                  : 'text-slate-700 font-normal'
              }`}
            >
              <span>Without Tax</span>
              {priceTaxType === 'Without Tax' && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
            </button>
            <button
              type="button"
              onClick={() => {
                handlePriceTaxTypeChange?.('With Tax');
                setShowPriceTaxDropdown?.(false);
              }}
              className={`w-full px-3 py-1.5 text-xs text-left flex items-center justify-between hover:bg-blue-50 cursor-pointer ${
                priceTaxType === 'With Tax'
                  ? 'font-bold text-blue-600 bg-blue-50/50'
                  : 'text-slate-700 font-normal'
              }`}
            >
              <span>With Tax</span>
              {priceTaxType === 'With Tax' && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
            </button>
          </div>,
          document.body
        )}

      {/* Floating Portal: Customize Columns Popup */}
      {showColumnDropdown && columnDropdownRect &&
        createPortal(
          <div
            ref={columnDropdownRef}
            style={{
              position: 'fixed',
              top: columnDropdownRect.bottom + 4,
              right: Math.max(16, window.innerWidth - columnDropdownRect.right),
              zIndex: 9999,
            }}
            className="w-48 bg-white border border-slate-200 rounded-lg shadow-xl p-3 space-y-2.5 text-xs font-sans animate-in fade-in duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
              <input
                type="checkbox"
                checked={visibleColumns.itemCategory}
                onChange={(e) =>
                  setVisibleColumns?.({ ...visibleColumns, itemCategory: e.target.checked })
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
                  setVisibleColumns?.({ ...visibleColumns, itemCode: e.target.checked })
                }
                className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
              />
              <span className="font-medium text-slate-800">Item Code</span>
            </label>

            {hsnEnabled && (
            <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
              <input
                type="checkbox"
                checked={visibleColumns.hsnSac}
                onChange={(e) =>
                  setVisibleColumns?.({ ...visibleColumns, hsnSac: e.target.checked })
                }
                className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
              />
              <span className="font-medium text-slate-800">HSN/SAC Code</span>
            </label>
            )}

            <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
              <input
                type="checkbox"
                checked={visibleColumns.description}
                onChange={(e) =>
                  setVisibleColumns?.({ ...visibleColumns, description: e.target.checked })
                }
                className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
              />
              <span className="font-medium text-slate-800">Description</span>
            </label>

            {lineDiscountEnabled && (
            <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
              <input
                type="checkbox"
                checked={visibleColumns.discount}
                onChange={(e) =>
                  setVisibleColumns?.({ ...visibleColumns, discount: e.target.checked })
                }
                className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
              />
              <span className="font-medium text-slate-800">Discount</span>
            </label>
            )}

            <label className="flex items-center gap-2.5 cursor-pointer text-slate-700 hover:text-slate-900 select-none">
              <input
                type="checkbox"
                checked={visibleColumns.discOnMrp}
                onChange={(e) =>
                  setVisibleColumns?.({ ...visibleColumns, discOnMrp: e.target.checked })
                }
                className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
              />
              <span className="font-medium text-slate-800">Disc. on MRP (%)</span>
            </label>

            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowColumnDropdown?.(false);
                  props.setIsSettingsDrawerOpen?.(true);
                }}
                className="flex items-center gap-2 text-blue-600 hover:text-blue-700 font-semibold cursor-pointer w-full text-xs"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>More Settings</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* FLOATING ITEM SUGGESTIONS DROPDOWN PORTAL */}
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

            const currentGodown = (activeRow.godown || godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
            const itemQuery = (activeRow.item || '').trim().toLowerCase();

            const liveCatalog = itemsStorage.getLiveCatalogItems?.() || [];
            const sourceItems = combinedCatalogItems && combinedCatalogItems.length > 0 ? combinedCatalogItems : (liveCatalog.length > 0 ? liveCatalog : []);
            // Item 11: stock is worked out only for the rows shown, not for the whole catalogue on every keystroke.
            const withGodownStock = (itm) => {
              const rawStock = itemsStorage.getProductStock(itm, currentGodown);
              const baseStock = (rawStock !== null && rawStock !== undefined && !isNaN(rawStock))
                ? Number(rawStock)
                : Number(itm.stockInGodown !== undefined ? itm.stockInGodown : (itm.stock !== undefined ? itm.stock : 0)) || 0;

              const itmName = (itm.name || '').trim().toLowerCase();
              const itmCode = (itm.code || '').trim().toLowerCase();

              let usedInGrid = 0;
              for (const r of rows) {
                if (!r || String(r.id) === String(activeRow.id)) continue;
                if (!r.item && !r.itemCode) continue;

                const rGodown = (r.godown || godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();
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

              const sign = isPurchase ? +1 : -1;
              const liveRemaining = baseStock + (sign * usedInGrid);

              return {
                ...itm,
                baseStock,
                usedInGrid,
                stock: liveRemaining,
                stockInGodown: liveRemaining,
                stockColor: liveRemaining > 0 ? 'text-emerald-600' : 'text-rose-500',
              };
            };

            const selectedCat = (activeRow.itemCategory || activeRow.category || 'ALL').trim();
            const hasCategoryFilter = selectedCat && selectedCat.toUpperCase() !== 'ALL';

            // Filter by selected category first if specified (not 'ALL')
            let categoryFilteredItems = sourceItems;
            if (hasCategoryFilter) {
              categoryFilteredItems = sourceItems.filter((itm) => {
                const itmCat = (itm.category || itm.itemCategory || '').trim().toLowerCase();
                return itmCat === selectedCat.toLowerCase();
              });
            }

            // Then apply typed filter (itemQuery) across item name, code, category, HSN, description, batch, serial
            let filteredItems = categoryFilteredItems;
            if (itemQuery) {
              const q = itemQuery.toLowerCase();
              filteredItems = categoryFilteredItems.filter((itm) =>
                (itm.name && itm.name.toLowerCase().includes(q)) ||
                (itm.code && itm.code.toLowerCase().includes(q)) ||
                (itm.category && itm.category.toLowerCase().includes(q)) ||
                (itm.hsn && itm.hsn.toLowerCase().includes(q)) ||
                (itm.description && itm.description.toLowerCase().includes(q)) ||
                (itm.serialNo && itm.serialNo.toLowerCase().includes(q)) ||
                (itm.batchNo && itm.batchNo.toLowerCase().includes(q)) ||
                (itm.modelNo && itm.modelNo.toLowerCase().includes(q))
              );
            }

            const shownItems = filteredItems.slice(0, ITEM_PICKER_LIMIT).map(withGodownStock);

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
                    {!gridSettings?.blockNewItemsTxn && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          const rawName = (activeRow.item || '').trim();
                          setPendingNewItemRowId?.(activeRow.id);
                          setPendingNewItemName?.(rawName);
                          setActiveItemDropdown?.(null);
                          setIsAddItemModalOpen?.(true);
                        }}
                        className="inline-flex items-center gap-1.5 text-sky-600 hover:text-sky-700 bg-sky-50 hover:bg-sky-100 px-2.5 py-1 rounded font-bold cursor-pointer text-xs border border-sky-200/80 transition shadow-2xs whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add "{activeRow.item?.trim() || 'New Item'}"</span>
                      </button>
                    )}
                    <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded border border-slate-200 whitespace-nowrap">
                      Godown: <span className="font-bold text-slate-800">{currentGodown}</span>
                    </span>

                    {/* Category Filter Selector in Popover */}
                    <div className="inline-flex items-center gap-1 bg-white hover:bg-slate-50 rounded px-2 py-1 border border-slate-200 transition shadow-2xs whitespace-nowrap">
                      <span className="text-[11px] font-semibold text-slate-500">Category:</span>
                      <select
                        value={selectedCat}
                        onChange={(e) => {
                          const newCat = e.target.value;
                          handleRowChange?.(activeRow.id, 'itemCategory', newCat);
                          handleRowChange?.(activeRow.id, 'category', newCat);
                        }}
                        className="text-[11px] font-bold text-sky-700 bg-transparent outline-none cursor-pointer"
                      >
                        <option value="ALL">ALL ({sourceItems.length})</option>
                        {(availableCategories || []).map((c) => {
                          const count = sourceItems.filter(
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
                          if (itemQuery) handleRowChange?.(activeRow.id, 'item', '');
                          if (hasCategoryFilter) {
                            handleRowChange?.(activeRow.id, 'itemCategory', 'ALL');
                            handleRowChange?.(activeRow.id, 'category', 'ALL');
                          }
                        }}
                        className="text-[11px] font-semibold text-sky-600 hover:text-sky-700 cursor-pointer bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2.5 py-0.5 rounded transition whitespace-nowrap"
                      >
                        Show All ({sourceItems.length})
                      </button>
                    )}
                    <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded whitespace-nowrap">
                      {filteredItems.length} Products
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setActiveItemDropdown?.(null)}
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
                    gridTemplateColumns: gridSettings.displayPurchasePriceItems !== false
                      ? 'minmax(240px, 1fr) 115px 115px 95px 110px'
                      : 'minmax(240px, 1fr) 115px 95px 110px',
                    gap: '8px',
                    alignItems: 'center',
                  }}
                  className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 py-2 px-3 uppercase tracking-wider rounded-t select-none"
                >
                  <span className="truncate">ITEM / DETAILS</span>
                  <span className="text-right whitespace-nowrap">
                    {isWholesale ? 'WHOLESALE PRICE' : 'SALE PRICE'}
                  </span>
                  {gridSettings.displayPurchasePriceItems !== false && (
                    <span className="text-right whitespace-nowrap">PURCHASE PRICE</span>
                  )}
                  <span className="text-right whitespace-nowrap">MFG COST</span>
                  <span className="text-right whitespace-nowrap" title={`Stock in ${currentGodown}`}>STOCK</span>
                </div>

                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {shownItems.map((itm, idx) => (
                    <div
                      key={itm.id ?? `${itm.name}-${idx}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelectItem?.(activeRow.id, itm)}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: gridSettings.displayPurchasePriceItems !== false
                          ? 'minmax(240px, 1fr) 115px 115px 95px 110px'
                          : 'minmax(240px, 1fr) 115px 95px 110px',
                        gap: '8px',
                        alignItems: 'center',
                      }}
                      className="py-2.5 px-3 hover:bg-sky-50/80 cursor-pointer transition group"
                    >
                      <div className="flex flex-col min-w-0 pr-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-800 text-[12px] group-hover:text-sky-700 transition truncate max-w-[220px]">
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
                      {(() => {
                        const wsNum = parseFloat(itm.wholesalePrice);
                        const hasWs = !isNaN(wsNum) && wsNum > 0;
                        const effectivePrice = isWholesale ? (hasWs ? wsNum : (itm.salePrice ?? 0)) : (itm.salePrice ?? 0);
                        return (
                          <div className="text-right leading-tight">
                            <div className="font-bold text-slate-900 text-xs">{currencySymbol} {Number(effectivePrice).toFixed(2)}</div>
                            {isWholesale && (
                              <span className={`text-[9px] font-semibold ${hasWs ? 'text-sky-600' : 'text-slate-400'}`}>
                                {hasWs ? 'Wholesale' : 'Sale Price'}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                      {gridSettings.displayPurchasePriceItems !== false && (
                        <div className="text-right font-semibold text-slate-700 text-xs">
                          {currencySymbol} {Number(itm.purchasePrice ?? 0).toFixed(2)}
                        </div>
                      )}
                      <div className="text-right text-slate-500 text-xs">
                        {itm.mfgCost && Number(itm.mfgCost) > 0 ? `${currencySymbol} ${Number(itm.mfgCost).toFixed(2)}` : '—'}
                      </div>
                      <div className="flex justify-end">
                        {itm.isService || itm.type === 'Service' ? (
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap bg-purple-50 text-purple-700 border border-purple-200"
                            title="Service (Exempt from godown inventory)"
                          >
                            Service
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                              Number(itm.stock) > 0
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-600 border border-rose-200'
                            }`}
                            title={
                              itm.usedInGrid > 0
                                ? `In Godown: ${itm.baseStock} | Used in other rows: ${itm.usedInGrid} | Available for this row: ${itm.stock}`
                                : `Stock in ${currentGodown}: ${itm.stock}`
                            }
                          >
                            <span>{itm.stock}</span>
                            <span className="text-[9px] font-medium opacity-80">{itm.unit || 'Nos'}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  {filteredItems.length > shownItems.length && (
                    <div className="py-2 text-center text-[11px] text-slate-500" data-testid="item-picker-more">
                      Showing the first {shownItems.length} of {filteredItems.length} items. Type a name, code or HSN to narrow the list.
                    </div>
                  )}
                  {filteredItems.length === 0 && (
                    <div className="py-4 text-center text-slate-400 font-medium">
                      <div>
                        No matching items found
                        {hasCategoryFilter ? ` in category "${selectedCat}"` : ''}
                        {activeRow.item ? ` for "${activeRow.item}"` : ''}
                      </div>
                      <div className="flex items-center justify-center gap-2.5 mt-2 flex-wrap">
                        {hasCategoryFilter && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              handleRowChange?.(activeRow.id, 'itemCategory', 'ALL');
                              handleRowChange?.(activeRow.id, 'category', 'ALL');
                            }}
                            className="px-2.5 py-1 rounded-md bg-sky-50 text-sky-700 hover:bg-sky-100 font-bold text-xs cursor-pointer transition border border-sky-200"
                          >
                            View All Categories ({sourceItems.length})
                          </button>
                        )}
                        {itemQuery && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              handleRowChange?.(activeRow.id, 'item', '');
                            }}
                            className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 font-bold text-xs cursor-pointer transition"
                          >
                            Clear Typed Search
                          </button>
                        )}
                        {!gridSettings?.blockNewItemsTxn ? (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              const rawName = (activeRow.item || '').trim();
                              setPendingNewItemRowId?.(activeRow.id);
                              setPendingNewItemName?.(rawName);
                              setActiveItemDropdown?.(null);
                              setIsAddItemModalOpen?.(true);
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-50 text-sky-600 hover:bg-sky-100 font-bold text-xs cursor-pointer transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add "{activeRow.item?.trim() || 'New Item'}"</span>
                          </button>
                        ) : (
                          <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded font-medium">
                            Adding new items from transaction form is disabled in Settings.
                          </div>
                        )}
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => setActiveItemDropdown?.(null)}
                          className="text-xs text-slate-500 hover:text-slate-700 underline font-medium cursor-pointer"
                        >
                          Keep as custom item
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })(),
          document.body
        )}

      <ItemSelectPopup
        isOpen={itemPopupRowId !== null}
        godown={godown}
        onClose={() => setItemPopupRowId(null)}
        onSelect={(itm) => {
          if (itemPopupRowId !== null) handleSelectItem?.(itemPopupRowId, itm);
        }}
        onCreateNew={gridSettings?.blockNewItemsTxn ? undefined : (name) => {
          const rowId = itemPopupRowId;
          setItemPopupRowId(null);
          setPendingNewItemRowId?.(rowId);
          setPendingNewItemName?.(name || '');
          setIsAddItemModalOpen?.(true);
        }}
      />

      {/* Add Item Modal Dialog Portal */}
      {isAddItemModalOpen && !props.setIsAddItemModalOpen && (
        <AddItemModalDialog
          isOpen={isAddItemModalOpen}
          initialName={pendingNewItemName}
          targetGodown={godown}
          onClose={() => {
            setIsAddItemModalOpen?.(false);
            setPendingNewItemRowId?.(null);
            setPendingNewItemName?.('');
          }}
          onSave={(savedItem) => {
            if (pendingNewItemRowId && savedItem) {
              handleSelectItem?.(pendingNewItemRowId, savedItem);
            }
            setIsAddItemModalOpen?.(false);
            setPendingNewItemRowId?.(null);
            setPendingNewItemName?.('');
          }}
        />
      )}
    </>
  );
}
