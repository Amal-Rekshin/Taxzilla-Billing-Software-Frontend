import React from 'react';

export function WidgetSkeleton({ variant = 'card', rows = 4, className = '' }) {
  if (variant === 'kpi') {
    return (
      <div className={`p-4 bg-white rounded-xl border border-slate-200 shadow-xs animate-pulse ${className}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="h-3.5 w-24 bg-slate-200 rounded"></div>
          <div className="h-6 w-6 bg-slate-200 rounded-full"></div>
        </div>
        <div className="h-7 w-32 bg-slate-300 rounded mb-2"></div>
        <div className="h-3.5 w-20 bg-slate-200 rounded"></div>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className={`p-4 bg-white rounded-xl border border-slate-200 shadow-xs animate-pulse ${className}`}>
        <div className="flex items-center justify-between mb-4">
          <div className="h-4 w-32 bg-slate-200 rounded"></div>
          <div className="h-4 w-16 bg-slate-200 rounded"></div>
        </div>
        <div className="space-y-3">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
              <div className="space-y-1.5 flex-1 pr-4">
                <div className="h-3.5 w-3/4 bg-slate-200 rounded"></div>
                <div className="h-3 w-1/2 bg-slate-100 rounded"></div>
              </div>
              <div className="h-4 w-16 bg-slate-200 rounded"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`p-4 bg-white rounded-xl border border-slate-200 shadow-xs animate-pulse ${className}`}>
      <div className="h-4 w-28 bg-slate-200 rounded mb-4"></div>
      <div className="h-28 w-full bg-slate-100 rounded"></div>
    </div>
  );
}
