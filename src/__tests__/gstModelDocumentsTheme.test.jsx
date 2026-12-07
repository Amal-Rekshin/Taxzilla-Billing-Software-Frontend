// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GstModelDocumentsView from '../components/views/sales/GstModelDocumentsView';
import {
  COLOR_FIELDS,
  deleteCustomThemePreset,
  getSavedThemePresets,
  PREDEFINED_PALETTES,
  saveCustomThemePreset,
} from '../utils/documentDataService';
import { loadDocConfig, resetDocConfig, saveDocConfig } from '../utils/gstDocumentConfig';
import { DEFAULT_GLOBAL_PRINT_CONFIG } from '../utils/printConfigurationResolver';

describe('GST Model Documents Dynamic 13-Color Theme Customization Suite', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    window.print = vi.fn();
    localStorage.clear();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    vi.restoreAllMocks();
  });

  const renderComponent = async (element) => {
    await act(async () => {
      root.render(element);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  };

  it('defines all 13 mandatory color customization options in COLOR_FIELDS', () => {
    expect(COLOR_FIELDS.length).toBe(13);
    const expectedKeys = [
      'primary',
      'secondary',
      'headerBg',
      'headerText',
      'tableHeaderBg',
      'tableHeaderText',
      'tableBorder',
      'sectionBg',
      'sectionHeading',
      'grandTotalBg',
      'grandTotalText',
      'footerText',
      'accent',
    ];

    expectedKeys.forEach((key) => {
      const match = COLOR_FIELDS.find((f) => f.key === key);
      expect(match, `Expected color option '${key}' to be present`).toBeDefined();
      expect(match.label).toBeDefined();
      expect(match.description).toBeDefined();
    });
  });

  it('includes all predefined palettes: Purple, Blue, Green, Black, Red, Grey and Neutral', () => {
    const requiredPalettes = ['default', 'purple', 'blue', 'green', 'black', 'red', 'grey'];
    requiredPalettes.forEach((id) => {
      const pal = PREDEFINED_PALETTES[id];
      expect(pal, `Expected palette '${id}' to be defined`).toBeDefined();
      expect(pal.primary).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(pal.tableHeaderBg).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(pal.accent).toMatch(/^#[0-9A-Fa-f]{6}$/);
    });

    // Check specific specified theme values
    expect(PREDEFINED_PALETTES.purple.primary).toBe('#753C8D');
    expect(PREDEFINED_PALETTES.purple.secondary).toBe('#85C041');
    expect(PREDEFINED_PALETTES.blue.primary).toBe('#2563EB');
    expect(PREDEFINED_PALETTES.green.primary).toBe('#15803D');
    expect(PREDEFINED_PALETTES.black.primary).toBe('#18181B');
    expect(PREDEFINED_PALETTES.red.primary).toBe('#B91C1C');
    expect(PREDEFINED_PALETTES.grey.primary).toBe('#525252');
  });

  it('maintains independent color theme configurations per document type', async () => {
    // 1. Configure custom theme for Sale Invoice
    const customSaleTheme = {
      ...PREDEFINED_PALETTES.purple,
      primary: '#9333EA',
      tableHeaderBg: '#F3E8FF',
      tableBorder: '#D8B4FE',
    };
    await saveDocConfig('sale', { theme: customSaleTheme }, 'firm-xyz');

    // 2. Configure custom theme for Delivery Challan
    const customDcTheme = {
      ...PREDEFINED_PALETTES.blue,
      primary: '#1D4ED8',
      tableHeaderBg: '#DBEAFE',
    };
    await saveDocConfig('dc', { theme: customDcTheme }, 'firm-xyz');

    // 3. Verify Sale and DC load their own themes independently
    const loadedSale = await loadDocConfig('sale', 'firm-xyz');
    const loadedDc = await loadDocConfig('dc', 'firm-xyz');
    const loadedEst = await loadDocConfig('est', 'firm-xyz'); // Untouched

    expect(loadedSale.theme.primary).toBe('#9333EA');
    expect(loadedDc.theme.primary).toBe('#1D4ED8');
    expect(loadedEst.theme.primary).toBe(DEFAULT_GLOBAL_PRINT_CONFIG.theme.primary); // Remains default

    // 4. Resetting Sale does not affect DC
    await resetDocConfig('sale', 'firm-xyz');
    const resetSale = await loadDocConfig('sale', 'firm-xyz');
    const persistentDc = await loadDocConfig('dc', 'firm-xyz');

    expect(resetSale.theme.primary).toBe(DEFAULT_GLOBAL_PRINT_CONFIG.theme.primary);
    expect(persistentDc.theme.primary).toBe('#1D4ED8');
  });

  it('saves, retrieves, and deletes custom user theme presets', () => {
    const customPreset = {
      id: 'my-custom-navy',
      name: 'Modern Navy Blue',
      primary: '#0F172A',
      secondary: '#38BDF8',
      headerBg: '#F8FAFC',
      headerText: '#0F172A',
      tableHeaderBg: '#E2E8F0',
      tableHeaderText: '#1E293B',
      tableBorder: '#CBD5E1',
      sectionBg: '#F8FAFC',
      sectionHeading: '#0284C7',
      grandTotalBg: '#E2E8F0',
      grandTotalText: '#0F172A',
      footerText: '#64748B',
      accent: '#0284C7',
    };

    saveCustomThemePreset(customPreset, 'firm-1');
    const savedList = getSavedThemePresets('firm-1');
    expect(savedList.length).toBe(1);
    expect(savedList[0].name).toBe('Modern Navy Blue');

    // Delete
    deleteCustomThemePreset('my-custom-navy', 'firm-1');
    const afterDelete = getSavedThemePresets('firm-1');
    expect(afterDelete.length).toBe(0);
  });

  it('renders "Colors & Theme" button and opens theme customization studio', async () => {
    await renderComponent(
      <MemoryRouter>
        <GstModelDocumentsView />
      </MemoryRouter>
    );

    const themeBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Colors & Theme')
    );
    expect(themeBtn).toBeDefined();

    await act(async () => {
      themeBtn.click();
    });

    // Verify modal is open with theme elements
    expect(container.textContent).toContain('Customization Studio —');
    expect(container.textContent).toContain('Predefined Professional Palettes');
    expect(container.textContent).toContain('Custom Colors (13 Document Elements)');
    expect(container.textContent).toContain('Taxzilla Purple');
    expect(container.textContent).toContain('Professional Blue');
    expect(container.textContent).toContain('Corporate Green');
    expect(container.textContent).toContain('Save Configuration');
  });

  it('applies configured colors directly to document DOM elements', async () => {
    const customConfig = {
      theme: {
        primary: '#753C8D',
        secondary: '#85C041',
        headerBg: '#FAF5FF',
        headerText: '#581C87',
        tableHeaderBg: '#F3E8FF',
        tableHeaderText: '#6B21A8',
        tableBorder: '#E9D5FF',
        sectionBg: '#FAF5FF',
        sectionHeading: '#7E22CE',
        grandTotalBg: '#F3E8FF',
        grandTotalText: '#581C87',
        footerText: '#6B21A8',
        accent: '#85C041',
      },
    };
    await saveDocConfig('sale', customConfig);

    await renderComponent(
      <MemoryRouter>
        <GstModelDocumentsView />
      </MemoryRouter>
    );

    const saleSection = container.querySelector('#d-sale');
    expect(saleSection).not.toBeNull();

    // Check table headers have themed styles
    const th = saleSection.querySelector('th');
    expect(th).not.toBeNull();
    // Verify border or background reflects theme in computed or inline styles
    expect(saleSection.innerHTML).toMatch(/rgb\(243,\s*232,\s*255\)|F3E8FF/i);
    expect(saleSection.innerHTML).toMatch(/rgb\(117,\s*60,\s*141\)|753C8D/i);
  });
});
