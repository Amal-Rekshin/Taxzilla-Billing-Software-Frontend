/**
 * Key figures of a report. items: [{ label, value, hint?, tone? }] where value is already formatted and tone is
 * 'default' | 'positive' | 'negative' | 'warning' | 'brand'. Figures must come from the report's own calculation.
 */
const TONES = {
  default: 'text-slate-900',
  brand: 'text-theme-purple',
  positive: 'text-emerald-700',
  negative: 'text-rose-700',
  warning: 'text-amber-700',
};

const ACCENTS = {
  default: 'before:bg-slate-200',
  brand: 'before:bg-theme-purple',
  positive: 'before:bg-theme-green',
  negative: 'before:bg-rose-400',
  warning: 'before:bg-amber-400',
};

export default function ReportSummaryCards({ items = [], loading = false }) {
  if (!items.length) return null;
  return (
    <dl className="grid grid-cols-2 @[52rem]/report:grid-cols-4 gap-2.5 @3xl/report:gap-3">
      {items.map((item) => {
        const tone = item.tone || 'default';
        return (
          <div
            key={item.label}
            className={`relative overflow-hidden bg-white border border-slate-200 rounded-xl px-3.5 py-3 @3xl/report:px-4 min-w-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] before:absolute before:left-0 before:top-0 before:h-full before:w-1 ${ACCENTS[tone] || ACCENTS.default}`}
          >
            <dt className="text-[11px] @3xl/report:text-xs font-semibold text-slate-500 truncate">{item.label}</dt>
            <dd className={`mt-1 text-base @3xl/report:text-xl font-bold tracking-tight tabular-nums break-words ${TONES[tone] || TONES.default}`}>
              {loading ? <span className="inline-block h-6 w-24 rounded bg-slate-100 animate-pulse" aria-label="Loading" /> : item.value}
            </dd>
            {item.hint && !loading && <dd className="mt-0.5 text-[11px] text-slate-500 leading-snug break-words">{item.hint}</dd>}
          </div>
        );
      })}
    </dl>
  );
}
