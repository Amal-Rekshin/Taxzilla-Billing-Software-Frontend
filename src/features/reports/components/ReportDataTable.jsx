import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { columnAlign, formatColumnValue, formatRawValue } from '../utils/reportFormat';

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' };

/**
 * Desktop/tablet table. Scrolls horizontally inside its own box (never the page) and keeps the header visible.
 * Sorting is controlled: pass `sort` ({ key, direction }) and `onSort(key)`. `totals` ({ [key]: number }) adds a
 * footer row labelled "Total" in the first column; `totalsLabel` overrides that text.
 */
export default function ReportDataTable({
  columns,
  rows,
  rowKey = (row, i) => row.id ?? i,
  sort,
  onSort,
  totals,
  totalsLabel = 'Total',
  caption,
  maxHeight = 'max-h-[65vh]',
}) {
  return (
    <div className={`w-full min-w-0 overflow-auto overscroll-x-contain ${maxHeight} print:max-h-none print:overflow-visible`}>
      <table className="w-full min-w-max border-separate border-spacing-0 text-[13px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((col) => {
              const align = columnAlign(col);
              const sortable = col.sortable !== false && typeof onSort === 'function';
              const active = sort?.key === col.key;
              const ariaSort = active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none';
              const SortIcon = !active ? ArrowUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown;
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={sortable ? ariaSort : undefined}
                  style={col.minWidth ? { minWidth: col.minWidth } : undefined}
                  className={`sticky top-0 z-10 bg-slate-50 border-b border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-600 whitespace-nowrap ${ALIGN[align]}`}
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.key)}
                      className={`inline-flex items-center gap-1 rounded hover:text-slate-900 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 ${align === 'right' ? 'flex-row-reverse' : ''} ${active ? 'text-theme-purple' : ''}`}
                    >
                      {col.label}
                      <SortIcon className={`w-3.5 h-3.5 shrink-0 ${active ? '' : 'text-slate-300'}`} aria-hidden="true" />
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={rowKey(row, i)} className="group hover:bg-theme-purple-subtle/40">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`border-b border-slate-100 px-3 py-2.5 whitespace-nowrap ${ALIGN[columnAlign(col)]} ${col.type === 'money' || col.type === 'number' ? 'tabular-nums' : ''} ${col.cellClassName || 'text-slate-700'}`}
                >
                  {typeof col.render === 'function' ? col.render(row) : formatColumnValue(col, row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {totals && rows.length > 0 && (
          <tfoot>
            <tr>
              {columns.map((col, i) => {
                const v = totals[col.key];
                return (
                  <td
                    key={col.key}
                    className={`sticky bottom-0 bg-slate-50 border-t-2 border-slate-200 px-3 py-2.5 font-bold text-slate-900 whitespace-nowrap tabular-nums ${ALIGN[columnAlign(col)]}`}
                  >
                    {i === 0 ? totalsLabel : v === undefined || v === null ? '' : formatRawValue(col, v)}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
