/**
 * Records why a session was renewed, kept or ended, so every automatic sign-out has a traceable reason.
 * Never pass tokens, passwords or OTPs here: only the fields listed in ALLOWED_FIELDS are stored.
 * Read it in the browser console: JSON.parse(localStorage.getItem('taxzilla_session_events'))
 */
export const SESSION_EVENTS_KEY = 'taxzilla_session_events';
const MAX_EVENTS = 50;
const ALLOWED_FIELDS = ['reason', 'status', 'latencyMs', 'traceId', 'userId', 'role', 'sessionId', 'errorName'];

const tabId = Math.random().toString(36).slice(2, 10);

export function recordSessionEvent(event, details = {}) {
  const entry = { at: new Date().toISOString(), event, tabId };
  ALLOWED_FIELDS.forEach((field) => {
    if (details[field] !== undefined && details[field] !== null) entry[field] = details[field];
  });
  try {
    const stored = JSON.parse(localStorage.getItem(SESSION_EVENTS_KEY) || '[]');
    const events = Array.isArray(stored) ? stored : [];
    events.push(entry);
    localStorage.setItem(SESSION_EVENTS_KEY, JSON.stringify(events.slice(-MAX_EVENTS)));
  } catch {}
  return entry;
}

export function readSessionEvents() {
  try {
    const stored = JSON.parse(localStorage.getItem(SESSION_EVENTS_KEY) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}
