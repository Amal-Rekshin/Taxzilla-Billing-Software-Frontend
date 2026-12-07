import { Filter } from 'lucide-react';
import { ResizeHandle } from '../../hooks/useTableResize';
import { TableSortIcon } from '../../hooks/useTableSort';
import CommonTableColumnFilter from './CommonTableColumnFilter';

/**
 * ResizableTh
 * Universal Table Header component providing:
 * 1. Interactive column width resizing with drag handles
 * 2. 3-way column sorting with TableSortIcon
 * 3. Integrated column filtering using CommonTableColumnFilter
 */
export default function ResizableTh({
  colKey,
  children,
  width,
  minWidth = 70,
  onResizeStart,

  // Sorting props (optional)
  sortConfig,
  onSort,

  // Filtering props (optional)
  filterType = 'text',
  options = [],
  currentFilter,
  isFilterActive = false,
  activeFilterCol,
  onOpenFilter,
  onCloseFilter,
  onApplyFilter,
  onClearFilter,
  
  // Appearance props
  align = 'left', // 'left' | 'right' | 'center'
  className = '',
  style = {},
  disableResize = false,
}) {
  const isFiltered = Boolean(
    isFilterActive ||
      (currentFilter &&
        (currentFilter.value ||
          currentFilter.min !== undefined ||
          (currentFilter.selectedValues && currentFilter.selectedValues.length > 0)))
  );

  const alignClass =
    align === 'right'
      ? 'justify-end text-right'
      : align === 'center'
      ? 'justify-center text-center'
      : 'justify-start text-left';

  const textAlignClass =
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';

  return (
    <th
      style={{
        width: width ? `${width}px` : undefined,
        minWidth: width ? `${width}px` : `${minWidth}px`,
        ...style,
      }}
      className={`py-2.5 px-3 border-r border-slate-200 relative group font-semibold text-slate-600 text-xs select-none ${textAlignClass} ${className}`}
    >
      <div className={`flex items-center gap-1 w-full ${alignClass}`}>
        {/* Sortable Header Label */}
        {onSort ? (
          <span
            onClick={() => onSort(colKey)}
            className="cursor-pointer truncate hover:text-slate-900 transition flex items-center gap-1 select-none"
            title={`Sort by ${typeof children === 'string' ? children : colKey}`}
          >
            <span className="truncate">{children}</span>
            {sortConfig && <TableSortIcon sortConfig={sortConfig} colKey={colKey} />}
          </span>
        ) : (
          <span className="truncate">{children}</span>
        )}

        {/* Filter Trigger Button */}
        {onOpenFilter && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenFilter(colKey);
            }}
            title={`Filter by ${typeof children === 'string' ? children : colKey}`}
            className={`p-0.5 rounded hover:bg-slate-200 transition cursor-pointer shrink-0 ml-0.5 ${
              isFiltered ? 'text-blue-600 bg-blue-50' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Filter className={`w-3 h-3 ${isFiltered ? 'fill-blue-600 text-blue-600' : ''}`} />
          </button>
        )}
      </div>

      {/* Filter Popover */}
      {activeFilterCol === colKey && onApplyFilter && (
        <CommonTableColumnFilter
          columnKey={colKey}
          title={typeof children === 'string' ? children : colKey}
          filterType={filterType}
          options={options}
          currentFilter={
            typeof currentFilter === 'object'
              ? currentFilter
              : { category: filterType === 'date' ? 'Equal To' : 'Contains', value: currentFilter || '' }
          }
          onApply={onApplyFilter}
          onClear={onClearFilter}
          onClose={onCloseFilter}
        />
      )}

      {/* Resize Handle */}
      {!disableResize && onResizeStart && (
        <ResizeHandle onMouseDown={(e) => onResizeStart(colKey, e, minWidth)} />
      )}
    </th>
  );
}
