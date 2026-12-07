import { formatColumnValue, formatRawValue } from '../utils/reportFormat';

/**
 * Narrow-screen view of the same rows and columns as ReportDataTable. Each column's `mobile` role places it:
 *   title (bold, top-left) · amount (top-right) · subtitle (under the title) · badge (next to the subtitle)
 *   field (label/value grid, default) · hidden (not shown)
 * Sorting stays available through the `sortControl` slot rendered above the list.
 */
export default function ReportMobileDataCards({ columns, rows, rowKey = (row, i) => row.id ?? i, totals, totalsLabel = 'Total', sortControl }) {
  const byRole = (role) => columns.filter((c) => (c.mobile || 'field') === role);
  const [title] = byRole('title');
  const [amount] = byRole('amount');
  const subtitles = byRole('subtitle');
  const badges = byRole('badge');
  const fields = byRole('field');
  const show = (col, row) => (typeof col.render === 'function' ? col.render(row) : formatColumnValue(col, row));

  return (
    <div className="flex flex-col">
      {sortControl && <div className="px-3 pt-3">{sortControl}</div>}
      <ul className="divide-y divide-slate-100">
        {rows.map((row, i) => (
          <li key={rowKey(row, i)} className="px-3 py-3">
            <div className="flex items-start justify-between gap-3 min-w-0">
              <div className="min-w-0">
                {title && <p className="text-sm font-semibold text-slate-900 break-words">{show(title, row)}</p>}
                {(subtitles.length > 0 || badges.length > 0) && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    {subtitles.map((c) => (
                      <span key={c.key} className="break-words">{show(c, row)}</span>
                    ))}
                    {badges.map((c) => (
                      <span key={c.key}>{show(c, row)}</span>
                    ))}
                  </div>
                )}
              </div>
              {amount && (
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-slate-900 tabular-nums">{show(amount, row)}</p>
                  <p className="text-[11px] text-slate-400">{amount.label}</p>
                </div>
              )}
            </div>
            {fields.length > 0 && (
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
                {fields.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-[11px] text-slate-400">{c.label}</dt>
                    <dd className="text-xs font-medium text-slate-700 tabular-nums break-words">{show(c, row)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
      {totals && rows.length > 0 && (
        <div className="border-t-2 border-slate-200 bg-slate-50 px-3 py-3">
          <p className="text-xs font-bold text-slate-800 mb-1.5">{totalsLabel}</p>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
            {columns
              .filter((c) => totals[c.key] !== undefined && totals[c.key] !== null)
              .map((c) => (
                <div key={c.key} className="min-w-0">
                  <dt className="text-[11px] text-slate-500">{c.label}</dt>
                  <dd className="text-xs font-bold text-slate-900 tabular-nums">{formatRawValue(c, totals[c.key])}</dd>
                </div>
              ))}
          </dl>
        </div>
      )}
    </div>
  );
}
