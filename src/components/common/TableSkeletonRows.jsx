/**
 * Placeholder table rows shown while a list's first backend response is pending (same look as the Sale Invoices
 * skeleton). Renders inside an existing <tbody>, one cell per column, so the table layout does not jump when the
 * real rows arrive.
 */
const BAR_WIDTHS = ['w-6', 'w-20', 'w-24', 'w-32', 'w-20', 'w-16', 'w-14', 'w-16', 'w-14', 'w-16', 'w-12'];

export default function TableSkeletonRows({ columns, rows = 8, label = 'Loading data' }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr
          key={`skel-${rIdx}`}
          data-testid="table-skeleton-row"
          aria-hidden={rIdx > 0 ? 'true' : undefined}
          className="animate-pulse border-b border-slate-100"
        >
          {Array.from({ length: columns }).map((__, cIdx) => (
            <td key={cIdx} className="py-3.5 px-3 border-r border-slate-100">
              {rIdx === 0 && cIdx === 0 ? <span className="sr-only">{label}</span> : null}
              <div
                className={`h-3.5 rounded ${cIdx === 2 ? 'bg-sky-200/70' : 'bg-slate-200/80'} ${
                  cIdx === 3 ? '' : BAR_WIDTHS[cIdx % BAR_WIDTHS.length]
                } max-w-full`}
                style={cIdx === 3 ? { width: `${55 + ((rIdx * 17) % 35)}%` } : undefined}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
