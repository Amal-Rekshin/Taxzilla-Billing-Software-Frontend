import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import useClickOutside from '../../hooks/useClickOutside';
import { getLiveDatePresets, parseDate } from '../../utils/dateUtils';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const formatDateInput = (d) => {
  if (!d) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

const formatDateDisplay = (d) => {
  if (!d) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

/**
 * Shared purple-pill period & date-range filter matching the updated Sales module design system.
 */
export default function DatePeriodFilter({
  filterPeriod,
  setFilterPeriod,
  dateRange,
  setDateRange,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  allPeriodLabel = 'All Dates',
  onOpenChange,
}) {
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [fromDateStr, setFromDateStr] = useState(() => formatDateInput(startDate));
  const [toDateStr, setToDateStr] = useState(() => formatDateInput(endDate));
  const [calMonth, setCalMonth] = useState(() => (startDate || new Date()).getMonth());
  const [calYear, setCalYear] = useState(() => (startDate || new Date()).getFullYear());

  const updateOpen = (nextPeriod, nextCal) => {
    setIsPeriodOpen(nextPeriod);
    setIsCalendarOpen(nextCal);
    onOpenChange?.(nextPeriod || nextCal);
  };

  const containerRef = useClickOutside(() => updateOpen(false, false));

  const periodOptions = useMemo(() => {
    const p = getLiveDatePresets();
    return [
      { label: 'This Month', ...p['This Month'] },
      { label: 'Last Month', ...p['Last Month'] },
      { label: 'This Quarter', ...p['This Quarter'] },
      { label: 'This Financial Year', ...p['This Financial Year'] },
      { label: 'Previous Financial Year', ...p['Previous Financial Year'] },
      { label: 'This Year', ...p['This Year'] },
      { label: allPeriodLabel, start: null, end: null, range: 'All Dates' },
      { label: 'Custom', start: startDate, end: endDate, range: dateRange },
    ];
  }, [allPeriodLabel, startDate, endDate, dateRange]);

  const calendarGrid = useMemo(() => {
    const firstDayIndex = new Date(calYear, calMonth, 1).getDay();
    const daysInCurrentMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calYear, calMonth, 0).getDate();
    const prevDays = [];
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      prevDays.push({ day: daysInPrevMonth - i });
    }
    const currentDays = [];
    for (let i = 1; i <= daysInCurrentMonth; i++) {
      currentDays.push({ day: i, date: new Date(calYear, calMonth, i) });
    }
    return { prevDays, currentDays };
  }, [calYear, calMonth]);

  const handleSelectDay = (selectedDate) => {
    if (!startDate || (startDate && endDate)) {
      setStartDate(selectedDate);
      setEndDate(null);
      setFromDateStr(formatDateInput(selectedDate));
      setToDateStr('');
      setDateRange(`${formatDateDisplay(selectedDate)} To ...`);
      setFilterPeriod('Custom');
    } else {
      let s = startDate;
      let e = selectedDate;
      if (selectedDate < startDate) {
        s = selectedDate;
        e = startDate;
      }
      setStartDate(s);
      setEndDate(e);
      setFromDateStr(formatDateInput(s));
      setToDateStr(formatDateInput(e));
      setDateRange(`${formatDateDisplay(s)} To ${formatDateDisplay(e)}`);
      setFilterPeriod('Custom');
      updateOpen(false, false);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center bg-[#f7effa] border border-[#753c8d]/30 rounded-full ${isCalendarOpen || isPeriodOpen ? 'z-50' : ''}`}
    >
      <button
        type="button"
        onClick={() => updateOpen(!isPeriodOpen, false)}
        className="flex items-center gap-1.5 font-semibold text-slate-700 px-3.5 py-1 hover:bg-[#ede0f2] rounded-l-full transition cursor-pointer"
      >
        <span>{filterPeriod}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isPeriodOpen ? 'rotate-180' : ''}`} />
      </button>

      <div className="w-[1px] h-4 bg-[#753c8d]/30" />

      <button
        type="button"
        onClick={() => updateOpen(false, !isCalendarOpen)}
        className="flex items-center gap-2 font-semibold text-slate-700 px-3.5 py-1 hover:bg-[#ede0f2] rounded-r-full transition cursor-pointer"
      >
        <Calendar className="w-3.5 h-3.5 text-[#753c8d]" />
        <span>{dateRange}</span>
      </button>

      {isPeriodOpen && (
        <div className="absolute top-10 left-0 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5 w-60 text-xs font-sans space-y-0.5 animate-in fade-in slide-in-from-top-2 duration-150">
          {periodOptions.map((opt) => {
            const isSelected = filterPeriod === opt.label;
            return (
              <div
                key={opt.label}
                onClick={() => {
                  setFilterPeriod(opt.label);
                  setDateRange(opt.range);
                  setStartDate(opt.start);
                  setEndDate(opt.end);
                  setFromDateStr(opt.start ? formatDateInput(opt.start) : '');
                  setToDateStr(opt.end ? formatDateInput(opt.end) : '');
                  if (opt.label === 'Custom') {
                    updateOpen(false, true);
                  } else {
                    updateOpen(false, false);
                  }
                }}
                className={`px-4 py-2 flex items-center justify-between font-medium cursor-pointer transition-colors ${
                  isSelected ? 'text-[#753c8d] font-semibold bg-purple-50/80' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{opt.label}</span>
                {isSelected && <Check className="w-4 h-4 text-[#753c8d] stroke-[2.5]" />}
              </div>
            );
          })}
        </div>
      )}

      {isCalendarOpen && (
        <div className="absolute top-10 left-0 sm:left-24 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-4 w-80 text-xs font-sans space-y-4 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 font-medium mb-1">From</label>
              <input
                type="text"
                value={fromDateStr}
                placeholder="DD-MM-YYYY"
                onChange={(e) => {
                  const val = e.target.value;
                  setFromDateStr(val);
                  setDateRange(`${val.replace(/-/g, '/')} To ${toDateStr.replace(/-/g, '/')}`);
                  setFilterPeriod('Custom');
                  const parsed = parseDate(val);
                  if (parsed) setStartDate(parsed);
                }}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 font-medium mb-1">To</label>
              <input
                type="text"
                value={toDateStr}
                placeholder="DD-MM-YYYY"
                onChange={(e) => {
                  const val = e.target.value;
                  setToDateStr(val);
                  setDateRange(`${fromDateStr.replace(/-/g, '/')} To ${val.replace(/-/g, '/')}`);
                  setFilterPeriod('Custom');
                  const parsed = parseDate(val);
                  if (parsed) setEndDate(parsed);
                }}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-2">
            <div className="flex items-center justify-between mb-3 px-1">
              <button
                type="button"
                onClick={() => {
                  if (calMonth === 0) {
                    setCalMonth(11);
                    setCalYear((y) => y - 1);
                  } else {
                    setCalMonth((m) => m - 1);
                  }
                }}
                className="p-1 hover:bg-purple-50 rounded text-[#753c8d] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
              </button>
              <div className="border border-slate-200 rounded-lg px-4 py-1 text-xs font-bold text-slate-800 shadow-2xs">
                {MONTHS[calMonth]} {calYear}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (calMonth === 11) {
                    setCalMonth(0);
                    setCalYear((y) => y + 1);
                  } else {
                    setCalMonth((m) => m + 1);
                  }
                }}
                className="p-1 hover:bg-purple-50 rounded text-[#753c8d] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <div className="grid grid-cols-7 text-center font-bold text-slate-600 text-[11px] mb-1">
              <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
            </div>

            <div className="grid grid-cols-7 gap-y-1 text-center font-sans text-xs">
              {calendarGrid.prevDays.map((item, idx) => (
                <span key={`prev-${item.day}-${idx}`} className="text-slate-300 py-1 font-medium select-none flex items-center justify-center">
                  {item.day}
                </span>
              ))}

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
                        isInRange || (startTime && endTime) ? (isStart ? 'rounded-l-full bg-purple-100' : 'rounded-r-full bg-purple-100') : ''
                      }`}
                    >
                      <span className="w-7 h-7 rounded-full bg-[#753c8d] text-white font-bold text-xs flex items-center justify-center shadow-xs">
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
                      className="bg-purple-100 text-slate-900 font-semibold h-7 flex items-center justify-center cursor-pointer hover:bg-purple-200 transition-colors"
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

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => updateOpen(false, false)}
              className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-4 py-1.5 rounded-lg shadow-xs cursor-pointer"
            >
              Apply Filter
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
