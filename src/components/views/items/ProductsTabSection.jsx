import JsBarcode from 'jsbarcode';
import {
  ArrowLeft,
  Barcode,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Edit2,
  FileSpreadsheet,
  FileText,
  Filter,
  History,
  Home,
  MoreVertical,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  StickyNote,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useMemo, useRef, useState } from 'react';
import { printReport, tableDocument } from '../../../documents/documentService';
import { useAuth } from '../../../context/AuthContext';
import useGodowns from '../../../hooks/useGodowns';
import { getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import itemsStorage, { cleanNumber } from '../../../utils/itemsStorage';
import salesStorage, { filterEntriesForCurrentUser } from '../../../utils/salesStorage';
import settingsStorage from '../../../utils/settingsStorage';

/** Item 11: above this many items only the rows in view are mounted (small lists render exactly as before). */
const ITEM_VIRTUALIZE_FROM = 300;
/** Fixed row height in the virtual list, so nothing is measured and nothing shifts. */
const ITEM_ROW_HEIGHT = 60;

function getItemThumbnail(item) {
  if (item?.image && typeof item.image === 'string' && item.image.trim()) {
    return item.image;
  }
  return null;
}

export default function ProductsTabSection({
  products,
  setProducts,
  selectedProductId,
  setSelectedProductId,
  transactions,
  handleOpenAddProduct,
  handleOpenEditProduct,
  handleDeleteProduct,
  setModalType,
  dropdownOpenId,
  setDropdownOpenId,
  selectedGodown: propSelectedGodown,
  setSelectedGodown: propSetSelectedGodown,
  categories = [],
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
}) {
  const auth = useAuth();
  const isReadOnly = Boolean(auth?.isPlanExpired || auth?.isReadOnlyMode);
  const readOnlyTooltip = "Your subscription has expired. Renew your plan to perform this action.";

  const [productsSearch, setProductsSearch] = useState('');
  const [transactionSearch, setTransactionSearch] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All Categories');
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [activeItemTab, setActiveItemTab] = useState('Transactions');
  const [mobileView, setMobileView] = useState('list'); // 'list' | 'detail' for responsive screens

  // Date Filter Range state — default to All Time so historical Opening Stock & item movements do not vanish on month boundaries
  const [dateFilterPreset, setDateFilterPreset] = useState('All Time');
  const [isDateFilterOpen, setIsDateFilterOpen] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [, setSettingsTick] = useState(0);
  useEffect(() => {
    return settingsStorage.subscribe(() => setSettingsTick((t) => t + 1));
  }, []);

  // Action Dropdowns
  const [isNewTxnDropdownOpen, setIsNewTxnDropdownOpen] = useState(false);
  const [isMoreActionsOpen, setIsMoreActionsOpen] = useState(false);

  // Column table filters
  const [colFilters, setColFilters] = useState({});
  const [activeFilterCol, setActiveFilterCol] = useState(null);

  // Godown Filter state
  const [internalSelectedGodown, setInternalSelectedGodown] = useState('All Godowns');
  const selectedGodown = propSelectedGodown !== undefined ? propSelectedGodown : internalSelectedGodown;
  const setSelectedGodown = propSetSelectedGodown !== undefined ? propSetSelectedGodown : setInternalSelectedGodown;

  const { godownNames } = useGodowns();
  const availableGodowns = ['All Godowns', ...godownNames];

  // Barcode Canvas Ref
  const barcodeRef = useRef(null);

  // Selected Product Reference
  const safeProducts = useMemo(() => (Array.isArray(products) ? products : []), [products]);
  const selectedProduct = useMemo(
    () => safeProducts.find((p) => p && String(p.id) === String(selectedProductId)) || (safeProducts.length > 0 ? safeProducts[0] : null),
    [safeProducts, selectedProductId]
  );

  // Render Barcode in Barcode & Labels Tab
  useEffect(() => {
    if (activeItemTab === 'Barcode & Labels' && barcodeRef.current) {
      try {
        const val = selectedProduct?.barcode || selectedProduct?.code || selectedProduct?.itemCode || '';
        if (!val) {
          barcodeRef.current.replaceChildren();
          return;
        }
        JsBarcode(barcodeRef.current, String(val).slice(0, 16), {
          format: 'CODE128',
          width: 2,
          height: 64,
          displayValue: true,
          fontSize: 13,
          lineColor: '#1e293b',
        });
      } catch (err) {
        console.warn('Barcode render notice:', err);
      }
    }
  }, [activeItemTab, selectedProduct]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.dropdown-container')) {
        setIsNewTxnDropdownOpen(false);
        setIsMoreActionsOpen(false);
        setIsCategoryDropdownOpen(false);
        setIsDateFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter products by search and category
  const filteredProducts = safeProducts.filter((i) => {
    if (!i) return false;
    const nameStr = (i.name || '').toLowerCase();
    const codeStr = (i.code || i.itemCode || '').toLowerCase();
    const q = (productsSearch || '').toLowerCase();
    const matchesSearch = !q || nameStr.includes(q) || codeStr.includes(q);
    if (!matchesSearch) return false;

    if (selectedCategoryFilter !== 'All Categories') {
      const catStr = Array.isArray(i.categories) ? i.categories.join(' ') : (i.category || '');
      if (!catStr.toLowerCase().includes(selectedCategoryFilter.toLowerCase())) {
        return false;
      }
    }
    return true;
  });

  // Automatically fetch historical stock movements from backend for selected item
  useEffect(() => {
    if (selectedProduct?.id) {
      itemsStorage.fetchStockHistory(selectedProduct.id);
    }
  }, [selectedProduct?.id]);

  // Aggregate current transactions for selected product
  const currentTransactions = useMemo(() => {
    const list = [];
    const seen = new Set();

    const cleanRefNo = (ref) => {
      if (!ref) return '';
      let str = String(ref).trim().toUpperCase();
      str = str
        .replace(/^(INV-)+/i, 'INV-')
        .replace(/^(BILL-)+/i, 'BILL-')
        .replace(/^(CN-)+/i, 'CN-')
        .replace(/^(DC-)+/i, 'DC-')
        .replace(/^(PO-)+/i, 'PO-')
        .replace(/^(EST-)+/i, 'EST-')
        .replace(/^(INV-)+POS-/i, 'POS-');
      if (str.startsWith('INV-POS-')) str = str.replace(/^INV-POS-/, 'POS-');
      return str;
    };

    const makeDedupeKey = (type, refNo) => {
      const cleaned = cleanRefNo(refNo);
      let normType = String(type || '').trim().toUpperCase();

      if (cleaned.startsWith('DC-') || normType.includes('CHALLAN')) {
        normType = 'DELIVERY CHALLAN';
      } else if (
        cleaned.startsWith('CN-') ||
        cleaned.startsWith('RET-') ||
        normType.includes('SALE RETURN') ||
        normType.includes('CREDIT NOTE')
      ) {
        normType = 'SALE RETURN';
      } else if (
        cleaned.startsWith('INV-') ||
        cleaned.startsWith('POS-') ||
        normType.includes('SALE INVOICE') ||
        normType === 'SALE'
      ) {
        normType = 'SALE INVOICE';
      } else if (cleaned.startsWith('BILL-') || normType.includes('PURCHASE BILL') || normType === 'PURCHASE') {
        normType = 'PURCHASE BILL';
      } else if (
        cleaned.startsWith('PR-') ||
        cleaned.startsWith('DN-') ||
        normType.includes('PURCHASE RETURN') ||
        normType.includes('DEBIT NOTE')
      ) {
        normType = 'PURCHASE RETURN';
      } else if (cleaned.startsWith('OPN-') || normType.includes('OPENING')) {
        normType = 'OPENING STOCK';
      }

      const normalizedRef = cleaned.replace(/^(INV|BILL|CN|DC|PO|EST|POS|OPN)-0*(\d+)$/, '$1-$2');
      return `${normType}:::${normalizedRef}`;
    };

    const addIfUnique = (tx) => {
      if (!tx || !tx.refNo) return;
      tx.refNo = cleanRefNo(tx.refNo);
      const key = makeDedupeKey(tx.type, tx.refNo);
      if (!seen.has(key)) {
        seen.add(key);
        if (key.startsWith('DELIVERY CHALLAN:::')) tx.type = 'Delivery Challan';
        else if (key.startsWith('SALE RETURN:::')) tx.type = 'Sale Return';
        else if (key.startsWith('SALE INVOICE:::')) tx.type = 'Sale Invoice';
        else if (key.startsWith('PURCHASE BILL:::')) tx.type = 'Purchase Bill';
        else if (key.startsWith('PURCHASE RETURN:::')) tx.type = 'Purchase Return';
        else if (key.startsWith('OPENING STOCK:::')) tx.type = 'Opening Stock';
        list.push(tx);
      }
    };

    // 1. Backend stock history movements for selected product
    const candidateKeys = [
      selectedProductId,
      selectedProduct?.id,
      selectedProduct?.code,
      selectedProduct?.name,
    ].filter(Boolean);

    for (const key of candidateKeys) {
      const arr = transactions[key];
      if (Array.isArray(arr) && arr.length > 0) {
        const scopedArr = filterEntriesForCurrentUser(arr);
        scopedArr.forEach((tx) => {
          addIfUnique({ ...tx });
        });
        break;
      }
    }

    const isItemMatch = (line) => {
      if (!line || !selectedProduct) return false;
      const pId = selectedProduct.id !== undefined && selectedProduct.id !== null ? String(selectedProduct.id) : '';
      const lId = line.itemId !== undefined && line.itemId !== null ? String(line.itemId) : line.id !== undefined && line.id !== null ? String(line.id) : '';
      if (pId && lId && pId === lId) return true;

      const lName = (line.item || line.name || line.description || '').trim().toLowerCase();
      const pName = (selectedProduct.name || '').trim().toLowerCase();
      if (lName && pName && (lName === pName || lName.includes(pName) || pName.includes(lName))) return true;

      const lCode = (line.itemCode || line.code || '').trim().toLowerCase();
      const pCode = (selectedProduct.code || selectedProduct.itemCode || '').trim().toLowerCase();
      if (lCode && pCode && lCode === pCode) return true;

      return false;
    };

    // 2. Sale Invoices
    const saleInvoices = salesStorage.getSaleInvoices?.() || [];
    saleInvoices.forEach((inv) => {
      const rows = inv.items || inv.tableRows || [];
      rows.forEach((line, lIdx) => {
        if (isItemMatch(line)) {
          const rawPrice = line.rate ?? line.price ?? cleanNumber(line.pricePerUnit) ?? 0;
          const displayPrice = typeof line.pricePerUnit === 'string' && line.pricePerUnit.startsWith('₹')
            ? line.pricePerUnit
            : `₹ ${cleanNumber(rawPrice).toFixed(2)}`;
          addIfUnique({
            id: `sale_${inv.id || inv.invoiceNo}_${line.id || lIdx}`,
            type: 'Sale Invoice',
            refNo: inv.invoiceNo || inv.refNo || 'INV-001',
            name: inv.customerName,
            date: inv.date || new Date().toISOString().slice(0, 10),
            qty: Number(line.qty || line.quantity || 1),
            price: displayPrice,
            status: inv.status || 'UNPAID',
            godown: line.godown || inv.godown || 'Main Godown',
          });
        }
      });
    });

    // 3. Purchase Bills
    const purchaseBills = salesStorage.getPurchaseBills?.() || [];
    purchaseBills.forEach((bill) => {
      const rows = bill.items || bill.tableRows || [];
      rows.forEach((line, lIdx) => {
        if (isItemMatch(line)) {
          const rawPrice = line.rate ?? line.price ?? cleanNumber(line.pricePerUnit) ?? 0;
          const displayPrice = typeof line.pricePerUnit === 'string' && line.pricePerUnit.startsWith('₹')
            ? line.pricePerUnit
            : `₹ ${cleanNumber(rawPrice).toFixed(2)}`;
          addIfUnique({
            id: `pur_${bill.id || bill.billNo}_${line.id || lIdx}`,
            type: 'Purchase Bill',
            refNo: bill.billNo || bill.invoiceNo || bill.refNo || 'BILL-001',
            name: bill.supplierName || bill.vendorName || bill.party,
            date: bill.date || new Date().toISOString().slice(0, 10),
            qty: Number(line.qty || line.quantity || 1),
            price: displayPrice,
            status: bill.status || 'UNPAID',
            godown: line.godown || bill.godown || 'Main Godown',
          });
        }
      });
    });

    // 4. Delivery Challans
    const deliveryChallans = salesStorage.getDeliveryChallans?.() || [];
    deliveryChallans.forEach((dc) => {
      const rows = dc.items || dc.tableRows || [];
      rows.forEach((line, lIdx) => {
        if (isItemMatch(line)) {
          const rawPrice = line.rate ?? line.price ?? cleanNumber(line.pricePerUnit) ?? 0;
          const displayPrice = typeof line.pricePerUnit === 'string' && line.pricePerUnit.startsWith('₹')
            ? line.pricePerUnit
            : `₹ ${cleanNumber(rawPrice).toFixed(2)}`;
          addIfUnique({
            id: `dc_${dc.id || dc.challanNo}_${line.id || lIdx}`,
            type: 'Delivery Challan',
            refNo: dc.challanNo || dc.refNo,
            name: dc.partyName || dc.party,
            date: dc.date || new Date().toISOString().slice(0, 10),
            qty: Number(line.qty || line.quantity || 1),
            price: displayPrice,
            status: dc.status,
            godown: line.godown || dc.godown,
          });
        }
      });
    });

    // 5. Sale Returns
    const saleReturns = salesStorage.getSaleReturns?.() || [];
    saleReturns.forEach((ret) => {
      const rows = ret.items || ret.tableRows || [];
      rows.forEach((line, lIdx) => {
        if (isItemMatch(line)) {
          const rawPrice = line.rate ?? line.price ?? cleanNumber(line.pricePerUnit) ?? 0;
          const displayPrice = typeof line.pricePerUnit === 'string' && line.pricePerUnit.startsWith('₹')
            ? line.pricePerUnit
            : `₹ ${cleanNumber(rawPrice).toFixed(2)}`;
          addIfUnique({
            id: `ret_${ret.id || ret.returnNo}_${line.id || lIdx}`,
            type: 'Sale Return',
            refNo: ret.returnNo || ret.refNo,
            name: ret.partyName || ret.party,
            date: ret.date || new Date().toISOString().slice(0, 10),
            qty: Number(line.qty || line.quantity || 1),
            price: displayPrice,
            status: ret.status,
            godown: line.godown || ret.godown,
          });
        }
      });
    });

    // 6. Opening Stock
    const opnQty = cleanNumber(selectedProduct?.openingStock ?? 0);
    if (opnQty > 0 || selectedProduct?.id) {
      const rawP = selectedProduct?.purchasePrice ?? 0;
      const displayPrice = typeof rawP === 'string' && rawP.startsWith('₹')
        ? rawP
        : `₹ ${cleanNumber(rawP).toFixed(2)}`;
      addIfUnique({
        id: `opn_${selectedProduct?.id || 'default'}`,
        type: 'Opening Stock',
        refNo: 'OPN-001',
        name: 'Opening Stock',
        date:
          selectedProduct?.asOfDate ||
          selectedProduct?.openingStockDate ||
          (selectedProduct?.createdAt ? String(selectedProduct.createdAt).slice(0, 10) : ''),
        qty: opnQty,
        price: displayPrice,
        status: 'Completed',
        godown: 'Main Godown',
        isOpeningStock: true,
      });
    }

    return filterEntriesForCurrentUser(list);
  }, [transactions, selectedProductId, selectedProduct]);

  const sortedHistory = [...currentTransactions].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  // Filter Transactions by Godown, Search, Date Range and Columns
  const filteredTransactions = currentTransactions.filter((t) => {
    if (selectedGodown && selectedGodown !== 'All Godowns') {
      const txGodown = t.godown || 'Main Godown';
      if (txGodown.toLowerCase() !== selectedGodown.toLowerCase()) return false;
    }

    if (transactionSearch) {
      const q = transactionSearch.toLowerCase();
      const matchesSearch =
        (t.name || '').toLowerCase().includes(q) ||
        (t.refNo || '').toLowerCase().includes(q) ||
        (t.type || '').toLowerCase().includes(q);
      if (!matchesSearch) return false;
    }

    // Date range filter
    if (dateFilterPreset !== 'All Time' && fromDate && toDate) {
      if (!isDateInRange(t.date, fromDate, toDate)) return false;
    }

    // Apply column filters
    for (const [col, filterData] of Object.entries(colFilters)) {
      if (!filterData) continue;
      const { category, value, selectedValues } = filterData;
      if (!value && (!selectedValues || selectedValues.length === 0)) continue;

      const cellRaw = t[col];
      const cellStr = String(cellRaw || '').toLowerCase();
      const searchVal = String(value || '').toLowerCase();

      if (category === 'In' && selectedValues) {
        if (!selectedValues.some((v) => cellStr.includes(v.toLowerCase()))) return false;
      } else if (category === 'Exact match') {
        if (cellStr !== searchVal) return false;
      } else {
        if (!cellStr.includes(searchVal)) return false;
      }
    }

    return true;
  });

  // Calculate Transaction Stock Summary
  const transactionStockSummary = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    filteredTransactions.forEach((t) => {
      const q = Number(t.qty) || 0;
      const type = (t.type || '').toUpperCase();
      if (
        type.includes('OPENING') ||
        type.includes('PURCHASE BILL') ||
        type.includes('SALE RETURN') ||
        type.includes('STOCK IN') ||
        type === 'PURCHASE'
      ) {
        totalIn += q;
      } else if (
        type.includes('SALE INVOICE') ||
        type.includes('DELIVERY CHALLAN') ||
        type.includes('PURCHASE RETURN') ||
        type.includes('STOCK OUT') ||
        type === 'SALE'
      ) {
        totalOut += q;
      }
    });
    const netStock = totalIn - totalOut;
    return { totalIn, totalOut, netStock };
  }, [filteredTransactions]);

  const sortedTransactions = useMemo(() => {
    return [...filteredTransactions].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [filteredTransactions]);

  // The item with its stock and transactions, as a document.
  const handlePrintSummary = () => {
    if (!selectedProduct) return;
    const money = (v) => `₹ ${cleanNumber(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const right = (text) => ({ text, align: 'right' });
    printReport(tableDocument({
      title: `Item Summary – ${selectedProduct.name}`,
      documentKey: 'stock_movement',
      filters: [['Code', selectedProduct.code || selectedProduct.itemCode], ['HSN', selectedProduct.hsn || selectedProduct.hsnSac], ['Unit', selectedProduct.unit || selectedProduct.unitName]].filter(([, v]) => v),
      summary: [
        { label: 'Sale price', value: money(selectedProduct.salesPrice ?? selectedProduct.salePrice ?? selectedProduct.price) },
        { label: 'Purchase price', value: money(selectedProduct.purchasePrice) },
        { label: 'Stock', value: String(cleanNumber(selectedProduct.qty)) },
      ],
      columns: ['Date', 'Type', 'Invoice / Ref. No.', 'Party / Name', { label: 'Quantity', align: 'right' }, { label: 'Price / Unit', align: 'right' }, { label: 'Amount', align: 'right' }, 'Status'],
      rows: sortedTransactions.map((tx) => [tx.date, tx.type, tx.refNo, tx.name, right(String(tx.qty ?? '')), right(String(tx.price ?? '')), right(money(Number(tx.qty || 1) * cleanNumber(tx.price))), tx.status]),
      emptyMessage: 'No transactions found for this item.',
    })).catch((err) => alert(`The summary could not be printed: ${err?.message || 'unknown error'}`));
  };

  // Key Pricing Metrics
  const salePriceNum = cleanNumber(selectedProduct?.salesPrice ?? selectedProduct?.salePrice ?? 0);
  const purchasePriceNum = cleanNumber(selectedProduct?.purchasePrice ?? 0);
  const currentStockQty = selectedProduct
    ? (filteredTransactions.length > 0
        ? transactionStockSummary.netStock
        : itemsStorage.getProductStock(selectedProduct, selectedGodown))
    : 0;
  const stockValueNum = currentStockQty * salePriceNum;

  // Selected Product Thumbnail
  const heroProductImg = getItemThumbnail(selectedProduct);

  const handleDatePresetSelect = (preset) => {
    setDateFilterPreset(preset);
    setIsDateFilterOpen(false);
    const presets = getLiveDatePresets();
    if (presets[preset]) {
      setFromDate(presets[preset].startDisplay);
      setToDate(presets[preset].endDisplay);
    } else if (preset === 'All Time') {
      setFromDate('');
      setToDate('');
    }
  };

  const itemListRef = useRef(null);
  const virtualizeItems = filteredProducts.length > ITEM_VIRTUALIZE_FROM;
  const itemVirtualizer = useVirtualizer({
    count: virtualizeItems ? filteredProducts.length : 0,
    getScrollElement: () => itemListRef.current,
    estimateSize: () => ITEM_ROW_HEIGHT,
    overscan: 10,
    getItemKey: (i) => filteredProducts[i]?.id ?? i,
  });
  const renderProductRow = (item, rowProps = {}) => {
    const isSelected = String(item.id) === String(selectedProductId);
    const itemGodownQty =
      isSelected && filteredTransactions.length > 0
        ? transactionStockSummary.netStock
        : itemsStorage.getProductStock(item, selectedGodown) || item.qty || 0;
    const thumb = getItemThumbnail(item);

    return (
      <div
        key={item.id}
        {...rowProps}
        style={rowProps.style ? { ...rowProps.style, zIndex: dropdownOpenId === item.id ? 2 : undefined } : undefined}
        onClick={() => {
          setSelectedProductId(item.id);
          setMobileView('detail');
        }}
        className={`w-full flex items-center justify-between px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs font-semibold text-left transition cursor-pointer relative ${
          isSelected
            ? 'bg-[#f5effb] text-slate-900 border-l-4 border-[#753c8d]'
            : 'hover:bg-slate-50/80 text-slate-700'
        }`}
      >
        {/* Thumbnail & Item Name */}
        <div className="flex items-center gap-2.5 sm:gap-3 truncate pr-2">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0 flex items-center justify-center shadow-2xs">
            {thumb ? (
              <img src={thumb} alt={item.name} className="w-full h-full object-cover" />
            ) : (
              <Package className="w-4 h-4 text-purple-600" />
            )}
          </div>
          <div className="truncate">
            <div className="font-bold text-xs text-slate-900 uppercase truncate">{item.name}</div>
          </div>
        </div>

        {/* Stock & Three-dots Menu */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <span className={`text-xs font-bold ${itemGodownQty <= 0 ? 'text-rose-600' : 'text-slate-700'}`}>
            {itemGodownQty}
          </span>
          <div className="relative dropdown-container">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDropdownOpenId(dropdownOpenId === item.id ? null : item.id);
              }}
              className="p-1 hover:bg-slate-200/60 rounded-md cursor-pointer transition text-slate-400 hover:text-slate-700"
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>

            {dropdownOpenId === item.id && (
              <div className="absolute right-0 top-7 w-32 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1.5 text-left text-xs animate-in fade-in duration-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenEditProduct(item);
                    setDropdownOpenId(null);
                  }}
                  className="w-full px-3 py-1.5 hover:bg-purple-50 flex items-center gap-2 text-slate-700 font-medium cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5 text-purple-700" /> Edit
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteProduct(item.id);
                    setDropdownOpenId(null);
                  }}
                  className="w-full px-3 py-1.5 hover:bg-rose-50 flex items-center gap-2 text-rose-600 font-medium cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" /> Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex min-h-0 gap-3 lg:gap-4 overflow-hidden font-sans p-1 relative">
      {/* ============================================================== */}
      {/* 1. LEFT ITEMS SIDEBAR                                          */}
      {/* ============================================================== */}
      <div className={`h-full ${mobileView === 'list' ? 'flex w-full' : 'hidden'} lg:flex lg:w-68 xl:w-80 2xl:w-96 bg-white border border-slate-200/90 rounded-2xl flex-col shadow-xs min-h-0 overflow-hidden shrink-0`}>
        {/* Top Header with Title and '+ Add Item' Button */}
        <div className="p-3.5 sm:p-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-white shrink-0">
          <h2 className="text-base font-extrabold text-slate-900 tracking-tight">Items</h2>
          <button
            type="button"
            disabled={isReadOnly}
            title={isReadOnly ? readOnlyTooltip : undefined}
            onClick={(e) => {
              if (isReadOnly) {
                e.preventDefault();
                e.stopPropagation();
                window.dispatchEvent(
                  new CustomEvent('taxzilla:show_read_only_alert', {
                    detail: { message: readOnlyTooltip },
                  })
                );
                return;
              }
              handleOpenAddProduct();
            }}
            className={`bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl shadow-xs flex items-center gap-1.5 transition ${
              isReadOnly
                ? 'opacity-50 cursor-not-allowed hover:bg-[#753c8d] filter grayscale-[25%]'
                : 'cursor-pointer'
            }`}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Item</span>
          </button>
        </div>

        {/* Search Input Box */}
        <div className="p-2.5 sm:p-3 pb-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search items..."
              value={productsSearch}
              onChange={(e) => setProductsSearch(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-purple-500 focus:bg-white transition placeholder:text-slate-400"
            />
          </div>
        </div>

        {/* Category Dropdown Pill */}
        <div className="px-2.5 sm:px-3 pb-2.5 sm:pb-3 relative dropdown-container shrink-0">
          <button
            type="button"
            onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
            className="w-full flex items-center justify-between bg-white hover:bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer shadow-2xs"
          >
            <span className="truncate">{selectedCategoryFilter}</span>
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isCategoryDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {isCategoryDropdownOpen && (
            <div className="absolute left-3 right-3 top-11 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1.5 text-xs max-h-56 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryFilter('All Categories');
                  setIsCategoryDropdownOpen(false);
                }}
                className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-purple-50 cursor-pointer ${
                  selectedCategoryFilter === 'All Categories' ? 'text-purple-700 font-bold bg-purple-50/60' : 'text-slate-700'
                }`}
              >
                <span>All Categories</span>
                {selectedCategoryFilter === 'All Categories' && <Check className="w-3.5 h-3.5 text-purple-700" />}
              </button>
              {categories.map((c) => (
                <button
                  key={c.id || c.name}
                  type="button"
                  onClick={() => {
                    setSelectedCategoryFilter(c.name);
                    setIsCategoryDropdownOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-purple-50 cursor-pointer ${
                    selectedCategoryFilter === c.name ? 'text-purple-700 font-bold bg-purple-50/60' : 'text-slate-700'
                  }`}
                >
                  <span className="truncate">{c.name}</span>
                  {selectedCategoryFilter === c.name && <Check className="w-3.5 h-3.5 text-purple-700" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Table Column Header: ITEM & STOCK */}
        <div className="flex items-center justify-between px-3.5 sm:px-4 py-2 text-[10px] font-black text-slate-400 bg-slate-50/80 border-y border-slate-100 uppercase tracking-wider shrink-0 select-none">
          <span>ITEM</span>
          <span className="pr-3 sm:pr-4">STOCK</span>
        </div>

        {/* Item List Rows */}
        <div ref={itemListRef} className="flex-1 overflow-y-auto divide-y divide-slate-100 min-h-0">
          {filteredProducts.length === 0 ? (
            <div className="p-8 text-center text-slate-400 flex flex-col items-center justify-center h-48">
              <Package className="w-8 h-8 text-slate-300 stroke-[1.5] mb-2" />
              <p className="text-xs font-semibold text-slate-500">No items found</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Click + Add Item to create one</p>
            </div>
          ) : (
            virtualizeItems ? (
              <div style={{ height: itemVirtualizer.getTotalSize(), position: 'relative' }} data-testid="item-list-virtual">
                {itemVirtualizer.getVirtualItems().map((v) =>
                  renderProductRow(filteredProducts[v.index], {
                    'data-index': v.index,
                    style: { position: 'absolute', top: 0, left: 0, width: '100%', height: ITEM_ROW_HEIGHT, transform: `translateY(${v.start}px)` },
                  }))}
              </div>
            ) : filteredProducts.map((item) => renderProductRow(item))
          )}
        </div>

        {/* Sidebar Footer */}
        <div className="p-2.5 sm:p-3 border-t border-slate-100 text-[11px] sm:text-xs font-medium text-slate-400 bg-slate-50/50 shrink-0">
          Showing {filteredProducts.length} items
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. RIGHT ITEM DETAIL & PRODUCT SECTION                         */}
      {/* ============================================================== */}
      {!selectedProduct || !selectedProduct.id ? (
        <div className={`h-full flex-1 ${mobileView === 'detail' ? 'flex w-full' : 'hidden'} lg:flex flex-col items-center justify-center p-6 sm:p-8 bg-white border border-slate-200/90 rounded-2xl shadow-xs text-center min-h-[480px]`}>
          <div className="w-16 h-16 rounded-2xl bg-purple-50 text-purple-700 flex items-center justify-center mx-auto mb-4 border border-purple-100 shadow-2xs">
            <Package className="w-8 h-8 stroke-[1.8]" />
          </div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900">No Items Available</h3>
          <p className="text-xs text-slate-500 max-w-sm mt-1 mb-6 leading-relaxed">
            There are no products in your inventory yet or no item is currently selected. Add your first item to manage stock, sales, and purchases.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileView('list')}
              className="md:hidden px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs"
            >
              Back to Items
            </button>
            <button
              type="button"
              onClick={handleOpenAddProduct}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add New Item</span>
            </button>
          </div>
        </div>
      ) : (
        <div className={`h-full flex-1 min-w-0 ${mobileView === 'detail' ? 'flex w-full' : 'hidden'} lg:flex flex-col min-h-0 overflow-y-auto space-y-3 sm:space-y-4 pr-1`}>
        {/* Top Breadcrumb & Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-2xl px-3 sm:px-5 py-2 sm:py-3 shadow-xs shrink-0">
          {/* Breadcrumb Trail */}
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold min-w-0">
            {/* Mobile Back Button */}
            <button
              type="button"
              onClick={() => setMobileView('list')}
              className="lg:hidden flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer shrink-0 transition"
              title="Back to Items list"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Items</span>
            </button>
            <Home className="w-4 h-4 text-slate-400 hidden sm:inline" />
            <span className="text-slate-500 hidden sm:inline">Items</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 hidden sm:inline" />
            <span className="text-slate-900 font-extrabold uppercase truncate max-w-[110px] sm:max-w-xs text-xs sm:text-sm" title={selectedProduct.name}>
              {selectedProduct.name}
            </span>
            {/* Quick Edit icon on mobile right next to item title */}
            <button
              type="button"
              onClick={() => handleOpenEditProduct(selectedProduct)}
              className="sm:hidden text-sky-600 hover:text-sky-700 p-1 hover:bg-sky-50 rounded-lg transition cursor-pointer shrink-0"
              title="Edit Item Details"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Action Buttons: Edit Item, Adjust Stock, New Transaction */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Direct buttons on tablet/desktop */}
            <button
              type="button"
              onClick={() => handleOpenEditProduct(selectedProduct)}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50/50 hover:bg-sky-100 text-sky-700 font-bold text-xs transition cursor-pointer shadow-2xs"
            >
              <Edit2 className="w-3.5 h-3.5 text-sky-600" />
              <span>Edit Item</span>
            </button>

            <button
              type="button"
              onClick={() => setModalType('ADJUST_ITEM')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-purple-200 bg-purple-50/50 hover:bg-purple-100 text-purple-700 font-bold text-xs transition cursor-pointer shadow-2xs"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-purple-600" />
              <span>Adjust Stock</span>
            </button>

            {/* + New Transaction Dropdown */}
            <div className="relative dropdown-container">
              <button
                type="button"
                onClick={() => setIsNewTxnDropdownOpen(!isNewTxnDropdownOpen)}
                className="flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs transition cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span className="hidden sm:inline">New Transaction</span>
                <span className="sm:hidden">New</span>
                <ChevronDown className="w-3 h-3 ml-0.5 opacity-80" />
              </button>

              {isNewTxnDropdownOpen && (
                <div className="absolute right-0 top-10 w-48 bg-white border border-slate-200 rounded-xl shadow-2xl z-40 py-1.5 text-xs animate-in fade-in slide-in-from-top-1 duration-150">
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewTxnDropdownOpen(false);
                      if (onNavigateToCreateSale) onNavigateToCreateSale(selectedProduct);
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-emerald-50 text-slate-700 font-medium cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-emerald-600" />
                    <span>Sale Invoice</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewTxnDropdownOpen(false);
                      if (onNavigateToCreatePurchase) onNavigateToCreatePurchase(selectedProduct);
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-sky-50 text-slate-700 font-medium cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4 text-sky-600" />
                    <span>Purchase Bill</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewTxnDropdownOpen(false);
                      setModalType('ADJUST_ITEM');
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-purple-50 text-slate-700 font-medium cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4 text-purple-700" />
                    <span>Adjust Stock</span>
                  </button>
                </div>
              )}
            </div>

            {/* Three Dots More Menu */}
            <div className="relative dropdown-container">
              <button
                type="button"
                onClick={() => setIsMoreActionsOpen(!isMoreActionsOpen)}
                className="p-1.5 sm:p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer shadow-2xs"
                title="More actions"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {isMoreActionsOpen && (
                <div className="absolute right-0 top-10 w-48 bg-white border border-slate-200 rounded-xl shadow-2xl z-40 py-1.5 text-xs animate-in fade-in duration-100">
                  {/* Shown in more menu on mobile */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreActionsOpen(false);
                      handleOpenEditProduct(selectedProduct);
                    }}
                    className="sm:hidden w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-sky-600" />
                    <span>Edit Item Details</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreActionsOpen(false);
                      setModalType('ADJUST_ITEM');
                    }}
                    className="sm:hidden w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-purple-600" />
                    <span>Adjust Stock</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreActionsOpen(false);
                      handlePrintSummary();
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-600" />
                    <span>Print Summary</span>
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreActionsOpen(false);
                      handleDeleteProduct(selectedProduct.id);
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-rose-50 text-rose-600 font-medium cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                    <span>Delete Item</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Hero Product Overview Card */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 md:p-6 shadow-xs shrink-0">
          <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-5 sm:gap-6">
            {/* Left Section: Photo, Name, Metadata & Description */}
            <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-5 flex-1 min-w-0 w-full">
              {/* Product Large Image Container */}
              {/* <div className="w-20 h-20 sm:w-28 sm:h-28 md:w-32 md:h-32 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center p-2 overflow-hidden shrink-0 shadow-2xs">
                {heroProductImg ? (
                  <img src={heroProductImg} alt={selectedProduct.name} className="w-full h-full object-contain rounded-xl" />
                ) : (
                  <Package className="w-10 h-10 sm:w-12 sm:h-12 text-purple-400 stroke-[1.5]" />
                )}
              </div> */}

              {/* Product Info Details */}
              <div className="space-y-2 sm:space-y-2.5 flex-1 min-w-0 w-full">
                <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                  <h2 className="text-lg sm:text-xl md:text-2xl font-black text-slate-900 uppercase tracking-tight truncate">
                    {selectedProduct.name}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {selectedProduct.status || 'Active'}
                  </span>
                </div>

                {/* Metadata Pills: Category, Unit, Type */}
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap text-xs">
                  <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md font-medium border border-slate-200/60 text-[11px] sm:text-xs">
                    Category: <strong className="font-semibold text-slate-800">{selectedProduct.category || selectedGodown || 'All Godowns'}</strong>
                  </span>
                  <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md font-medium border border-slate-200/60 text-[11px] sm:text-xs">
                    Unit: <strong className="font-semibold text-slate-800">{selectedProduct.unit || selectedProduct.unitName || 'Pcs'}</strong>
                  </span>
                  <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md font-medium border border-slate-200/60 text-[11px] sm:text-xs">
                    Type: <strong className="font-semibold text-slate-800">{selectedProduct.itemType || 'Inventory'}</strong>
                  </span>
                </div>

                {/* Attributes: Item Code, HSN, Barcode */}
                <div className="flex items-center gap-3 sm:gap-6 text-xs text-slate-500 font-medium pt-0.5 flex-wrap">
                  <div>
                    Item Code <span className="text-slate-800 font-bold ml-1">{selectedProduct.code || selectedProduct.itemCode || '-'}</span>
                  </div>
                  <div>
                    HSN/SAC <span className="text-slate-800 font-bold ml-1">{selectedProduct.hsn || selectedProduct.hsnSac || '-'}</span>
                  </div>
                    {/* <div>
                      Barcode <span className="text-slate-800 font-bold ml-1">{selectedProduct.barcode || '-'}</span>
                    </div> */}
                  {selectedProduct.batchNo && (
                    <div>
                      {settingsStorage.getSetting('batchLabel', 'Batch No.')} <span className="text-slate-800 font-bold ml-1">{selectedProduct.batchNo}</span>
                    </div>
                  )}
                  {selectedProduct.serialNo && (
                    <div>
                      {settingsStorage.getSetting('serialLabel', 'Serial No.')} <span className="text-slate-800 font-bold ml-1">{selectedProduct.serialNo}</span>
                    </div>
                  )}
                  {selectedProduct.customField1 && (
                    <div>
                      {settingsStorage.getSetting('itemCustomField_1', 'Color')} <span className="text-slate-800 font-bold ml-1">{selectedProduct.customField1}</span>
                    </div>
                  )}
                  {selectedProduct.customField2 && (
                    <div>
                      {settingsStorage.getSetting('itemCustomField_2', 'Brand')} <span className="text-slate-800 font-bold ml-1">{selectedProduct.customField2}</span>
                    </div>
                  )}
                </div>

                {/* Description */}
                <p className="text-xs text-slate-500 italic pt-0.5 line-clamp-2">
                  {selectedProduct.description || (selectedProduct.name ? `${selectedProduct.name} product for retail sale` : '')}
                </p>
              </div>
            </div>

            {/* Right Section: Key Metrics 2x2 Grid */}
            <div className="w-full xl:w-88 2xl:w-96 bg-[#f8fafc] border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 md:p-5 grid grid-cols-2 gap-3 sm:gap-4 shrink-0 shadow-2xs">
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 mb-0.5">Sale Price (Exc. Tax)</div>
                <div className="text-base sm:text-lg xl:text-xl font-black text-emerald-600 tabular-nums break-words">
                  ₹ {salePriceNum.toFixed(2)}
                </div>
              </div>

              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 mb-0.5">Purchase Price (Exc. Tax)</div>
                <div className="text-base sm:text-lg xl:text-xl font-black text-blue-600 tabular-nums break-words">
                  ₹ {purchasePriceNum.toFixed(2)}
                </div>
              </div>

              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 mb-0.5">Stock Quantity</div>
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <span className="text-base sm:text-lg xl:text-xl font-black text-slate-900 tabular-nums">{currentStockQty}</span>
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-600 bg-slate-200/70 px-1.5 sm:px-2 py-0.5 rounded-md">
                    {selectedProduct.unit || selectedProduct.unitName || 'Pcs'}
                  </span>
                </div>
              </div>

              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 mb-0.5">Stock Value</div>
                <div className="text-base sm:text-lg xl:text-xl font-black text-slate-900 tabular-nums truncate">
                  ₹ {stockValueNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs Row */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 shrink-0 no-scrollbar">
          {[
            { id: 'Transactions', label: 'Transactions', icon: FileSpreadsheet },
            { id: 'Stock Details', label: 'Stock Details', icon: Package },
            { id: 'Pricing', label: 'Pricing', icon: Tag },
            { id: 'Barcode & Labels', label: 'Barcode & Labels', icon: Barcode },
            { id: 'Notes', label: 'Notes', icon: StickyNote },
            { id: 'History', label: 'History', icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeItemTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveItemTab(tab.id)}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#753c8d] text-white shadow-xs'
                    : 'bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200/80 shadow-2xs'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Transaction History Card */}
        {activeItemTab === 'Transactions' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden flex flex-col min-h-[380px]">
            {/* Header with Title & Date / Search Filters */}
            <div className="p-3.5 sm:p-4 md:p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">Transaction History</h3>
                <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">All transactions related to this item</p>
              </div>

              <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                {/* Date Filter Dropdown */}
                <div className="relative dropdown-container flex-1 sm:flex-initial">
                  <button
                    type="button"
                    onClick={() => setIsDateFilterOpen(!isDateFilterOpen)}
                    className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{fromDate && toDate ? `${fromDate} - ${toDate}` : dateFilterPreset}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  {isDateFilterOpen && (
                    <div className="absolute right-0 top-10 w-52 bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-1.5 text-xs animate-in fade-in duration-100">
                      {['This Month', 'Last Month', 'This Financial Year', 'Last 30 Days', 'All Time'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleDatePresetSelect(preset)}
                          className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-purple-50 cursor-pointer ${
                            dateFilterPreset === preset ? 'text-purple-700 font-bold bg-purple-50/60' : 'text-slate-700'
                          }`}
                        >
                          <span>{preset}</span>
                          {dateFilterPreset === preset && <Check className="w-3.5 h-3.5 text-purple-700" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Search Transactions Input */}
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search transactions..."
                    value={transactionSearch}
                    onChange={(e) => setTransactionSearch(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-purple-500 focus:bg-white transition w-full sm:w-48 lg:w-56"
                  />
                </div>

                {/* Filter Icon Button */}
                <button
                  type="button"
                  onClick={() => setActiveFilterCol(activeFilterCol ? null : 'type')}
                  className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 cursor-pointer shadow-2xs shrink-0"
                  title="Filter columns"
                >
                  <Filter className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-x-auto min-h-0">
              <table className="w-full text-left text-xs border-collapse min-w-[760px] lg:min-w-full">
                <thead className="bg-slate-50/80 text-[10px] font-black text-slate-400 border-b border-slate-100 uppercase tracking-wider select-none">
                  <tr>
                    <th className="py-3 px-4 font-bold">DATE</th>
                    <th className="py-3 px-4 font-bold">TYPE</th>
                    <th className="py-3 px-4 font-bold">INVOICE/REF. NO.</th>
                    <th className="py-3 px-4 font-bold">PARTY/NAME</th>
                    <th className="py-3 px-4 font-bold text-center">QUANTITY</th>
                    <th className="py-3 px-4 font-bold text-right">PRICE/UNIT</th>
                    <th className="py-3 px-4 font-bold text-right">AMOUNT</th>
                    <th className="py-3 px-4 font-bold text-center">STATUS</th>
                    <th className="py-3 px-4 font-bold text-center">ACTIONS</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {sortedTransactions.map((tx) => {
                    const priceNum = cleanNumber(tx.price);
                    const qtyNum = Number(tx.qty || 1);
                    const amountVal = (qtyNum * priceNum).toFixed(2);

                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-medium text-slate-600 whitespace-nowrap">{tx.date}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {tx.type === 'Purchase Bill' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold text-xs bg-sky-50 text-sky-700 border border-sky-200">
                              <ShoppingCart className="w-3.5 h-3.5 text-sky-600" />
                              <span>Purchase Bill</span>
                            </span>
                          ) : tx.type === 'Sale Invoice' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold text-xs bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <FileText className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Sale Invoice</span>
                            </span>
                          ) : tx.type === 'Opening Stock' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold text-xs bg-purple-50 text-purple-700 border border-purple-200">
                              <Package className="w-3.5 h-3.5 text-purple-600" />
                              <span>Opening Stock</span>
                            </span>
                          ) : tx.type === 'Delivery Challan' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold text-xs bg-amber-50 text-amber-700 border border-amber-200">
                              <Truck className="w-3.5 h-3.5 text-amber-600" />
                              <span>Delivery Challan</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold text-xs bg-rose-50 text-rose-700 border border-rose-200">
                              <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                              <span>{tx.type}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">{tx.refNo}</td>
                        <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">{tx.name}</td>
                        <td className="py-3 px-4 font-bold text-slate-900 text-center whitespace-nowrap">{tx.qty}</td>
                        <td className="py-3 px-4 font-semibold text-slate-800 text-right whitespace-nowrap">{tx.price}</td>
                        <td className="py-3 px-4 font-bold text-slate-900 text-right whitespace-nowrap">
                          ₹ {Number(amountVal).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              tx.status === 'Completed' || tx.status === 'Paid'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 capitalize'
                                : 'bg-rose-50 text-rose-600 border border-rose-200 uppercase'
                            }`}
                          >
                            {tx.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <button
                            type="button"
                            className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {sortedTransactions.length === 0 && (
                <div className="flex flex-col items-center justify-center p-16 text-slate-400 text-xs">
                  <Package className="w-8 h-8 text-slate-300 mb-2 stroke-[1.5]" />
                  <span>No transactions found for this item</span>
                </div>
              )}
            </div>

            {/* Footer with Summaries and Pagination */}
            <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-3 text-[11px] sm:text-xs bg-slate-50/50">
              <span className="text-slate-400 font-medium">
                Showing <strong className="text-slate-700">{sortedTransactions.length}</strong> of{' '}
                <strong className="text-slate-700">{currentTransactions.length}</strong> transactions
              </span>

              <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap">
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-lg font-bold">
                  Total In: {transactionStockSummary.totalIn}
                </span>
                <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-lg font-bold">
                  Total Out: {transactionStockSummary.totalOut}
                </span>
                <span className="bg-slate-100 text-slate-800 border border-slate-300 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-lg font-black">
                  Closing Stock: {transactionStockSummary.netStock}
                </span>

                <div className="flex items-center gap-1 pl-2">
                  <button type="button" className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-400 cursor-pointer hover:bg-slate-50">
                    &lt;
                  </button>
                  <span className="px-2.5 py-1 rounded bg-[#753c8d] text-white font-bold text-xs">1</span>
                  <button type="button" className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-400 cursor-pointer hover:bg-slate-50">
                    &gt;
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Stock Details Card */}
        {activeItemTab === 'Stock Details' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Stock & Godown Breakdown</h3>
              <p className="text-xs text-slate-400 mt-0.5">Inventory distribution across physical godowns & warehouses</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 font-semibold block mb-1">Opening Stock</span>
                <strong className="text-base font-black text-slate-800">{selectedProduct.openingStock ?? 0} {selectedProduct.unit || 'Pcs'}</strong>
                <span className="text-[10px] text-slate-400 block mt-1">As of {selectedProduct.asOfDate || (selectedProduct.createdAt ? String(selectedProduct.createdAt).slice(0, 10) : '-')}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 font-semibold block mb-1">Low Stock Alert Level</span>
                <strong className="text-base font-black text-amber-600">{selectedProduct.minStock || 0} {selectedProduct.unit || 'Pcs'}</strong>
                <span className="text-[10px] text-slate-400 block mt-1">Triggers low stock alert in dashboard</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 font-semibold block mb-1">Location / Shelf</span>
                <strong className="text-base font-black text-slate-800">{selectedProduct.location || '-'}</strong>
                <span className="text-[10px] text-slate-400 block mt-1">Physical warehouse bin location</span>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[480px]">
                <thead className="bg-slate-50 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Godown Name</th>
                    <th className="py-2.5 px-4 text-center">Available Stock</th>
                    <th className="py-2.5 px-4 text-right">Stock Value</th>
                    <th className="py-2.5 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {availableGodowns.map((gName) => {
                    const gQty = gName === 'All Godowns' ? currentStockQty : selectedProduct.godownStock?.[gName] ?? (gName.includes('Main') ? currentStockQty : 0);
                    const gVal = (gQty * salePriceNum).toFixed(2);
                    return (
                      <tr key={gName} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-bold text-slate-800">{gName}</td>
                        <td className="py-2.5 px-4 text-center font-bold text-slate-900">{gQty} {selectedProduct.unit || 'Pcs'}</td>
                        <td className="py-2.5 px-4 text-right font-bold text-slate-900">₹ {Number(gVal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        <td className="py-2.5 px-4 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Available
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Pricing Card */}
        {activeItemTab === 'Pricing' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Pricing & Tax Structure</h3>
              <p className="text-xs text-slate-400 mt-0.5">Commercial rates, wholesale pricing, and tax slabs</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-emerald-50/40 border border-emerald-200">
                <span className="text-emerald-700 font-semibold block mb-1">Sale Price (Excl. Tax)</span>
                <strong className="text-xl font-black text-emerald-700">₹ {salePriceNum.toFixed(2)}</strong>
                <span className="text-[10px] text-emerald-600 block mt-1">Default POS & Invoicing rate</span>
              </div>

              <div className="p-4 rounded-xl bg-blue-50/40 border border-blue-200">
                <span className="text-blue-700 font-semibold block mb-1">Purchase Price (Excl. Tax)</span>
                <strong className="text-xl font-black text-blue-700">₹ {purchasePriceNum.toFixed(2)}</strong>
                <span className="text-[10px] text-blue-600 block mt-1">Procurement & vendor inward cost</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 font-semibold block mb-1">{settingsStorage.getSetting('mrpLabel', 'MRP')}</span>
                <strong className="text-xl font-black text-slate-800">
                  {selectedProduct.mrp ? `₹ ${Number(selectedProduct.mrp).toFixed(2)}` : '-'}
                </strong>
                <span className="text-[10px] text-slate-400 block mt-1">Maximum Retail Price printed</span>
              </div>

              <div className="p-4 rounded-xl bg-purple-50/40 border border-purple-200">
                <span className="text-purple-700 font-semibold block mb-1">GST Tax Rate</span>
                <strong className="text-xl font-black text-purple-700">{typeof selectedProduct.taxRate === 'number' ? `${selectedProduct.taxRate}% GST` : (selectedProduct.taxRate || '-')}</strong>
                <span className="text-[10px] text-purple-600 block mt-1">{cleanNumber(selectedProduct.taxRate) > 0 ? `CGST ${cleanNumber(selectedProduct.taxRate) / 2}% + SGST ${cleanNumber(selectedProduct.taxRate) / 2}% (or IGST ${cleanNumber(selectedProduct.taxRate)}%)` : 'No GST on this item'}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-2">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 font-bold block mb-1">Wholesale Pricing</span>
                <p className="text-slate-700">
                  Wholesale Rate: <strong className="font-bold">{selectedProduct.wholesalePrice ? `₹ ${cleanNumber(selectedProduct.wholesalePrice).toFixed(2)}` : '-'}</strong>
                </p>
                <p className="text-slate-500 text-[11px] mt-1">
                  Applies when quantity exceeds: <strong className="font-bold text-slate-700">{selectedProduct.minWholesaleQty || 0} {selectedProduct.unit || 'Pcs'}</strong>
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 font-bold block mb-1">Gross Profit Margin</span>
                <p className="text-slate-700">
                  Gross Profit per unit: <strong className="font-bold text-emerald-600">₹ {(salePriceNum - purchasePriceNum).toFixed(2)}</strong>
                </p>
                <p className="text-slate-500 text-[11px] mt-1">
                  Margin: <strong className="font-bold text-emerald-700">{purchasePriceNum > 0 ? (((salePriceNum - purchasePriceNum) / salePriceNum) * 100).toFixed(1) : 0}%</strong>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Barcode & Labels Card */}
        {activeItemTab === 'Barcode & Labels' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Barcode & Product Labels</h3>
              <p className="text-xs text-slate-400 mt-0.5">Standard GS1 / Code 128 barcode stickers for retail POS scanning</p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-6 p-6 rounded-2xl bg-slate-50 border border-slate-200">
              {/* Live Rendered Barcode */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center">
                <svg ref={barcodeRef} className="max-w-full" />
                <div className="text-[11px] font-bold text-slate-700 mt-1 uppercase">{selectedProduct.name}</div>
                <div className="text-[10px] text-slate-500 font-bold">MRP: {selectedProduct.mrp ? `₹ ${Number(selectedProduct.mrp).toFixed(2)}` : '-'}</div>
              </div>

              <div className="space-y-3 flex-1 text-xs">
                <div>
                  <span className="text-slate-400 font-semibold block">Barcode Value / SKU</span>
                  <span className="text-sm font-mono font-bold text-slate-900">{selectedProduct.barcode || selectedProduct.code || selectedProduct.itemCode || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">Symbology</span>
                  <span className="font-medium text-slate-700">Code 128 Auto / EAN-13 Compatible</span>
                </div>
                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold px-4 py-2 rounded-xl flex items-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print Barcode Stickers</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Notes Card */}
        {activeItemTab === 'Notes' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Notes & Attributes</h3>
              <p className="text-xs text-slate-400 mt-0.5">Extended specification, batch details, and internal remarks</p>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 font-bold block mb-1">Item Description</span>
                <p className="text-slate-700 leading-relaxed">{selectedProduct.description || '-'}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Batch Number</span>
                  <span className="font-bold text-slate-800">{selectedProduct.batchNo || '-'}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Serial Number</span>
                  <span className="font-bold text-slate-800">{selectedProduct.serialNo || '-'}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Expiry Date</span>
                  <span className="font-bold text-slate-800">{selectedProduct.expDate || '-'}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Mfg Date</span>
                  <span className="font-bold text-slate-800">{selectedProduct.mfgDate || '-'}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 6: History Card */}
        {activeItemTab === 'History' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Audit Trail & Timeline</h3>
              <p className="text-xs text-slate-400 mt-0.5">Complete record of stock adjustments, creations, and edits</p>
            </div>

            <div className="relative pl-6 border-l-2 border-purple-200 space-y-6 text-xs">
              {sortedHistory.map((t) => (
                <div key={t.id} className="relative">
                  <div className="w-3 h-3 bg-purple-700 rounded-full absolute -left-[31px] top-1 border-2 border-white" />
                  <span className="text-slate-400 text-[10px] font-medium block">{t.date || '-'}</span>
                  <strong className="text-slate-800 font-bold block">{t.type}{t.refNo && !t.isOpeningStock ? ` (${t.refNo})` : ''}</strong>
                  <p className="text-slate-500 mt-0.5">
                    {t.qty} {selectedProduct.unit || ''}{t.name && !t.isOpeningStock ? ` · ${t.name}` : ''}{t.price ? ` · ${t.price}` : ''}
                  </p>
                </div>
              ))}
              {sortedHistory.length === 0 && <p className="text-slate-400">No stock movements yet.</p>}
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}