/**
 * indianStates.js
 * Centralized Indian States & 2-Digit GST State Code module for Taxzilla.
 * Connected directly to backend REST API (/states) and PostgreSQL database.
 *
 * Fetches dynamic states from backend without hardcoding.
 * Maintains reactive in-memory cache and sessionStorage synchronization.
 */

import { useState, useEffect } from 'react';

const STORAGE_KEY = 'taxzilla_gst_states_cache';

// Helper for safe storage access
function safeGetStorage(key) {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = sessionStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function safeSetStorage(key, value) {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      sessionStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage errors
  }
}

// In-memory state cache
const subscribers = new Set();
let isFetching = false;
let fetchPromise = null;

// Complete list of Indian states & Union Territories with 2-digit GST state codes
// Synced dynamically with backend gst_states database table
export const DEFAULT_INDIAN_STATES = [
  { code: '01', name: 'Jammu and Kashmir', type: 'UT' },
  { code: '02', name: 'Himachal Pradesh', type: 'STATE' },
  { code: '03', name: 'Punjab', type: 'STATE' },
  { code: '04', name: 'Chandigarh', type: 'UT' },
  { code: '05', name: 'Uttarakhand', type: 'STATE' },
  { code: '06', name: 'Haryana', type: 'STATE' },
  { code: '07', name: 'Delhi', type: 'UT' },
  { code: '08', name: 'Rajasthan', type: 'STATE' },
  { code: '09', name: 'Uttar Pradesh', type: 'STATE' },
  { code: '10', name: 'Bihar', type: 'STATE' },
  { code: '11', name: 'Sikkim', type: 'STATE' },
  { code: '12', name: 'Arunachal Pradesh', type: 'STATE' },
  { code: '13', name: 'Nagaland', type: 'STATE' },
  { code: '14', name: 'Manipur', type: 'STATE' },
  { code: '15', name: 'Mizoram', type: 'STATE' },
  { code: '16', name: 'Tripura', type: 'STATE' },
  { code: '17', name: 'Meghalaya', type: 'STATE' },
  { code: '18', name: 'Assam', type: 'STATE' },
  { code: '19', name: 'West Bengal', type: 'STATE' },
  { code: '20', name: 'Jharkhand', type: 'STATE' },
  { code: '21', name: 'Odisha', type: 'STATE' },
  { code: '22', name: 'Chhattisgarh', type: 'STATE' },
  { code: '23', name: 'Madhya Pradesh', type: 'STATE' },
  { code: '24', name: 'Gujarat', type: 'STATE' },
  { code: '25', name: 'Daman & Diu', type: 'UT' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu', type: 'UT' },
  { code: '27', name: 'Maharashtra', type: 'STATE' },
  { code: '29', name: 'Karnataka', type: 'STATE' },
  { code: '30', name: 'Goa', type: 'STATE' },
  { code: '31', name: 'Lakshadweep', type: 'UT' },
  { code: '32', name: 'Kerala', type: 'STATE' },
  { code: '33', name: 'Tamil Nadu', type: 'STATE' },
  { code: '34', name: 'Puducherry', type: 'UT' },
  { code: '35', name: 'Andaman and Nicobar Islands', type: 'UT' },
  { code: '36', name: 'Telangana', type: 'STATE' },
  { code: '37', name: 'Andhra Pradesh', type: 'STATE' },
  { code: '38', name: 'Ladakh', type: 'UT' },
  { code: '97', name: 'Other Territory', type: 'UT' },
];

// Dynamic states array exported as INDIAN_STATES
export const INDIAN_STATES = [];

// Override includes so INDIAN_STATES.includes('Maharashtra') or INDIAN_STATES.includes('33') works seamlessly
INDIAN_STATES.includes = function(searchElement, fromIndex) {
  if (typeof searchElement === 'string') {
    const q = searchElement.trim().toLowerCase();
    return this.some(s => {
      const sName = (s.name || '').toLowerCase();
      const sCode = (s.code || '').toLowerCase();
      return sName === q || sCode === q || s === searchElement;
    });
  }
  return Array.prototype.includes.call(this, searchElement, fromIndex);
};

// Update function to populate DEFAULT_INDIAN_STATES and INDIAN_STATES in-place from backend gst_states
export function updateStateCache(statesList) {
  if (!Array.isArray(statesList) || statesList.length === 0) return;

  const formattedItems = [];
  const defaultItems = [];

  statesList.forEach(s => {
    if (!s) return;
    const code = String(s.code || '').padStart(2, '0');
    const name = s.name || '';
    const displayName = s.displayName || (code ? `${code} - ${name}` : name);
    const type = s.type || 'STATE';

    defaultItems.push({
      code,
      name,
      displayName,
      type,
    });

    const item = {
      code,
      name,
      displayName,
      type,
      toString() {
        return this.name;
      },
      valueOf() {
        return this.name;
      },
      [Symbol.toPrimitive]() {
        return this.name;
      }
    };
    formattedItems.push(item);
  });

  // Dynamically update DEFAULT_INDIAN_STATES in-place from backend gst_states
  DEFAULT_INDIAN_STATES.splice(0, DEFAULT_INDIAN_STATES.length, ...defaultItems);

  // Update dynamic INDIAN_STATES array in-place
  INDIAN_STATES.splice(0, INDIAN_STATES.length, ...formattedItems);

  safeSetStorage(STORAGE_KEY, statesList);

  // Notify reactive subscribers
  subscribers.forEach(cb => {
    try {
      cb([...INDIAN_STATES]);
    } catch (e) {
      console.error('Error in state subscriber:', e);
    }
  });
}

// Hydrate with cached backend gst_states from sessionStorage if available, else initial fallback
const cached = safeGetStorage(STORAGE_KEY);
if (Array.isArray(cached) && cached.length > 0) {
  updateStateCache(cached);
} else {
  updateStateCache(DEFAULT_INDIAN_STATES);
}

/**
 * Fetches Indian states with GST codes from backend database table gst_states (/states).
 * Updates both DEFAULT_INDIAN_STATES and INDIAN_STATES in-place.
 */
export async function fetchIndianStates(force = false) {
  if (fetchPromise && !force) {
    return fetchPromise;
  }

  isFetching = true;
  fetchPromise = (async () => {
    try {
      // 1. First attempt: Use api service if available
      try {
        const { default: api } = await import('../services/api');
        if (api?.states?.list) {
          const apiData = await api.states.list();
          if (Array.isArray(apiData) && apiData.length > 0) {
            updateStateCache(apiData);
            return [...INDIAN_STATES];
          }
        }
      } catch {}

      // No second attempt: api.states.list already targets the backend (VITE_API_BASE_URL). A relative /states
      // fetch would hit the frontend host (index.html) in production. The built-in list below stays in use.
    } catch (err) {
      console.warn('Could not fetch states from backend gst_states table (/states):', err?.message || err);
    } finally {
      isFetching = false;
      fetchPromise = null;
    }
    return [...INDIAN_STATES];
  })();

  return fetchPromise;
}

// Built-in DEFAULT_INDIAN_STATES already serves immediate synchronous lookups;
// components that need server overrides (useIndianStates / fetchIndianStates) fetch lazily on demand.

/**
 * Returns the current live list of Indian states with their 2-digit GST state codes
 */
export function getIndianStates() {
  return [...INDIAN_STATES];
}

/**
 * Resolves 2-digit GST state code for any state name or code.
 * E.g., 'Tamil Nadu' -> '33', '33 - Tamil Nadu' -> '33', '33' -> '33', 'karnataka' -> '29'.
 */
// No guessed state: unrecognised or empty input gives '' (a guessed state silently produced the wrong CGST/SGST vs IGST).
export function getStateCode(stateNameOrCode, defaultCode = '') {
  if (!stateNameOrCode) return defaultCode;
  const str = String(stateNameOrCode).trim();

  // If already starts with 2-digit number (e.g. "33 - Tamil Nadu" or "33")
  const leadingMatch = str.match(/^(\d{1,2})\b/);
  if (leadingMatch) {
    return leadingMatch[1].padStart(2, '0');
  }

  const clean = str.toLowerCase();
  const matched = INDIAN_STATES.find(s => 
    s.name.toLowerCase() === clean || 
    s.name.toLowerCase().replace(/&/g, 'and') === clean.replace(/&/g, 'and') ||
    clean.includes(s.name.toLowerCase())
  );

  if (matched && matched.code) {
    return matched.code;
  }

  return defaultCode;
}

/**
 * Resolves state name from 2-digit GST state code or name.
 * E.g., '33' -> 'Tamil Nadu', '27' -> 'Maharashtra'.
 */
export function getStateName(codeOrName, defaultName = 'Karnataka') {
  if (!codeOrName) return defaultName;
  const str = String(codeOrName).trim();
  const padCode = /^\d{1,2}$/.test(str) ? str.padStart(2, '0') : '';

  if (padCode) {
    const matched = INDIAN_STATES.find(s => s.code === padCode);
    if (matched) return matched.name;
  }

  const matchedByName = INDIAN_STATES.find(s => s.name.toLowerCase() === str.toLowerCase());
  if (matchedByName) return matchedByName.name;

  return str;
}

/**
 * Checks if a given string matches any Indian state name or code.
 */
export function isIndianState(nameOrCode) {
  if (!nameOrCode) return false;
  return INDIAN_STATES.includes(nameOrCode);
}

/**
 * Subscribes to changes when states are fetched/updated from backend.
 */
export function subscribeIndianStates(callback) {
  if (typeof callback !== 'function') return () => {};
  subscribers.add(callback);
  if (INDIAN_STATES.length > 0) {
    callback([...INDIAN_STATES]);
  }
  return () => subscribers.delete(callback);
}

/**
 * React hook to consume dynamic Indian states with GST codes in components.
 */
export function useIndianStates() {
  const [states, setStates] = useState(() => [...INDIAN_STATES]);
  const [loading, setLoading] = useState(INDIAN_STATES.length === 0);

  useEffect(() => {
    let mounted = true;
    const unsub = subscribeIndianStates((updated) => {
      if (mounted) {
        setStates(updated);
        setLoading(false);
      }
    });

    fetchIndianStates().then((res) => {
      if (mounted && Array.isArray(res) && res.length > 0) {
        setStates(res);
        setLoading(false);
      }
    }).catch(() => {});

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  return {
    states,
    loading,
    getStateCode,
    getStateName,
    isIndianState,
  };
}
