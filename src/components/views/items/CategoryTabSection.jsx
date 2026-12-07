import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Edit2,
  FileText,
  Folder,
  Home,
  Layers,
  MoreVertical,
  Package,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { printReport, tableDocument } from '../../../documents/documentService';
import { cleanNumber } from '../../../utils/itemsStorage';

function getItemThumbnail(item) {
  if (item?.image && typeof item.image === 'string' && item.image.trim()) {
    return item.image;
  }
  return null;
}

function getCategoryThumbnail(cat) {
  if (cat?.image && typeof cat.image === 'string' && cat.image.trim()) {
    return cat.image;
  }
  return null;
}

export default function CategoryTabSection({
  categories = [],
  selectedCategoryId,
  setSelectedCategoryId,
  products = [],
  services = [],
  setCategoryForm,
  setServiceForm,
  setEditingItem,
  setModalType,
  dropdownOpenId,
  setDropdownOpenId,
  handleDeleteCategory,
  handleOpenAddProduct,
  handleOpenEditProduct,
  handleDeleteProduct,
  handleDeleteService,
  handleMoveItemsToCategory,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
}) {
  const [categorySearch, setCategorySearch] = useState('');
  const [mobileView, setMobileView] = useState('list');
  const [categoryFilterType, setCategoryFilterType] = useState('All');
  const [isCategoryFilterDropdownOpen, setIsCategoryFilterDropdownOpen] = useState(false);
  const [activeCategoryTab, setActiveCategoryTab] = useState('Items in Category');
  const [itemSearchInCat, setItemSearchInCat] = useState('');
  const [itemStockFilter, setItemStockFilter] = useState('All Stock');
  const [isStockFilterDropdownOpen, setIsStockFilterDropdownOpen] = useState(false);

  // Dropdown states
  const [isMoreActionsOpen, setIsMoreActionsOpen] = useState(false);
  const [rowActionOpenId, setRowActionOpenId] = useState(null);

  // Move Modal states
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const [moveSearchQuery, setMoveSearchQuery] = useState('');
  const [selectedProductIdsToMove, setSelectedProductIdsToMove] = useState(new Set());

  // Category Notes state with persistent storage
  const [categoryNotes, setCategoryNotes] = useState('');
  const [isNotesSaved, setIsNotesSaved] = useState(false);

  // Helper matching functions
  const isNotInAnyCategory = useCallback((p) => {
    if (!p) return true;
    const cats =
      Array.isArray(p.categories) && p.categories.length > 0
        ? p.categories.filter(Boolean)
        : typeof p.category === 'string' && p.category.trim()
        ? p.category.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
    return cats.length === 0;
  }, []);

  const itemMatchesCategory = useCallback((p, catName) => {
    if (!p || !catName) return false;
    const target = catName.trim().toLowerCase();
    if (Array.isArray(p.categories) && p.categories.length > 0) {
      if (p.categories.some((c) => c && c.trim().toLowerCase() === target)) return true;
    }
    if (typeof p.category === 'string') {
      const parts = p.category.split(',').map((s) => s.trim().toLowerCase());
      if (parts.includes(target)) return true;
    }
    if (target === 'general') {
      return isNotInAnyCategory(p);
    }
    return false;
  }, [isNotInAnyCategory]);

  // Combine Products and Services so both appear inside Category counts, tables, and Move Items modal
  const allCatalogItems = useMemo(() => {
    const safeProducts = Array.isArray(products)
      ? products.filter(Boolean).map((p) => ({
          ...p,
          itemType: p.itemType || 'Product',
          _isService: String(p.itemType || p.type || '').toLowerCase() === 'service',
        }))
      : [];
    const safeServices = Array.isArray(services)
      ? services.filter(Boolean).map((s) => ({
          ...s,
          itemType: 'Service',
          _isService: true,
          salesPrice: s.salesPrice ?? s.salePrice ?? s.price ?? s.rate ?? 0,
        }))
      : [];
    const seenIds = new Set(safeProducts.map((p) => String(p.id)));
    return [...safeProducts, ...safeServices.filter((s) => !seenIds.has(String(s.id)))];
  }, [products, services]);

  const getItemCount = useCallback(
    (cat) => {
      if (!cat) return 0;
      if (cat.id === 'not_in_any' || cat.name === 'Items not in any Category') {
        return allCatalogItems.filter(isNotInAnyCategory).length;
      }
      return allCatalogItems.filter((p) => itemMatchesCategory(p, cat.name)).length;
    },
    [allCatalogItems, isNotInAnyCategory, itemMatchesCategory]
  );

  // Safe Categories: Always ensure 'General' exists as the default category
  const safeCategories = useMemo(() => {
    const list = Array.isArray(categories) ? [...categories] : [];
    const hasGeneral = list.some(
      (c) => c && (String(c.id).toLowerCase() === 'general' || (c.name || '').trim().toLowerCase() === 'general')
    );
    if (!hasGeneral) {
      list.unshift({ id: 'general', name: 'General' });
    }
    return list;
  }, [categories]);

  // Filter Categories
  const filteredCategories = useMemo(() => {
    return safeCategories.filter((c) => {
      const matchesSearch = (c.name || '').toLowerCase().includes(categorySearch.toLowerCase());
      if (!matchesSearch) return false;

      if (categoryFilterType === 'With Items') {
        return getItemCount(c) > 0;
      }
      if (categoryFilterType === 'Empty Categories') {
        return getItemCount(c) === 0;
      }
      return true;
    });
  }, [safeCategories, categorySearch, categoryFilterType, getItemCount]);

  // Selected Category Object
  const selectedCategoryObj = useMemo(() => {
    return (
      safeCategories.find((c) => String(c.id) === String(selectedCategoryId)) ||
      safeCategories[0] || { id: 'general', name: 'General' }
    );
  }, [safeCategories, selectedCategoryId]);

  const isViewingUncategorized =
    selectedCategoryObj.id === 'not_in_any' || selectedCategoryId === 'not_in_any';

  // Load persistent note for selected category
  const [prevCatId, setPrevCatId] = useState(selectedCategoryObj.id);
  if (prevCatId !== selectedCategoryObj.id) {
    setPrevCatId(selectedCategoryObj.id);
    setCategoryNotes(localStorage.getItem(`taxzilla_cat_note_${selectedCategoryObj.id}`) || '');
    setIsNotesSaved(false);
  }

  const handleSaveNotes = () => {
    localStorage.setItem(`taxzilla_cat_note_${selectedCategoryObj.id}`, categoryNotes);
    setIsNotesSaved(true);
    setTimeout(() => setIsNotesSaved(false), 2000);
  };

  // Items in Selected Category
  const itemsInSelectedCategory = useMemo(() => {
    if (isViewingUncategorized) {
      return allCatalogItems.filter(isNotInAnyCategory);
    }
    return allCatalogItems.filter((p) => itemMatchesCategory(p, selectedCategoryObj.name));
  }, [allCatalogItems, isViewingUncategorized, selectedCategoryObj, isNotInAnyCategory, itemMatchesCategory]);

  // Filtered Items inside Category View
  const filteredItemsInCat = useMemo(() => {
    return itemsInSelectedCategory.filter((item) => {
      if (itemSearchInCat) {
        const q = itemSearchInCat.toLowerCase();
        const matches =
          (item.name || '').toLowerCase().includes(q) ||
          (item.code || '').toLowerCase().includes(q) ||
          (item.hsn || item.sac || '').toLowerCase().includes(q);
        if (!matches) return false;
      }

      if (item._isService) {
        return itemStockFilter === 'All Stock';
      }

      const qty = cleanNumber(item.qty || 0);
      if (itemStockFilter === 'In Stock (> 0)' && qty <= 0) return false;
      if (itemStockFilter === 'Out of Stock (<= 0)' && qty > 0) return false;

      return true;
    });
  }, [itemsInSelectedCategory, itemSearchInCat, itemStockFilter]);

  // The category with its items, as a document.
  const handlePrintSummary = () => {
    const money = (v) => ({ text: `₹ ${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, align: 'right' });
    const none = { text: '—', align: 'right' };
    let total = 0;
    const rows = filteredItemsInCat.map((item) => {
      const isService = Boolean(item._isService || String(item.itemType || '').toLowerCase() === 'service');
      const sale = cleanNumber(item.salesPrice ?? item.salePrice ?? item.price ?? 0);
      const qty = isService ? 0 : cleanNumber(item.qty || 0);
      total += qty * sale;
      return [
        item.name,
        [item.code, item.sac || item.hsn || item.hsnSac].filter(Boolean).join(' / ') || '-',
        item.unit || item.unitName || (isService ? 'NOS' : 'Pcs'),
        isService ? none : money(cleanNumber(item.purchasePrice ?? 0)),
        money(sale),
        isService ? { text: 'Service', align: 'right' } : { text: String(qty), align: 'right' },
        isService ? none : money(qty * sale),
      ];
    });
    printReport(tableDocument({
      title: `Category Summary – ${selectedCategoryObj.name}`,
      documentKey: 'inventory_report',
      columns: ['Item', 'Code / HSN', 'Unit', { label: 'Purchase Price', align: 'right' }, { label: 'Sale Price', align: 'right' }, { label: 'Stock', align: 'right' }, { label: 'Stock Value', align: 'right' }],
      rows,
      footRows: [[`Total (${rows.length} items)`, '', '', '', '', '', money(total)]],
      emptyMessage: 'No items in this category.',
    })).catch((err) => alert(`The summary could not be printed: ${err?.message || 'unknown error'}`));
  };

  // Category Metrics Calculations
  const categoryMetrics = useMemo(() => {
    let totalStock = 0;
    let totalSalesValuation = 0;
    let totalPurchaseValuation = 0;
    let outOfStockCount = 0;
    let lowStockCount = 0;

    itemsInSelectedCategory.forEach((item) => {
      const q = item._isService ? 0 : cleanNumber(item.qty || 0);
      const saleP = cleanNumber(item.salesPrice ?? item.salePrice ?? item.price ?? 0);
      const purP = cleanNumber(item.purchasePrice ?? 0);
      const minStock = cleanNumber(item.minStock ?? 0);

      totalStock += q;
      totalSalesValuation += q * saleP;
      totalPurchaseValuation += q * purP;

      if (!item._isService) {
        if (q <= 0) {
          outOfStockCount++;
        } else if (minStock > 0 && q <= minStock) {
          lowStockCount++;
        }
      }
    });

    const avgPrice =
      itemsInSelectedCategory.length > 0
        ? totalSalesValuation / (totalStock || itemsInSelectedCategory.length)
        : 0;

    const grossMargin =
      totalSalesValuation > 0
        ? ((totalSalesValuation - totalPurchaseValuation) / totalSalesValuation) * 100
        : 0;

    return {
      totalStock,
      totalSalesValuation,
      totalPurchaseValuation,
      outOfStockCount,
      lowStockCount,
      avgPrice,
      grossMargin,
    };
  }, [itemsInSelectedCategory]);

  // Thumbnail for hero card
  const heroCategoryThumb = getCategoryThumbnail(selectedCategoryObj);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.dropdown-container')) {
        setIsMoreActionsOpen(false);
        setIsCategoryFilterDropdownOpen(false);
        setIsStockFilterDropdownOpen(false);
        setRowActionOpenId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Candidate products & services for Move Modal
  const candidateProducts = useMemo(() => {
    const q = moveSearchQuery.trim().toLowerCase();
    return allCatalogItems.filter((p) => {
      const matchesSearch =
        !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.code && p.code.toLowerCase().includes(q)) ||
        (p._isService && 'service'.includes(q));
      return matchesSearch;
    });
  }, [allCatalogItems, moveSearchQuery]);

  const handleToggleSelectProduct = (id) => {
    setSelectedProductIdsToMove((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const movableCandidates = useMemo(
    () => candidateProducts.filter((p) => !itemMatchesCategory(p, selectedCategoryObj.name)),
    [candidateProducts, itemMatchesCategory, selectedCategoryObj]
  );

  const handleSelectAllCandidates = () => {
    if (movableCandidates.length > 0 && selectedProductIdsToMove.size === movableCandidates.length) {
      setSelectedProductIdsToMove(new Set());
    } else {
      setSelectedProductIdsToMove(new Set(movableCandidates.map((p) => p.id)));
    }
  };

  const handleConfirmMove = () => {
    if (selectedProductIdsToMove.size === 0) return;
    if (handleMoveItemsToCategory) {
      handleMoveItemsToCategory(Array.from(selectedProductIdsToMove), selectedCategoryObj.name);
    }
    setIsMoveModalOpen(false);
    setSelectedProductIdsToMove(new Set());
  };

  const handleOpenAddProductFromCategory = () => {
    if (typeof handleOpenAddProduct !== 'function') return;
    const presetCategory = isViewingUncategorized
      ? 'General'
      : selectedCategoryObj?.name || 'General';
    handleOpenAddProduct(presetCategory);
  };

  return (
    <div className="flex-1 flex h-full min-h-0 gap-3 lg:gap-4 overflow-hidden relative">
      {/* ============================================================== */}
      {/* 1. LEFT CATEGORIES SIDEBAR                                     */}
      {/* ============================================================== */}
      <div className={`h-full ${mobileView === 'list' ? 'flex w-full' : 'hidden'} md:flex md:w-72 lg:w-80 xl:w-88 2xl:w-96 bg-white border border-slate-200/90 rounded-2xl flex-col shadow-xs min-h-0 overflow-hidden shrink-0`}>
        {/* Top Header with Title and '+ Add Category' Button */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-white">
          <h2 className="text-base font-extrabold text-slate-900 tracking-tight">Categories</h2>
          <button
            type="button"
            onClick={() => {
              setCategoryForm({ name: '' });
              setEditingItem(null);
              setModalType('ADD_CATEGORY');
            }}
            className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-3.5 py-2 rounded-xl shadow-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Category</span>
          </button>
        </div>

        {/* Search Categories Input Box */}
        <div className="p-3 pb-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search categories..."
              value={categorySearch}
              onChange={(e) => setCategorySearch(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-purple-500 focus:bg-white transition placeholder:text-slate-400"
            />
          </div>
        </div>

        {/* Filter Dropdown Pill */}
        <div className="px-3 pb-3 relative dropdown-container">
          <button
            type="button"
            onClick={() => setIsCategoryFilterDropdownOpen(!isCategoryFilterDropdownOpen)}
            className="w-full flex items-center justify-between bg-white hover:bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer shadow-2xs"
          >
            <span className="truncate">Filter: {categoryFilterType}</span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${
                isCategoryFilterDropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isCategoryFilterDropdownOpen && (
            <div className="absolute left-3 right-3 top-11 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1.5 text-xs">
              {['All', 'With Items', 'Empty Categories'].map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => {
                    setCategoryFilterType(filter);
                    setIsCategoryFilterDropdownOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-purple-50 cursor-pointer ${
                    categoryFilterType === filter
                      ? 'text-purple-700 font-bold bg-purple-50/60'
                      : 'text-slate-700'
                  }`}
                >
                  <span>{filter}</span>
                  {categoryFilterType === filter && <Check className="w-3.5 h-3.5 text-purple-700" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Table Header: CATEGORY & ITEMS */}
        <div className="px-4 py-2.5 text-[10px] font-black text-slate-400 bg-slate-50/80 border-y border-slate-100 flex items-center justify-between uppercase tracking-wider select-none">
          <span>CATEGORY</span>
          <span>ITEMS</span>
        </div>

        {/* Category List Rows */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100/60">
          {filteredCategories.map((cat, idx) => {
            const count = getItemCount(cat);
            const isSelected = String(cat.id) === String(selectedCategoryObj.id);
            const thumb = getCategoryThumbnail(cat);

            return (
              <div
                key={cat.id != null ? `${cat.id}-${idx}` : `cat-${idx}`}
                onClick={() => {
                  setSelectedCategoryId(cat.id);
                  setMobileView('detail');
                }}
                className={`w-full flex items-center justify-between px-4 py-3 text-xs font-semibold text-left transition cursor-pointer relative ${
                  isSelected
                    ? 'bg-[#f5effb] text-slate-900 border-l-4 border-[#753c8d]'
                    : 'hover:bg-slate-50/80 text-slate-700'
                }`}
              >
                {/* Thumbnail / Icon & Category Name */}
                <div className="flex items-center gap-3 truncate pr-2">
                  <div className="w-9 h-9 rounded-lg overflow-hidden bg-purple-50/80 border border-purple-100/80 shrink-0 flex items-center justify-center shadow-2xs">
                    {thumb ? (
                      <img src={thumb} alt={cat.name} className="w-full h-full object-cover" />
                    ) : (
                      <Folder className="w-4 h-4 text-purple-600" />
                    )}
                  </div>
                  <div className="truncate">
                    <div className="font-bold text-xs text-slate-900 uppercase truncate">
                      {cat.name}
                    </div>
                    <div className="text-[10px] text-slate-400 font-medium">
                      {count} {count === 1 ? 'Product' : 'Products'}
                    </div>
                  </div>
                </div>

                {/* Items Pill & Three-dots Action Menu */}
                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      count > 0 ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {count}
                  </span>

                  {cat.id !== 'not_in_any' && (
                    <div className="relative dropdown-container">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDropdownOpenId(dropdownOpenId === cat.id ? null : cat.id);
                        }}
                        className="p-1 hover:bg-slate-200/60 rounded-md cursor-pointer transition text-slate-400 hover:text-slate-700"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>

                      {dropdownOpenId === cat.id && (
                        <div className="absolute right-0 top-7 w-32 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1.5 text-left text-xs animate-in fade-in duration-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingItem(cat);
                              setCategoryForm({ name: cat.name });
                              setModalType('EDIT_CATEGORY');
                              setDropdownOpenId(null);
                            }}
                            className="w-full px-3 py-1.5 hover:bg-purple-50 flex items-center gap-2 text-slate-700 font-medium cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-purple-700" /> Edit
                          </button>
                          {cat.id !== 'general' && (cat.name || '').toLowerCase() !== 'general' ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteCategory(cat.id);
                                setDropdownOpenId(null);
                              }}
                              className="w-full px-3 py-1.5 hover:bg-rose-50 flex items-center gap-2 text-rose-600 font-medium cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-600" /> Delete
                            </button>
                          ) : (
                            <div className="px-3 py-1 text-[10px] text-slate-400 italic">
                              Default category
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer showing count */}
        <div className="p-3 border-t border-slate-100 text-center text-xs font-semibold text-slate-400 bg-slate-50/50">
          Showing {filteredCategories.length} {filteredCategories.length === 1 ? 'category' : 'categories'}
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. RIGHT CATEGORY MAIN DETAIL AREA                             */}
      {/* ============================================================== */}
      <div className={`h-full flex-1 min-w-0 ${mobileView === 'detail' ? 'flex w-full' : 'hidden'} md:flex flex-col min-h-0 overflow-y-auto space-y-4 pr-1`}>
        {/* Top Breadcrumb & Actions Bar */}
        <div className="flex items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-2xl px-3 sm:px-5 py-2.5 sm:py-3 shadow-xs shrink-0">
          {/* Breadcrumb Trail */}
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold min-w-0">
            {/* Mobile Back Button */}
            <button
              type="button"
              onClick={() => setMobileView('list')}
              className="md:hidden flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer shrink-0 transition"
              title="Back to Categories"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Categories</span>
            </button>
            <Home className="w-4 h-4 text-slate-400 hidden sm:inline" />
            <span className="text-slate-500 hidden sm:inline">Items</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 hidden sm:inline" />
            <span className="text-slate-500 hidden sm:inline">Categories</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 hidden sm:inline" />
            <span className="text-slate-900 font-extrabold uppercase truncate max-w-[110px] sm:max-w-xs text-xs sm:text-sm">{selectedCategoryObj.name}</span>
            {selectedCategoryObj.id !== 'not_in_any' && (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(selectedCategoryObj);
                  setCategoryForm({ name: selectedCategoryObj.name });
                  setModalType('EDIT_CATEGORY');
                }}
                className="sm:hidden text-sky-600 hover:text-sky-700 p-1 hover:bg-sky-50 rounded-lg transition cursor-pointer shrink-0"
                title="Edit Category"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Action Buttons: Edit Category, Move Items, Add Item */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {selectedCategoryObj.id !== 'not_in_any' && (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(selectedCategoryObj);
                  setCategoryForm({ name: selectedCategoryObj.name });
                  setModalType('EDIT_CATEGORY');
                }}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50/50 hover:bg-sky-100 text-sky-700 font-bold text-xs transition cursor-pointer shadow-2xs"
              >
                <Edit2 className="w-3.5 h-3.5 text-sky-600" />
                <span>Edit Category</span>
              </button>
            )}

            {!isViewingUncategorized && (
              <button
                type="button"
                onClick={() => {
                  setSelectedProductIdsToMove(new Set());
                  setMoveSearchQuery('');
                  setIsMoveModalOpen(true);
                }}
                className="flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-purple-200 bg-purple-50/50 hover:bg-purple-100 text-purple-700 font-bold text-xs transition cursor-pointer shadow-2xs"
              >
                <ArrowRight className="w-3.5 h-3.5 text-purple-600" />
                <span className="hidden sm:inline">Move Items</span>
                <span className="sm:hidden">Move</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenAddProductFromCategory}
              className="flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs transition cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span className="hidden sm:inline">Add Item</span>
              <span className="sm:hidden">Item</span>
            </button>

            {/* Three Dots More Menu */}
            <div className="relative dropdown-container">
              <button
                type="button"
                onClick={() => setIsMoreActionsOpen(!isMoreActionsOpen)}
                className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 cursor-pointer shadow-2xs"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {isMoreActionsOpen && (
                <div className="absolute right-0 top-10 w-44 bg-white border border-slate-200 rounded-xl shadow-2xl z-40 py-1.5 text-xs animate-in fade-in duration-100">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreActionsOpen(false);
                      handlePrintSummary();
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-600" /> Print Summary
                  </button>

                  {selectedCategoryObj.id !== 'not_in_any' && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreActionsOpen(false);
                        handleDeleteCategory(selectedCategoryObj.id);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-rose-50 text-rose-600 font-medium cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-600" /> Delete Category
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Hero Category Overview Card */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 md:p-6 shadow-xs shrink-0">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            {/* Left Section: Photo/Icon, Name, Metadata & Description */}
            <div className="flex items-start gap-5 flex-1 min-w-0">
              {/* Category Large Image / Icon Container */}
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-gradient-to-br from-purple-50 to-indigo-50/40 border border-purple-100/80 flex items-center justify-center p-2 overflow-hidden shrink-0 shadow-2xs">
                {heroCategoryThumb ? (
                  <img
                    src={heroCategoryThumb}
                    alt={selectedCategoryObj.name}
                    className="w-full h-full object-cover rounded-xl"
                  />
                ) : (
                  <Folder className="w-12 h-12 text-purple-400 stroke-[1.5]" />
                )}
              </div>

              {/* Category Info Details */}
              <div className="space-y-2.5 flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 uppercase tracking-tight truncate">
                    {selectedCategoryObj.name}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {isViewingUncategorized ? 'System Category' : 'Active Category'}
                  </span>
                </div>

                {/* Metadata Pills: Items Count, Units, Status */}
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md font-medium border border-slate-200/60">
                    Items:{' '}
                    <strong className="font-semibold text-slate-800">
                      {itemsInSelectedCategory.length} Products
                    </strong>
                  </span>
                  <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md font-medium border border-slate-200/60">
                    Stock:{' '}
                    <strong className="font-semibold text-slate-800">
                      {categoryMetrics.totalStock} Units
                    </strong>
                  </span>
                  <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md font-medium border border-slate-200/60">
                    Type: <strong className="font-semibold text-slate-800">Inventory Group</strong>
                  </span>
                </div>

                {/* Attributes: Category ID, Scope, Tax Rule */}
                <div className="flex items-center gap-6 text-xs text-slate-500 font-medium pt-0.5 flex-wrap">
                  <div>
                    Category ID{' '}
                    <span className="text-slate-800 font-bold ml-1 font-mono">
                      {selectedCategoryObj.id}
                    </span>
                  </div>
                  <div>
                    Godowns <span className="text-slate-800 font-bold ml-1">All Godowns</span>
                  </div>
                  <div>
                    Tax Policy <span className="text-slate-800 font-bold ml-1">Item Level Tax</span>
                  </div>
                </div>

                {/* Description */}
                <p className="text-xs text-slate-500 italic pt-0.5 line-clamp-2">
                  {categoryNotes
                    ? categoryNotes.slice(0, 120) + (categoryNotes.length > 120 ? '...' : '')
                    : `Catalog category group for ${selectedCategoryObj.name} items with aggregated stock and valuation tracking.`}
                </p>
              </div>
            </div>

            {/* Right Section: Key Metrics 2x2 Grid */}
            <div className="w-full lg:w-96 bg-[#f8fafc] border border-slate-200/90 rounded-2xl p-4 sm:p-5 grid grid-cols-2 gap-4 shrink-0 shadow-2xs">
              <div>
                <div className="text-[11px] font-semibold text-slate-500 mb-0.5">
                  Total Stock Quantity
                </div>
                <div className="text-xl sm:text-2xl font-black text-emerald-600">
                  {categoryMetrics.totalStock} <span className="text-xs font-bold text-emerald-700">Units</span>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-500 mb-0.5">
                  Total Inventory Value
                </div>
                <div className="text-xl sm:text-2xl font-black text-blue-600 truncate">
                  ₹{' '}
                  {categoryMetrics.totalSalesValuation.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-500 mb-0.5">Unique Items</div>
                <div className="text-xl sm:text-2xl font-black text-slate-900">
                  {itemsInSelectedCategory.length}{' '}
                  <span className="text-xs font-semibold text-slate-400">Items</span>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-500 mb-0.5">Avg Item Price</div>
                <div className="text-xl sm:text-2xl font-black text-slate-900 truncate">
                  ₹{' '}
                  {categoryMetrics.avgPrice.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs Row */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 shrink-0">
          {[
            { id: 'Items in Category', label: 'Items in Category', icon: Package },
            { id: 'Stock Breakdown', label: 'Stock Breakdown', icon: Layers },
            { id: 'Pricing & Value', label: 'Pricing & Value', icon: Tag },
            { id: 'Category Notes', label: 'Notes', icon: StickyNote },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeCategoryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategoryTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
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

        {/* ============================================================== */}
        {/* TAB 1: ITEMS IN CATEGORY TABLE                                 */}
        {/* ============================================================== */}
        {activeCategoryTab === 'Items in Category' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden flex flex-col min-h-[380px]">
            {/* Header with Title & Filter Controls */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                  Items in {selectedCategoryObj.name}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  All inventory products assigned to this category
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                {/* Stock Status Filter Dropdown */}
                <div className="relative dropdown-container">
                  <button
                    type="button"
                    onClick={() => setIsStockFilterDropdownOpen(!isStockFilterDropdownOpen)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition cursor-pointer"
                  >
                    <span>{itemStockFilter}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  {isStockFilterDropdownOpen && (
                    <div className="absolute right-0 top-10 w-44 bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-1.5 text-xs">
                      {['All Stock', 'In Stock (> 0)', 'Out of Stock (<= 0)'].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setItemStockFilter(opt);
                            setIsStockFilterDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-purple-50 cursor-pointer ${
                            itemStockFilter === opt
                              ? 'text-purple-700 font-bold bg-purple-50/60'
                              : 'text-slate-700'
                          }`}
                        >
                          <span>{opt}</span>
                          {itemStockFilter === opt && <Check className="w-3.5 h-3.5 text-purple-700" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Search Items Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search items in category..."
                    value={itemSearchInCat}
                    onChange={(e) => setItemSearchInCat(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-purple-500 focus:bg-white transition w-48 sm:w-56"
                  />
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-x-auto min-h-0">
              <table className="w-full text-left text-xs border-collapse min-w-[800px]">
                <thead className="bg-slate-50/80 text-[10px] font-black text-slate-400 border-b border-slate-100 uppercase tracking-wider select-none">
                  <tr>
                    <th className="py-3 px-4 font-bold">ITEM</th>
                    <th className="py-3 px-4 font-bold">CODE / HSN</th>
                    <th className="py-3 px-4 font-bold text-center">UNIT</th>
                    <th className="py-3 px-4 font-bold text-right">PURCHASE PRICE</th>
                    <th className="py-3 px-4 font-bold text-right">SALE PRICE</th>
                    <th className="py-3 px-4 font-bold text-center">STOCK</th>
                    <th className="py-3 px-4 font-bold text-right">STOCK VALUE</th>
                    <th className="py-3 px-4 font-bold text-center">ACTIONS</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredItemsInCat.map((item) => {
                    const isService = Boolean(item._isService || String(item.itemType || '').toLowerCase() === 'service');
                    const priceSale = cleanNumber(item.salesPrice ?? item.salePrice ?? item.price ?? 0);
                    const pricePurchase = cleanNumber(item.purchasePrice ?? 0);
                    const qtyNum = isService ? 0 : cleanNumber(item.qty || 0);
                    const itemVal = qtyNum * priceSale;
                    const taxCodeLabel = item.sac || item.hsn || item.hsnSac;
                    const thumb = getItemThumbnail(item);

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Item Thumbnail & Name */}
                        <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0 flex items-center justify-center shadow-2xs">
                              {thumb ? (
                                <img src={thumb} alt={item.name} className="w-full h-full object-cover" />
                              ) : (
                                <Package className={`w-4 h-4 ${isService ? 'text-amber-600' : 'text-purple-600'}`} />
                              )}
                            </div>
                            <div className="truncate">
                              <span className="font-bold text-xs text-slate-900 uppercase block truncate">
                                {item.name}
                              </span>
                              <span className={`text-[10px] font-semibold ${isService ? 'text-amber-600' : 'text-slate-400'}`}>
                                {isService ? 'Service' : (item.itemType || 'Product')}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Code / HSN / SAC */}
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600">
                          {item.code || taxCodeLabel ? (
                            <div>
                              <div>{item.code || '-'}</div>
                              {taxCodeLabel && (
                                <div className="text-[10px] text-slate-400">
                                  {isService ? 'SAC' : 'HSN'}: {taxCodeLabel}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        {/* Unit */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold border border-slate-200/60">
                            {item.unit || item.unitName || (isService ? 'NOS' : 'Pcs')}
                          </span>
                        </td>

                        {/* Purchase Price */}
                        <td className="py-3 px-4 text-right font-semibold text-slate-600 whitespace-nowrap">
                          {isService ? '—' : `₹ ${pricePurchase.toFixed(2)}`}
                        </td>

                        {/* Sale Price */}
                        <td className="py-3 px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                          ₹ {priceSale.toFixed(2)}
                        </td>

                        {/* Stock */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {isService ? (
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              Service
                            </span>
                          ) : (
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                qtyNum <= 0
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-slate-100 text-slate-800 border border-slate-200/60'
                              }`}
                            >
                              {qtyNum}
                            </span>
                          )}
                        </td>

                        {/* Stock Value */}
                        <td className="py-3 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                          {isService
                            ? '—'
                            : `₹ ${itemVal.toLocaleString('en-IN', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}`}
                        </td>

                        {/* Actions Menu */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="relative inline-block dropdown-container">
                            <button
                              type="button"
                              onClick={() => setRowActionOpenId(rowActionOpenId === item.id ? null : item.id)}
                              className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <MoreVertical className="w-3.5 h-3.5" />
                            </button>

                            {rowActionOpenId === item.id && (
                              <div className="absolute right-0 top-7 w-40 bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-1.5 text-xs text-left">
                                {(isService ? (setServiceForm && setModalType && setEditingItem) : handleOpenEditProduct) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRowActionOpenId(null);
                                      if (isService) {
                                        setEditingItem(item);
                                        setServiceForm({
                                          name: item.name || '',
                                          code: item.code || '',
                                          price: String(item.salesPrice ?? item.price ?? '').replace(/[^0-9.]/g, ''),
                                          sac: item.sac || '',
                                          category: item.category || '',
                                        });
                                        setModalType('ADD_SERVICE');
                                      } else {
                                        handleOpenEditProduct(item);
                                      }
                                    }}
                                    className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-purple-50 text-slate-700 font-medium cursor-pointer"
                                  >
                                    <Edit2 className="w-3.5 h-3.5 text-purple-700" />
                                    <span>{isService ? 'Edit Service' : 'Edit Item'}</span>
                                  </button>
                                )}

                                {onNavigateToCreateSale && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRowActionOpenId(null);
                                      onNavigateToCreateSale(item);
                                    }}
                                    className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-emerald-50 text-slate-700 font-medium cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Sale Invoice</span>
                                  </button>
                                )}

                                {onNavigateToCreatePurchase && !isService && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRowActionOpenId(null);
                                      onNavigateToCreatePurchase(item);
                                    }}
                                    className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-sky-50 text-slate-700 font-medium cursor-pointer"
                                  >
                                    <ShoppingCart className="w-3.5 h-3.5 text-sky-600" />
                                    <span>Purchase Bill</span>
                                  </button>
                                )}

                                {(isService ? handleDeleteService : handleDeleteProduct) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRowActionOpenId(null);
                                      if (isService) {
                                        handleDeleteService(item.id);
                                      } else {
                                        handleDeleteProduct(item.id);
                                      }
                                    }}
                                    className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-rose-50 text-rose-600 font-medium cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                    <span>{isService ? 'Delete Service' : 'Delete Item'}</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filteredItemsInCat.length === 0 && (
                <div className="flex flex-col items-center justify-center p-16 text-slate-400 text-xs">
                  <Package className="w-10 h-10 text-slate-300 mb-2 stroke-[1.5]" />
                  <span className="font-bold text-slate-700">No items found in this category</span>
                  <span className="text-slate-400 mt-1">
                    Click "Add Item" to add a new product or "Move Items" to assign existing ones.
                  </span>
                </div>
              )}
            </div>

            {/* Footer with Summaries and Pagination */}
            <div className="px-5 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs bg-slate-50/50">
              <span className="text-slate-400 font-medium">
                Showing <strong className="text-slate-700">{filteredItemsInCat.length}</strong> of{' '}
                <strong className="text-slate-700">{itemsInSelectedCategory.length}</strong> items
              </span>

              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="bg-sky-50 text-sky-700 border border-sky-200 px-3 py-1 rounded-lg font-bold">
                  Total Items: {itemsInSelectedCategory.length}
                </span>
                <span className="bg-rose-50 text-rose-700 border border-rose-200 px-3 py-1 rounded-lg font-bold">
                  Total Stock: {categoryMetrics.totalStock}
                </span>
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-lg font-bold">
                  Total Value: ₹{' '}
                  {categoryMetrics.totalSalesValuation.toLocaleString('en-IN', {
                    maximumFractionDigits: 0,
                  })}
                </span>

                <div className="flex items-center gap-1 pl-2">
                  <button
                    type="button"
                    className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-400 cursor-pointer hover:bg-slate-50"
                  >
                    &lt;
                  </button>
                  <span className="px-2.5 py-1 rounded bg-[#753c8d] text-white font-bold text-xs">1</span>
                  <button
                    type="button"
                    className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-400 cursor-pointer hover:bg-slate-50"
                  >
                    &gt;
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2: STOCK BREAKDOWN                                         */}
        {/* ============================================================== */}
        {activeCategoryTab === 'Stock Breakdown' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Category Stock Breakdown</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Overview of inventory levels and health across {selectedCategoryObj.name} products
              </p>
            </div>

            {/* Metric Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1">
                  <span>In-Stock Products</span>
                  <Package className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-black text-slate-900">
                  {itemsInSelectedCategory.length - categoryMetrics.outOfStockCount}
                </div>
                <span className="text-[11px] text-emerald-600 font-semibold">Available for sale</span>
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1">
                  <span>Low Stock Warning</span>
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                </div>
                <div className="text-2xl font-black text-amber-600">{categoryMetrics.lowStockCount}</div>
                <span className="text-[11px] text-amber-600 font-semibold">Below min threshold</span>
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1">
                  <span>Out of Stock</span>
                  <AlertTriangle className="w-4 h-4 text-rose-500" />
                </div>
                <div className="text-2xl font-black text-rose-600">{categoryMetrics.outOfStockCount}</div>
                <span className="text-[11px] text-rose-600 font-semibold">Needs replenishment</span>
              </div>
            </div>

            {/* Product Share Breakdown */}
            <div className="border border-slate-200 rounded-xl p-5 bg-white space-y-4">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                Inventory Share by Item
              </h4>
              <div className="space-y-3">
                {itemsInSelectedCategory.map((item) => {
                  const qty = cleanNumber(item.qty || 0);
                  const sharePct =
                    categoryMetrics.totalStock > 0
                      ? Math.round((qty / categoryMetrics.totalStock) * 100)
                      : 0;

                  return (
                    <div key={item.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-800 uppercase">{item.name}</span>
                        <span className="text-slate-500">
                          {qty} Units ({sharePct}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-[#753c8d] h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(sharePct, 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: PRICING & VALUE                                         */}
        {/* ============================================================== */}
        {activeCategoryTab === 'Pricing & Value' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Valuation & Profit Margins</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Financial valuation and markup analytics for this category
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40">
                <div className="text-xs font-bold text-blue-700 mb-1">Total Sales Valuation</div>
                <div className="text-2xl font-black text-blue-900">
                  ₹{' '}
                  {categoryMetrics.totalSalesValuation.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
                <div className="text-[11px] text-blue-600 mt-1">Based on retail selling prices</div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="text-xs font-bold text-slate-700 mb-1">Total Purchase Cost</div>
                <div className="text-2xl font-black text-slate-900">
                  ₹{' '}
                  {categoryMetrics.totalPurchaseValuation.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">Based on acquisition costs</div>
              </div>

              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40">
                <div className="text-xs font-bold text-emerald-700 mb-1">Est. Gross Profit Margin</div>
                <div className="text-2xl font-black text-emerald-700">
                  {categoryMetrics.grossMargin.toFixed(1)}%
                </div>
                <div className="text-[11px] text-emerald-600 mt-1">Potential gross profitability</div>
              </div>
            </div>

            {/* Quick Price List Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-800 uppercase tracking-wide">
                Product Pricing Comparison
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50/80 text-[10px] font-black text-slate-400 border-b border-slate-100 uppercase">
                  <tr>
                    <th className="py-2.5 px-4">ITEM</th>
                    <th className="py-2.5 px-4 text-right">PURCHASE PRICE</th>
                    <th className="py-2.5 px-4 text-right">SALE PRICE</th>
                    <th className="py-2.5 px-4 text-right">MARKUP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {itemsInSelectedCategory.map((item) => {
                    const sp = cleanNumber(item.salesPrice ?? item.salePrice ?? 0);
                    const pp = cleanNumber(item.purchasePrice ?? 0);
                    const markup = pp > 0 ? (((sp - pp) / pp) * 100).toFixed(1) : '-';

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-4 font-bold text-slate-800 uppercase">{item.name}</td>
                        <td className="py-2.5 px-4 text-right text-slate-600 font-mono">₹ {pp.toFixed(2)}</td>
                        <td className="py-2.5 px-4 text-right font-bold text-slate-900 font-mono">
                          ₹ {sp.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-emerald-700">{markup}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 4: CATEGORY NOTES                                          */}
        {/* ============================================================== */}
        {activeCategoryTab === 'Category Notes' && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Category Remarks & Notes</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Internal notes, vendor agreements, and handling specifications for this category
              </p>
            </div>

            <textarea
              rows={6}
              value={categoryNotes}
              onChange={(e) => setCategoryNotes(e.target.value)}
              placeholder="Write any category notes, instructions, vendor guidelines or remarks here..."
              className="w-full p-4 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-purple-500 focus:bg-white transition bg-slate-50/50 resize-y leading-relaxed"
            />

            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">
                {isNotesSaved ? (
                  <span className="text-emerald-600 font-bold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Notes saved successfully!
                  </span>
                ) : (
                  'Notes are stored persistently for this category.'
                )}
              </span>

              <button
                type="button"
                onClick={handleSaveNotes}
                className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-4 py-2 rounded-xl transition cursor-pointer shadow-xs"
              >
                Save Notes
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* 3. MOVE ITEMS TO CATEGORY MODAL                                */}
      {/* ============================================================== */}
      {isMoveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in duration-150">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div>
                <h3 className="text-sm font-black text-slate-900">Move Items to Category</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Target category: <strong className="text-[#753c8d]">{selectedCategoryObj.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMoveModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search and Candidate Items */}
            <div className="p-4 space-y-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search items by name or code..."
                  value={moveSearchQuery}
                  onChange={(e) => setMoveSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs outline-none focus:bg-white focus:border-[#753c8d] transition"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span>Select products or services to add to this category:</span>
                <button
                  type="button"
                  onClick={handleSelectAllCandidates}
                  className="text-xs font-bold text-[#753c8d] hover:underline cursor-pointer"
                >
                  {movableCandidates.length > 0 && selectedProductIdsToMove.size === movableCandidates.length
                    ? 'Deselect All'
                    : 'Select All'}
                </button>
              </div>

              <div className="max-h-64 overflow-y-auto border border-slate-200/90 rounded-xl divide-y divide-slate-100">
                {candidateProducts.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No matching products or services found
                  </div>
                ) : (
                  candidateProducts.map((p) => {
                    const isAlreadyIn = itemMatchesCategory(p, selectedCategoryObj.name);
                    const isChecked = selectedProductIdsToMove.has(p.id) || isAlreadyIn;
                    const isService = Boolean(p._isService || String(p.itemType || '').toLowerCase() === 'service');
                    const serviceRate = cleanNumber(p.salesPrice ?? p.salePrice ?? p.price ?? 0);
                    const thumb = getItemThumbnail(p);

                    return (
                      <label
                        key={p.id}
                        className={`flex items-center justify-between px-3 py-2.5 text-xs cursor-pointer hover:bg-slate-50 transition ${
                          isAlreadyIn ? 'bg-purple-50/40 text-slate-600' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={isAlreadyIn}
                            onChange={() => handleToggleSelectProduct(p.id)}
                            className="rounded border-slate-300 text-[#753c8d] focus:ring-0 cursor-pointer"
                          />
                          <div className="w-7 h-7 rounded-md overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center">
                            {thumb ? (
                              <img src={thumb} alt={p.name} className="w-full h-full object-cover" />
                            ) : (
                              <Package className={`w-3.5 h-3.5 ${isService ? 'text-amber-600' : 'text-slate-400'}`} />
                            )}
                          </div>
                          <div className="truncate">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-800 truncate uppercase">
                                {p.name}
                              </span>
                              {isService && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-bold uppercase shrink-0">
                                  Service
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400">
                              Current: {p.category || (isService ? 'Services' : 'None')}
                            </span>
                          </div>
                        </div>

                        <div className="text-right shrink-0 pl-2">
                          {isAlreadyIn ? (
                            <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                              Already in
                            </span>
                          ) : isService ? (
                            <span className="text-xs text-slate-600 font-mono font-bold">
                              ₹ {serviceRate.toFixed(2)}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-600 font-mono font-bold">
                              Qty: {p.qty || 0}
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                <strong className="text-slate-800">{selectedProductIdsToMove.size}</strong> item(s)
                selected
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsMoveModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={selectedProductIdsToMove.size === 0}
                  onClick={handleConfirmMove}
                  className="px-4 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#632d78] disabled:opacity-50 text-white rounded-xl transition shadow-xs cursor-pointer"
                >
                  Move Selected Items
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
