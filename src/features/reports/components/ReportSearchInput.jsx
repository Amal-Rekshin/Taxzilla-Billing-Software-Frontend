import { Search, X } from 'lucide-react';
import { useId } from 'react';

/** Search box for the reports catalog (sidebar and Reports home). */
export default function ReportSearchInput({ value, onChange, placeholder = 'Search reports', size = 'md' }) {
  const id = useId();
  const height = size === 'lg' ? 'h-12 text-[15px]' : 'h-10 text-sm';
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        {placeholder}
      </label>
      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className={`w-full ${height} rounded-lg border border-slate-300 bg-white pl-9 pr-10 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-theme-purple focus:ring-2 focus:ring-theme-purple/20`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear report search"
          className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
