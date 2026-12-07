import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import MultiCurrencySettingsTab from '../components/views/settings/MultiCurrencySettingsTab';
import GeneralSettingsTab from '../components/views/settings/GeneralSettingsTab';
import settingsStorage from '../utils/settingsStorage';
import { formatMoney } from '../utils/money';
import { formatCurrency as formatDocCurrency } from '../utils/documentDataService';
import { formatCurrency as formatDashboardCurrency } from '../features/dashboard/utils/formatCurrency';

describe('Multi-Currency Settings & Reflection Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    settingsStorage.resetSettings();
  });

  it('1. Default multi-currency configuration is initialized in settingsStorage', () => {
    expect(settingsStorage.getSetting('liveExchangeRate')).toBe(false);

    const currs = settingsStorage.getCurrencies();
    expect(currs).toHaveLength(5);

    const inr = currs.find((c) => c.symbol === '₹');
    expect(inr).toBeDefined();
    expect(inr.name).toBe('Indian Rupee');
    expect(inr.isBase).toBe(true);

    const usd = currs.find((c) => c.symbol === '$');
    expect(usd).toBeDefined();
    expect(usd.name).toBe('US Dollar');
    expect(usd.exchangeRate).toBe('86.40');

    const eur = currs.find((c) => c.symbol === '€');
    expect(eur).toBeDefined();
    expect(eur.exchangeRate).toBe('93.20');

    const gbp = currs.find((c) => c.symbol === '£');
    expect(gbp).toBeDefined();
    expect(gbp.exchangeRate).toBe('109.80');

    const aed = currs.find((c) => c.symbol === 'AED');
    expect(aed).toBeDefined();
    expect(aed.exchangeRate).toBe('23.50');
  });

  it('2. getBaseCurrency returns primary base and setBaseCurrency switches base reactively', () => {
    const base = settingsStorage.getBaseCurrency();
    expect(base.name).toBe('Indian Rupee');
    expect(base.symbol).toBe('₹');
    expect(base.isBase).toBe(true);

    // Switch base to USD
    const usd = settingsStorage.getCurrencies().find((c) => c.symbol === '$');
    settingsStorage.setBaseCurrency(usd.id);

    const newBase = settingsStorage.getBaseCurrency();
    expect(newBase.symbol).toBe('$');
    expect(newBase.isBase).toBe(true);
    expect(newBase.exchangeRate).toBe('1.0');

    const currs = settingsStorage.getCurrencies();
    const prevBase = currs.find((c) => c.symbol === '₹');
    expect(prevBase.isBase).toBe(false);
  });

  it('3. addCurrency and deleteCurrency persist updates to settingsStorage', () => {
    settingsStorage.addCurrency({
      name: 'Singapore Dollar',
      symbol: 'SGD',
      exchangeRate: '64.50',
      setDate: '10/11/2026',
      isBase: false,
    });

    let currs = settingsStorage.getCurrencies();
    expect(currs).toHaveLength(6);
    const sgd = currs.find((c) => c.symbol === 'SGD');
    expect(sgd).toBeDefined();
    expect(sgd.name).toBe('Singapore Dollar');

    settingsStorage.deleteCurrency(sgd.id);
    currs = settingsStorage.getCurrencies();
    expect(currs).toHaveLength(5);
    expect(currs.find((c) => c.symbol === 'SGD')).toBeUndefined();
  });

  it('4. MultiCurrencySettingsTab renders all elements matching the screenshot', () => {
    const settingsState = {
      ...settingsStorage.getSettings(),
      liveExchangeRate: false,
    };

    const html = renderToString(
      <MultiCurrencySettingsTab
        settingsState={settingsState}
        handleCheckboxChange={() => {}}
        handleValueChange={() => {}}
        showNotification={() => {}}
        InfoTag={() => <span>i</span>}
      />
    );

    // Header & Action Button
    expect(html).toContain('Multi-Currency Management');
    expect(html).toContain(
      'Invoice international clients, accept foreign currency payments, and convert balances using live or custom exchange rates.'
    );
    expect(html).toContain('+ Add New Currency');

    // Table Column Headers
    expect(html).toContain('Currency Name');
    expect(html).toContain('Symbol');
    expect(html).toContain('Exchange Rate (vs Base)');
    expect(html).toContain('Effective Date');
    expect(html).toContain('Base Currency');
    expect(html).toContain('Actions');

    // Currency Rows
    expect(html).toContain('Indian Rupee');
    expect(html).toContain('1 ₹ = 1.00 (Base)');
    expect(html).toContain('PRIMARY BASE');

    expect(html).toContain('US Dollar');
    expect(html).toContain('1 $ = ₹ 86.40');

    expect(html).toContain('Euro');
    expect(html).toContain('1 € = ₹ 93.20');

    expect(html).toContain('British Pound');
    expect(html).toContain('1 £ = ₹ 109.80');

    expect(html).toContain('UAE Dirham');
    expect(html).toContain('1 AED = ₹ 23.50');

    // Actions & Make Base buttons
    expect(html).toContain('Make Base');
  });

  // The Live FX toggle and the announcement banner were removed from this tab (2026-12-04); the setting itself remains.
  it('5. Live FX rate setting is stored, and the tab no longer shows a Live FX toggle', () => {
    settingsStorage.updateSetting('liveExchangeRate', true);
    expect(settingsStorage.getSetting('liveExchangeRate')).toBe(true);

    const html = renderToString(
      <MultiCurrencySettingsTab
        settingsState={{ liveExchangeRate: true }}
        handleCheckboxChange={() => {}}
        handleValueChange={() => {}}
        showNotification={() => {}}
        InfoTag={() => <span>i</span>}
      />
    );

    expect(html).toContain('Multi-Currency Management');
    expect(html).not.toContain('Live FX Rates (RBI / Forex API)');
  });

  it('6. Currencies added in Multi-Currency Management appear in GeneralSettingsTab Business Currency dropdown', () => {
    settingsStorage.addCurrency({
      name: 'Singapore Dollar',
      symbol: 'SGD',
      exchangeRate: '64.50',
      setDate: '10/11/2026',
      isBase: false,
    });

    const html = renderToString(
      <GeneralSettingsTab
        settingsState={settingsStorage.getSettings()}
        handleCheckboxChange={() => {}}
        handleValueChange={() => {}}
        setSettingsState={() => {}}
        showNotification={() => {}}
      />
    );

    expect(html).toContain('SGD (Singapore Dollar)');
    expect(html).toContain('₹ (Indian Rupee)');
  });

  it('7. Updating Business Currency syncs Multi-Currency Primary Base and updates app-wide currency formatters for that firm', () => {
    settingsStorage.addCurrency({
      name: 'Singapore Dollar',
      symbol: 'SGD',
      exchangeRate: '64.50',
      setDate: '10/11/2026',
      isBase: false,
    });

    // Simulate selecting SGD in General Settings -> Business Currency
    settingsStorage.updateSetting('currency', 'SGD');

    const base = settingsStorage.getBaseCurrency();
    expect(base.symbol).toBe('SGD');
    expect(base.isBase).toBe(true);
    expect(base.exchangeRate).toBe('1.0');

    const inr = settingsStorage.getCurrencies().find((c) => c.symbol === '₹');
    expect(inr.isBase).toBe(false);

    // App-wide formatters reflect SGD
    expect(formatMoney(100)).toBe('SGD100.00');
    expect(formatDashboardCurrency(100)).toBe('SGD100.00');
    expect(formatDocCurrency(100)).toBe('SGD 100.00');

    // Tenant isolation: another firm still has its own default currency (₹)
    const otherFirm = '99999999-9999-4999-8999-999999999999';
    expect(settingsStorage.getBaseCurrency(otherFirm).symbol).toBe('₹');
    expect(settingsStorage.getCurrencies(otherFirm).find((c) => c.symbol === 'SGD')).toBeUndefined();
  });
});

