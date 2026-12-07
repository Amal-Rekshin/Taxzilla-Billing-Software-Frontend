import itemsStorage, { mapBackendItemToFrontend } from '../utils/itemsStorage';

export const BASE_CATALOG_ITEMS = [];

/** Catalog shape of a stored product (the shape every invoice row's item selection expects). */
export function productToCatalogItem(p) {
  const salePriceNum = parseFloat(String(p.salesPrice || p.salePrice || 0).replace(/[^0-9.]/g, '')) || 0;
  const purchasePriceNum = parseFloat(String(p.purchasePrice || 0).replace(/[^0-9.]/g, '')) || 0;
  const mrpNum = parseFloat(String(p.mrp !== undefined && p.mrp !== null && p.mrp !== '' ? p.mrp : salePriceNum).replace(/[^0-9.]/g, '')) || salePriceNum;
  const taxRateClean = p.taxRate ? String(p.taxRate).replace(/[^0-9.]/g, '') : (p.taxPercent ? String(p.taxPercent).replace(/[^0-9.]/g, '') : '0');
  const catName = p.category || (Array.isArray(p.categories) && p.categories[0]) || p.itemCategory || 'General';
  const hsnVal = p.hsn || p.hsnSac || '';
  const countVal = (p.count !== undefined && p.count !== null && String(p.count) !== '0') ? String(p.count) : '';
  const discOnMrpVal = p.discOnMrp !== undefined && p.discOnMrp !== null && p.discOnMrp !== ''
    ? String(p.discOnMrp)
    : (p.discMrpSale !== undefined && p.discMrpSale !== null && p.discMrpSale !== ''
        ? String(p.discMrpSale)
        : (p.discOnMrpSale !== undefined && p.discOnMrpSale !== null && p.discOnMrpSale !== '' ? String(p.discOnMrpSale) : ''));
  const unitVal = p.unit || p.unitName || 'NOS';
  const wsPriceNum = p.wholesalePrice ? parseFloat(String(p.wholesalePrice).replace(/[^0-9.]/g, '')) || 0 : 0;

  return {
    id: p.id,
    name: p.name,
    code: p.code || p.itemCode || '',
    itemCode: p.code || p.itemCode || '',
    hsn: hsnVal,
    hsnSac: hsnVal,
    category: catName,
    itemCategory: catName,
    salePrice: salePriceNum,
    salesPrice: salePriceNum,
    purchasePrice: purchasePriceNum,
    wholesalePrice: wsPriceNum,
    mfgCost: p.mfgCost || '0',
    stock: p.qty !== undefined ? Number(p.qty) : (p.stock !== undefined ? Number(p.stock) : 0),
    godownStock: p.godownStock || {},
    stockColor: (Number(p.qty || p.stock) || 0) > 0 ? 'text-emerald-600' : 'text-rose-600',
    unit: unitVal,
    unitName: unitVal,
    batchNo: p.batchNo || '',
    serialNo: p.serialNo || '',
    count: countVal,
    modelNo: p.modelNo || '',
    expDate: p.expDate || '',
    mfgDate: p.mfgDate || '',
    mrp: String(mrpNum || ''),
    discOnMrp: discOnMrpVal,
    discMrpSale: discOnMrpVal,
    size: p.size || '',
    taxPercent: taxRateClean,
    taxRate: taxRateClean,
    description: p.description || p.name || '',
  };
}

/** Catalog shape of a stored service. */
export function serviceToCatalogItem(s) {
  const rawPrice = s.salePrice ?? s.salesPrice ?? s.price ?? s.charge ?? s.rate ?? 0;
  const priceNum = parseFloat(String(rawPrice).replace(/[^0-9.]/g, '')) || 0;
  const purchasePriceNum = parseFloat(String(s.purchasePrice || 0).replace(/[^0-9.]/g, '')) || 0;
  const hsnVal = s.sac || s.hsnSac || s.hsn || '';
  const catName = s.category || s.itemCategory || 'Services';
  const unitVal = s.unit || s.unitName || 'NOS';
  const taxRateClean = s.taxPercent !== undefined && s.taxPercent !== null && s.taxPercent !== ''
    ? String(s.taxPercent).replace(/[^0-9.]/g, '')
    : (s.taxRate !== undefined && s.taxRate !== null && s.taxRate !== '' ? String(s.taxRate).replace(/[^0-9.]/g, '') : '18');

  return {
    id: s.id,
    name: s.name,
    code: s.code || s.itemCode || '',
    itemCode: s.code || s.itemCode || '',
    hsn: hsnVal,
    hsnSac: hsnVal,
    sac: hsnVal,
    category: catName,
    itemCategory: catName,
    salePrice: priceNum,
    salesPrice: priceNum,
    price: priceNum,
    purchasePrice: purchasePriceNum,
    mfgCost: '0',
    stock: null,
    godownStock: {},
    stockColor: 'text-purple-600',
    unit: unitVal,
    unitName: unitVal,
    batchNo: '',
    modelNo: '',
    expDate: '',
    mfgDate: '',
    mrp: String(priceNum),
    discOnMrp: '',
    size: '',
    taxPercent: taxRateClean,
    taxRate: taxRateClean,
    description: s.description || s.name || '',
    isService: true,
    type: 'Service',
  };
}

