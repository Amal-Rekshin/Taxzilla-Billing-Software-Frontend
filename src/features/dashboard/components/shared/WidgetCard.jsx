import React from 'react';
import { WidgetSkeleton } from './WidgetSkeleton';
import { ErrorState } from './ErrorState';
import { EmptyState } from './EmptyState';

/**
 * Universal Dashboard Widget Card Wrapper (Section 6 Rule 1).
 * Handles skeleton loading, error with retry, empty state, and loaded content.
 */
export function WidgetCard({
  title,
  subtitle,
  icon: Icon,
  headerAction,
  headerRight,
  query,
  isLoading = query ? query.isLoading : false,
  isError = query ? query.isError : false,
  error = query ? query.error : null,
  onRetry = query ? query.refetch : null,
  isEmpty = false,
  emptyMessage = 'No data available',
  emptyDescription = '',
  emptyActionLabel = '',
  onEmptyAction = null,
  emptyIcon = undefined,
  skeletonVariant = 'table',
  skeletonRows = 4,
  className = '',
  children,
}) {
  const action = headerAction || headerRight;

  return (
    <div className={`bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col ${className}`}>
      {/* Widget Header */}
      {(title || action) && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/50 min-h-[52px]">
          <div className="flex items-center gap-2.5 min-w-0">
            {Icon && <Icon className="w-4 h-4 text-brand-purple shrink-0" />}
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider truncate">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-400 font-normal truncate mt-0.5">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="shrink-0 ml-2">{action}</div>}
        </div>
      )}

      {/* Widget Body */}
      <div className="p-4 flex-1 flex flex-col min-h-0">
        {isLoading ? (
          <WidgetSkeleton variant={skeletonVariant} rows={skeletonRows} className="border-0 shadow-none p-0" />
        ) : isError ? (
          <ErrorState
            message={error?.response?.data?.message || error?.message || 'Failed to load widget'}
            onRetry={onRetry}
            className="flex-1 my-auto min-h-[220px]"
          />
        ) : isEmpty ? (
          <EmptyState
            message={emptyMessage}
            description={emptyDescription}
            actionLabel={emptyActionLabel}
            onAction={onEmptyAction}
            icon={emptyIcon}
            className="flex-1 my-auto min-h-[220px]"
          />
        ) : (
          children
        )}
      </div>
    </div>
  );
}
