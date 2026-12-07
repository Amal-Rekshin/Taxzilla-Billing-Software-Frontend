import { describe, expect, it } from 'vitest';
import {
  checkHsn,
  gstinChecksumChar,
  mergeIdenticalRows,
  parseItemDate,
  splitSerials,
  validateGstin,
  validateItemRows,
} from '../utils/gstValidation';

describe('validateGstin', () => {
  it('accepts real GSTINs (pattern, state code and checksum all correct)', () => {
    expect(validateGstin('27AAPFU0939F1ZV')).toEqual({ valid: true, error: null, stateCode: '27' });
    expect(validateGstin('33AAACT2727Q1Z3').valid).toBe(true);
    expect(validateGstin('29aabcu9603r1zj').stateCode).toBe('29');
  });

  it('treats blank as valid unless required', () => {
    expect(validateGstin('').valid).toBe(true);
    expect(validateGstin(null).valid).toBe(true);
    expect(validateGstin('', { required: true }).valid).toBe(false);
  });

  it('rejects the wrong length', () => {
    const result = validateGstin('29AABCU9603R1Z');
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/15 characters/);
  });

  it('rejects a bad pattern', () => {
    expect(validateGstin('29AABCU9603R1XJ').error).toMatch(/format/i);
    expect(validateGstin('AAAAAAAAAAAAAAA').error).toMatch(/format/i);
  });

  it('rejects a state code that is not in the GST table', () => {
    const result = validateGstin('99AABCU9603R1Z0');
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/state code 99/);
  });

  it('rejects a wrong checksum digit', () => {
    const result = validateGstin('29AABCU9603R1ZM');
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/check digit/i);
    expect(result.stateCode).toBe('29');
  });

  it('gstinChecksumChar matches the check digit of known GSTINs', () => {
    expect(gstinChecksumChar('27AAPFU0939F1Z')).toBe('V');
    expect(gstinChecksumChar('33AAACT2727Q1Z')).toBe('3');
  });
});

describe('checkHsn (advisory)', () => {
  it('accepts 4, 6 and 8 digit codes and blank', () => {
    ['4820', '482010', '48201010', '', '  '].forEach((v) => expect(checkHsn(v)).toEqual({ valid: true, warning: null }));
  });

  it('warns, never throws, for other lengths or non-numeric input', () => {
    expect(checkHsn('482').valid).toBe(false);
    expect(checkHsn('48201').warning).toMatch(/4, 6 or 8 digits/);
    expect(checkHsn('4820123456').warning).toMatch(/4, 6 or 8 digits/);
    expect(checkHsn('48A0').warning).toMatch(/digits only/);
  });
});

describe('parseItemDate', () => {
  it('parses full and month-only dates; month-only is the whole month', () => {
    const d = (y, m, day) => Date.UTC(y, m - 1, day);
    expect(parseItemDate('2026-11-24')).toBe(d(2026, 11, 24));
    expect(parseItemDate('24-11-2026')).toBe(d(2026, 11, 24));
    expect(parseItemDate('10/2026')).toBe(d(2026, 10, 1));
    expect(parseItemDate('10/2026', { end: true })).toBe(d(2026, 10, 31));
    expect(parseItemDate('2026-02', { end: true })).toBe(d(2026, 2, 28));
    expect(parseItemDate('')).toBeNull();
    expect(parseItemDate('-')).toBeNull();
    expect(parseItemDate('13/2026')).toBeNull();
  });
});

