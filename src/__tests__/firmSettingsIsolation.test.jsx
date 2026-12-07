import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, authStore } from '../services/api';
import settingsStorage from '../utils/settingsStorage';
import printResolver from '../utils/printConfigurationResolver';

const FIRM_A = '11111111-1111-4111-8111-111111111111';
const FIRM_B = '22222222-2222-4222-8222-222222222222';

/** In-memory fake of the firm-settings backend, keyed by firm like the real table. */
function fakeBackend() {
  const db = {};
  const passcodes = {};
  const doc = (firm) => (db[firm] ||= {});
  return {
    db,
    passcodes,
    getAll: vi.fn(async (firm) => {
      const namespaces = {};
      const versions = {};
      Object.entries(doc(firm)).forEach(([ns, v]) => {
        namespaces[ns] = v;
        versions[ns] = 1;
      });
      return { businessId: firm, namespaces, versions, userPreferences: {}, passcodeSet: !!passcodes[firm] };
    }),
    patch: vi.fn(async (ns, settings, firm) => {
      const next = { ...(doc(firm)[ns] || {}) };
      Object.entries(settings).forEach(([k, v]) => (v === null ? delete next[k] : (next[k] = v)));
      doc(firm)[ns] = next;
      return { settings: next, version: 1 };
    }),
    replace: vi.fn(async (ns, settings, firm) => {
      doc(firm)[ns] = settings;
      return { settings, version: 1 };
    }),
    reset: vi.fn(async (ns, firm) => {
      delete doc(firm)[ns];
    }),
    setPasscode: vi.fn(async (pin, firm) => {
      passcodes[firm] = pin;
    }),
    clearPasscode: vi.fn(async (firm) => {
      delete passcodes[firm];
    }),
    verifyPasscode: vi.fn(async (pin, firm) => ({ valid: passcodes[firm] === pin })),
    patchPreferences: vi.fn(async () => ({})),
  };
}

