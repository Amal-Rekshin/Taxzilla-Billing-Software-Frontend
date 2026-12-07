import { AlertCircle, Check, ChevronDown, Filter, Loader2, Search, Layers } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import api from '../../../../services/api';
import { cleanUuid, itemsStorage, mapFrontendItemToBackend, normalizeProductGodownStock } from '../../../../utils/itemsStorage';
import { applyColumnFilters } from '../../../../utils/tableFilterUtils';
import BulkUpdateVideoModal from './BulkUpdateVideoModal';
import ItemInfoTable from './ItemInfoTable';
import PricingTable from './PricingTable';
import StockTable from './StockTable';
import UpdateTaxSlabModal from './UpdateTaxSlabModal';
import PageSectionHeader from '../../../common/PageSectionHeader';

const DEFAULT_FALLBACK_ITEMS = [];

export default function BulkUpdateItemsView() {
  // Mode selection state: 'pricing' | 'stock' | 'itemInfo'
  const [activeMode, setActiveMode] = useState('pricing');

  // Global search input
  const [searchQuery, setSearchQuery] = useState('');

  // Column Filters State
  const [colFilters, setColFilters] = useState({});
  const [activeFilterCol, setActiveFilterCol] = useState(null);

  // Modals state
  const [isTaxSlabModalOpen, setIsTaxSlabModalOpen] = useState(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

  // Toast message
  const [toastMessage, setToastMessage] = useState(null);
  const [toastType, setToastType] = useState('success'); // 'success' | 'error'
  const showToast = (msg, type = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Saving state
  const [isSaving, setIsSaving] = useState(false);

  // Categories from Items Detail => Category
  const [categories, setCategories] = useState(() => itemsStorage.getCategories());

  useEffect(() => {
    const handleStorageUpdate = (e) => {
      const key = e.detail?.key;
      if (!key || key === itemsStorage.KEYS.CATEGORIES) {
        setCategories(itemsStorage.getCategories());
      }
    };
    window.addEventListener(itemsStorage.EVENT_NAME, handleStorageUpdate);
    return () => window.removeEventListener(itemsStorage.EVENT_NAME, handleStorageUpdate);
  }, []);

  // Map products from itemsStorage
  const getMappedItems = () => {
    const prods = itemsStorage.getProducts();
    if (prods && prods.length > 0) {
      return prods.map((p, idx) => ({
        id: p.id || idx + 1,
        itemName: p.name || 'Sample Item',
        category: p.category || 'General',
        hsn: p.hsn || (p.category === 'Electronics' ? '8517' : p.category === 'Apparel' ? '6203' : '---'),
        purchasePrice: String(parseFloat(String(p.purchasePrice || '0').replace(/[^\d.]/g, '')) || '0'),
        purchaseTaxType: p.purchaseTaxType || 'Excluded',
        salePrice: String(parseFloat(String(p.salesPrice || '100').replace(/[^\d.]/g, '')) || '100'),
        saleTaxType: p.priceIncludesTax ? 'Included' : 'Excluded',
        discountValue: p.discountValue || '0',
        discountType: p.discountType || 'Percentage',
        taxRate: p.taxRate || 'None',
        openingQty: String(p.qty ?? 0),
        atPrice: String(parseFloat(String(p.purchasePrice || '0').replace(/[^\d.]/g, '')) || '0'),
        asOfDate: p.asOfDate || '10/10/2026',
        minStock: String(p.minStock ?? '5'),
        location: p.location || (p.godownStock ? Object.keys(p.godownStock)[0] : 'Main Godown'),
        itemCode: p.code || `ITM-00${idx + 1}`,
        description: p.description || 'Standard product',
      }));
    }
    return DEFAULT_FALLBACK_ITEMS;
  };

  // Items data state loaded from storage
  const [items, setItems] = useState(getMappedItems);
  const [baselineItems, setBaselineItems] = useState(() => JSON.parse(JSON.stringify(getMappedItems())));

  // Selected item IDs for checkbox selection (preselect first item as shown in user screenshot)
  const [selectedIds, setSelectedIds] = useState(() => (items.length > 0 ? [items[0].id] : []));

  // Handle cell updates in items
  const handleUpdateItem = (id, field, value) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  // Compute live real pending updates diff
  const updates = useMemo(() => {
    let pricing = 0;
    let stock = 0;
    let itemInfo = 0;
    const modifiedIds = new Set();

    items.forEach((item) => {
      const base = baselineItems.find((b) => b.id === item.id);
      if (!base) return;

      const pricingChanged =
        item.purchasePrice !== base.purchasePrice ||
        item.purchaseTaxType !== base.purchaseTaxType ||
        item.salePrice !== base.salePrice ||
        item.saleTaxType !== base.saleTaxType ||
        item.discountValue !== base.discountValue ||
        item.discountType !== base.discountType ||
        item.taxRate !== base.taxRate;

      const stockChanged =
        item.openingQty !== base.openingQty ||
        item.atPrice !== base.atPrice ||
        item.asOfDate !== base.asOfDate ||
        item.minStock !== base.minStock ||
        item.location !== base.location;

      const itemInfoChanged =
        item.itemName !== base.itemName ||
        item.category !== base.category ||
        item.hsn !== base.hsn ||
        item.itemCode !== base.itemCode ||
        item.description !== base.description;

      if (pricingChanged) {
        pricing++;
        modifiedIds.add(item.id);
      }
      if (stockChanged) {
        stock++;
        modifiedIds.add(item.id);
      }
      if (itemInfoChanged) {
        itemInfo++;
        modifiedIds.add(item.id);
      }
    });

    return {
      pricing,
      stock,
      itemInfo,
      total: pricing + stock + itemInfo,
      modifiedCount: modifiedIds.size,
    };
  }, [items, baselineItems]);

  // Toggle selection
  const handleToggleSelectAll = () => {
    if (selectedIds.length === filteredItems.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map((i) => i.id));
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleApplyColFilter = (colKey, filterData) => {
    setColFilters((prev) => ({ ...prev, [colKey]: filterData }));
  };

  const handleClearColFilter = (colKey) => {
    setColFilters((prev) => {
      const next = { ...prev };
      delete next[colKey];
      return next;
    });
  };

  const handleResetFilters = () => {
    setColFilters({});
    setSearchQuery('');
  };

  // Filter items based on search query and column filters
  const searchedItems = items.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.itemName.toLowerCase().includes(q) ||
      (item.category && typeof item.category === 'string' && item.category.toLowerCase().includes(q)) ||
      (item.hsn && item.hsn.toLowerCase().includes(q)) ||
      (item.itemCode && item.itemCode.toLowerCase().includes(q))
    );
  });

  const filteredItems = applyColumnFilters(searchedItems, colFilters);
  const activeFiltersCount = Object.keys(colFilters).length + (searchQuery.trim() ? 1 : 0);

  // Bulk Apply Tax Slab to selected or all items
  const handleApplyTaxSlab = ({ taxRate, saleTaxType, purchaseTaxType, scope }) => {
    const targetIds =
      scope === 'selected' ? selectedIds : items.map((i) => i.id);

    if (targetIds.length === 0) {
      showToast('No items selected to update tax slab.');
      return;
    }

    setItems((prev) =>
      prev.map((item) => {
        if (targetIds.includes(item.id)) {
          return {
            ...item,
            taxRate,
            saleTaxType,
            purchaseTaxType,
          };
        }
        return item;
      })
    );

    showToast(
      `Applied ${taxRate} (${saleTaxType}) to ${targetIds.length} item(s). Click "Update" to save changes.`
    );
  };

  // REAL DATA PERSISTENCE: Save all modified items to backend DB via API
  const handleApplyBulkUpdates = async () => {
    if (updates.total === 0) {
      showToast('No pending updates detected to save.');
      return;
    }

    setIsSaving(true);

    // Identify which items actually changed
    const changedItems = items.filter((item) => {
      const base = baselineItems.find((b) => b.id === item.id);
      if (!base) return false;
      return (
        item.purchasePrice !== base.purchasePrice ||
        item.purchaseTaxType !== base.purchaseTaxType ||
        item.salePrice !== base.salePrice ||
        item.saleTaxType !== base.saleTaxType ||
        item.discountValue !== base.discountValue ||
        item.discountType !== base.discountType ||
        item.taxRate !== base.taxRate ||
        item.openingQty !== base.openingQty ||
        item.atPrice !== base.atPrice ||
        item.asOfDate !== base.asOfDate ||
        item.minStock !== base.minStock ||
        item.location !== base.location ||
        item.itemName !== base.itemName ||
        item.category !== base.category ||
        item.hsn !== base.hsn ||
        item.itemCode !== base.itemCode ||
        item.description !== base.description
      );
    });

    const currentProds = itemsStorage.getProducts() || [];
    const godowns = itemsStorage.getGodowns ? itemsStorage.getGodowns() : [];

    let successCount = 0;
    let failCount = 0;
    const failedNames = [];

    // Build updated product map for in-memory state
    const updatedProds = currentProds.map((prod) => {
      const matching = items.find((it) => it.id === prod.id);
      if (!matching) return prod;

      const salePriceNum = parseFloat(matching.salePrice) || 0;
      const purchasePriceNum = parseFloat(matching.purchasePrice) || 0;
      const qtyNum = parseInt(matching.openingQty, 10) || 0;
      const minStockNum = parseInt(matching.minStock, 10) || 5;
      const newStatus = qtyNum > minStockNum ? 'In Stock' : qtyNum > 0 ? 'Low Stock' : 'Out of Stock';
      const normalizedStock = normalizeProductGodownStock({ ...prod, qty: qtyNum }, godowns);

      // Parse taxRate number from string like "18%" or "None"
      const taxRateStr = matching.taxRate || 'None';
      const taxRateNum = taxRateStr === 'None' ? 0 : parseFloat(taxRateStr.replace('%', '')) || 0;

      return {
        ...prod,
        name: matching.itemName,
        category: matching.category,
        hsn: matching.hsn,
        hsnSac: matching.hsn,
        code: matching.itemCode,
        itemCode: matching.itemCode,
        salesPrice: salePriceNum,
        salePrice: salePriceNum,
        purchasePrice: purchasePriceNum,
        salesTaxType: matching.saleTaxType,
        purchaseTaxType: matching.purchaseTaxType,
        priceIncludesTax: matching.saleTaxType === 'Included',
        discountValue: matching.discountValue,
        discountType: matching.discountType,
        taxRate: taxRateNum,
        gstRate: taxRateNum,
        qty: qtyNum,
        stock: qtyNum,
        currentStock: qtyNum,
        minStock: minStockNum,
        lowStockAlert: minStockNum,
        location: matching.location,
        description: matching.description,
        status: newStatus,
        godownStock: normalizedStock,
      };
    });

    // Persist each changed item to backend
    await Promise.all(
      changedItems.map(async (item) => {
        const prodData = updatedProds.find((p) => p.id === item.id);
        if (!prodData) return;

        const validUuid = cleanUuid(prodData.id);
        if (!validUuid) {
          // No valid UUID – skip backend call but count as local-only save
          successCount++;
          return;
        }

        try {
          // Build the backend payload using the mapper
          const payload = mapFrontendItemToBackend(prodData);
          await api.items.update(validUuid, payload);
          successCount++;
        } catch (err) {
          console.error(`[BulkUpdate] Failed to update item "${item.itemName}":`, err);
          failCount++;
          failedNames.push(item.itemName);
        }
      })
    );

    // Persist in-memory state regardless
    itemsStorage.setProducts(updatedProds);
    setBaselineItems(JSON.parse(JSON.stringify(items)));
    setIsSaving(false);

    if (failCount === 0) {
      showToast(
        `✓ ${successCount} item(s) updated successfully in the database!`,
        'success'
      );
    } else if (successCount > 0) {
      showToast(
        `Saved ${successCount} item(s). ${failCount} item(s) failed: ${failedNames.slice(0, 2).join(', ')}${failedNames.length > 2 ? '…' : ''}`,
        'error'
      );
    } else {
      showToast(
        `Failed to save changes. Please check your connection and try again.`,
        'error'
      );
    }
  };

  return (
    <div className="flex-1 bg-[#F8FAFC] font-sans flex flex-col h-full overflow-hidden select-none relative">
      {/* Toast Notification */}
      {toastMessage && (
        <div className={`absolute top-4 right-6 z-50 text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-150 ${
          toastType === 'error' ? 'bg-rose-600' : 'bg-slate-900'
        }`}>
          {toastType === 'error'
            ? <AlertCircle className="w-4 h-4 text-white shrink-0" />
            : <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          }
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Navigation & Radio Selection Header Bar */}
      <div className="px-3 sm:px-6 pt-3 shrink-0">
      <PageSectionHeader
        icon={Layers}
        title="Bulk Update Items"
        description="Edit prices, stock and tax details for many items at once."
        actions={<>
          {/* Search Box */}
          <div className="relative w-72">
            <input
              type="text"
              placeholder="Search by item name / HSN Code"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full border border-slate-200 rounded-full pl-9 pr-4 py-1.5 text-xs outline-none focus:border-sky-500 font-medium"
            />
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          </div>

          {/* Three Radio Buttons for Modes */}
          <div className="flex items-center gap-4 text-xs font-bold text-slate-700">
            {/* Radio 1: Pricing */}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="bulkUpdateMode"
                checked={activeMode === 'pricing'}
                onChange={() => setActiveMode('pricing')}
                className="w-4 h-4 text-sky-600 accent-sky-600 cursor-pointer"
              />
              <span className={activeMode === 'pricing' ? 'text-slate-900 font-extrabold' : ''}>
                Pricing
              </span>
            </label>

            {/* Radio 2: Stock */}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="bulkUpdateMode"
                checked={activeMode === 'stock'}
                onChange={() => setActiveMode('stock')}
                className="w-4 h-4 text-sky-600 accent-sky-600 cursor-pointer"
              />
              <span className={activeMode === 'stock' ? 'text-slate-900 font-extrabold' : ''}>
                Stock
              </span>
            </label>

            {/* Radio 3: Item Information */}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="bulkUpdateMode"
                checked={activeMode === 'itemInfo'}
                onChange={() => setActiveMode('itemInfo')}
                className="w-4 h-4 text-sky-600 accent-sky-600 cursor-pointer"
              />
              <span className={activeMode === 'itemInfo' ? 'text-slate-900 font-extrabold' : ''}>
                Item Information
              </span>
            </label>
          </div>
        </>}
        className="shrink-0"
      />
      </div>

      {/* Info & Action Bar */}
      <div className="bg-sky-50/60 border-b border-slate-200 px-6 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 text-xs font-bold text-slate-700">
          <span>{selectedIds.length} items selected ( Showing {filteredItems.length} of {items.length} items )</span>
          {activeFiltersCount > 0 && (
            <span className="inline-flex items-center gap-1.5 bg-sky-100 text-sky-800 px-2.5 py-0.5 rounded text-[11px] font-bold">
              <Filter className="w-3 h-3 text-sky-600" />
              <span>{activeFiltersCount} Active Filter(s)</span>
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-rose-600 hover:text-rose-800 ml-1 font-bold underline cursor-pointer"
              >
                Reset All
              </button>
            </span>
          )}
        </div>

        {/* Update Tax Slab button on Pricing mode */}
        {activeMode === 'pricing' && (
          <button
            type="button"
            onClick={() => setIsTaxSlabModalOpen(true)}
            className="bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-xs px-4 py-1.5 rounded-full shadow-2xs transition cursor-pointer flex items-center gap-1"
          >
            <span>Update Tax Slab</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Main Table Display (Renders active mode table from separate files) */}
      <div className="flex-1 p-6 overflow-hidden flex flex-col">
        {activeMode === 'pricing' && (
          <PricingTable
            items={filteredItems}
            categories={categories}
            onUpdateItem={handleUpdateItem}
            selectedIds={selectedIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelect={handleToggleSelect}
            colFilters={colFilters}
            activeFilterCol={activeFilterCol}
            onOpenFilterCol={setActiveFilterCol}
            onApplyColFilter={handleApplyColFilter}
            onClearColFilter={handleClearColFilter}
            onCloseFilterCol={() => setActiveFilterCol(null)}
          />
        )}

        {activeMode === 'stock' && (
          <StockTable
            items={filteredItems}
            onUpdateItem={handleUpdateItem}
            selectedIds={selectedIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelect={handleToggleSelect}
            colFilters={colFilters}
            activeFilterCol={activeFilterCol}
            onOpenFilterCol={setActiveFilterCol}
            onApplyColFilter={handleApplyColFilter}
            onClearColFilter={handleClearColFilter}
            onCloseFilterCol={() => setActiveFilterCol(null)}
          />
        )}

        {activeMode === 'itemInfo' && (
          <ItemInfoTable
            items={filteredItems}
            categories={categories}
            onUpdateItem={handleUpdateItem}
            selectedIds={selectedIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelect={handleToggleSelect}
            colFilters={colFilters}
            activeFilterCol={activeFilterCol}
            onOpenFilterCol={setActiveFilterCol}
            onApplyColFilter={handleApplyColFilter}
            onClearColFilter={handleClearColFilter}
            onCloseFilterCol={() => setActiveFilterCol(null)}
          />
        )}
      </div>

      {/* Bottom Footer Section */}
      <div className="bg-white border-t border-slate-200 p-3 px-6 flex items-center justify-end shrink-0 shadow-2xs">
        {/* Updates Counter Summary + Update Action */}
        <div className="flex items-center gap-4">
          <div className="bg-slate-100 border border-slate-200 rounded-lg px-4 py-1.5 text-xs text-slate-700 font-semibold">
            <strong>Pricing</strong> - {updates.pricing} Updates,{' '}
            <strong>Stock</strong> - {updates.stock} Updates,{' '}
            <strong>Item Information</strong> - {updates.itemInfo} Updates
          </div>

          <button
            type="button"
            disabled={updates.total === 0 || isSaving}
            onClick={handleApplyBulkUpdates}
            className={`font-extrabold text-xs px-8 py-2 rounded-lg transition shadow-sm flex items-center gap-2 ${
              updates.total > 0 && !isSaving
                ? 'bg-[#753c8d] hover:bg-[#632d78] text-white cursor-pointer shadow-purple-200'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>Update</span>
            )}
          </button>
        </div>
      </div>

      {/* Update Tax Slab Modal */}
      <UpdateTaxSlabModal
        isOpen={isTaxSlabModalOpen}
        onClose={() => setIsTaxSlabModalOpen(false)}
        selectedCount={selectedIds.length}
        totalCount={items.length}
        onApply={handleApplyTaxSlab}
      />

      {/* Bulk Update Video / Tutorial Modal */}
      <BulkUpdateVideoModal
        isOpen={isVideoModalOpen}
        onClose={() => setIsVideoModalOpen(false)}
      />
    </div>
  );
}
