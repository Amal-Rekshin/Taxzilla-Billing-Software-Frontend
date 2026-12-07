// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PrintSettingsTab from '../components/views/settings/PrintSettingsTab';
import printResolver, {
  ALL_PRINTABLE_DOCUMENTS,
  DEFAULT_GLOBAL_PRINT_CONFIG,
  PRINT_SETTINGS_SECTIONS,
  resolveEffectivePrintConfig,
} from '../utils/printConfigurationResolver';
import settingsStorage from '../utils/settingsStorage';

describe('Centralized Global Print Settings & Dynamic Customization Suite', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    settingsStorage.resetSettings();
    vi.restoreAllMocks();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      if (root) root.unmount();
    });
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
  });

  it('1. Defines all 12 mandatory structured sections in PRINT_SETTINGS_SECTIONS', () => {
    expect(PRINT_SETTINGS_SECTIONS).toHaveLength(12);
    const sectionIds = PRINT_SETTINGS_SECTIONS.map((s) => s.id);
    expect(sectionIds).toEqual([
      'general',
      'page_setup',
      'layout',
      'columns',
      'theme',
      'header_footer',
      'typography',
      'table',
      'tax_totals',
      'bank_payment',
      'signature',
      'behavior',
    ]);
  });

  it('2. Catalogs all printable documents across Sales, Purchase, and Other Modules', () => {
    const keys = ALL_PRINTABLE_DOCUMENTS.map((d) => d.key);

    // Sales Documents
    expect(keys).toContain('sale');
    expect(keys).toContain('est');
    expect(keys).toContain('pro');
    expect(keys).toContain('pay');
    expect(keys).toContain('ord');
    expect(keys).toContain('dc');
    expect(keys).toContain('cn');

    // Purchase Documents
    expect(keys).toContain('purchase_bill');
    expect(keys).toContain('purchase_order');
    expect(keys).toContain('purchase_return');
    expect(keys).toContain('debit_note');
    expect(keys).toContain('payment_out');

    // Other Module Documents
    expect(keys).toContain('stock_transfer');
    expect(keys).toContain('stock_adjustment');
    expect(keys).toContain('inventory_report');
    expect(keys).toContain('customer_statement');
    expect(keys).toContain('supplier_statement');
    expect(keys).toContain('account_statement');
    expect(keys).toContain('financial_report');
  });

  it('3. Level 1: Global settings propagate to all documents by default', () => {
    // Save a custom global configuration
    printResolver.saveGlobalPrintConfig({
      paperSize: 'Letter',
      orientation: 'Landscape',
      extraSpacePdf: 15,
      theme: {
        primary: '#2563EB',
        secondary: '#DBEAFE',
      },
      fontFamily: 'Roboto, sans-serif',
    });

    // Check resolution on various documents
    const saleConfig = resolveEffectivePrintConfig('sale');
    const dcConfig = resolveEffectivePrintConfig('dc');
    const purchaseConfig = resolveEffectivePrintConfig('purchase_bill');
    const reportConfig = resolveEffectivePrintConfig('financial_report');

    expect(saleConfig.paperSize).toBe('Letter');
    expect(saleConfig.orientation).toBe('Landscape');
    expect(saleConfig.extraSpacePdf).toBe(15);
    expect(saleConfig.theme.primary).toBe('#2563EB');
    expect(saleConfig.fontFamily).toBe('Roboto, sans-serif');

    expect(dcConfig.paperSize).toBe('Letter');
    expect(dcConfig.theme.primary).toBe('#2563EB');

    expect(purchaseConfig.paperSize).toBe('Letter');
    expect(purchaseConfig.orientation).toBe('Landscape');

    expect(reportConfig.theme.primary).toBe('#2563EB');
  });

  it('4. Level 2: Document-specific overrides take precedence while non-overridden fields inherit global defaults', () => {
    // Global defaults: Purple theme, A4, Portrait
    printResolver.saveGlobalPrintConfig({
      paperSize: 'A4',
      orientation: 'Portrait',
      companyName: 'Global Corp India',
      theme: {
        primary: '#753C8D',
        secondary: '#85C041',
      },
    });

    // Sales Invoice override: Blue theme, Letter, but no companyName specified
    printResolver.saveDocumentOverride('sale', {
      paperSize: 'Letter',
      theme: {
        primary: '#2563EB',
      },
    });

    const resolvedSale = resolveEffectivePrintConfig('sale');
    const resolvedEstimate = resolveEffectivePrintConfig('est');

    // Sale should have the override for paperSize and primary color
    expect(resolvedSale.paperSize).toBe('Letter');
    expect(resolvedSale.theme.primary).toBe('#2563EB');
    // Sale should INHERIT global companyName
    expect(resolvedSale.companyName).toBe('Global Corp India');
    expect(resolvedSale.isOverridden).toBe(true);

    // Estimate has no override, should inherit global defaults
    expect(resolvedEstimate.paperSize).toBe('A4');
    expect(resolvedEstimate.theme.primary).toBe('#753C8D');
    expect(resolvedEstimate.companyName).toBe('Global Corp India');
    expect(resolvedEstimate.isOverridden).toBe(false);
  });

  it('5. Resets document override back to global defaults cleanly', async () => {
    printResolver.saveGlobalPrintConfig({
      paperSize: 'A4',
      theme: { primary: '#753C8D' },
    });

    printResolver.saveDocumentOverride('dc', {
      paperSize: 'A5',
      theme: { primary: '#B91C1C' },
    });

    expect(printResolver.hasDocumentOverride('dc')).toBe(true);
    let resolved = resolveEffectivePrintConfig('dc');
    expect(resolved.paperSize).toBe('A5');
    expect(resolved.theme.primary).toBe('#B91C1C');

    // Reset DC override
    await printResolver.resetDocumentOverride('dc');

    expect(printResolver.hasDocumentOverride('dc')).toBe(false);
    resolved = resolveEffectivePrintConfig('dc');
    expect(resolved.paperSize).toBe('A4');
    expect(resolved.theme.primary).toBe('#753C8D');
  });

  it('6. Resets all document overrides at once', async () => {
    printResolver.saveDocumentOverride('sale', { paperSize: 'Legal' });
    printResolver.saveDocumentOverride('purchase_bill', { paperSize: 'A5' });
    printResolver.saveDocumentOverride('dc', { paperSize: 'Letter' });

    expect(printResolver.hasDocumentOverride('sale')).toBe(true);
    expect(printResolver.hasDocumentOverride('purchase_bill')).toBe(true);
    expect(printResolver.hasDocumentOverride('dc')).toBe(true);

    await printResolver.resetAllOverrides();

    expect(printResolver.hasDocumentOverride('sale')).toBe(false);
    expect(printResolver.hasDocumentOverride('purchase_bill')).toBe(false);
    expect(printResolver.hasDocumentOverride('dc')).toBe(false);
  });

  it('7. Renders PrintSettingsTab with mode switcher and live preview pane', async () => {
    window.print = vi.fn();

    act(() => {
      root.render(
        <PrintSettingsTab
          printerType="REGULAR"
          setPrinterType={vi.fn()}
          showNotification={vi.fn()}
        />
      );
    });

    // Verify top tabs
    expect(container.textContent).toContain('REGULAR PRINTER');
    expect(container.textContent).toContain('THERMAL PRINTER');

    // Verify configuration mode switcher buttons
    expect(container.textContent).toContain('Global Defaults');
    expect(container.textContent).toContain('Document Override');

    // Verify sections navigator pills
    expect(container.textContent).toContain('General');
    expect(container.textContent).toContain('Page Setup');
    expect(container.textContent).toContain('Columns');
    expect(container.textContent).toContain('Colors & Theme');
    expect(container.textContent).toContain('Header / Footer');

    // Verify Live Preview pane rendered
    expect(container.textContent).toContain('Live Preview:');
    expect(container.textContent).toContain('Test Print');

    // Test Print prints the document's own pages, not the settings page
    const testPrintBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Test Print')
    );
    expect(testPrintBtn).toBeTruthy();
    act(() => testPrintBtn.click());
    await act(async () => { await vi.waitFor(() => expect(document.querySelector('#taxzilla-print-frame')?.contentDocument?.body?.textContent).toBeTruthy()); });
    expect(window.print).not.toHaveBeenCalled();
  });
});
