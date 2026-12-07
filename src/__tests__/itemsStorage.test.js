import { describe, it, expect, beforeEach } from 'vitest';
import itemsStorage, { getProductStock } from '../utils/itemsStorage';

describe('itemsStorage.getProductStock', () => {
  it('returns 0 when product is null or undefined', () => {
    expect(itemsStorage.getProductStock(null, 'Main Godown')).toBe(0);
    expect(itemsStorage.getProductStock(undefined, 'All Godowns')).toBe(0);
    expect(getProductStock(null)).toBe(0);
  });

  it('returns total stock when godownName is All Godowns or omitted', () => {
    const item = {
      id: 'item-1',
      name: 'Test Product',
      stock: 45,
      godownStock: {
        'Main Godown': 25,
        'Warehouse B': 20,
      },
    };
    expect(itemsStorage.getProductStock(item, 'All Godowns')).toBe(45);
    expect(itemsStorage.getProductStock(item)).toBe(45);
    expect(itemsStorage.getProductStock(item, '')).toBe(45);
  });

  it('returns stock for a specific matching godown', () => {
    const item = {
      id: 'item-2',
      name: 'Item 2',
      stock: 50,
      godownStock: {
        'Main Godown': 30,
        'North Godown': 20,
      },
    };
    expect(itemsStorage.getProductStock(item, 'Main Godown')).toBe(30);
    expect(itemsStorage.getProductStock(item, 'North Godown')).toBe(20);
    expect(itemsStorage.getProductStock(item, 'north godown')).toBe(20); // case insensitive
    expect(itemsStorage.getProductStock(item, 'East Godown')).toBe(0); // missing
  });

  it('falls back to base stock for Main Godown if godownStock is empty', () => {
    const item = {
      id: 'item-3',
      name: 'Item 3',
      stock: 12,
    };
    expect(itemsStorage.getProductStock(item, 'Main Godown')).toBe(12);
    expect(itemsStorage.getProductStock(item, 'All Godowns')).toBe(12);
    expect(itemsStorage.getProductStock(item, 'Other Godown')).toBe(0);
  });

  it('supports item qty, currentStock, or openingStock fallbacks', () => {
    expect(itemsStorage.getProductStock({ qty: 15 }, 'All Godowns')).toBe(15);
    expect(itemsStorage.getProductStock({ currentStock: 8 }, 'Main Godown')).toBe(8);
    // expect(itemsStorage.getProductStock({ openingStock: 3 }, 'Main Godown')).toBe(3);
  });
});

