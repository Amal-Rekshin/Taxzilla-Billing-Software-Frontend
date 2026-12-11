import { useEffect, useRef, useState } from 'react';

/**
 * Mounts a long table in batches: the first `batch` rows render at once and the next batch mounts as the user
 * scrolls near the end (or clicks "Show more"). Totals and exports keep using the full list; only the DOM is windowed.
 * The window resets whenever `resetKey` changes (filters, page, firm).
 */
export function useRowWindow(rows, { batch = 200, resetKey = '' } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const key = `${resetKey}|${list.length}|${list[0]?.id ?? ''}`;
  const [win, setWin] = useState({ key: '', limit: batch });
  const limit = win.key === key ? win.limit : batch;
  const visibleRows = list.length > limit ? list.slice(0, limit) : list;
  const hasMore = visibleRows.length < list.length;
  const showMore = () => setWin({ key, limit: limit + batch });
  const sentinelRef = useRef(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!hasMore || !el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setWin({ key, limit: limit + batch });
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, key, limit, batch]);
  return { visibleRows, hasMore, showMore, sentinelRef, total: list.length };
}

/** The "Showing N of M" table row that loads the next batch when it scrolls into view. */
export function MoreRowsRow({ win, colSpan, noun = 'rows', testId = 'rows-more' }) {
  if (!win?.hasMore) return null;
  return (
    <tr ref={win.sentinelRef} data-testid={testId}>
      <td colSpan={colSpan} className="py-3 text-center text-xs text-slate-500">
        Showing {win.visibleRows.length.toLocaleString('en-IN')} of {win.total.toLocaleString('en-IN')} {noun}.{' '}
        <button type="button" onClick={win.showMore} className="font-semibold text-sky-700 hover:underline cursor-pointer">
          Show more
        </button>
      </td>
    </tr>
  );
}
