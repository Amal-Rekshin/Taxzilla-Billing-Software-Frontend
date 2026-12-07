import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const GAP = 6;
const EDGE = 8;

/**
 * Action menu rendered in a portal on document.body with fixed positioning, so table cells, cards and scroll
 * containers (overflow: hidden/auto) cannot clip it. It opens below its button, or above when there is no room,
 * stays inside the viewport, follows the button while the page scrolls, and closes on an outside click or tap,
 * Escape, Tab or when an item is chosen. Arrow keys, Home and End move between items.
 */
export default function FloatingMenu({ anchorRef, open, onClose, label, width = 240, children, testId }) {
  const menuRef = useRef(null);
  const [pos, setPos] = useState(null);

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    const menu = menuRef.current;
    if (!anchor || !menu) return;
    const r = anchor.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const w = Math.min(width, vw - EDGE * 2);
    const h = menu.offsetHeight || 0;
    let left = r.right - w; // right-aligned with the button
    left = Math.max(EDGE, Math.min(left, vw - w - EDGE));
    const below = r.bottom + GAP;
    const above = r.top - GAP - h;
    const top = below + h <= vh - EDGE || above < EDGE ? Math.min(below, Math.max(EDGE, vh - EDGE - h)) : above;
    setPos({ top, left, width: w });
  }, [anchorRef, width]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => {
      if (menuRef.current?.contains(e.target) || anchorRef.current?.contains(e.target)) return;
      onClose();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        anchorRef.current?.focus?.();
      }
    };
    let frame = 0;
    const follow = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    document.addEventListener('mousedown', onPointer, true);
    document.addEventListener('touchstart', onPointer, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', follow);
    window.addEventListener('scroll', follow, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('mousedown', onPointer, true);
      document.removeEventListener('touchstart', onPointer, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', follow);
      window.removeEventListener('scroll', follow, true);
    };
  }, [open, onClose, place, anchorRef]);

  // Focus the first enabled item when the menu opens.
  useEffect(() => {
    if (!open || !pos) return;
    const first = menuRef.current?.querySelector('[role="menuitem"]:not([disabled])');
    first?.focus?.({ preventScroll: true });
  }, [open, pos === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMenuKeyDown = (e) => {
    const items = Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || []);
    if (items.length === 0) return;
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1].focus();
    } else if (e.key === 'Tab') {
      onClose();
    }
  };

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={label}
      data-testid={testId}
      onKeyDown={onMenuKeyDown}
      style={{
        position: 'fixed',
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        width: pos?.width ?? width,
        visibility: pos ? 'visible' : 'hidden',
      }}
      className="z-[60] max-h-[min(70vh,28rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 text-left shadow-xl print:hidden"
    >
      {children}
    </div>,
    document.body
  );
}

/**
 * One menu entry. A disabled entry stays visible with the reason under its label (readable on touch screens, where
 * tooltips do not exist).
 */
export function FloatingMenuItem({ icon: Icon, label, onSelect, disabled = false, reason, busy = false, tone = 'default', testId }) {
  const color = tone === 'danger' ? 'text-rose-600' : 'text-slate-700';
  return (
    <button
      type="button"
      role="menuitem"
      data-testid={testId}
      disabled={disabled || busy}
      aria-disabled={disabled || busy}
      title={disabled && reason ? reason : undefined}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled && !busy) onSelect?.();
      }}
      className={`w-full flex items-start gap-2.5 px-3 py-2.5 min-h-11 text-left text-sm ${color} hover:bg-slate-50 focus:bg-slate-50 focus:outline-none cursor-pointer disabled:cursor-not-allowed disabled:hover:bg-transparent`}
    >
      {busy ? (
        <Loader2 className="w-4 h-4 mt-0.5 shrink-0 animate-spin text-slate-500" aria-hidden="true" />
      ) : (
        Icon && <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${disabled ? 'text-slate-300' : 'text-slate-500'}`} aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1">
        <span className={`block font-medium leading-5 ${disabled ? 'text-slate-400' : ''}`}>{label}</span>
        {disabled && reason && <span className="block text-[11px] leading-snug text-slate-500 mt-0.5">{reason}</span>}
      </span>
    </button>
  );
}

export function FloatingMenuDivider() {
  return <div role="separator" className="my-1 border-t border-slate-100" />;
}
