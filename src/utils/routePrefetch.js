/**
 * Item 12: start downloading a section's code when the pointer or focus reaches its menu entry, so the click shows the
 * page instead of a loading flash. Each section is fetched at most once; a failed fetch may be retried later.
 */
const routes = new Map();
const started = new Set();

const keyOf = (route) => String(route || '').trim().replace(/^\/+/, '').split(/[/?#]/)[0].toLowerCase();

export function registerRoutePrefetch(keys, load) {
  keys.forEach((k) => routes.set(keyOf(k), load));
}

export function prefetchRoute(route) {
  const key = keyOf(route);
  const load = routes.get(key);
  if (!load || started.has(load)) return false;
  started.add(load);
  Promise.resolve().then(load).catch(() => started.delete(load));
  return true;
}

/** Tests only. */
export function resetRoutePrefetch() {
  routes.clear();
  started.clear();
}
