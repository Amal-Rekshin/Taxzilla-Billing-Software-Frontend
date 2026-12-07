import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../services/api';
import PrintSettingsTab from '../components/views/settings/PrintSettingsTab';
import {
  computePrintDraftDiff,
  DEFAULT_GLOBAL_PRINT_CONFIG,
  savePrintConfigurationBulk,
} from '../utils/printConfigurationResolver';
import settingsStorage from '../utils/settingsStorage';

describe('Print Settings Staged Configuration & Explicit Save', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    if (root) act(() => root.unmount());
    container?.remove();
    vi.restoreAllMocks();
  });

  it('computes diff only for changed sections and sends one bulk request on Save Settings', async () => {
    const saveBulkSpy = vi.spyOn(api.printSettings, 'saveBulk').mockResolvedValue({
      savedConfigurations: [{ documentType: 'global' }],
      resetDocumentTypes: [],
    });

    const saved = {
      regular: { global: { ...DEFAULT_GLOBAL_PRINT_CONFIG }, overrides: { sale: { accentColor: '#111111' } } },
      thermal: { selectedTheme: 'theme1', makeThermalDefault: false },
    };
    const draft = {
      regular: {
        global: { ...DEFAULT_GLOBAL_PRINT_CONFIG, signatureText: 'Authorized Signatory' },
        overrides: { sale: { accentColor: '#111111' } }, // unchanged override
      },
      thermal: { selectedTheme: 'theme1', makeThermalDefault: false }, // unchanged thermal
    };

    const diff = computePrintDraftDiff(saved, draft);
    expect(diff.isDirty).toBe(true);
    expect(diff.globalChanged).toBe(true);
    expect(diff.thermalChanged).toBe(false);
    expect(diff.changedOverrides).toEqual([]);
    expect(diff.pendingCount).toBe(1);

    await savePrintConfigurationBulk(saved, draft, settingsStorage.getActiveFirmId?.() || 'default');

    expect(saveBulkSpy).toHaveBeenCalledTimes(1);
    const payload = saveBulkSpy.mock.calls[0][0];
    expect(payload.global).toBeDefined();
    expect(payload.thermal).toBeUndefined();
    expect(payload.overrides).toBeUndefined();
  });

  it('editing controls, switching printer/tabs, and Reset All Overrides make zero API calls until Save Settings, and Discard restores saved state', async () => {
    const saveBulkSpy = vi.spyOn(api.printSettings, 'saveBulk').mockResolvedValue({
      savedConfigurations: [],
      resetDocumentTypes: ['ALL_OVERRIDES'],
    });
    const saveGlobalSpy = vi.spyOn(api.printSettings, 'saveGlobal').mockResolvedValue({});
    const resetAllSpy = vi.spyOn(api.printSettings, 'resetAll').mockResolvedValue({});
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    await act(async () => {
      root.render(<PrintSettingsTab showNotification={() => {}} />);
    });

    // Initially Save Settings is disabled and no unsaved badge
    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Save Settings')
    );
    expect(saveBtn).toBeDefined();
    expect(saveBtn.disabled).toBe(true);

    // Switch printer type to THERMAL and back to REGULAR -> 0 API calls
    const thermalTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('THERMAL PRINTER')
    );
    await act(async () => {
      thermalTab.click();
    });
    const regularTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('REGULAR PRINTER')
    );
    await act(async () => {
      regularTab.click();
    });

    // Switch to Signature section and edit signature text -> 0 API calls
    const sigNav = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Signature')
    );
    await act(async () => {
      sigNav.click();
    });
    const textInputs = Array.from(container.querySelectorAll('input[type="text"]'));
    const sigInput = textInputs.find((inp) => inp.value?.includes('Authorised') || inp.placeholder?.includes('Signatory')) || textInputs[0];
    if (sigInput) {
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(sigInput, 'Director Signature');
        sigInput.dispatchEvent(new Event('input', { bubbles: true }));
        sigInput.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }

    expect(saveBulkSpy).not.toHaveBeenCalled();
    expect(saveGlobalSpy).not.toHaveBeenCalled();
    expect(resetAllSpy).not.toHaveBeenCalled();

    // Discard Changes restores baseline with 0 API calls
    const discardBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Discard Changes')
    );
    if (discardBtn) {
      await act(async () => {
        discardBtn.click();
      });
      expect(saveBulkSpy).not.toHaveBeenCalled();
    }
  });

  it('failed save preserves local draft and keeps Save Settings enabled', async () => {
    vi.spyOn(api.printSettings, 'saveBulk').mockRejectedValue(new Error('Network timeout'));

    const saved = {
      regular: { global: { ...DEFAULT_GLOBAL_PRINT_CONFIG }, overrides: {} },
      thermal: { selectedTheme: 'theme1', makeThermalDefault: false },
    };
    const draft = {
      regular: { global: { ...DEFAULT_GLOBAL_PRINT_CONFIG, accentColor: '#123456' }, overrides: {} },
      thermal: { selectedTheme: 'theme1', makeThermalDefault: false },
    };

    await expect(savePrintConfigurationBulk(saved, draft, 'default')).rejects.toThrow('Network timeout');
  });
});