/** Catalog shape of an item as returned by the backend (/items), with stock for the given godown. */
export function backendItemToCatalogItem(raw, godownName) {
  const front = mapBackendItemToFrontend(raw);
  if (!front) return null;
  if (front.type === 'Service') {
    return { ...serviceToCatalogItem(front), stock: null, stockInGodown: null };
  }
  const itm = productToCatalogItem(front);
  const cleanGodown = String(godownName || '').replace(/^Godown:\s*/i, '').trim();
  const stockInGodown = cleanGodown && cleanGodown !== 'All Godowns' && itm.godownStock && itm.godownStock[cleanGodown] !== undefined
    ? Number(itm.godownStock[cleanGodown]) || 0
    : itm.stock;
  return { ...itm, stockInGodown, stockColor: stockInGodown > 0 ? 'text-emerald-600' : 'text-rose-500' };
}


export function getLiveCatalogItems() {
  const mergedItems = [];
  const seenNames = new Set();
  const seenCodes = new Set();

  // 1. Stored products from itemsStorage
  try {
    const parsed = itemsStorage.getProducts();
    if (Array.isArray(parsed) && parsed.length > 0) {
      parsed.forEach((p) => {
        const nameLower = (p.name || '').trim().toLowerCase();
        const codeLower = (p.code || p.itemCode || '').trim().toLowerCase();
        if (nameLower) seenNames.add(nameLower);
        if (codeLower) seenCodes.add(codeLower);

        mergedItems.push(productToCatalogItem(p));
      });
    }
  } catch (e) {}

  // 2. Services from itemsStorage
  try {
    const parsedSrv = itemsStorage.getServices();
    if (Array.isArray(parsedSrv)) {
      parsedSrv.forEach((s) => {
        const nameLower = (s.name || '').trim().toLowerCase();
        const codeLower = (s.code || s.itemCode || '').trim().toLowerCase();
        if (nameLower && seenNames.has(nameLower)) return;
        if (codeLower && seenCodes.has(codeLower)) return;
        if (nameLower) seenNames.add(nameLower);
        if (codeLower) seenCodes.add(codeLower);

        mergedItems.push(serviceToCatalogItem(s));
      });
    }
  } catch (e) {}

  // 3. Any BASE_CATALOG_ITEMS not already merged
  BASE_CATALOG_ITEMS.forEach((b) => {
    const nameLower = (b.name || '').trim().toLowerCase();
    const codeLower = (b.code || '').trim().toLowerCase();
    if (nameLower && seenNames.has(nameLower)) return;
    if (codeLower && seenCodes.has(codeLower)) return;
    if (nameLower) seenNames.add(nameLower);
    if (codeLower) seenCodes.add(codeLower);

    mergedItems.push({
      ...b,
      salePrice: parseFloat(String(b.salePrice || 0).replace(/[^0-9.]/g, '')) || 0,
      purchasePrice: parseFloat(String(b.purchasePrice || 0).replace(/[^0-9.]/g, '')) || 0,
      stock: b.stock !== undefined ? Number(b.stock) : 0,
      mrp: String(b.mrp || b.salePrice || ''),
    });
  });

  return mergedItems;
}

export function getItemStockInGodown(item, godownName) {
  if (!item) return 0;
  const cleanGodown = String(godownName || '').replace(/^Godown:\s*/i, '').trim();
  if (!cleanGodown || cleanGodown === 'All Godowns' || cleanGodown === 'All Godown') {
    return item.stock !== undefined ? Number(item.stock) : (Number(item.qty) || 0);
  }
  if (item.godownStock && item.godownStock[cleanGodown] !== undefined) {
    return Number(item.godownStock[cleanGodown]) || 0;
  }
  return 0;
}

export function getCatalogItemsForGodown(godownName, options = { onlyInStock: false }) {
  const allItems = getLiveCatalogItems();
  const cleanGodown = String(godownName || '').replace(/^Godown:\s*/i, '').trim();
  const godown = (!cleanGodown || cleanGodown === 'All Godowns' || cleanGodown === 'All Godown') ? null : cleanGodown;

  const mapped = allItems.map((itm) => {
    if (itm.isService || itm.type === 'Service') {
      return {
        ...itm,
        stock: null,
        stockInGodown: null,
        godownStock: {},
        stockColor: 'text-purple-600',
      };
    }
    const stockInG = godown ? getItemStockInGodown(itm, godown) : (itm.stock !== undefined ? Number(itm.stock) : (Number(itm.qty) || 0));
    return {
      ...itm,
      stock: stockInG,
      stockInGodown: stockInG,
      godownStock: itm.godownStock || {},
      stockColor: stockInG > 0 ? 'text-emerald-600' : 'text-rose-500',
    };
  });

  return mapped;
}

export const SHARED_CATALOG_ITEMS = new Proxy(BASE_CATALOG_ITEMS, {
  get(target, prop) {
    const items = getLiveCatalogItems();
    if (prop === 'length') return items.length;
    if (prop === Symbol.iterator) {
      return items[Symbol.iterator].bind(items);
    }
    if (typeof prop === 'string' && !isNaN(Number(prop))) {
      return items[Number(prop)];
    }
    const val = items[prop];
    if (typeof val === 'function') {
      return val.bind(items);
    }
    return val !== undefined ? val : target[prop];
  }
});

export default SHARED_CATALOG_ITEMS;
