import { ChevronDown, Plus, Search } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';

function PresetTextField({ label, placeholder, value, onChange, presets }) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
        {label}
      </label>
      <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden focus-within:border-[#753c8d] focus-within:ring-1 focus-within:ring-[#753c8d]/20">
        <input
          type="text"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 min-w-0 px-3 py-2 text-xs text-slate-800 bg-transparent outline-none"
        />
        <select
          aria-label={`${label} presets`}
          value=""
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value);
          }}
          className="shrink-0 max-w-[96px] border-l border-slate-200 bg-slate-50 px-2 py-2 text-[10px] font-semibold text-slate-500 outline-none cursor-pointer hover:text-slate-800"
        >
          <option value="">▼ Presets</option>
          {presets.map((preset) => (
            <option key={preset} value={preset}>
              {preset}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export default function BarcodeFormSection({
  itemName,
  setItemName,
  itemCode,
  setItemCode,
  noOfLabels,
  setNoOfLabels,
  header,
  setHeader,
  line1,
  setLine1,
  line2,
  setLine2,
  line3,
  setLine3,
  line4,
  setLine4,
  inventoryProducts = [],
  loadingProducts = false,
  onSelectInventoryItem,
  onAddForBarcode,
  businessName,
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) {
        setPickerOpen(false);
      }
    };
    if (pickerOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [pickerOpen]);

  const filteredProducts = useMemo(() => {
    const q = (itemName || '').trim().toLowerCase();
    if (!q) return inventoryProducts.slice(0, 40);
    return inventoryProducts
      .filter(
        (p) =>
          (p?.name || '').toLowerCase().includes(q) ||
          (p?.code || p?.itemCode || '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [inventoryProducts, itemName]);

  const headerPresets = useMemo(
    () =>
      Array.from(
        new Set([businessName || 'Taxzilla Store', 'Taxzilla Retail', 'Premium Quality'].filter(Boolean))
      ),
    [businessName]
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onAddForBarcode();
      }}
      className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-2xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
          Enter item details to add for barcode
        </h2>
        <span className="text-[11px] font-semibold text-slate-500">
          Select an item or type custom text ({inventoryProducts.length} inventory items)
        </span>
      </div>

      {/* Row 1: Item Name (type custom or pick inventory), Item Code, No of Labels */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div ref={pickerRef} className="relative">
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Item Name<span className="text-rose-500">*</span>
          </label>
          <div className="flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden focus-within:border-[#753c8d] focus-within:ring-1 focus-within:ring-[#753c8d]/20">
            <input
              type="text"
              placeholder="Search inventory or type item name"
              value={itemName}
              onFocus={() => setPickerOpen(true)}
              onChange={(e) => {
                setItemName(e.target.value);
                setPickerOpen(true);
              }}
              className="flex-1 min-w-0 px-3 py-2 text-xs font-medium text-slate-800 bg-transparent outline-none"
            />
            <button
              type="button"
              onClick={() => setPickerOpen((prev) => !prev)}
              aria-label="Toggle inventory items"
              title="Pick from Inventory"
              className="px-2 py-2 text-slate-400 hover:text-slate-700 hover:bg-slate-50 border-l border-slate-200 cursor-pointer shrink-0"
            >
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${pickerOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {pickerOpen && (
            <div className="absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl z-30 divide-y divide-slate-100 text-xs">
              {loadingProducts && inventoryProducts.length === 0 ? (
                <div className="p-3 text-center text-slate-400">Loading inventory items...</div>
              ) : filteredProducts.length === 0 ? (
                <div className="p-3 text-slate-500 text-[11px]">
                  {inventoryProducts.length === 0
                    ? 'No inventory items found. Keep typing to use a custom item name.'
                    : 'No matching inventory items. Keep typing to use custom text.'}
                </div>
              ) : (
                filteredProducts.map((p) => (
                  <button
                    key={p.id || p.name}
                    type="button"
                    onClick={() => {
                      onSelectInventoryItem(p);
                      setPickerOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-purple-50/70 flex items-center justify-between gap-2 cursor-pointer transition"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">{p.name}</div>
                      <div className="text-[10px] font-mono text-slate-500 truncate">
                        {p.code || p.itemCode || 'No SKU'}
                        {p.category ? ` • ${p.category}` : ''}
                      </div>
                    </div>
                    {(Number(p.mrp) > 0 || Number(p.salePrice ?? p.salesPrice ?? p.price) > 0) && (
                      <span className="shrink-0 font-bold text-[#753c8d] text-[11px]">
                        ₹{Number(p.mrp || p.salePrice || p.salesPrice || p.price).toLocaleString('en-IN')}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Item Code / SKU<span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            placeholder="Enter Item Code"
            value={itemCode}
            onChange={(e) => setItemCode(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-medium outline-none focus:border-[#753c8d]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            No of Labels<span className="text-rose-500">*</span>
          </label>
          <input
            type="number"
            min="1"
            max="500"
            placeholder="Enter No of Labels"
            value={noOfLabels}
            onChange={(e) => setNoOfLabels(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold outline-none focus:border-[#753c8d]"
          />
        </div>
      </div>

      {/* Row 2: Header, Line 1, Line 2 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <PresetTextField
          label="Header"
          placeholder="Enter Header"
          value={header}
          onChange={setHeader}
          presets={headerPresets}
        />

        <PresetTextField
          label="Line 1 (e.g. MRP)"
          placeholder="Enter Line 1"
          value={line1}
          onChange={setLine1}
          presets={['MRP: ₹ 599.00', 'MRP: ₹ 999.00', 'Price: ₹ 499.00']}
        />

        <PresetTextField
          label="Line 2 (e.g. Size / Price)"
          placeholder="Enter Line 2"
          value={line2}
          onChange={setLine2}
          presets={['Size: L', 'Size: M', 'Size: XL', 'Sale Price: ₹ 499.00', 'Mfg Date: 10/2026']}
        />
      </div>

      {/* Row 3: Line 3, Line 4, Add Button */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
        <PresetTextField
          label="Line 3"
          placeholder="Enter Line 3"
          value={line3}
          onChange={setLine3}
          presets={['Made in India', 'Color: Blue', '100% Cotton']}
        />

        <PresetTextField
          label="Line 4"
          placeholder="Enter Line 4"
          value={line4}
          onChange={setLine4}
          presets={['Batch No: B-102', 'Inclusive of all taxes', 'Model: 2026-X']}
        />

        <div>
          <button
            type="submit"
            className="w-full py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg transition cursor-pointer text-center shadow-xs flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add for Barcode</span>
          </button>
        </div>
      </div>
    </form>
  );
}
