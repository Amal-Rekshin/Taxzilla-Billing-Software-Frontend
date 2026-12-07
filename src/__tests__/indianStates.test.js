import { describe, it, expect, beforeAll } from 'vitest';
import { setupMockStatesFetch } from './mockStates';
setupMockStatesFetch();

import {
  fetchIndianStates,
  getIndianStates,
  getStateCode,
  getStateName,
  isIndianState,
  INDIAN_STATES,
  DEFAULT_INDIAN_STATES,
} from '../data/indianStates';
import { resolveGstStateCode, STATE_TO_GST_CODE, GST_CODE_TO_STATE } from '../utils/partiesStorage';

describe('Dynamic Indian States and GST State Codes', () => {
  beforeAll(async () => {
    await fetchIndianStates(true);
  });

  it('fetches all Indian states and Union Territories dynamically from backend', () => {
    const states = getIndianStates();
    expect(states.length).toBeGreaterThanOrEqual(37);

    // Verify properties
    const tn = states.find((s) => s.code === '33');
    expect(tn).toBeDefined();
    expect(tn.name).toBe('Tamil Nadu');
    expect(tn.displayName).toBe('33 - Tamil Nadu');
  });

  it('accurately resolves 2-digit GST state codes from state names', () => {
    expect(getStateCode('Tamil Nadu')).toBe('33');
    expect(getStateCode('Maharashtra')).toBe('27');
    expect(getStateCode('Karnataka')).toBe('29');
    expect(getStateCode('Delhi')).toBe('07');
    expect(getStateCode('Gujarat')).toBe('24');
    expect(getStateCode('Uttar Pradesh')).toBe('09');
    expect(getStateCode('West Bengal')).toBe('19');
    expect(getStateCode('Kerala')).toBe('32');
  });

  it('accurately resolves 2-digit GST state codes from formatted strings and numbers', () => {
    expect(getStateCode('33 - Tamil Nadu')).toBe('33');
    expect(getStateCode('27 - Maharashtra')).toBe('27');
    expect(getStateCode('33')).toBe('33');
    expect(getStateCode('7')).toBe('07');
    // No guessed default state: unknown stays empty so the user is asked (GST place-of-supply rule).
    expect(getStateCode('')).toBe('');
    expect(getStateCode(null)).toBe('');
    expect(getStateCode('State')).toBe('');
  });

  it('accurately resolves state names from 2-digit GST codes', () => {
    expect(getStateName('33')).toBe('Tamil Nadu');
    expect(getStateName('27')).toBe('Maharashtra');
    expect(getStateName('29')).toBe('Karnataka');
    expect(getStateName('07')).toBe('Delhi');
    expect(getStateName('7')).toBe('Delhi');
  });

  it('validates state existence with isIndianState', () => {
    expect(isIndianState('Tamil Nadu')).toBe(true);
    expect(isIndianState('33')).toBe(true);
    expect(isIndianState('Maharashtra')).toBe(true);
    expect(isIndianState('NonExistentState')).toBe(false);
  });

  it('integrates seamlessly with partiesStorage without hardcoded data', () => {
    expect(resolveGstStateCode('Tamil Nadu')).toBe('33');
    expect(resolveGstStateCode('33 - Tamil Nadu')).toBe('33');
    expect(resolveGstStateCode('Maharashtra')).toBe('27');
    expect(STATE_TO_GST_CODE['tamil nadu']).toBe('33');
    expect(GST_CODE_TO_STATE['33']).toBe('Tamil Nadu');
  });

  it('updates DEFAULT_INDIAN_STATES in-place with data from backend gst_states', () => {
    expect(DEFAULT_INDIAN_STATES.length).toBeGreaterThanOrEqual(37);
    const tn = DEFAULT_INDIAN_STATES.find((s) => s.code === '33');
    expect(tn).toBeDefined();
    expect(tn.name).toBe('Tamil Nadu');
    const dl = DEFAULT_INDIAN_STATES.find((s) => s.code === '07');
    expect(dl).toBeDefined();
    expect(dl.name).toBe('Delhi');
  });
});
