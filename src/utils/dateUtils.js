/**
 * dateUtils.js
 * Centralized date utility functions for live date calculations, parsing, formatting,
 * and filtering across the entire Taxzilla application.
 */

export function parseDate(raw) {
  if (!raw) return null;
  if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;

  const str = String(raw).trim();
  if (!str || str.toLowerCase() === 'all' || str.toLowerCase() === 'all time' || str.toLowerCase() === 'all dates') {
    return null;
  }

  if (/^\d{10,}$/.test(str)) {
    const d = new Date(Number(str));
    return isNaN(d.getTime()) ? null : d;
  }

  // Today / Yesterday keywords
  const lower = str.toLowerCase();
  if (lower === 'today') {
    return new Date();
  }
  if (lower === 'yesterday') {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d;
  }

  // Strip trailing times if present (e.g. '2026-10-27T10:00:00Z', '27/10/2026, 02:30 PM', '2026-10-27 15:30:00')
  let cleanStr = str;
  if (cleanStr.includes('T')) {
    cleanStr = cleanStr.split('T')[0].trim();
  }
  cleanStr = cleanStr.replace(/,\s*\d{1,2}:\d{2}.*/i, '').trim();
  cleanStr = cleanStr.replace(/\s+\d{1,2}:\d{2}(:\d{2})?(\s*(AM|PM|am|pm))?.*/i, '').trim();

  // YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  if (/^\d{4}[/.-]\d{1,2}[/.-]\d{1,2}$/.test(cleanStr)) {
    const parts = cleanStr.split(/[/.-]/);
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return new Date(year, month, day, 12, 0, 0);
  }

  // DD/MM/YYYY, MM/DD/YYYY, DD-MM-YYYY, DD.MM.YYYY
  if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}$/.test(cleanStr)) {
    const parts = cleanStr.split(/[/.-]/);
    let p1 = parseInt(parts[0], 10);
    let p2 = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);
    let day = p1;
    let month = p2 - 1;

    // If second number > 12 and first <= 12, it must be MM/DD/YYYY
    if (p2 > 12 && p1 <= 12) {
      day = p2;
      month = p1 - 1;
    }
    return new Date(year, month, day, 12, 0, 0);
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 12, 0, 0);
  }

  const parsedClean = new Date(cleanStr);
  if (!isNaN(parsedClean.getTime())) {
    return new Date(parsedClean.getFullYear(), parsedClean.getMonth(), parsedClean.getDate(), 12, 0, 0);
  }

  return null;
}

