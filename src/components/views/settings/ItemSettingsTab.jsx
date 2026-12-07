import { Package, Plus, ScanBarcode, Tags } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  SettingsActionButtons,
  SettingsButton,
  SettingsCardGrid,
  SettingsInput,
  SettingsModal,
  SettingsRow,
  SettingsRows,
  SettingsSectionCard,
  SettingsSelect,
  SettingsToggleRow,
} from './ui/SettingsUI';

export default function ItemSettingsTab({
  settingsState,
  handleCheckboxChange,
  handleValueChange,
  showNotification,
  InfoTag,
}) {
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [customField1, setCustomField1] = useState(settingsState.itemCustomField_1 || 'Color');
  const [customField2, setCustomField2] = useState(settingsState.itemCustomField_2 || 'Brand');

  useEffect(() => {
    setCustomField1(settingsState.itemCustomField_1 || 'Color');
  }, [settingsState.itemCustomField_1]);

  useEffect(() => {
    setCustomField2(settingsState.itemCustomField_2 || 'Brand');
  }, [settingsState.itemCustomField_2]);

  const handleSaveCustomFields = (e) => {
    e.preventDefault();
    if (handleValueChange) {
      handleValueChange('itemCustomField_1', customField1);
      handleValueChange('itemCustomField_2', customField2, 'Custom item fields updated');
    }
    if (showNotification) {
      showNotification('Custom item attributes saved successfully');
    }
    setIsCustomModalOpen(false);
  };

  const toggle = (key, label, defaultOn = true, extra = {}) => (
    <SettingsToggleRow
      key={key}
      label={label}
      checked={settingsState[key] ?? defaultOn}
      onChange={() => handleCheckboxChange(key)}
      {...extra}
    />
  );

  /** Tracking field: on/off plus the column label used on documents. */
  const labelledToggle = (key, label, labelKey, fallback, defaultOn = true) => (
    <SettingsToggleRow
      key={key}
      label={label}
      checked={settingsState[key] ?? defaultOn}
      onChange={() => handleCheckboxChange(key)}
    >
      <SettingsRow
        className="py-1.5"
        label={<span className="text-xs font-normal text-slate-500">Column label on documents</span>}
        control={
          <SettingsInput
            type="text"
            aria-label={`${label} column label`}
            value={settingsState[labelKey] || fallback}
            onChange={(e) => handleValueChange && handleValueChange(labelKey, e.target.value)}
            className="w-32 text-center font-medium"
          />
        }
      />
    </SettingsToggleRow>
  );

  const subheading = (text) => (
    <p className="pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{text}</p>
  );

  return (
    <div className="font-sans">
      <SettingsCardGrid>
        {/* Core item settings */}
        <SettingsSectionCard icon={Package} title="Catalog &amp; Inventory Rules" description="What you sell and how stock, units, tax and prices behave." flush>
          <SettingsRows>
            {toggle('enableItem', 'Enable Item / Inventory', true, {
              children: (
                  <SettingsRow
                    className="py-2"
                    label="What do you sell?"
                    htmlFor="tz-item-type"
                    control={
                      <SettingsSelect
                        id="tz-item-type"
                        value={settingsState.itemType || 'Product/Service'}
                        onChange={(e) => handleValueChange && handleValueChange('itemType', e.target.value)}
                        className="w-44"
                      >
                        <option value="Product/Service">Product &amp; Service</option>
                        <option value="Product Only">Product Only</option>
                        <option value="Service Only">Service Only</option>
                      </SettingsSelect>
                    }
                  />
              ),
            })}
            {toggle('barcodeScan', 'Barcode Scanning Support')}
            {toggle('directBarcodeScan', 'Direct Barcode Scan (Auto Add to Cart)')}
            {toggle('stockMaintenance', <>Stock Maintenance &amp; Valuation</>)}
            {toggle('manufacturing', 'Manufacturing / Bill of Materials (BOM)', false)}
            {toggle('showLowStockDialog', 'Show Low Stock Warning Dialog')}
            {toggle('itemsUnit', 'Multi-Units (Pcs, Box, Kg, Liter, Meter)')}
            {toggle('itemWiseTax', <>Item-wise Tax &amp; HSN/SAC</>)}
            {toggle('itemWiseDiscount', 'Item-wise Line Discount')}
            {toggle('updateSalePriceFromTxn', 'Update Sale Price from Latest Invoice')}
            <SettingsRow
              label="Quantity Decimals:"
              description={`e.g. ${(0).toFixed(Math.min(4, Math.max(0, Number(settingsState.itemQtyDecimals ?? 2) || 0)))}`}
              htmlFor="tz-qty-decimals"
              control={
                <SettingsInput
                  id="tz-qty-decimals"
                  type="number"
                  min={0}
                  max={4}
                  value={settingsState.itemQtyDecimals ?? 2}
                  onChange={(e) => handleValueChange && handleValueChange('itemQtyDecimals', Number(e.target.value) || 0)}
                  className="w-20 text-center font-semibold"
                />
              }
            />
            {toggle('wholesalePrice', 'Wholesale Price Tier')}
          </SettingsRows>
        </SettingsSectionCard>

        <div className="flex min-w-0 flex-col gap-4">
          {/* Tracking fields */}
          <SettingsSectionCard icon={ScanBarcode} title="Tracking &amp; Batch Parameters" description="Extra columns captured per item line, with the label printed on documents.">
            {subheading(<>MRP &amp; Price Calculation</>)}
            <SettingsRows>
              {labelledToggle('mrpPrice', 'MRP Tracking', 'mrpLabel', 'MRP')}
              {toggle('calcSalePriceMrpDisc', <>Calculate Sale Price from MRP &amp; Discount</>, false)}
              {toggle('useMrpBatchTracking', 'Use MRP for Batch Selection')}
            </SettingsRows>

            {subheading('Serial / IMEI Tracking')}
            <SettingsRows>{labelledToggle('serialNoImei', 'Serial No. / IMEI No.', 'serialLabel', 'Serial No.')}</SettingsRows>

            {subheading(<>Batch &amp; Expiry Tracking</>)}
            <SettingsRows>
              {labelledToggle('batchNo', 'Batch Number', 'batchLabel', 'Batch No.')}
              {labelledToggle('expDate', 'Expiry Date', 'expLabel', 'Exp. Date')}
              {labelledToggle('mfgDate', 'Mfg Date', 'mfgLabel', 'Mfg. Date')}
            </SettingsRows>
          </SettingsSectionCard>

          {/* Custom fields */}
          <SettingsSectionCard icon={Tags} title="Item Custom Fields" description="Define custom attributes like Brand, Model, Color, or Dimensions to capture unique product specifications.">
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {[
                ['Field 1:', settingsState.itemCustomField_1 || 'Color'],
                ['Field 2:', settingsState.itemCustomField_2 || 'Brand'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-2 px-3 py-2.5 text-[13px]">
                  <span className="min-w-0 truncate text-slate-800">
                    <span className="text-slate-500">{k}</span> <span className="font-medium">{v}</span>
                  </span>
                  <span className="rounded-md border border-brand-green-border bg-brand-green-bg px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-green-800">Active</span>
                </div>
              ))}
            </div>
            <SettingsButton variant="soft" icon={Plus} onClick={() => setIsCustomModalOpen(true)} className="mt-3 w-full">
              Customize Item Attributes
            </SettingsButton>
          </SettingsSectionCard>
        </div>
      </SettingsCardGrid>

      {/* Modal: Custom Fields */}
      {isCustomModalOpen && (
        <SettingsModal icon={Tags} title="Custom Item Attributes" size="sm" onClose={() => setIsCustomModalOpen(false)}>
          <form onSubmit={handleSaveCustomFields} className="space-y-3">
            <div>
              <label htmlFor="tz-item-attr-1" className="mb-1 block text-xs font-medium text-slate-700">
                Custom Attribute 1 Label
              </label>
              <SettingsInput id="tz-item-attr-1" type="text" value={customField1} onChange={(e) => setCustomField1(e.target.value)} placeholder="e.g. Color, Fabric" />
            </div>
            <div>
              <label htmlFor="tz-item-attr-2" className="mb-1 block text-xs font-medium text-slate-700">
                Custom Attribute 2 Label
              </label>
              <SettingsInput id="tz-item-attr-2" type="text" value={customField2} onChange={(e) => setCustomField2(e.target.value)} placeholder="e.g. Brand, Warranty Period" />
            </div>
            <SettingsActionButtons onCancel={() => setIsCustomModalOpen(false)} saveType="submit" saveLabel="Save Attributes" />
          </form>
        </SettingsModal>
      )}
    </div>
  );
}
