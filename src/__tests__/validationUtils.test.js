import { describe, it, expect } from 'vitest';
import {
  formatPhoneInput,
  getPhoneMaxLength,
  isValidPhone,
  formatPincodeInput,
  formatGstinInput,
  isValidGstin,
  getGstinValidationError,
  extractStateCodeFromGstin,
  GSTIN_MAX_LENGTH,
  GSTIN_REGEX,
} from '../utils/validationUtils';

describe('validationUtils', () => {
  describe('formatPhoneInput', () => {
    it('restricts standard phone numbers to 10 digits', () => {
      expect(formatPhoneInput('9876543210')).toBe('9876543210');
      expect(formatPhoneInput('987654321012345')).toBe('9876543210');
    });

    it('strips non-digit characters from 10-digit numbers', () => {
      expect(formatPhoneInput('987-654-3210')).toBe('9876543210');
      expect(formatPhoneInput('(987) 654 3210')).toBe('9876543210');
    });

    it('supports +91 prefixed phone numbers up to 13 chars (+91 + 10 digits)', () => {
      expect(formatPhoneInput('+919876543210')).toBe('+919876543210');
      expect(formatPhoneInput('+91 98765 43210')).toBe('+919876543210');
      expect(formatPhoneInput('+9198765432109999')).toBe('+919876543210');
    });

    it('allows typing prefix characters like + and +9 without deletion', () => {
      expect(formatPhoneInput('+')).toBe('+');
      expect(formatPhoneInput('+9')).toBe('+9');
    });

    it('returns empty string for null, undefined, or empty values', () => {
      expect(formatPhoneInput('')).toBe('');
      expect(formatPhoneInput(null)).toBe('');
      expect(formatPhoneInput(undefined)).toBe('');
    });
  });

  describe('getPhoneMaxLength', () => {
    it('returns 13 if value starts with + or is empty', () => {
      expect(getPhoneMaxLength('+')).toBe(13);
      expect(getPhoneMaxLength('+91')).toBe(13);
      expect(getPhoneMaxLength('')).toBe(13);
      expect(getPhoneMaxLength(null)).toBe(13);
    });

    it('returns 10 for standard numeric entry', () => {
      expect(getPhoneMaxLength('9')).toBe(10);
      expect(getPhoneMaxLength('9876543210')).toBe(10);
    });
  });

  describe('isValidPhone', () => {
    it('validates 10-digit phone numbers without +91', () => {
      expect(isValidPhone('9876543210')).toBe(true);
      expect(isValidPhone('987654321')).toBe(false);
      expect(isValidPhone('98765432101')).toBe(false);
      expect(isValidPhone('987654321a')).toBe(false);
    });

    it('validates 13-character phone numbers with +91 prefix', () => {
      expect(isValidPhone('+919876543210')).toBe(true);
      expect(isValidPhone('+91987654321')).toBe(false);
      expect(isValidPhone('+9198765432100')).toBe(false);
      expect(isValidPhone('+929876543210')).toBe(false);
    });

    it('handles empty or optional phone numbers properly based on allowEmpty flag', () => {
      expect(isValidPhone('', true)).toBe(true);
      expect(isValidPhone(null, true)).toBe(true);
      expect(isValidPhone('', false)).toBe(false);
    });
  });

  describe('formatPincodeInput', () => {
    it('restricts pincodes strictly to 6 digits', () => {
      expect(formatPincodeInput('400001')).toBe('400001');
      expect(formatPincodeInput('4000019999')).toBe('400001');
      expect(formatPincodeInput('400 001')).toBe('400001');
      expect(formatPincodeInput('PIN: 400001')).toBe('400001');
    });

    it('handles empty or null values safely', () => {
      expect(formatPincodeInput('')).toBe('');
      expect(formatPincodeInput(null)).toBe('');
      expect(formatPincodeInput(undefined)).toBe('');
    });
  });

  describe('formatGstinInput', () => {
    it('formats GSTIN to uppercase and restricts to 15 alphanumeric characters', () => {
      expect(formatGstinInput('29abcde1234f1z5')).toBe('29ABCDE1234F1Z5');
      expect(formatGstinInput('29ABCDE1234F1Z5EXTRA')).toBe('29ABCDE1234F1Z5');
      expect(formatGstinInput('29-ABCDE-1234-F1Z5')).toBe('29ABCDE1234F1Z5');
    });

    it('handles empty, null or undefined safely', () => {
      expect(formatGstinInput('')).toBe('');
      expect(formatGstinInput(null)).toBe('');
      expect(formatGstinInput(undefined)).toBe('');
    });
  });

  describe('isValidGstin', () => {
    it('validates 15-character Indian GSTIN pattern', () => {
      expect(isValidGstin('29ABCDE1234F1Z5')).toBe(true);
      expect(isValidGstin('27AAAAA0000A1Z5')).toBe(true);
      expect(isValidGstin('33AAAAA0000A1Z5')).toBe(true);
      expect(isValidGstin('29AABCU9603R1ZM')).toBe(true);
    });

    it('rejects invalid lengths or patterns', () => {
      expect(isValidGstin('29ABCDE1234F1Z')).toBe(false); // 14 chars
      expect(isValidGstin('29ABCDE1234F1Z55')).toBe(false); // 16 chars
      expect(isValidGstin('XXABCDE1234F1Z5')).toBe(false); // letters instead of state code
      expect(isValidGstin('29123451234F1Z5')).toBe(false); // digits instead of PAN letters
    });

    it('respects allowEmpty flag for optional GSTIN fields', () => {
      expect(isValidGstin('', true)).toBe(true);
      expect(isValidGstin(null, true)).toBe(true);
      expect(isValidGstin('', false)).toBe(false);
    });
  });

  describe('extractStateCodeFromGstin', () => {
    it('extracts 2-digit state code prefix', () => {
      expect(extractStateCodeFromGstin('33AAAAA0000A1Z5')).toBe('33');
      expect(extractStateCodeFromGstin('27AAAAA0000A1Z5')).toBe('27');
      expect(extractStateCodeFromGstin('07BBBBB1111A1Z5')).toBe('07');
      expect(extractStateCodeFromGstin('33')).toBe('33');
      expect(extractStateCodeFromGstin('X3')).toBe('');
      expect(extractStateCodeFromGstin('')).toBe('');
    });
  });

  describe('getGstinValidationError', () => {
    it('returns null for valid GSTIN', () => {
      expect(getGstinValidationError('29ABCDE1234F1Z5')).toBeNull();
      expect(getGstinValidationError('', false)).toBeNull();
    });

    it('returns error message for invalid GSTIN', () => {
      expect(getGstinValidationError('29ABCDE1234F1Z')).toContain('must be exactly 15 characters');
      expect(getGstinValidationError('XXABCDE1234F1Z5')).toContain('Invalid GSTIN pattern');
      expect(getGstinValidationError('', true)).toBe('GSTIN is required.');
    });
  });
});
