import React, { useCallback, useRef, useState } from 'react';

/**
 * Custom hook to enable interactive column width resizing across table headers.
 * 
 * Supports:
 * - Real-time drag resizing
 * - Minimum and maximum width constraints
 * - Local storage caching per tableId (optional)
 * - Double-click to reset column width
 */
export function useTableResize(initialWidths = {}, tableId = null, minWidth = 70) {
  const [colWidths, setColWidths] = useState(() => {
    if (tableId && typeof window !== 'undefined') {
      try {
        const saved = sessionStorage.getItem(`taxzilla_col_widths_${tableId}`);
        if (saved) {
          return { ...initialWidths, ...JSON.parse(saved) };
        }
      } catch (e) {
        // ignore storage parse errors
      }
    }
    return initialWidths;
  });

  const resizingRef = useRef(null);

  // Save to sessionStorage when widths change (if tableId is provided)
  const saveWidths = useCallback(
    (widths) => {
      if (tableId && typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(`taxzilla_col_widths_${tableId}`, JSON.stringify(widths));
        } catch (e) {
          // ignore
        }
      }
    },
    [tableId]
  );

  const handleResizeStart = useCallback(
    (colKey, e, customMinWidth = minWidth) => {
      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      const thEl = e.currentTarget.closest('th');
      const startWidth = colWidths[colKey] || (thEl ? thEl.offsetWidth : 120);

      const lowerBound = Math.min(customMinWidth, 40);
      resizingRef.current = { colKey, startX, startWidth, minWidth: lowerBound };

      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const handleMouseMove = (moveEvent) => {
        const active = resizingRef.current;
        if (!active) return;
        const delta = moveEvent.clientX - active.startX;
        const newWidth = Math.max(active.minWidth, active.startWidth + delta);
        // Read the column now: React runs this updater at the next render, by which time mouseup may have cleared the ref.
        const resizedKey = active.colKey;

        setColWidths((prev) => ({ ...prev, [resizedKey]: newWidth }));
      };

      const handleMouseUp = () => {
        if (resizingRef.current) {
          setColWidths((prev) => {
            saveWidths(prev);
            return prev;
          });
        }
        resizingRef.current = null;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    },
    [colWidths, minWidth, saveWidths]
  );

  const getColStyle = useCallback(
    (colKey, defaultMinWidth = minWidth) => {
      const w = colWidths[colKey];
      return {
        width: w ? `${w}px` : undefined,
        minWidth: w ? `${w}px` : (defaultMinWidth ? `${defaultMinWidth}px` : undefined),
      };
    },
    [colWidths, minWidth]
  );

  const resetColWidth = useCallback(
    (colKey) => {
      setColWidths((prev) => {
        const next = { ...prev };
        if (initialWidths[colKey]) {
          next[colKey] = initialWidths[colKey];
        } else {
          delete next[colKey];
        }
        saveWidths(next);
        return next;
      });
    },
    [initialWidths, saveWidths]
  );

  const resetAllWidths = useCallback(() => {
    setColWidths(initialWidths);
    saveWidths(initialWidths);
  }, [initialWidths, saveWidths]);

  return {
    colWidths,
    setColWidths,
    handleResizeStart,
    resetColWidth,
    resetAllWidths,
    getColStyle,
  };
}

/**
 * Universal Resize Handle element placed at the right border of a <th>
 */
export function ResizeHandle({ onMouseDown, onDoubleClick, className = '' }) {
  return (
    <div
      onMouseDown={onMouseDown}
      onDoubleClick={onDoubleClick}
      title="Drag to resize, double-click to reset"
      className={`absolute right-0 top-0 bottom-0 w-2.5 cursor-col-resize select-none flex items-center justify-center group/resize z-20 hover:bg-blue-500/20 active:bg-blue-600/30 transition-colors ${className}`}
    >
      <div className="w-[1.5px] h-3.5 bg-slate-300 group-hover/resize:bg-blue-500 group-hover/resize:h-full transition-all" />
    </div>
  );
}

export default useTableResize;
