import { ChevronLeft } from 'lucide-react';
import React, { useRef } from 'react';
import { Link } from 'react-router-dom';

/**
 * PageSectionHeader — the one section header used by every Taxzilla page.
 *
 * Compact layout (≈64–76px tall on desktop with a one-line description; no minimum height):
 *   ┌──────────────────────────────────────────────────────────────────────────────┐
 *   │ [icon]  Title  (badge)                              [ tab | tab | tab ] [act] │
 *   │         Description                                                           │
 *   └──────────────────────────────────────────────────────────────────────────────┘
 *   ≥768px: one row, tabs/actions on the right, as long as the title block keeps ~22rem; when tabs/actions do not
 *           fit beside it (tablets, narrow content areas next to a sidebar) they wrap to a second row instead of
 *           squeezing the title. Wrapping follows the space actually available, not only the viewport.
 *   <768px: stacked, compact; tabs scroll horizontally (36px targets).
 *   Sizes: card 12–16px padding, 12/14px radius · icon box 32/36px · title 16/18/20px bold · description 12/13px
 *   (max 2 lines) · tabs 34–36px tall, 12/13px labels.
 *
 * Props
 *   icon          Lucide component (or any component taking className)
 *   title         string | node
 *   description   string | node (optional)
 *   badge         node shown next to the title (status pill, plan crown …) (optional)
 *   breadcrumbs   [{ label, to?, onClick? }] shown above the title (optional)
 *   tabs          [{ id, label, icon?, to?, count?, disabled?, title? }] (optional)
 *                 Tabs with `to` render as router links (route tabs); others as an ARIA tablist.
 *   activeTab     id of the selected tab (callers derive it from state or the current route)
 *   onTabChange   (id) => void for state tabs
 *   tabsLabel     accessible name of the tab group (default: "<title> sections")
 *   actions       buttons/controls rendered on the right (wrap below the title on small screens)
 *   children      extra content rendered under the header row inside the card (optional)
 *   headingLevel  1–3 (default 1)
 *   className     extra classes for the card (e.g. margins in a page layout)
 *   tabPanelId    id of the panel the state tabs control (optional, for aria-controls)
 *   onBack        optional handler for a back button before the icon (sub-steps, detail screens)
 *   backLabel     accessible label of that button (default "Go back")
 *   tone          'light' (default) | 'dark' — same layout on the dark Developer console surfaces
 */

const TONES = {
  light: {
    card: 'bg-white border-slate-200 shadow-[0_1px_1px_rgba(15,23,42,0.03)]',
    iconBox: 'bg-theme-purple-subtle text-theme-purple border-brand-purple-border/70',
    title: 'text-slate-900',
    desc: 'text-slate-500',
    crumb: 'text-slate-500',
    tabs: 'bg-slate-100 border-slate-200',
    active: 'bg-white text-theme-purple font-bold shadow-[0_1px_2px_rgba(15,23,42,0.08)]',
    idle: 'text-slate-600 hover:text-slate-900 hover:bg-white/60',
    focus: 'focus-visible:ring-theme-purple/50 focus-visible:ring-offset-slate-100',
    back: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-theme-purple/50',
  },
  dark: {
    card: 'bg-slate-900 border-slate-800',
    iconBox: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/25',
    title: 'text-white',
    desc: 'text-slate-400',
    crumb: 'text-slate-400',
    tabs: 'bg-slate-950/70 border-slate-800',
    active: 'bg-slate-800 text-white font-bold shadow-[0_1px_2px_rgba(0,0,0,0.4)]',
    idle: 'text-slate-400 hover:text-white hover:bg-slate-800/60',
    focus: 'focus-visible:ring-indigo-400/60 focus-visible:ring-offset-slate-900',
    back: 'text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:ring-indigo-400/60',
  },
};

