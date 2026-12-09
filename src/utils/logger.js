// Logging for background work (syncs, polls, optional panels). Two failures are expected answers, not faults, and are
// not logged: the backend cannot be reached (the connection banner already says so, and every call fails at once), and
// the account may not see this data (401/403: the page shows that itself).
const EXPECTED_TEXT = /Unable to connect\. Please check your internet connection|temporarily unable to reach the service|You don't have permission to perform this action/;

export function isExpectedFailure(value) {
  if (!value) return false;
  if (typeof value === 'string') return EXPECTED_TEXT.test(value);
  if (typeof value !== 'object') return false;
  const status = Number(value.status ?? value.response?.status);
  return Boolean(value.isBackendOffline) || status === 401 || status === 403 || EXPECTED_TEXT.test(String(value.message || ''));
}

/** console.warn, except for an unreachable backend or a permission answer. */
export function warnUnlessExpected(...args) {
  if (args.some(isExpectedFailure)) return;
  console.warn(...args);
}

/** console.error, except for an unreachable backend or a permission answer. */
export function errorUnlessExpected(...args) {
  if (args.some(isExpectedFailure)) return;
  console.error(...args);
}
