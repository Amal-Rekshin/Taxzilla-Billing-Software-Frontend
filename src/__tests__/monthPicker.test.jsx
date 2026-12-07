import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AppMonthPicker from '../components/common/AppMonthPicker';
import { formatMonthYear, normalizeMonthYearInput } from '../utils/dateUtils';

describe('MM/YYYY Support across Safari, Firefox, and Chrome', () => {
  describe('formatMonthYear', () => {
    it('formats ISO YYYY-MM to MM/YYYY', () => {
      expect(formatMonthYear('2026-05')).toBe('05/2026');
      expect(formatMonthYear('2025-12')).toBe('12/2025');
    });

    it('keeps standard MM/YYYY unchanged', () => {
      expect(formatMonthYear('05/2026')).toBe('05/2026');
      expect(formatMonthYear('11/2024')).toBe('11/2024');
    });

    it('converts 2-digit year MM/YY to MM/YYYY', () => {
      expect(formatMonthYear('05/26')).toBe('05/2026');
      expect(formatMonthYear('12/27')).toBe('12/2027');
    });

    it('formats single-digit month M/YYYY to MM/YYYY', () => {
      expect(formatMonthYear('5/2026')).toBe('05/2026');
      expect(formatMonthYear('9/2030')).toBe('09/2030');
    });

    it('formats Date object to MM/YYYY', () => {
      const d = new Date(2026, 4, 1); // Month 4 is May
      expect(formatMonthYear(d)).toBe('05/2026');
    });

    it('handles empty or null values safely', () => {
      expect(formatMonthYear('')).toBe('');
      expect(formatMonthYear(null)).toBe('');
      expect(formatMonthYear(undefined)).toBe('');
    });
  });

  describe('normalizeMonthYearInput (Live typing & auto-masking)', () => {
    it('auto-pads single digit month starting with 2-9 with leading zero and slash', () => {
      // User types '5' -> auto-becomes '05/'
      expect(normalizeMonthYearInput('5')).toBe('05/');
      expect(normalizeMonthYearInput('9')).toBe('09/');
    });

    it('allows typing 0 or 1 without auto-slash yet', () => {
      expect(normalizeMonthYearInput('0')).toBe('0');
      expect(normalizeMonthYearInput('1')).toBe('1');
    });

    it('auto-inserts slash after 2 digits', () => {
      expect(normalizeMonthYearInput('05')).toBe('05/');
      expect(normalizeMonthYearInput('12')).toBe('12/');
    });

    it('clamps month > 12 to 12', () => {
      expect(normalizeMonthYearInput('15')).toBe('12/');
      expect(normalizeMonthYearInput('99')).toBe('12/');
    });

    it('clamps month 00 to 01', () => {
      expect(normalizeMonthYearInput('00')).toBe('01/');
    });

    it('formats full year correctly up to 4 digits', () => {
      expect(normalizeMonthYearInput('05/2')).toBe('05/2');
      expect(normalizeMonthYearInput('05/20')).toBe('05/20');
      expect(normalizeMonthYearInput('05/202')).toBe('05/202');
      expect(normalizeMonthYearInput('05/2026')).toBe('05/2026');
    });

    it('limits to 7 characters (MM/YYYY) and ignores extra digits', () => {
      expect(normalizeMonthYearInput('05/2026999')).toBe('05/2026');
    });

    it('converts pasted ISO YYYY-MM directly to MM/YYYY', () => {
      expect(normalizeMonthYearInput('2026-08')).toBe('08/2026');
    });

    it('handles backspace over slash without stuck loop', () => {
      // Prev was "05/", user hit backspace -> raw input is "05"
      expect(normalizeMonthYearInput('05', '05/')).toBe('0');
    });

    it('allows clearing completely from 12/2020 down to empty string', () => {
      expect(normalizeMonthYearInput('', '12/2020')).toBe('');

      // Step-by-step backspacing from 12/2020
      let v = '12/2020';
      v = normalizeMonthYearInput('12/202', v);
      expect(v).toBe('12/202');

      v = normalizeMonthYearInput('12/20', v);
      expect(v).toBe('12/20');

      v = normalizeMonthYearInput('12/2', v);
      expect(v).toBe('12/2');

      v = normalizeMonthYearInput('12/', v);
      expect(v).toBe('12/');

      v = normalizeMonthYearInput('12', v);
      expect(v).toBe('1');

      v = normalizeMonthYearInput('', v);
      expect(v).toBe('');
    });
  });

  describe('AppMonthPicker Component Rendering', () => {
    it('renders with type="text", inputMode="numeric", and placeholder="MM/YYYY"', () => {
      const html = renderToString(<AppMonthPicker value="05/2026" />);
      expect(html).toContain('type="text"');
      expect(html).toContain('inputMode="numeric"');
      expect(html).toContain('placeholder="MM/YYYY"');
      expect(html).toContain('value="05/2026"');
    });

    it('renders empty with placeholder when no value provided and no clear button', () => {
      const html = renderToString(<AppMonthPicker value="" />);
      expect(html).toContain('placeholder="MM/YYYY"');
      expect(html).toContain('value=""');
      expect(html).not.toContain('aria-label="Clear date"');
    });

    it('renders Clear button (X) when value is present', () => {
      const html = renderToString(<AppMonthPicker value="12/2020" />);
      expect(html).toContain('value="12/2020"');
      expect(html).toContain('aria-label="Clear date"');
    });

    it('preserves user typing without prematurely expanding intermediate year to 2020', () => {
      const html = renderToString(<AppMonthPicker value="12/20" />);
      expect(html).toContain('value="12/20"');
      expect(html).not.toContain('value="12/2020"');
    });

    it('normalizes ISO value "2027-11" to "11/2027" in display', () => {
      const html = renderToString(<AppMonthPicker value="2027-11" />);
      expect(html).toContain('value="11/2027"');
    });

    it('renders Calendar picker button for cross-browser picker popup', () => {
      const html = renderToString(<AppMonthPicker value="02/2026" showIcon={true} />);
      expect(html).toContain('aria-label="Pick Month / Year"');
    });
  });
});
