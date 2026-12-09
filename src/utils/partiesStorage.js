/**
 * partiesStorage.js
 * Centralized Party/Customer management service for Taxzilla.
 * Connected directly to Spring Boot backend REST API (/parties) and PostgreSQL database.
 * Maintains a synchronized in-memory reactive cache with full CRUD capabilities.
 */

import { formatPhoneInput, formatGstinInput } from './validationUtils';
import api, { authStore } from '../services/api';
import { getBootstrapSyncPromise, waitForBootstrapSync } from '../services/bootstrapSyncCoordinator';
import { fetchAllPages } from './paginationUtils';

import { getStateCode, getStateName } from '../data/indianStates';
import { resolveStateCode, stateCodeFromGstin } from './gstStates';
import { warnUnlessExpected } from './logger';

export const DEFAULT_PARTIES = [];

// Dynamic Indian State to 2-digit GST State Code lookup backed by backend API
export const STATE_TO_GST_CODE = new Proxy({}, {
  get(_, prop) {
    if (typeof prop !== 'string') return undefined;
    const code = getStateCode(prop, null);
    return code || undefined;
  }
});

export const GST_CODE_TO_STATE = new Proxy({}, {
  get(_, prop) {
    if (typeof prop !== 'string') return undefined;
    const name = getStateName(prop, null);
    return name || undefined;
  }
});

/**
 * Normalizes phone numbers for matching comparison.
 * Extracts digits and removes leading country code (+91 / 91) if 12 digits.
 */
export const normalizePhoneForComparison = (phone) => {
  if (!phone || phone === '-') return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
};

export function safeGetStorage(key, fallback = []) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const item = window.localStorage.getItem(key);
      if (item) return JSON.parse(item);
    }
  } catch (e) {}
  return fallback;
}

export function safeSetStorage(key, val) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (val === null || val === undefined) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, JSON.stringify(val));
      }
    }
  } catch (e) {}
}

// Remove any legacy party cache from localStorage to prevent localStorage pollution
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    window.localStorage.removeItem('taxzilla_parties_cache');
  } catch (e) {}
}

// In-memory reactive cache for parties - zero localStorage persistence
let inMemoryParties = [];
let hasFetchedFromBackend = false;
let lastPartiesSyncTime = 0;

export function invalidatePartiesCache() {
  lastPartiesSyncTime = 0;
  hasFetchedFromBackend = false;
}

// Helper to resolve state code from state name or code
// There is no default state: unrecognised input gives '' so the caller can ask for it.
export function resolveGstStateCode(inputState, defaultCode = '') {
  const text = String(inputState ?? '').trim();
  if (!text) return defaultCode;
  return resolveStateCode(text) || getStateCode(text, defaultCode);
}

// Helper to map backend PartyResponse to frontend format
// Party form fields with no backend column of their own; stored together in parties.extra_data_json.
export const PARTY_EXTRA_FIELDS = [
  'partyGroup', 'gstType', 'asOfDate', 'creditLimitType',
  'additionalField1_enabled', 'additionalField1_value',
  'additionalField2_enabled', 'additionalField2_value',
  'additionalField3_enabled', 'additionalField3_value',
  'additionalField4_enabled', 'additionalField4_value', 'additionalField4_date',
];

