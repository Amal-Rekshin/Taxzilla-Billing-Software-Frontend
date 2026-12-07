import { Plus } from 'lucide-react';
import React from 'react';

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
  inventoryProducts,
  onSelectInventoryItem,
  onAddForBarcode,
  businessName,
}) {
  return (
    <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
          Enter item details to add for barcode
        </h2>
        <span className="text-[11px] font-semibold text-slate-500">
          Select an item or type custom text
        </span>
      </div>

      {/* Row 1: Item Name, Item Code, No of Labels */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Item Name<span className="text-rose-500">*</span>
          </label>
          <select
            value={itemName}
            onChange={(e) => onSelectInventoryItem(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 bg-white outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="">Select Item from Inventory</option>
            {inventoryProducts.map((p) => (
              <option key={p.id} value={p.name}>
                {p.name} {p.code ? `(${p.code})` : ''}
              </option>
            ))}
          </select>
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
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-medium outline-none focus:border-sky-500"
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
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold outline-none focus:border-sky-500"
          />
        </div>
      </div>

      {/* Row 2: Header, Line 1, Line 2 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Header
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="Enter Header"
              value={header}
              onChange={(e) => setHeader(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white outline-none focus:border-sky-500"
            />
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) setHeader(e.target.value);
              }}
              className="absolute right-1 top-1.5 h-6 text-[10px] text-slate-400 bg-transparent outline-none cursor-pointer hover:text-slate-700"
            >
              <option value="">▼ Presets</option>
              <option value={businessName || 'Taxzilla Store'}>
                {businessName || 'Taxzilla Store'}
              </option>
              <option value="Taxzilla Retail">Taxzilla Retail</option>
              <option value="Premium Quality">Premium Quality</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Line 1 (e.g. MRP)
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="Enter Line 1"
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white outline-none focus:border-sky-500"
            />
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) setLine1(e.target.value);
              }}
              className="absolute right-1 top-1.5 h-6 text-[10px] text-slate-400 bg-transparent outline-none cursor-pointer hover:text-slate-700"
            >
              <option value="">▼ Presets</option>
              <option value="MRP: ₹ 599.00">MRP: ₹ 599.00</option>
              <option value="MRP: ₹ 999.00">MRP: ₹ 999.00</option>
              <option value="Price: ₹ 499.00">Price: ₹ 499.00</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Line 2 (e.g. Size / Price)
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="Enter Line 2"
              value={line2}
              onChange={(e) => setLine2(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white outline-none focus:border-sky-500"
            />
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) setLine2(e.target.value);
              }}
              className="absolute right-1 top-1.5 h-6 text-[10px] text-slate-400 bg-transparent outline-none cursor-pointer hover:text-slate-700"
            >
              <option value="">▼ Presets</option>
              <option value="Size: L">Size: L</option>
              <option value="Size: M">Size: M</option>
              <option value="Size: XL">Size: XL</option>
              <option value="Sale Price: ₹ 499.00">Sale Price: ₹ 499.00</option>
              <option value="Mfg Date: 10/2026">Mfg Date: 10/2026</option>
            </select>
          </div>
        </div>
      </div>

      {/* Row 3: Line 3, Line 4, Add Button */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Line 3
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="Enter Line 3"
              value={line3}
              onChange={(e) => setLine3(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white outline-none focus:border-sky-500"
            />
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) setLine3(e.target.value);
              }}
              className="absolute right-1 top-1.5 h-6 text-[10px] text-slate-400 bg-transparent outline-none cursor-pointer hover:text-slate-700"
            >
              <option value="">▼ Presets</option>
              <option value="Made in India">Made in India</option>
              <option value="Color: Blue">Color: Blue</option>
              <option value="100% Cotton">100% Cotton</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Line 4
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="Enter Line 4"
              value={line4}
              onChange={(e) => setLine4(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white outline-none focus:border-sky-500"
            />
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) setLine4(e.target.value);
              }}
              className="absolute right-1 top-1.5 h-6 text-[10px] text-slate-400 bg-transparent outline-none cursor-pointer hover:text-slate-700"
            >
              <option value="">▼ Presets</option>
              <option value="Batch No: B-102">Batch No: B-102</option>
              <option value="Inclusive of all taxes">Inclusive of all taxes</option>
              <option value="Model: 2026-X">Model: 2026-X</option>
            </select>
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={onAddForBarcode}
            className="w-full py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg transition cursor-pointer text-center shadow-xs flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add for Barcode</span>
          </button>
        </div>
      </div>
    </div>
  );
}
