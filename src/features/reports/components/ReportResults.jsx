import { RefreshCw, Search, X } from 'lucide-react';
import { useId } from 'react';
import ReportDataTable from './ReportDataTable';
import ReportEmptyState from './ReportEmptyState';
import ReportLoadingState from './ReportLoadingState';
import ReportMobileDataCards from './ReportMobileDataCards';
import ReportPagination from './ReportPagination';

/**
 * Results card of a report: heading + quick search, then loading / error / empty / data, then pagination.
 * Data renders as ReportDataTable from @3xl/report and as ReportMobileDataCards below it (same rows/columns).
 * `table` is the object returned by useReportTable.
 */
export default function ReportResults({
  title = 'Results',
  columns,
  table,
  rowKey,
  totals,
  totalsLabel,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'No records found',
  emptyMessage = 'Try a different period or clear the filters.',
  searchPlaceholder = 'Search results',
  hasData,
}) {
  const searchId = useId();
  const sortId = useId();
  const sortable = columns.filter((c) => c.sortable !== false);
  const anyData = hasData ?? table.total > 0;

  let content;
  if (loading) {
    content = <ReportLoadingState />;
  } else if (error) {
    content = (
      <ReportEmptyState
        variant="error"
        title="The report could not be loaded"
        message={error}
        action={
          onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="h-11 @3xl/report:h-10 px-4 inline-flex items-center gap-2 rounded-lg bg-theme-purple text-white text-sm font-semibold hover:bg-theme-purple-dark cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" /> Try again
            </button>
          )
        }
      />
    );
  } else if (table.total === 0) {
    content = table.search.trim() ? (
      <ReportEmptyState
        compact
        title="No matches"
        message={`Nothing in this report matches “${table.search.trim()}”.`}
        action={
          <button type="button" onClick={() => table.setSearch('')} className="text-sm font-semibold text-theme-purple hover:underline cursor-pointer">
            Clear search
          </button>
        }
      />
    ) : (
      <ReportEmptyState title={emptyTitle} message={emptyMessage} />
    );
  } else {
    const mobileSort = sortable.length > 0 && (
      <div className="flex items-center gap-2">
        <label htmlFor={sortId} className="text-xs text-slate-500 shrink-0">
          Sort by
        </label>
        <select
          id={sortId}
          value={table.sort ? `${table.sort.key}:${table.sort.direction}` : ''}
          onChange={(e) => {
            const [key, direction] = e.target.value.split(':');
            table.setSort(key ? { key, direction } : null);
          }}
          className="flex-1 min-w-0 h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="">Report order</option>
          {sortable.flatMap((c) => [
            <option key={`${c.key}:asc`} value={`${c.key}:asc`}>{`${c.label} ↑`}</option>,
            <option key={`${c.key}:desc`} value={`${c.key}:desc`}>{`${c.label} ↓`}</option>,
          ])}
        </select>
      </div>
    );
    content = (
      <>
        <div className="hidden @3xl/report:block">
          <ReportDataTable columns={columns} rows={table.pageRows} rowKey={rowKey} sort={table.sort} onSort={table.toggleSort} totals={totals} totalsLabel={totalsLabel} caption={title} />
        </div>
        <div className="@3xl/report:hidden">
          <ReportMobileDataCards columns={columns} rows={table.pageRows} rowKey={rowKey} totals={totals} totalsLabel={totalsLabel} sortControl={mobileSort} />
        </div>
        <ReportPagination
          page={table.page}
          pageCount={table.pageCount}
          pageSize={table.pageSize}
          total={table.total}
          onPageChange={table.setPage}
          onPageSizeChange={table.setPageSize}
        />
      </>
    );
  }

  return (
    <section aria-label={title} className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] min-w-0 overflow-hidden">
      <div className="flex flex-col @md/report:flex-row @md/report:items-center @md/report:justify-between gap-2 px-3 @3xl/report:px-4 py-3 border-b border-slate-200">
        <h2 className="text-sm font-semibold text-slate-800">
          {title}
          {!loading && !error && anyData && <span className="ml-1.5 text-xs font-normal text-slate-500 tabular-nums">({table.total.toLocaleString('en-IN')})</span>}
        </h2>
        {!error && (
          <div className="print:hidden relative w-full @md/report:w-64">
            <label htmlFor={searchId} className="sr-only">
              {searchPlaceholder}
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              id={searchId}
              type="search"
              value={table.search}
              onChange={(e) => table.setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full h-11 @3xl/report:h-9 rounded-lg border border-slate-300 bg-white pl-9 pr-9 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-theme-purple focus:ring-2 focus:ring-theme-purple/20"
            />
            {table.search && (
              <button
                type="button"
                onClick={() => table.setSearch('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
      {content}
    </section>
  );
}
