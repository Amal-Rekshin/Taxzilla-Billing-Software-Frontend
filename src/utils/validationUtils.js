/**
 * validationUtils.js
 * Helpers for formatting and validating phone numbers and PIN codes across Taxzilla.
 * 
 * Rules:
 * - Phone numbers:
 *   - Exactly 10 digits when entered without "+91" (e.g. "9876543210").
 *   - Maximum length of 13 characters when prefixed with "+91" (e.g. "+91xxxxxxxxxx").
 *   - Does NOT auto-fill "+91". If user types "+91", length is 13, otherwise length is 10.
 * - PIN codes:
 *   - Digits only, maximum length of 6 characters.
 */

/**
 * Formats phone number inputs across the application.
 * - If user types "+91", allows up to 10 digits after "+91" (max length 13).
 * - Otherwise (no "+91"), allows only digits up to 10 numbers (max length 10).
 * - Does not auto-fill "+91".
 * 
 * @param {string|number} val
 * @returns {string}
 */
export const formatPhoneInput = (val) => {
  if (val === null || val === undefined) return '';
  const str = String(val).trimStart();
  if (!str) return '';

  // If user typed '+91' or starts with '+'
  if (str.startsWith('+91')) {
    const after = str.slice(3).replace(/\D/g, '').slice(0, 10);
    return `+91${after}`;
  }
  if (str === '+' || str === '+9') {
    return str;
  }
  if (str.startsWith('+')) {
    const digits = str.slice(1).replace(/\D/g, '');
    if (digits.startsWith('91')) {
      return `+91${digits.slice(2, 12)}`;
    }
    return `+${digits}`.slice(0, 13);
  }

  // Pure digits without '+91': strictly digits only, max length 10
  const digits = str.replace(/\D/g, '');
  return digits.slice(0, 10);
};

/**
 * Returns max length for phone input elements:
 * - 13 if the value starts with '+' or is empty (to allow typing/pasting +91... without truncation)
 * - 10 otherwise (digits only, strictly length 10)
 * 
 * @param {string|number} [val]
 * @returns {number}
 */
export const getPhoneMaxLength = (val) => {
  if (!val) return 13;
  if (String(val).startsWith('+')) return 13;
  return 10;
};

/**
 * Checks whether a phone number is valid:
 * - Exactly 10 digits without "+91" (e.g. 9876543210)
 * - Or "+91" followed by exactly 10 digits (length 13, e.g. +919876543210)
 * 
 * @param {string|number} val
 * @param {boolean} [allowEmpty=true]
 * @returns {boolean}
 */
export const isValidPhone = (val, allowEmpty = true) => {
  if (val === null || val === undefined) return allowEmpty;
  const str = String(val).trim();
  if (!str) return allowEmpty;
  if (str.startsWith('+91')) {
    return str.length === 13 && /^\+91\d{10}$/.test(str);
  }
  return str.length === 10 && /^\d{10}$/.test(str);
};

/**
 * Formats PIN code input.
 * Strips non-digits and restricts to at most 6 digits.
 * 
 * @param {string|number} val
 * @returns {string}
 */
export const formatPincodeInput = (val) => {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\D/g, '').slice(0, 6);
};

/**
 * Standard Indian GSTIN Validation and Formatting
 * Range is strictly 15 characters matching the GSTIN pattern:
 * - 2 digits (state code, 01-38, 97, 99)
 * - 5 letters (PAN letters)
 * - 4 digits (PAN number)
 * - 1 letter (PAN check character)
 * - 1 alphanumeric character (entity count)
 * - 1 letter 'Z'
 * - 1 alphanumeric check code
 */
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const GSTIN_MAX_LENGTH = 15;

/**
 * Normalizes GSTIN input: upper-cases, removes non-alphanumeric chars, strictly limits to 15 characters.
 * @param {string|number} val
 * @returns {string}
 */
export const formatGstinInput = (val) => {
  if (val === null || val === undefined) return '';
  return String(val)
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .slice(0, GSTIN_MAX_LENGTH);
};

/**
 * Checks whether the value matches the standard 15-character Indian GSTIN pattern.
 * If allowEmpty is true, empty or blank strings are considered valid (for unregistered entities).
 * @param {string} val
 * @param {boolean} [allowEmpty=true]
 * @returns {boolean}
 */
export const isValidGstin = (val, allowEmpty = true) => {
  if (val === null || val === undefined) return allowEmpty;
  const clean = String(val).trim().toUpperCase();
  if (!clean) return allowEmpty;
  return clean.length === GSTIN_MAX_LENGTH && GSTIN_REGEX.test(clean);
};

/**
 * Returns human-readable validation error for a GSTIN value, or null if valid.
 * @param {string} val
 * @param {boolean} [required=false]
 * @returns {string|null}
 */
export const getGstinValidationError = (val, required = false) => {
  const clean = (val || '').trim().toUpperCase();
  if (!clean) {
    return required ? 'GSTIN is required.' : null;
  }
  if (clean.length !== GSTIN_MAX_LENGTH) {
    return `GSTIN must be exactly 15 characters (currently ${clean.length} characters).`;
  }
  if (!GSTIN_REGEX.test(clean)) {
    return 'Invalid GSTIN pattern. Expected format: 22AAAAA0000A1Z5 (e.g. 29AABCU9603R1ZM).';
  }
  return null;
};

/**
 * Extracts the 2-digit numeric state code from a GSTIN string if available.
 * @param {string|number} val
 * @returns {string} 2-digit state code or empty string
 */
export const extractStateCodeFromGstin = (val) => {
  if (val === null || val === undefined) return '';
  const clean = String(val).trim().toUpperCase();
  if (clean.length >= 2 && /^\d{2}/.test(clean)) {
    return clean.slice(0, 2);
  }
  return '';
};
