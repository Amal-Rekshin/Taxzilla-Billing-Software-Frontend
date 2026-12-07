import { describe, expect, it } from 'vitest';
import {
  classifySupply,
  describeUnknownSupply,
  getGstStateName,
  resolveCompanyState,
  resolveStateCode,
  resolveSupplyState,
  stateCodeFromGstin,
} from '../utils/gstStates';
import { resolveGstType, getGstTypeWarning } from '../utils/documentDataService';

const TN_GSTIN = '33AAACT2727Q1Z3';
const KA_GSTIN = '29AABCU9603R1ZJ';

describe('resolveStateCode', () => {
  it('resolves state names, case-insensitively', () => {
    expect(resolveStateCode('Karnataka')).toBe('29');
    expect(resolveStateCode('tamil nadu')).toBe('33');
    expect(resolveStateCode('  TAMIL NADU ')).toBe('33');
  });

  it('resolves a code in brackets, a bare 2-digit code and a leading code', () => {
    expect(resolveStateCode('Tamil Nadu (33)')).toBe('33');
    expect(resolveStateCode('Karnataka (29)')).toBe('29');
    expect(resolveStateCode('33')).toBe('33');
    expect(resolveStateCode('33 - Tamil Nadu')).toBe('33');
  });

  it('prefers the bracket code over the name, in the documented order', () => {
    expect(resolveStateCode('Karnataka (33)')).toBe('33');
  });

  it('resolves aliases and legacy spellings', () => {
    expect(resolveStateCode('Orissa')).toBe('21');
    expect(resolveStateCode('Pondicherry')).toBe('34');
    expect(resolveStateCode('Jammu & Kashmir')).toBe('01');
    expect(resolveStateCode('TN')).toBe('33');
  });

  it('finds a state name inside a longer address-like string', () => {
    expect(resolveStateCode('Chennai, Tamil Nadu 600001')).toBe('33');
  });

  it('returns "" for unknown input, never a default state', () => {
    expect(resolveStateCode('')).toBe('');
    expect(resolveStateCode(null)).toBe('');
    expect(resolveStateCode(undefined)).toBe('');
    expect(resolveStateCode('Atlantis')).toBe('');
    expect(resolveStateCode('99')).toBe('');
    expect(resolveStateCode('Atlantis (99)')).toBe('');
    expect(resolveStateCode('Select')).toBe('');
  });
});

describe('GSTIN state', () => {
  it('uses the first two digits when they are a real state code', () => {
    expect(stateCodeFromGstin(TN_GSTIN)).toBe('33');
    expect(stateCodeFromGstin(` ${KA_GSTIN.toLowerCase()} `)).toBe('29');
    expect(stateCodeFromGstin('99AABCU9603R1ZJ')).toBe('');
    expect(stateCodeFromGstin('')).toBe('');
  });

  it('getGstStateName is the inverse of the code', () => {
    expect(getGstStateName('33')).toBe('Tamil Nadu');
    expect(getGstStateName('29')).toBe('Karnataka');
    expect(getGstStateName('00')).toBe('');
  });
});

describe('resolveSupplyState / resolveCompanyState', () => {
  it('buyer: place of supply, then the buyer GSTIN, then the party state', () => {
    expect(resolveSupplyState({ placeOfSupply: 'Karnataka (29)', partyGstin: TN_GSTIN }).code).toBe('29');
    expect(resolveSupplyState({ placeOfSupply: '', partyGstin: TN_GSTIN, partyState: 'Karnataka' })).toEqual({ code: '33', source: 'gstin' });
    expect(resolveSupplyState({ partyState: 'Karnataka' })).toEqual({ code: '29', source: 'party-state' });
    expect(resolveSupplyState({})).toEqual({ code: '', source: 'unknown' });
  });

  it('company: its GSTIN wins over a stale saved state code', () => {
    expect(resolveCompanyState({ gstin: TN_GSTIN, stateCode: '29', state: 'Karnataka' })).toEqual({ code: '33', source: 'gstin' });
    expect(resolveCompanyState({ stateCode: '33' })).toEqual({ code: '33', source: 'state-code' });
    expect(resolveCompanyState({ state: 'Tamil Nadu (33)' }).code).toBe('33');
    expect(resolveCompanyState({}).code).toBe('');
  });
});

describe('classifySupply / resolveGstType', () => {
  const tnCompany = { gstin: TN_GSTIN, stateCode: '33', state: 'Tamil Nadu' };

  it('Tamil Nadu company to a Karnataka party is INTER', () => {
    expect(classifySupply({ company: tnCompany, placeOfSupply: 'Karnataka' }).type).toBe('INTER');
    expect(classifySupply({ company: tnCompany, partyGstin: KA_GSTIN }).type).toBe('INTER');
  });

  it('Tamil Nadu company to a Tamil Nadu party is INTRA', () => {
    expect(classifySupply({ company: tnCompany, placeOfSupply: 'Tamil Nadu (33)' }).type).toBe('INTRA');
    expect(classifySupply({ company: tnCompany, partyGstin: TN_GSTIN }).type).toBe('INTRA');
  });

  it('an unknown buyer state is UNKNOWN, not INTRA', () => {
    const result = classifySupply({ company: tnCompany });
    expect(result.type).toBe('UNKNOWN');
    expect(result.reason).toBe('SUPPLY_STATE_UNKNOWN');
    expect(describeUnknownSupply(result)).toMatch(/state of supply/i);
    expect(classifySupply({ company: tnCompany, placeOfSupply: 'Atlantis' }).type).toBe('UNKNOWN');
  });

  it('an unknown company state is UNKNOWN even when the buyer state is known', () => {
    const result = classifySupply({ company: {}, placeOfSupply: 'Karnataka' });
    expect(result.type).toBe('UNKNOWN');
    expect(result.reason).toBe('COMPANY_STATE_UNKNOWN');
  });

  it('resolveGstType reads the record\'s place of supply, bare codes and the buyer GSTIN', () => {
    expect(resolveGstType({ stateOfSupply: 'Karnataka (29)' }, tnCompany)).toBe('INTER');
    expect(resolveGstType({ placeOfSupply: '33' }, tnCompany)).toBe('INTRA');
    expect(resolveGstType({ stateOfSupply: 'Tamil Nadu' }, tnCompany)).toBe('INTRA');
    expect(resolveGstType({ partyGstin: KA_GSTIN }, tnCompany)).toBe('INTER');
    expect(resolveGstType({ placeOfSupplyStateCode: '29' }, tnCompany)).toBe('INTER');
  });

  it('resolveGstType no longer falls back to INTRA when the supply state is missing', () => {
    expect(resolveGstType({}, tnCompany)).toBe('UNKNOWN');
    expect(resolveGstType({ stateOfSupply: '' }, { stateCode: '27' })).toBe('UNKNOWN');
    expect(getGstTypeWarning({}, tnCompany)).toMatch(/state of supply/i);
    expect(getGstTypeWarning({ stateOfSupply: 'Karnataka' }, tnCompany)).toBe('');
  });
});
