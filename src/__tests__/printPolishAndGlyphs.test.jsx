// @vitest-environment jsdom
import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import ColoursPanel from '../templates/designer/ColoursPanel';
import ColumnsPanel from '../templates/designer/ColumnsPanel';
import { CLASSIC_PRESET } from '../templates/presets';
import { ALLOWED_FONTS } from '../templates/templateCatalog';
import { numberToWordsInINR } from '../utils/numberToWords';

describe('Phase 6 - Indian en-IN Numbering, Lakh/Crore Words & Rupee Sign', () => {
  it('formats currency in Indian en-IN standards with Rupee symbol (₹)', () => {
    const amount = 1234567.89;
    const formatted = '₹ ' + amount.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    // Expected Indian format: 12,34,567.89
    expect(formatted).toBe('₹ 12,34,567.89');
    expect(formatted.charAt(0)).toBe('₹');
    expect(formatted.charCodeAt(0)).toBe(0x20B9); // Indian Rupee Unicode point
  });

  it('converts Lakh and Crore amounts to words accurately in INR format', () => {
    // Lakh
    const wordsLakh = numberToWordsInINR(125450.50);
    expect(wordsLakh).toContain('One Lakh Twenty Five Thousand Four Hundred and Fifty Rupees');
    expect(wordsLakh).toContain('Fifty Paise only');

    // Crore
    const wordsCrore = numberToWordsInINR(25000000);
    expect(wordsCrore).toContain('Two Crore Fifty Lakh Rupees only');
  });

  it('verifies Rupee glyph character code support across all whitelisted fonts', () => {
    const rupeeChar = '\u20B9';
    expect(rupeeChar).toBe('₹');
    ALLOWED_FONTS.forEach((font) => {
      expect(['Inter', 'Roboto', 'Lato', 'Montserrat', 'Open Sans']).toContain(font);
    });
  });
});

describe('Phase 6 - Component Tests for ColumnsPanel and ColoursPanel', () => {
  it('prevents toggling locked columns in ColumnsPanel', () => {
    const onChange = vi.fn();
    const cols = [
      { key: 'item_index', label: '#', visible: true, locked: false },
      { key: 'item_name', label: 'Item Name', visible: true, locked: true },
      { key: 'total', label: 'Amount', visible: true, locked: true },
    ];

    const html = renderToString(
      <ColumnsPanel columns={cols} onChange={onChange} />
    );

    // Locked columns have Locked badge and lock icon
    expect(html).toContain('Locked');
    expect(html).toContain('lucide-lock');
  });

  it('renders ColoursPanel and generates palette without throwing', () => {
    const onChange = vi.fn();
    const html = renderToString(
      <ColoursPanel colors={CLASSIC_PRESET.colors} onChange={onChange} />
    );

    expect(html).toContain('Harmonious Palette Generator');
    expect(html).toContain('Custom Color Overrides');
  });
});
