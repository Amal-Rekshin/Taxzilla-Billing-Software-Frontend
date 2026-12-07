import React from 'react';
import { ArrowRight, Lock } from 'lucide-react';

/**
 * Module-level banner explaining that operational pages are in Read-Only Mode while keeping search/view active.
 */
export default function ReadOnlyModeBanner({ onUpgrade, message }) {
  return (
    <div
      role="alert"
      data-testid="read-only-mode-banner"
      className="bg-amber-50/95 border-b border-amber-200/90 px-4 py-2 flex items-center justify-between text-xs text-amber-900 shadow-2xs shrink-0 z-20"
    >
      <div className="flex items-center gap-2 min-w-0">
        <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span className="truncate">
          <strong className="font-bold">Access temporarily limited:</strong>{' '}
          {message || 'Your current plan does not allow editing. Please choose a plan to continue using all features.'}
        </span>
      </div>
      {typeof onUpgrade === 'function' && (
        <button
          type="button"
          onClick={onUpgrade}
          className="ml-3 shrink-0 inline-flex items-center gap-1 font-bold text-[#753C8D] hover:text-[#5e2e73] hover:underline cursor-pointer text-xs"
        >
          <span>Choose Plan</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
