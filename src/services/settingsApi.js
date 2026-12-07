// Firm settings change history (GET /api/firm-settings/audit-logs).
// Kept separate from services/api.js; it uses the same apiRequest (auth, refresh, error shape).
import { apiRequest } from './api';

const UUID_RE = /^[0-9a-fA-F-]{36}$/;

/**
 * One page of the firm's settings history, newest first.
 * @param {{firmId?: string, namespace?: string, key?: string, page?: number, size?: number}} params
 * @returns {Promise<{content: Array, page: number, size: number, totalElements: number, totalPages: number, last: boolean}>}
 */
export async function fetchSettingsHistory({ firmId, namespace, key, page = 0, size = 50 } = {}) {
  const qs = new URLSearchParams({ page: String(page), size: String(size) });
  if (namespace) qs.set('namespace', namespace);
  if (key) qs.set('key', key);
  const headers = firmId && UUID_RE.test(String(firmId)) ? { 'X-Business-Id': String(firmId) } : {};
  return apiRequest(`/api/firm-settings/audit-logs?${qs.toString()}`, { headers, skipDedupe: true });
}
