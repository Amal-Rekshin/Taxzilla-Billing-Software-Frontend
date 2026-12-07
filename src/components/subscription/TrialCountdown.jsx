import React from 'react';
import { Clock } from 'lucide-react';

/**
 * Displays the server-calculated remaining trial days indicator.
 */
export default function TrialCountdown({ daysRemaining = 0, className = '' }) {
  const days = Math.max(0, Number(daysRemaining) || 0);
  const label =
    days === 0
      ? 'Your free trial expires today.'
      : days === 1
        ? 'Your free trial expires in 1 day.'
        : `Your free trial expires in ${days} days.`;

  return (
    <span
      data-testid="trial-countdown"
      className={`inline-flex items-center gap-1.5 font-semibold ${className}`}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}