describe('validateItemRows', () => {
  const row = (extra) => ({ item: 'Paracetamol', qty: 1, ...extra });

  it('passes clean rows', () => {
    const r = validateItemRows([row({ mfgDate: '2026-01-10', expDate: '2028-01-09', serialNo: 'A1' })], '2026-11-24');
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('flags a manufacturing date after the invoice date', () => {
    const r = validateItemRows([row({ mfgDate: '2026-12-01' })], '2026-11-24');
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatch(/manufacturing date is after the invoice date/);
    expect(r.rowErrors[0]).toHaveLength(1);
  });

  it('allows a manufacturing date on the invoice date and a month-only date in the invoice month', () => {
    expect(validateItemRows([row({ mfgDate: '2026-11-24' })], '2026-11-24').errors).toEqual([]);
    expect(validateItemRows([row({ mfgDate: '11/2026' })], '2026-11-24').errors).toEqual([]);
  });

  it('flags an expiry that is not after the manufacturing date', () => {
    expect(validateItemRows([row({ mfgDate: '2026-05-01', expDate: '2026-05-01' })], '2026-11-24').errors[0]).toMatch(/expiry date must be after/);
    expect(validateItemRows([row({ mfgDate: '2026-05-01', expDate: '2026-01-01' })], '2026-11-24').errors).toHaveLength(1);
    expect(validateItemRows([row({ mfgDate: '10/2026', expDate: '09/2028' })], '2026-11-24').errors).toEqual([]);
  });

  it('flags a serial number repeated within a row or across rows (case-insensitive)', () => {
    const across = validateItemRows([row({ serialNo: 'SN1' }), row({ item: 'Syringe', serialNo: 'sn1' })], '2026-11-24');
    expect(across.errors).toHaveLength(1);
    expect(across.errors[0]).toMatch(/already used in row 1/);
    expect(across.rowErrors[1]).toHaveLength(1);

    const within = validateItemRows([row({ qty: 2, serialNo: 'SN1, SN1' })], '2026-11-24');
    expect(within.errors[0]).toMatch(/already used in this row/);
  });

  it('serial-tracked rows must have as many serials as the quantity', () => {
    const short = validateItemRows([row({ qty: 3, serialTracked: true, serialNo: 'A, B' })], '2026-11-24');
    expect(short.errors[0]).toMatch(/2 serial number\(s\) entered for quantity 3/);
    expect(validateItemRows([row({ qty: 3, serialTracked: true, serialNo: 'A, B, C' })], '2026-11-24').errors).toEqual([]);
    expect(validateItemRows([row({ qty: 2, serialTracked: true, serialNo: '' })], '2026-11-24').errors).toHaveLength(1);
  });

  it('a row that merely lists serials for a different quantity is a warning, not an error', () => {
    const r = validateItemRows([row({ qty: 3, serialNo: 'A, B' })], '2026-11-24');
    expect(r.errors).toEqual([]);
    expect(r.warnings).toHaveLength(1);
  });

  it('ignores blank rows', () => {
    expect(validateItemRows([{ item: '', qty: 0, mfgDate: '2099-01-01' }], '2026-11-24').errors).toEqual([]);
  });

  it('splitSerials handles commas, semicolons and new lines', () => {
    expect(splitSerials('A, B;C\nD,,')).toEqual(['A', 'B', 'C', 'D']);
  });
});

describe('mergeIdenticalRows', () => {
  const line = (extra) => ({ item: 'Paracetamol', itemId: 'p1', qty: 5, pricePerUnit: 231, taxPercent: 5, batchNo: 'B1', ...extra });

  it('merges the same item + batch + price + tax into one line', () => {
    const merged = mergeIdenticalRows([line(), line({ qty: 1 })]);
    expect(merged).toHaveLength(1);
    expect(merged[0].qty).toBe(6);
  });

  it('keeps different batches, prices and serial-numbered lines apart', () => {
    expect(mergeIdenticalRows([line(), line({ batchNo: 'B2' })])).toHaveLength(2);
    expect(mergeIdenticalRows([line(), line({ pricePerUnit: 250 })])).toHaveLength(2);
    expect(mergeIdenticalRows([line({ serialNo: 'S1' }), line({ serialNo: 'S2' })])).toHaveLength(2);
  });

  it('does not mutate its input', () => {
    const rows = [line(), line({ qty: 1 })];
    mergeIdenticalRows(rows);
    expect(rows[0].qty).toBe(5);
  });
});
