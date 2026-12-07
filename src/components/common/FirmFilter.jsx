import { Building2, Check, ChevronDown, Layers, Search, X } from 'lucide-react';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ALL_FIRMS } from '../../hooks/useFirmFilter';

/**
 * Searchable Firm filter for the Sales and Purchase list toolbars (same look as the toolbar selects).
 *
 *   const firmFilter = useFirmFilter('sales');          // or the 5th value of useFirmScopedCollection
 *   <FirmFilter filter={firmFilter} />
 *
 * Options are "All Firms" plus the firms the account can access; the active (top-bar) firm is marked. Clear resets
 * to All Firms. The selection is shared by every list of the module (see useFirmFilter).
 */
export default function FirmFilter({ filter, className = '', onOpenChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef(null);
  const searchRef = useRef(null);
  const listId = useId();

  const options = useMemo(() => filter?.options || [], [filter?.options]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.value !== ALL_FIRMS && o.label.toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    setHighlight(Math.max(0, options.findIndex((o) => o.value === filter?.value)));
    const t = setTimeout(() => searchRef.current?.focus(), 30);
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', onDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    setHighlight(0);
  }, [query]);

  // Lets a toolbar raise its stacking order while the list is open (like its other dropdowns).
  useEffect(() => {
    onOpenChange?.(open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!filter) return null;

  const choose = (value) => {
    filter.select(value);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open || visible.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => (h + 1) % visible.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => (h - 1 + visible.length) % visible.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (visible[highlight]) choose(visible[highlight].value);
    }
  };

  const isAll = filter.value === ALL_FIRMS;

  return (
    <div ref={rootRef} className={`relative ${className}`} onKeyDown={onKeyDown} data-testid="firm-filter">
      <div
        className={`flex items-center border rounded bg-white shadow-2xs text-xs transition ${
          open ? 'border-[#753C8D] ring-2 ring-[#753C8D]/15' : 'border-slate-300 hover:bg-slate-50'
        }`}
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`Firm filter: ${filter.label}`}
          title="Filter by firm"
          className="flex items-center gap-1.5 pl-2.5 pr-2 py-1.5 font-bold text-slate-800 cursor-pointer min-w-0"
        >
          {isAll ? <Layers className="w-3.5 h-3.5 text-[#85C041] shrink-0" /> : <Building2 className="w-3.5 h-3.5 text-[#753C8D] shrink-0" />}
          <span className="max-w-[140px] sm:max-w-[180px] truncate" data-testid="firm-filter-label">
            {filter.isLoading ? 'Loading firms…' : filter.label}
          </span>
          <ChevronDown className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {!isAll && (
          <button
            type="button"
            onClick={() => filter.clear()}
            aria-label="Clear firm filter (show all firms)"
            title="Clear: show all firms"
            className="pr-2 pl-0.5 py-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute top-full left-0 mt-1 z-50 w-64 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 text-xs">
          <div className="px-2 pb-1.5 border-b border-slate-100">
            <div className="flex items-center gap-1.5 border border-slate-200 rounded-lg px-2 py-1 focus-within:border-[#753C8D]">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search firms…"
                aria-label="Search firms"
                className="w-full outline-none text-xs text-slate-800 placeholder:text-slate-400 bg-transparent"
              />
            </div>
          </div>
          <ul id={listId} role="listbox" aria-label="Firms" className="max-h-64 overflow-y-auto py-1">
            {filter.isLoading && <li className="px-3 py-2 text-slate-400">Loading firms…</li>}
            {!filter.isLoading && visible.length === 0 && (
              <li className="px-3 py-2 text-slate-400" role="status">No firm matches “{query.trim()}”.</li>
            )}
            {visible.map((opt, idx) => {
              const selected = opt.value === filter.value;
              const isActive = opt.value === filter.activeFirmId;
              return (
                <li
                  key={opt.value}
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setHighlight(idx)}
                  onClick={() => choose(opt.value)}
                  className={`mx-1 px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer ${
                    idx === highlight ? 'bg-slate-100' : ''
                  } ${selected ? 'font-semibold text-slate-900' : 'text-slate-700'}`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {opt.value === ALL_FIRMS ? (
                      <Layers className="w-3.5 h-3.5 text-[#85C041] shrink-0" />
                    ) : (
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span className="truncate">{opt.label}</span>
                    {isActive && (
                      <span className="shrink-0 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-purple-50 text-[#753C8D] border border-purple-200">
                        Active
                      </span>
                    )}
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 text-[#753C8D] shrink-0" />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Loading / error note shown beside the Firm filter on lists without their own skeleton or error banner.
 * Empty results keep each page's own empty state.
 */
export function FirmFilterStatus({ loading, error }) {
  if (error) {
    return (
      <span role="alert" className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1">
        Could not load records: {error}
      </span>
    );
  }
  if (loading) {
    return (
      <span role="status" aria-live="polite" className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
        <span className="w-3 h-3 rounded-full border-2 border-slate-300 border-t-[#753C8D] animate-spin" aria-hidden="true" />
        Loading…
      </span>
    );
  }
  return null;
}
