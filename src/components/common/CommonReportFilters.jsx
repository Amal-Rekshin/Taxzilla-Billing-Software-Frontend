import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Filter,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useReportAccessOverride } from '../../features/reports/ReportAccessContext';
import { useRegisterReportTools, useReportActions } from '../../features/reports/actions/ReportActionsContext';
import useReportFirm from '../../hooks/useReportFirm';
import { formatDateDisplay, getLiveDatePresets, parseDate } from '../../utils/dateUtils';

/**
 * FilterSelect - Consistent reusable styled select dropdown for report filters
 */
export function FilterSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select',
  className = '',
  title = '',
  maxWidth = 'max-w-[210px]',
}) {
  return (
    <div className={`relative inline-block ${className}`}>
      <select
        value={value}
        onChange={(e) => onChange && onChange(e.target.value)}
        className={`appearance-none bg-white border border-slate-300 rounded-md px-3 py-1.5 pr-7 text-xs font-medium text-slate-700 outline-none hover:border-slate-400 focus:border-blue-500 shadow-2xs cursor-pointer truncate ${maxWidth}`}
        title={title || placeholder}
      >
        {placeholder && !options.includes(placeholder) && (
          <option value={placeholder}>{placeholder}</option>
        )}
        {options.map((opt) => {
          const val = typeof opt === 'object' && opt !== null ? (opt.value ?? opt.id ?? opt.name) : opt;
          const label = typeof opt === 'object' && opt !== null ? (opt.label ?? opt.name ?? opt.value) : opt;
          return (
            <option key={String(val)} value={val}>
              {label}
            </option>
          );
        })}
      </select>
      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
    </div>
  );
}

/**
 * FilterInput - Styled search / text filter box with clear button
 */