function parsePartyExtras(json) {
  if (!json || typeof json !== 'string') return {};
  try {
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function mapBackendPartyToFrontend(p) {
  if (!p) return null;
  const currentBalance = Number(p.currentBalance || 0);
  const stateCode = resolveStateCode(p.stateCode) || stateCodeFromGstin(p.gstin) || p.stateCode || '';
  const resolvedStateName = GST_CODE_TO_STATE[stateCode] || stateCode;
  const extras = parsePartyExtras(p.extraDataJson);
  const creditLimit = Number(p.creditLimit || 0);

  return {
    // Saved extra form fields first, so the columns below always win.
    ...Object.fromEntries(PARTY_EXTRA_FIELDS.filter((k) => extras[k] !== undefined).map((k) => [k, extras[k]])),
    id: p.id,
    name: p.name || '',
    phone: p.phone && p.phone !== '-' ? formatPhoneInput(p.phone) : (p.phone || '-'),
    email: p.email || '-',
    gstin: p.gstin ? formatGstinInput(p.gstin) : '',
    city: resolvedStateName || stateCode,
    state: resolvedStateName || stateCode,
    stateCode: stateCode,
    billingAddress: p.billingAddress || '',
    shippingAddress: p.shippingAddress || p.billingAddress || '',
    type: p.type || 'CUSTOMER',
    balance: currentBalance.toFixed(2),
    currentBalance: currentBalance,
    openingBalance: Number(p.openingBalance || 0),
    creditLimit,
    creditLimitType: creditLimit > 0 ? 'custom-limit' : (extras.creditLimitType || 'no-limit'),
    creditLimitValue: creditLimit > 0 ? String(creditLimit) : '',
    extraDataJson: p.extraDataJson || '',
    status: currentBalance > 0 ? 'Receivable' : currentBalance < 0 ? 'Payable' : 'Clear',
    txns: [],
  };
}

// Helper to map frontend party to backend CreatePartyRequest / UpdatePartyRequest
export function mapFrontendPartyToBackend(p) {
  const resolvedCode = resolveGstStateCode(p.state || p.stateCode) || stateCodeFromGstin(p.gstin);

  const cleanNum = (val) => {
    if (val === null || val === undefined || val === '') return 0;
    const num = parseFloat(String(val).replace(/[^0-9.-]/g, ''));
    return isNaN(num) ? 0 : num;
  };

  // The credit limit the user chose: "no limit" is 0, a custom limit is its value; older callers send creditLimit.
  let creditLimit;
  if (p.creditLimitType === 'no-limit') creditLimit = 0;
  else if (p.creditLimitType === 'custom-limit') creditLimit = cleanNum(p.creditLimitValue ?? p.creditLimit);
  else creditLimit = cleanNum(p.creditLimit ?? p.creditLimitValue);

  const extras = { ...parsePartyExtras(p.extraDataJson) };
  PARTY_EXTRA_FIELDS.forEach((k) => {
    if (p[k] !== undefined) extras[k] = p[k];
  });

  return {
    name: (p.name || '').trim(),
    phone: p.phone && p.phone !== '-' ? p.phone.trim() : null,
    email: p.email && p.email !== '-' ? p.email.trim() : null,
    gstin: p.gstin && p.gstin.trim() ? formatGstinInput(p.gstin) : null,
    stateCode: resolvedCode || null,
    billingAddress: p.billingAddress || '',
    shippingAddress: p.shippingAddress || p.billingAddress || '',
    type: (p.type || 'CUSTOMER').toUpperCase(),
    // Only the opening balance: never the current balance (`balance`), which also contains every transaction.
    openingBalance: cleanNum(p.openingBalance),
    creditLimit,
    extraDataJson: Object.keys(extras).length > 0 ? JSON.stringify(extras) : '',
  };
}

let partiesSyncInFlight = null;

export const partiesStorage = {
  EVENT_NAME: 'taxzilla_parties_data_updated',

  /**
   * Returns current cached parties synchronously so UI renders immediately.
   */
  getParties() {
    return inMemoryParties;
  },

  /**
   * Subscribes to parties data updates and returns unsubscribe function.
   */
  subscribe(callback) {
    if (typeof window === 'undefined') return () => {};
    const handler = (e) => {
      callback(e.detail?.parties || inMemoryParties);
    };
    window.addEventListener(this.EVENT_NAME, handler);
    return () => {
      window.removeEventListener(this.EVENT_NAME, handler);
    };
  },

  /**
   * Fast hydration from single-request /api/bootstrap payload.
   */
  hydrateFromBootstrap(parties = []) {
    if (!Array.isArray(parties)) return;
    inMemoryParties = parties.map(mapBackendPartyToFrontend);
    hasFetchedFromBackend = true;
    lastPartiesSyncTime = Date.now();
    this.emitUpdate();
  },

  /**
   * Loads fresh parties from the Spring Boot backend REST endpoint.
   */
  async syncFromBackend() {
    if (getBootstrapSyncPromise()) {
      await waitForBootstrapSync();
    }
    if (Date.now() - lastPartiesSyncTime < 10000 && (hasFetchedFromBackend || inMemoryParties.length > 0)) {
      return inMemoryParties;
    }
    if (partiesSyncInFlight) return partiesSyncInFlight;

    const firmAtStart = authStore?.getBusinessId?.();
    const currentSync = (async () => {
      if (authStore?.shouldSkipFirmSync?.()) {
        return inMemoryParties;
      }
      const token = authStore?.getToken?.();
      const user = authStore?.getUser?.();
      const activeBiz = authStore?.getBusinessId?.();
      if (token && (!activeBiz || (user && Array.isArray(user.firmIds) && user.firmIds.length === 0 && String(activeBiz).toUpperCase() !== 'ALL'))) {
        return inMemoryParties;
      }
      try {
        const res = await fetchAllPages((q) => api.parties.list(q));
        // The active firm changed while loading: never show the previous firm's parties.
        if (String(authStore?.getBusinessId?.() || '') !== String(firmAtStart || '')) return inMemoryParties;
        const backendList = res?.content || (Array.isArray(res) ? res : []);
        if (Array.isArray(backendList)) {
          inMemoryParties = backendList.map(mapBackendPartyToFrontend);
          hasFetchedFromBackend = true;
          lastPartiesSyncTime = Date.now();
          this.emitUpdate();
        }
      } catch (err) {
        if (err?.status === 403 || err?.message?.includes('Firm does not belong')) {
          authStore.setBusinessId(null);
          if (typeof api?.setActiveFirmId === 'function') api.setActiveFirmId(null);
        } else if (err?.message !== 'Authentication required') {
          warnUnlessExpected('[partiesStorage] Failed to sync parties from backend:', err?.message || err);
        }
      } finally {
        if (partiesSyncInFlight === currentSync) partiesSyncInFlight = null;
      }
      return inMemoryParties;
    })();
    partiesSyncInFlight = currentSync;

    return partiesSyncInFlight;
  },

  /**
   * Sets in-memory parties and dispatches update event.
   */
  saveParties(parties) {
    if (!Array.isArray(parties)) return;
    inMemoryParties = parties;
    lastPartiesSyncTime = 0;
    this.emitUpdate();
  },

  /**
   * Adds or updates a party.
   * Updates in-memory state and immediately persists to backend PostgreSQL database.
   */
  async addParty(party) {
    if (!party || !party.name) return null;
    const cleanPhone = normalizePhoneForComparison(party.phone);
    const cleanName = (party.name || '').trim().toLowerCase();

    // Check duplicate by phone or name
    let existingIndex = -1;
    if (cleanPhone && cleanPhone.length >= 7) {
      existingIndex = inMemoryParties.findIndex((p) => {
        const pClean = normalizePhoneForComparison(p.phone);
        return pClean && pClean === cleanPhone;
      });
    }

    if (existingIndex === -1 && cleanName) {
      existingIndex = inMemoryParties.findIndex(
        (p) => (p.name || '').trim().toLowerCase() === cleanName
      );
    }

    let resultParty;
    lastPartiesSyncTime = 0;

    if (existingIndex >= 0) {
      const existing = inMemoryParties[existingIndex];
      resultParty = {
        ...existing,
        name: party.name?.trim() || existing.name,
        phone: party.phone && party.phone !== '-' ? formatPhoneInput(party.phone) : existing.phone,
        email: party.email && party.email !== '-' ? party.email : existing.email,
        gstin: party.gstin !== undefined ? formatGstinInput(party.gstin) : existing.gstin,
        city: party.city && party.city !== '-' ? party.city : (party.state || existing.city),
        state: party.state || existing.state,
        stateCode: resolveGstStateCode(party.state || party.stateCode || existing.stateCode) || stateCodeFromGstin(party.gstin || existing.gstin),
        billingAddress: party.billingAddress || existing.billingAddress,
        shippingAddress: party.shippingAddress || party.billingAddress || existing.shippingAddress,
      };

      inMemoryParties[existingIndex] = resultParty;
      this.emitUpdate();

      // Persist to backend if real UUID
      if (existing.id && typeof existing.id === 'string' && existing.id.includes('-')) {
        try {
          const backendRes = await api.parties.update(existing.id, mapFrontendPartyToBackend(resultParty));
          if (backendRes) {
            inMemoryParties[existingIndex] = mapBackendPartyToFrontend(backendRes);
            this.emitUpdate();
          }
        } catch (err) {
          console.warn('[partiesStorage] Backend party update notice:', err);
        }
      }
    } else {
      const currentUser = authStore.getUser ? authStore.getUser() : null;
      const tempId = party.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pty-${Date.now()}`);
      resultParty = {
        id: tempId,
        userId: party.userId || currentUser?.id || null,
        createdBy: party.createdBy || currentUser?.email || currentUser?.name || null,
        name: party.name.trim(),
        phone: party.phone && party.phone !== '-' ? formatPhoneInput(party.phone) : (party.phone || '-'),
        email: party.email || '-',
        city: party.city || party.state || '-',
        state: party.state || '',
        stateCode: resolveGstStateCode(party.state || party.stateCode) || stateCodeFromGstin(party.gstin),
        billingAddress: party.billingAddress || '',
        shippingAddress: party.shippingAddress || party.billingAddress || '',
        balance: party.balance || '0.00',
        currentBalance: Number(party.balance || 0),
        openingBalance: Number(party.openingBalance ?? party.balance ?? 0) || 0,
        creditLimit: Number(party.creditLimit || party.creditLimitValue || 0),
        creditLimitType: party.creditLimitType,
        creditLimitValue: party.creditLimitValue,
        // Form fields stored in extra_data_json (party group, GST type, additional fields, ...).
        ...Object.fromEntries(PARTY_EXTRA_FIELDS.filter((k) => party[k] !== undefined).map((k) => [k, party[k]])),
        status: party.status || 'Clear',
        type: party.type || 'CUSTOMER',
        txns: party.txns || [],
      };

      inMemoryParties = [resultParty, ...inMemoryParties];
      this.emitUpdate();

      // Persist to Spring Boot backend if an active firm/business is selected
      if (authStore.getBusinessId?.()) {
        try {
          const payload = mapFrontendPartyToBackend(resultParty);
          const created = await api.parties.create(payload);
          if (created?.id) {
            const mapped = mapBackendPartyToFrontend(created);
            const idx = inMemoryParties.findIndex((p) => p.id === tempId);
            if (idx >= 0) {
              inMemoryParties[idx] = mapped;
            }
            resultParty = mapped;
            this.emitUpdate();
          }
        } catch (err) {
          console.warn('[partiesStorage] Backend party create sync skipped/failed, keeping local party:', err?.message || err);
          // Retain resultParty in memory so users are always able to add and manage parties seamlessly
        }
      }
    }

    return resultParty;
  },

  /**
   * Updates an existing party and saves changes to Spring Boot backend.
   */
  async updateParty(id, updates) {
    const idx = inMemoryParties.findIndex((p) => String(p.id) === String(id));
    if (idx === -1) return null;

    const current = inMemoryParties[idx];
    const updated = {
      ...current,
      ...updates,
      name: updates.name !== undefined ? updates.name.trim() : current.name,
      phone: updates.phone !== undefined ? (updates.phone && updates.phone !== '-' ? formatPhoneInput(updates.phone) : '-') : current.phone,
      email: updates.email !== undefined ? updates.email : current.email,
      gstin: updates.gstin !== undefined ? formatGstinInput(updates.gstin) : current.gstin,
      state: updates.state !== undefined ? updates.state : current.state,
      stateCode: resolveGstStateCode(updates.state || updates.stateCode || current.stateCode) || stateCodeFromGstin(updates.gstin ?? current.gstin),
      billingAddress: updates.billingAddress !== undefined ? updates.billingAddress : current.billingAddress,
      shippingAddress: updates.shippingAddress !== undefined ? updates.shippingAddress : current.shippingAddress,
      creditLimit: updates.creditLimit !== undefined ? Number(updates.creditLimit) : current.creditLimit,
    };

    if (id && typeof id === 'string' && id.includes('-')) {
      // Saved parties: the server is the source of truth. On failure nothing changes locally and the caller is told.
      const backendRes = await api.parties.update(id, mapFrontendPartyToBackend(updated));
      const saved = backendRes ? mapBackendPartyToFrontend(backendRes) : updated;
      const savedIdx = inMemoryParties.findIndex((p) => String(p.id) === String(id));
      if (savedIdx >= 0) inMemoryParties[savedIdx] = saved;
      this.emitUpdate();
      return saved;
    }

    inMemoryParties[idx] = updated;
    this.emitUpdate();
    return updated;
  },

  /**
   * Deletes a party by id from cache and backend.
   */
  async deleteParty(id) {
    inMemoryParties = inMemoryParties.filter((p) => String(p.id) !== String(id));
    lastPartiesSyncTime = 0;
    this.emitUpdate();
    if (id && typeof id === 'string' && id.includes('-')) {
      try {
        await api.parties.delete(id);
      } catch (err) {
        console.warn('[partiesStorage] Backend party deletion failed, maintaining local state:', err?.message || err);
      }
    }
  },

  /**
   * Adds or refreshes one party (frontend shape, loaded from the server for the active firm) in the cache,
   * so a party picked from the search popup resolves by name/ID like any cached party.
   */
  rememberParty(party) {
    if (!party?.id) return party;
    const idx = inMemoryParties.findIndex((p) => p && String(p.id) === String(party.id));
    if (idx >= 0) {
      inMemoryParties = inMemoryParties.map((p, i) => (i === idx ? { ...p, ...party } : p));
    } else {
      inMemoryParties = [...inMemoryParties, party];
    }
    this.emitUpdate();
    return party;
  },

  emitUpdate() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(this.EVENT_NAME, { detail: { parties: inMemoryParties } })
      );
    }
  },
};

// Reset in-memory cache on firm switch (initial load hydration runs through sessionOrchestrator)
if (typeof window !== 'undefined') {
  window.addEventListener('taxzilla_active_firm_changed', () => {
    partiesSyncInFlight = null;
    lastPartiesSyncTime = 0;
    hasFetchedFromBackend = false;
    inMemoryParties = [];
    partiesStorage.emitUpdate();
    partiesStorage.syncFromBackend().catch(() => {});
  });
}

export default partiesStorage;
