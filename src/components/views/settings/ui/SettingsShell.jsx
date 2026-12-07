import { ChevronLeft, ChevronRight, History, Menu, X } from 'lucide-react';
import React, { useEffect, useRef } from 'react';
import { SettingsButton, SettingsSearch } from './SettingsUI';

const cx = (...parts) => parts.filter(Boolean).join(' ');

/**
 * Settings shell pieces. Layout switches on the width of the Settings area itself (container query "settings"),
 * not the viewport, because the app sidebar already takes 72–256px from 768px up:
 *   < 768px of Settings width  → phone/tablet pattern: category list → one category at a time, back button,
 *                                 categories also reachable from a slide-in drawer.
 *   ≥ 768px                   → permanent Settings sidebar (240px) + content.
 */

/** Matches categories by label, description and keywords. Returns [{ category, matched }] (matched = keyword hit). */
export function searchCategories(categories, query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return categories.map((category) => ({ category, matched: null }));
  const out = [];
  for (const category of categories) {
    if (category.label.toLowerCase().includes(q) || (category.description || '').toLowerCase().includes(q)) {
      out.push({ category, matched: null });
      continue;
    }
    const hit = (category.keywords || []).find((k) => k.toLowerCase().includes(q));
    if (hit) out.push({ category, matched: hit });
  }
  return out;
}

