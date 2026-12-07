import { Calendar as CalendarIcon, Check, ChevronDown } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * CommonTableColumnFilter
 * Unified column header filter popover for all table filters across Taxzilla application.
 * Renders in a Portal overlay to ensure it floats above table overflows, and automatically
 * calculates coordinates so it never overflows off the screen edge.
 */

export default function CommonTableColumnFilter({
  columnKey,
  title,
  filterType = 'text', // 'date' | 'number' | 'text' | 'multiselect'
  options = [], // Used when filterType === 'multiselect'
  currentFilter, // { category: string, value: any, toValue?: any, selectedValues?: string[] }
  anchorEl, // Optional anchor HTMLElement or Ref. If not provided, uses parent element
  onApply,
  onClear,
  onClose,
}) {
  const isDate = filterType === 'date';
  const isNumber = filterType === 'number';
  const isMultiSelect = filterType === 'multiselect';

  const popoverRef = useRef(null);
  const placeholderRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  // Calculate position directly at the bottom of the filter in the table header synchronously
  React.useLayoutEffect(() => {
    const updatePosition = () => {
      // Find anchor: either passed as anchorEl, or closest th / button / parent
      let anchor = anchorEl;
      let headerCell = null;
      if (!anchor && placeholderRef.current) {
        headerCell = placeholderRef.current.closest('th') || placeholderRef.current.closest('td');
        const btn = headerCell?.querySelector('button') || placeholderRef.current.parentElement?.querySelector('button');
        anchor = btn || headerCell || placeholderRef.current.parentElement;
      }
      if (!anchor) return;

      const rect = anchor.getBoundingClientRect();
      const thRect = headerCell ? headerCell.getBoundingClientRect() : rect;

      // If button has 0 dimensions yet (not mounted), wait
      if (rect.width === 0 && rect.height === 0 && rect.top === 0 && rect.left === 0) {
        return;
      }

      const popoverWidth = 264; // w-64 is ~256px + borders
      const popoverHeight = 330; // approximate maximum height

      const margin = 12;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      // Vertical positioning:
      // Open directly at the bottom edge of the table header row / filter cell
      let top = (headerCell ? thRect.bottom : rect.bottom) + 2;

      // If overflowing below screen, ensure it still remains visible
      if (top + popoverHeight > viewportHeight - margin) {
        if ((headerCell ? thRect.top : rect.top) - popoverHeight - 4 > margin) {
          top = (headerCell ? thRect.top : rect.top) - popoverHeight - 4;
        } else {
          top = Math.max(margin, viewportHeight - popoverHeight - margin);
        }
      }

      // Horizontal positioning:
      // Open aligned with the filter button / column header
      let left = rect.left;
      // If close to or overflowing right edge, align to right side of column
      if (left + popoverWidth > viewportWidth - margin) {
        left = Math.max(margin, (headerCell ? thRect.right : rect.right) - popoverWidth);
        if (left + popoverWidth > viewportWidth - margin) {
          left = viewportWidth - popoverWidth - margin;
        }
      }
      if (left < margin) {
        left = margin;
      }

      setCoords({ top, left });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [anchorEl]);

  // Dismiss when clicking outside
  useEffect(() => {
    const handleDocumentClick = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        onClose();
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleDocumentClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleDocumentClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const isStatus = columnKey === 'status' || title?.toLowerCase() === 'status';
  const isTypeOrTransaction =
    columnKey === 'type' ||
    columnKey === 'transaction' ||
    columnKey === 'txnType' ||
    ['type', 'transaction', 'transaction type'].includes(title?.toLowerCase());
  const isAmountOrBalance =
    isNumber ||
    ['total', 'amount', 'balance', 'balanceUnused', 'received', 'debit', 'credit'].includes(columnKey) ||
    ['amount', 'total', 'balance', 'price range'].includes(title?.toLowerCase());

  // Universal Transaction Type Options:
  // Slide 1: Sale, Purchase, Payment-In, Payment-Out, Credit Note, Debit Note
  // Slide 2: Sale Order, Purchase Order, Estimate, Proforma Invoice, Delivery Challan, Expense
  // Slide 3: Party to Party [Received], Party to Party [Paid], Manufacture, Sale FA, Purchase FA, Sale[Cancelled]
  // Slide 4: Journal Entry, Purchase (Job work), Sale (e-Invoice), Credit Note (e-Invoice), Sale FA (e-Invoice), Sale (Repeating)
  const DEFAULT_TYPE_OPTIONS = [
    'Sale',
    'Purchase',
    'Payment-In',
    'Payment-Out',
    'Credit Note',
    'Debit Note',
    'Sale Order',
    'Purchase Order',
    'Estimate',
    'Proforma Invoice',
    'Delivery Challan',
    'Expense',
    'Party to Party [Received]',
    'Party to Party [Paid]',
    'Manufacture',
    'Sale FA',
    'Purchase FA',
    'Sale[Cancelled]',
    'Journal Entry',
    'Purchase (Job work)',
    'Sale (e-Invoice)',
    'Credit Note (e-Invoice)',
    'Sale FA (e-Invoice)',
    'Sale (Repeating)',
  ];

  const resolvedOptions =
    isTypeOrTransaction
      ? (options && options.length > 0 ? options : DEFAULT_TYPE_OPTIONS)
      : options;

  // Determine category options based on type
  const getCategoryOptions = () => {
    if (isStatus) {
      return [
        'All',
        'Unpaid',
        'Partial',
        'Paid',
        'Cancelled',
        'Overdue',
        'Overdue by 30+ days',
        'Overdue by 60+ days',
      ];
    }
    if (isDate) return ['Equal To', 'Less Than', 'Greater Than', 'Range'];
    if (isNumber) return ['Equal to', 'Less Than', 'Greater Than'];
    return ['Contains', 'Exact match'];
  };

  const categoryOptions = getCategoryOptions();

  const [category, setCategory] = useState(
    currentFilter?.category ||
      (isStatus ? 'All' : isAmountOrBalance ? 'Range' : isDate ? 'Equal To' : isNumber ? 'Equal to' : 'Contains')
  );
  const [val, setVal] = useState(currentFilter?.value ?? '');
  const [toVal, setToVal] = useState(currentFilter?.toValue ?? '');
  const [selectedList, setSelectedList] = useState(
    currentFilter?.selectedValues || []
  );
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);

  // Price range slider state for Amount / Balance filters
  const SLIDER_MAX = 5000000;
  const [minRange, setMinRange] = useState(() => {
    if (currentFilter && (currentFilter.min !== undefined || currentFilter.value !== undefined)) {
      const parsed = parseFloat(String(currentFilter.min ?? currentFilter.value).replace(/[^\d.-]/g, ''));
      return isNaN(parsed) ? 0 : parsed;
    }
    return 0;
  });
  const [maxRange, setMaxRange] = useState(() => {
    if (currentFilter && (currentFilter.max !== undefined || currentFilter.toValue !== undefined)) {
      const parsed = parseFloat(String(currentFilter.max ?? currentFilter.toValue).replace(/[^\d.-]/g, ''));
      return isNaN(parsed) ? SLIDER_MAX : parsed;
    }
    return SLIDER_MAX;
  });

  const [prevFilter, setPrevFilter] = useState(currentFilter);
  if (prevFilter !== currentFilter) {
    setPrevFilter(currentFilter);
    if (currentFilter) {
      setCategory(
        currentFilter.category ||
          (isStatus ? 'All' : isAmountOrBalance ? 'Range' : isDate ? 'Equal To' : isNumber ? 'Equal to' : 'Contains')
      );
      setVal(currentFilter.value ?? '');
      setToVal(currentFilter.toValue ?? '');
      setSelectedList(currentFilter.selectedValues || []);

      if (isAmountOrBalance) {
        const parsedMin = parseFloat(String(currentFilter.min ?? currentFilter.value ?? 0).replace(/[^\d.-]/g, ''));
        const parsedMax = parseFloat(String(currentFilter.max ?? currentFilter.toValue ?? SLIDER_MAX).replace(/[^\d.-]/g, ''));
        setMinRange(isNaN(parsedMin) ? 0 : parsedMin);
        setMaxRange(isNaN(parsedMax) ? SLIDER_MAX : parsedMax);
      }
    }
  }

  const toggleMultiSelectOption = (opt) => {
    if (selectedList.includes(opt)) {
      setSelectedList(selectedList.filter((item) => item !== opt));
    } else {
      setSelectedList([...selectedList, opt]);
    }
  };

  const handleApply = (e) => {
    e?.stopPropagation();
    if (isAmountOrBalance) {
      onApply({
        category: 'Range',
        min: minRange,
        max: maxRange,
        value: minRange,
        toValue: maxRange,
      });
    } else if (isStatus) {
      onApply({
        category: 'In',
        selectedValues: selectedList,
        value: selectedList.join(','),
      });
    } else if (isMultiSelect || isTypeOrTransaction) {
      onApply({
        category: 'In',
        selectedValues: selectedList,
        value: selectedList.join(','),
      });
    } else {
      onApply({
        category,
        value: val,
        toValue: category === 'Range' ? toVal : undefined,
      });
    }
    onClose();
  };

  const handleClear = (e) => {
    e?.stopPropagation();
    setVal('');
    setToVal('');
    setSelectedList([]);
    setMinRange(0);
    setMaxRange(SLIDER_MAX);
    onClear();
    onClose();
  };

  const popoverContent = (
    <div
      ref={popoverRef}
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        zIndex: 99999,
        visibility: coords.top === 0 && coords.left === 0 ? 'hidden' : 'visible',
      }}
      onClick={(e) => e.stopPropagation()}
      className="w-64 bg-white border border-slate-200/90 rounded-2xl shadow-[0_12px_40px_rgba(0,0,0,0.12)] p-4 text-xs font-sans space-y-3.5 text-slate-800 select-none text-left font-normal normal-case pointer-events-auto"
    >
      {isStatus ? (
        /* Status Filter: Multi-select Checkboxes matching user request ("change each values as checkbox that will filter out") */
        <div className="space-y-2">
          <div className="text-[12px] font-semibold text-slate-700 pb-1 border-b border-slate-100 flex items-center justify-between">
            <span>Filter Status</span>
            <span className="text-[10px] text-slate-400 font-normal">
              {selectedList.length === 0 ? 'All' : `${selectedList.length} selected`}
            </span>
          </div>
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {[
              'Unpaid',
              'Partial',
              'Paid',
              'Cancelled',
              'Overdue',
              'Overdue by 30+ days',
              'Overdue by 60+ days',
            ].map((opt) => {
              const isChecked = selectedList.includes(opt);
              return (
                <label
                  key={opt}
                  onClick={() => toggleMultiSelectOption(opt)}
                  className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-800 font-medium select-none transition"
                >
                  <div
                    className={`w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                      isChecked
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-slate-300 bg-white hover:border-slate-400'
                    }`}
                  >
                    {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <span className="truncate">{opt}</span>
                </label>
              );
            })}
          </div>
        </div>
      ) : isAmountOrBalance ? (
        /* Price Range Slider Mode  */
        <div className="space-y-5 pt-1 pb-1">
          <div className="text-[14px] font-semibold text-slate-500 tracking-tight">
            Price range
          </div>

          {/* Dual Range Slider Component */}
          <div className="relative pt-2 pb-2 px-1">
            {/* Background Track */}
            <div className="relative w-full h-2.5 bg-slate-100 rounded-full">
              {/* Highlight Active Blue Track between min and max */}
              <div
                className="absolute top-0 bottom-0 bg-[#0070f3] rounded-full"
                style={{
                  left: `${Math.min(100, Math.max(0, (minRange / SLIDER_MAX) * 100))}%`,
                  right: `${Math.min(100, Math.max(0, 100 - (maxRange / SLIDER_MAX) * 100))}%`,
                }}
              />
            </div>

            {/* Range Slider 1: Min Value */}
            <input
              type="range"
              min={0}
              max={SLIDER_MAX}
              step={100}
              value={minRange}
              onChange={(e) => {
                const valNum = Math.min(Number(e.target.value), maxRange);
                setMinRange(valNum);
              }}
              className="absolute top-2 left-0 w-full h-2.5 opacity-0 cursor-pointer pointer-events-auto z-20 appearance-none"
            />

            {/* Range Slider 2: Max Value */}
            <input
              type="range"
              min={0}
              max={SLIDER_MAX}
              step={100}
              value={maxRange}
              onChange={(e) => {
                const valNum = Math.max(Number(e.target.value), minRange);
                setMaxRange(valNum);
              }}
              className="absolute top-2 left-0 w-full h-2.5 opacity-0 cursor-pointer pointer-events-auto z-20 appearance-none"
            />

            {/* Visual Thumb Handles style */}
            <div
              className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#e1f0ff] border-2 border-[#0070f3] shadow pointer-events-none transition-transform z-10"
              style={{
                left: `calc(${Math.min(100, Math.max(0, (minRange / SLIDER_MAX) * 100))}% - 8px)`,
              }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#e1f0ff] border-2 border-[#0070f3] shadow pointer-events-none transition-transform z-10"
              style={{
                left: `calc(${Math.min(100, Math.max(0, (maxRange / SLIDER_MAX) * 100))}% - 8px)`,
              }}
            />
          </div>

          {/* Min & Max Inputs Row */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <div className="text-[12px] text-slate-500 font-medium mb-1.5">Min.</div>
              <div className="relative">
                <input
                  type="text"
                  value={`₹${minRange}`}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^\d]/g, '');
                    const n = parseInt(clean || '0', 10);
                    setMinRange(isNaN(n) ? 0 : Math.min(n, maxRange));
                  }}
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg text-slate-800 font-semibold text-xs bg-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div>
              <div className="text-[12px] text-slate-500 font-medium mb-1.5">Max.</div>
              <div className="relative">
                <input
                  type="text"
                  value={maxRange >= SLIDER_MAX ? `₹${SLIDER_MAX}+` : `₹${maxRange}`}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^\d]/g, '');
                    const n = parseInt(clean || '0', 10);
                    setMaxRange(isNaN(n) ? 0 : Math.max(n, minRange));
                  }}
                  className="w-full h-10 px-3 border border-[#0091ff] rounded-lg text-slate-800 font-semibold text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#0091ff]"
                />
              </div>
            </div>
          </div>
        </div>
      ) : (isMultiSelect || isTypeOrTransaction) ? (
        /* Multi-Select Checkboxes Mode  */
        <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
          {resolvedOptions.map((opt) => {
            const isChecked = selectedList.includes(opt);
            return (
              <label
                key={opt}
                onClick={() => toggleMultiSelectOption(opt)}
                className="flex items-center gap-3 py-1.5 px-1 rounded-md hover:bg-slate-50 cursor-pointer text-xs text-slate-800 font-medium select-none transition"
              >
                <div
                  className={`w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                    isChecked
                      ? 'bg-[#e61e38] border-[#e61e38] text-white'
                      : 'border-slate-400 bg-white hover:border-slate-500'
                  }`}
                >
                  {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                </div>
                <span className="truncate text-[13px]">{opt}</span>
              </label>
            );
          })}
        </div>
      ) : (
        /* Standard Category + Value Mode */
        <>
          {/* 1. Category Selector */}
          <div className="space-y-1.5 relative">
            <label className="block text-[13px] font-medium text-slate-600">
              Select Category
            </label>
            <button
              type="button"
              onClick={() => setIsCategoryOpen(!isCategoryOpen)}
              className={`w-full flex items-center justify-between bg-white rounded-xl px-3.5 py-2.5 text-xs font-normal text-slate-800 outline-none transition cursor-pointer ${
                isCategoryOpen
                  ? 'border-2 border-blue-500 ring-2 ring-blue-100'
                  : 'border border-slate-300 hover:border-slate-400'
              }`}
            >
              <span>{category}</span>
              <ChevronDown className={`w-4 h-4 text-slate-700 transition-transform ${isCategoryOpen ? 'rotate-180' : ''}`} />
            </button>

            {isCategoryOpen && (
              <div className="absolute top-16 left-0 right-0 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden divide-y divide-slate-50">
                {categoryOptions.map((opt) => {
                  const isSelected = category === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setCategory(opt);
                        setIsCategoryOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#e8f1fc] text-slate-900 font-semibold'
                          : 'hover:bg-slate-50 text-slate-800 font-normal'
                      }`}
                    >
                      <span>{opt}</span>
                      {isSelected && (
                        <Check className="w-4 h-4 text-blue-600 stroke-[2.5]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Value Input Field (Hidden for Status single-select dropdown) */}
          {!isStatus && (
            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-slate-600">
                {isDate ? 'Select Date' : title}
              </label>

              {isDate ? (
                category === 'Range' ? (
                  <div className="space-y-2">
                    <div className="relative flex items-center">
                      <input
                        type="date"
                        value={val}
                        onChange={(e) => setVal(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 bg-white"
                      />
                    </div>
                    <div className="relative flex items-center">
                      <input
                        type="date"
                        value={toVal}
                        onChange={(e) => setToVal(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 bg-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      placeholder="DD/MM/YYYY"
                      value={val}
                      onChange={(e) => setVal(e.target.value)}
                      onFocus={(e) => (e.target.type = 'date')}
                      onBlur={(e) => {
                        if (!e.target.value) e.target.type = 'text';
                      }}
                      className="w-full border border-slate-300 rounded-xl pl-3.5 pr-9 py-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 bg-white placeholder-slate-400"
                    />
                    <CalendarIcon className="w-4 h-4 text-blue-500 absolute right-3 pointer-events-none" />
                  </div>
                )
              ) : isNumber ? (
                <input
                  type="number"
                  value={val}
                  onChange={(e) => setVal(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 bg-white"
                />
              ) : (
                <input
                  type="text"
                  value={val}
                  onChange={(e) => setVal(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 bg-white"
                />
              )}
            </div>
          )}
        </>
      )}

      {/* 3. Action Buttons (Clear & Apply) */}
      <div className="flex items-center justify-end gap-2.5 pt-2">
        <button
          type="button"
          onClick={handleClear}
          className="bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold text-xs px-5 py-2 rounded-full transition cursor-pointer"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={handleApply}
          className="bg-theme-purple hover:bg-theme-purple-dark text-white font-bold text-xs px-6 py-2 rounded-full shadow-xs transition cursor-pointer active:scale-95"
        >
          Apply
        </button>
      </div>
    </div>
  );

  return (
    <>
      <span ref={placeholderRef} className="hidden" aria-hidden="true" />
      {typeof document !== 'undefined'
        ? createPortal(popoverContent, document.body)
        : popoverContent}
    </>
  );
}
