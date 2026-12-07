import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';

/**
 * DataPagination
 * Standardized Taxzilla pagination component with:
 * - Rows display ("Showing X to Y of Z [items]")
 * - Rows per page pills (10, 25, 50, 100, All)
 * - Navigation buttons (First, Prev, Page numbers with ellipses, Next, Last)
 * - Jump to page input
 * - Fully responsive across mobile, tablet, laptop, and desktop.
 */
export default function DataPagination({
  currentPage = 1,
  totalPages = 1,
  pageSize = 10,
  totalItems = 0,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  itemName = 'entries',
  isLoading = false,
  pageTotalSum = null,
  className = '',
}) {
  const [jumpPageInput, setJumpPageInput] = useState('');

  const displayStartRow = totalItems === 0 ? 0 : pageSize === 'all' ? 1 : (currentPage - 1) * Number(pageSize) + 1;
  const displayEndRow = pageSize === 'all' ? totalItems : Math.min(currentPage * Number(pageSize), totalItems);

  const getPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, '...', totalPages];
    }
    if (currentPage >= totalPages - 3) {
      return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }
    return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
  };

  const handleJumpPage = (e) => {
    e.preventDefault();
    const target = parseInt(jumpPageInput, 10);
    if (!isNaN(target) && target >= 1 && target <= totalPages) {
      onPageChange?.(target);
      setJumpPageInput('');
    }
  };

  return (
    <div
      className={`border-t border-slate-200 bg-slate-50/75 px-3 sm:px-4 py-3 flex flex-col sm:flex-row flex-wrap items-center justify-between gap-3 text-xs font-sans select-none ${className}`}
    >
      {/* Left: Summary Count */}
      <div className="flex items-center gap-2.5 flex-wrap justify-center sm:justify-start">
        {isLoading ? (
          <span className="inline-flex items-center gap-2">
            <span className="h-3.5 w-36 bg-slate-200/80 rounded animate-pulse inline-block" />
          </span>
        ) : (
          <span className="text-slate-600 font-medium">
            Showing <strong className="text-slate-900 font-bold">{displayStartRow}</strong> to{' '}
            <strong className="text-slate-900 font-bold">{displayEndRow}</strong> of{' '}
            <strong className="text-slate-900 font-bold">{totalItems}</strong> {itemName}
          </span>
        )}

        {pageTotalSum !== null && !isLoading && totalItems > 0 && (
          <span className="hidden md:inline-flex items-center gap-1.5 pl-3 border-l border-slate-300 text-[11px] text-slate-500">
            <span>Page Total:</span>
            <strong className="text-slate-800 font-bold">
              ₹ {Number(pageTotalSum).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </strong>
          </span>
        )}
      </div>

      {/* Center: Rows Per Page Selector */}
      {onPageSizeChange && (
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-center">
          <span className="text-slate-500 font-medium text-[11px]">Rows per page:</span>
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs">
            {pageSizeOptions.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => {
                  onPageSizeChange(sz);
                  onPageChange?.(1);
                }}
                className={`px-2 sm:px-2.5 py-1 text-xs font-semibold rounded-md transition cursor-pointer ${
                  pageSize === sz
                    ? 'bg-[#753c8d] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {sz}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onPageSizeChange('all');
                onPageChange?.(1);
              }}
              className={`px-2 sm:px-2.5 py-1 text-xs font-semibold rounded-md transition cursor-pointer ${
                pageSize === 'all'
                  ? 'bg-[#753c8d] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              All
            </button>
          </div>
        </div>
      )}

      {/* Right: Page Navigation Controls & Jump to Page */}
      {pageSize !== 'all' && totalPages > 1 && onPageChange && (
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-center">
          {/* First & Previous Page Buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => onPageChange(1)}
              title="First Page"
              className="p-1 sm:p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => onPageChange(Math.max(1, currentPage - 1))}
              title="Previous Page"
              className="p-1 sm:p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Numeric Page Buttons */}
          <div className="flex items-center gap-1">
            {getPageNumbers().map((num, idx) =>
              num === '...' ? (
                <span key={`ellipsis-${idx}`} className="px-1 text-slate-400 font-bold">
                  …
                </span>
              ) : (
                <button
                  key={num}
                  type="button"
                  onClick={() => onPageChange(num)}
                  className={`min-w-[26px] sm:min-w-[28px] h-6 sm:h-7 px-1.5 text-xs font-bold rounded-md transition cursor-pointer flex items-center justify-center ${
                    currentPage === num
                      ? 'bg-[#753c8d] text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {num}
                </button>
              )
            )}
          </div>

          {/* Next & Last Page Buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
              title="Next Page"
              className="p-1 sm:p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => onPageChange(totalPages)}
              title="Last Page"
              className="p-1 sm:p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Jump To Page Box */}
          <form onSubmit={handleJumpPage} className="flex items-center gap-1 pl-1.5 sm:pl-2 border-l border-slate-300">
            <span className="text-slate-500 text-[11px]">Go to:</span>
            <input
              type="number"
              min="1"
              max={totalPages}
              value={jumpPageInput}
              onChange={(e) => setJumpPageInput(e.target.value)}
              placeholder={String(currentPage)}
              className="w-10 sm:w-11 text-center bg-white border border-slate-300 rounded px-1 py-0.5 sm:py-1 text-xs font-bold text-slate-800 outline-none focus:border-[#753c8d]"
            />
            <button
              type="submit"
              className="px-1.5 sm:px-2 py-0.5 sm:py-1 text-[11px] font-bold bg-slate-200 hover:bg-slate-300 text-slate-700 rounded transition cursor-pointer"
            >
              Go
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
