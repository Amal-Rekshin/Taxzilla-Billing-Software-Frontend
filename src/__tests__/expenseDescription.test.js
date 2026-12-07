import { describe, expect, it } from 'vitest';
import { describeExpense, plainText, summarizeExpenseText } from '../utils/expenseDescription';

// The expense from the Account Statement screenshot (2026-12-01): its description was the raw form JSON.
const FORM_JSON =
  '{"expenseNo":"EXP-0001","categoryName":"Electricity & Power","partyName":"Cash","description":"","items":[{"id":1,"item":"EB","qty":"1","unit":"NOS","amount":1000}],"paymentType":"Cash"}';

describe('describeExpense', () => {
  it('never shows saved-form JSON; describes the expense by its items instead', () => {
    const exp = { description: FORM_JSON, notes: FORM_JSON, items: [{ item: 'EB', qty: '1', unit: 'NOS' }] };
    expect(describeExpense(exp)).toBe('EB (1 NOS)');
  });

  it('prefers the description the user typed', () => {
    expect(describeExpense({ description: 'November electricity bill', items: [{ item: 'EB' }] })).toBe('November electricity bill');
  });

  it('shortens long item lists and returns "" when there is nothing readable', () => {
    const items = ['A', 'B', 'C', 'D', 'E'].map((item) => ({ item }));
    expect(describeExpense({ items })).toBe('A, B, C +2 more');
    expect(describeExpense({ description: FORM_JSON })).toBe('');
    expect(describeExpense()).toBe('');
  });

  it('plainText rejects JSON objects and arrays', () => {
    expect(plainText(FORM_JSON)).toBe('');
    expect(plainText('[1]')).toBe('');
    expect(plainText('  Tea  ')).toBe('Tea');
  });
});

describe('summarizeExpenseText (Cash In Hand log)', () => {
  it('turns the saved expense form into one readable line', () => {
    expect(summarizeExpenseText(FORM_JSON, 'Cash Expense')).toBe('Electricity & Power: EB (1 NOS) · EXP-0001');
  });

  it('keeps plain text and falls back for unreadable JSON', () => {
    expect(summarizeExpenseText('Direct settlement for DN-0001')).toBe('Direct settlement for DN-0001');
    expect(summarizeExpenseText('{"broken": ', 'Cash Expense')).toBe('Cash Expense');
    expect(summarizeExpenseText('{"categoryName":"Rent"}')).toBe('Rent');
    expect(summarizeExpenseText('', 'x')).toBe('x');
  });
});
