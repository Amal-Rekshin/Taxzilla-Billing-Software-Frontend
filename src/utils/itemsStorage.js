/**
 * itemsStorage.js
 * Centralized Item, Product, Service, Category, and Unit storage service for Taxzilla.
 * Connected directly to Spring Boot backend REST API (/items).
 * Maintains a synchronized in-memory reactive cache with no localStorage dependencies.
 */

import api, { authStore } from '../services/api';
import { getBootstrapSyncPromise, waitForBootstrapSync } from '../services/bootstrapSyncCoordinator';
import { isDateInRange } from './dateUtils';
import { fetchAllPages } from './paginationUtils';
import { formatGstinInput } from './validationUtils';
import { warnUnlessExpected } from './logger';

// --- IN-MEMORY DEFAULT DATA (STRICTLY EMPTY INITIAL STATE) ---

export const DEFAULT_UNITS = [];

export const DEFAULT_CATEGORIES = [{ id: 'general', name: 'General' }];

export const DEFAULT_GODOWNS = [
  {
    id: 'default-main-godown',
    name: 'Main Godown',
    type: 'Main Godown',
    address: 'Main Facility',
    isDefault: true,
  },
];

export const deduplicateGodowns = (list) => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (const g of list) {
    if (!g) continue;
    const nameKey = (g.name || '').trim().toLowerCase();
    if (!nameKey) continue;
    if (seen.has(nameKey)) continue;
    seen.add(nameKey);
    result.push(g);
  }
  return result;
};

function safeStoreTransactions() {
  // In-memory reactive state only, zero localStorage pollution
}

// In-memory state containers
let inMemoryProducts = [];
let inMemoryServices = [];
let inMemoryCategories = [...DEFAULT_CATEGORIES];
let inMemoryUnits = [];
let inMemoryTransactions = {};
let inMemoryConversions = {};
let inMemoryGodowns = [...DEFAULT_GODOWNS];
let inMemoryGodownTransfers = [];

export const normalizeProductGodownStock = (item = {}, godowns = DEFAULT_GODOWNS) => {
  const stockMap = { ...(item.godownStock || {}) };
  const primaryName = (Array.isArray(godowns) && godowns[0]?.name) || (inMemoryGodowns[0]?.name) || 'Main Godown';
  const qty = Number(item.qty ?? item.stock ?? item.openingStock ?? 0);
  if (Object.keys(stockMap).length === 0) {
    stockMap[primaryName] = qty;
  }
  return stockMap;
};

export const getProductStock = (productOrId, godownName) => {
  if (!productOrId) return 0;
  const product = typeof productOrId === 'string'
    ? (inMemoryProducts.find((p) => String(p.id) === String(productOrId)) || inMemoryServices.find((s) => String(s.id) === String(productOrId)) || null)
    : productOrId;
  if (!product) return 0;

  const baseQty = Number(product.stock ?? product.qty ?? product.currentStock ?? product.openingStock ?? 0);
  const godownStock = product.godownStock;

  if (!godownName || godownName === 'All Godowns' || godownName.toLowerCase() === 'all') {
    if (godownStock && typeof godownStock === 'object') {   
      const values = Object.values(godownStock);
      if (values.length > 0) {
        return values.reduce((sum, v) => sum + (Number(v) || 0), 0);
      }
    }
    return baseQty;
  }

  if (godownStock && typeof godownStock === 'object') {
    if (godownStock[godownName] !== undefined) {
      return Number(godownStock[godownName]) || 0;
    }
    const lowerG = godownName.trim().toLowerCase();
    const matchedKey = Object.keys(godownStock).find((k) => k.trim().toLowerCase() === lowerG);
    if (matchedKey && godownStock[matchedKey] !== undefined) {
      return Number(godownStock[matchedKey]) || 0;
    }
    if (Object.keys(godownStock).length > 0) {
      return 0;
    }
  }

  const primaryGodown = inMemoryGodowns[0]?.name || 'Main Godown';
  if (godownName.trim().toLowerCase() === primaryGodown.trim().toLowerCase()) {
    return baseQty;
  }
  return 0;
};

// Helper to map backend ItemResponse to frontend Product/Service
// Item form fields with no backend column of their own; stored in items.extra_data_json next to any other keys there.
export const ITEM_EXTRA_FIELDS = [
  'rawMaterials', 'additionalCosts', 'additionalCostPaymentType',
  'wholesaleTaxType', 'purchaseTaxType', 'discountVal', 'discountType', 'trackingType',
  'customField1', 'customField2', 'atPrice', 'onlinePrice', 'asOfDate', 'taxRateLabel',
];

