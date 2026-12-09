/**
 * Item 12: the session orchestrator pulls in every data store (sales, items, parties, accounts). Loading it on demand
 * keeps those stores off the login page; it is fetched the moment a session actually needs syncing.
 */
export function syncSessionInBackground() {
  return import('./sessionOrchestrator').then((m) => m.analyzeAndSyncAllPlacesFromSessionStorage());
}