describe('Firm settings — account-level isolation', () => {
  let backend;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    backend = fakeBackend();
    vi.spyOn(authStore, 'getToken').mockReturnValue('test-token');
    Object.entries(backend).forEach(([k, fn]) => {
      if (typeof fn === 'function') vi.spyOn(api.firmSettings, k).mockImplementation(fn);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Account A enabling a setting leaves Account B unchanged, locally and on the server', async () => {
    settingsStorage.updateSetting('stopSaleNegativeStock', true, FIRM_A);
    settingsStorage.updateSetting('currency', '$', FIRM_A);
    settingsStorage.updateSetting('stopSaleNegativeStock', false, FIRM_B);
    await settingsStorage.flushNow();

    expect(settingsStorage.getSetting('stopSaleNegativeStock', null, FIRM_A)).toBe(true);
    expect(settingsStorage.getSetting('stopSaleNegativeStock', null, FIRM_B)).toBe(false);
    expect(settingsStorage.getSetting('currency', null, FIRM_B)).toBe('₹');

    // Changing the business currency also re-marks the Multi-Currency base (settingsStorage keeps them in sync),
    // so A's write carries the synced `currencies` list as well — still only for A.
    const { currencies, ...appA } = backend.db[FIRM_A].app;
    expect(appA).toEqual({ stopSaleNegativeStock: true, currency: '$' });
    if (currencies !== undefined) {
      expect(currencies.find((c) => c.isBase)?.symbol).toBe('$');
    }
    // B kept the default, so nothing was written for B at all.
    expect(backend.db[FIRM_B]).toBeUndefined();
    // Every write is pinned to the firm it was made in.
    backend.patch.mock.calls.forEach(([, , firm]) => expect([FIRM_A, FIRM_B]).toContain(firm));
  });

  it('only changed keys are sent (no defaults, no full-state dumps)', async () => {
    const full = settingsStorage.getSettings(FIRM_A);
    settingsStorage.updateSettings({ ...full, quickEntry: true }, FIRM_A);
    await settingsStorage.flushNow();
    expect(backend.patch).toHaveBeenCalledTimes(1);
    expect(backend.patch.mock.calls[0][1]).toEqual({ quickEntry: true });
  });

  it('hydration loads the server copy, so settings persist across devices / logins', async () => {
    backend.db[FIRM_A] = { app: { ewayBillNo: true, decimalPlaces: 3 } };
    await settingsStorage.hydrate(FIRM_A, { force: true });
    expect(settingsStorage.getSetting('ewayBillNo', null, FIRM_A)).toBe(true);
    expect(settingsStorage.getSetting('decimalPlaces', null, FIRM_A)).toBe(3);
    expect(settingsStorage.getSetting('ewayBillNo', null, FIRM_B)).toBe(false);
  });

  it('first sync migrates this firm’s browser-only settings, hashing the passcode server-side', async () => {
    localStorage.setItem(
      `taxzilla_settings_${FIRM_A}`,
      JSON.stringify({ godownManagement: false, enablePasscode: true, passcodePin: '4821', companyName: 'Taxzilla Accounts & Billing', gstinText: '29AAAAA0000A1Z5' })
    );
    await settingsStorage.hydrate(FIRM_A, { force: true });

    expect(backend.db[FIRM_A].app.godownManagement).toBe(false);
    expect(backend.db[FIRM_A].app.passcodePin).toBeUndefined();
    expect(backend.passcodes[FIRM_A]).toBe('4821');
    // Hardcoded placeholder identity is scrubbed instead of being printed on invoices.
    expect(settingsStorage.getSetting('companyName', null, FIRM_A)).toBe('');
    expect(settingsStorage.getSetting('gstinText', null, FIRM_A)).toBe('');
    expect(localStorage.getItem(`taxzilla_settings_${FIRM_A}`)).not.toContain('4821');
  });

  it('a firm without saved settings gets defaults, never another firm’s values', () => {
    localStorage.setItem('taxzilla_settings_TAZSP', JSON.stringify({ currency: '€', companyName: 'Other Co' }));
    expect(settingsStorage.getSetting('currency', null, FIRM_B)).toBe('₹');
    expect(settingsStorage.getSetting('companyName', null, FIRM_B)).toBe('');
  });

  it('passcode is verified per firm on the server', async () => {
    await settingsStorage.setPasscode('1357', FIRM_A);
    expect(await settingsStorage.verifyPasscode('1357', FIRM_A)).toBe(true);
    expect(await settingsStorage.verifyPasscode('1357', FIRM_B)).toBe(false);
    expect(settingsStorage.isPasscodeUnlocked(FIRM_A)).toBe(true);
    expect(settingsStorage.isPasscodeUnlocked(FIRM_B)).toBe(false);
  });

  it('global print configuration and overrides are per firm', async () => {
    await printResolver.saveGlobalPrintConfig({ paperSize: 'A5', companyName: 'Alpha Traders' }, FIRM_A);
    await printResolver.saveDocumentOverride('sale', { documentTitle: 'Bill of Supply' }, FIRM_A);
    await settingsStorage.flushNow();

    expect(printResolver.getGlobalPrintConfig(FIRM_A).paperSize).toBe('A5');
    expect(printResolver.getGlobalPrintConfig(FIRM_B).paperSize).not.toBe('A5');
    expect(printResolver.getGlobalPrintConfig(FIRM_B).companyName).toBe('');
    expect(printResolver.hasDocumentOverride('sale', FIRM_A)).toBe(true);
    expect(printResolver.hasDocumentOverride('sale', FIRM_B)).toBe(false);
    // Renderer-facing legacy keys are mirrored into the SAME firm only.
    expect(settingsStorage.getSetting('companyName', null, FIRM_A)).toBe('Alpha Traders');
    expect(settingsStorage.getSetting('companyName', null, FIRM_B)).toBe('');
    expect(backend.db[FIRM_A].print.global.paperSize).toBe('A5');
    expect(backend.db[FIRM_B]?.print).toBeUndefined();
  });

  it('validation errors from the server are reported and the server copy is restored', async () => {
    backend.patch.mockImplementationOnce(async () => {
      const err = new Error('decimalPlaces must be between 0 and 4');
      err.status = 422;
      throw err;
    });
    const statuses = [];
    const off = settingsStorage.onSyncStatus((s) => statuses.push(s.status));
    settingsStorage.updateSetting('decimalPlaces', 9, FIRM_A);
    await settingsStorage.flushNow();
    await new Promise((r) => setTimeout(r, 0));
    off();
    expect(statuses).toContain('error');
    expect(settingsStorage.getSyncStatus().message).toMatch(/decimalPlaces/);
    expect(backend.getAll).toHaveBeenCalledWith(FIRM_A);
  });
});