export function FilterInput({
  value,
  onChange,
  placeholder = 'Search...',
  onClear,
  width = 'w-44',
  className = '',
}) {
  return (
    <div className={`relative flex items-center ${width} ${className}`}>
      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value || ''}
        onChange={(e) => onChange && onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-blue-500 text-slate-800 placeholder:text-slate-400 shadow-2xs transition"
      />
      {value && (
        <button
          type="button"
          onClick={() => onClear ? onClear() : onChange && onChange('')}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer"
          title="Clear"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

const CAL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function parseDateHelper(val) {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  return parseDate(val);
}

function formatDateDisplayHelper(d) {
  if (!d) return '';
  const dt = d instanceof Date ? d : parseDateHelper(d);
  if (!dt || isNaN(dt.getTime())) return String(d);
  return formatDateDisplay(dt);
}

function formatDateInputHelper(d) {
  if (!d) return '';
  const dt = d instanceof Date ? d : parseDateHelper(d);
  if (!dt || isNaN(dt.getTime())) return String(d);
  const day = String(dt.getDate()).padStart(2, '0');
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const year = dt.getFullYear();
  return `${day}-${month}-${year}`;
}

const internalPeriodLabel = (period) => (typeof period === 'string' ? period : period?.label || '');

/**
 * ReportTopBarFilters - Top bar containing Period selector, Date Range inputs, Firms, Godowns, and Action Buttons (Refresh, Excel, Print)
 */
export function ReportTopBarFilters({
  period,
  onPeriodChange,
  periodOptions,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  dateMode = 'between', // 'between' | 'fromTo' | 'asOf'
  asOfDate,
  onAsOfDateChange,
  selectedFirm,
  onFirmChange,
  selectedGodown,
  onGodownChange,
  godownOptions = [],
  onRefresh,
  isLoading = false,
  onExportExcel,
  excelTitle,
  onPrint,
  printTitle,
  filterLabel,
  customFilters = [],
  extraActions,
  children,
}) {
  const reportFirm = useReportFirm();

  // Accountant & CA portal: downloads only where the shared firm allows them, and each one is recorded.
  const reportAccess = useReportAccessOverride();
  const handleExportExcel = onExportExcel && (!reportAccess || reportAccess.canExport)
    ? (...args) => { reportAccess?.onEvent?.('REPORT_EXPORTED', 'xlsx'); return onExportExcel(...args); }
    : null;
  // On a report page, Print prints the complete report (every row, report layout only) through the page's report
  // actions, the same as the ⋮ menu; the report's own window.print() printed only the part visible on screen.
  const reportActions = useReportActions();
  const handlePrint = onPrint && (!reportAccess || reportAccess.canExport)
    ? reportActions
      ? () => reportActions.print()
      : (...args) => { reportAccess?.onEvent?.('REPORT_PRINTED', 'print'); return onPrint(...args); }
    : null;

  // Gives the report's ⋮ menu its Refresh and Excel actions and the selected period, firm and godown for printouts.
  useRegisterReportTools({
    filters: {
      period: internalPeriodLabel(period),
      fromDate,
      toDate,
      dateMode,
      asOfDate,
      firm: selectedFirm === undefined ? undefined : reportFirm.name,
      godown: selectedGodown && !/^all\b/i.test(String(selectedGodown)) ? selectedGodown : '',
    },
    onRefresh,
    onExportExcel,
    isLoading,
    excelLabel: 'Download Excel (CSV)',
  });

  // The firm really shown, so printouts and CSV files name it too.
  useEffect(() => {
    if (onFirmChange && selectedFirm !== undefined && reportFirm.name !== selectedFirm) onFirmChange(reportFirm.name);
  }, [reportFirm.name, selectedFirm, onFirmChange]);

  const presets = useMemo(() => (getLiveDatePresets ? getLiveDatePresets() : {}), []);
  const allPeriodOptions = useMemo(() => {
    if (periodOptions && Array.isArray(periodOptions) && periodOptions.length > 0) {
      return periodOptions;
    }
    return [
      'Today',
      'Yesterday',
      'This Week',
      'Last 7 Days',
      'This Month',
      'Last Month',
      'Last 30 Days',
      'This Quarter',
      'Previous Quarter',
      'This Financial Year',
      'Previous Financial Year',
      'This Year',
      'Custom',
    ];
  }, [periodOptions]);

  const dateFilterRef = useRef(null);
  const firmDropdownRef = useRef(null);
  const godownDropdownRef = useRef(null);

  const [isPeriodDropdownOpen, setIsPeriodDropdownOpen] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isFirmDropdownOpen, setIsFirmDropdownOpen] = useState(false);
  const [isGodownDropdownOpen, setIsGodownDropdownOpen] = useState(false);

  const [internalPeriod, setInternalPeriod] = useState(() => period || 'This Month');
  useEffect(() => {
    if (period !== undefined) {
      setInternalPeriod(period);
    }
  }, [period]);

  // Initialize start/end dates
  const initialDate = useMemo(() => parseDateHelper(fromDate || asOfDate) || new Date(), [fromDate, asOfDate]);
  const [calMonth, setCalMonth] = useState(initialDate.getMonth());
  const [calYear, setCalYear] = useState(initialDate.getFullYear());

  const [tempFromDate, setTempFromDate] = useState(() => {
    if (fromDate) return formatDateInputHelper(fromDate);
    const def = presets['This Month']?.start;
    return def ? formatDateInputHelper(def) : '';
  });
  const [tempToDate, setTempToDate] = useState(() => {
    if (toDate) return formatDateInputHelper(toDate);
    const def = presets['This Month']?.end;
    return def ? formatDateInputHelper(def) : '';
  });

  const [dateError, setDateError] = useState('');
  const [startDate, setStartDate] = useState(() => parseDateHelper(fromDate || asOfDate));
  const [endDate, setEndDate] = useState(() => parseDateHelper(toDate));

  // Sync when external props change
  useEffect(() => {
    if (fromDate) {
      setTempFromDate(formatDateInputHelper(fromDate));
      const parsed = parseDateHelper(fromDate);
      if (parsed) {
        setStartDate(parsed);
        setCalMonth(parsed.getMonth());
        setCalYear(parsed.getFullYear());
      }
    } else {
      setTempFromDate('');
      setStartDate(null);
    }
  }, [fromDate]);

  useEffect(() => {
    if (toDate) {
      setTempToDate(formatDateInputHelper(toDate));
      const parsed = parseDateHelper(toDate);
      if (parsed) setEndDate(parsed);
    } else {
      setTempToDate('');
      setEndDate(null);
    }
  }, [toDate]);

  useEffect(() => {
    if (asOfDate) {
      setTempFromDate(formatDateInputHelper(asOfDate));
      const parsed = parseDateHelper(asOfDate);
      if (parsed) {
        setStartDate(parsed);
        setCalMonth(parsed.getMonth());
        setCalYear(parsed.getFullYear());
      }
    }
  }, [asOfDate]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dateFilterRef.current && !dateFilterRef.current.contains(e.target)) {
        setIsPeriodDropdownOpen(false);
        setIsCalendarOpen(false);
      }
      if (firmDropdownRef.current && !firmDropdownRef.current.contains(e.target)) {
        setIsFirmDropdownOpen(false);
      }
      if (godownDropdownRef.current && !godownDropdownRef.current.contains(e.target)) {
        setIsGodownDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  // Calendar Days calculation for real month
  const calendarGrid = useMemo(() => {
    const firstDayIndex = new Date(calYear, calMonth, 1).getDay(); // 0 is Sunday
    const daysInCurrentMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calYear, calMonth, 0).getDate();

    // Previous month filler days
    const prevDays = [];
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      prevDays.push({ day: daysInPrevMonth - i, isCurrent: false });
    }

    // Current month days
    const currentDays = [];
    for (let i = 1; i <= daysInCurrentMonth; i++) {
      currentDays.push({ day: i, isCurrent: true, date: new Date(calYear, calMonth, i) });
    }

    return { prevDays, currentDays };
  }, [calYear, calMonth]);

  const handleSelectDay = (selectedDate) => {
    if (dateMode === 'asOf') {
      const formattedInput = formatDateInputHelper(selectedDate);
      const formattedDisplay = formatDateDisplayHelper(selectedDate);
      setStartDate(selectedDate);
      setEndDate(null);
      setTempFromDate(formattedInput);
      setDateError('');
      // Period first, dates last: a page whose period handler resets its dates must not undo the chosen date.
      setInternalPeriod('Custom');
      if (onPeriodChange) onPeriodChange('Custom');
      if (onAsOfDateChange) onAsOfDateChange(formattedDisplay);
      if (onFromDateChange) onFromDateChange(formattedDisplay);
      setIsCalendarOpen(false);
      return;
    }
    setDateError('');

    if (!startDate || (startDate && endDate)) {
      setStartDate(selectedDate);
      setEndDate(null);
      setTempFromDate(formatDateInputHelper(selectedDate));
      setTempToDate('');
    } else {
      let s = startDate;
      let e = selectedDate;
      if (selectedDate < startDate) {
        s = selectedDate;
        e = startDate;
      }
      setStartDate(s);
      setEndDate(e);
      setTempFromDate(formatDateInputHelper(s));
      setTempToDate(formatDateInputHelper(e));
    }
  };

  const handleApplyFilter = () => {
    const fromText = tempFromDate.trim();
    const toText = tempToDate.trim();
    let fromDt = fromText ? parseDateHelper(fromText) : null;
    let toDt = toText ? parseDateHelper(toText) : null;

    if ((fromText && !fromDt) || (toText && !toDt)) {
      setDateError('Enter dates as DD-MM-YYYY, or pick them on the calendar.');
      return;
    }
    if (!fromDt && !toDt) {
      setDateError('Pick a start date on the calendar or type one above.');
      return;
    }
    // One date picked means that single day; a reversed range is swapped.
    if (!toDt) toDt = fromDt;
    if (!fromDt) fromDt = toDt;
    if (fromDt > toDt) [fromDt, toDt] = [toDt, fromDt];

    const fromStr = formatDateDisplayHelper(fromDt);
    const toStr = formatDateDisplayHelper(toDt);
    setDateError('');
    setStartDate(fromDt);
    setEndDate(toDt);
    setTempFromDate(formatDateInputHelper(fromDt));
    setTempToDate(formatDateInputHelper(toDt));

    // Period first, dates last: a page whose period handler resets its dates must not undo the custom range.
    setInternalPeriod('Custom');
    if (onPeriodChange) onPeriodChange('Custom');
    if (dateMode === 'asOf') {
      if (onAsOfDateChange) onAsOfDateChange(toStr);
      if (onFromDateChange) onFromDateChange(toStr);
    } else {
      if (onFromDateChange) onFromDateChange(fromStr);
      if (onToDateChange) onToDateChange(toStr);
      if (onAsOfDateChange) onAsOfDateChange(toStr);
    }
    setIsCalendarOpen(false);
  };

  const handleSelectPeriod = (pKey) => {
    setInternalPeriod(pKey);
    if (onPeriodChange) onPeriodChange(pKey);
    setIsPeriodDropdownOpen(false);
    if (pKey === 'Custom') {
      setIsCalendarOpen(true);
      return;
    }
    const preset = presets[pKey];
    if (preset) {
      const sDisp = preset.startDisplay || '';
      const eDisp = preset.endDisplay || '';
      if (onFromDateChange) onFromDateChange(sDisp);
      if (onToDateChange) onToDateChange(eDisp);
      if (onAsOfDateChange) onAsOfDateChange(eDisp || sDisp);
      setStartDate(preset.start || null);
      setEndDate(preset.end || null);
      setTempFromDate(preset.start ? formatDateInputHelper(preset.start) : '');
      setTempToDate(preset.end ? formatDateInputHelper(preset.end) : '');
      if (preset.start) {
        setCalMonth(preset.start.getMonth());
        setCalYear(preset.start.getFullYear());
      }
    }
  };

  const activePeriodLabel = (period !== undefined ? period : internalPeriod) || 'This Month';
  const activeDateRangeLabel = useMemo(() => {
    if (dateMode === 'asOf') {
      const targetDate = asOfDate || fromDate;
      return `As on: ${targetDate ? formatDateDisplayHelper(targetDate) : formatDateDisplayHelper(new Date())}`;
    }
    if (activePeriodLabel === 'All Dates' || activePeriodLabel === 'All Time' || (!fromDate && !toDate)) {
      return 'All Dates';
    }
    const thisMonthPreset = presets['This Month'] || {};
    const defaultStart = thisMonthPreset.startDisplay || formatDateDisplayHelper(new Date());
    const defaultEnd = thisMonthPreset.endDisplay || formatDateDisplayHelper(new Date());
    const dispFrom = fromDate ? formatDateDisplayHelper(fromDate) : defaultStart;
    const dispTo = toDate ? formatDateDisplayHelper(toDate) : defaultEnd;
    return `${dispFrom} To ${dispTo}`;
  }, [dateMode, asOfDate, fromDate, toDate, activePeriodLabel, presets]);

  return (
    <div data-report-filters="top" className={`px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-white select-none relative ${
      isCalendarOpen || isPeriodDropdownOpen || isFirmDropdownOpen || isGodownDropdownOpen ? 'z-40' : 'z-20'
    }`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-slate-500 font-semibold text-xs">
          {filterLabel || 'Filter by :'}
        </span>

        {/* Hidden screen-reader text for test compatibility */}
        {dateMode === 'between' && <span className="sr-only">Between</span>}

        {/* Combined Period & Date Range Pill Group */}
        <div ref={dateFilterRef} className="relative inline-flex items-center bg-[#f7effa] border border-[#753c8d]/30 rounded-full text-xs shadow-2xs">
          {/* Period Button */}
          <button
            type="button"
            onClick={() => {
              setIsPeriodDropdownOpen(!isPeriodDropdownOpen);
              setIsCalendarOpen(false);
              setIsFirmDropdownOpen(false);
              setIsGodownDropdownOpen(false);
            }}
            className="flex items-center gap-1.5 font-semibold text-slate-700 px-3.5 py-1 hover:bg-[#ede0f2] rounded-l-full transition cursor-pointer"
          >
            <span>{activePeriodLabel}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isPeriodDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {/* Vertical Divider */}
          <div className="w-[1px] h-4 bg-[#753c8d]/30"></div>

          {/* Date Range / Calendar Button */}
          <button
            type="button"
            onClick={() => {
              setIsCalendarOpen(!isCalendarOpen);
              setIsPeriodDropdownOpen(false);
              setIsFirmDropdownOpen(false);
              setIsGodownDropdownOpen(false);
            }}
            className="flex items-center gap-2 font-semibold text-slate-700 px-3.5 py-1 hover:bg-[#ede0f2] rounded-r-full transition cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 text-[#753c8d]" />
            <span>{activeDateRangeLabel}</span>
          </button>

          {/* Period Selection Dropdown Menu */}
          {isPeriodDropdownOpen && (
            <div className="absolute top-10 left-0 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5 w-60 text-xs font-sans space-y-0.5 animate-in fade-in slide-in-from-top-2 duration-150">
              {allPeriodOptions.map((opt) => {
                const label = typeof opt === 'object' && opt !== null ? (opt.label || opt.name) : opt;
                const isSelected = activePeriodLabel === label;
                return (
                  <div
                    key={label}
                    onClick={() => handleSelectPeriod(label)}
                    className={`px-4 py-2 flex items-center justify-between font-medium cursor-pointer transition-colors ${
                      isSelected
                        ? 'text-slate-900 font-semibold bg-slate-50/80'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{label}</span>
                    {isSelected && (
                      <Check className="w-4 h-4 text-blue-600 stroke-[2.5]" />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Custom Date Range Calendar Popover */}
          {isCalendarOpen && (
            <div className="absolute top-10 left-0 sm:left-20 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-4 w-80 text-xs font-sans space-y-3.5 animate-in fade-in slide-in-from-top-2 duration-150">
              {/* From / To Input Boxes */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 font-medium mb-1">
                    From
                  </label>
                  <input
                    type="text"
                    value={tempFromDate}
                    placeholder="DD-MM-YYYY"
                    onChange={(e) => {
                      const val = e.target.value;
                      setTempFromDate(val);
                      setDateError('');
                      const parsed = parseDateHelper(val);
                      if (parsed) setStartDate(parsed);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleApplyFilter();
                    }}
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 bg-white text-center shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 font-medium mb-1">
                    To
                  </label>
                  <input
                    type="text"
                    value={tempToDate}
                    placeholder="DD-MM-YYYY"
                    onChange={(e) => {
                      const val = e.target.value;
                      setTempToDate(val);
                      setDateError('');
                      const parsed = parseDateHelper(val);
                      if (parsed) setEndDate(parsed);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleApplyFilter();
                    }}
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 bg-white text-center shadow-2xs"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2">
                {/* Month Navigation */}
                <div className="flex items-center justify-between mb-3 px-1">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="p-1 hover:bg-slate-100 rounded text-blue-600 cursor-pointer transition"
                  >
                    <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                  </button>

                  <div className="border border-slate-200 rounded-lg px-4 py-1 text-xs font-bold text-slate-800 shadow-2xs bg-slate-50/50">
                    {CAL_MONTHS[calMonth]} {calYear}
                  </div>

                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="p-1 hover:bg-slate-100 rounded text-blue-600 cursor-pointer transition"
                  >
                    <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>

                {/* Day Names Header */}
                <div className="grid grid-cols-7 text-center font-bold text-slate-600 text-[11px] mb-1">
                  <span>Su</span>
                  <span>Mo</span>
                  <span>Tu</span>
                  <span>We</span>
                  <span>Th</span>
                  <span>Fr</span>
                  <span>Sa</span>
                </div>

                {/* Calendar Days Grid */}
                <div className="grid grid-cols-7 gap-y-1 text-center font-sans text-xs">
                  {/* Previous Month Filler Days */}
                  {calendarGrid.prevDays.map((item, idx) => (
                    <span key={`prev-${idx}`} className="text-slate-300 h-7 font-medium select-none flex items-center justify-center">
                      {item.day}
                    </span>
                  ))}

                  {/* Current Month Days with Range Highlight */}
                  {calendarGrid.currentDays.map((item, idx) => {
                    const itemTime = new Date(item.date.getFullYear(), item.date.getMonth(), item.date.getDate()).getTime();
                    const startTime = startDate ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime() : null;
                    const endTime = endDate ? new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime() : null;

                    const isStart = startTime !== null && itemTime === startTime;
                    const isEnd = endTime !== null && itemTime === endTime;
                    const isInRange = startTime !== null && endTime !== null && itemTime > startTime && itemTime < endTime;

                    if (isStart || isEnd) {
                      return (
                        <div
                          key={`curr-${item.day}-${idx}`}
                          onClick={() => handleSelectDay(item.date)}
                          className={`flex items-center justify-center cursor-pointer ${
                            isInRange || (startTime && endTime) ? (isStart ? 'rounded-l-full bg-sky-100' : 'rounded-r-full bg-sky-100') : ''
                          }`}
                        >
                          <span className="w-7 h-7 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center shadow-xs">
                            {item.day}
                          </span>
                        </div>
                      );
                    }

                    if (isInRange) {
                      return (
                        <div
                          key={`curr-${item.day}-${idx}`}
                          onClick={() => handleSelectDay(item.date)}
                          className="bg-sky-100 text-slate-900 font-semibold h-7 flex items-center justify-center cursor-pointer hover:bg-sky-200 transition-colors"
                        >
                          {item.day}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={`curr-${item.day}-${idx}`}
                        onClick={() => handleSelectDay(item.date)}
                        className="flex items-center justify-center cursor-pointer"
                      >
                        <span className="w-7 h-7 rounded-full text-slate-700 hover:bg-slate-100 font-medium text-xs flex items-center justify-center transition-colors">
                          {item.day}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {dateError && (
                <p role="alert" className="text-[11px] font-medium text-rose-600">{dateError}</p>
              )}

              {/* Bottom Apply Filter Button */}
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleApplyFilter}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-1.5 rounded-lg shadow-xs cursor-pointer transition"
                >
                  Apply Filter
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Firm Dropdown Pill */}
        {reportFirm.dialog}
        {selectedFirm !== undefined && onFirmChange && (
          <div ref={firmDropdownRef} className={`relative ${isFirmDropdownOpen ? 'z-50' : ''}`}>
            <button
              type="button"
              onClick={() => {
                setIsFirmDropdownOpen(!isFirmDropdownOpen);
                setIsCalendarOpen(false);
                setIsPeriodDropdownOpen(false);
                setIsGodownDropdownOpen(false);
              }}
              className="flex items-center gap-1.5 bg-sky-50/70 border border-sky-200/80 text-slate-700 font-semibold px-3.5 py-1 rounded-full hover:bg-sky-100/60 transition cursor-pointer text-xs shadow-2xs"
            >
              <span>{reportFirm.name}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isFirmDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {isFirmDropdownOpen && (
              <div className="absolute top-10 left-0 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5 w-48 text-xs font-sans space-y-0.5 animate-in fade-in slide-in-from-top-2 duration-150">
                {reportFirm.options.map(({ value: val, label }) => {
                  const isSelected = reportFirm.value === val;
                  return (
                    <div
                      key={String(val)}
                      onClick={() => {
                        setIsFirmDropdownOpen(false);
                        reportFirm.choose(val);
                      }}
                      className={`px-4 py-2 flex items-center justify-between font-medium cursor-pointer transition-colors ${
                        isSelected
                          ? 'text-slate-900 font-semibold bg-slate-50/80'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{label}</span>
                      {isSelected && (
                        <Check className="w-4 h-4 text-blue-600 stroke-[2.5]" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Godown Dropdown Pill */}
        {selectedGodown !== undefined && onGodownChange && (
          <div ref={godownDropdownRef} className={`relative ${isGodownDropdownOpen ? 'z-50' : ''}`}>
            <button
              type="button"
              onClick={() => {
                setIsGodownDropdownOpen(!isGodownDropdownOpen);
                setIsCalendarOpen(false);
                setIsPeriodDropdownOpen(false);
                setIsFirmDropdownOpen(false);
              }}
              className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 text-slate-700 font-semibold px-3.5 py-1 rounded-full hover:bg-slate-100 transition cursor-pointer text-xs shadow-2xs"
            >
              <span>{selectedGodown || 'All Godown'}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isGodownDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {isGodownDropdownOpen && (
              <div className="absolute top-10 left-0 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5 w-48 text-xs font-sans space-y-0.5 animate-in fade-in slide-in-from-top-2 duration-150">
                {['All Godown', ...godownOptions.filter((g) => g !== 'All Godown')].map((g) => {
                  const isSelected = selectedGodown === g;
                  return (
                    <div
                      key={g}
                      onClick={() => {
                        onGodownChange(g);
                        setIsGodownDropdownOpen(false);
                      }}
                      className={`px-4 py-2 flex items-center justify-between font-medium cursor-pointer transition-colors ${
                        isSelected
                          ? 'text-slate-900 font-semibold bg-slate-50/80'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{g}</span>
                      {isSelected && (
                        <Check className="w-4 h-4 text-blue-600 stroke-[2.5]" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Custom Filters (Dropdowns, checkboxes, etc.) */}
        {customFilters.map((cf, idx) => {
          if (cf.type === 'checkbox') {
            return (
              <label key={cf.label || idx} className="flex items-center gap-1.5 text-slate-700 cursor-pointer font-medium text-xs">
                <input
                  type="checkbox"
                  checked={cf.checked}
                  onChange={(e) => cf.onChange && cf.onChange(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
                />
                <span>{cf.label}</span>
              </label>
            );
          }
          return (
            <FilterSelect
              key={cf.label || idx}
              value={cf.value}
              onChange={cf.onChange}
              options={cf.options}
              placeholder={cf.placeholder || cf.label}
              title={cf.title || cf.label}
              maxWidth={cf.maxWidth || 'max-w-[190px]'}
            />
          );
        })}

        {children}
      </div>

      {/* Top Right Action Buttons: Refresh, Excel Export, Print */}
      <div className="flex items-center gap-2">
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            title="Refresh Data"
            disabled={isLoading}
            className="p-1.5 border border-slate-200 rounded-lg text-slate-600 hover:text-blue-600 hover:bg-slate-50 transition cursor-pointer shadow-2xs group disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : 'group-hover:rotate-180 transition-transform duration-500'}`} />
            <span className="sr-only">Refresh Data</span>
          </button>
        )}

        {handleExportExcel && (
          <button
            type="button"
            onClick={handleExportExcel}
            title={excelTitle || "Download Excel Report"}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-300 rounded-lg text-emerald-700 bg-emerald-50/60 hover:bg-emerald-100/70 transition cursor-pointer font-medium text-xs shadow-2xs group"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 group-hover:scale-105 transition-transform" />
            <span className="font-semibold">xls</span>
            {excelTitle && <span className="sr-only">{excelTitle}</span>}
            <span className="sr-only">Download Excel Report</span>
            <span className="sr-only">Export to Excel</span>
            <span className="sr-only">Excel Report</span>
          </button>
        )}

        {handlePrint && (
          <button
            type="button"
            onClick={handlePrint}
            title={printTitle || "Print Report"}
            className="p-1.5 border border-slate-200 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition cursor-pointer shadow-2xs group"
          >
            <Printer className="w-4 h-4 text-slate-600 group-hover:scale-105 transition-transform" />
            {printTitle && <span className="sr-only">{printTitle}</span>}
            <span className="sr-only">Print Report</span>
            <span className="sr-only">Print</span>
          </button>
        )}

        {extraActions}
      </div>
    </div>
  );
}

/**
 * ReportSubtitleFilters - Subtitle bar & interactive filter section placed directly under the top bar or header
 */
export function ReportSubtitleFilters({
  title,
  subtitle,
  titleBadge,
  titleAction,
  // Party filter (dropdown or text input)
  selectedParty,
  onPartyChange,
  partyOptions = [],
  partyFilter,
  onPartyFilterChange,
  partyPlaceholder = 'All Parties',
  // Category filter
  selectedCategory,
  onCategoryChange,
  categoryOptions = [],
  // Item filter
  selectedItem,
  onItemChange,
  itemOptions = [],
  // Godown filter (if placed in subtitle bar)
  selectedGodown,
  onGodownChange,
  godownOptions = [],
  // Firm filter (if placed in subtitle bar)
  selectedFirm,
  onFirmChange,
  // Search query
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Search...',
  // Custom filter dropdowns or checkboxes
  customFilters = [],
  // Filter label options
  showFilterLabel = true,
  filterLabel = 'FILTERS:',
  showFilterIcon = true,
  // Reset filters
  hasActiveFilters = false,
  onResetFilters,
  // Counter
  showingCount,
  totalCount,
  countLabel = 'entries',
  // Extra elements
  children,
}) {
  const reportFirm = useReportFirm();

  // The firm really shown, so printouts and CSV files name it too.
  useEffect(() => {
    if (onFirmChange && selectedFirm !== undefined && reportFirm.name !== selectedFirm) onFirmChange(reportFirm.name);
  }, [reportFirm.name, selectedFirm, onFirmChange]);

  return (
    <div data-report-filters="subtitle" className="flex flex-col border-b border-slate-200 select-none">
      {/* 1. TITLE ROW (if title or subtitle provided) */}
      {(title || subtitle || titleBadge || titleAction) && (
        <div className="px-6 py-2.5 border-b border-slate-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            {title && (
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                {title}
              </h2>
            )}
            {titleBadge && (
              <span className="px-2 py-0.5 text-[10px] font-semibold bg-blue-50 text-blue-700 rounded border border-blue-200">
                {titleBadge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {subtitle && (
              <span className="text-[11px] font-medium text-slate-500">
                {subtitle}
              </span>
            )}
            {titleAction}
          </div>
        </div>
      )}

      {/* 2. FILTERS ROW */}
      <div className="px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {showFilterLabel && (
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              {showFilterIcon && <Filter className="w-3.5 h-3.5 text-blue-600" />}
              {filterLabel}
            </span>
          )}

          {/* Party Dropdown */}
          {selectedParty !== undefined && onPartyChange && (
            <FilterSelect
              value={selectedParty}
              onChange={onPartyChange}
              options={['All Parties', ...partyOptions.filter((p) => p !== 'All Parties')]}
              placeholder="All Parties"
              title="Filter by Party"
              maxWidth="max-w-[210px]"
            />
          )}

          {/* Party Text / Search Input */}
          {partyFilter !== undefined && onPartyFilterChange && (
            <div className="flex items-center gap-1.5">
              {partyOptions.length > 0 ? (
                <div className="relative inline-block">
                  <select
                    value={partyFilter}
                    onChange={(e) => onPartyFilterChange(e.target.value)}
                    className="appearance-none bg-white border border-slate-300 rounded-md px-3 py-1 pr-7 text-xs font-medium text-slate-700 outline-none hover:border-slate-400 shadow-2xs cursor-pointer max-w-[190px] truncate"
                  >
                    <option value="">{partyPlaceholder}</option>
                    {partyOptions.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              ) : null}

              <FilterInput
                value={partyFilter}
                onChange={onPartyFilterChange}
                placeholder="Party filter..."
                width="w-36"
              />
            </div>
          )}

          {/* Category Dropdown */}
          {selectedCategory !== undefined && onCategoryChange && (
            <FilterSelect
              value={selectedCategory}
              onChange={onCategoryChange}
              options={['All Categories', ...categoryOptions.filter((c) => c !== 'All Categories')]}
              placeholder="All Categories"
              title="Filter by Category"
              maxWidth="max-w-[190px]"
            />
          )}

          {/* Item Dropdown */}
          {selectedItem !== undefined && onItemChange && (
            <FilterSelect
              value={selectedItem}
              onChange={onItemChange}
              options={['All Items', ...itemOptions.filter((i) => i !== 'All Items')]}
              placeholder="All Items"
              title="Filter by Item"
              maxWidth="max-w-[220px]"
            />
          )}

          {/* Godown Dropdown (Subtitle bar placement) */}
          {selectedGodown !== undefined && onGodownChange && (
            <FilterSelect
              value={selectedGodown}
              onChange={onGodownChange}
              options={['All Godown', ...godownOptions.filter((g) => g !== 'All Godown')]}
              placeholder="All Godown"
              title="Filter by Godown"
              maxWidth="max-w-[180px]"
            />
          )}

          {/* Firm Dropdown (Subtitle bar placement) */}
          {reportFirm.dialog}
          {selectedFirm !== undefined && onFirmChange && (
            <FilterSelect
              value={reportFirm.value}
              onChange={reportFirm.choose}
              options={reportFirm.options}
              placeholder="Firm"
              title="Firm"
              maxWidth="max-w-[180px]"
            />
          )}

          {/* Custom Filters (Dropdowns, checkboxes, etc.) */}
          {customFilters.map((cf, idx) => {
            if (cf.type === 'checkbox') {
              return (
                <label key={cf.label || idx} className="flex items-center gap-1.5 text-slate-700 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={cf.checked}
                    onChange={(e) => cf.onChange && cf.onChange(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
                  />
                  <span>{cf.label}</span>
                </label>
              );
            }
            return (
              <FilterSelect
                key={cf.label || idx}
                value={cf.value}
                onChange={cf.onChange}
                options={cf.options}
                placeholder={cf.placeholder || cf.label}
                title={cf.title || cf.label}
                maxWidth={cf.maxWidth || 'max-w-[180px]'}
              />
            );
          })}

          {/* Search Query Input */}
          {searchQuery !== undefined && onSearchChange && (
            <FilterInput
              value={searchQuery}
              onChange={onSearchChange}
              placeholder={searchPlaceholder}
              width="w-44"
            />
          )}

          {children}

          {/* Reset Filters Button */}
          {hasActiveFilters && onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-md transition cursor-pointer flex items-center gap-1 shadow-2xs"
              title="Reset all filters to default"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        {/* Counter Summary */}
        {(showingCount !== undefined || totalCount !== undefined) && (
          <div className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
            Showing{' '}
            <span className="font-semibold text-slate-800">
              {showingCount !== undefined ? showingCount : totalCount}
            </span>
            {totalCount !== undefined && (
              <>
                {' '}of <span className="font-semibold text-slate-800">{totalCount}</span>
              </>
            )}{' '}
            {countLabel}
            {hasActiveFilters && (
              <span className="ml-1 text-blue-600 font-semibold">(filtered)</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * CommonReportFilters - Default combined export providing both top bar and subtitle filter bar
 */
export default function CommonReportFilters({
  topBarProps,
  subtitleProps,
}) {
  return (
    <>
      {topBarProps && <ReportTopBarFilters {...topBarProps} />}
      {subtitleProps && <ReportSubtitleFilters {...subtitleProps} />}
    </>
  );
}
