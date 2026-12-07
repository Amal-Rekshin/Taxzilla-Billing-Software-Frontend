import { describe, expect, it } from 'vitest';
import { computeDueDate, parseTermDays } from '../utils/dueDate';

describe('computeDueDate', () => {
  it('"Net 14 days" is the date + 14', () => {
    expect(computeDueDate('2026-11-24', 'Net 14 days')).toBe('2026-12-08');
    expect(computeDueDate('2026-11-24', 'Net 14')).toBe('2026-12-08');
  });

  it('understands "30 Days", "Net 7" and "Due on Receipt"', () => {
    expect(computeDueDate('2026-11-24', '30 Days')).toBe('2026-12-24');
    expect(computeDueDate('2026-11-24', 'Net 7')).toBe('2026-12-01');
    expect(computeDueDate('2026-11-24', 'Due on Receipt')).toBe('2026-11-24');
  });

  it('crosses month, year and leap-day boundaries', () => {
    expect(computeDueDate('2026-12-31', 'Net 14')).toBe('2027-01-14');
    expect(computeDueDate('2028-01-30', '30 days')).toBe('2028-02-29');
    expect(computeDueDate('2027-01-30', '30 days')).toBe('2027-03-01');
  });

  it('accepts DD-MM-YYYY, DD/MM/YYYY and Date inputs', () => {
    expect(computeDueDate('24-11-2026', 'Net 14')).toBe('2026-12-08');
    expect(computeDueDate('24/11/2026', 'Net 14')).toBe('2026-12-08');
    expect(computeDueDate(new Date(2026, 10, 24), 'Net 14')).toBe('2026-12-08');
  });

  it('returns "" when the date or the terms cannot be used, so callers keep the existing due date', () => {
    expect(computeDueDate('', 'Net 14')).toBe('');
    expect(computeDueDate('not a date', 'Net 14')).toBe('');
    expect(computeDueDate('2026-02-31', 'Net 14')).toBe('');
    expect(computeDueDate('2026-11-24', '')).toBe('');
    expect(computeDueDate('2026-11-24', 'Whenever')).toBe('');
  });

  it('parseTermDays', () => {
    expect(parseTermDays('Net 45')).toBe(45);
    expect(parseTermDays('Due on receipt')).toBe(0);
    expect(parseTermDays(null)).toBeNull();
  });
});
