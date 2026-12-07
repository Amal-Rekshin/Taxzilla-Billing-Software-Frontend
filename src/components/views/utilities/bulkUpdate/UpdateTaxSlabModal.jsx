import { Check, Percent, X } from 'lucide-react';
import React, { useState } from 'react';
import { useActiveGstRates } from '../../../../data/taxRates';

export default function UpdateTaxSlabModal({
  isOpen,
  onClose,
  selectedCount = 0,
  totalCount = 0,
  onApply,
}) {
  const activeGstRates = useActiveGstRates();
  const [taxRate, setTaxRate] = useState('18%');
  const [saleTaxType, setSaleTaxType] = useState('Excluded');
  const [purchaseTaxType, setPurchaseTaxType] = useState('Excluded');
  const [targetScope, setTargetScope] = useState(selectedCount > 0 ? 'selected' : 'all');

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onApply({
      taxRate,
      saleTaxType,
      purchaseTaxType,
      scope: targetScope,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-purple-100 text-[#753c8d] flex items-center justify-center">
              <Percent className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Bulk Update Tax Slab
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

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-sans">
          {/* Target Scope */}
          <div>
            <label className="block font-bold text-slate-700 mb-1.5">
              Apply To
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={() => setTargetScope('selected')}
                className={`py-2 px-3 border rounded-lg text-xs font-bold text-center cursor-pointer transition ${
                  targetScope === 'selected'
                    ? 'border-[#753c8d] bg-purple-50 text-[#753c8d]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                } ${selectedCount === 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                Selected Items ({selectedCount})
              </button>
              <button
                type="button"
                onClick={() => setTargetScope('all')}
                className={`py-2 px-3 border rounded-lg text-xs font-bold text-center cursor-pointer transition ${
                  targetScope === 'all'
                    ? 'border-[#753c8d] bg-purple-50 text-[#753c8d]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                All Items ({totalCount})
              </button>
            </div>
          </div>

          {/* Tax Rate Selection */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Select Tax Rate / GST Slab<span className="text-rose-500">*</span>
            </label>
            <select
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-purple-600 bg-white cursor-pointer"
            >
              {activeGstRates.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}
                </option>
              ))}
            </select>
          </div>

          {/* Tax Type Options */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Sale Tax Type
              </label>
              <select
                value={saleTaxType}
                onChange={(e) => setSaleTaxType(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-700 outline-none focus:border-purple-600 bg-white cursor-pointer"
              >
                <option value="Excluded">Excluded (Without Tax)</option>
                <option value="Included">Included (With Tax)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Purchase Tax Type
              </label>
              <select
                value={purchaseTaxType}
                onChange={(e) => setPurchaseTaxType(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-700 outline-none focus:border-purple-600 bg-white cursor-pointer"
              >
                <option value="Excluded">Excluded (Without Tax)</option>
                <option value="Included">Included (With Tax)</option>
              </select>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-500 space-y-1">
            <div className="font-semibold text-slate-700">Notice:</div>
            <div>
              Updating tax slab will apply to{' '}
              <strong>
                {targetScope === 'selected' ? `${selectedCount} selected item(s)` : `all ${totalCount} items`}
              </strong>
              . You can review all rows in the table before saving.
            </div>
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
              className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg shadow-sm cursor-pointer flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply Tax Slab</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
