import { Check, Plus, Settings, X } from 'lucide-react';
import React from 'react';

export default function BarcodeSettingsDrawer({
  isOpen,
  onClose,
  printerType,
  setPrinterType,
  labelSize,
  setLabelSize,
  availableSizesForPrinter,
  additionalFields,
  toggleField,
  onOpenCustomSizeModal,
  onSaveSettings,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex justify-end">
      <div className="w-84 bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200 font-sans text-xs text-slate-700">
        <div>
          {/* Header */}
          <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#753c8d]" />
              <h2 className="text-sm font-extrabold text-slate-900">
                Barcode Settings
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 transition cursor-pointer p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Content */}
          <div className="p-5 space-y-6">
            {/* Section 1: Printer */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-slate-900 text-xs">
                  Printer Type
                </h3>
                <span className="text-[10px] text-slate-400 italic">
                  Select 1 option
                </span>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2.5 cursor-pointer p-2 rounded-lg hover:bg-slate-50 border border-slate-100">
                  <input
                    type="radio"
                    name="drawerPrinterType"
                    checked={printerType === 'label'}
                    onChange={() => setPrinterType('label')}
                    className="w-4 h-4 text-purple-600 accent-[#753c8d] cursor-pointer"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block">
                      Label Printer
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      Thermal rolls (TSC, Zebra, TVS, Citizen)
                    </span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer p-2 rounded-lg hover:bg-slate-50 border border-slate-100">
                  <input
                    type="radio"
                    name="drawerPrinterType"
                    checked={printerType === 'regular'}
                    onChange={() => setPrinterType('regular')}
                    className="w-4 h-4 text-purple-600 accent-[#753c8d] cursor-pointer"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block">
                      Regular Printer
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      A4 sticker sheets (Laser / Inkjet)
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <hr className="border-slate-200" />

            {/* Section 2: Size */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-slate-900 text-xs">
                  Label Size ({availableSizesForPrinter.length})
                </h3>
                <span className="text-[10px] text-slate-400 italic">
                  Select 1 option
                </span>
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {availableSizesForPrinter.map((size) => (
                  <label
                    key={size}
                    className={`flex items-center justify-between p-2 rounded-lg cursor-pointer border transition ${
                      labelSize === size
                        ? 'border-purple-300 bg-purple-50/60 font-bold text-slate-900'
                        : 'border-slate-100 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="drawerLabelSize"
                        checked={labelSize === size}
                        onChange={() => setLabelSize(size)}
                        className="w-4 h-4 text-purple-600 accent-[#753c8d] cursor-pointer"
                      />
                      <span className="text-xs">{size}</span>
                    </div>
                    {labelSize === size && (
                      <Check className="w-3.5 h-3.5 text-[#753c8d]" />
                    )}
                  </label>
                ))}
              </div>

              {/* Create Custom Size Button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onOpenCustomSizeModal}
                  className="text-[#753c8d] hover:text-[#5e2d72] font-extrabold text-xs flex items-center gap-1.5 cursor-pointer p-1 rounded hover:bg-purple-50 transition w-full"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Custom Size</span>
                </button>
              </div>
            </div>

            <hr className="border-slate-200" />

            {/* Section 3: Additional Fields */}
            <div className="space-y-3">
              <h3 className="font-extrabold text-slate-900 text-xs bg-slate-100 -mx-5 px-5 py-2">
                Sticker Fields to Print
              </h3>

              <div className="space-y-2">
                {[
                  { key: 'companyName', label: 'Company / Store Header' },
                  { key: 'itemCode', label: 'Item Code Text' },
                  { key: 'mrp', label: 'Line 1 (MRP)' },
                  { key: 'salePrice', label: 'Line 2 (Sale Price / Size)' },
                  { key: 'line3', label: 'Line 3 (Extra Details)' },
                  { key: 'line4', label: 'Line 4 (Batch / Model)' },
                ].map((field) => (
                  <label
                    key={field.key}
                    className="flex items-center gap-2.5 cursor-pointer p-1 hover:bg-slate-50 rounded"
                  >
                    <input
                      type="checkbox"
                      checked={additionalFields[field.key]}
                      onChange={() => toggleField(field.key)}
                      className="w-4 h-4 text-purple-600 rounded border-slate-300 accent-[#753c8d] cursor-pointer"
                    />
                    <span className="font-medium text-slate-800">
                      {field.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onSaveSettings}
            className="w-full bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs py-2.5 rounded-lg shadow cursor-pointer transition text-center"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
