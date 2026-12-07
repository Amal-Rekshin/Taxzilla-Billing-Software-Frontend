import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export function ErrorState({
  message = 'Failed to load widget data',
  onRetry = null,
  className = '',
}) {
  return (
    <div className={`flex flex-col items-center justify-center p-6 text-center text-rose-600 bg-rose-50/50 rounded-xl ${className}`}>
      <AlertCircle className="w-8 h-8 mb-2 text-rose-500" />
      <p className="text-sm font-semibold text-rose-800">{message}</p>
      <p className="text-xs text-rose-500 mt-1">Check your connection or permissions and try again.</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 transition cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}