export function formatDateDisplay(d) {
  if (!d) return '';
  const dateObj = typeof d === 'string' ? parseDate(d) : d;
  if (!dateObj || isNaN(dateObj.getTime())) return String(d);
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function formatDateInput(d) {
  if (!d) return '';
  const dateObj = typeof d === 'string' ? parseDate(d) : d;
  if (!dateObj || isNaN(dateObj.getTime())) return '';
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatDateRange(start, end) {
  if (!start && !end) return 'All Dates';
  if (start && !end) return `From ${formatDateDisplay(start)}`;
  if (!start && end) return `Up to ${formatDateDisplay(end)}`;
  return `${formatDateDisplay(start)} To ${formatDateDisplay(end)}`;
}

export function isDateInRange(rawDate, start, end) {
  if (!start && !end) return true;
  if (start === 'All Time' || start === 'All Dates' || end === 'All Time' || end === 'All Dates') return true;

  const target = parseDate(rawDate);
  if (!target) return true;

  let startDate = parseDate(start);
  let endDate = parseDate(end);

  if (startDate && endDate && startDate > endDate) {
    const tmp = startDate;
    startDate = endDate;
    endDate = tmp;
  }

  if (startDate) {
    startDate.setHours(0, 0, 0, 0);
    if (target < startDate) return false;
  }

  if (endDate) {
    endDate.setHours(23, 59, 59, 999);
    if (target > endDate) return false;
  }

  return true;
}

export function getLiveDatePresets() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDate = now.getDate();

  const todayStart = new Date(currentYear, currentMonth, currentDate, 0, 0, 0);
  const todayEnd = new Date(currentYear, currentMonth, currentDate, 23, 59, 59);

  const yesterdayStart = new Date(currentYear, currentMonth, currentDate - 1, 0, 0, 0);
  const yesterdayEnd = new Date(currentYear, currentMonth, currentDate - 1, 23, 59, 59);

  const dayOfWeek = now.getDay() || 7;
  const weekStart = new Date(currentYear, currentMonth, currentDate - dayOfWeek + 1, 0, 0, 0);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  weekEnd.setHours(23, 59, 59);

  const last7DaysStart = new Date(currentYear, currentMonth, currentDate - 6, 0, 0, 0);

  const thisMonthStart = new Date(currentYear, currentMonth, 1, 0, 0, 0);
  const thisMonthEnd = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59);

  const lastMonthStart = new Date(currentYear, currentMonth - 1, 1, 0, 0, 0);
  const lastMonthEnd = new Date(currentYear, currentMonth, 0, 23, 59, 59);

  const last30DaysStart = new Date(currentYear, currentMonth, currentDate - 29, 0, 0, 0);

  const quarter = Math.floor(currentMonth / 3);
  const quarterStart = new Date(currentYear, quarter * 3, 1, 0, 0, 0);
  const quarterEnd = new Date(currentYear, (quarter + 1) * 3, 0, 23, 59, 59);

  const prevQuarterIndex = (quarter - 1 + 4) % 4;
  const prevQuarterYear = quarter === 0 ? currentYear - 1 : currentYear;
  const prevQuarterStart = new Date(prevQuarterYear, prevQuarterIndex * 3, 1, 0, 0, 0);
  const prevQuarterEnd = new Date(prevQuarterYear, (prevQuarterIndex + 1) * 3, 0, 23, 59, 59);

  // Financial Year (April 1 to March 31)
  const fyYear = currentMonth >= 3 ? currentYear : currentYear - 1;
  const fyStart = new Date(fyYear, 3, 1, 0, 0, 0);
  const fyEnd = new Date(fyYear + 1, 2, 31, 23, 59, 59);

  const prevFyStart = new Date(fyYear - 1, 3, 1, 0, 0, 0);
  const prevFyEnd = new Date(fyYear, 2, 31, 23, 59, 59);

  const thisYearStart = new Date(currentYear, 0, 1, 0, 0, 0);
  const thisYearEnd = new Date(currentYear, 11, 31, 23, 59, 59);

  const createPreset = (start, end) => ({
    start,
    end,
    startDisplay: start ? formatDateDisplay(start) : '',
    endDisplay: end ? formatDateDisplay(end) : '',
    startInput: start ? formatDateInput(start) : '',
    endInput: end ? formatDateInput(end) : '',
    range: formatDateRange(start, end),
  });

  return {
    'Today': createPreset(todayStart, todayEnd),
    'Yesterday': createPreset(yesterdayStart, yesterdayEnd),
    'This Week': createPreset(weekStart, weekEnd),
    'Last 7 Days': createPreset(last7DaysStart, todayEnd),
    'This Month': createPreset(thisMonthStart, thisMonthEnd),
    'Previous Month': createPreset(lastMonthStart, lastMonthEnd),
    'Last Month': createPreset(lastMonthStart, lastMonthEnd),
    'Last 30 Days': createPreset(last30DaysStart, todayEnd),
    'This Quarter': createPreset(quarterStart, quarterEnd),
    'Previous Quarter': createPreset(prevQuarterStart, prevQuarterEnd),
    'This Financial Year': createPreset(fyStart, fyEnd),
    'Previous Financial Year': createPreset(prevFyStart, prevFyEnd),
    'This Year': createPreset(thisYearStart, thisYearEnd),
    'All Dates': createPreset(null, null),
    'All Time': createPreset(null, null),
    // No 'Custom' entry on purpose: Custom is "keep the dates the user picked", not a range. Report period handlers
    // apply `presets[val]` when it exists, so an empty Custom preset wiped the custom range the moment it was applied.
  };
}

