import { ChevronDown, Loader2, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useId, useState } from 'react';
import { PERIOD_PRESETS, presetRange } from '../utils/reportPeriod';

/**
 * Filter card of a report. On narrow containers it collapses behind a "Filters" toggle that shows how many filters
 * are active; from @3xl it is always open. Filters are edited as a draft and applied with "Generate report", so
 * a report fetches once per decision instead of on every keystroke. "Clear" resets to the report's defaults.
 */
export default function ReportFilterPanel({
  children,
  onGenerate,
  onClear,
  activeCount = 0,
  dirty = false,
  loading = false,
  generateLabel = 'Generate report',
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  const submit = (e) => {
    e.preventDefault();
    onGenerate?.();
    setOpen(false);
  };

  return (
    <section aria-label="Report filters" className="print:hidden bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="@3xl/report:hidden w-full min-h-12 flex items-center justify-between gap-2 px-4 text-sm font-semibold text-slate-800 cursor-pointer rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40"
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-theme-purple" aria-hidden="true" />
          Filters
          {activeCount > 0 && (
            <span className="min-w-5 h-5 px-1.5 rounded-full bg-theme-purple text-white text-[11px] font-bold inline-flex items-center justify-center">
              {activeCount}
            </span>
          )}
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      <form
        id={panelId}
        onSubmit={submit}
        className={`${open ? 'block' : 'hidden'} @3xl/report:block border-t border-slate-100 @3xl/report:border-t-0 px-4 pb-4 pt-3 @3xl/report:pt-4`}
      >
        <div className="grid grid-cols-1 @md/report:grid-cols-2 @[52rem]/report:grid-cols-4 gap-3">{children}</div>
        <div className="mt-4 flex flex-col-reverse @md/report:flex-row @md/report:items-center @md/report:justify-end gap-2">
          {dirty && (
            <span className="text-xs text-amber-700 @md/report:mr-auto" role="status">
              Filters changed — generate the report to apply them.
            </span>
          )}
          <button
            type="button"
            onClick={onClear}
            className="h-11 @3xl/report:h-10 px-4 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Clear filters
          </button>
          <button
            type="submit"
            disabled={loading}
            className="h-11 @3xl/report:h-10 px-5 inline-flex items-center justify-center gap-2 rounded-lg bg-theme-purple text-white text-sm font-semibold hover:bg-theme-purple-dark disabled:opacity-60 disabled:cursor-wait cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-theme-purple"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
            {generateLabel}
          </button>
        </div>
      </form>
    </section>
  );
}

const CONTROL =
  'w-full h-11 @3xl/report:h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 ' +
  'focus:outline-none focus:border-theme-purple focus:ring-2 focus:ring-theme-purple/20 disabled:bg-slate-50 disabled:text-slate-400';

/** Label + control. `span` = 2 makes the field take two columns where there are two or more. */
export function ReportFilterField({ label, htmlFor, hint, span = 1, children }) {
  return (
    <div className={`min-w-0 ${span === 2 ? '@md/report:col-span-2' : ''}`}>
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-slate-600 mb-1">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

export function ReportSelect({ id, value, onChange, options, disabled }) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={`${CONTROL} appearance-none pr-9 cursor-pointer truncate`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
    </div>
  );
}

export function ReportTextInput({ id, value, onChange, placeholder, type = 'text' }) {
  return (
    <input
      id={id}
      type={type}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={CONTROL}
    />
  );
}

/**
 * Period preset + from/to dates (ISO). Editing a date switches the preset to Custom.
 * value = { preset, from, to }
 */
export function ReportDateRangeField({ idPrefix, value, onChange, error }) {
  const setPreset = (preset) => {
    if (preset === 'Custom') onChange({ ...value, preset });
    else onChange({ preset, ...presetRange(preset) });
  };
  return (
    <>
      <ReportFilterField label="Period" htmlFor={`${idPrefix}-period`}>
        <ReportSelect
          id={`${idPrefix}-period`}
          value={value.preset}
          onChange={setPreset}
          options={PERIOD_PRESETS.map((p) => ({ value: p, label: p }))}
        />
      </ReportFilterField>
      <div className="min-w-0 grid grid-cols-2 gap-2">
        <ReportFilterField label="From" htmlFor={`${idPrefix}-from`}>
          <input
            id={`${idPrefix}-from`}
            type="date"
            value={value.from}
            max={value.to || undefined}
            onChange={(e) => onChange({ ...value, preset: 'Custom', from: e.target.value })}
            aria-invalid={Boolean(error)}
            className={CONTROL}
          />
        </ReportFilterField>
        <ReportFilterField label="To" htmlFor={`${idPrefix}-to`}>
          <input
            id={`${idPrefix}-to`}
            type="date"
            value={value.to}
            min={value.from || undefined}
            onChange={(e) => onChange({ ...value, preset: 'Custom', to: e.target.value })}
            aria-invalid={Boolean(error)}
            className={CONTROL}
          />
        </ReportFilterField>
        {error && (
          <p className="col-span-2 -mt-1 text-[11px] font-medium text-rose-600" role="alert">
            {error}
          </p>
        )}
      </div>
    </>
  );
}
