import { describe, it, expect } from 'vitest';
import {
  extractTabNumber,
  getNextUniqueTabNumber,
  ensureUniqueTabNumbers,
  renameTabNumber,
} from '../utils/tabUtils';

describe('tabUtils', () => {
  describe('extractTabNumber', () => {
    it('extracts number from POS tab style "#1", "#2", "#3"', () => {
      expect(extractTabNumber({ name: '#1' })).toBe(1);
      expect(extractTabNumber({ name: '#2' })).toBe(2);
      expect(extractTabNumber({ name: '#3' })).toBe(3);
      expect(extractTabNumber('#15')).toBe(15);
    });

    it('extracts number from Sale tab style "Sale #1", "Sale #4"', () => {
      expect(extractTabNumber({ title: 'Sale #1' })).toBe(1);
      expect(extractTabNumber({ title: 'Sale #4' })).toBe(4);
    });

    it('extracts number from Purchase tab style "Purchase #3"', () => {
      expect(extractTabNumber({ name: 'Purchase #3' })).toBe(3);
    });

    it('extracts number from Estimate tab style "Estimate #EST-002"', () => {
      expect(extractTabNumber({ name: 'Estimate #EST-002' })).toBe(2);
    });

    it('extracts number from Proforma tab style "Proforma #PI-007"', () => {
      expect(extractTabNumber({ name: 'Proforma #PI-007' })).toBe(7);
    });

    it('extracts number from Delivery Challan style "Delivery Challan #2"', () => {
      expect(extractTabNumber({ name: 'Delivery Challan #2' })).toBe(2);
    });

    it('extracts number from Sale Order style "Sale Order #5"', () => {
      expect(extractTabNumber({ name: 'Sale Order #5' })).toBe(5);
    });

    it('extracts number from Expense style "Expense #6"', () => {
      expect(extractTabNumber({ title: 'Expense #6' })).toBe(6);
    });
  });

  describe('getNextUniqueTabNumber', () => {
    it('returns 1 for empty or non-array tabs', () => {
      expect(getNextUniqueTabNumber([])).toBe(1);
      expect(getNextUniqueTabNumber(null)).toBe(1);
      expect(getNextUniqueTabNumber(undefined)).toBe(1);
    });

    it('returns next sequential number when tabs are in order', () => {
      const tabs = [{ name: '#1' }, { name: '#2' }, { name: '#3' }];
      expect(getNextUniqueTabNumber(tabs)).toBe(4);
    });

    it('re-generates unique number when intermediate tab is deleted (the screenshot bug)', () => {
      // User had tabs #1, #2, #3, then closed #1. Remaining: #2, #3.
      // Old code did tabs.length + 1 = 3 (DUPLICATE #3!).
      // New code MUST produce 4.
      const tabs = [{ name: '#2' }, { name: '#3' }];
      expect(getNextUniqueTabNumber(tabs)).toBe(4);
    });

    it('handles gap in numbering gracefully and produces strictly unique number', () => {
      const tabs = [{ name: '#1' }, { name: '#4' }];
      expect(getNextUniqueTabNumber(tabs)).toBe(5);
    });

    it('works with Sale, Purchase, Estimate, Expense formats', () => {
      expect(getNextUniqueTabNumber([{ title: 'Sale #1' }, { title: 'Sale #3' }])).toBe(4);
      expect(getNextUniqueTabNumber([{ name: 'Purchase #2' }])).toBe(3);
      expect(getNextUniqueTabNumber([{ name: 'Estimate #EST-002' }])).toBe(3);
    });
  });

  describe('ensureUniqueTabNumbers', () => {
    it('normalizes duplicate tab numbers (exact screenshot scenario: #2, #3, #3)', () => {
      const duplicateTabs = [
        { id: 1, name: '#2' },
        { id: 2, name: '#3' },
        { id: 3, name: '#3' },
      ];
      const cleaned = ensureUniqueTabNumbers(duplicateTabs, '#');
      expect(cleaned[0].name).toBe('#2');
      expect(cleaned[1].name).toBe('#3');
      expect(cleaned[2].name).toBe('#4');
    });

    it('normalizes multiple duplicates cleanly', () => {
      const duplicateTabs = [
        { id: 1, name: '#1' },
        { id: 2, name: '#1' },
        { id: 3, name: '#1' },
      ];
      const cleaned = ensureUniqueTabNumbers(duplicateTabs, '#');
      expect(cleaned[0].name).toBe('#1');
      expect(cleaned[1].name).toBe('#2');
      expect(cleaned[2].name).toBe('#3');
    });

    it('preserves edit tabs without modifying them', () => {
      const tabsWithEdit = [
        { id: 1, name: 'Edit INV-001', isEditing: true },
        { id: 2, name: '#2' },
        { id: 3, name: '#2' },
      ];
      const cleaned = ensureUniqueTabNumbers(tabsWithEdit, '#');
      expect(cleaned[0].name).toBe('Edit INV-001');
      expect(cleaned[1].name).toBe('#2');
      expect(cleaned[2].name).toBe('#3');
    });
  });

  describe('renameTabNumber', () => {
    it('renames POS name "#3" to "#4"', () => {
      expect(renameTabNumber({ name: '#3' }, 4)).toEqual({ name: '#4' });
    });

    it('renames Sale title "Sale #2" to "Sale #5"', () => {
      expect(renameTabNumber({ title: 'Sale #2' }, 5)).toEqual({ title: 'Sale #5' });
    });

    it('renames Estimate name "Estimate #EST-002" to "Estimate #EST-003"', () => {
      expect(renameTabNumber({ name: 'Estimate #EST-002' }, 3)).toEqual({ name: 'Estimate #EST-003' });
    });
  });

  describe('Full Multi-Tab Lifecycle Simulation', () => {
    it('simulates user opening tabs 1, 2, 3, closing 1, and adding a new tab -> yields 4 without duplicate', () => {
      let tabs = [{ id: 1, name: '#1' }];

      // User adds tab 2
      let nextNum = getNextUniqueTabNumber(tabs);
      expect(nextNum).toBe(2);
      tabs.push({ id: 2, name: `#${nextNum}` });

      // User adds tab 3
      nextNum = getNextUniqueTabNumber(tabs);
      expect(nextNum).toBe(3);
      tabs.push({ id: 3, name: `#${nextNum}` });

      // State is now [#1, #2, #3]
      expect(tabs.map((t) => t.name)).toEqual(['#1', '#2', '#3']);

      // User closes Tab #1
      tabs = tabs.filter((t) => t.id !== 1);
      expect(tabs.map((t) => t.name)).toEqual(['#2', '#3']);
      expect(tabs.length).toBe(2);

      // User clicks "+ New Bill [Ctrl+T]"
      nextNum = getNextUniqueTabNumber(tabs);
      // In the old code: tabs.length + 1 was 3 (DUPLICATE #3!).
      // Now it must strictly be 4!
      expect(nextNum).toBe(4);
      tabs.push({ id: 4, name: `#${nextNum}` });

      expect(tabs.map((t) => t.name)).toEqual(['#2', '#3', '#4']);

      // User closes Tab #3
      tabs = tabs.filter((t) => t.name !== '#3');
      expect(tabs.map((t) => t.name)).toEqual(['#2', '#4']);

      // User adds another tab
      nextNum = getNextUniqueTabNumber(tabs);
      expect(nextNum).toBe(5);
      tabs.push({ id: 5, name: `#${nextNum}` });

      expect(tabs.map((t) => t.name)).toEqual(['#2', '#4', '#5']);
    });
  });
});
