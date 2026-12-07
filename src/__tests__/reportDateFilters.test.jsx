import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportTopBarFilters } from '../components/common/CommonReportFilters';
import {
  getLiveDatePresets,
  isDateInRange,
  parseDate
} from '../utils/dateUtils';

describe('Report Date Filtering and Display Test Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('getLiveDatePresets', () => {
    it('returns valid startDisplay, endDisplay, and range for all major presets', () => {
      const presets = getLiveDatePresets();

      expect(presets).toHaveProperty('Today');
      expect(presets.Today.startDisplay).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(presets.Today.endDisplay).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(presets.Today.range).toBe(`${presets.Today.startDisplay} To ${presets.Today.endDisplay}`);

      expect(presets).toHaveProperty('Yesterday');
      expect(presets.Yesterday.startDisplay).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(presets.Yesterday.endDisplay).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);

      expect(presets).toHaveProperty('This Month');
      expect(presets['This Month'].startDisplay).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(presets['This Month'].endDisplay).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(presets['This Month'].startDisplay.startsWith('01/')).toBe(true);

      expect(presets).toHaveProperty('This Year');
      expect(presets['This Year'].startDisplay.startsWith('01/01/')).toBe(true);
      expect(presets['This Year'].endDisplay.startsWith('31/12/')).toBe(true);

      expect(presets).toHaveProperty('All Dates');
      expect(presets['All Dates'].startDisplay).toBe('');
      expect(presets['All Dates'].endDisplay).toBe('');
      expect(presets['All Dates'].range).toBe('All Dates');
    });
  });

  describe('parseDate and isDateInRange precision', () => {
    it('correctly parses DD/MM/YYYY, YYYY-MM-DD, and ISO timestamps with T', () => {
      const d1 = parseDate('15/10/2026');
      expect(d1).not.toBeNull();
      expect(d1.getDate()).toBe(15);
      expect(d1.getMonth()).toBe(9); // October is 9
      expect(d1.getFullYear()).toBe(2026);

      const d2 = parseDate('2026-10-15');
      expect(d2).not.toBeNull();
      expect(d2.getDate()).toBe(15);
      expect(d2.getMonth()).toBe(9);
      expect(d2.getFullYear()).toBe(2026);

      const d3 = parseDate('2026-10-15T09:30:00.000Z');
      expect(d3).not.toBeNull();
      expect(d3.getDate()).toBe(15);
      expect(d3.getMonth()).toBe(9);
      expect(d3.getFullYear()).toBe(2026);
    });

    it('accurately filters transactions within start and end dates', () => {
      const start = '10/10/2026';
      const end = '20/10/2026';

      // Within range
      expect(isDateInRange('10/10/2026', start, end)).toBe(true); // On start date
      expect(isDateInRange('15/10/2026', start, end)).toBe(true); // Mid range
      expect(isDateInRange('20/10/2026', start, end)).toBe(true); // On end date
      expect(isDateInRange('2026-10-15', start, end)).toBe(true); // ISO format within range
      expect(isDateInRange('2026-10-15T14:20:00.000Z', start, end)).toBe(true);

      // Outside range
      expect(isDateInRange('09/10/2026', start, end)).toBe(false); // Day before
      expect(isDateInRange('21/10/2026', start, end)).toBe(false); // Day after
      expect(isDateInRange('2026-09-30', start, end)).toBe(false);
      expect(isDateInRange('2026-11-01', start, end)).toBe(false);

      // Open/All dates
      expect(isDateInRange('15/10/2026', '', '')).toBe(true);
      expect(isDateInRange('15/10/2026', null, null)).toBe(true);
    });

    it('correctly handles comma-delimited date strings with time like "27/10/2026, 04:30 PM"', () => {
      const d = parseDate('27/10/2026, 04:30 PM');
      expect(d).not.toBeNull();
      expect(d.getDate()).toBe(27);
      expect(d.getMonth()).toBe(9); // October
      expect(d.getFullYear()).toBe(2026);

      expect(isDateInRange('27/10/2026, 04:30 PM', '01/10/2026', '31/10/2026')).toBe(true);
      expect(isDateInRange('27/10/2026, 04:30 PM', '28/10/2026', '31/10/2026')).toBe(false);
    });

    it('correctly auto-detects MM/DD/YYYY when day exceeds 12 in the middle position', () => {
      const d = parseDate('10/27/2026');
      expect(d).not.toBeNull();
      expect(d.getDate()).toBe(27);
      expect(d.getMonth()).toBe(9); // October
      expect(d.getFullYear()).toBe(2026);
      expect(isDateInRange('10/27/2026', '01/10/2026', '31/10/2026')).toBe(true);
    });

    it('handles All Time and All Dates period presets by including all dates', () => {
      expect(isDateInRange('01/01/2020', '', '')).toBe(true);
      expect(isDateInRange('01/01/2020', 'All Dates', 'All Dates')).toBe(true);
      expect(isDateInRange('01/01/2020', 'All Time', 'All Time')).toBe(true);
    });
  });

  describe('ReportTopBarFilters rendering and label display', () => {
    it('displays exact DD/MM/YYYY date range matching the passed fromDate and toDate props', () => {
      const html = renderToString(
        <ReportTopBarFilters
          period="This Month"
          fromDate="01/10/2026"
          toDate="31/10/2026"
        />
      );

      expect(html).toContain('This Month');
      expect(html).toContain('01/10/2026 To 31/10/2026');
    });

    it('formats ISO fromDate and toDate to exact display format in the filter pill', () => {
      const html = renderToString(
        <ReportTopBarFilters
          period="Custom"
          fromDate="2026-10-05"
          toDate="2026-10-25"
        />
      );

      expect(html).toContain('Custom');
      expect(html).toContain('05/10/2026 To 25/10/2026');
    });

    it('displays All Dates when period is All Dates or when dates are empty', () => {
      const html = renderToString(
        <ReportTopBarFilters
          period="All Dates"
          fromDate=""
          toDate=""
        />
      );

      expect(html).toContain('All Dates');
    });
  });
});
