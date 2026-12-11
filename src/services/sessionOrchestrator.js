import { authStore, api } from './api';
import { setBootstrapSyncPromise } from './bootstrapSyncCoordinator';
import { accountsStorage } from '../utils/accountsStorage';
import { itemsStorage } from '../utils/itemsStorage';
import { partiesStorage } from '../utils/partiesStorage';
import { salesStorage } from '../utils/salesStorage';
import { businessProfileService } from '../utils/businessProfile';

let orchestratorInFlight = null;

/**
 * Taxzilla Session Orchestrator
 * Automatically analyzes sessionStorage when authentication finishes to extract
 * active credentials and active firm IDs, then synchronizes all underlying
 * data stores (Accounts, Items, Parties, Sales, Business Profile) from the backend.
 */
export async function analyzeAndSyncAllPlacesFromSessionStorage() {
  if (typeof window === 'undefined') return { success: false, reason: 'no_window' };

  if (orchestratorInFlight) return orchestratorInFlight;

  orchestratorInFlight = (async () => {
    try {
      // 1. Get verified authenticated user from in-memory store
      const user = authStore.getUser();

      // Platform governance accounts (Developer / Owner) only sync firm data when in an active View-As session.
      // Tenant SUPER_ADMIN owns firms in their hierarchy and syncs normally.
      if (authStore.shouldSkipFirmSync?.()) {
        return { success: true, mode: 'platform_governance' };
      }

      // 2. Validate accessible firms for this user
      const accessibleFirms = Array.isArray(user?.firms) ? user.firms : [];
      const accessibleFirmIds = new Set(
        accessibleFirms.map((f) => String(f.id || f)).concat(Array.isArray(user?.firmIds) ? user.firmIds.map(String) : [])
      );
      const isTenantSuperAdmin =
        String(user?.accountType || authStore.getAccountType?.() || '').toUpperCase() === 'SUPER_ADMIN';

      // 3. Analyze sessionStorage for Active Firm / Business ID
      let firmId = null;
      if (typeof sessionStorage !== 'undefined') {
        const candidate =
          sessionStorage.getItem('taxzilla_active_firm_id') ||
          sessionStorage.getItem('taxzilla_active_business_id');
        if (candidate && String(candidate).toUpperCase() === 'ALL' && isTenantSuperAdmin) {
          firmId = 'ALL';
        } else if (candidate && (accessibleFirmIds.size === 0 || accessibleFirmIds.has(String(candidate)))) {
          firmId = candidate;
        } else if (candidate) {
          // Stale firm ID from another user/org! Remove it
          sessionStorage.removeItem('taxzilla_active_firm_id');
          sessionStorage.removeItem('taxzilla_active_business_id');
        }
      }

      // 4. If no valid firmId in sessionStorage, fallback to user's first accessible firm
      if (!firmId && accessibleFirms.length > 0) {
        firmId = accessibleFirms[0].id;
      }

      const isAllFirms = String(firmId || '').toUpperCase() === 'ALL';
      if (firmId && (isAllFirms || /^[0-9a-fA-F-]{36}$/.test(String(firmId).trim()))) {
        if (authStore.getBusinessId() !== firmId) {
          authStore.setBusinessId(firmId);
        }
        if (typeof api?.setActiveFirmId === 'function') {
          api.setActiveFirmId(firmId);
        }
      } else {
        // User has NO firm assigned or active!
        authStore.setBusinessId(null);
        if (typeof api?.setActiveFirmId === 'function') {
          api.setActiveFirmId(null);
        }
        return { success: true, firmId: null, reason: 'no_firm_assigned' };
      }

      // 5. Automatically trigger high-speed unified synchronization across all places
      let bootstrapSucceeded = false;
      if (!isAllFirms) {
        let resolveBootstrapGate = null;
        const bootstrapGate = new Promise((resolve) => {
          resolveBootstrapGate = resolve;
        });
        setBootstrapSyncPromise(bootstrapGate);
        try {
          const bootstrap = await api.bootstrap.getAll();
          // Another firm was selected while this loaded: leave hydration to that switch's own sync.
          if (String(authStore.getBusinessId() || '') !== String(firmId || '')) {
            return { success: true, firmId: authStore.getBusinessId(), superseded: true };
          }
          if (bootstrap && (bootstrap.transactions || bootstrap.parties || bootstrap.items || bootstrap.accounts || bootstrap.categories)) {
            if (Array.isArray(bootstrap.transactions)) {
              salesStorage.hydrateFromBootstrap?.(bootstrap.transactions);
            }
            if (Array.isArray(bootstrap.parties)) {
              partiesStorage.hydrateFromBootstrap?.(bootstrap.parties);
            }
            if (Array.isArray(bootstrap.items) || bootstrap.categories || bootstrap.units || bootstrap.godowns) {
              itemsStorage.hydrateFromBootstrap?.({
                items: bootstrap.items,
                categories: bootstrap.categories,
                units: bootstrap.units,
                godowns: bootstrap.godowns,
              });
            }
            if (Array.isArray(bootstrap.accounts)) {
              accountsStorage.hydrateFromBootstrap?.(bootstrap.accounts);
            }
            if (bootstrap.business) {
              businessProfileService.hydrateFromBootstrap?.(bootstrap.business, user);
            }
            bootstrapSucceeded = true;
            // Hydrate payments (In/Out), expenses, and job work orders after initial route settles so they
            // do not compete with first-paint requests for the browser's connection pool.
            setTimeout(() => {
              if (String(authStore.getBusinessId() || '') !== String(firmId || '')) return;
              (typeof salesStorage.syncPaymentsAndExpenses === 'function'
                ? salesStorage.syncPaymentsAndExpenses()
                : salesStorage.syncFromBackend(false)
              ).catch((err) => {
                console.warn('[sessionOrchestrator] salesStorage payments sync notice:', err);
              });
            }, 1500);
          }
        } catch (bootErr) {
          console.warn('[sessionOrchestrator] Bootstrap fast path notice:', bootErr?.message || bootErr);
        } finally {
          setBootstrapSyncPromise(null);
          resolveBootstrapGate?.();
        }
      }

      // If bootstrap didn't run (or ALL firms consolidated view is selected), sync modular stores
      if (!bootstrapSucceeded) {
        const syncTasks = [
          ...(isAllFirms ? [] : [businessProfileService.syncFromBackend(firmId).catch((err) => ({ place: 'profile', err }))]),
          accountsStorage.syncFromBackend().catch((err) => ({ place: 'accounts', err })),
          itemsStorage.syncFromBackend().catch((err) => ({ place: 'items', err })),
          partiesStorage.syncFromBackend().catch((err) => ({ place: 'parties', err })),
          salesStorage.syncFromBackend().catch((err) => ({ place: 'sales', err })),
        ];
        await Promise.allSettled(syncTasks);
      }

      // 6. Notify all UI components that full session data is analyzed and synced
      window.dispatchEvent(
        new CustomEvent('taxzilla_all_places_synced', {
          detail: { firmId, userId: user?.id, timestamp: Date.now() },
        })
      );

      return { success: true, firmId, user };
    } catch (err) {
      console.warn('[sessionOrchestrator] Automatic session analysis notice:', err);
      return { success: false, error: err };
    } finally {
      orchestratorInFlight = null;
    }
  })();

  return orchestratorInFlight;
}

export default analyzeAndSyncAllPlacesFromSessionStorage;
