/**
 * Sales / Purchase lists for a firm filter other than the active firm: "All Firms" (X-Business-Id: ALL) or one other
 * accessible firm (X-Business-Id: <id>). The active firm's lists stay in salesStorage; these never write into it, so
 * numbering, drafts, party balances and the other modules that read salesStorage keep seeing only the active firm.
 *
 * The backend filters on the server: BusinessTenantFilter validates the firm (or, for ALL, builds the set of firms
 * the caller may read, per role and per-firm permission) and each list service restricts its query to it.
 */
import { apiRequest } from '../services/api';
import { fetchAllPages, unwrapListResponse } from './paginationUtils';
import salesStorage, {
  deduplicateRecords,
  filterEntriesForCurrentUser,
  mapBackendExpenseToFrontend,
  mapBackendJobWorkToFrontend,
  mapBackendPaymentInToFrontend,
  mapBackendPaymentOutToFrontend,
  mapBackendTransactionToFrontend,
} from './salesStorage';

const PAGE = 'size=500';

/** salesStorage collection key -> list endpoint and row mapper (the same mappers the active-firm sync uses). */
export const FIRM_SCOPED_SOURCES = {
  invoices: { path: `/sales/invoices?${PAGE}`, map: mapBackendTransactionToFrontend },
  estimates: { path: `/sales/estimates?${PAGE}`, map: mapBackendTransactionToFrontend },
  proformas: { path: `/sales/proformas?${PAGE}`, map: mapBackendTransactionToFrontend },
  saleOrders: { path: `/sales/orders?${PAGE}`, map: mapBackendTransactionToFrontend },
  deliveryChallans: { path: `/sales/challans?${PAGE}`, map: mapBackendTransactionToFrontend },
  saleReturns: { path: `/sales/returns?${PAGE}`, map: mapBackendTransactionToFrontend },
  jobWorkOut: { path: `/sales/job-work-outs?${PAGE}`, map: mapBackendJobWorkToFrontend, raw: true },
  purchaseBills: { path: `/purchases/bills?${PAGE}`, map: mapBackendTransactionToFrontend },
  purchaseOrders: { path: `/purchases/orders?${PAGE}`, map: mapBackendTransactionToFrontend },
  purchaseReturns: { path: `/purchases/returns?${PAGE}`, map: mapBackendTransactionToFrontend },
  paymentsIn: { path: `/payments?direction=IN&${PAGE}`, map: mapBackendPaymentInToFrontend, raw: true },
  paymentsOut: { path: `/payments?direction=OUT&${PAGE}`, map: mapBackendPaymentOutToFrontend, raw: true },
  expenses: { path: `/expenses?${PAGE}`, map: mapBackendExpenseToFrontend, raw: true },
};

const TTL_MS = 15_000;
const cache = new Map(); // `${key}|${scope}` -> { at, data, promise }

/**
 * Removes duplicate rows inside each firm only. Document numbers repeat across firms (each firm has its own INV-001),
 * so the document-number rule of deduplicateRecords must never compare rows of different firms.
 */
export function deduplicatePerFirm(rows, byIdOnly = false) {
  const groups = new Map();
  rows.forEach((r) => {
    const firm = String(r?.businessId || '');
    if (!groups.has(firm)) groups.set(firm, []);
    groups.get(firm).push(r);
  });
  const out = [];
  groups.forEach((list) => {
    if (byIdOnly) {
      const seen = new Set();
      list.forEach((r) => {
        const k = r?.id ? `id:${r.id}` : null;
        if (k && seen.has(k)) return;
        if (k) seen.add(k);
        out.push(r);
      });
    } else {
      out.push(...deduplicateRecords(list));
    }
  });
  return out;
}

function toRows(key, response) {
  const source = FIRM_SCOPED_SOURCES[key];
  const list = unwrapListResponse(response);
  // `sourceKey` names the collection a row came from (pages that show several collections group by it).
  const mapped = list.filter(Boolean).map((row) => ({ ...source.map(row), sourceKey: key }));
  return filterEntriesForCurrentUser(deduplicatePerFirm(mapped, Boolean(source.raw)));
}

/**
 * Rows of one collection for a firm scope ('ALL' or a firm ID). Concurrent and recent (15 s) calls share one
 * request; `force` skips the recent copy. Follows pages when the server returns multiple pages.
 */
export function fetchFirmScopedCollection(key, scope, { force = false } = {}) {
  const source = FIRM_SCOPED_SOURCES[key];
  if (!source) return Promise.reject(new Error(`No firm-filtered list for "${key}"`));
  if (!scope) return Promise.reject(new Error('A firm scope is required'));
  const cacheKey = `${key}|${scope}`;
  const hit = cache.get(cacheKey);
  if (hit?.promise) return hit.promise;
  if (!force && hit?.data && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.data);

  const headers = { 'X-Business-Id': String(scope) };
  const promise = fetchAllPages(({ page }) =>
    apiRequest(page === 0 ? source.path : `${source.path}&page=${page}`, { headers })
  )
    .then((res) => {
      const data = toRows(key, res);
      // Only keep the result if nothing invalidated the cache while it loaded (a save, a firm switch, a sign-out).
      if (cache.get(cacheKey)?.promise === promise) cache.set(cacheKey, { at: Date.now(), data });
      return data;
    })
    .catch((err) => {
      if (cache.get(cacheKey)?.promise === promise) cache.delete(cacheKey);
      throw err;
    });
  cache.set(cacheKey, { at: hit?.at || 0, data: hit?.data, promise });
  return promise;
}

/** Rows of several collections for one scope, in the given order. */
export async function fetchFirmScopedCollections(keys, scope, options) {
  const lists = await Promise.all(keys.map((k) => fetchFirmScopedCollection(k, scope, options)));
  return lists.flat();
}

export function invalidateFirmScopedLists() {
  cache.clear();
}

// Any change to sales/purchase data (a save, delete or conversion in the active firm), a firm switch or a sign-out
// makes the cross-firm copies stale. The consolidated 'all' event after a plain sync changes nothing here.
if (typeof window !== 'undefined') {
  window.addEventListener(salesStorage.EVENT_NAME, (e) => {
    if (e?.detail?.key && e.detail.key !== 'all') invalidateFirmScopedLists();
  });
  ['taxzilla_active_firm_changed', 'taxzilla_user_session_switched', 'taxzilla_authority_updated'].forEach((evt) =>
    window.addEventListener(evt, invalidateFirmScopedLists)
  );
}
