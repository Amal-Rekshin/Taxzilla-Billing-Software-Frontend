import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import React, { useCallback, useState } from 'react';

/**
 * Custom hook to manage 3-way table sorting:
 * 'asc' -> 'desc' -> 'normal' (null)
 * 
 * Automatically handles string, number, date and currency string values.
 */
export function useTableSort(initialKey = null, initialDirection = 'asc') {
  const [sortConfig, setSortConfig] = useState({
    key: initialKey,
    direction: initialDirection, // 'asc' | 'desc' | null
  });

  const handleSort = useCallback((colKey) => {
    setSortConfig((prev) => {
      if (prev.key !== colKey) {
        return { key: colKey, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { key: colKey, direction: 'desc' };
      }
      if (prev.direction === 'desc') {
        return { key: null, direction: null };
      }
      return { key: colKey, direction: 'asc' };
    });
  }, []);

  const resetSort = useCallback(() => {
    setSortConfig({ key: null, direction: null });
  }, []);

  const sortItems = useCallback(
    (items = []) => {
      if (!sortConfig.key || !sortConfig.direction) return items;

      const { key, direction } = sortConfig;
      const isAsc = direction === 'asc';

      return [...items].sort((a, b) => {
        let valA = a ? a[key] : '';
        let valB = b ? b[key] : '';

        // Handle null / undefined
        if (valA === undefined || valA === null) valA = '';
        if (valB === undefined || valB === null) valB = '';

        // 1. Try parsing numeric / currency strings (e.g. "₹ 1,500.00" or 1500)
        const strA = String(valA).trim();
        const strB = String(valB).trim();

        // Check if both look numeric or currency
        const cleanA = strA.replace(/[₹$,\s]/g, '');
        const cleanB = strB.replace(/[₹$,\s]/g, '');
        const numA = parseFloat(cleanA);
        const numB = parseFloat(cleanB);

        const isPureNumA = !isNaN(numA) && cleanA !== '' && !cleanA.includes('/') && !cleanA.includes('-');
        const isPureNumB = !isNaN(numB) && cleanB !== '' && !cleanB.includes('/') && !cleanB.includes('-');

        if (isPureNumA && isPureNumB) {
          if (numA < numB) return isAsc ? -1 : 1;
          if (numA > numB) return isAsc ? 1 : -1;
          return 0;
        }

        // 2. Try date parsing (DD/MM/YYYY or YYYY-MM-DD or DD-MM-YYYY)
        const dateMatchA = strA.match(/^(\d{1,4})[-/](\d{1,2})[-/](\d{1,4})/);
        const dateMatchB = strB.match(/^(\d{1,4})[-/](\d{1,2})[-/](\d{1,4})/);
        if (dateMatchA && dateMatchB) {
          const parseToDate = (str) => {
            const parts = str.split(/[-/, ]/)[0].split(/[-/]/);
            if (parts.length === 3) {
              if (parts[0].length === 4) {
                return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)).getTime();
              }
              if (parts[2].length === 4) {
                return new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10)).getTime();
              }
            }
            return 0;
          };

          const timeA = parseToDate(strA);
          const timeB = parseToDate(strB);
          if (timeA && timeB) {
            if (timeA < timeB) return isAsc ? -1 : 1;
            if (timeA > timeB) return isAsc ? 1 : -1;
            return 0;
          }
        }

        // 3. Fallback: String localized comparison
        const comp = strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' });
        return isAsc ? comp : -comp;
      });
    },
    [sortConfig]
  );

  return {
    sortConfig,
    handleSort,
    resetSort,
    sortItems,
  };
}

/**
 * Universal Sort Icon indicator for Table Headers
 */
export function TableSortIcon({ sortConfig, colKey, columnKey, className = 'w-3 h-3 inline ml-1' }) {
  const targetKey = colKey || columnKey;
  if (!sortConfig || sortConfig.key !== targetKey || !sortConfig.direction) {
    return <ArrowUpDown className={`${className} opacity-30 group-hover:opacity-60 transition`} />;
  }

  if (sortConfig.direction === 'asc') {
    return <ArrowUp className={`${className} text-blue-600`} />;
  }

  if (sortConfig.direction === 'desc') {
    return <ArrowDown className={`${className} text-blue-600`} />;
  }

  return null;
}

export default useTableSort;
  