export function parseItemExtras(json) {
  if (!json || typeof json !== 'string') return {};
  try {
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** The tax-rate dropdown value ("GST@18%", "IGST@5%", "None", …) for a saved item. */
export function taxRateLabelFor(item) {
  if (!item) return 'None';
  const extras = parseItemExtras(item.extraDataJson);
  const n = Number(item.taxRate ?? item.gstRate ?? 0) || 0;
  const label = item.taxRateLabel || extras.taxRateLabel;
  if (label && (Number(String(label).replace(/[^0-9.]/g, '')) || 0) === n) return label;
  if (label === 'Exempt' && n === 0) return 'Exempt';
  return n > 0 ? `GST@${n}%` : 'None';
}

export function mapBackendItemToFrontend(item) {
  if (!item) return null;
  const isService = item.type === 'SERVICE';
  const salePrice = Number(item.salePrice || 0);
  const purchasePrice = Number(item.purchasePrice || 0);
  const stock = Number(item.currentStock || 0);
  const godownStock = normalizeProductGodownStock({ ...item, stock, qty: stock }, inMemoryGodowns);

  const categoryName = item.categoryName || item.category || 'General';
  const unitName = item.unitName || item.unit || 'NOS';
  const extras = parseItemExtras(item.extraDataJson);

  return {
    // Saved form-only fields (raw materials, tax types, custom fields, …); the columns below always win.
    ...Object.fromEntries(ITEM_EXTRA_FIELDS.filter((k) => extras[k] !== undefined).map((k) => [k, extras[k]])),
    id: item.id,
    name: item.name || '',
    type: isService ? 'Service' : 'Product',
    itemType: isService ? 'Service' : 'Product',
    itemCode: item.itemCode || '',
    code: item.itemCode || '',
    hsn: item.hsnSac || '',
    hsnSac: item.hsnSac || '',
    sac: item.hsnSac || '', // services screen (list and edit form) uses sac / price
    price: salePrice,
    category: categoryName,
    itemCategory: categoryName,
    categoryId: item.categoryId,
    categories: [categoryName],
    unit: unitName,
    unitName: unitName,
    unitId: item.unitId,
    secondaryUnit: item.secondaryUnit || '',
    batchNo: item.batchNo || '',
    serialNo: item.serialNo || '',
    modelNo: item.modelNo || '',
    expDate: item.expDate || '',
    mfgDate: item.mfgDate || '',
    size: item.size || '',
    count: item.count !== undefined && item.count !== null ? String(item.count) : '',
    mrp: item.mrp !== undefined && item.mrp !== null ? Number(item.mrp) : 0,
    discMrpSale: Number(item.discMrpSale || 0),
    discOnMrp: String(item.discMrpSale || item.discOnMrp || ''),
    discMrpWholesale: Number(item.discMrpWholesale || 0),
    calculateTaxOnMrp: Boolean(item.calculateTaxOnMrp),
    wholesalePrice: item.wholesalePrice !== undefined && item.wholesalePrice !== null ? Number(item.wholesalePrice) : 0,
    minWholesaleQty: Number(item.minWholesaleQty || 0),
    salesPrice: salePrice,
    salePrice: salePrice,
    purchasePrice: purchasePrice,
    taxRate: Number(item.taxRate || 0),
    gstRate: Number(item.taxRate || 0),
    priceIncludesTax: Boolean(item.priceIncludesTax),
    taxType: item.priceIncludesTax ? 'Inclusive' : 'Exclusive',
    salesTaxType: item.priceIncludesTax ? 'With Tax' : 'Without Tax',
    purchaseTaxType: extras.purchaseTaxType || 'Without Tax',
    stock: stock,
    qty: stock,
    currentStock: stock,
    // The saved opening stock, not the current stock (which includes every sale, purchase and adjustment).
    openingStock: item.openingStock !== undefined && item.openingStock !== null ? Number(item.openingStock) : stock,
    godownStock: godownStock,
    minStock: Number(item.lowStockAlert || 0),
    lowStockAlert: Number(item.lowStockAlert || 0),
    description: item.description || item.name || '',
    location: item.location || '',
    extraDataJson: item.extraDataJson || '',
    createdAt: item.createdAt || null,
    updatedAt: item.updatedAt || null,
    status: stock > 5 ? 'In Stock' : stock > 0 ? 'Low Stock' : 'Out of Stock',
  };
}

// Number cleaner to handle currency strings like "₹ 100.00", "₹ 1,234.50", formatted numbers, or undefined/null
export const cleanNumber = (val) => {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const clean = String(val).replace(/[^0-9.-]/g, '');
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
};

// UUID sanitizer to ensure only valid 36-char standard UUIDs are sent to backend
export const cleanUuid = (val) => {
  if (!val) return null;
  const str = String(val).trim();
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(str) ? str : null;
};

// Sale price type as each screen names it: item form "With Tax"/"Without Tax", bulk update "Included"/"Excluded",
// older code "Inclusive"/"Exclusive" or the boolean.
const TAX_INCLUSIVE_VALUES = new Set(['with tax', 'inclusive', 'included']);
const TAX_EXCLUSIVE_VALUES = new Set(['without tax', 'exclusive', 'excluded']);
function resolvePriceIncludesTax(p) {
  for (const v of [p.salesTaxType, p.taxType]) {
    const key = String(v ?? '').trim().toLowerCase();
    if (TAX_INCLUSIVE_VALUES.has(key)) return true;
    if (TAX_EXCLUSIVE_VALUES.has(key)) return false;
  }
  return Boolean(p.priceIncludesTax);
}

/** extra_data_json of an item: the stored keys, updated with the form-only fields present on `p`. */
function buildItemExtraDataJson(p) {
  const extras = { ...parseItemExtras(p.extraDataJson) };
  ITEM_EXTRA_FIELDS.forEach((k) => {
    if (k !== 'taxRateLabel' && p[k] !== undefined) extras[k] = p[k];
  });
  const rateLabel = typeof p.taxRate === 'string' && /[@%]|none|exempt/i.test(p.taxRate) ? p.taxRate : p.taxRateLabel;
  if (rateLabel !== undefined) extras.taxRateLabel = rateLabel;
  return Object.keys(extras).length > 0 ? JSON.stringify(extras) : '';
}

// Helper to map frontend Product/Service to backend CreateItemRequest
export function mapFrontendItemToBackend(p) {
  if (!p) return {};
  const isService = (p.type || '').toLowerCase() === 'service';

  // Resolve category UUID if needed (strictly ensuring valid UUID)
  let categoryId = cleanUuid(p.categoryId);
  if (!categoryId && Array.isArray(inMemoryCategories)) {
    const candidateCatNames = [
      ...(Array.isArray(p.categories) ? p.categories : []),
      ...(p.category ? String(p.category).split(',') : []),
    ]
      .map((s) => String(s).trim().toLowerCase())
      .filter(Boolean);

    for (const name of candidateCatNames) {
      const found = inMemoryCategories.find((c) => c.name && c.name.toLowerCase() === name);
      if (found?.id) {
        categoryId = cleanUuid(found.id);
        if (categoryId) break;
      }
    }
  }
  // Default to first category if still unresolved
  if (!categoryId && inMemoryCategories.length > 0) {
    categoryId = cleanUuid(inMemoryCategories[0].id);
  }

  // Resolve unit UUID if needed (strictly ensuring valid UUID)
  let unitId = cleanUuid(p.unitId);
  if (!unitId && p.unit && Array.isArray(inMemoryUnits)) {
    const uStr = String(p.unit).trim().toLowerCase();
    if (uStr !== 'none' && uStr !== 'null') {
      const found = inMemoryUnits.find(
        (u) =>
          (u.shortName && u.shortName.toLowerCase() === uStr) ||
          (u.fullName && u.fullName.toLowerCase() === uStr) ||
          (u.name && u.name.toLowerCase() === uStr)
      );
      if (found?.id) unitId = cleanUuid(found.id);
    }
  }

  const salePrice = cleanNumber(p.salesPrice ?? p.salePrice ?? p.price ?? 0);
  const purchasePrice = cleanNumber(p.purchasePrice ?? 0);
  const taxRate = cleanNumber(p.taxRate ?? p.taxPercent ?? p.gstRate ?? 0);
  const openingStock = cleanNumber(p.openingStock ?? p.stock ?? p.qty ?? 0);
  const lowStockAlert = cleanNumber(p.minStock ?? p.lowStockAlert ?? 0);
  const catName = p.category || (Array.isArray(p.categories) && p.categories[0]) || 'General';
  const uName = p.unit && p.unit !== 'NONE' ? p.unit : 'NOS';

  return {
    name: (p.name || '').trim(),
    type: isService ? 'SERVICE' : 'PRODUCT',
    itemCode: p.code || p.itemCode || '',
    hsnSac: p.hsn || p.hsnSac || '',
    categoryId: categoryId,
    categoryName: catName,
    unitId: unitId,
    unitName: uName,
    secondaryUnit: p.secondaryUnit || '',
    batchNo: p.batchNo || '',
    serialNo: p.serialNo || '',
    modelNo: p.modelNo || '',
    expDate: p.expDate || '',
    mfgDate: p.mfgDate || '',
    size: p.size || '',
    count: p.count !== undefined && p.count !== null ? String(p.count) : '',
    mrp: cleanNumber(p.mrp),
    discMrpSale: cleanNumber(p.discMrpSale || p.discOnMrpSale || p.discOnMrp),
    discMrpWholesale: cleanNumber(p.discMrpWholesale || p.discOnMrpWholesale),
    calculateTaxOnMrp: Boolean(p.calculateTaxOnMrp),
    wholesalePrice: cleanNumber(p.wholesalePrice),
    minWholesaleQty: cleanNumber(p.minWholesaleQty),
    description: p.description || p.name || '',
    location: p.location || '',
    extraDataJson: buildItemExtraDataJson(p),
    salePrice: salePrice,
    purchasePrice: purchasePrice,
    taxRate: taxRate,
    priceIncludesTax: resolvePriceIncludesTax(p),
    openingStock: openingStock,
    lowStockAlert: lowStockAlert,
  };
}

let lastItemsSyncTime = 0;
let hasBootstrappedItems = false;

export function invalidateItemsCache() {
  lastItemsSyncTime = 0;
  hasBootstrappedItems = false;
}

function emitItemsUpdate(key, data, { preserveCache = false } = {}) {
  if (key !== 'all' && !preserveCache) {
    lastItemsSyncTime = 0;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('taxzilla_items_data_updated', { detail: { key, data } })
    );
  }
}

let itemsSyncInFlight = null;
/** Incremented on every firm switch; responses that started under an older firm are discarded. */
let itemsFirmEpoch = 0;

export const itemsStorage = {
  taxRateLabelFor,
  parseItemExtras,
  EVENT_NAME: 'taxzilla_items_data_updated',

  KEYS: {
    PRODUCTS: 'products',
    SERVICES: 'services',
    CATEGORIES: 'categories',
    UNITS: 'units',
    GODOWNS: 'godowns',
    GODOWN_TRANSFERS: 'godownTransfers',
    TRANSACTIONS: 'transactions',
  },

  /**
   * Fast hydration from single-request /api/bootstrap payload.
   */
  hydrateFromBootstrap(data = []) {
    const items = Array.isArray(data) ? data : (data?.items || []);
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        const seenIds = new Set();
        const seenNames = new Set();
        const uniqueCats = [];
        for (const c of data.categories) {
          if (!c) continue;
          const id = c.id != null ? String(c.id) : null;
          const name = (c.name || '').trim();
          const nameLower = name.toLowerCase();
          if (id && seenIds.has(id)) continue;
          if (nameLower && seenNames.has(nameLower)) continue;
          if (id) seenIds.add(id);
          if (nameLower) seenNames.add(nameLower);
          uniqueCats.push({ id: c.id, name });
        }
        inMemoryCategories = uniqueCats;
      }
      if (Array.isArray(data.units) && data.units.length > 0) {
        inMemoryUnits = data.units.map((u) => ({ id: u.id, fullName: u.name, shortName: u.shortName }));
      }
      if (Array.isArray(data.godowns) && data.godowns.length > 0) {
        inMemoryGodowns = deduplicateGodowns(data.godowns);
      }
    }
    if (Array.isArray(items)) {
      const catById = new Map(inMemoryCategories.filter((c) => c?.id != null).map((c) => [String(c.id), c.name]));
      const unitById = new Map(inMemoryUnits.filter((u) => u?.id != null).map((u) => [String(u.id), u.shortName || u.fullName]));
      const enrichBootstrapItem = (item) => {
        if (!item) return item;
        const resolvedCat = item.categoryName || item.category || (item.categoryId != null ? catById.get(String(item.categoryId)) : null);
        const resolvedUnit = item.unitName || item.unit || (item.unitId != null ? unitById.get(String(item.unitId)) : null);
        if (resolvedCat === item.categoryName && resolvedUnit === item.unitName) return item;
        return {
          ...item,
          ...(resolvedCat ? { categoryName: resolvedCat } : {}),
          ...(resolvedUnit ? { unitName: resolvedUnit } : {}),
        };
      };
      inMemoryProducts = items.filter((i) => i.type !== 'SERVICE').map(enrichBootstrapItem).map(mapBackendItemToFrontend);
      inMemoryServices = items.filter((i) => i.type === 'SERVICE').map(enrichBootstrapItem).map(mapBackendItemToFrontend);
    }
    hasBootstrappedItems = true;
    lastItemsSyncTime = Date.now();
    this.emitUpdate(true);
  },

  emitUpdate(preserveCache = false) {
    emitItemsUpdate('all', {
      products: inMemoryProducts,
      services: inMemoryServices,
      categories: inMemoryCategories,
      units: inMemoryUnits,
      godowns: inMemoryGodowns,
      godownTransfers: inMemoryGodownTransfers,
      transactions: inMemoryTransactions,
    }, { preserveCache });
    emitItemsUpdate('products', inMemoryProducts, { preserveCache });
    emitItemsUpdate('services', inMemoryServices, { preserveCache });
  },

  /**
   * Syncs all items, categories, units, godowns, and transfers from the backend API into reactive memory.
   */
  async syncFromBackend() {
    if (getBootstrapSyncPromise()) {
      await waitForBootstrapSync();
    }
    if (Date.now() - lastItemsSyncTime < 10000 && (hasBootstrappedItems || inMemoryProducts.length > 0 || inMemoryServices.length > 0)) {
      return {
        products: inMemoryProducts,
        services: inMemoryServices,
        categories: inMemoryCategories,
        units: inMemoryUnits,
        godowns: inMemoryGodowns,
        godownTransfers: inMemoryGodownTransfers,
        transactions: inMemoryTransactions,
      };
    }
    if (itemsSyncInFlight) return itemsSyncInFlight;

    const epoch = itemsFirmEpoch;
    itemsSyncInFlight = (async () => {
      if (authStore?.shouldSkipFirmSync?.()) {
        return inMemoryProducts;
      }
      const token = authStore?.getToken?.();
      const user = authStore?.getUser?.();
      const activeBizId = authStore?.getBusinessId?.() || user?.firmIds?.[0] || user?.firms?.[0]?.id;
      if (token && (!activeBizId || (user && Array.isArray(user.firmIds) && user.firmIds.length === 0 && String(activeBizId).toUpperCase() !== 'ALL'))) {
        return inMemoryProducts;
      }
      if (activeBizId && !authStore?.getBusinessId?.()) {
        authStore.setBusinessId(activeBizId);
      }
      try {
        const [itemsResult, catResult, unitResult, convResult, godownResult, transferResult] = await Promise.allSettled([
          fetchAllPages((q) => api.items.list(q)),
          api.items.listCategories(),
          api.items.listUnits(),
          api.items.listUnitConversions(),
          api.godowns.list(),
          api.godowns.listTransfers(),
        ]);
        if (epoch !== itemsFirmEpoch) {
          // The active firm changed while this request was in flight: never mix firms' data.
          return { products: inMemoryProducts, services: inMemoryServices, categories: inMemoryCategories, units: inMemoryUnits, conversions: inMemoryConversions, godowns: inMemoryGodowns, godownTransfers: inMemoryGodownTransfers, transactions: inMemoryTransactions };
        }

        // 1. Items
        if (itemsResult.status === 'fulfilled') {
          const itemsPage = itemsResult.value;
          const itemsList = itemsPage?.content || (Array.isArray(itemsPage) ? itemsPage : []);
          if (Array.isArray(itemsList)) {
            inMemoryProducts = itemsList.filter((i) => i.type !== 'SERVICE').map(mapBackendItemToFrontend);
            inMemoryServices = itemsList.filter((i) => i.type === 'SERVICE').map(mapBackendItemToFrontend);
          }
        }

        // 2. Categories
        if (catResult.status === 'fulfilled') {
          const categories = catResult.value;
          if (Array.isArray(categories)) {
            const seenIds = new Set();
            const seenNames = new Set();
            const uniqueCats = [];
            for (const c of categories) {
              if (!c) continue;
              const id = c.id != null ? String(c.id) : null;
              const name = (c.name || '').trim();
              const nameLower = name.toLowerCase();
              if (id && seenIds.has(id)) continue;
              if (nameLower && seenNames.has(nameLower)) continue;
              if (id) seenIds.add(id);
              if (nameLower) seenNames.add(nameLower);
              uniqueCats.push({ id: c.id, name });
            }
            const hasGeneral = uniqueCats.some(
              (c) => c && (String(c.id).toLowerCase() === 'general' || (c.name || '').trim().toLowerCase() === 'general')
            );
            if (!hasGeneral) {
              uniqueCats.unshift({ id: 'general', name: 'General' });
            }
            inMemoryCategories = uniqueCats;
          }
        }

        // 3. Units
        if (unitResult.status === 'fulfilled') {
          const units = unitResult.value;
          if (Array.isArray(units)) {
            inMemoryUnits = units.map((u) => ({ id: u.id, fullName: u.name, shortName: u.shortName }));
          }
        }

        // 3b. Unit Conversions
        if (convResult.status === 'fulfilled') {
          const convList = convResult.value;
          if (Array.isArray(convList)) {
            const grouped = {};
            for (const c of convList) {
              if (!c || !c.baseUnitName) continue;
              const key = String(c.baseUnitName).trim().toUpperCase();
              if (!grouped[key]) grouped[key] = [];
              grouped[key].push({
                id: c.id,
                baseUnitId: c.baseUnitId,
                baseUnitName: key,
                targetUnitId: c.targetUnitId,
                targetUnitName: c.targetUnitName,
                rate: c.rate,
                base: c.base || `1 ${key}`,
                equals: c.equals || `${c.rate || 1} ${c.targetUnitName || ''}`.trim(),
              });
            }
            inMemoryConversions = grouped;
          }
        }

        // 4. Godowns
        if (godownResult.status === 'fulfilled') {
          const godowns = godownResult.value;
          if (Array.isArray(godowns) && godowns.length > 0) {
            inMemoryGodowns = deduplicateGodowns(godowns);
          } else if (!inMemoryGodowns || inMemoryGodowns.length === 0) {
            inMemoryGodowns = [...DEFAULT_GODOWNS];
          }
        } else {
          warnUnlessExpected('[itemsStorage] Failed to sync godowns:', godownResult.reason?.message || godownResult.reason);
          if (!inMemoryGodowns || inMemoryGodowns.length === 0) {
            inMemoryGodowns = [...DEFAULT_GODOWNS];
          }
        }

        // 5. Stock Transfers
        if (transferResult.status === 'fulfilled') {
          const transfers = transferResult.value;
          if (Array.isArray(transfers)) {
            inMemoryGodownTransfers = transfers;
          }
        } else {
          warnUnlessExpected('[itemsStorage] Failed to sync stock transfers:', transferResult.reason?.message || transferResult.reason);
        }

        lastItemsSyncTime = Date.now();

        emitItemsUpdate('all', {
          products: inMemoryProducts,
          services: inMemoryServices,
          categories: inMemoryCategories,
          units: inMemoryUnits,
          conversions: inMemoryConversions,
          godowns: inMemoryGodowns,
          godownTransfers: inMemoryGodownTransfers,
          transactions: inMemoryTransactions,
        });
        emitItemsUpdate('godowns', inMemoryGodowns, { preserveCache: true });
      } catch (err) {
        if (err?.data?.code === 'FIRM_NOT_ALLOWED' || err?.message?.includes('Firm does not belong')) {
          authStore.setBusinessId(null);
          if (typeof api?.setActiveFirmId === 'function') api.setActiveFirmId(null);
        } else if (err?.message !== 'Authentication required') {
          console.warn('[itemsStorage] Failed to sync items from backend:', err?.message || err);
        }
      } finally {
        if (epoch === itemsFirmEpoch) itemsSyncInFlight = null;
      }
      return {
        products: inMemoryProducts,
        services: inMemoryServices,
        categories: inMemoryCategories,
        units: inMemoryUnits,
        conversions: inMemoryConversions,
        godowns: inMemoryGodowns,
        godownTransfers: inMemoryGodownTransfers,
        transactions: inMemoryTransactions,
      };
    })();

    return itemsSyncInFlight;
  },

  /**
   * Adds or refreshes one item (frontend shape, loaded from the server for the active firm) in the cache,
   * so an item picked from the search popup has current stock and prices everywhere on the form.
   */
  rememberItem: (item) => {
    if (!item?.id) return item;
    const isService = item.type === 'Service';
    const list = isService ? inMemoryServices : inMemoryProducts;
    const idx = list.findIndex((p) => p && String(p.id) === String(item.id));
    const next = idx >= 0 ? list.map((p, i) => (i === idx ? { ...p, ...item } : p)) : [...list, item];
    if (isService) inMemoryServices = next;
    else inMemoryProducts = next;
    // Notify without invalidating the sync cache: the record is already the server's current one.
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('taxzilla_items_data_updated', {
        detail: { key: isService ? 'services' : 'products', data: next },
      }));
    }
    return item;
  },

  // 1. Products
  getProducts: () => inMemoryProducts,
  getItems: () => [...inMemoryProducts, ...inMemoryServices],
  getLiveCatalogItems: () => [...inMemoryProducts, ...inMemoryServices],
  setProducts: (products) => {
    inMemoryProducts = Array.isArray(products) ? products : [];
    emitItemsUpdate('products', inMemoryProducts);
    return inMemoryProducts;
  },
  saveItems: (items) => {
    inMemoryProducts = Array.isArray(items) ? items : [];
    emitItemsUpdate('products', inMemoryProducts);
    return inMemoryProducts;
  },
  saveProduct: async (product) => {
    if (!product || !product.name) return inMemoryProducts;
    const targetId = product.id;
    const idx = inMemoryProducts.findIndex(
      (x) => x.id && targetId && String(x.id) === String(targetId)
    );

    let updatedProduct;
    if (idx >= 0) {
      updatedProduct = { ...inMemoryProducts[idx], ...product };

      // Backend update if valid UUID. A saved item changes only when the server accepted it; on failure the
      // cache keeps the saved values and the caller is told (no edit that looks saved but is lost on reload).
      const targetUuid = cleanUuid(targetId);
      if (targetUuid) {
        const saved = await api.items.update(targetUuid, mapFrontendItemToBackend(updatedProduct));
        const savedMapped = saved?.id ? { ...updatedProduct, ...mapBackendItemToFrontend(saved) } : updatedProduct;
        const currentIdx = inMemoryProducts.findIndex((x) => x.id && String(x.id) === String(targetId));
        if (currentIdx >= 0) inMemoryProducts[currentIdx] = savedMapped;
        updatedProduct = savedMapped;
        emitItemsUpdate('products', inMemoryProducts);
      } else {
        inMemoryProducts[idx] = updatedProduct;
        emitItemsUpdate('products', inMemoryProducts);
        try {
          const payload = mapFrontendItemToBackend(updatedProduct);
          const created = await api.items.create(payload);
          if (created?.id) {
            updatedProduct.id = created.id;
            product.id = created.id;
            emitItemsUpdate('products', inMemoryProducts);
          }
        } catch (err) {
          console.warn('[itemsStorage] Product fallback create failed:', err);
        }
      }
    } else {
      const currentUser = authStore.getUser ? authStore.getUser() : null;
      updatedProduct = {
        ...product,
        userId: product.userId || currentUser?.id || null,
        createdBy: product.createdBy || currentUser?.email || currentUser?.name || null,
        id: product.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `prod_${Date.now()}`),
        type: 'Product',
      };
      inMemoryProducts = [updatedProduct, ...inMemoryProducts];
      emitItemsUpdate('products', inMemoryProducts);

      // Backend creation if active firm is selected
      const activeBizId = authStore.getBusinessId?.() || authStore.getUser?.()?.firmIds?.[0] || authStore.getUser?.()?.firms?.[0]?.id;
      if (activeBizId) {
        if (!authStore.getBusinessId?.()) {
          authStore.setBusinessId(activeBizId);
        }
        try {
          const payload = mapFrontendItemToBackend(updatedProduct);
          const created = await api.items.create(payload);
          if (created?.id) {
            const mapped = mapBackendItemToFrontend(created);
            const idx = inMemoryProducts.findIndex(p => p.id === updatedProduct.id);
            if (idx >= 0) {
              inMemoryProducts[idx] = mapped;
            }
            Object.assign(updatedProduct, mapped);
            product.id = created.id;
            emitItemsUpdate('products', inMemoryProducts);
          }
        } catch (err) {
          console.warn('[itemsStorage] Product create to backend failed:', err);
        }
      }
    }

    emitItemsUpdate('products', inMemoryProducts);
    return inMemoryProducts;
  },


  deleteProduct: async (id) => {
    inMemoryProducts = inMemoryProducts.filter((p) => String(p.id) !== String(id));
    emitItemsUpdate('products', inMemoryProducts);
    const validId = cleanUuid(id);
    if (validId) {
      try {
        await api.items.delete(validId);
      } catch (err) {
        console.warn('[itemsStorage] Backend product delete failed:', err);
      }
    }
    return inMemoryProducts;
  },

  // 2. Services
  getServices: () => inMemoryServices,
  saveService: async (service) => {
    if (!service || !service.name) return inMemoryServices;

    const rawPrice = service.salePrice ?? service.salesPrice ?? service.price ?? service.rate ?? service.charge ?? 0;
    const priceNum = cleanNumber(rawPrice);
    const hsnVal = service.sac || service.hsnSac || service.hsn || '';
    const normalizedIncoming = {
      ...service,
      salePrice: priceNum,
      salesPrice: priceNum,
      price: priceNum,
      sac: hsnVal,
      hsnSac: hsnVal,
      hsn: hsnVal,
      itemCode: service.code || service.itemCode || '',
      code: service.code || service.itemCode || '',
      category: service.category || service.itemCategory || 'Services',
      itemCategory: service.category || service.itemCategory || 'Services',
      unit: service.unit || service.unitName || 'NOS',
      unitName: service.unit || service.unitName || 'NOS',
      type: 'Service',
      isService: true,
    };

    const targetId = normalizedIncoming.id;
    const idx = inMemoryServices.findIndex(
      (x) => x.id && targetId && String(x.id) === String(targetId)
    );

    let updatedService;
    if (idx >= 0) {
      updatedService = { ...inMemoryServices[idx], ...normalizedIncoming };

      const targetUuid = cleanUuid(targetId);
      if (targetUuid) {
        // Saved services change only when the server accepted the edit; failures reach the caller.
        await api.items.update(targetUuid, mapFrontendItemToBackend(updatedService));
      }
      const currentIdx = inMemoryServices.findIndex((x) => x.id && String(x.id) === String(targetId));
      if (currentIdx >= 0) inMemoryServices[currentIdx] = updatedService;
      emitItemsUpdate('services', inMemoryServices);
    } else {
      updatedService = {
        ...normalizedIncoming,
        id: normalizedIncoming.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `srv_${Date.now()}`),
        type: 'Service',
        isService: true,
      };
      inMemoryServices = [updatedService, ...inMemoryServices];
      emitItemsUpdate('services', inMemoryServices);

      const activeBizId = authStore.getBusinessId?.() || authStore.getUser?.()?.firmIds?.[0] || authStore.getUser?.()?.firms?.[0]?.id;
      if (activeBizId && !authStore.getBusinessId?.()) {
        authStore.setBusinessId(activeBizId);
      }
      try {
        const payload = mapFrontendItemToBackend(updatedService);
        const created = await api.items.create(payload);
        if (created?.id) {
          updatedService.id = created.id;
          emitItemsUpdate('services', inMemoryServices);
        }
      } catch (err) {
        console.warn('[itemsStorage] Async service create to backend failed:', err);
      }
    }

    emitItemsUpdate('services', inMemoryServices);
    return inMemoryServices;
  },

  setServices: (services) => {
    inMemoryServices = services;
    emitItemsUpdate('services', inMemoryServices);
    return services;
  },

  deleteService: async (id) => {
    inMemoryServices = inMemoryServices.filter((s) => String(s.id) !== String(id));
    emitItemsUpdate('services', inMemoryServices);
    const validId = cleanUuid(id);
    if (validId) {
      try {
        await api.items.delete(validId);
      } catch (err) {
        console.warn('[itemsStorage] Backend service delete failed:', err);
      }
    }
    return inMemoryServices;
  },

  // 3. Transactions / Stock Movements
  getTransactions: () => inMemoryTransactions,
  fetchStockHistory: async (productId) => {
    const validId = cleanUuid(productId);
    if (!validId) return inMemoryTransactions[productId] || [];
    try {
      const history = await api.items.getStockHistory(validId);
      if (Array.isArray(history)) {
        const prod = inMemoryProducts.find((p) => String(p.id) === String(productId));
        const backendTxs = history.map((sm) => {
          const typeUpper = (sm.type || '').toUpperCase();
          const refUpper = String(sm.referenceNumber || sm.notes || '').trim().toUpperCase();
          let displayType = 'Stock Movement';
          if (refUpper.startsWith('DC-') || typeUpper === 'DELIVERY_CHALLAN') {
            displayType = 'Delivery Challan';
          } else if (typeUpper === 'SALE_RETURN' || refUpper.startsWith('CN-') || refUpper.startsWith('RET-') || refUpper.startsWith('SR-')) {
            displayType = 'Sale Return';
          } else if (typeUpper === 'SALE' || refUpper.startsWith('INV-')) {
            displayType = 'Sale Invoice';
          } else if (typeUpper === 'PURCHASE' || refUpper.startsWith('BILL-')) {
            displayType = 'Purchase Bill';
          } else if (typeUpper === 'PURCHASE_RETURN' || refUpper.startsWith('PR-') || refUpper.startsWith('DN-')) {
            displayType = 'Purchase Return';
          } else if (typeUpper === 'OPENING' || refUpper.startsWith('OPN-')) {
            displayType = 'Opening Stock';
          } else {
            displayType = Number(sm.quantityChange || 0) >= 0 ? 'Stock In' : 'Stock Out';
          }

          const notes = sm.notes || '';
          let godown = 'Main Godown';
          if (notes.includes('(') && notes.includes(')')) {
            godown = notes.substring(notes.indexOf('(') + 1, notes.indexOf(')'));
          }

          const rawPrice = sm.price ?? prod?.salesPrice ?? prod?.salePrice ?? 0;
          const displayPrice = typeof rawPrice === 'string' && rawPrice.startsWith('₹')
            ? rawPrice
            : `₹ ${cleanNumber(rawPrice).toFixed(2)}`;

          return {
            id: sm.id || Date.now(),
            type: displayType,
            refNo: sm.referenceNumber || sm.notes || `ADJ-${(sm.id || '').slice(0, 4)}`,
            name: sm.partyName || (displayType === 'Sale Invoice' ? 'Cash Sale' : (sm.notes || 'Stock Adjustment')),
            date: sm.date || (sm.createdAt ? sm.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10)),
            qty: Math.abs(Number(sm.quantityChange || 0)),
            price: displayPrice,
            status: sm.status || (typeUpper === 'ADJUSTMENT' ? 'Adjusted' : 'Completed'),
            godown: godown,
            createdBy: sm.createdBy || null,
            userId: sm.createdBy || null,
          };
        });

        const current = inMemoryTransactions[productId] || [];
        const merged = [...backendTxs];
        const seen = new Set(backendTxs.map((b) => `${b.type}_${b.refNo}_${b.date}_${b.qty}`));
        for (const localTx of current) {
          const key = `${localTx.type}_${localTx.refNo}_${localTx.date}_${localTx.qty}`;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(localTx);
          }
        }

        inMemoryTransactions = {
          ...inMemoryTransactions,
          [productId]: merged,
          [String(productId)]: merged,
        };
        if (prod?.name) {
          inMemoryTransactions[prod.name] = merged;
        }
        if (prod?.code) {
          inMemoryTransactions[prod.code] = merged;
        }
        safeStoreTransactions(inMemoryTransactions);
        emitItemsUpdate('transactions', inMemoryTransactions);

        // Reconcile product stock accurately with verified stock ledger movements
        if (prod && merged.length > 0) {
          let ledgerIn = 0;
          let ledgerOut = 0;
          const godownLedger = {};
          for (const tx of merged) {
            const q = Number(tx.qty) || 0;
            const type = (tx.type || '').toUpperCase();
            const gName = tx.godown || 'Main Godown';
            if (!godownLedger[gName]) godownLedger[gName] = 0;
            if (
              type.includes('OPENING') ||
              type.includes('PURCHASE BILL') ||
              type.includes('SALE RETURN') ||
              type.includes('STOCK IN') ||
              type === 'PURCHASE'
            ) {
              ledgerIn += q;
              godownLedger[gName] += q;
            } else if (
              type.includes('SALE INVOICE') ||
              type.includes('DELIVERY CHALLAN') ||
              type.includes('PURCHASE RETURN') ||
              type.includes('STOCK OUT') ||
              type === 'SALE'
            ) {
              ledgerOut += q;
              godownLedger[gName] -= q;
            }
          }
          const reconciledNetStock = ledgerIn - ledgerOut;
          prod.stock = reconciledNetStock;
          prod.currentStock = reconciledNetStock;
          prod.qty = reconciledNetStock;
          const primaryGodown = inMemoryGodowns[0]?.name || 'Main Godown';
          prod.godownStock = {
            ...(prod.godownStock || {}),
            ...godownLedger,
            [primaryGodown]: godownLedger[primaryGodown] !== undefined ? godownLedger[primaryGodown] : reconciledNetStock,
          };
          emitItemsUpdate('products', inMemoryProducts);
        }

        return merged;
      }
    } catch (err) {
      warnUnlessExpected('[itemsStorage] Failed to fetch stock history:', err);
    }
    return inMemoryTransactions[productId] || [];
  },

  saveTransaction: (productId, tx) => {
    const pKey = String(productId);
    const current = inMemoryTransactions[pKey] || inMemoryTransactions[productId] || [];
    const newTx = {
      ...tx,
      id: tx.id || Date.now(),
      refNo: tx.refNo || `ADJ-${Date.now().toString().slice(-4)}`,
      name: tx.name || tx.partyName || 'Stock Adjustment',
      date: tx.date || new Date().toISOString().slice(0, 10),
      status: tx.status || 'Adjusted',
      godown: tx.godown || 'Main Godown',
    };
    inMemoryTransactions = {
      ...inMemoryTransactions,
      [productId]: [newTx, ...current],
      [pKey]: [newTx, ...current],
    };
    safeStoreTransactions(inMemoryTransactions);
    emitItemsUpdate('transactions', inMemoryTransactions);
    return inMemoryTransactions;
  },
  addTransaction: function (productId, tx) {
    return this.saveTransaction(productId, tx);
  },

  adjustStock: async (productId, quantityChangeOrOpts, dateArg, reasonOrGodown, godownArg) => {
    let quantityChange = 0;
    let date = new Date().toISOString().split('T')[0];
    let reason = 'Stock adjustment';
    let targetGodown = 'Main Godown';

    if (quantityChangeOrOpts && typeof quantityChangeOrOpts === 'object') {
      quantityChange = Number(quantityChangeOrOpts.quantityChange || 0);
      if (quantityChangeOrOpts.date) date = String(quantityChangeOrOpts.date).slice(0, 10);
      reason = quantityChangeOrOpts.reason || 'Stock adjustment';
      targetGodown = quantityChangeOrOpts.godown || 'Main Godown';
    } else {
      quantityChange = Number(quantityChangeOrOpts || 0);
      if (dateArg && typeof dateArg === 'string') date = dateArg.slice(0, 10);
      if (typeof reasonOrGodown === 'string' && (reasonOrGodown.includes('Godown') || reasonOrGodown.includes('Warehouse'))) {
        targetGodown = reasonOrGodown;
      } else if (reasonOrGodown) {
        reason = reasonOrGodown;
      }
      if (godownArg) targetGodown = godownArg;
    }

    const prod = inMemoryProducts.find((p) => String(p.id) === String(productId));
    if (prod) {
      prod.qty = Number(prod.qty || 0) + quantityChange;
      prod.stock = prod.qty;
      prod.godownStock = prod.godownStock || { 'Main Godown': 0 };
      prod.godownStock[targetGodown] = Number(prod.godownStock[targetGodown] || 0) + quantityChange;
      emitItemsUpdate('products', inMemoryProducts);
    }

    // Record adjustment transaction in storage
    const adjTx = {
      id: Date.now(),
      type: quantityChange >= 0 ? 'Stock In' : 'Stock Out',
      refNo: `ADJ-${Date.now().toString().slice(-4)}`,
      name: reason || `Stock Adjustment (${targetGodown})`,
      date: date || new Date().toISOString().slice(0, 10),
      qty: Math.abs(quantityChange),
      price: prod ? (prod.salesPrice || prod.salePrice || '₹ 0.00') : '₹ 0.00',
      status: 'Adjusted',
      godown: targetGodown,
    };
    itemsStorage.saveTransaction(productId, adjTx);

    const validProductId = cleanUuid(productId);
    if (validProductId) {
      try {
        await api.items.adjustStock(validProductId, {
          quantityChange: Number(quantityChange),
          date: date,
          reason: reason || `Stock Adjustment (${targetGodown})`,
        });
      } catch (err) {
        console.warn('[itemsStorage] Backend stock adjustment failed:', err);
      }
    }
    return inMemoryProducts;
  },

  // 4. Categories
  getCategories: () => {
    if (!inMemoryCategories || inMemoryCategories.length === 0) {
      return [{ id: 'general', name: 'General' }];
    }
    const hasGeneral = inMemoryCategories.some(
      (c) => c && (String(c.id).toLowerCase() === 'general' || (c.name || '').trim().toLowerCase() === 'general')
    );
    if (!hasGeneral) {
      return [{ id: 'general', name: 'General' }, ...inMemoryCategories];
    }
    return inMemoryCategories;
  },
  saveCategory: (category) => {
    if (!category || !category.name) return inMemoryCategories;
    const cleanName = category.name.trim();

    // Check if category already exists by ID (e.g. edit / rename)
    const targetId = category.id != null ? String(category.id) : null;
    const existingIdx = targetId
      ? inMemoryCategories.findIndex((c) => c && String(c.id) === targetId)
      : -1;

    if (existingIdx >= 0) {
      inMemoryCategories[existingIdx] = { ...inMemoryCategories[existingIdx], name: cleanName };
      emitItemsUpdate('categories', inMemoryCategories);
      return inMemoryCategories;
    }

    // Check if category already exists by Name (case-insensitive)
    const existingByName = inMemoryCategories.find(
      (c) => c && c.name && c.name.toLowerCase() === cleanName.toLowerCase()
    );

    if (existingByName) {
      return inMemoryCategories;
    }

    const newCat = {
      id: category.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `cat_${Date.now()}`),
      name: cleanName,
    };
    inMemoryCategories = [...inMemoryCategories, newCat];
    emitItemsUpdate('categories', inMemoryCategories);

    api.items.createCategory(cleanName)
      .then((created) => {
        if (created?.id) {
          newCat.id = created.id;
          emitItemsUpdate('categories', inMemoryCategories);
        }
      })
      .catch((err) => {
        console.warn('[itemsStorage] Backend createCategory failed:', err);
      });

    return inMemoryCategories;
  },

  /**
   * Renames a category on the server (which also renames it on its items), then in the cache. A failure reaches
   * the caller and changes nothing locally.
   */
  renameCategory: async (id, newName) => {
    const cleanName = String(newName || '').trim();
    if (!cleanName) throw new Error('Category name is required');
    const idx = inMemoryCategories.findIndex((c) => c && String(c.id) === String(id));
    if (idx < 0) throw new Error('Category not found');
    const oldName = inMemoryCategories[idx].name;
    const uuid = cleanUuid(id);
    const saved = uuid ? await api.items.updateCategory(uuid, cleanName) : null;
    const finalName = saved?.name || cleanName;
    inMemoryCategories[idx] = { ...inMemoryCategories[idx], name: finalName };
    const rename = (p) => {
      if (!p) return p;
      const sameId = p.categoryId && String(p.categoryId) === String(id);
      const sameName = oldName && String(p.category || '').toLowerCase() === String(oldName).toLowerCase();
      if (!sameId && !sameName) return p;
      return { ...p, category: finalName, itemCategory: finalName, categories: [finalName] };
    };
    inMemoryProducts = inMemoryProducts.map(rename);
    inMemoryServices = inMemoryServices.map(rename);
    emitItemsUpdate('categories', inMemoryCategories);
    emitItemsUpdate('products', inMemoryProducts);
    return inMemoryCategories;
  },

  deleteCategory: (id) => {
    if (id === 'general' || String(id).toLowerCase() === 'general') {
      return inMemoryCategories;
    }
    inMemoryCategories = inMemoryCategories.filter((c) => String(c.id) !== String(id));
    emitItemsUpdate('categories', inMemoryCategories);
    return inMemoryCategories;
  },

  setCategories: (categories) => {
    if (Array.isArray(categories)) {
      const seenIds = new Set();
      const seenNames = new Set();
      const uniqueCats = [];
      for (const c of categories) {
        if (!c) continue;
        const id = c.id != null ? String(c.id) : null;
        const name = (c.name || '').trim();
        const nameLower = name.toLowerCase();
        if (id && seenIds.has(id)) continue;
        if (nameLower && seenNames.has(nameLower)) continue;
        if (id) seenIds.add(id);
        if (nameLower) seenNames.add(nameLower);
        uniqueCats.push(c);
      }
      const hasGeneral = uniqueCats.some(
        (c) => c && (String(c.id).toLowerCase() === 'general' || (c.name || '').trim().toLowerCase() === 'general')
      );
      if (!hasGeneral) {
        uniqueCats.unshift({ id: 'general', name: 'General' });
      }
      inMemoryCategories = uniqueCats;
    } else {
      inMemoryCategories = categories || [{ id: 'general', name: 'General' }];
    }
    emitItemsUpdate('categories', inMemoryCategories);
    return inMemoryCategories;
  },

  moveItemsToCategory: (productIds, targetCategoryName) => {
    if (!Array.isArray(productIds) || productIds.length === 0) {
      return inMemoryProducts;
    }

    const idSet = new Set(productIds.map((id) => String(id)));
    const catNameRaw =
      typeof targetCategoryName === 'object' && targetCategoryName !== null
        ? (targetCategoryName.name || '')
        : String(targetCategoryName || '');
    const cleanName = catNameRaw.trim();
    const isUncategorized =
      !cleanName ||
      cleanName === 'not_in_any' ||
      cleanName.toLowerCase() === 'items not in any category';

    let matchedCat = null;
    if (!isUncategorized) {
      matchedCat = inMemoryCategories.find(
        (c) =>
          c &&
          ((c.name && c.name.toLowerCase() === cleanName.toLowerCase()) ||
            String(c.id) === cleanName)
      );

      if (!matchedCat) {
        matchedCat = { id: Date.now(), name: cleanName };
        inMemoryCategories = [...inMemoryCategories, matchedCat];
        emitItemsUpdate('categories', inMemoryCategories);

        api.items
          .createCategory(cleanName)
          .then((created) => {
            if (created?.id) {
              matchedCat.id = created.id;
              inMemoryProducts = inMemoryProducts.map((p) => {
                if (p && idSet.has(String(p.id))) {
                  const withId = { ...p, categoryId: created.id };
                  const vId = cleanUuid(p.id);
                  if (vId) {
                    api.items.update(vId, mapFrontendItemToBackend(withId)).catch(() => {});
                  }
                  return withId;
                }
                return p;
              });
              emitItemsUpdate('categories', inMemoryCategories);
              emitItemsUpdate('products', inMemoryProducts);
            }
          })
          .catch((err) => {
            console.warn('[itemsStorage] Backend createCategory failed during move:', err);
          });
      }
    }

    const finalCategoryName = isUncategorized ? '' : (matchedCat ? matchedCat.name : cleanName);
    const finalCategories = isUncategorized || !finalCategoryName ? [] : [finalCategoryName];
    const finalCategoryId = isUncategorized ? null : (matchedCat?.id || null);

    // Update products in-memory
    inMemoryProducts = inMemoryProducts.map((p) => {
      if (p && idSet.has(String(p.id))) {
        const updated = {
          ...p,
          category: finalCategoryName,
          categories: finalCategories,
          categoryId: finalCategoryId || p.categoryId,
        };

        const validId = cleanUuid(p.id);
        if (validId) {
          try {
            const payload = mapFrontendItemToBackend(updated);
            api.items.update(validId, payload).catch((err) => {
              console.warn('[itemsStorage] Failed to update product category on backend:', err);
            });
          } catch (err) {
            console.warn('[itemsStorage] Failed to map product for category update:', err);
          }
        }
        return updated;
      }
      return p;
    });

    // Also update any matching services in-memory
    let servicesChanged = false;
    inMemoryServices = inMemoryServices.map((s) => {
      if (s && idSet.has(String(s.id))) {
        servicesChanged = true;
        const updated = {
          ...s,
          category: finalCategoryName,
          categories: finalCategories,
          categoryId: finalCategoryId || s.categoryId,
        };
        const validId = cleanUuid(s.id);
        if (validId) {
          try {
            const payload = mapFrontendItemToBackend(updated);
            api.items.update(validId, payload).catch((err) => {
              console.warn('[itemsStorage] Failed to update service category on backend:', err);
            });
          } catch (err) {
            console.warn('[itemsStorage] Failed to map service for category update:', err);
          }
        }
        return updated;
      }
      return s;
    });

    emitItemsUpdate('products', inMemoryProducts);
    if (servicesChanged) {
      emitItemsUpdate('services', inMemoryServices);
    }

    return inMemoryProducts;
  },

  // 5. Units
  getUnits: () => [...inMemoryUnits],
  saveUnit: async (unit, previousName) => {
    if (!unit || (!unit.fullName && !unit.name)) return [...inMemoryUnits];
    const fullName = (unit.fullName || unit.name || '').trim().toUpperCase();
    const shortName = (unit.shortName || unit.symbol || fullName).trim();
    const prevUpper = previousName ? String(previousName).trim().toUpperCase() : null;
    const targetIdStr = unit.id ? String(unit.id) : null;

    const idx = inMemoryUnits.findIndex(
      (u) =>
        (targetIdStr && String(u.id) === targetIdStr) ||
        (prevUpper && (u.fullName || u.name || '').toUpperCase() === prevUpper) ||
        ((u.fullName || u.name || '').toUpperCase() === fullName)
    );

    let unitToSave;
    if (idx >= 0) {
      unitToSave = { ...inMemoryUnits[idx], fullName, shortName };
      if (unit.id) unitToSave.id = unit.id;
      inMemoryUnits = inMemoryUnits.map((u, i) => (i === idx ? unitToSave : u));
    } else {
      unitToSave = {
        id: unit.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `unit_${Date.now()}`),
        fullName,
        shortName,
      };
      inMemoryUnits = [unitToSave, ...inMemoryUnits];
    }

    emitItemsUpdate('units', [...inMemoryUnits]);

    // Update matching products if name changed
    if (prevUpper && prevUpper !== fullName) {
      inMemoryProducts = inMemoryProducts.map((p) => {
        if (p && ((p.unit || '').toUpperCase() === prevUpper || (p.unitName || '').toUpperCase() === prevUpper)) {
          return { ...p, unit: shortName };
        }
        return p;
      });
      emitItemsUpdate('products', inMemoryProducts);
    }

    const validId = cleanUuid(unitToSave.id);
    try {
      if (idx >= 0 && validId) {
        const res = await api.items.updateUnit(validId, { name: fullName, shortName });
        if (res?.id) {
          unitToSave.id = res.id;
        }
      } else {
        const created = await api.items.createUnit({ name: fullName, shortName });
        if (created?.id) {
          unitToSave.id = created.id;
        }
      }

      inMemoryUnits = inMemoryUnits.map((u) =>
        (u.fullName || u.name || '').toUpperCase() === fullName ? { ...u, id: unitToSave.id } : u
      );
      emitItemsUpdate('units', [...inMemoryUnits]);
    } catch (err) {
      console.warn('[itemsStorage] Backend unit save failed:', err);
    }

    return [...inMemoryUnits];
  },

  setUnits: (units) => {
    inMemoryUnits = Array.isArray(units) ? [...units] : [];
    emitItemsUpdate('units', [...inMemoryUnits]);
    return [...inMemoryUnits];
  },

  deleteUnit: async (idOrName) => {
    if (!idOrName) return [...inMemoryUnits];
    const targetStr = String(idOrName).trim();
    const targetUpper = targetStr.toUpperCase();

    // Find target in memory
    const target = inMemoryUnits.find(
      (u) =>
        String(u.id) === targetStr ||
        (u.fullName || '').toUpperCase() === targetUpper ||
        (u.name || '').toUpperCase() === targetUpper
    );

    // Remove from in-memory cache
    inMemoryUnits = inMemoryUnits.filter(
      (u) =>
        String(u.id) !== targetStr &&
        (u.fullName || '').toUpperCase() !== targetUpper &&
        (u.name || '').toUpperCase() !== targetUpper
    );

    emitItemsUpdate('units', [...inMemoryUnits]);

    // Send delete request to backend database
    const targetId = cleanUuid(target?.id) || cleanUuid(targetStr);
    try {
      if (targetId) {
        await api.items.deleteUnit(targetId);
      } else {
        await api.items.deleteUnit(target?.fullName || target?.name || targetStr);
      }
    } catch (err) {
      console.warn('[itemsStorage] Backend deleteUnit failed:', err);
    }

    return [...inMemoryUnits];
  },

  // 6. Conversions
  getConversions: () => ({ ...inMemoryConversions }),
  saveConversion: async (unitKey, conversion) => {
    const key = String(unitKey || conversion?.baseUnitName || '').trim().toUpperCase();
    if (!key) return { ...inMemoryConversions };
    const currentList = inMemoryConversions[key] || [];
    const baseUnitObj = inMemoryUnits.find(
      (u) => (u.fullName || u.name || '').trim().toUpperCase() === key
    );
    const isEdit = Boolean(conversion?.id && currentList.some((c) => String(c.id) === String(conversion.id)));
    const tempId = conversion?.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `conv_${Date.now()}`);
    const newConv = {
      id: tempId,
      baseUnitId: conversion?.baseUnitId || baseUnitObj?.id || null,
      baseUnitName: key,
      targetUnitId: conversion?.targetUnitId || null,
      targetUnitName: conversion?.targetUnitName || conversion?.equals || '',
      rate: Number(conversion?.rate) > 0 ? Number(conversion.rate) : 1,
      base: conversion?.base || `1 ${key}`,
      equals: conversion?.equals || '',
    };

    inMemoryConversions = {
      ...inMemoryConversions,
      [key]: isEdit
        ? currentList.map((c) => (String(c.id) === String(tempId) ? newConv : c))
        : [...currentList, newConv],
    };
    emitItemsUpdate('conversions', { ...inMemoryConversions });

    try {
      const payload = {
        baseUnitId: cleanUuid(newConv.baseUnitId),
        baseUnitName: newConv.baseUnitName,
        targetUnitId: cleanUuid(newConv.targetUnitId),
        targetUnitName: newConv.targetUnitName,
        rate: newConv.rate,
        base: newConv.base,
        equals: newConv.equals,
      };
      const validConvId = cleanUuid(tempId);
      const saved = isEdit && validConvId
        ? await api.items.updateUnitConversion(validConvId, payload)
        : await api.items.createUnitConversion(payload);
      if (saved?.id) {
        inMemoryConversions = {
          ...inMemoryConversions,
          [key]: (inMemoryConversions[key] || []).map((c) =>
            String(c.id) === String(tempId)
              ? {
                  ...c,
                  id: saved.id,
                  baseUnitId: saved.baseUnitId ?? c.baseUnitId,
                  targetUnitId: saved.targetUnitId ?? c.targetUnitId,
                  rate: saved.rate ?? c.rate,
                  base: saved.base || c.base,
                  equals: saved.equals || c.equals,
                }
              : c
          ),
        };
        emitItemsUpdate('conversions', { ...inMemoryConversions });
      }
    } catch (err) {
      console.warn('[itemsStorage] Backend saveConversion failed:', err);
    }

    return { ...inMemoryConversions };
  },

  deleteConversion: async (unitKey, conversionId) => {
    const key = String(unitKey || '').trim().toUpperCase();
    const currentList = inMemoryConversions[key] || [];
    inMemoryConversions = {
      ...inMemoryConversions,
      [key]: currentList.filter((c) => String(c.id) !== String(conversionId)),
    };
    emitItemsUpdate('conversions', { ...inMemoryConversions });

    const validConvId = cleanUuid(conversionId);
    if (validConvId) {
      try {
        await api.items.deleteUnitConversion(validConvId);
      } catch (err) {
        console.warn('[itemsStorage] Backend deleteConversion failed:', err);
      }
    }
    return { ...inMemoryConversions };
  },

  // 7. Godowns
  getGodowns: () => {
    if (Array.isArray(inMemoryGodowns) && inMemoryGodowns.length > 0) {
      return deduplicateGodowns(inMemoryGodowns);
    }
    return DEFAULT_GODOWNS;
  },
  saveGodown: async (godown) => {
    if (!godown || !godown.name) return deduplicateGodowns(inMemoryGodowns);
    const sanitizedGodown = {
      ...godown,
      gstin: godown.gstin !== undefined ? (godown.gstin ? formatGstinInput(godown.gstin) : '') : undefined,
    };
    const targetId = sanitizedGodown.id;
    const isEdit = inMemoryGodowns.some((g) => g.id && targetId && String(g.id) === String(targetId));

    let updatedGodown;
    if (isEdit) {
      const idx = inMemoryGodowns.findIndex((g) => String(g.id) === String(targetId));
      updatedGodown = { ...inMemoryGodowns[idx], ...sanitizedGodown };
      inMemoryGodowns[idx] = updatedGodown;
      inMemoryGodowns = deduplicateGodowns(inMemoryGodowns);
      emitItemsUpdate('godowns', inMemoryGodowns);

      if (targetId && typeof targetId === 'string' && targetId.includes('-')) {
        try {
          const res = await api.godowns.update(targetId, {
            name: updatedGodown.name,
            type: updatedGodown.type,
            phone: updatedGodown.phone,
            email: updatedGodown.email,
            gstin: updatedGodown.gstin,
            address: updatedGodown.address,
            pincode: updatedGodown.pincode,
            isDefault: updatedGodown.isDefault,
          });
          if (res) Object.assign(updatedGodown, res);
        } catch (err) {
          console.warn('[itemsStorage] Async godown update failed:', err);
        }
      }
    } else {
      const targetName = (sanitizedGodown.name || '').trim().toLowerCase();
      const existing = inMemoryGodowns.find((g) => (g.name || '').trim().toLowerCase() === targetName);
      if (existing) {
        return deduplicateGodowns(inMemoryGodowns);
      }
      updatedGodown = {
        ...sanitizedGodown,
        id: sanitizedGodown.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `gdn_${Date.now()}`),
      };
      inMemoryGodowns = deduplicateGodowns([...inMemoryGodowns, updatedGodown]);
      emitItemsUpdate('godowns', inMemoryGodowns);

      try {
        const res = await api.godowns.create({
          name: updatedGodown.name,
          type: updatedGodown.type,
          phone: updatedGodown.phone,
          email: updatedGodown.email,
          gstin: updatedGodown.gstin,
          address: updatedGodown.address,
          pincode: updatedGodown.pincode,
          isDefault: updatedGodown.isDefault,
        });
        if (res?.id) {
          updatedGodown.id = res.id;
          inMemoryGodowns = deduplicateGodowns(inMemoryGodowns);
          emitItemsUpdate('godowns', inMemoryGodowns, { preserveCache: true });
        }
      } catch (err) {
        console.warn('[itemsStorage] Async godown create failed:', err);
      }
    }

    inMemoryGodowns = deduplicateGodowns(inMemoryGodowns);
    emitItemsUpdate('godowns', inMemoryGodowns);
    return inMemoryGodowns;
  },

  deleteGodown: async (id) => {
    inMemoryGodowns = deduplicateGodowns(inMemoryGodowns.filter((g) => String(g.id) !== String(id)));
    emitItemsUpdate('godowns', inMemoryGodowns);
    if (id && typeof id === 'string' && id.includes('-')) {
      try {
        await api.godowns.delete(id);
      } catch (err) {
        console.warn('[itemsStorage] Async godown delete failed:', err);
      }
    }
    return inMemoryGodowns;
  },

  // 8. Godown Transfers
  getGodownTransfers: () => inMemoryGodownTransfers,
  setGodownTransfers: (transfers) => {
    if (Array.isArray(transfers)) {
      inMemoryGodownTransfers = transfers;
      emitItemsUpdate('godownTransfers', inMemoryGodownTransfers);
    }
    return inMemoryGodownTransfers;
  },
  fetchGodownTransfers: async () => {
    try {
      const res = await api.godowns.listTransfers();
      const list = Array.isArray(res) ? res : (res?.content || []);
      if (Array.isArray(list)) {
        inMemoryGodownTransfers = list;
        emitItemsUpdate('godownTransfers', inMemoryGodownTransfers);
      }
      return inMemoryGodownTransfers;
    } catch (err) {
      console.warn('[itemsStorage] Failed to fetch stock transfers from database:', err);
      return inMemoryGodownTransfers;
    }
  },
  saveGodownTransfer: async (transfer) => {
    const newTransfer = { ...transfer, id: transfer.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `trf_${Date.now()}`) };
    inMemoryGodownTransfers = [newTransfer, ...inMemoryGodownTransfers];
    emitItemsUpdate('godownTransfers', inMemoryGodownTransfers);

    try {
      const res = await api.godowns.createTransfer({
        transferNo: newTransfer.transferNo,
        date: newTransfer.date,
        fromGodown: newTransfer.fromGodown,
        toGodown: newTransfer.toGodown,
        fromGodownId: newTransfer.fromGodownId,
        toGodownId: newTransfer.toGodownId,
        notes: newTransfer.notes,
        items: (newTransfer.items || []).map((itm) => ({
          itemId: itm.itemId,
          code: itm.code,
          name: itm.name,
          transferQty: Number(itm.transferQty || itm.quantity || 0),
        })),
      });
      if (res?.id) {
        newTransfer.id = res.id;
        emitItemsUpdate('godownTransfers', inMemoryGodownTransfers);
      }
    } catch (err) {
      console.warn('[itemsStorage] Async stock transfer create failed:', err);
    }

    return inMemoryGodownTransfers;
  },

  transferStock: (itemName, fromGodown, toGodown, qty) => {
    const qtyNum = Number(qty) || 0;
    if (qtyNum <= 0) return inMemoryProducts;
    const p = inMemoryProducts.find((x) =>
      (x.name && x.name.toLowerCase() === String(itemName).toLowerCase()) ||
      (x.id && String(x.id) === String(itemName))
    );

    if (p) {
      if (!p.godownStock || typeof p.godownStock !== 'object') {
        p.godownStock = { [fromGodown]: Number(p.qty || p.stock || 0) };
      }
      p.godownStock[fromGodown] = Math.max(0, (Number(p.godownStock[fromGodown]) || 0) - qtyNum);
      p.godownStock[toGodown] = (Number(p.godownStock[toGodown]) || 0) + qtyNum;
      emitItemsUpdate('products', inMemoryProducts);
    }
    return inMemoryProducts;
  },

  // Summary helpers for analytics & reports
  getCategoryWiseSummary: () => {
    const categories = inMemoryCategories.filter((c) => c.id !== 'not_in_any');
    const products = inMemoryProducts;

    const catNames = new Set(categories.map((c) => c.name));
    products.forEach((p) => {
      if (p.category && String(p.category).trim()) {
        catNames.add(String(p.category).trim());
      }
    });

    const categoryList = catNames.size > 0
      ? Array.from(catNames).map((name, idx) => ({ id: idx + 1, name }))
      : categories;

    const summary = categoryList.map((cat, idx) => {
      const catLower = (cat.name || '').trim().toLowerCase();
      const catProducts = products.filter((p) => {
        if (p.category) {
          return String(p.category).trim().toLowerCase() === catLower;
        }
        return false;
      });

      const stockQty = catProducts.reduce((sum, p) => sum + (Number(p.qty || p.stock) || 0), 0);
      const stockValue = catProducts.reduce((sum, p) => {
        const pQty = Number(p.qty || p.stock) || 0;
        const price = Number(p.purchasePrice || p.salesPrice || 0);
        return sum + pQty * price;
      }, 0);

      return {
        id: cat.id || idx + 1,
        category: cat.name,
        stockQty,
        stockValue,
        itemCount: catProducts.length,
      };
    });

    return summary;
  },

  getStockSummaryByCategory: () => {
    return itemsStorage.getCategoryWiseSummary();
  },

  // `movementsOf(product)` gives the product's document lines (utils/documentLines); without it the local history is used.
  getCategoryWiseSalePurchaseSummary: (partyFilter = '', fromDate, toDate, movementsOf) => {
    const rawCategories = inMemoryCategories.filter((c) => c && c.id !== 'not_in_any');
    const products = inMemoryProducts;
    const transactions = inMemoryTransactions;

    // Deduplicate categories by ID and Name, and also include any categories referenced on products
    const seenCatKeys = new Set();
    const categories = [];

    for (const cat of rawCategories) {
      if (!cat) continue;
      const key = (cat.name || '').trim().toLowerCase();
      const idKey = cat.id != null ? String(cat.id) : null;
      if (!key) continue;
      if (seenCatKeys.has(key) || (idKey && seenCatKeys.has(idKey))) continue;
      seenCatKeys.add(key);
      if (idKey) seenCatKeys.add(idKey);
      categories.push(cat);
    }

    products.forEach((p) => {
      const pCat = (p.category || '').trim();
      const pCatLower = pCat.toLowerCase();
      if (pCat && !seenCatKeys.has(pCatLower)) {
        seenCatKeys.add(pCatLower);
        categories.push({
          id: `cat_prod_${categories.length + 1}`,
          name: pCat,
        });
      }
    });

    return categories.map((cat, idx) => {
      const catLower = (cat.name || '').trim().toLowerCase();
      const catProducts = products.filter((p) => {
        return (p.category || '').trim().toLowerCase() === catLower;
      });

      let saleQty = 0;
      let totalSaleAmount = 0;
      let purchaseQty = 0;
      let totalPurchaseAmount = 0;

      catProducts.forEach((p) => {
        const prodTx = movementsOf ? movementsOf(p) : transactions[p.id] || [];
        prodTx.forEach((tx) => {
          if (fromDate && toDate && !isDateInRange(tx.date || tx.createdAt, fromDate, toDate)) {
            return;
          }
          const txParty = tx.party || tx.name;
          if (partyFilter && txParty && !txParty.toLowerCase().includes(partyFilter.toLowerCase())) {
            return;
          }
          const txPrice = Number(tx.price || 0);
          const txQty = Number(tx.qty || 0);
          const amount = Number(tx.amount ?? txQty * txPrice) || 0;

          if (tx.type === 'Sale') {
            saleQty += txQty;
            totalSaleAmount += amount;
          } else if (tx.type === 'Purchase') {
            purchaseQty += txQty;
            totalPurchaseAmount += amount;
          }
        });
      });

      return {
        id: cat.id != null ? cat.id : idx + 1,
        category: cat.name,
        party: partyFilter || 'All Parties',
        saleQty,
        totalSaleAmount,
        purchaseQty,
        totalPurchaseAmount,
      };
    });
  },

  getCategoryWiseProfitLossSummary: (fromDate, toDate, movementsOf) => {
    const rawCategories = inMemoryCategories.filter((c) => c && c.id !== 'not_in_any');
    const products = inMemoryProducts;
    const transactions = inMemoryTransactions;

    const seenCatKeys = new Set();
    const categories = [];

    for (const cat of rawCategories) {
      if (!cat) continue;
      const key = (cat.name || '').trim().toLowerCase();
      const idKey = cat.id != null ? String(cat.id) : null;
      if (!key) continue;
      if (seenCatKeys.has(key) || (idKey && seenCatKeys.has(idKey))) continue;
      seenCatKeys.add(key);
      if (idKey) seenCatKeys.add(idKey);
      categories.push(cat);
    }

    products.forEach((p) => {
      const pCat = (p.category || '').trim();
      const pCatLower = pCat.toLowerCase();
      if (pCat && !seenCatKeys.has(pCatLower)) {
        seenCatKeys.add(pCatLower);
        categories.push({
          id: `cat_prod_${categories.length + 1}`,
          name: pCat,
        });
      }
    });

    return categories.map((cat, idx) => {
      const catLower = (cat.name || '').trim().toLowerCase();
      const catProducts = products.filter((p) => (p.category || '').trim().toLowerCase() === catLower);

      let totalSale = 0;
      let totalPurchase = 0;

      catProducts.forEach((p) => {
        const prodTx = movementsOf ? movementsOf(p) : transactions[p.id] || [];
        prodTx.forEach((tx) => {
          if (fromDate && toDate && !isDateInRange(tx.date || tx.createdAt, fromDate, toDate)) {
            return;
          }
          const txPrice = Number(tx.price || 0);
          const txQty = Number(tx.qty || 0);
          const amount = Number(tx.taxable ?? txQty * txPrice) || 0; // profit is worked out before tax

          if (tx.type === 'Sale') {
            totalSale += amount;
          } else if (tx.type === 'Purchase') {
            totalPurchase += amount;
          }
        });
      });

      const grossProfit = totalSale - totalPurchase;
      return {
        id: cat.id != null ? cat.id : idx + 1,
        category: cat.name,
        totalSale,
        totalPurchase,
        grossProfit,
        netProfit: grossProfit,
        productCount: catProducts.length,
      };
    });
  },

  getProductStock,
  normalizeProductGodownStock,
};

if (typeof window !== 'undefined') {
  const handleUserSessionChange = () => {
    inMemoryTransactions = {};
    emitItemsUpdate('transactions', inMemoryTransactions);
  };
  window.addEventListener('taxzilla_user_session_switched', handleUserSessionChange);
  window.addEventListener('taxzilla_auth_changed', handleUserSessionChange);
  window.addEventListener('taxzilla_active_firm_changed', () => {
    // Drop everything that belongs to the previous firm before loading the new one.
    itemsFirmEpoch += 1;
    itemsSyncInFlight = null;
    lastItemsSyncTime = 0;
    hasBootstrappedItems = false;
    inMemoryProducts = [];
    inMemoryServices = [];
    inMemoryCategories = [];
    inMemoryUnits = [];
    inMemoryTransactions = {};
    inMemoryConversions = {};
    inMemoryGodowns = [...DEFAULT_GODOWNS];
    inMemoryGodownTransfers = [];
    itemsStorage.emitUpdate();
    itemsStorage.syncFromBackend().catch(() => {});
  });
}

export default itemsStorage;
