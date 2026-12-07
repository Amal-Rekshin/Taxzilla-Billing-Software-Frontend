// Keeps the dashboard numbers in step with document changes made elsewhere in the app.
// Every sales change (payment received, invoice cancelled, deleted, edited, return created …) is announced by
// salesStorage as `taxzilla_sales_data_updated`. The dashboard widgets are cached for 45 s, so without this they
// would show the old receivables / sales totals until the cache expired. Invalidation marks them stale: mounted
// widgets refetch now, the others refetch the next time the dashboard opens. Bursts (a sync emits several events)
// collapse into one invalidation.
// A background sync ('all' / 'payments') announces itself with the same event although nobody changed anything. Right
// after sign-in that reloaded every widget it had just loaded, so a sync alone only refreshes widgets older than 30 s.
// The first sync after a real change still refreshes everything.

export const DASHBOARD_REFRESH_EVENTS = ['taxzilla_sales_data_updated'];

const SYNC_KEYS = new Set(['all', 'payments']);
const FRESH_MS = 30_000;

// A widget that is still loading is left alone: invalidating it would cancel the request and send it again.
const isStale = ({ state }) =>
  state?.fetchStatus !== 'fetching' && Date.now() - (state?.dataUpdatedAt || 0) > FRESH_MS;

export function registerDashboardInvalidation(queryClient, { target = window, delayMs = 250 } = {}) {
  if (!queryClient || !target?.addEventListener) return () => {};
  let timer = null;
  let refreshAll = false;
  let changedSinceSync = false;
  const onChange = (event) => {
    const isSync = SYNC_KEYS.has(event?.detail?.key);
    if (!isSync || changedSinceSync) refreshAll = true;
    changedSinceSync = !isSync;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const filters = { queryKey: ['dashboard'] };
      if (!refreshAll) filters.predicate = isStale;
      refreshAll = false;
      queryClient.invalidateQueries(filters);
    }, delayMs);
  };
  DASHBOARD_REFRESH_EVENTS.forEach((e) => target.addEventListener(e, onChange));
  return () => {
    if (timer) clearTimeout(timer);
    DASHBOARD_REFRESH_EVENTS.forEach((e) => target.removeEventListener(e, onChange));
  };
}
