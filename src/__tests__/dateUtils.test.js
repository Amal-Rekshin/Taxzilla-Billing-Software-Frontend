import { describe, it, expect } from 'vitest';
import { formatMinutesDuration, formatDiagnosticsMessage } from '../utils/dateUtils';

describe('dateUtils - formatMinutesDuration & formatDiagnosticsMessage', () => {
  describe('formatMinutesDuration', () => {
    it('returns em-dash for null, undefined, or NaN', () => {
      expect(formatMinutesDuration(null)).toBe('—');
      expect(formatMinutesDuration(undefined)).toBe('—');
      expect(formatMinutesDuration('invalid')).toBe('—');
    });

    it('formats less than 60 minutes correctly', () => {
      expect(formatMinutesDuration(0)).toBe('0m');
      expect(formatMinutesDuration(1)).toBe('1m');
      expect(formatMinutesDuration(45)).toBe('45m');
      expect(formatMinutesDuration(59)).toBe('59m');
    });

    it('formats hours and minutes correctly when < 24 hours', () => {
      expect(formatMinutesDuration(60)).toBe('1h');
      expect(formatMinutesDuration(90)).toBe('1h 30m');
      expect(formatMinutesDuration(448)).toBe('7h 28m');
      expect(formatMinutesDuration(720)).toBe('12h');
      expect(formatMinutesDuration(1439)).toBe('23h 59m');
    });

    it('formats days, hours, and minutes correctly when >= 24 hours', () => {
      expect(formatMinutesDuration(1440)).toBe('1d');
      expect(formatMinutesDuration(1440 + 60)).toBe('1d 1h');
      expect(formatMinutesDuration(1440 + 60 + 28)).toBe('1d 1h 28m');
      expect(formatMinutesDuration(2880)).toBe('2d');
      expect(formatMinutesDuration(2880 + 35)).toBe('2d 35m');
    });
  });

  describe('formatDiagnosticsMessage', () => {
    it('returns falsy or non-string inputs unchanged', () => {
      expect(formatDiagnosticsMessage(null)).toBe(null);
      expect(formatDiagnosticsMessage('')).toBe('');
      expect(formatDiagnosticsMessage(undefined)).toBe(undefined);
    });

    it('formats "Xm old" patterns accurately', () => {
      expect(formatDiagnosticsMessage('Email delivery backlogged (13 pending, oldest is 448m old)'))
        .toBe('Email delivery backlogged (13 pending, oldest is 7h 28m old)');

      expect(formatDiagnosticsMessage('Job delayed (oldest is 45m old)'))
        .toBe('Job delayed (oldest is 45m old)');

      expect(formatDiagnosticsMessage('Backup delayed (oldest is 1500m old)'))
        .toBe('Backup delayed (oldest is 1d 1h old)');

      expect(formatDiagnosticsMessage('Backup delayed (oldest is 1528m old)'))
        .toBe('Backup delayed (oldest is 1d 1h 28m old)');
    });

    it('formats "X minutes since/ago/old" patterns accurately', () => {
      expect(formatDiagnosticsMessage('Summary statistics refresh delayed (835 minutes since last refresh)'))
        .toBe('Summary statistics refresh delayed (13h 55m since last refresh)');
    });
  });
});
