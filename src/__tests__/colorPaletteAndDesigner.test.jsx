// @vitest-environment jsdom
import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  checkColorContrast,
  generatePaletteFromBase,
  getContrastRatio,
  getRelativeLuminance,
  hexToRgb,
  rgbToHex,
} from '../templates/designer/colorPaletteGenerator';
import ColoursPanel from '../templates/designer/ColoursPanel';
import ColumnsPanel from '../templates/designer/ColumnsPanel';
import PagePanel from '../templates/designer/PagePanel';
import SectionsPanel from '../templates/designer/SectionsPanel';
import { CLASSIC_PRESET } from '../templates/presets';

describe('Phase 5 - Color Palette Generator & Contrast Checking', () => {
  it('converts hex to RGB and back accurately', () => {
    const rgb = hexToRgb('#753C8D');
    expect(rgb).toEqual({ r: 117, g: 60, b: 141 });
    expect(rgbToHex(rgb.r, rgb.g, rgb.b)).toBe('#753C8D');
  });

  it('calculates relative luminance and WCAG contrast ratios', () => {
    const blackLum = getRelativeLuminance('#000000');
    const whiteLum = getRelativeLuminance('#FFFFFF');

    expect(blackLum).toBeCloseTo(0, 2);
    expect(whiteLum).toBeCloseTo(1, 2);

    const bwContrast = getContrastRatio('#000000', '#FFFFFF');
    expect(bwContrast).toBeCloseTo(21, 0); // 21:1 max contrast
  });

  it('flags contrast warnings when ratio falls below WCAG 2.1 AA 4.5:1', () => {
    // Low contrast: yellow text on white background
    const lowContrastPalette = {
      headerBg: '#FFFFFF',
      headerText: '#FFFF00', // Yellow on white has ~1.07:1 ratio
      text: '#E2E8F0',       // Light gray text
      accent: '#FFFFFF',
    };

    const check = checkColorContrast(lowContrastPalette);
    expect(check.isValid).toBe(false);
    expect(check.warnings.length).toBeGreaterThan(0);
    expect(check.warnings[0].field).toBe('headerText');
  });

  it('generates a full 7-color palette from a single base color hex', () => {
    const palette = generatePaletteFromBase('#1E3A8A');

    expect(palette.primary).toBe('#1E3A8A');
    expect(palette.secondary).toMatch(/^#[0-9A-F]{6}$/);
    expect(palette.headerBg).toBe('#1E3A8A');
    expect(palette.headerText).toBe('#FFFFFF'); // Dark background gets white text
    expect(palette.accent).toMatch(/^#[0-9A-F]{6}$/);
    expect(palette.border).toMatch(/^#[0-9A-F]{6}$/);
    expect(palette.text).toBe('#1E293B');

    const check = checkColorContrast(palette);
    expect(check.isValid).toBe(true);
    expect(check.headerContrast).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Phase 5 - Designer Component Panels Rendering', () => {
  it('renders ColumnsPanel with column catalog, locked badges, and count', () => {
    const html = renderToString(
      <ColumnsPanel columns={CLASSIC_PRESET.columns} onChange={vi.fn()} />
    );

    // Verify header and limits
    expect(html).toContain('Invoice Columns');
    expect(html).toContain('Min:');
    expect(html).toContain('Max:');

    // Verify locked columns
    expect(html).toContain('Locked');
    expect(html).toContain('Item Description');
    expect(html).toContain('Amount');
  });

  it('renders SectionsPanel with functional blocks', () => {
    const html = renderToString(
      <SectionsPanel sections={CLASSIC_PRESET.sections} onChange={vi.fn()} />
    );

    expect(html).toContain('Invoice Sections');
    expect(html).toContain('Company Header &amp; Logo');
    expect(html).toContain('GST Tax Summary');
    expect(html).toContain('Bank &amp; UPI Details');
    expect(html).toContain('Perforated Acknowledgement');
  });

  it('renders ColoursPanel with palette generator and color inputs', () => {
    const html = renderToString(
      <ColoursPanel colors={CLASSIC_PRESET.colors} onChange={vi.fn()} />
    );

    expect(html).toContain('Harmonious Palette Generator');
    expect(html).toContain('Generate Palette');
    expect(html).toContain('High readability');
    expect(html).toContain('Primary Brand Color');
    expect(html).toContain('#753C8D');
  });

  it('renders PagePanel with layout, paper size, and typography options', () => {
    const html = renderToString(
      <PagePanel config={CLASSIC_PRESET} onChange={vi.fn()} />
    );

    expect(html).toContain('Layout Family');
    expect(html).toContain('Paper Size');
    expect(html).toContain('Document Typography');
    expect(html).toContain('Inter');
    expect(html).toContain('A4');
  });
});
