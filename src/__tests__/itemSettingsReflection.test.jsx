import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import TransactionGrid from '../components/common/TransactionGrid';
import ItemModals from '../components/views/items/ItemModals';
import ItemsView from '../components/views/ItemsView';
import ItemSettingsTab from '../components/views/settings/ItemSettingsTab';
import settingsStorage from '../utils/settingsStorage';

describe('Item Settings Reflection Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    settingsStorage.resetSettings();
  });

  it('1. Default Item settings are properly initialized in settingsStorage', () => {
    expect(settingsStorage.getSetting('enableItem')).toBe(true);
    expect(settingsStorage.getSetting('itemType')).toBe('Product/Service');
    expect(settingsStorage.getSetting('barcodeScan')).toBe(true);
    expect(settingsStorage.getSetting('directBarcodeScan')).toBe(true);
    expect(settingsStorage.getSetting('stockMaintenance')).toBe(true);
    expect(settingsStorage.getSetting('manufacturing')).toBe(false);
    expect(settingsStorage.getSetting('showLowStockDialog')).toBe(true);
    expect(settingsStorage.getSetting('itemsUnit')).toBe(true);
    expect(settingsStorage.getSetting('itemWiseTax')).toBe(true);
    expect(settingsStorage.getSetting('itemWiseDiscount')).toBe(true);
    expect(settingsStorage.getSetting('updateSalePriceFromTxn')).toBe(true);
    expect(settingsStorage.getSetting('itemQtyDecimals')).toBe(2);
    expect(settingsStorage.getSetting('wholesalePrice')).toBe(true);

    // Tracking & Batch
    expect(settingsStorage.getSetting('mrpPrice')).toBe(true);
    expect(settingsStorage.getSetting('mrpLabel')).toBe('MRP');
    expect(settingsStorage.getSetting('calcSalePriceMrpDisc')).toBe(false);
    expect(settingsStorage.getSetting('useMrpBatchTracking')).toBe(true);
    expect(settingsStorage.getSetting('serialNoImei')).toBe(true);
    expect(settingsStorage.getSetting('serialLabel')).toBe('Serial No.');
    expect(settingsStorage.getSetting('batchNo')).toBe(true);
    expect(settingsStorage.getSetting('batchLabel')).toBe('Batch No.');
    expect(settingsStorage.getSetting('expDate')).toBe(true);
    expect(settingsStorage.getSetting('expLabel')).toBe('Exp. Date');
    expect(settingsStorage.getSetting('mfgDate')).toBe(true);
    expect(settingsStorage.getSetting('mfgLabel')).toBe('Mfg. Date');

    // Custom Fields
    expect(settingsStorage.getSetting('itemCustomField_1')).toBe('Color');
    expect(settingsStorage.getSetting('itemCustomField_2')).toBe('Brand');
  });

  it('2. Custom item field aliases and itemUnits sync correctly', () => {
    settingsStorage.updateSetting('customField_1', 'Fabric');
    expect(settingsStorage.getSetting('itemCustomField_1')).toBe('Fabric');
    expect(settingsStorage.getSetting('customField_1')).toBe('Fabric');

    settingsStorage.updateSetting('itemCustomField_2', 'Warranty Period');
    expect(settingsStorage.getSetting('customField_2')).toBe('Warranty Period');
    expect(settingsStorage.getSetting('itemCustomField_2')).toBe('Warranty Period');

    settingsStorage.updateSetting('itemUnits', false);
    expect(settingsStorage.getSetting('itemsUnit')).toBe(false);
  });

  it('3. ItemSettingsTab renders all catalog rules, tracking labels and custom attributes', () => {
    const settingsState = settingsStorage.getSettings();
    const html = renderToString(
      <ItemSettingsTab
        settingsState={settingsState}
        handleCheckboxChange={() => {}}
        handleValueChange={() => {}}
        showNotification={() => {}}
        InfoTag={() => <span data-testid="info-tag">i</span>}
      />
    );

    // Check Column 1
    expect(html).toContain('Catalog &amp; Inventory Rules');
    expect(html).toContain('Enable Item / Inventory');
    expect(html).toContain('What do you sell?');
    expect(html).toContain('Barcode Scanning Support');
    expect(html).toContain('Direct Barcode Scan (Auto Add to Cart)');
    expect(html).toContain('Stock Maintenance &amp; Valuation');
    expect(html).toContain('Manufacturing / Bill of Materials (BOM)');
    expect(html).toContain('Show Low Stock Warning Dialog');
    expect(html).toContain('Multi-Units (Pcs, Box, Kg, Liter, Meter)');
    expect(html).toContain('Item-wise Tax &amp; HSN/SAC');
    expect(html).toContain('Item-wise Line Discount');
    expect(html).toContain('Update Sale Price from Latest Invoice');
    expect(html).toContain('Quantity Decimals:');
    expect(html).toContain('Wholesale Price Tier');

    // Check Column 2
    expect(html).toContain('Tracking &amp; Batch Parameters');
    expect(html).toContain('MRP &amp; Price Calculation');
    expect(html).toContain('Calculate Sale Price from MRP &amp; Discount');
    expect(html).toContain('Use MRP for Batch Selection');
    expect(html).toContain('Serial / IMEI Tracking');
    expect(html).toContain('Batch &amp; Expiry Tracking');

    // Check Column 3
    expect(html).toContain('Item Custom Fields');
    expect(html).toContain('Field 1:');
    expect(html).toContain('Color');
    expect(html).toContain('Field 2:');
    expect(html).toContain('Brand');
    expect(html).toContain('Customize Item Attributes');
  });

  it('4. TransactionGrid reflects custom tracking labels and column visibility', () => {
    // 1. With custom labels
    settingsStorage.updateSetting('batchLabel', 'Lot Number');
    settingsStorage.updateSetting('serialLabel', 'IMEI Code');
    settingsStorage.updateSetting('mrpLabel', 'Max Retail Price');

    const htmlCustom = renderToString(
      <TransactionGrid
        rows={[
          {
            id: 1,
            item: 'Widget A',
            qty: 5,
            pricePerUnit: 100,
            amount: 500,
            batchNo: 'LOT-99',
            serialNo: 'IMEI-12345',
            mrp: 120,
          },
        ]}
      />
    );

    expect(htmlCustom).toContain('LOT NUMBER');
    expect(htmlCustom).toContain('IMEI CODE');
    expect(htmlCustom).toContain('MAX RETAIL PRICE');

    // 2. With tracking disabled
    settingsStorage.updateSetting('batchNo', false);
    settingsStorage.updateSetting('serialNoImei', false);
    settingsStorage.updateSetting('mrpPrice', false);

    const htmlDisabled = renderToString(
      <TransactionGrid
        rows={[
          {
            id: 1,
            item: 'Widget A',
            qty: 5,
            pricePerUnit: 100,
            amount: 500,
          },
        ]}
      />
    );

    expect(htmlDisabled).not.toContain('LOT NUMBER');
    expect(htmlDisabled).not.toContain('IMEI CODE');
    expect(htmlDisabled).not.toContain('MAX RETAIL PRICE');
  });

  it('5. ItemModals reflects manufacturing toggle and custom item fields', () => {
    // 1. With manufacturing disabled (default)
    const productForm = {
      itemType: 'Product',
      name: 'Industrial Valve',
      activeTab: 'Stock',
      rawMaterials: [],
      additionalCosts: [],
    };

    const htmlNoMfg = renderToString(
      <ItemModals
        modalType="ADD_PRODUCT"
        setModalType={() => {}}
        productForm={productForm}
        setProductForm={() => {}}
        handleSaveProduct={() => {}}
      />
    );

    expect(htmlNoMfg).not.toContain('Manufacturing');
    expect(htmlNoMfg).toContain('Color');
    expect(htmlNoMfg).toContain('Brand');

    // 2. With manufacturing enabled
    settingsStorage.updateSetting('manufacturing', true);
    const htmlWithMfg = renderToString(
      <ItemModals
        modalType="ADD_PRODUCT"
        setModalType={() => {}}
        productForm={productForm}
        setProductForm={() => {}}
        handleSaveProduct={() => {}}
      />
    );

    expect(htmlWithMfg).toContain('Manufacturing');
  });

  it('6. ItemsView adapts navigation tabs according to itemType and itemsUnit settings', () => {
    // 1. Default: Product/Service with multi-units enabled -> all tabs visible
    const htmlAll = renderToString(<ItemsView activeSubRoute="products" />);
    expect(htmlAll).toContain('PRODUCTS');
    expect(htmlAll).toContain('SERVICES');
    expect(htmlAll).toContain('CATEGORY');
    expect(htmlAll).toContain('UNITS');

    // 2. Product Only -> SERVICES tab omitted
    settingsStorage.updateSetting('itemType', 'Product Only');
    const htmlProductOnly = renderToString(<ItemsView activeSubRoute="products" />);
    expect(htmlProductOnly).toContain('PRODUCTS');
    expect(htmlProductOnly).not.toContain('SERVICES');
    expect(htmlProductOnly).toContain('CATEGORY');
    expect(htmlProductOnly).toContain('UNITS');

    // 3. Multi-Units disabled -> UNITS tab omitted
    settingsStorage.updateSetting('itemsUnit', false);
    const htmlNoUnits = renderToString(<ItemsView activeSubRoute="products" />);
    expect(htmlNoUnits).not.toContain('UNITS');
  });
});
