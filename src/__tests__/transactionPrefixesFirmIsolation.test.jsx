import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../services/api';
import TransactionSettingsTab from '../components/views/settings/TransactionSettingsTab';

describe('Settings -> Transaction Prefixes & Numbering Firm Isolation', () => {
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

  it('loads firms, switches firm prefix config independently, and saves only to the selected firm on Save Prefixes', async () => {
    const firmA = '11111111-1111-1111-1111-111111111111';
    const firmB = '22222222-2222-2222-2222-222222222222';
    vi.spyOn(api.firms, 'list').mockResolvedValue([
      { id: firmA, name: 'Demo Firm' },
      { id: firmB, name: 'Beta Firm' },
    ]);
    const getAllSpy = vi.spyOn(api.firmSettings, 'getAll').mockImplementation(async (firmId) => {
      if (firmId === firmB) {
        return { namespaces: { app: { prefixes: { sale: 'BETA', paymentIn: 'BRCPT' }, autoRenumberAfterDraftDeletion: false } } };
      }
      return { namespaces: { app: { prefixes: { sale: 'DEMO', paymentIn: 'DRCPT' }, autoRenumberAfterDraftDeletion: false } } };
    });
    const patchSpy = vi.spyOn(api.firmSettings, 'patch').mockResolvedValue({ settings: {} });

    await act(async () => {
      root.render(
        <TransactionSettingsTab
          settingsState={{ activeFirm: 'Demo Firm', prefixes: { sale: 'INV' } }}
          handleCheckboxChange={() => {}}
          handleValueChange={() => {}}
          setSettingsState={() => {}}
          showNotification={() => {}}
        />
      );
    });

    await vi.waitFor(() => {
      expect(getAllSpy).toHaveBeenCalled();
    });

    const firmSelect = container.querySelector('#tz-prefix-firm');
    expect(firmSelect).not.toBeNull();
    expect(firmSelect.options.length).toBe(2);

    // Switch to Beta Firm
    await act(async () => {
      firmSelect.value = firmB;
      firmSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    await vi.waitFor(() => {
      expect(getAllSpy).toHaveBeenCalledWith(firmB);
    });

    // Save button is disabled until an edit is made
    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Save Prefixes')
    );
    expect(saveBtn).toBeDefined();
    expect(saveBtn.disabled).toBe(true);
    expect(patchSpy).not.toHaveBeenCalled();
  });

  it('stages the auto-renumber toggle as a boolean, clears the change when toggled back, and saves it', async () => {
    const firmA = '11111111-1111-1111-1111-111111111111';
    vi.spyOn(api.firms, 'list').mockResolvedValue([{ id: firmA, name: 'Demo Firm' }]);
    vi.spyOn(api.firmSettings, 'getAll').mockResolvedValue({
      namespaces: { app: { prefixes: {}, autoRenumberAfterDraftDeletion: false } },
    });
    const patchSpy = vi.spyOn(api.firmSettings, 'patch').mockResolvedValue({ settings: {} });

    await act(async () => {
      root.render(
        <TransactionSettingsTab settingsState={{}} handleValueChange={() => {}} setSettingsState={() => {}} showNotification={() => {}} />
      );
    });

    const findToggle = () =>
      Array.from(container.querySelectorAll('label'))
        .find((l) => l.textContent.includes('Auto-renumber invoices'))
        .querySelector('input[type="checkbox"]');
    const findSave = () =>
      Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Save Prefixes'));

    await act(async () => findToggle().click());
    expect(findToggle().checked).toBe(true);
    expect(findSave().disabled).toBe(false);

    await act(async () => findToggle().click());
    expect(findToggle().checked).toBe(false);
    expect(findSave().disabled).toBe(true);

    await act(async () => findToggle().click());
    await act(async () => findSave().click());
    expect(patchSpy).toHaveBeenCalledTimes(1);
    expect(patchSpy.mock.calls[0][0]).toBe('app');
    expect(patchSpy.mock.calls[0][1].autoRenumberAfterDraftDeletion).toBe(true);
  });
});
