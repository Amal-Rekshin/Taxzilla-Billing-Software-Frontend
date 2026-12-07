import { useMemo, useState } from 'react';
import { columnValue, sortKey } from '../utils/reportFormat';

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

/**
 * Client-side search, sort and pagination over the rows a report has already computed.
 * Sorting cycles asc → desc → off per column; "off" restores the report's own order.
 * `searchKeys` limits quick search to some columns (default: every column).
 */
export default function useReportTable({ rows, columns, searchKeys, initialSort = null, initialPageSize = 25 }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState(initialSort); // { key, direction: 'asc' | 'desc' } | null
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    const cols = searchKeys ? columns.filter((c) => searchKeys.includes(c.key)) : columns;
    return rows.filter((row) =>
      cols.some((c) => String(columnValue(c, row) ?? '').toLowerCase().includes(q))
    );
  }, [rows, columns, search, searchKeys]);

  const sorted = useMemo(() => {
    if (!sort?.key) return searched;
    const column = columns.find((c) => c.key === sort.key);
    if (!column) return searched;
    const dir = sort.direction === 'desc' ? -1 : 1;
    // Stable: equal keys keep the report's order.
    return searched
      .map((row, index) => ({ row, index, k: sortKey(column, row) }))
      .sort((a, b) => {
        if (a.k < b.k) return -1 * dir;
        if (a.k > b.k) return 1 * dir;
        return a.index - b.index;
      })
      .map((x) => x.row);
  }, [searched, sort, columns]);

  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  // Back to the first page whenever the result set, search or page size changes (adjusted during render).
  const [pageResetDeps, setPageResetDeps] = useState({ rows, search, pageSize });
  if (pageResetDeps.rows !== rows || pageResetDeps.search !== search || pageResetDeps.pageSize !== pageSize) {
    setPageResetDeps({ rows, search, pageSize });
    setPage(1);
  }

  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize]
  );

  const toggleSort = (key) => {
    setSort((cur) => {
      if (!cur || cur.key !== key) return { key, direction: 'asc' };
      if (cur.direction === 'asc') return { key, direction: 'desc' };
      return null;
    });
  };

  return {
    search,
    setSearch,
    sort,
    setSort,
    toggleSort,
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    pageCount,
    total,
    sortedRows: sorted,
    pageRows,
  };
}
