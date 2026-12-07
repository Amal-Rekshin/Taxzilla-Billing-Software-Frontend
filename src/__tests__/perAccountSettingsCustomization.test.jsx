import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import Sidebar from '../components/Sidebar';
import SettingsView from '../components/views/SettingsView';
import { authStore } from '../services/api';
import settingsStorage, { getActiveFirmId } from '../utils/settingsStorage';

describe('Per-Account Settings Customization & Whole Application Reflection', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    settingsStorage.resetSettings();
  });

  it('1. getActiveFirmId accurately resolves across session, local, and authStore layers', () => {
    // Default fallback
    expect(getActiveFirmId()).toBe('TAZSP');

    // From authStore businessId
    authStore.setBusinessId('FIRM_AUTH_1');
    expect(getActiveFirmId()).toBe('FIRM_AUTH_1');

    // From sessionStorage override
    sessionStorage.setItem('taxzilla_active_firm_id', 'FIRM_SESSION_2');
    expect(getActiveFirmId()).toBe('FIRM_SESSION_2');

    // From localStorage override
    sessionStorage.removeItem('taxzilla_active_firm_id');
    localStorage.setItem('taxzilla_active_firm_id', 'FIRM_LOCAL_3');
    expect(getActiveFirmId()).toBe('FIRM_LOCAL_3');

    // Clean up
    localStorage.removeItem('taxzilla_active_firm_id');
    authStore.setBusinessId(null);
  });

  it('2. Account A and Account B maintain completely isolated customization across all sections', () => {
    const FIRM_A = 'ACC_ALPHA_CORP';
    const FIRM_B = 'ACC_BETA_RETAIL';

    // Configure Section 1 (GENERAL) & Section 2 (TRANSACTION) for Firm A
    settingsStorage.updateSetting('currency', '$', FIRM_A);
    settingsStorage.updateSetting('decimalPlaces', 3, FIRM_A);
    settingsStorage.updateSetting('cashSaleByDefault', true, FIRM_A);
    settingsStorage.updatePrefix('sale', 'ALP', FIRM_A);

    // Configure Section 3 (PRINT) & Section 4 (TAXES & GST) for Firm A
    settingsStorage.updateSetting('selectedTemplate', 'modern', FIRM_A);
    settingsStorage.updateSetting('themeColor', '#2563EB', FIRM_A);
    settingsStorage.updateSetting('reverseCharge', true, FIRM_A);
    settingsStorage.updateSetting('enableTcs', true, FIRM_A);

    // Configure Section 6 (PARTY) & Section 7 (ITEM) for Firm A
    settingsStorage.updateSetting('partyField_1_name', 'VIP Member ID', FIRM_A);
    settingsStorage.updateSetting('itemCustomField_1', 'Garment Size', FIRM_A);
    settingsStorage.updateSetting('itemCustomField_2', 'Fabric Material', FIRM_A);

    // Configure Section 8 (SERVICE REMINDERS) & Section 9 (ACCOUNTING) & Section 10 (MULTI CURRENCY) for Firm A
    settingsStorage.updateSetting('reminderIntervalDays', 180, FIRM_A);
    settingsStorage.updateSetting('accountingBasis', 'Cash', FIRM_A);
    settingsStorage.updateSetting('liveExchangeRate', true, FIRM_A);

    // Configure Firm B with completely different customizations
    settingsStorage.updateSetting('currency', '€', FIRM_B);
    settingsStorage.updateSetting('decimalPlaces', 0, FIRM_B);
    settingsStorage.updateSetting('cashSaleByDefault', false, FIRM_B);
    settingsStorage.updatePrefix('sale', 'BET', FIRM_B);
    settingsStorage.updateSetting('selectedTemplate', 'stylish', FIRM_B);
    settingsStorage.updateSetting('themeColor', '#059669', FIRM_B);
    settingsStorage.updateSetting('reverseCharge', false, FIRM_B);
    settingsStorage.updateSetting('partyField_1_name', 'Distributor Tier', FIRM_B);
    settingsStorage.updateSetting('itemCustomField_1', 'Engine Model', FIRM_B);
    settingsStorage.updateSetting('reminderIntervalDays', 30, FIRM_B);
    settingsStorage.updateSetting('accountingBasis', 'Accrual', FIRM_B);
    settingsStorage.updateSetting('liveExchangeRate', false, FIRM_B);

    // Verify Firm A customizations remain intact and untouched
    const settingsA = settingsStorage.getSettings(FIRM_A);
    expect(settingsA.currency).toBe('$');
    expect(settingsA.decimalPlaces).toBe(3);
    expect(settingsA.cashSaleByDefault).toBe(true);
    expect(settingsStorage.getPrefix('sale', 'INV', FIRM_A)).toBe('ALP');
    expect(settingsA.selectedTemplate).toBe('modern');
    expect(settingsA.themeColor).toBe('#2563EB');
    expect(settingsA.reverseCharge).toBe(true);
    expect(settingsA.enableTcs).toBe(true);
    expect(settingsA.partyField_1_name).toBe('VIP Member ID');
    expect(settingsA.itemCustomField_1).toBe('Garment Size');
    expect(settingsA.reminderIntervalDays).toBe(180);
    expect(settingsA.accountingBasis).toBe('Cash');
    expect(settingsA.liveExchangeRate).toBe(true);

    // Verify Firm B customizations are isolated and correct
    const settingsB = settingsStorage.getSettings(FIRM_B);
    expect(settingsB.currency).toBe('€');
    expect(settingsB.decimalPlaces).toBe(0);
    expect(settingsB.cashSaleByDefault).toBe(false);
    expect(settingsStorage.getPrefix('sale', 'INV', FIRM_B)).toBe('BET');
    expect(settingsB.selectedTemplate).toBe('stylish');
    expect(settingsB.themeColor).toBe('#059669');
    expect(settingsB.reverseCharge).toBe(false);
    expect(settingsB.partyField_1_name).toBe('Distributor Tier');
    expect(settingsB.itemCustomField_1).toBe('Engine Model');
    expect(settingsB.reminderIntervalDays).toBe(30);
    expect(settingsB.accountingBasis).toBe('Accrual');
    expect(settingsB.liveExchangeRate).toBe(false);
  });

  it('3. SettingsView displays active account header and switches dynamically', () => {
    localStorage.setItem(
      'taxzilla_active_firm',
      JSON.stringify({ id: 'FIRM_CORP_99', name: 'Apex Global Enterprises' })
    );

    const html = renderToString(
      <MemoryRouter>
        <SettingsView />
      </MemoryRouter>
    );

    expect(html).toContain('Settings');
    expect(html).toContain('Account:');
    expect(html).toContain('Apex Global Enterprises');
  });

  it('4. Whole application reflects feature toggles when customized per account', () => {
    authStore.setUser({
      id: 'admin-1',
      accountType: 'ADMIN',
      role: 'ROLE_ADMIN',
      email: 'admin@taxzilla.in',
    });

    // Customization 1: Disable Accounting Module and Delivery Challan for Account A
    const sidebarHtml = renderToString(
      <MemoryRouter>
        <Sidebar
          activeRoute="home"
          appSettings={{
            enableAccountingModule: false,
            deliveryChallan: false,
          }}
        />
      </MemoryRouter>
    );

    expect(sidebarHtml).not.toContain('General Ledger');
    expect(sidebarHtml).not.toContain('Delivery Challan');

    // Customization 2: Enable Accounting Module for Account B
    const sidebarHtmlB = renderToString(
      <MemoryRouter>
        <Sidebar
          activeRoute="home"
          appSettings={{
            enableAccountingModule: true,
            deliveryChallan: true,
          }}
        />
      </MemoryRouter>
    );
    expect(sidebarHtmlB).toContain('Accounting');

    // Sub-menus render only inside an expanded group (accordion), so open "Sale" and check the
    // Delivery Challan switch in both directions.
    const saleSubmenuLabels = (deliveryChallan) => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const root = createRoot(host);
      act(() => {
        root.render(
          <MemoryRouter>
            <Sidebar activeRoute="home" appSettings={{ enableAccountingModule: true, deliveryChallan }} />
          </MemoryRouter>
        );
      });
      const saleButton = Array.from(host.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Sale');
      expect(saleButton).toBeTruthy();
      act(() => saleButton.click());
      const text = host.textContent;
      act(() => root.unmount());
      host.remove();
      return text;
    };
    expect(saleSubmenuLabels(true)).toContain('Delivery Challan');
    expect(saleSubmenuLabels(false)).not.toContain('Delivery Challan');
  });
});