export function getCurrentLocalTimeString() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function getCurrentLocalDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatToTimeInput(timeStr) {
  if (!timeStr) return getCurrentLocalTimeString();
  if (/^\d{2}:\d{2}$/.test(timeStr)) return timeStr;
  if (/^\d{1}:\d{2}$/.test(timeStr)) return `0${timeStr}`;
  if (/^\d{2}:\d{2}:\d{2}$/.test(timeStr)) return timeStr.substring(0, 5);
  const match = String(timeStr).match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (match) {
    let h = parseInt(match[1], 10);
    const m = match[2];
    const ampm = match[3] ? match[3].toUpperCase() : null;
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${m}`;
  }
  return getCurrentLocalTimeString();
}

export function getCurrentLocalDisplayTimeString() {
  const now = new Date();
  let h = now.getHours();
  const m = String(now.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
}

export function formatToDisplayTime(raw) {
  if (!raw) return getCurrentLocalDisplayTimeString();
  if (raw instanceof Date) {
    let h = raw.getHours();
    const m = String(raw.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
  }
  const str = String(raw).trim();
  const match = str.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (match) {
    let h = parseInt(match[1], 10);
    const m = match[2];
    let ampm = match[3] ? match[3].toUpperCase() : null;
    if (!ampm) {
      ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
    } else {
      if (h === 0) h = 12;
      else if (h > 12) h = h - 12;
    }
    return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
  }
  return str;
}

export function formatMonthYear(raw) {
  if (!raw) return '';
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    const mm = String(raw.getMonth() + 1).padStart(2, '0');
    const yyyy = raw.getFullYear();
    return `${mm}/${yyyy}`;
  }
  const str = String(raw).trim();
  // YYYY-MM
  const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const yyyy = isoMatch[1];
    const mm = String(parseInt(isoMatch[2], 10)).padStart(2, '0');
    return `${mm}/${yyyy}`;
  }
  // MM/YYYY or MM-YYYY
  const mmyyyyMatch = str.match(/^(\d{1,2})[-/.](\d{4})$/);
  if (mmyyyyMatch) {
    const mm = String(parseInt(mmyyyyMatch[1], 10)).padStart(2, '0');
    const yyyy = mmyyyyMatch[2];
    return `${mm}/${yyyy}`;
  }
  // MM/YY -> 2-digit year to 20YY
  const mmyyMatch = str.match(/^(\d{1,2})[-/.](\d{2})$/);
  if (mmyyMatch) {
    const mm = String(parseInt(mmyyMatch[1], 10)).padStart(2, '0');
    const yy = parseInt(mmyyMatch[2], 10);
    const yyyy = yy >= 70 ? 1900 + yy : 2000 + yy;
    return `${mm}/${yyyy}`;
  }
  return str;
}

export function normalizeMonthYearInput(inputVal, prevVal = '') {
  if (!inputVal) return '';
  const str = String(inputVal).trim();
  if (!str) return '';

  // If user pasted ISO format "2026-05" or "2026-05-15"
  if (/^\d{4}[-/.]\d{1,2}/.test(str)) {
    return formatMonthYear(str);
  }

  // Handle backspace when prev ended with '/' and user deleted the '/'
  if (prevVal && prevVal.endsWith('/') && str === prevVal.slice(0, -1)) {
    return str.slice(0, -1);
  }

  // If input contains a slash, process month and year independently
  if (str.includes('/')) {
    const slashIdx = str.indexOf('/');
    const mDigits = str.slice(0, slashIdx).replace(/\D/g, '');
    const yDigits = str.slice(slashIdx + 1).replace(/\D/g, '').slice(0, 4);

    if (mDigits.length === 0) {
      return yDigits ? `/${yDigits}` : '';
    }

    let mNum = parseInt(mDigits.slice(0, 2), 10);
    if (!isNaN(mNum)) {
      if (mNum > 12) mNum = 12;
      if (mNum < 1 && mDigits.length >= 2) mNum = 1;
    }
    const mStr = isNaN(mNum) ? '' : (mDigits.length >= 2 ? String(mNum).padStart(2, '0') : String(mNum));

    return yDigits ? `${mStr}/${yDigits}` : `${mStr}/`;
  }

  // No slash present: user is typing or editing the month part
  const digitsOnly = str.replace(/\D/g, '');
  if (digitsOnly.length === 0) return '';

  // Single digit
  if (digitsOnly.length === 1) {
    const d = parseInt(digitsOnly, 10);
    if (d >= 2 && d <= 9) {
      return `0${d}/`;
    }
    return digitsOnly;
  }

  // Two digits: clamp month to 1-12 and auto-append slash
  let month = parseInt(digitsOnly.slice(0, 2), 10);
  if (isNaN(month) || month < 1) month = 1;
  if (month > 12) month = 12;
  const monthStr = String(month).padStart(2, '0');

  if (digitsOnly.length === 2) {
    return `${monthStr}/`;
  }

  // More than 2 digits without slash (e.g. user pasted '122026')
  const yearDigits = digitsOnly.slice(2, 6);
  return `${monthStr}/${yearDigits}`;
}

/**
 * Format a duration in minutes into a human-readable string:
 * - < 60m: "45m"
 * - >= 60m and < 1440m: "7h 28m" (or "7h" if 0m)
 * - >= 1440m: "1d 3h 28m" (or "2d", "1d 4h")
 */
export function formatMinutesDuration(minutes) {
  if (minutes == null || isNaN(minutes)) return '—';
  const m = Math.max(0, Math.round(Number(minutes)));
  if (m < 60) return `${m}m`;
  const days = Math.floor(m / 1440);
  const hours = Math.floor((m % 1440) / 60);
  const mins = m % 60;

  if (days > 0) {
    if (hours === 0 && mins === 0) return `${days}d`;
    if (mins === 0) return `${days}d ${hours}h`;
    if (hours === 0) return `${days}d ${mins}m`;
    return `${days}d ${hours}h ${mins}m`;
  }
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

/**
 * Replaces raw minute durations in diagnostic messages (e.g. "oldest is 448m old")
 * with human-friendly formats ("oldest is 7h 28m old").
 */
export function formatDiagnosticsMessage(msg) {
  if (!msg || typeof msg !== 'string') return msg;
  return msg
    .replace(/\b(\d+)\s*m\s+(old|ago)\b/gi, (match, num, suffix) => {
      return `${formatMinutesDuration(Number(num))} ${suffix}`;
    })
    .replace(/\b(\d+)\s*minutes\s+(since|ago|old)\b/gi, (match, num, suffix) => {
      return `${formatMinutesDuration(Number(num))} ${suffix}`;
    });
}

export default {
  parseDate,
  formatDateDisplay,
  formatDateInput,
  formatDateRange,
  isDateInRange,
  getLiveDatePresets,
  getCurrentLocalTimeString,
  getCurrentLocalDateString,
  getCurrentLocalDisplayTimeString,
  formatToTimeInput,
  formatToDisplayTime,
  formatMonthYear,
  normalizeMonthYearInput,
  formatMinutesDuration,
  formatDiagnosticsMessage,
};


