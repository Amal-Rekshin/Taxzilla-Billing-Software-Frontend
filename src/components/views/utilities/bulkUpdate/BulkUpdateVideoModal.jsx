import { Play, Sparkles, X } from 'lucide-react';
import React from 'react';

export default function BulkUpdateVideoModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-100 text-red-600 flex items-center justify-center">
              <Play className="w-4 h-4 fill-red-600" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Bulk Update Items Tutorial &amp; Guide
              </h3>
              <p className="text-[11px] text-slate-500">
                Learn how to mass edit pricing, inventory stock, and item information
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 transition cursor-pointer p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Video Card / Graphic */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-700 font-sans">
          {/* Simulated Video Preview Banner */}
          <div className="relative rounded-xl overflow-hidden bg-gradient-to-br from-slate-900 to-purple-950 text-white p-6 shadow-inner flex flex-col justify-between min-h-[160px]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono tracking-widest text-purple-300 font-bold uppercase">
                TAXZILLA BILLING SOFTWARE
              </span>
              <span className="bg-red-600 text-white font-bold text-[9px] px-2 py-0.5 rounded-full uppercase tracking-wider">
                Tutorial
              </span>
            </div>

            <div className="space-y-1 my-3">
              <h4 className="text-lg font-black tracking-tight text-white">
                How to Edit 100+ Products Simultaneously
              </h4>
              <p className="text-xs text-purple-200 font-medium">
                Update prices, GST rates, stock levels, and HSN codes in seconds.
              </p>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-purple-300 font-medium">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Real-time sync with Taxzilla Catalog and Invoicing</span>
            </div>
          </div>

          {/* Step-by-Step Instructions */}
          <div className="space-y-3">
            <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              Step-by-Step Instructions
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1">
                <div className="flex items-center gap-2 text-slate-900 font-bold">
                  <span className="w-5 h-5 rounded-full bg-[#753c8d] text-white flex items-center justify-center text-[10px]">
                    1
                  </span>
                  <span>Choose Update Mode</span>
                </div>
                <p className="text-[11px] text-slate-500 pl-7 leading-relaxed">
                  Use the top radio buttons to switch between <strong>Pricing</strong> (sale price, purchase price, tax rate), <strong>Stock</strong> (opening qty, min stock), and <strong>Item Information</strong> (name, HSN, code).
                </p>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1">
                <div className="flex items-center gap-2 text-slate-900 font-bold">
                  <span className="w-5 h-5 rounded-full bg-[#753c8d] text-white flex items-center justify-center text-[10px]">
                    2
                  </span>
                  <span>Direct In-Cell Editing</span>
                </div>
                <p className="text-[11px] text-slate-500 pl-7 leading-relaxed">
                  Click directly into any cell to edit prices, quantities, or categories. The counter at the bottom automatically tracks all pending updates.
                </p>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1">
                <div className="flex items-center gap-2 text-slate-900 font-bold">
                  <span className="w-5 h-5 rounded-full bg-[#753c8d] text-white flex items-center justify-center text-[10px]">
                    3
                  </span>
                  <span>Bulk Update Tax Slab</span>
                </div>
                <p className="text-[11px] text-slate-500 pl-7 leading-relaxed">
                  Select items using checkboxes and click <strong>"Update Tax Slab"</strong> to apply GST rates (5%, 12%, 18%, 28%) and tax inclusion to all selected products in one go.
                </p>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1">
                <div className="flex items-center gap-2 text-slate-900 font-bold">
                  <span className="w-5 h-5 rounded-full bg-[#753c8d] text-white flex items-center justify-center text-[10px]">
                    4
                  </span>
                  <span>Save to Real Storage</span>
                </div>
                <p className="text-[11px] text-slate-500 pl-7 leading-relaxed">
                  Click the purple <strong>"Update"</strong> button at the bottom right to commit changes. All edits instantly update invoices, purchases, barcodes, and stock reports!
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <span className="text-[11px] text-slate-400 font-medium">
            Taxzilla Utilities • Bulk Item Management
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg transition shadow-xs cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
