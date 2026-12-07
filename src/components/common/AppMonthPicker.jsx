import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatMonthYear, normalizeMonthYearInput } from '../../utils/dateUtils';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

/**
 * Universal MM/YYYY month-year input with floating popover picker.
 * 100% compatible across Safari, Firefox, Chrome, Edge, and mobile.
 * Opens full month/year calendar picker on click (like Chrome native picker),
 * supports live typing, backspacing without getting stuck, and one-click clear.
 */
export default function AppMonthPicker({
  value = '',
  onChange,
  placeholder = 'MM/YYYY',
  className = '',
  containerClassName = '',
  disabled = false,
  showIcon = true,
  align = 'left',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 });
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const popoverRef = useRef(null);

  // Normalize incoming value to MM/YYYY format (handles Date objects, ISO strings, or raw string)
  const displayVal = (() => {
    if (!value) return '';
    if (value instanceof Date) return formatMonthYear(value);
    const str = String(value).trim();
    // If incoming format is ISO YYYY-MM
    if (/^\d{4}[-/.]\d{1,2}$/.test(str)) {
      return formatMonthYear(str);
    }
    return str;
  })();

  // Determine current year and month for picker view
  const getInitialYear = () => {
    if (displayVal && displayVal.includes('/')) {
      const parts = displayVal.split('/');
      const y = parseInt(parts[1], 10);
      if (!isNaN(y) && y > 1900 && y < 2100) return y;
    }
    return new Date().getFullYear();
  };

  const getInitialMonth = () => {
    if (displayVal && displayVal.includes('/')) {
      const parts = displayVal.split('/');
      const m = parseInt(parts[0], 10);
      if (!isNaN(m) && m >= 1 && m <= 12) return m;
    }
    return null;
  };

  const [viewYear, setViewYear] = useState(getInitialYear);

  // Update viewYear when displayVal changes externally
  useEffect(() => {
    setViewYear(getInitialYear());
  }, [displayVal]);

  // Compute fixed position for floating popover so it never clips in table cells or scroll containers
  const updatePopoverPos = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const popoverWidth = 230;
      const popoverHeight = 245;

      // Detect enclosing modal/scroll container boundary
      const scrollParent = containerRef.current.closest('.overflow-y-auto, .overflow-auto, [role="dialog"]') || null;
      let boundaryBottom = window.innerHeight;
      let boundaryTop = 0;
      if (scrollParent) {
        const parentRect = scrollParent.getBoundingClientRect();
        boundaryBottom = Math.min(window.innerHeight, parentRect.bottom);
        boundaryTop = Math.max(0, parentRect.top);
      }

      const spaceBelow = boundaryBottom - rect.bottom;
      const spaceAbove = rect.top - boundaryTop;

      let top = rect.bottom + 4;
      // If space below is constrained (e.g. inside a modal near the footer), flip upwards
      if (spaceBelow < popoverHeight && spaceAbove >= popoverHeight) {
        top = rect.top - popoverHeight - 4;
      } else if (top + popoverHeight > window.innerHeight && rect.top - popoverHeight > 0) {
        top = rect.top - popoverHeight - 4;
      }

      let left = rect.left;
      if (align === 'right' || left + popoverWidth > window.innerWidth) {
        left = Math.max(8, rect.right - popoverWidth);
      }
      if (left + popoverWidth > window.innerWidth) {
        left = Math.max(8, window.innerWidth - popoverWidth - 12);
      }
      if (left < 8) left = 8;

      setPopoverPos({ top, left });
    }
  };

  // Re-position on scroll or resize when open
  useEffect(() => {
    if (isOpen) {
      updatePopoverPos();
      const handleScrollOrResize = () => {
        updatePopoverPos();
      };
      window.addEventListener('resize', handleScrollOrResize);
      window.addEventListener('scroll', handleScrollOrResize, true);
      return () => {
        window.removeEventListener('resize', handleScrollOrResize);
        window.removeEventListener('scroll', handleScrollOrResize, true);
      };
    }
  }, [isOpen]);

  // Click outside to close popover
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target) &&
        popoverRef.current &&
        !popoverRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Keyboard navigation & live auto-formatting
  const handleInputChange = (e) => {
    if (disabled) return;
    const raw = e.target.value;
    const formatted = normalizeMonthYearInput(raw, displayVal);
    if (onChange) {
      onChange(formatted);
    }
  };

  const handleInputClick = () => {
    if (disabled) return;
    updatePopoverPos();
    setIsOpen(true);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      if (isOpen) {
        setIsOpen(false);
      } else if (displayVal && onChange) {
        onChange('');
      }
      e.stopPropagation();
    } else if (e.key === 'ArrowDown' && (e.altKey || !isOpen)) {
      updatePopoverPos();
      setIsOpen(true);
      e.preventDefault();
    }
  };

  const handleBlur = () => {
    if (!displayVal) return;
    // On blur, if user entered a 2-digit year like "05/26", format it to 4-digit "05/2026"
    if (/^\d{1,2}[-/.]\d{2}$/.test(displayVal)) {
      const formatted = formatMonthYear(displayVal);
      if (formatted && formatted !== displayVal && onChange) {
        onChange(formatted);
      }
    }
  };

  const handleDirectClear = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (onChange) {
      onChange('');
    }
    setIsOpen(false);
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  // Month selection from picker
  const handleSelectMonth = (monthIndex) => {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const result = `${mm}/${viewYear}`;
    if (onChange) {
      onChange(result);
    }
    setIsOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    if (onChange) {
      onChange('');
    }
    setIsOpen(false);
  };

  const handleCurrentMonth = (e) => {
    e.stopPropagation();
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const result = `${mm}/${now.getFullYear()}`;
    setViewYear(now.getFullYear());
    if (onChange) {
      onChange(result);
    }
    setIsOpen(false);
  };

  const activeMonth = getInitialMonth();
  const isCurrentYearActive = displayVal?.endsWith(String(viewYear));

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center w-full group ${containerClassName}`}
    >
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        placeholder={placeholder}
        value={displayVal}
        onClick={handleInputClick}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        className={`${className || "w-full bg-transparent px-1 py-1 text-slate-700 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded border border-transparent hover:border-slate-200 text-xs text-center font-normal"} ${
          displayVal ? (showIcon ? 'pr-9' : 'pr-5') : (showIcon ? 'pr-5' : '')
        }`}
      />

      {/* Right controls: Clear button (X) and/or Calendar Icon */}
      <div className="absolute right-1 flex items-center gap-0.5">
        {!disabled && Boolean(displayVal) && (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleDirectClear(e);
            }}
            onClick={handleDirectClear}
            className="text-slate-400 hover:text-rose-500 p-0.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
            title="Clear date (or press Esc)"
            aria-label="Clear date"
          >
            <X className="w-3 h-3" />
          </button>
        )}

        {showIcon && (
          <button
            type="button"
            disabled={disabled}
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              updatePopoverPos();
              setIsOpen(!isOpen);
            }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              updatePopoverPos();
              setIsOpen(!isOpen);
            }}
            className="text-slate-400 hover:text-[#753c8d] p-0.5 cursor-pointer transition shrink-0"
            title="Pick Month / Year"
            aria-label="Pick Month / Year"
          >
            <Calendar className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Floating Popover Calendar for Month / Year (portal rendered to prevent clipping) */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={popoverRef}
          style={{
            position: 'fixed',
            top: `${popoverPos.top}px`,
            left: `${popoverPos.left}px`,
            zIndex: 10000005,
            width: '230px',
          }}
          className="bg-white border border-slate-200 rounded-xl shadow-2xl p-3 text-slate-800 animate-in fade-in zoom-in-95 duration-100 font-sans pointer-events-auto select-none"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Year selector header */}
          <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-100">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setViewYear((y) => y - 1)}
              className="p-1 rounded hover:bg-purple-50 text-slate-500 hover:text-[#753c8d] transition cursor-pointer"
              title="Previous Year"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-bold text-xs text-slate-800 select-none">
              {viewYear}
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setViewYear((y) => y + 1)}
              className="p-1 rounded hover:bg-purple-50 text-slate-500 hover:text-[#753c8d] transition cursor-pointer"
              title="Next Year"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Month grid (12 months) */}
          <div className="grid grid-cols-3 gap-1.5 mb-2">
            {MONTH_NAMES.map((name, idx) => {
              const isSelected = isCurrentYearActive && activeMonth === idx + 1;
              return (
                <button
                  key={name}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelectMonth(idx)}
                  className={`py-1.5 px-1 text-xs font-semibold rounded-md transition text-center cursor-pointer ${
                    isSelected
                      ? 'bg-[#753c8d] text-white shadow-xs font-bold'
                      : 'hover:bg-purple-50 hover:text-[#753c8d] text-slate-700'
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>

          {/* Bottom quick actions */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              className="text-slate-400 hover:text-rose-600 transition cursor-pointer font-medium"
            >
              Clear
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleCurrentMonth}
              className="text-[#753c8d] hover:text-[#632d78] font-semibold transition cursor-pointer"
            >
              This Month
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
