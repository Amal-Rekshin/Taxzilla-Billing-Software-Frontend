import { useEffect, useState } from 'react';
import { formatSubDayCountdown, parseExpiryTargetMs } from '../../utils/expiryCountdown';

/**
 * Renders a live sub-day countdown (hours, minutes, seconds) until the given expiry date/timestamp.
 * Re-renders once per second, at the moment the displayed second changes, and stops at expiry. (It used to
 * re-render on every animation frame, ~60 times a second for as long as the page stayed open.)
 */
export default function LiveExpiryCountdown({
  target,
  daysRemaining = 0,
  suffix = '',
  expiredLabel = 'Expired',
  className = '',
}) {
  const targetMs = parseExpiryTargetMs(target, daysRemaining);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (targetMs === null || typeof window === 'undefined') return undefined;
    let timerId = null;

    const schedule = () => {
      const current = Date.now();
      setNowMs(current);
      const remaining = targetMs - current;
      if (remaining <= 0) return;
      // The label floors to whole seconds, so it changes when `remaining` drops below the current whole second:
      // (remaining % 1000) + 1 ms from now (1..1000 ms).
      const untilNextSecond = (remaining % 1000) + 1;
      timerId = window.setTimeout(schedule, untilNextSecond);
    };

    schedule();
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [targetMs]);

  const remainingMs = targetMs === null ? 0 : Math.max(0, targetMs - nowMs);
  const label = targetMs !== null && remainingMs <= 0 ? expiredLabel : formatSubDayCountdown(remainingMs);

  return (
    <span data-testid="live-expiry-countdown" className={`font-mono tabular-nums ${className}`}>
      {label}
      {remainingMs > 0 ? suffix : ''}
    </span>
  );
}
