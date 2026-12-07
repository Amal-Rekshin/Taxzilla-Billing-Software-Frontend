import { describe, it, expect } from 'vitest';
import { setupMockStatesFetch } from './mockStates';
setupMockStatesFetch();

import { getTaxRateNumber, COMMON_GST_RATES, INDIAN_STATES, fetchIndianStates, getStateCode } from '../data/taxRates';

describe('taxRates module', () => {
  it('correctly extracts numeric percentage from GST strings', () => {
    expect(getTaxRateNumber('GST@18%')).toBe(18);
    expect(getTaxRateNumber('GST@5%')).toBe(5);
    expect(getTaxRateNumber('GST@12%')).toBe(12);
    expect(getTaxRateNumber('GST@28%')).toBe(28);
    expect(getTaxRateNumber('GST@0%')).toBe(0);
    expect(getTaxRateNumber('GST@0.25%')).toBe(0.25);
    expect(getTaxRateNumber('GST@3%')).toBe(3);
  });

  it('handles invalid or non-GST rate inputs safely', () => {
    expect(getTaxRateNumber('Select')).toBe(0);
    expect(getTaxRateNumber('None')).toBe(0);
    expect(getTaxRateNumber(null)).toBe(0);
    expect(getTaxRateNumber(undefined)).toBe(0);
    expect(getTaxRateNumber('')).toBe(0);
    expect(getTaxRateNumber(18)).toBe(18);
  });

  it('provides all standard Indian GST slabs in COMMON_GST_RATES', () => {
    expect(COMMON_GST_RATES).toContain('GST@0%');
    expect(COMMON_GST_RATES).toContain('GST@5%');
    expect(COMMON_GST_RATES).toContain('GST@12%');
    expect(COMMON_GST_RATES).toContain('GST@18%');
    expect(COMMON_GST_RATES).toContain('GST@28%');
  });

  it('contains Indian states list including major commercial centers and GST codes', async () => {
    await fetchIndianStates();
    expect(INDIAN_STATES.some(s => s.name === 'Maharashtra' && s.code === '27')).toBe(true);
    expect(INDIAN_STATES.some(s => s.name === 'Delhi' && s.code === '07')).toBe(true);
    expect(INDIAN_STATES.some(s => s.name === 'Karnataka' && s.code === '29')).toBe(true);
    expect(INDIAN_STATES.some(s => s.name === 'Tamil Nadu' && s.code === '33')).toBe(true);
    expect(INDIAN_STATES.some(s => s.name === 'Gujarat' && s.code === '24')).toBe(true);
    expect(INDIAN_STATES.includes('Maharashtra')).toBe(true);
    expect(getStateCode('Tamil Nadu')).toBe('33');
    expect(getStateCode('Maharashtra')).toBe('27');
    expect(getStateCode('Karnataka')).toBe('29');
    expect(getStateCode('Delhi')).toBe('07');
  });
});

