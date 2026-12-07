import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { PAGE_SIZE_OPTIONS } from '../hooks/useReportTable';

/** "1–25 of 132" · rows per page · previous / page x of y / next. Touch targets are 44px on narrow screens. */
export default function ReportPagination({ page, pageCount, pageSize, total, onPageChange, onPageSizeChange }) {
  const sizeId = useId();
  if (total === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  const btn =
    'w-11 h-11 @3xl/report:w-9 @3xl/report:h-9 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 ' +
    'hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40';

  return (
    <nav aria-label="Pagination" className="print:hidden flex flex-wrap items-center justify-between gap-3 px-3 @3xl/report:px-4 py-3 border-t border-slate-200">
      <p className="text-xs text-slate-600 tabular-nums" aria-live="polite">
        {start}–{end} of {total.toLocaleString('en-IN')}
      </p>
      <div className="flex items-center gap-3">
        <div className="hidden @md/report:flex items-center gap-2">
          <label htmlFor={sizeId} className="text-xs text-slate-600">
            Rows
          </label>
          <select
            id={sizeId}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-700 cursor-pointer focus:outline-none focus:border-theme-purple"
          >
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" className={btn} onClick={() => onPageChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="text-xs text-slate-600 tabular-nums px-1">
            Page {page} of {pageCount}
          </span>
          <button type="button" className={btn} onClick={() => onPageChange(page + 1)} disabled={page >= pageCount} aria-label="Next page">
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  );
}
