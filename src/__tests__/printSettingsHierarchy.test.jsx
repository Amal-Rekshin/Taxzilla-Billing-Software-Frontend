// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperSettingsView from '../components/views/developer/DeveloperSettingsView';
import OwnerSettingsView from '../components/views/owner/OwnerSettingsView';
import PrintSettingsTab from '../components/views/settings/PrintSettingsTab';
import api, { authStore } from '../services/api';
import {
  clearPrintBundleCache,
  DEFAULT_GLOBAL_PRINT_CONFIG,
  extractConfigDelta,
  hydratePrintBundle,
  resetPrintCustomization,
  resolveEffectivePrintConfig,
  savePrintConfigurationBulk,
} from '../utils/printConfigurationResolver';

describe('Print Settings Across Panels & 3-Level Inheritance Suite', () => {
  let container;
  let root;
  let queryClient;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    clearPrintBundleCache();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      if (root) root.unmount();
    });
    container?.remove();
    vi.restoreAllMocks();
    clearPrintBundleCache();
  });

  it('1. DeveloperSettingsView renders full PrintSettingsTab with Platform Default scope & Reset Platform Default', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('dev-token');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'dev-1', accountType: 'DEVELOPER', role: 'ROLE_DEVELOPER' });
    vi.spyOn(api.printSettings.developer, 'getBundle').mockResolvedValue({
      scope: 'PLATFORM',
      regular: { global: { paperSize: 'Letter' }, overrides: {} },
      thermal: {},
      inheritedRegular: { global: {}, overrides: {} },
      inheritedThermal: {},
      sources: { global: 'PLATFORM' },
    });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <DeveloperSettingsView />
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('Platform Default (Developer)');
    expect(container.textContent).toContain('Reset Platform Default');
    expect(container.textContent).toContain('REGULAR PRINTER');
    expect(container.textContent).toContain('THERMAL PRINTER');
    expect(container.textContent).toContain('Global Defaults');
    expect(container.textContent).toContain('Document Override');
    expect(container.textContent).toContain('Download PDF');
    expect(container.textContent).toContain('Test Print');
    expect(container.textContent).toContain('Save Settings');
  });

  it('2. OwnerSettingsView exposes Print tab with Owner/Firm selector and Reset Firm Default', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('owner-token');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'owner-1', accountType: 'OWNER', role: 'ROLE_OWNER' });
    vi.spyOn(api.owner.settings, 'get').mockResolvedValue({});
    vi.spyOn(api.owner.ipAllowlist, 'list').mockResolvedValue([]);
    vi.spyOn(api.printSettings.owner, 'getFirms').mockResolvedValue([
      { id: 'firm-1', name: 'Alpha Corp', organizationName: 'Org A', hasFirmOverride: false },
    ]);
    vi.spyOn(api.printSettings.owner, 'getBundle').mockResolvedValue({
      scope: 'OWNER',
      regular: { global: { paperSize: 'A4' }, overrides: {} },
      thermal: {},
      inheritedRegular: { global: { paperSize: 'A4' }, overrides: {} },
      inheritedThermal: {},
      sources: { global: 'PLATFORM' },
    });

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerSettingsView initialTab="print" />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    expect(container.textContent).toContain('Owner Default (All My Firms)');
    expect(container.textContent).toContain('Alpha Corp');
    expect(container.textContent).toContain('Reset Firm Default');
    expect(container.textContent).toContain('Download PDF');
    expect(container.textContent).toContain('Test Print');
  });

  it('3. End-to-end inheritance & delta save: Developer -> Owner -> Admin/User without cross-contamination', async () => {
    const firmId = '11111111-1111-1111-1111-111111111111';
    sessionStorage.setItem('taxzilla_active_firm_id', firmId);
    vi.spyOn(authStore, 'getToken').mockReturnValue('tok');

    // In-memory mock of the 3-tier backend store
    const db = { platform: {}, owner: {}, firm: {}, users: {} };
    const deepMergeObj = (a, b) => {
      const out = { ...a };
      Object.entries(b || {}).forEach(([k, v]) => {
        if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') {
          out[k] = deepMergeObj(out[k], v);
        } else {
          out[k] = v;
        }
      });
      return out;
    };

    const buildMockBundle = (scope, uid) => {
      const pG = db.platform.global || {};
      const oG = db.owner.global || {};
      const fG = db.firm.global || {};
      const uG = (db.users[uid] || {}).global || {};
      const pSale = db.platform.sale || {};
      const oSale = db.owner.sale || {};
      const fSale = db.firm.sale || {};
      const uSale = (db.users[uid] || {}).sale || {};

      if (scope === 'PLATFORM') {
        return {
          scope: 'PLATFORM',
          regular: { global: pG, overrides: Object.keys(pSale).length ? { sale: pSale } : {} },
          thermal: {},
          inheritedRegular: { global: {}, overrides: {} },
          inheritedThermal: {},
          sources: { global: 'PLATFORM' },
        };
      }
      if (scope === 'OWNER') {
        return {
          scope: 'OWNER',
          regular: {
            global: deepMergeObj(pG, oG),
            overrides: Object.keys(deepMergeObj(pSale, oSale)).length ? { sale: deepMergeObj(pSale, oSale) } : {},
          },
          thermal: {},
          inheritedRegular: { global: pG, overrides: Object.keys(pSale).length ? { sale: pSale } : {} },
          inheritedThermal: {},
          sources: { global: Object.keys(oG).length ? 'OWNER' : 'PLATFORM' },
        };
      }
      const inhG = deepMergeObj(deepMergeObj(pG, oG), fG);
      const inhSale = deepMergeObj(deepMergeObj(pSale, oSale), fSale);
      return {
        scope: 'USER',
        businessId: firmId,
        userId: uid,
        regular: {
          global: deepMergeObj(inhG, uG),
          overrides: Object.keys(deepMergeObj(inhSale, uSale)).length ? { sale: deepMergeObj(inhSale, uSale) } : {},
        },
        thermal: {},
        inheritedRegular: { global: inhG, overrides: Object.keys(inhSale).length ? { sale: inhSale } : {} },
        inheritedThermal: {},
        sources: { global: Object.keys(uG).length ? 'USER' : 'OWNER' },
      };
    };

    let currentUid = 'dev-1';
    vi.spyOn(authStore, 'getUser').mockImplementation(() => ({ id: currentUid }));

    vi.spyOn(api.printSettings.developer, 'getBundle').mockImplementation(async () => buildMockBundle('PLATFORM', 'dev-1'));
    vi.spyOn(api.printSettings.developer, 'saveBulk').mockImplementation(async (payload) => {
      if (payload.global) db.platform.global = JSON.parse(payload.global.configJson);
      if (payload.overrides?.sale) db.platform.sale = JSON.parse(payload.overrides.sale.configJson);
      return { bundle: buildMockBundle('PLATFORM', 'dev-1') };
    });

    vi.spyOn(api.printSettings.owner, 'getBundle').mockImplementation(async () => buildMockBundle('OWNER', 'owner-1'));
    vi.spyOn(api.printSettings.owner, 'saveBulk').mockImplementation(async (payload) => {
      if (payload.global) db.owner.global = deepMergeObj(db.owner.global || {}, JSON.parse(payload.global.configJson));
      if (payload.overrides?.sale) db.owner.sale = deepMergeObj(db.owner.sale || {}, JSON.parse(payload.overrides.sale.configJson));
      return { bundle: buildMockBundle('OWNER', 'owner-1') };
    });

    vi.spyOn(api.printSettings, 'getBundle').mockImplementation(async () => buildMockBundle('USER', currentUid));
    vi.spyOn(api.printSettings, 'saveBulk').mockImplementation(async (payload) => {
      db.users[currentUid] = db.users[currentUid] || {};
      if (payload.global) db.users[currentUid].global = deepMergeObj(db.users[currentUid].global || {}, JSON.parse(payload.global.configJson));
      if (payload.overrides?.sale) db.users[currentUid].sale = deepMergeObj(db.users[currentUid].sale || {}, JSON.parse(payload.overrides.sale.configJson));
      return { bundle: buildMockBundle('USER', currentUid) };
    });
    vi.spyOn(api.printSettings, 'resetMyCustomization').mockImplementation(async () => {
      delete db.users[currentUid];
      return buildMockBundle('USER', currentUid);
    });

    // Step 1: Developer saves Sales Invoice config
    const devSaved = { regular: { global: { ...DEFAULT_GLOBAL_PRINT_CONFIG }, overrides: {} }, thermal: {} };
    const devDraft = {
      regular: {
        global: { ...DEFAULT_GLOBAL_PRINT_CONFIG, paperSize: 'Letter', activeTemplate: 'modern' },
        overrides: { sale: { documentTitle: 'Dev Tax Invoice' } },
      },
      thermal: {},
    };
    await savePrintConfigurationBulk(devSaved, devDraft, null, { roleScope: 'PLATFORM' });

    // Step 2 & 3: Owner receives Developer template and saves only delta (footerText)
    currentUid = 'owner-1';
    const ownerHydrated = await hydratePrintBundle({ roleScope: 'OWNER', firmId: null, force: true });
    expect(ownerHydrated.regular.global.paperSize).toBe('Letter');
    expect(ownerHydrated.regular.overrides.sale.documentTitle).toBe('Dev Tax Invoice');

    const ownerSaved = {
      regular: { global: deepMergeObj(DEFAULT_GLOBAL_PRINT_CONFIG, ownerHydrated.regular.global), overrides: ownerHydrated.regular.overrides },
      thermal: {},
    };
    const ownerDraft = {
      regular: {
        global: { ...ownerSaved.regular.global, footerText: 'Owner Footer' },
        overrides: ownerSaved.regular.overrides,
      },
      thermal: {},
    };
    await savePrintConfigurationBulk(ownerSaved, ownerDraft, null, {
      roleScope: 'OWNER',
      inherited: { regular: ownerHydrated.inheritedRegular, thermal: ownerHydrated.inheritedThermal },
    });
    expect(db.owner.global).toEqual({ footerText: 'Owner Footer' });

    // Step 4 & 5: Admin receives Owner + Developer merged template, saves Admin-only override
    currentUid = 'admin-1';
    const adminHydrated = await hydratePrintBundle({ roleScope: 'USER', firmId, force: true });
    expect(adminHydrated.regular.global.paperSize).toBe('Letter');
    expect(adminHydrated.regular.global.footerText).toBe('Owner Footer');

    const adminSaved = {
      regular: { global: deepMergeObj(DEFAULT_GLOBAL_PRINT_CONFIG, adminHydrated.regular.global), overrides: adminHydrated.regular.overrides },
      thermal: {},
    };
    const adminDraft = {
      regular: {
        global: { ...adminSaved.regular.global, signatureLabel: 'Admin Only Signature' },
        overrides: adminSaved.regular.overrides,
      },
      thermal: {},
    };
    await savePrintConfigurationBulk(adminSaved, adminDraft, firmId, {
      roleScope: 'USER',
      inherited: { regular: adminHydrated.inheritedRegular, thermal: adminHydrated.inheritedThermal },
    });

    // Step 6 & 7: User receives Owner's template (NOT Admin's), saves User-only override
    currentUid = 'user-1';
    const userHydrated = await hydratePrintBundle({ roleScope: 'USER', firmId, force: true });
    expect(userHydrated.regular.global.footerText).toBe('Owner Footer');
    expect(userHydrated.regular.global.signatureLabel).toBe('Authorised Signatory');

    const userEffectiveBefore = resolveEffectivePrintConfig('sale', firmId);
    expect(userEffectiveBefore.paperSize).toBe('Letter');
    expect(userEffectiveBefore.footerText).toBe('Owner Footer');
    expect(userEffectiveBefore.signatureLabel).toBe('Authorised Signatory');

    const userSaved = {
      regular: { global: deepMergeObj(DEFAULT_GLOBAL_PRINT_CONFIG, userHydrated.regular.global), overrides: userHydrated.regular.overrides },
      thermal: {},
    };
    const userDraft = {
      regular: {
        global: userSaved.regular.global,
        overrides: { ...userSaved.regular.overrides, sale: { documentTitle: 'User Personal Bill' } },
      },
      thermal: {},
    };
    await savePrintConfigurationBulk(userSaved, userDraft, firmId, {
      roleScope: 'USER',
      inherited: { regular: userHydrated.inheritedRegular, thermal: userHydrated.inheritedThermal },
    });

    expect(resolveEffectivePrintConfig('sale', firmId).documentTitle).toBe('User Personal Bill');

    // Step 12: Reset My Customization restores Owner/Developer template
    const resetRes = await resetPrintCustomization({ roleScope: 'USER', firmId });
    expect(resetRes.regular.overrides.sale.documentTitle).toBe('Dev Tax Invoice');
    expect(resolveEffectivePrintConfig('sale', firmId).documentTitle).toBe('Dev Tax Invoice');

    // Verify extractConfigDelta only isolates changes
    expect(extractConfigDelta({ a: 1, theme: { primary: '#000', secondary: '#111' } }, { a: 1, theme: { primary: '#222', secondary: '#111' } }))
      .toEqual({ theme: { primary: '#222' } });
  });

  it('4. Reset confirmation dialog cancels reset when user declines', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('tok');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'user-1', accountType: 'USER' });
    vi.spyOn(api.printSettings, 'getBundle').mockResolvedValue({
      scope: 'USER',
      regular: { global: {}, overrides: {} },
      thermal: {},
      inheritedRegular: { global: {}, overrides: {} },
      inheritedThermal: {},
      sources: { global: 'SYSTEM' },
    });
    const resetSpy = vi.spyOn(api.printSettings, 'resetMyCustomization').mockResolvedValue({});
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    await act(async () => {
      root.render(<PrintSettingsTab roleScope="USER" showNotification={() => {}} />);
    });

    const resetBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Reset My Customization')
    );
    expect(resetBtn).toBeDefined();
    await act(async () => {
      resetBtn.click();
    });

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(resetSpy).not.toHaveBeenCalled();
  });
});
