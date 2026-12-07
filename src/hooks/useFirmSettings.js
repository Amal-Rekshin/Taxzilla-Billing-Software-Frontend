/**
 * React access to the active firm's settings (Settings screen ▸ all tabs).
 *
 * One source of truth: `settingsStorage` (server-backed, cached per firm). Components subscribe through
 * `useSyncExternalStore`, so every screen sees a change the moment it is saved, after a firm switch and after
 * a reload from the server, without keeping its own copy. `useFirmSetting(key)` re-renders only when that
 * key's value changes.
 */
import { useCallback, useRef, useSyncExternalStore } from 'react';
import settingsStorage from '../utils/settingsStorage';

const EVENTS = ['taxzilla_settings_updated', 'taxzilla_settings_hydrated', 'taxzilla_active_firm_changed'];

function subscribe(onChange) {
  if (typeof window === 'undefined') return () => {};
  EVENTS.forEach((e) => window.addEventListener(e, onChange));
  return () => EVENTS.forEach((e) => window.removeEventListener(e, onChange));
}

function sameJson(a, b) {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/** All settings of the active firm (defaults merged in). */
export function useFirmSettings() {
  const cache = useRef(null);
  const getSnapshot = useCallback(() => {
    const next = settingsStorage.getSettings();
    // Keep a stable reference while nothing changed, so consumers do not re-render needlessly.
    if (cache.current && sameJson(cache.current, next)) return cache.current;
    cache.current = next;
    return next;
  }, []);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** One setting of the active firm; `fallback` is used when it is not set. */
export function useFirmSetting(key, fallback = null) {
  const cache = useRef({ has: false, value: undefined });
  const getSnapshot = useCallback(() => {
    const next = settingsStorage.getSetting(key, fallback);
    if (cache.current.has && sameJson(cache.current.value, next)) return cache.current.value;
    cache.current = { has: true, value: next };
    return next;
  }, [key, fallback]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Reactive active business currency symbol for the current firm (e.g. '₹', '$', '€', 'SGD'). */
export function useCurrencySymbol(fallback = '₹') {
  const symbol = useFirmSetting('currency', fallback);
  return typeof symbol === 'string' && symbol.trim() ? symbol.trim() : fallback;
}

export default useFirmSettings;
