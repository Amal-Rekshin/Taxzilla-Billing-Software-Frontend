import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';

let store = {};
const mockLocalStorage = {
  getItem: (key) => store[key] || null,
  setItem: (key, val) => { store[key] = String(val); },
  removeItem: (key) => { delete store[key]; },
  clear: () => { store = {}; },
};

beforeAll(() => {
  try {
    Object.defineProperty(window, 'localStorage', { value: mockLocalStorage, configurable: true, writable: true });
  } catch {
    globalThis.localStorage = mockLocalStorage;
  }
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = {
      localStorage: mockLocalStorage,
      dispatchEvent: () => true,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  } else {
    globalThis.window.localStorage = mockLocalStorage;
  }
  if (typeof globalThis.CustomEvent === 'undefined') {
    globalThis.CustomEvent = class CustomEvent {
      constructor(type, eventInitDict) {
        this.type = type;
        this.detail = eventInitDict?.detail;
      }
    };
  }
});

import partiesStorage, {
  safeGetStorage,
  safeSetStorage,
  mapBackendPartyToFrontend,
  mapFrontendPartyToBackend,
} from '../utils/partiesStorage';

describe('partiesStorage and Party Details in Sales Orders', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
  });

  it('maps backend PartyResponse to frontend with complete details', () => {
    const backendParty = {
      id: '2600a576-b20f-4163-9ba6-094b6f16c21e',
      name: 'Rek',
      phone: '7269366236',
      email: 'djb@gmail.com',
      gstin: '29ABCDE1234F1Z5',
      stateCode: '29',
      billingAddress: 'Thoothukudi, Tamil Nadu',
      shippingAddress: 'Thoothukudi, Tamil Nadu',
      type: 'CUSTOMER',
      openingBalance: 0,
      currentBalance: -474.5,
      creditLimit: 5000,
    };

    const mapped = mapBackendPartyToFrontend(backendParty);
    expect(mapped.id).toBe('2600a576-b20f-4163-9ba6-094b6f16c21e');
    expect(mapped.name).toBe('Rek');
    expect(mapped.phone).toBe('7269366236');
    expect(mapped.email).toBe('djb@gmail.com');
    expect(mapped.gstin).toBe('29ABCDE1234F1Z5');
    expect(mapped.stateCode).toBe('29');
    expect(mapped.billingAddress).toBe('Thoothukudi, Tamil Nadu');
    expect(mapped.type).toBe('CUSTOMER');
    expect(mapped.status).toBe('Payable');
    expect(mapped.currentBalance).toBe(-474.5);
  });

  it('correctly keeps parties in memory cache without polluting localStorage', () => {
    const testParties = [
      {
        id: 'pty-1',
        name: 'Rek',
        phone: '+91 72693 66236',
        state: 'Karnataka',
        stateCode: '29',
        billingAddress: 'Thoothukudi',
        balance: '-474.50',
        currentBalance: -474.5,
        status: 'Payable',
        type: 'CUSTOMER',
      },
      {
        id: 'pty-2',
        name: 'Rekshin',
        phone: '+91 37828 38232',
        state: 'Tamil Nadu',
        stateCode: '33',
        billingAddress: 'rekshin',
        balance: '0.00',
        currentBalance: 0,
        status: 'Clear',
        type: 'CUSTOMER',
      },
    ];

    partiesStorage.saveParties(testParties);

    // Verify localStorage does NOT store party data
    expect(mockLocalStorage.getItem('taxzilla_parties_cache')).toBeNull();

    // Verify synchronous in-memory getParties
    const list = partiesStorage.getParties();
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe('pty-1');
  });

  it('filters parties across multiple fields (name, phone, gstin, state)', () => {
    const testParties = [
      {
        id: 'pty-1',
        name: 'Alpha Traders',
        phone: '+91 98765 43210',
        gstin: '29ABCDE1234F1Z5',
        state: 'Karnataka',
        email: 'alpha@example.com',
      },
      {
        id: 'pty-2',
        name: 'Beta Enterprises',
        phone: '+91 91234 56789',
        gstin: '33VWXYZ9876K1Z9',
        state: 'Tamil Nadu',
        email: 'beta@example.com',
      },
    ];

    const filter = (query) =>
      testParties.filter((p) => {
        if (!query || !query.trim()) return true;
        const q = query.trim().toLowerCase();
        const nameMatch = (p.name || '').toLowerCase().includes(q);
        const phoneDigits = (p.phone || '').replace(/\D/g, '');
        const cleanQ = q.replace(/\D/g, '');
        const phoneMatch = cleanQ.length >= 2 && phoneDigits.includes(cleanQ);
        const gstinMatch = (p.gstin || '').toLowerCase().includes(q);
        const stateMatch = (p.state || '').toLowerCase().includes(q);
        const emailMatch = (p.email || '').toLowerCase().includes(q);
        return nameMatch || phoneMatch || gstinMatch || stateMatch || emailMatch;
      });

    expect(filter('alpha')).toHaveLength(1);
    expect(filter('98765')).toHaveLength(1);
    expect(filter('29ABCDE')).toHaveLength(1);
    expect(filter('Tamil Nadu')).toHaveLength(1);
    expect(filter('beta@example.com')).toHaveLength(1);
    expect(filter('NonExistent')).toHaveLength(0);
  });
});
