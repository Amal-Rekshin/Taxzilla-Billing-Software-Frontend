import { ChevronDown, ChevronUp, Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  formatToDisplayTime,
  formatToTimeInput
} from '../../utils/dateUtils';

export default function AppTimePicker({
  value,
  onChange,
  outputFormat = '12h', // '12h' -> '06:41 PM', '24h' -> '18:41'
  align = 'right',
  className = '',
  placeholder = 'Select Time',
  disabled = false,
  showIcon = true,
  iconClassName = 'text-slate-400',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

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

  // Parse time into 12-hour parts: hour (1-12), minute (0-59), ampm ('AM'/'PM')
  const parseTimeParts = (val) => {
    if (!val) {
      const now = new Date();
      let h = now.getHours();
      const m = now.getMinutes();
      const ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      return { hour: h, minute: m, ampm };
    }
    const str = String(val).trim();
    const match = str.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
    if (match) {
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      let ampm = match[3] ? match[3].toUpperCase() : null;
      if (!ampm) {
        ampm = h >= 12 ? 'PM' : 'AM';
        h = h % 12 || 12;
      } else {
        if (h === 0) h = 12;
        else if (h > 12) h = h - 12;
      }
      return { hour: h, minute: m, ampm };
    }
    return { hour: 12, minute: 0, ampm: 'PM' };
  };

  const { hour, minute, ampm } = parseTimeParts(value);

  // Format output string according to requested outputFormat
  const formatOutput = (h, m, period) => {
    if (outputFormat === '24h') {
      let h24 = h;
      if (period === 'PM' && h < 12) h24 += 12;
      if (period === 'AM' && h === 12) h24 = 0;
      return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
  };

  const emitChange = (h, m, period) => {
    if (onChange) {
      onChange(formatOutput(h, m, period));
    }
  };

  const handleHourUp = () => {
    const nextHour = hour === 12 ? 1 : hour + 1;
    emitChange(nextHour, minute, ampm);
  };

  const handleHourDown = () => {
    const nextHour = hour === 1 ? 12 : hour - 1;
    emitChange(nextHour, minute, ampm);
  };

  const handleMinuteUp = () => {
    const nextMin = (minute + 1) % 60;
    emitChange(hour, nextMin, ampm);
  };

  const handleMinuteDown = () => {
    const nextMin = (minute - 1 + 60) % 60;
    emitChange(hour, nextMin, ampm);
  };

  const handleToggleAmPm = () => {
    const nextPeriod = ampm === 'AM' ? 'PM' : 'AM';
    emitChange(hour, minute, nextPeriod);
  };

  const handleSetNow = () => {
    const now = new Date();
    let h = now.getHours();
    const m = now.getMinutes();
    const period = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    emitChange(h, m, period);
  };

  const handleSelectPreset = (presetStr) => {
    const parts = parseTimeParts(presetStr);
    emitChange(parts.hour, parts.minute, parts.ampm);
  };

  // Formatted trigger display text
  const displayVal = value ? (outputFormat === '24h' ? formatToTimeInput(value) : formatToDisplayTime(value)) : '';

  const PRESETS = ['09:00 AM', '12:00 PM', '03:00 PM', '06:00 PM'];

  return (
    <div className="relative inline-block" ref={containerRef}>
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
          {displayVal || <span className="text-slate-400 font-normal">{placeholder}</span>}
        </span>
        {showIcon && <Clock className={`w-3.5 h-3.5 shrink-0 ${iconClassName}`} />}
      </div>

      {/* In-DOM Popover Time Picker (Anchored safely inside viewport, never spilling outside) */}
      {isOpen && (
        <div
          className={`absolute top-full mt-1.5 z-50 bg-white border border-slate-200 rounded-xl shadow-2xl p-3 w-60 select-none animate-in fade-in zoom-in-95 duration-100 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{ maxWidth: 'min(90vw, 250px)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-800">Select Time</span>
            <button
              type="button"
              onClick={handleSetNow}
              className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded transition cursor-pointer"
            >
              Current Time
            </button>
          </div>

          {/* Time Spinners Controls */}
          <div className="flex items-center justify-center gap-2 py-2">
            {/* Hours Column */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={handleHourUp}
                className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800 transition"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <div className="w-11 h-9 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center text-sm font-bold text-slate-800 my-0.5">
                {String(hour).padStart(2, '0')}
              </div>
              <button
                type="button"
                onClick={handleHourDown}
                className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800 transition"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <span className="text-[10px] text-slate-400 font-medium mt-0.5">Hours</span>
            </div>

            <span className="text-lg font-bold text-slate-400 mb-4">:</span>

            {/* Minutes Column */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={handleMinuteUp}
                className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800 transition"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <div className="w-11 h-9 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center text-sm font-bold text-slate-800 my-0.5">
                {String(minute).padStart(2, '0')}
              </div>
              <button
                type="button"
                onClick={handleMinuteDown}
                className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800 transition"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <span className="text-[10px] text-slate-400 font-medium mt-0.5">Mins</span>
            </div>

            {/* AM / PM Toggle */}
            <div className="flex flex-col items-center ml-1">
              <button
                type="button"
                onClick={() => emitChange(hour, minute, 'AM')}
                className={`w-9 py-1 text-xs font-bold rounded-t-md transition ${
                  ampm === 'AM'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                AM
              </button>
              <button
                type="button"
                onClick={() => emitChange(hour, minute, 'PM')}
                className={`w-9 py-1 text-xs font-bold rounded-b-md transition ${
                  ampm === 'PM'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                PM
              </button>
              <span className="text-[10px] text-slate-400 font-medium mt-0.5">Period</span>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="grid grid-cols-2 gap-1.5 pt-2 mt-2 border-t border-slate-100">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handleSelectPreset(p)}
                className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded transition text-center cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>

          {/* Footer Done Button */}
          <div className="pt-2 mt-2 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3 py-1 rounded-md transition cursor-pointer shadow-xs"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
