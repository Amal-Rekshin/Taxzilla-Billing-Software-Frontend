/**
 * Phase 0 frontend observability: Core Web Vitals (LCP, FCP, CLS, INP, TTFB),
 * route navigation timings, and React <Profiler> commit durations.
 * Disabled in normal production builds unless VITE_ENABLE_PERF_MONITOR === 'true'.
 */

const MAX_RECORDS = 500;

const PERF_ENABLED = import.meta.env.VITE_ENABLE_PERF_MONITOR === 'true';

export const isPerfMonitorEnabled = () => PERF_ENABLED;

function ensureStore() {
  if (!isPerfMonitorEnabled() || typeof window === 'undefined') return null;
  if (!window.__TAXZILLA_PERF__) {
    window.__TAXZILLA_PERF__ = {
      startedAt: performance.now(),
      webVitals: {
        TTFB: null,
        FCP: null,
        LCP: null,
        CLS: 0,
        INP: null,
      },
      longTasks: [],
      navigations: [],
      renders: [],
      routeSummary: {},
    };
  }
  return window.__TAXZILLA_PERF__;
}

function recordSummary(routeId, phase, actualDuration, baseDuration) {
  const store = ensureStore();
  if (!store) return;
  const entry = store.routeSummary[routeId] || {
    route: routeId,
    mounts: 0,
    updates: 0,
    mountMs: 0,
    totalRenderMs: 0,
    maxRenderMs: 0,
    maxBaseMs: 0,
  };
  if (phase === 'mount') {
    entry.mounts += 1;
    entry.mountMs += actualDuration;
  } else {
    entry.updates += 1;
  }
  entry.totalRenderMs += actualDuration;
  if (actualDuration > entry.maxRenderMs) entry.maxRenderMs = actualDuration;
  if (baseDuration > entry.maxBaseMs) entry.maxBaseMs = baseDuration;
  store.routeSummary[routeId] = entry;
}

export function onRouteProfilerRender(id, phase, actualDuration, baseDuration, startTime, commitTime) {
  const store = ensureStore();
  if (!store) return;
  if (store.renders.length >= MAX_RECORDS) {
    store.renders.shift();
  }
  store.renders.push({
    id,
    phase,
    actualDuration: Number(actualDuration.toFixed(2)),
    baseDuration: Number(baseDuration.toFixed(2)),
    startTime: Number(startTime.toFixed(2)),
    commitTime: Number(commitTime.toFixed(2)),
  });
  recordSummary(id, phase, actualDuration, baseDuration);
}

export function recordRouteNavigation(route, durationMs) {
  const store = ensureStore();
  if (!store) return;
  if (store.navigations.length >= MAX_RECORDS) {
    store.navigations.shift();
  }
  store.navigations.push({
    route,
    durationMs: Number(durationMs.toFixed(2)),
    timestamp: Date.now(),
  });
}

let initialized = false;

export function initWebVitalsMonitor() {
  if (initialized || !isPerfMonitorEnabled() || typeof window === 'undefined') return;
  initialized = true;
  const store = ensureStore();
  if (!store) return;

  try {
    const navEntries = performance.getEntriesByType?.('navigation') || [];
    if (navEntries.length > 0) {
      const nav = navEntries[0];
      store.webVitals.TTFB = Number((nav.responseStart - nav.requestStart).toFixed(2));
    }
  } catch {
    // Ignore unsupported navigation timing APIs
  }

  if (typeof PerformanceObserver === 'undefined') return;

  const observe = (entryType, handler, extraOpts = {}) => {
    try {
      const supported = PerformanceObserver.supportedEntryTypes || [];
      if (!supported.includes(entryType)) return;
      const obs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          handler(entry);
        }
      });
      obs.observe({ type: entryType, buffered: true, ...extraOpts });
    } catch {
      // Ignore unsupported observer types
    }
  };

  observe('paint', (entry) => {
    if (entry.name === 'first-contentful-paint') {
      store.webVitals.FCP = Number(entry.startTime.toFixed(2));
    }
  });

  observe('largest-contentful-paint', (entry) => {
    store.webVitals.LCP = Number(entry.startTime.toFixed(2));
  });

  let clsValue = 0;
  observe('layout-shift', (entry) => {
    if (!entry.hadRecentInput) {
      clsValue += entry.value;
      store.webVitals.CLS = Number(clsValue.toFixed(4));
    }
  });

  observe(
    'event',
    (entry) => {
      if (entry.interactionId && (store.webVitals.INP === null || entry.duration > store.webVitals.INP)) {
        store.webVitals.INP = Number(entry.duration.toFixed(2));
      }
    },
    { durationThreshold: 16 }
  );

  observe('longtask', (entry) => {
    if (store.longTasks.length >= MAX_RECORDS) store.longTasks.shift();
    store.longTasks.push({
      startTime: Number(entry.startTime.toFixed(2)),
      duration: Number(entry.duration.toFixed(2)),
    });
  });
}
