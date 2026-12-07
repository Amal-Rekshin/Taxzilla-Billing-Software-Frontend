import api, { enterSharedPortalMode } from '../../services/api';
import { accountsStorage } from '../../utils/accountsStorage';
import { businessProfileService } from '../../utils/businessProfile';
import { itemsStorage } from '../../utils/itemsStorage';
import { partiesStorage } from '../../utils/partiesStorage';
import { salesStorage } from '../../utils/salesStorage';
import { createPortalDataSource } from './portalDataSource';

/**
 * Switches this page into read-only portal mode for one firm and loads the app's data stores from the snapshot,
 * in the same order the signed-in app does after login (services/sessionOrchestrator.js). The report pages then
 * calculate exactly as they do in the app.
 */
export async function loadFirmIntoReports(firmId, datasets) {
  enterSharedPortalMode(createPortalDataSource(datasets), firmId);
  const boot = await api.bootstrap.getAll();
  salesStorage.hydrateFromBootstrap?.(boot.transactions || []);
  partiesStorage.hydrateFromBootstrap?.(boot.parties || []);
  itemsStorage.hydrateFromBootstrap?.({ items: boot.items, categories: boot.categories, units: boot.units, godowns: boot.godowns });
  accountsStorage.hydrateFromBootstrap?.(boot.accounts || []);
  if (boot.business) businessProfileService.hydrateFromBootstrap?.(boot.business, null);
  try {
    await (typeof salesStorage.syncPaymentsAndExpenses === 'function'
      ? salesStorage.syncPaymentsAndExpenses(true)
      : salesStorage.syncFromBackend(true));
  } catch {
    // Payments/expenses not part of this share: reports show documents only, as they would without them.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('taxzilla_all_places_synced', { detail: { firmId, timestamp: Date.now() } }));
  }
}
