/**
 * Pagination and response-unwrapping helpers for Taxzilla REST endpoints.
 *
 * Spring Data REST endpoints return PageResponse { content, page, size, totalElements, totalPages, last }
 * with a default page size of 20. Callers that need a complete dataset use fetchAllPages so older
 * records beyond page 0 (or > 500 items) are never silently truncated.
 */

export function unwrapListResponse(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.content)) return res.content;
  if (Array.isArray(res?.items)) return res.items;
  return [];
}

/**
 * Fetches all pages from a Spring-paginated list endpoint.
 * Stops safely when `res.last !== false`, `page + 1 >= res.totalPages`, an array is returned,
 * or the safety cap `maxPages` is reached.
 */
export async function fetchAllPages(
  fetchPage,
  baseParams = {},
  { pageSize = 500, maxPages = 40 } = {}
) {
  if (typeof fetchPage !== 'function') return [];
  const params = baseParams && typeof baseParams === 'object' ? { ...baseParams } : {};
  // Respect an explicit single-page request from a paginated UI table.
  if (params.page !== undefined && params.page !== null && params.page !== '') {
    return unwrapListResponse(await fetchPage(params));
  }

  const size = params.size ?? pageSize;
  const collected = [];
  let page = 0;

  while (page < maxPages) {
    const res = await fetchPage({ ...params, page, size });
    const rows = unwrapListResponse(res);
    collected.push(...rows);

    if (Array.isArray(res) || rows.length === 0) {
      break;
    }
    const isLastByFlag = res?.last !== false;
    const isLastByTotal = typeof res?.totalPages === 'number' && page + 1 >= res.totalPages;
    if (isLastByFlag || isLastByTotal) {
      break;
    }
    page += 1;
  }

  return collected;
}
