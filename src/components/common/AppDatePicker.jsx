import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatDateDisplay, formatDateInput, parseDate } from '../../utils/dateUtils';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DAYS_HEADER = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export default function AppDatePicker({
  value,
  onChange,
  outputFormat = 'DD/MM/YYYY',
  displayFormat = 'DD/MM/YYYY',
  align = 'right',
  className = '',
  containerClassName = '',
  placeholder = 'Select Date',
  disabled = false,
  showIcon = true,
  iconClassName = 'text-sky-600',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Parse active date
  const selectedDate = parseDate(value) || null;

  // View state for current month/year view in calendar
  const [viewDate, setViewDate] = useState(() => selectedDate || new Date());
  const [prevVal, setPrevVal] = useState(value);

  if (prevVal !== value) {
    setPrevVal(value);
    if (selectedDate) {
      setViewDate(selectedDate);
    }
  }

  // Close when clicking outside
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Calendar calculations
  const viewYear = viewDate.getFullYear();
  const viewMonth = viewDate.getMonth();

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startDayIndex = new Date(viewYear, viewMonth, 1).getDay(); // 0 is Sunday
  const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

  const handlePrevMonth = (e) => {
    e.stopPropagation();
    setViewDate(new Date(viewYear, viewMonth - 1, 1));
  };

  const handleNextMonth = (e) => {
    e.stopPropagation();
    setViewDate(new Date(viewYear, viewMonth + 1, 1));
  };

  const handleSelectDate = (dateObj, e) => {
    if (e) e.stopPropagation();
    if (disabled) return;
    const result = outputFormat === 'YYYY-MM-DD' ? formatDateInput(dateObj) : formatDateDisplay(dateObj);
    if (onChange) onChange(result);
    setIsOpen(false);
  };

  const handleSelectToday = (e) => {
    if (e) e.stopPropagation();
    const today = new Date();
    setViewDate(today);
    handleSelectDate(today);
  };

  // Display text formatted cleanly
  const displayText = selectedDate
    ? (displayFormat === 'YYYY-MM-DD' ? formatDateInput(selectedDate) : formatDateDisplay(selectedDate))
    : (value || '');

  // Year options for quick select (e.g., current year - 5 to current year + 5)
  const currentYear = new Date().getFullYear();
  const yearOptions = [];
  for (let y = currentYear - 10; y <= currentYear + 10; y++) {
    yearOptions.push(y);
  }

  return (
    <div className={`relative inline-block ${containerClassName}`} ref={containerRef}>
      {/* Clickable Trigger Box */}
      <div
        onClick={() => {
          if (!disabled) setIsOpen(!isOpen);
        }}
        className={`inline-flex items-center gap-1.5 cursor-pointer select-none py-0.5 px-1.5 rounded hover:bg-slate-50 transition border border-transparent hover:border-slate-200 ${
          disabled ? 'opacity-50 cursor-not-allowed' : ''
        } ${className}`}
      >
        <span className="font-medium text-slate-800 text-xs">
          {displayText || <span className="text-slate-400 font-normal">{placeholder}</span>}
        </span>
        {showIcon && <Calendar className={`w-3.5 h-3.5 shrink-0 ${iconClassName}`} />}
      </div>

      {/* In-DOM Popover Calendar (Anchored safely inside viewport, never spilling outside) */}
      {isOpen && (
        <div
          className={`absolute top-full mt-1.5 z-50 bg-white border border-slate-200 rounded-xl shadow-2xl p-3 w-64 select-none animate-in fade-in zoom-in-95 duration-100 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{ maxWidth: 'min(90vw, 270px)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header: Month & Year Selector + Prev/Next Controls */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1">
              <select
                value={viewMonth}
                onChange={(e) => setViewDate(new Date(viewYear, parseInt(e.target.value, 10), 1))}
                className="text-xs font-bold text-slate-800 bg-transparent outline-none cursor-pointer hover:bg-slate-100 rounded px-1 py-0.5"
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m.substring(0, 3)}
                  </option>
                ))}
              </select>

              <select
                value={viewYear}
                onChange={(e) => setViewDate(new Date(parseInt(e.target.value, 10), viewMonth, 1))}
                className="text-xs font-bold text-slate-800 bg-transparent outline-none cursor-pointer hover:bg-slate-100 rounded px-1 py-0.5"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition cursor-pointer"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Day of Week Header */}
          <div className="grid grid-cols-7 gap-1 text-center mb-1">
            {DAYS_HEADER.map((d) => (
              <span key={d} className="text-[10px] font-semibold text-slate-400">
                {d}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {/* Trailing days from previous month */}
            {Array.from({ length: startDayIndex }).map((_, i) => {
              const dayNum = prevMonthDays - startDayIndex + i + 1;
              const dateObj = new Date(viewYear, viewMonth - 1, dayNum);
              return (
                <button
                  key={`prev-${i}`}
                  type="button"
                  onClick={(e) => handleSelectDate(dateObj, e)}
                  className="h-7 w-7 text-xs text-slate-300 hover:bg-slate-100 rounded-lg flex items-center justify-center transition cursor-pointer"
                >
                  {dayNum}
                </button>
              );
            })}

            {/* Days of current month */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dateObj = new Date(viewYear, viewMonth, dayNum);
              const isSelected =
                selectedDate &&
                selectedDate.getFullYear() === viewYear &&
                selectedDate.getMonth() === viewMonth &&
                selectedDate.getDate() === dayNum;

              const today = new Date();
              const isToday =
                today.getFullYear() === viewYear &&
                today.getMonth() === viewMonth &&
                today.getDate() === dayNum;

              let btnClass = 'text-slate-700 hover:bg-slate-100 hover:text-slate-900';
              if (isSelected) {
                btnClass = 'bg-blue-600 text-white font-bold hover:bg-blue-700 shadow-xs';
              } else if (isToday) {
                btnClass = 'border border-blue-500 text-blue-600 font-semibold hover:bg-blue-50';
              }

              return (
                <button
                  key={`cur-${dayNum}`}
                  type="button"
                  onClick={(e) => handleSelectDate(dateObj, e)}
                  className={`h-7 w-7 text-xs rounded-lg flex items-center justify-center transition cursor-pointer mx-auto ${btnClass}`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          {/* Footer Quick Controls */}
          <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-slate-100 text-xs">
            <button
              type="button"
              onClick={handleSelectToday}
              className="text-blue-600 hover:text-blue-700 font-semibold px-2 py-1 rounded hover:bg-blue-50 transition cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-slate-500 hover:text-slate-700 font-medium px-2 py-1 rounded hover:bg-slate-100 transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