function CategoryList({ results, activeId, onSelect, query, dense = false }) {
  if (results.length === 0) {
    return (
      <p className="px-3 py-8 text-center text-xs text-slate-500">
        No settings match “{query}”.
      </p>
    );
  }
  return (
    <ul className={cx('space-y-0.5', dense ? '' : 'divide-y divide-slate-100')} role="list">
      {results.map(({ category, matched }) => {
        const Icon = category.icon;
        const active = category.id === activeId;
        return (
          <li key={category.id}>
            <button
              type="button"
              onClick={() => onSelect(category.id)}
              aria-current={active ? 'page' : undefined}
              data-settings-tab={category.id}
              className={cx(
                'group flex w-full items-center gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 cursor-pointer',
                dense ? 'rounded-xl px-2.5 py-2' : 'px-4 py-3',
                active ? 'bg-brand-purple-bg' : 'hover:bg-slate-50',
              )}
            >
              <span
                className={cx(
                  'flex shrink-0 items-center justify-center rounded-lg border',
                  dense ? 'h-7 w-7' : 'h-9 w-9',
                  active ? 'border-brand-purple-border bg-white text-theme-purple' : 'border-slate-200 bg-white text-slate-500 group-hover:text-theme-purple',
                )}
                aria-hidden="true"
              >
                <Icon className={dense ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cx('block truncate text-[13px] leading-5', active ? 'font-semibold text-theme-purple' : 'font-medium text-slate-700 group-hover:text-slate-900')}>
                  {category.label}
                </span>
                {matched ? (
                  <span className="block truncate text-[11px] leading-4 text-slate-500">Includes “{matched}”</span>
                ) : (
                  !dense && category.description && <span className="block truncate text-xs leading-5 text-slate-500">{category.description}</span>
                )}
              </span>
              {!dense && <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Title block shared by the sidebar, drawer and phone list: "Settings", the firm being edited, save status. */
export function SettingsIdentity({ accountName, status }) {
  return (
    <div className="min-w-0">
      <h2 className="text-base font-semibold leading-6 text-slate-900">Settings</h2>
      <p className="truncate text-xs leading-5 text-slate-500" title={accountName}>
        Account: <span className="font-semibold text-theme-purple">{accountName}</span>
      </p>
      {status}
    </div>
  );
}

/** Permanent sidebar (Settings area ≥ 768px wide). */
export function SettingsSidebar({ categories, activeId, onSelect, query, onQueryChange, onSearchSubmit, identity, onOpenHistory }) {
  const results = searchCategories(categories, query);
  return (
    <aside className="hidden @3xl/settings:flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white no-print" aria-label="Settings categories">
      <div className="border-b border-slate-100 px-4 pb-3 pt-4">{identity}</div>
      <div className="px-3 pb-2 pt-3">
        <SettingsSearch value={query} onChange={onQueryChange} onKeyDown={(e) => e.key === 'Enter' && onSearchSubmit?.(results)} />
      </div>
      <nav className="tz-scroll flex-1 overflow-y-auto px-2 pb-2">
        <CategoryList results={results} activeId={activeId} onSelect={onSelect} query={query} dense />
      </nav>
      <div className="border-t border-slate-100 p-3">
        <SettingsButton variant="secondary" icon={History} onClick={onOpenHistory} className="w-full">
          Change history
        </SettingsButton>
      </div>
    </aside>
  );
}

/** Slide-in category drawer for phones and tablets. */
export function MobileSettingsDrawer({ open, onClose, categories, activeId, onSelect, query, onQueryChange, onSearchSubmit, identity, onOpenHistory }) {
  const panelRef = useRef(null);
  const searchRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const t = setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 50);
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(t);
    };
  }, [open, onClose]);
  if (!open) return null;
  const results = searchCategories(categories, query);
  return (
    <div className="fixed inset-0 z-[70] @3xl/settings:hidden" role="dialog" aria-modal="true" aria-label="Settings categories">
      <button type="button" aria-label="Close categories" onClick={onClose} className="absolute inset-0 h-full w-full cursor-default bg-slate-900/40" />
      <div ref={panelRef} className="absolute inset-y-0 left-0 flex w-[86vw] max-w-xs flex-col bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-4 pb-3 pt-4">
          {identity}
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-3 pb-2 pt-3">
          <SettingsSearch inputRef={searchRef} value={query} onChange={onQueryChange} onKeyDown={(e) => e.key === 'Enter' && onSearchSubmit?.(results)} />
        </div>
        <nav className="tz-scroll flex-1 overflow-y-auto px-2 pb-2">
          <CategoryList results={results} activeId={activeId} onSelect={onSelect} query={query} dense />
        </nav>
        <div className="border-t border-slate-100 p-3">
          <SettingsButton variant="secondary" icon={History} onClick={onOpenHistory} className="w-full">
            Change history
          </SettingsButton>
        </div>
      </div>
    </div>
  );
}

/** Phone/tablet landing list: every category as a card row (one category is opened at a time). */
export function SettingsCategoryCard({ categories, activeId, onSelect, query, onQueryChange, onSearchSubmit, identity, onOpenHistory }) {
  const results = searchCategories(categories, query);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-4">
      <div className="px-1">{identity}</div>
      <SettingsSearch value={query} onChange={onQueryChange} onKeyDown={(e) => e.key === 'Enter' && onSearchSubmit?.(results)} />
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <CategoryList results={results} activeId={activeId} onSelect={onSelect} query={query} />
      </div>
      <SettingsButton variant="secondary" icon={History} onClick={onOpenHistory} className="w-full">
        Change history
      </SettingsButton>
    </div>
  );
}

/**
 * Header of the open category. Phones/tablets: back to the category list + drawer button, sticky.
 * Wide: breadcrumb, icon, title, description and actions.
 */
export function SettingsHeader({ category, onBack, onOpenMenu, actions }) {
  const Icon = category.icon;
  return (
    <>
      {/* Compact sticky bar (phones/tablets) */}
      <div className="sticky top-0 z-20 -mx-4 mb-3 flex items-center gap-1 border-b border-slate-200 bg-white/95 px-2 py-2 backdrop-blur @3xl/settings:hidden no-print">
        <button type="button" onClick={onBack} className="flex h-10 items-center gap-0.5 rounded-lg px-2 text-[13px] font-medium text-theme-purple hover:bg-slate-100 cursor-pointer" aria-label="Back to all settings">
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          <span>Settings</span>
        </button>
        <span className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold text-slate-900" aria-hidden="true">{category.label}</span>
        <button type="button" onClick={onOpenMenu} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer" aria-label="All settings categories">
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Full header */}
      <div className="mb-5 flex flex-wrap items-center gap-3.5 no-print">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand-purple-border/70 bg-brand-purple-bg text-theme-purple shadow-xs" aria-hidden="true">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold tracking-tight text-slate-900 @3xl/settings:text-xl" role="heading" aria-level={1}>
            {category.title || `${category.label} Settings`}
          </p>
          {category.description && <p className="mt-0.5 text-xs text-slate-500 sm:text-[13px]">{category.description}</p>}
        </div>
        {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
      </div>
    </>
  );
}
