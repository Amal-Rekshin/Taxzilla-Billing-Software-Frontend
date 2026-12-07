/** Skeleton shown while a report page loads or fetches. `rows` = number of placeholder rows. */
export default function ReportLoadingState({ rows = 6, label = 'Loading report…' }) {
  return (
    <div role="status" aria-live="polite" className="p-4 @3xl/report:p-5 space-y-3">
      <span className="sr-only">{label}</span>
      <div className="h-4 w-40 rounded bg-slate-100 animate-pulse" aria-hidden="true" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-3" aria-hidden="true">
          <div className="h-9 flex-1 rounded-lg bg-slate-100/80 animate-pulse" />
          <div className="h-9 w-24 rounded-lg bg-slate-100/80 animate-pulse hidden @md/report:block" />
          <div className="h-9 w-24 rounded-lg bg-slate-100/80 animate-pulse hidden @3xl/report:block" />
        </div>
      ))}
    </div>
  );
}
