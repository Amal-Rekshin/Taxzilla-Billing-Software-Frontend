import React, { useState } from 'react';
import { Calendar, ChevronDown, Check } from 'lucide-react';

const RANGE_OPTIONS = [
  { key: 'TODAY', label: 'Today' },
  { key: 'THIS_WEEK', label: 'This Week' },
  { key: 'THIS_MONTH', label: 'This Month' },
  { key: 'THIS_QUARTER', label: 'This Quarter' },
  { key: 'FY', label: 'Financial Year' },
  { key: 'CUSTOM', label: 'Custom Range' },
];

export function DateRangeFilter({ range, from, to, onRangeChange, className = '' }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [customFrom, setCustomFrom] = useState(from || '');
  const [customTo, setCustomTo] = useState(to || '');
  const [customError, setCustomError] = useState('');

  const activeOption = RANGE_OPTIONS.find((o) => o.key === range) || RANGE_OPTIONS[2];

  const handleSelect = (key) => {
    setIsOpen(false);
    if (key === 'CUSTOM') {
      setIsCustomModalOpen(true);
    } else {
      onRangeChange(key);
    }
  };

  const handleApplyCustom = (e) => {
    e.preventDefault();
    if (!customFrom || !customTo) {
      setCustomError('Both start and end dates are required');
      return;
    }
    const dFrom = new Date(customFrom);
    const dTo = new Date(customTo);
    if (dFrom > dTo) {
      setCustomError('Start date cannot be after end date');
      return;
    }
    const diffDays = Math.round((dTo - dFrom) / (1000 * 60 * 60 * 24)) + 1;
    if (diffDays > 366) {
      setCustomError('Date range cannot exceed 366 days');
      return;
    }

    setCustomError('');
    setIsCustomModalOpen(false);
    onRangeChange('CUSTOM', customFrom, customTo);
  };

  return (
    <div className={`relative inline-block text-left ${className}`}>
      {/* Dropdown Toggle Pill */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-2xs transition cursor-pointer"
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <Calendar className="w-3.5 h-3.5 text-brand-purple" />
        <span>{activeOption.label}</span>
        {range === 'CUSTOM' && from && to && (
          <span className="text-slate-400 font-normal">({from} to {to})</span>
        )}
        <ChevronDown className="w-3 h-3 text-slate-400" />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)}></div>
          <div className="absolute right-0 mt-1.5 w-44 rounded-xl bg-white border border-slate-200 shadow-lg py-1 z-50 text-xs">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleSelect(opt.key)}
                className={`w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50 transition cursor-pointer ${
                  opt.key === range ? 'font-semibold text-brand-purple bg-brand-purple-bg/50' : 'text-slate-700'
                }`}
              >
                <span>{opt.label}</span>
                {opt.key === range && <Check className="w-3.5 h-3.5 text-brand-purple" />}
              </button>
            ))}
          </div>
        </>
      )}

      {/* Custom Range Dialog Modal */}
      {isCustomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-purple" />
              Custom Date Range
            </h3>
            <form onSubmit={handleApplyCustom} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">From Date</label>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:border-brand-purple"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">To Date</label>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:border-brand-purple"
                  required
                />
              </div>
              {customError && <p className="text-xs text-rose-600 font-medium">{customError}</p>}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCustomModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark transition cursor-pointer"
                >
                  Apply Range
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
