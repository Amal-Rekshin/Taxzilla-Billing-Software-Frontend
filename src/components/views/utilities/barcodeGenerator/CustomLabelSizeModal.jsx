import { Sliders, X } from 'lucide-react';
import React from 'react';

export default function CustomLabelSizeModal({
  isOpen,
  onClose,
  customSizeForm,
  setCustomSizeForm,
  onSaveCustomSize,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-60 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-purple-100 text-[#753c8d] flex items-center justify-center">
              <Sliders className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Create Custom Label Size
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSaveCustomSize} className="space-y-4 text-xs font-sans">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Size Name / Label Title
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Jewellery Tag 40x15mm"
              value={customSizeForm.name}
              onChange={(e) =>
                setCustomSizeForm({ ...customSizeForm, name: e.target.value })
              }
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-purple-600"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Target Printer Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setCustomSizeForm({ ...customSizeForm, printerType: 'label' })
                }
                className={`py-2 px-3 border rounded-lg text-xs font-bold text-center cursor-pointer transition ${
                  customSizeForm.printerType === 'label'
                    ? 'border-[#753c8d] bg-purple-50 text-[#753c8d]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Thermal Label Roll
              </button>
              <button
                type="button"
                onClick={() =>
                  setCustomSizeForm({ ...customSizeForm, printerType: 'regular' })
                }
                className={`py-2 px-3 border rounded-lg text-xs font-bold text-center cursor-pointer transition ${
                  customSizeForm.printerType === 'regular'
                    ? 'border-[#753c8d] bg-purple-50 text-[#753c8d]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                A4 Sheet Paper
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Label Width (mm)
              </label>
              <input
                type="number"
                min="15"
                max="220"
                required
                value={customSizeForm.widthMm}
                onChange={(e) =>
                  setCustomSizeForm({ ...customSizeForm, widthMm: e.target.value })
                }
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-purple-600"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Label Height (mm)
              </label>
              <input
                type="number"
                min="10"
                max="150"
                required
                value={customSizeForm.heightMm}
                onChange={(e) =>
                  setCustomSizeForm({ ...customSizeForm, heightMm: e.target.value })
                }
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-purple-600"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Labels Per Row (Columns)
            </label>
            <select
              value={customSizeForm.cols}
              onChange={(e) =>
                setCustomSizeForm({ ...customSizeForm, cols: e.target.value })
              }
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-purple-600 bg-white cursor-pointer"
            >
              <option value="1">1 Label across (Single roll / 1 column)</option>
              <option value="2">2 Labels across (Double roll / 2 columns)</option>
              <option value="3">3 Labels across (Triple roll / 3 columns)</option>
              <option value="4">4 Labels across (Sheet / 4 columns)</option>
              <option value="5">5 Labels across (Sheet / 5 columns)</option>
            </select>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-700 font-bold text-xs rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg shadow-sm cursor-pointer"
            >
              Save &amp; Use Size
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
