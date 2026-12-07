import React from 'react';
import { Inbox } from 'lucide-react';

export function EmptyState({
  message = 'No data available',
  description = '',
  actionLabel = '',
  onAction = null,
  icon: Icon = Inbox,
  className = '',
}) {
  return (
    <div className={`flex flex-col items-center justify-center p-3 text-center text-slate-500 ${className}`}>
      <div className="w-8 h-8 mb-1.5 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
        <Icon className="w-4 h-4" />
      </div>
      <p className="text-sm font-medium text-slate-700">{message}</p>
      {description && <p className="text-xs text-slate-400 mt-0.5">{description}</p>}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-3 px-3 py-1.5 text-xs font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark transition cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
