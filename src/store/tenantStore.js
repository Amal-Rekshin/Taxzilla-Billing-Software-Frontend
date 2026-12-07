import { create } from 'zustand';
import api, { authStore } from '../services/api';

/**
 * Zustand Tenant & Multi-Firm Store
 * Provides fine-grained reactive subscriptions to tenant state across the app.
 */
export const useTenantStore = create((set, get) => ({
  activeFirmId: authStore.getBusinessId() || null,
  activeFirm: null,
  firms: [],
  isLoadingFirm: false,

  /**
   * Initialize state from authStore and session
   */
  initTenant: () => {
    const user = authStore.getUser();
    const firmId = authStore.getBusinessId();
    const firms = Array.isArray(user?.firms) ? user.firms : [];
    let active = null;

    if (firmId && firms.length > 0) {
      active = firms.find((f) => String(f.id || f) === String(firmId)) || null;
    }

    set({
      activeFirmId: firmId,
      activeFirm: active,
      firms,
    });
  },

  /**
   * Switch active business/firm context across the entire application
   */
  switchFirm: async (firmId) => {
    if (!firmId) return;
    set({ isLoadingFirm: true });

    try {
      authStore.setBusinessId(firmId);
      if (typeof api?.setActiveFirmId === 'function') {
        api.setActiveFirmId(firmId);
      }

      const user = authStore.getUser();
      const firms = get().firms.length > 0 ? get().firms : (user?.firms || []);
      const matched = firms.find((f) => String(f.id || f) === String(firmId)) || { id: firmId };

      set({
        activeFirmId: firmId,
        activeFirm: matched,
        isLoadingFirm: false,
      });

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('taxzilla_firm_changed', {
            detail: { firmId, firm: matched, timestamp: Date.now() },
          })
        );
      }
    } catch (err) {
      set({ isLoadingFirm: false });
      console.warn('[useTenantStore] Firm switch warning:', err);
    }
  },

  setFirms: (firms) => set({ firms: Array.isArray(firms) ? firms : [] }),
}));
