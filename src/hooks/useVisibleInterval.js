import { useEffect, useRef } from 'react';

/**
 * Runs `callback` every `delayMs` while the tab is visible. A hidden tab makes no calls; when it becomes visible again
 * the callback runs at once if at least one interval has passed since the last run. Pass `delayMs` null/0 to stop.
 * The caller does its own first load (this hook only repeats it).
 */
export default function useVisibleInterval(callback, delayMs) {
  const callbackRef = useRef(callback);
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!delayMs) return undefined;
    let lastRun = Date.now();
    const run = () => {
      lastRun = Date.now();
      callbackRef.current();
    };
    const tick = () => {
      if (!document.hidden) run();
    };
    const onVisible = () => {
      if (!document.hidden && Date.now() - lastRun >= delayMs) run();
    };
    const timer = setInterval(tick, delayMs);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [delayMs]);
}
