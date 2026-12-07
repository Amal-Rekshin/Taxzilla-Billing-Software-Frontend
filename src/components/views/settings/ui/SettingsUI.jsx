import { ChevronDown, ChevronRight, Info, Loader2, Search, X } from 'lucide-react';
import React, { useEffect, useId, useRef, useState } from 'react';

/**
 * Settings design system — the shared building blocks of every Settings page.
 *
 * Sizes (same at every breakpoint unless noted):
 *   card      white, 16px radius, 1px slate-200 border, hairline shadow · header 16px padding · rows 12–16px padding
 *   icon box  32px (16px glyph) · title 14px semibold · description 12px slate-500
 *   row       min 52px tall (touch target) · label 13px medium · hint 12px
 *   toggle    36×20px track, 16px knob · checkbox 16px
 *   input     36px tall, 13px text, 8px radius · button 36px (sm 32px)
 *
 * Controls stay real <input>/<select>/<button> elements so keyboard, screen readers and existing tests keep working.
 * Boolean rows render as a <label> wrapping the checkbox, so clicking anywhere on the row toggles it.
 */

const cx = (...parts) => parts.filter(Boolean).join(' ');

// ---------------------------------------------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------------------------------------------

/** One group of related settings. `flush` removes the body padding (rows bring their own). */
export function SettingsSectionCard({ icon: Icon, title, description, actions, children, className, bodyClassName, flush = false, id, tone = 'default', headingLevel = 3 }) {
  const autoId = useId();
  const headingId = `${id || autoId}-title`;
  const Heading = `h${headingLevel}`;
  const hasHeader = Boolean(title || Icon || actions);
  return (
    <section
      id={id}
      aria-labelledby={title ? headingId : undefined}
      className={cx(
        'tz-card rounded-2xl border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] min-w-0',
        tone === 'danger' ? 'border-rose-200' : 'border-slate-200/90',
        className,
      )}
    >
      {hasHeader && (
        <header className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3 sm:px-5">
          {Icon && (
            <span
              className={cx(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                tone === 'danger' ? 'border-rose-200 bg-rose-50 text-rose-600' : 'border-brand-purple-border/70 bg-brand-purple-bg text-theme-purple',
              )}
              aria-hidden="true"
            >
              <Icon className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-[12rem] flex-1">
            {title && (
              <Heading id={headingId} className="text-[14px] font-semibold leading-5 text-slate-900">
                {title}
              </Heading>
            )}
            {description && <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx(flush ? 'tz-card-body--flush' : 'tz-card-body px-4 pb-4 sm:px-5', !hasHeader && !flush && 'pt-4', bodyClassName)}>{children}</div>
    </section>
  );
}

/**
 * Responsive grid of cards: one column, two once the content area is at least 768px wide.
 *
 * layout="rows" (default): a row grid; cards in the same row share its height and cards may span both columns.
 * layout="columns": two independent columns (cards 1, 3, 5… left; 2, 4, 6… right), so a tall card never pushes the
 *   other column down. Below the breakpoint the column wrappers dissolve (display: contents) and CSS `order` keeps
 *   the original card order in the single column. Not for cards that span both columns.
 */
export function SettingsCardGrid({ children, className, columns = 2, layout = 'rows' }) {
  if (columns === 2 && layout === 'columns') {
    const cards = React.Children.toArray(children);
    const column = (side) => cards.map((card, i) => (i % 2 === side ? (
      <div key={card.key ?? i} className="min-w-0" style={{ order: i }}>{card}</div>
    ) : null));
    const columnClass = 'contents @3xl/cards:flex @3xl/cards:min-w-0 @3xl/cards:flex-col @3xl/cards:gap-4';
    return (
      <div className="@container/cards">
        <div className={cx('flex flex-col gap-4 @3xl/cards:grid @3xl/cards:grid-cols-2 @3xl/cards:items-start', className)}>
          <div className={columnClass}>{column(0)}</div>
          <div className={columnClass}>{column(1)}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="@container/cards">
      <div className={cx('grid grid-cols-1 items-start gap-4', columns === 2 && '@3xl/cards:grid-cols-2', className)}>{children}</div>
    </div>
  );
}

/** Stack of cards that always spans the full content width (tables, editors, previews). */
export function SettingsStack({ children, className }) {
  return <div className={cx('flex flex-col gap-4', className)}>{children}</div>;
}

// ---------------------------------------------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------------------------------------------

/** Divided list of rows inside a card. */
export function SettingsRows({ children, className }) {
  return <div className={cx('tz-rows divide-y divide-slate-100', className)}>{children}</div>;
}

/** Generic row: label + description on the left, any control on the right. Wraps under the label on narrow cards. */
export function SettingsRow({ label, description, info, control, children, htmlFor, className, align = 'center' }) {
  const LabelTag = htmlFor ? 'label' : 'span';
  return (
    <div className={cx('tz-row flex flex-wrap gap-x-4 gap-y-2 py-3', align === 'center' ? 'items-center' : 'items-start', className)}>
      <div className="min-w-[10rem] flex-1">
        <LabelTag htmlFor={htmlFor} className="flex items-center gap-1 text-[13px] font-medium leading-5 text-slate-800">
          {label}
          {info}
        </LabelTag>
        {description && <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>}
      </div>
      {control && <div className="flex max-w-full shrink-0 items-center gap-2">{control}</div>}
      {children && <div className="w-full">{children}</div>}
    </div>
  );
}

/**
 * Boolean setting row: the whole row is a <label> around a switch-styled checkbox.
 * `trailing` renders after the switch's label block but outside the label (e.g. "Change PIN"), and `children`
 * render underneath (dependent settings, shown indented).
 */
export function SettingsToggleRow({ label, description, info, checked, onChange, disabled, trailing, children, className, inputProps, testId, dense = false }) {
  // Explicit for/id: a label otherwise controls its FIRST labelable descendant, which would be the "i" help button.
  const autoId = useId();
  const inputId = inputProps?.id || `tz-switch-${autoId}`;
  return (
    <div className={cx('tz-row', className)} data-testid={testId}>
      <div className="flex items-center gap-3">
        <label
          htmlFor={inputId}
          className={cx(
            'flex min-w-0 flex-1 items-center gap-3',
            dense ? 'min-h-10 py-2' : 'min-h-12 py-3',
            disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
          )}
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1 text-[13px] font-medium leading-5 text-slate-800">
              {label}
              {info}
            </span>
            {description && <span className="mt-0.5 block text-xs leading-5 text-slate-500">{description}</span>}
          </span>
          <input
            type="checkbox"
            className="tz-switch"
            checked={!!checked}
            onChange={onChange}
            disabled={disabled}
            {...inputProps}
            id={inputId}
          />
        </label>
      </div>
      {/* Secondary action of this setting (e.g. "Set Payment Terms"): under the label so every switch stays aligned on the right. */}
      {trailing && <div className="-ml-2.5 -mt-2 flex flex-wrap items-center gap-2 pb-2">{trailing}</div>}
      {children && <div className="mb-3 space-y-0 border-l-2 border-slate-100 pl-3 sm:ml-1">{children}</div>}
    </div>
  );
}

/** Stand-alone switch (no row), e.g. in a card header. */
export function SettingsToggle({ checked, onChange, disabled, label, className, ...rest }) {
  return (
    <label className={cx('inline-flex items-center gap-2', disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer', className)}>
      {label && <span className="text-[13px] font-medium text-slate-800">{label}</span>}
      <input type="checkbox" className="tz-switch" checked={!!checked} onChange={onChange} disabled={disabled} {...rest} />
    </label>
  );
}

/** Checkbox for multi-select lists (several independent choices shown together). */
export function SettingsCheckbox({ label, description, checked, onChange, disabled, className, ...rest }) {
  return (
    <label className={cx('flex items-start gap-2.5 py-1.5', disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer', className)}>
      <input type="checkbox" className="tz-checkbox mt-0.5" checked={!!checked} onChange={onChange} disabled={disabled} {...rest} />
      <span className="min-w-0">
        <span className="block text-[13px] font-medium leading-5 text-slate-800">{label}</span>
        {description && <span className="block text-xs leading-5 text-slate-500">{description}</span>}
      </span>
    </label>
  );
}

/** Row that opens a nested page or dialog. */
export function SettingsNavigationRow({ icon: Icon, label, description, onClick, badge, active = false, className, ...rest }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'tz-nav-row group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40',
        active ? 'bg-brand-purple-bg' : 'hover:bg-slate-50',
        className,
      )}
      {...rest}
    >
      {Icon && (
        <span
          className={cx(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
            active ? 'border-brand-purple-border bg-white text-theme-purple' : 'border-slate-200 bg-slate-50 text-slate-600 group-hover:text-theme-purple',
          )}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cx('block truncate text-[13px] font-semibold leading-5', active ? 'text-theme-purple' : 'text-slate-800')}>{label}</span>
        {description && <span className="block truncate text-xs leading-5 text-slate-500">{description}</span>}
      </span>
      {badge}
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-slate-600" aria-hidden="true" />
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Inputs and buttons
// ---------------------------------------------------------------------------------------------------------------

export const settingsInputClass =
  'tz-input h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-[13px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-theme-purple focus:ring-2 focus:ring-theme-purple/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400';

export const SettingsInput = React.forwardRef(function SettingsInput({ className, ...props }, ref) {
  return <input ref={ref} className={cx(settingsInputClass, className)} {...props} />;
});

export const SettingsTextarea = React.forwardRef(function SettingsTextarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cx(settingsInputClass, 'h-auto min-h-[5rem] py-2 leading-5', className)} {...props} />;
});

export function SettingsSelect({ className, wrapperClassName, children, ...props }) {
  return (
    <div className={cx('relative inline-flex max-w-full', wrapperClassName)}>
      <select className={cx(settingsInputClass, 'tz-select cursor-pointer appearance-none pr-8 font-medium', className)} {...props}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
    </div>
  );
}

const BUTTON_VARIANTS = {
  primary: 'bg-theme-purple text-white hover:bg-theme-purple-dark border border-theme-purple shadow-[0_1px_2px_rgba(117,60,141,0.25)]',
  success: 'bg-theme-green text-white hover:bg-theme-green-dark border border-theme-green',
  secondary: 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-300',
  soft: 'bg-brand-purple-bg text-theme-purple hover:bg-purple-100 border border-brand-purple-border',
  ghost: 'bg-transparent text-slate-600 hover:bg-slate-100 border border-transparent',
  danger: 'bg-white text-rose-600 hover:bg-rose-50 border border-rose-200',
};

export function SettingsButton({ variant = 'secondary', size = 'md', icon: Icon, loading = false, className, children, type = 'button', disabled, ...props }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer',
        size === 'sm' ? 'h-8 px-3 text-xs' : 'h-9 px-4 text-[13px]',
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.secondary,
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

/** Footer of a form card: secondary actions left, Cancel/Save right; stacks full-width on phones. */
export function SettingsActionButtons({ onCancel, onSave, saveLabel = 'Save', cancelLabel = 'Cancel', saving = false, saveDisabled = false, saveType = 'button', extra, className }) {
  return (
    <div className={cx('flex flex-col-reverse gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-end', className)}>
      {extra && <div className="flex flex-wrap gap-2 sm:mr-auto">{extra}</div>}
      {onCancel && (
        <SettingsButton variant="secondary" onClick={onCancel} className="w-full sm:w-auto">
          {cancelLabel}
        </SettingsButton>
      )}
      {(onSave || saveType === 'submit') && (
        <SettingsButton variant="primary" type={saveType} onClick={onSave} loading={saving} disabled={saveDisabled} className="w-full sm:w-auto">
          {saveLabel}
        </SettingsButton>
      )}
    </div>
  );
}

/** Small "i" button that shows a help popover anchored to it (closes on outside click / Escape). */
export function SettingsInfo({ text, label = 'More information' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  if (!text) return null;
  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        title={text}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-theme-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 cursor-pointer"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span role="tooltip" className="absolute left-1/2 top-6 z-50 w-64 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl border border-slate-700 bg-slate-900 p-3 text-xs font-normal leading-5 text-slate-100 shadow-xl">
          {text}
        </span>
      )}
    </span>
  );
}

/** Search box used in the Settings sidebar, drawer and mobile list. */
export function SettingsSearch({ value, onChange, placeholder = 'Search settings', className, inputRef, onKeyDown }) {
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        aria-label="Search settings"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        className={cx(settingsInputClass, 'pl-9 pr-8 [&::-webkit-search-cancel-button]:hidden')}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          title="Clear search"
          aria-label="Clear search"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

/** Inline status message inside a card (info / success / warning / error). */
export function SettingsNotice({ tone = 'info', icon: Icon, title, children, action, className }) {
  const tones = {
    info: 'border-sky-200 bg-sky-50 text-sky-900',
    success: 'border-brand-green-border bg-brand-green-bg text-green-900',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
    error: 'border-rose-200 bg-rose-50 text-rose-900',
    neutral: 'border-slate-200 bg-slate-50 text-slate-700',
  };
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className={cx('flex items-start gap-3 rounded-xl border px-3.5 py-3 text-xs leading-5', tones[tone] || tones.info, className)}>
      {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Dialog used by Settings sub-pages (payment terms, reminder text, …). Bottom sheet on phones, centred card from
 * 640px. Escape and the backdrop close it; the body scrolls when taller than the screen.
 */
export function SettingsModal({ icon: Icon, title, description, onClose, children, footer, size = 'md', className }) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const width = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-lg', xl: 'sm:max-w-2xl', '2xl': 'sm:max-w-4xl' }[size] || 'sm:max-w-md';
  return (
    <div className="fixed inset-0 z-[9999] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" aria-label="Close dialog" tabIndex={-1} onClick={onClose} className="absolute inset-0 h-full w-full cursor-default bg-slate-950/50" />
      <div className={cx('relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white font-sans shadow-2xl sm:rounded-2xl', width, className)}>
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          {Icon && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-purple-bg text-theme-purple" aria-hidden="true">
              <Icon className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h3 id={titleId} className="text-sm font-semibold leading-8 text-slate-900">
              {title}
            </h3>
            {description && <p className="text-xs leading-5 text-slate-500">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="tz-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4 text-xs text-slate-700">{children}</div>
        {footer && <div className="border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}