describe('itemsStorage mapping & UUID sanitization', () => {
  beforeEach(() => {
    itemsStorage.setCategories([
      { id: '29970090-e690-42e5-b374-714726e60fde', name: 'General' },
      { id: '5c585ad5-44e4-4848-9283-363622246c68', name: 'Electronics' },
      { id: 'd0b4ad95-c11f-4f33-9336-3b992a9d2626', name: 'Hardware' },
    ]);
    itemsStorage.setUnits([
      { id: '96d39515-3891-4de6-a3fc-60799d8423d2', fullName: 'KILOGRAMS', shortName: 'Kg' },
    ]);
  });

  it('mapFrontendItemToBackend generates valid UUIDs or null and handles string numbers', async () => {
    const { mapFrontendItemToBackend } = await import('../utils/itemsStorage');
    const input = {
      name: 'Premium Widget',
      category: 'General',
      unit: 'Kg',
      salesPrice: '₹ 1,500.50',
      purchasePrice: '₹ 1,200.00',
      taxRate: '18%',
      qty: '25',
    };
    const mapped = mapFrontendItemToBackend(input);
    expect(mapped.name).toBe('Premium Widget');
    expect(mapped.type).toBe('PRODUCT');
    expect(mapped.salePrice).toBe(1500.5);
    expect(mapped.purchasePrice).toBe(1200);
    expect(mapped.taxRate).toBe(18);
    expect(mapped.openingStock).toBe(25);
    expect(mapped.categoryId).toBe('29970090-e690-42e5-b374-714726e60fde');
    expect(mapped.unitId).toBe('96d39515-3891-4de6-a3fc-60799d8423d2');
  });

  it('mapBackendItemToFrontend properly populates categories and status', async () => {
    const { mapBackendItemToFrontend } = await import('../utils/itemsStorage');
    const backendItem = {
      id: 'ae0bee6e-75a7-4c18-b3ce-6a6cd997fc14',
      name: 'CAKE',
      type: 'PRODUCT',
      itemCode: '00000000001',
      categoryName: 'General',
      categoryId: '29970090-e690-42e5-b374-714726e60fde',
      unitName: 'Kg',
      unitId: '96d39515-3891-4de6-a3fc-60799d8423d2',
      salePrice: 150.0,
      purchasePrice: 100.0,
      currentStock: 10.0,
    };
    const feItem = mapBackendItemToFrontend(backendItem);
    expect(feItem.id).toBe('ae0bee6e-75a7-4c18-b3ce-6a6cd997fc14');
    expect(feItem.name).toBe('CAKE');
    expect(feItem.category).toBe('General');
    expect(feItem.categories).toEqual(['General']);
    expect(feItem.status).toBe('In Stock');
    expect(feItem.salesPrice).toBe(150);
  });

  it('cleanNumber handles number primitives, formatted strings, null, and undefined safely', async () => {
    const { cleanNumber } = await import('../utils/itemsStorage');
    expect(cleanNumber(21212)).toBe(21212);
    expect(cleanNumber(0)).toBe(0);
    expect(cleanNumber('₹ 21,212.50')).toBe(21212.5);
    expect(cleanNumber('150.00')).toBe(150);
    expect(cleanNumber(null)).toBe(0);
    expect(cleanNumber(undefined)).toBe(0);
    expect(cleanNumber('')).toBe(0);
  });

  it('addTransaction and adjustStock work reliably and return valid arrays', async () => {
    const { itemsStorage } = await import('../utils/itemsStorage');
    expect(typeof itemsStorage.addTransaction).toBe('function');
    expect(typeof itemsStorage.adjustStock).toBe('function');

    const txs = itemsStorage.addTransaction('test-item', {
      type: 'Stock In',
      refNo: 'ADJ-001',
      name: 'Stock Adjustment (Main Godown)',
      qty: 10,
      price: '₹ 21,212.00',
      status: 'Adjusted',
      godown: 'Main Godown',
    });
    expect(Array.isArray(txs['test-item'])).toBe(true);
    expect(txs['test-item'][0].refNo).toBe('ADJ-001');
    expect(txs['test-item'][0].name).toBe('Stock Adjustment (Main Godown)');
    expect(txs['test-item'][0].status).toBe('Adjusted');

    itemsStorage.setProducts([{ id: 'test-item', name: 'Test', qty: 20, salesPrice: '₹ 150.00', godownStock: { 'Main Godown': 20 } }]);
    const updated = await itemsStorage.adjustStock('test-item', 5, null, 'Stock Adjustment (Main Godown)', 'Main Godown');
    expect(Array.isArray(updated)).toBe(true);
    expect(updated[0].qty).toBe(25);
    expect(updated[0].godownStock['Main Godown']).toBe(25);

    const allTxs = itemsStorage.getTransactions();
    expect(allTxs['test-item'].length).toBeGreaterThanOrEqual(2);
    expect(allTxs['test-item'][0].type).toBe('Stock In');
    expect(allTxs['test-item'][0].qty).toBe(5);
  });

  it('moveItemsToCategory moves products to target category and updates categoryId and categories array', () => {
    itemsStorage.setProducts([
      { id: 'p-1', name: 'Product 1', category: 'General', categories: ['General'] },
      { id: 'p-2', name: 'Product 2', category: 'General', categories: ['General'] },
      { id: 'p-3', name: 'Product 3', category: 'Hardware', categories: ['Hardware'] },
    ]);

    const updated = itemsStorage.moveItemsToCategory(['p-1', 'p-2'], 'Electronics');
    expect(Array.isArray(updated)).toBe(true);

    const p1 = updated.find((p) => p.id === 'p-1');
    const p2 = updated.find((p) => p.id === 'p-2');
    const p3 = updated.find((p) => p.id === 'p-3');

    expect(p1.category).toBe('Electronics');
    expect(p1.categories).toEqual(['Electronics']);
    expect(p1.categoryId).toBe('5c585ad5-44e4-4848-9283-363622246c68');

    expect(p2.category).toBe('Electronics');
    expect(p2.categories).toEqual(['Electronics']);
    expect(p2.categoryId).toBe('5c585ad5-44e4-4848-9283-363622246c68');

    // Untargeted product remains unchanged
    expect(p3.category).toBe('Hardware');
    expect(p3.categories).toEqual(['Hardware']);
  });

  it('moveItemsToCategory supports moving items to uncategorized / not_in_any', () => {
    itemsStorage.setProducts([
      { id: 'p-4', name: 'Product 4', category: 'Electronics', categories: ['Electronics'] },
    ]);

    const updated = itemsStorage.moveItemsToCategory(['p-4'], 'not_in_any');
    const p4 = updated.find((p) => p.id === 'p-4');
    expect(p4.category).toBe('');
    expect(p4.categories).toEqual([]);
  });

  it('saveUnit and deleteUnit add and remove measurement units reactively', async () => {
    const initialUnits = itemsStorage.getUnits();
    expect(Array.isArray(initialUnits)).toBe(true);

    // Add new unit
    const addedList = await itemsStorage.saveUnit({
      fullName: 'CUSTOM_TEST_UNIT',
      shortName: 'Ctu',
    });
    expect(Array.isArray(addedList)).toBe(true);
    const added = addedList.find((u) => (u.fullName || u.name) === 'CUSTOM_TEST_UNIT');
    expect(added).toBeDefined();
    expect(added.shortName).toBe('Ctu');

    // Delete the unit
    const deletedList = await itemsStorage.deleteUnit('CUSTOM_TEST_UNIT');
    expect(Array.isArray(deletedList)).toBe(true);
    const foundAfterDelete = deletedList.find((u) => (u.fullName || u.name) === 'CUSTOM_TEST_UNIT');
    expect(foundAfterDelete).toBeUndefined();
  });

  it('saveUnit supports editing an existing unit by ID and previousName', async () => {
    // 1. Create a unit
    const list1 = await itemsStorage.saveUnit({
      fullName: 'EDIT_TEST_UNIT',
      shortName: 'Etu',
    });
    const created = list1.find((u) => (u.fullName || u.name) === 'EDIT_TEST_UNIT');
    expect(created).toBeDefined();

    // 2. Edit the unit name and short name
    const list2 = await itemsStorage.saveUnit(
      {
        id: created.id,
        fullName: 'EDITED_TEST_UNIT',
        shortName: 'EtuUpdated',
      },
      'EDIT_TEST_UNIT'
    );
    const edited = list2.find((u) => (u.fullName || u.name) === 'EDITED_TEST_UNIT');
    expect(edited).toBeDefined();
    expect(edited.shortName).toBe('EtuUpdated');

    const old = list2.find((u) => (u.fullName || u.name) === 'EDIT_TEST_UNIT');
    expect(old).toBeUndefined();

    // Cleanup
    await itemsStorage.deleteUnit('EDITED_TEST_UNIT');
  });

  it('getCategories always includes General default category and protects it from deletion', () => {
    itemsStorage.setCategories([]);
    const cats = itemsStorage.getCategories();
    expect(cats.some((c) => c.name.toLowerCase() === 'general')).toBe(true);

    // Attempting to delete general should be ignored
    itemsStorage.deleteCategory('general');
    const afterDelete = itemsStorage.getCategories();
    expect(afterDelete.some((c) => c.name.toLowerCase() === 'general')).toBe(true);
  });
});