export default function PageSectionHeader({
  icon: Icon,
  title,
  description,
  badge,
  breadcrumbs,
  tabs,
  activeTab,
  onTabChange,
  tabsLabel,
  actions,
  children,
  headingLevel = 1,
  className = '',
  tabPanelId,
  tone = 'light',
  onBack,
  backLabel = 'Go back',
  'data-testid': testId,
}) {
  const t = TONES[tone] || TONES.light;
  const Heading = `h${Math.min(Math.max(headingLevel, 1), 3)}`;
  const hasTabs = Array.isArray(tabs) && tabs.length > 0;
  const hasRight = hasTabs || actions;

  return (
    <header
      data-testid={testId || 'page-section-header'}
      className={`tz-section-header w-full min-w-0 rounded-xl md:rounded-[14px] border ${t.card} px-3 py-3 sm:px-4 ${className}`}
    >
      <div
        className={`flex flex-col gap-2.5 min-w-0 ${hasRight ? 'md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-4 md:gap-y-2.5' : ''}`}
      >
        {/* LEFT: icon + title + description */}
        {/* The 22rem basis only applies in the row layout (tabs/actions present); in a column it would set height. */}
        <div className={`flex items-center gap-2.5 sm:gap-3 min-w-0 ${hasRight ? 'md:flex-[1_1_20rem]' : ''}`}>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={backLabel}
              title={backLabel}
              className={`md:hidden -ml-1 w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-[10px] transition cursor-pointer focus:outline-none focus-visible:ring-2 ${t.back}`}
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
          {Icon && (
            <div
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] border ${t.iconBox} flex items-center justify-center shrink-0`}
              aria-hidden="true"
            >
              <Icon className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px] lg:w-5 lg:h-5" strokeWidth={2} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            {Array.isArray(breadcrumbs) && breadcrumbs.length > 0 && (
              <nav aria-label="Breadcrumb">
                <ol className={`flex flex-wrap items-center gap-1 text-[11px] leading-4 ${t.crumb}`}>
                  {breadcrumbs.map((crumb, i) => (
                    <li key={`${crumb.label}-${i}`} className="flex items-center gap-1 min-w-0">
                      {i > 0 && <span aria-hidden="true" className="text-slate-300">/</span>}
                      {crumb.to ? (
                        <Link to={crumb.to} className="truncate hover:text-theme-purple focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 rounded">
                          {crumb.label}
                        </Link>
                      ) : crumb.onClick ? (
                        <button type="button" onClick={crumb.onClick} className="truncate hover:text-theme-purple cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 rounded">
                          {crumb.label}
                        </button>
                      ) : (
                        <span className="truncate" aria-current={i === breadcrumbs.length - 1 ? 'page' : undefined}>{crumb.label}</span>
                      )}
                    </li>
                  ))}
                </ol>
              </nav>
            )}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              <Heading className={`text-base md:text-lg lg:text-xl font-bold ${t.title} tracking-tight leading-tight break-words min-w-0`}>
                {title}
              </Heading>
              {badge}
            </div>
            {description && (
              <p
                className={`text-xs lg:text-[13px] ${t.desc} leading-snug break-words line-clamp-2`}
                title={typeof description === 'string' ? description : undefined}
              >
                {description}
              </p>
            )}
          </div>
        </div>

        {/* RIGHT: tabs + actions */}
        {hasRight && (
          <div className="flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-end gap-2 min-w-0 md:flex-[0_1_auto] md:max-w-full">
            {hasTabs && (
              <SectionTabs
                tabs={tabs}
                activeTab={activeTab}
                onTabChange={onTabChange}
                label={tabsLabel || (typeof title === 'string' ? `${title} sections` : 'Sections')}
                panelId={tabPanelId}
                tone={tone}
              />
            )}
            {actions && (
              <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full [&>*]:max-w-full [&>*]:min-w-0 [&_select]:min-w-0 [&_select]:max-w-full [&_select]:truncate">
                {actions}
              </div>
            )}
          </div>
        )}
      </div>
      {children && <div className="mt-2.5 min-w-0">{children}</div>}
    </header>
  );
}

const TAB_BASE =
  'relative inline-flex items-center justify-center gap-1.5 shrink-0 snap-start whitespace-nowrap rounded-lg px-2.5 sm:px-3 ' +
  'h-9 md:h-[34px] text-xs lg:text-[13px] font-semibold transition-colors cursor-pointer ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1';

/**
 * Segmented tab group. State tabs are an ARIA tablist with roving focus (←/→/Home/End); route tabs are a nav of
 * links marked aria-current. The active tab is shown by colour, a raised white surface and bold weight.
 */
export function SectionTabs({ tabs, activeTab, onTabChange, label, panelId, tone = 'light' }) {
  const t = TONES[tone] || TONES.light;
  const TAB_ACTIVE = t.active;
  const TAB_IDLE = t.idle;
  const base = `${TAB_BASE} ${t.focus}`;
  const listRef = useRef(null);
  const routeTabs = tabs.some((t) => t.to);
  const enabled = tabs.filter((t) => !t.disabled);
  const selectedId = tabs.some((t) => t.id === activeTab) ? activeTab : enabled[0]?.id;

  const focusTab = (id) => {
    const el = listRef.current?.querySelector(`[data-tab-id="${CSS.escape(String(id))}"]`);
    if (el) el.focus();
  };

  const onKeyDown = (e) => {
    if (routeTabs) return;
    const idx = enabled.findIndex((t) => t.id === selectedId);
    let next = null;
    if (e.key === 'ArrowRight') next = enabled[(idx + 1) % enabled.length];
    else if (e.key === 'ArrowLeft') next = enabled[(idx - 1 + enabled.length) % enabled.length];
    else if (e.key === 'Home') next = enabled[0];
    else if (e.key === 'End') next = enabled[enabled.length - 1];
    if (!next) return;
    e.preventDefault();
    onTabChange?.(next.id);
    focusTab(next.id);
  };

  const containerClass =
    `flex w-full md:w-auto max-w-full min-w-0 gap-0.5 p-1 border ${t.tabs} rounded-[10px] ` +
    'overflow-x-auto overscroll-x-contain [scrollbar-width:thin] snap-x';

  const content = (tab) => {
    const TabIcon = tab.icon;
    return (
      <>
        {TabIcon && <TabIcon className="w-3.5 h-3.5 lg:w-4 lg:h-4 shrink-0" aria-hidden="true" />}
        <span>{tab.label}</span>
        {tab.count != null && (
          <span className="ml-0.5 min-w-[18px] px-1.5 rounded-full bg-slate-200/80 text-[10px] font-bold text-slate-700 leading-[18px] text-center">
            {tab.count}
          </span>
        )}
      </>
    );
  };

  if (routeTabs) {
    return (
      <nav aria-label={label} className="min-w-0 max-w-full">
        <ul ref={listRef} className={containerClass}>
          {tabs.map((tab) => {
            const active = tab.id === selectedId;
            return (
              <li key={tab.id} className="shrink-0">
                <Link
                  to={tab.to}
                  data-tab-id={tab.id}
                  aria-current={active ? 'page' : undefined}
                  title={tab.title}
                  className={`${base} ${active ? TAB_ACTIVE : TAB_IDLE}`}
                >
                  {content(tab)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKeyDown} className={containerClass}>
      {tabs.map((tab) => {
        const active = tab.id === selectedId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-tab-id={tab.id}
            id={`tab-${tab.id}`}
            aria-selected={active}
            aria-controls={panelId}
            tabIndex={active ? 0 : -1}
            disabled={tab.disabled}
            title={tab.title}
            onClick={() => onTabChange?.(tab.id)}
            className={`${base} ${active ? TAB_ACTIVE : TAB_IDLE} disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {content(tab)}
          </button>
        );
      })}
    </div>
  );
}
