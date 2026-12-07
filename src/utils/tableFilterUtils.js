/**
 * Universal table column filter processor.
 * Filters an array of objects based on colFilters state produced by CommonTableColumnFilter.
 * 
 * Handles:
 * - Text (Contains, Exact match)
 * - Date (Equal To, Less Than, Greater Than, Range)
 * - Number (Equal to, Less Than, Greater Than, Range, Min-Max slider)
 * - Multi-select (In, status, types)
 */
export function applyColumnFilters(items = [], colFilters = {}) {
  if (!items || items.length === 0) return [];
  if (!colFilters || Object.keys(colFilters).length === 0) return items;

  return items.filter((item) => {
    for (const [colKey, filterData] of Object.entries(colFilters)) {
      if (!filterData) continue;
      const filterObj =
        typeof filterData === 'object'
          ? filterData
          : { category: 'Contains', value: String(filterData) };

      const { category, value, toValue, selectedValues, min, max } = filterObj;

      // Skip empty filters
      const hasValue = value !== undefined && value !== null && String(value).trim() !== '';
      const hasToValue = toValue !== undefined && toValue !== null && String(toValue).trim() !== '';
      const hasSelected = selectedValues && selectedValues.length > 0;
      const hasRange = min !== undefined || max !== undefined;

      if (!hasValue && !hasToValue && !hasSelected && !hasRange) {
        continue;
      }

      const cellRaw = item[colKey];
      const cellStr = String(cellRaw ?? '').toLowerCase();

      // 1. Multiselect / Status Checkbox filter
      if (category === 'In' || hasSelected) {
        const allowed = selectedValues || String(value).split(',').map((s) => s.trim().toLowerCase());
        const match = allowed.some((v) => cellStr.includes(String(v).toLowerCase()));
        if (!match) return false;
        continue;
      }

      // 2. Numeric / Currency / Range Slider
      const isNumFilter =
        category === 'Range' ||
        category === 'Equal to' ||
        category === 'Equal To' ||
        category === 'Greater Than' ||
        category === 'Less Than' ||
        min !== undefined ||
        max !== undefined;

      if (isNumFilter) {
        const numVal =
          typeof cellRaw === 'number'
            ? cellRaw
            : parseFloat(String(cellRaw ?? '').replace(/[₹$,\s]/g, '')) || 0;

        const filterMin = min !== undefined ? min : parseFloat(value) || 0;
        const filterMax = max !== undefined ? max : parseFloat(toValue) || Infinity;

        if (category === 'Range' || hasRange) {
          if (numVal < filterMin || numVal > filterMax) return false;
          continue;
        }
        if (category === 'Equal to' || category === 'Equal To') {
          if (numVal !== filterMin) return false;
          continue;
        }
        if (category === 'Greater Than') {
          if (numVal <= filterMin) return false;
          continue;
        }
        if (category === 'Less Than') {
          if (numVal >= filterMin) return false;
          continue;
        }
      }

      // 3. Date Filters
      const dateParts = String(cellRaw ?? '').match(/^(\d{1,4})[-/](\d{1,2})[-/](\d{1,4})/);
      if (dateParts && (category === 'Equal To' || category === 'Less Than' || category === 'Greater Than')) {
        const parseDateToMs = (str) => {
          if (!str) return 0;
          const p = str.split(/[-/]/);
          if (p.length === 3) {
            if (p[0].length === 4) return new Date(parseInt(p[0]), parseInt(p[1]) - 1, parseInt(p[2])).getTime();
            if (p[2].length === 4) return new Date(parseInt(p[2]), parseInt(p[1]) - 1, parseInt(p[0])).getTime();
          }
          return new Date(str).getTime() || 0;
        };

        const itemMs = parseDateToMs(String(cellRaw));
        const filterMs = parseDateToMs(String(value));

        if (itemMs && filterMs) {
          if (category === 'Equal To' && itemMs !== filterMs) return false;
          if (category === 'Less Than' && itemMs >= filterMs) return false;
          if (category === 'Greater Than' && itemMs <= filterMs) return false;
          continue;
        }
      }

      // 4. Text Contains / Exact match
      const searchVal = String(value ?? '').toLowerCase();
      if (category === 'Exact match') {
        if (cellStr !== searchVal) return false;
      } else {
        if (!cellStr.includes(searchVal)) return false;
      }
    }

    return true;
  });
}

export default applyColumnFilters;
