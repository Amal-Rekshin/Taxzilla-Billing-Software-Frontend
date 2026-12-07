import { beforeEach, describe, expect, it } from 'vitest';
import { getActiveGstRates } from '../data/taxRates';
import settingsStorage from '../utils/settingsStorage';

describe('Taxes & GST Settings Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    settingsStorage.resetSettings();
  });

  it('1. Default GST settings are initialized properly', () => {
    expect(settingsStorage.getSetting('enableGst')).toBe(true);
    expect(settingsStorage.getSetting('enableHsnSac')).toBe(true);
    expect(settingsStorage.getSetting('additionalCess')).toBe(false);
    expect(settingsStorage.getSetting('reverseCharge')).toBe(false);
    expect(settingsStorage.getSetting('enablePlaceOfSupply')).toBe(true);
    expect(settingsStorage.getSetting('compositeScheme')).toBe(false);
    expect(settingsStorage.getSetting('enableTcs')).toBe(false);
    expect(settingsStorage.getSetting('enableTds')).toBe(false);
  });

  it('2. Alias resolution for compositeScheme, enableTcs, and enableTds', () => {
    settingsStorage.updateSetting('compositeScheme', true);
    expect(settingsStorage.getSetting('compositeScheme')).toBe(true);
    expect(settingsStorage.getSetting('compositionScheme')).toBe(true);

    settingsStorage.updateSetting('enableTcs', true);
    expect(settingsStorage.getSetting('enableTcs')).toBe(true);
    expect(settingsStorage.getSetting('tcsEnabled')).toBe(true);

    settingsStorage.updateSetting('enableTds', true);
    expect(settingsStorage.getSetting('enableTds')).toBe(true);
    expect(settingsStorage.getSetting('tdsEnabled')).toBe(true);
  });

  it('3. Custom tax rates are persisted and reflected in getActiveGstRates', () => {
    const customRate = { id: 999, name: 'SpecialCess@15%', rate: '15', category: 'Cess' };
    const currentRates = settingsStorage.getSetting('taxRatesList', []);
    settingsStorage.updateSetting('taxRatesList', [...currentRates, customRate]);

    const activeRates = getActiveGstRates();
    expect(activeRates).toContain('SpecialCess@15%');
  });

  it('4. Custom tax groups are persisted and reflected in getActiveGstRates', () => {
    const customGroup = { id: 888, name: 'GST@35%', sub1: 'SGST@17.5%', sub2: 'CGST@17.5%' };
    const currentGroups = settingsStorage.getSetting('taxGroupsList', []);
    settingsStorage.updateSetting('taxGroupsList', [...currentGroups, customGroup]);

    const activeRates = getActiveGstRates();
    expect(activeRates).toContain('GST@35%');
  });

  it('5. Disabling GST restricts active rates to None and Exempt', () => {
    settingsStorage.updateSetting('enableGst', false);
    const rates = getActiveGstRates();
    expect(rates).toEqual(['None', 'Exempt']);
  });

  it('6. Deleting rates/groups removes them from getActiveGstRates and keeps changes isolated per firm', () => {
    const FIRM_A = '11111111-1111-4111-8111-111111111111';
    const FIRM_B = '22222222-2222-4222-8222-222222222222';

    // Remove GST@28% and IGST@28% for Firm A only, and add a custom rate
    const groupsA = settingsStorage.getSetting('taxGroupsList', [], FIRM_A).filter((g) => g.name !== 'GST@28%');
    const ratesA = [
      ...settingsStorage.getSetting('taxRatesList', [], FIRM_A).filter((r) => r.name !== 'IGST@28%'),
      { id: 777, name: 'VAT@10%', rate: '10', category: 'VAT' },
    ];
    settingsStorage.updateSettings({ taxGroupsList: groupsA, taxRatesList: ratesA }, FIRM_A);

    const activeA = getActiveGstRates(FIRM_A);
    expect(activeA).not.toContain('GST@28%');
    expect(activeA).not.toContain('IGST@28%');
    expect(activeA).toContain('VAT@10%');
    expect(activeA[0]).toBe('None');
    expect(activeA[activeA.length - 1]).toBe('Exempt');

    // Firm B still has its own default GST@28% and IGST@28% and does not see Firm A's VAT@10%
    const activeB = getActiveGstRates(FIRM_B);
    expect(activeB).toContain('GST@28%');
    expect(activeB).toContain('IGST@28%');
    expect(activeB).not.toContain('VAT@10%');
  });
});

