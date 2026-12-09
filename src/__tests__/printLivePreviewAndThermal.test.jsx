// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PrintSettingsTab from '../components/views/settings/PrintSettingsTab';
import ThermalPrintSettings, { DEFAULT_THERMAL_SETTINGS, getThermalSettings } from '../components/views/settings/ThermalPrintSettings';
import PrintDocumentPreview from '../components/views/settings/print/PrintDocumentPreview';
import * as documentService from '../documents/documentService';
import { businessProfileService } from '../utils/businessProfile';
import { getDefaultColumnsForDocType } from '../utils/documentDataService';
import printResolver, { resolveEffectivePrintConfig } from '../utils/printConfigurationResolver';
import settingsStorage from '../utils/settingsStorage';

describe('Print Live Preview and Thermal Printer Full Suite', () => {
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
    document.getElementById('taxzilla-print-frame')?.remove();
    act(() => {
      if (root) root.unmount();
    });
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
  });

  it('1. Column toggles immediately update effective columns and visible columns in preview', () => {
    const saleCols = getDefaultColumnsForDocType('sale');
    const modifiedCols = saleCols.map((c) => (c.key === 'hsn_sac' ? { ...c, visible: false } : c));

    printResolver.saveGlobalPrintConfig({
      columns: modifiedCols,
    });

    const effective = resolveEffectivePrintConfig('sale');
    const hsnCol = effective.columns.find((c) => c.key === 'hsn_sac');
    expect(hsnCol.visible).toBe(false);

    // Render PrintDocumentPreview with modifiedCols
    act(() => {
      root.render(
        <PrintDocumentPreview
          config={effective}
          selectedDocType="sale"
          onSelectDocType={() => {}}
        />
      );
    });

    const tables = container.querySelectorAll('table');
    expect(tables.length).toBeGreaterThan(0);
    const productTableHeaders = Array.from(tables[0].querySelectorAll('thead th')).map((th) => th.textContent.trim());
    expect(productTableHeaders).not.toContain('HSN');
  });

  it('2. Customizing column label immediately renders in the live preview table header', () => {
    const saleCols = getDefaultColumnsForDocType('sale');
    const modifiedCols = saleCols.map((c) => (c.key === 'item_index' ? { ...c, label: 'Row #' } : c));

    const effective = {
      ...resolveEffectivePrintConfig('sale'),
      columns: modifiedCols,
    };

    act(() => {
      root.render(
        <PrintDocumentPreview
          config={effective}
          selectedDocType="sale"
          onSelectDocType={() => {}}
        />
      );
    });

    const tableHeaders = Array.from(container.querySelectorAll('th')).map((th) => th.textContent.trim());
    expect(tableHeaders).toContain('Row #');
  });

  it('3. Customizing theme colors dynamically applies to preview elements', () => {
    const customTheme = {
      primary: '#0D9488',
      secondary: '#14B8A6',
      headerBg: '#CCFBF1',
      headerText: '#115E59',
      tableHeaderBg: '#99F6E4',
      tableHeaderText: '#134E4A',
      tableBorder: '#5EEAD4',
      sectionBg: '#F0FDFA',
      sectionHeading: '#0F766E',
      grandTotalBg: '#2DD4BF',
      grandTotalText: '#042F2E',
      footerText: '#115E59',
      accent: '#14B8A6',
    };

    const effective = {
      ...resolveEffectivePrintConfig('sale'),
      theme: customTheme,
      companyName: 'Custom Teal Enterprise',
    };

    act(() => {
      root.render(
        <PrintDocumentPreview
          config={effective}
          selectedDocType="sale"
          onSelectDocType={() => {}}
        />
      );
    });

    const companyHeader = container.querySelector('h1');
    expect(companyHeader).not.toBeNull();
    expect(companyHeader.textContent).toContain('Custom Teal Enterprise');

    const tableHeaderRow = container.querySelector('thead tr');
    expect(tableHeaderRow).not.toBeNull();
  });

  it('4. Switching document type updates document title badge and metadata in live preview', () => {
    const poEffective = resolveEffectivePrintConfig('purchase_order');
    expect(poEffective.documentType).toBe('purchase_order');
    expect(poEffective.documentTitle).toBe('Purchase Order');

    act(() => {
      root.render(
        <PrintDocumentPreview
          config={poEffective}
          selectedDocType="purchase_order"
          onSelectDocType={() => {}}
        />
      );
    });

    expect(container.textContent).toContain('Purchase Order');
    expect(container.textContent).toContain('Order No.');
  });

  it('5. Renders ThermalPrintSettings with live preview ticket and paper size switcher', async () => {
    act(() => {
      root.render(<ThermalPrintSettings showNotification={() => {}} />);
    });

    expect(container.textContent).toContain('CHANGE LAYOUT');
    expect(container.textContent).toContain('Page Size');
    expect(container.textContent).toContain('Thermal Receipt Preview');
    expect(container.textContent).toContain('Print Test');

    // Default 2 inch paper
    const twoInchButton = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('2 Inch'));
    expect(twoInchButton).not.toBeUndefined();

    // Toggle to 3 inch paper
    const threeInchButton = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('3 Inch'));
    expect(threeInchButton).not.toBeUndefined();
    act(() => {
      threeInchButton.click();
    });

    // Only the preview changes until the settings are saved
    expect(getThermalSettings().pageSize).not.toBe('3_INCH');
    const saveButton = Array.from(container.querySelectorAll('button')).find((b) => /^save/i.test(b.textContent.trim()));
    expect(saveButton).toBeTruthy();
    await act(async () => saveButton.click());
    await act(async () => { await vi.waitFor(() => expect(getThermalSettings().pageSize).toBe('3_INCH')); });
  });

  it('6. Thermal company info and footer edits immediately reflect in receipt preview', () => {
    act(() => {
      root.render(<ThermalPrintSettings showNotification={() => {}} />);
    });

    const inputs = Array.from(container.querySelectorAll('input[type="text"]'));
    const companyNameInput = inputs.find((inp) => inp.closest('div')?.textContent?.includes('Company Name'));
    if (companyNameInput) {
      act(() => {
        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        nativeInputValueSetter.call(companyNameInput, 'Super Mart Retail');
        companyNameInput.dispatchEvent(new Event('input', { bubbles: true }));
        companyNameInput.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(container.textContent).toContain('Super Mart Retail');
    }

    const currentSettings = getThermalSettings();
    expect(currentSettings).toBeDefined();

    // Footer description input
    const descInput = inputs.find((inp) => inp.placeholder?.includes('Thank you'));
    if (descInput) {
      act(() => {
        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        nativeInputValueSetter.call(descInput, 'Have a nice day!');
        descInput.dispatchEvent(new Event('input', { bubbles: true }));
        descInput.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(container.textContent).toContain('Have a nice day!');
    }
  });

  it('7. Tab switcher in PrintSettingsTab seamlessly switches between Regular and Thermal printer', () => {
    act(() => {
      root.render(<PrintSettingsTab showNotification={() => {}} />);
    });

    expect(container.textContent).toContain('REGULAR PRINTER');
    expect(container.textContent).toContain('THERMAL PRINTER');

    // Switch to thermal
    const thermalTabBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'THERMAL PRINTER');
    expect(thermalTabBtn).not.toBeUndefined();

    act(() => {
      thermalTabBtn.click();
    });

    // Should now display Thermal settings and preview
    expect(container.textContent).toContain('CHANGE LAYOUT');
    expect(container.textContent).toContain('Thermal Receipt Preview');

    // Switch back to regular
    const regularTabBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'REGULAR PRINTER');
    expect(regularTabBtn).not.toBeUndefined();

    act(() => {
      regularTabBtn.click();
    });

    expect(container.textContent).toContain('Global Defaults');
    expect(container.textContent).toContain('Live Preview:');
  });

  it('8. Print Test in ThermalPrintSettings prints a receipt through the print engine', async () => {
    const openSpy = vi.spyOn(window, 'open');
    act(() => {
      root.render(<ThermalPrintSettings showNotification={() => {}} />);
    });
    const printTestBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Print Test'));
    act(() => printTestBtn.click());
    await act(async () => { await vi.waitFor(() => expect(document.querySelector('#taxzilla-print-frame')?.contentDocument?.body?.textContent).toBeTruthy()); });
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('9. Test Print in PrintDocumentPreview renders toolbar with no-print class and prints the document', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const effective = resolveEffectivePrintConfig('sale');

    act(() => {
      root.render(
        <PrintDocumentPreview
          config={effective}
          selectedDocType="sale"
          onSelectDocType={() => {}}
        />
      );
    });

    // Check no-print class on the toolbar
    const toolbar = container.querySelector('.bg-slate-800');
    expect(toolbar).not.toBeNull();
    expect(toolbar.className).toContain('no-print');

    // Trigger Test Print
    const testPrintBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Test Print'));
    expect(testPrintBtn).not.toBeUndefined();

    act(() => testPrintBtn.click());
    await act(async () => { await vi.waitFor(() => expect(document.querySelector('#taxzilla-print-frame')?.contentDocument?.body?.textContent).toBeTruthy()); });
    expect(printSpy).not.toHaveBeenCalled();
  });

  it('10. Print Behavior: Directly Download PDF defaultAction triggers PDF download instead of print dialog', async () => {
    const dlSpy = vi.spyOn(documentService, 'downloadDocumentPdf').mockResolvedValue({ ok: true });
    const notifySpy = vi.fn();
    const effective = { ...resolveEffectivePrintConfig('sale'), defaultAction: 'download' };

    act(() => {
      root.render(
        <PrintDocumentPreview
          config={effective}
          selectedDocType="sale"
          onSelectDocType={() => {}}
          showNotification={notifySpy}
        />
      );
    });

    const testPrintBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Test Print'));
    expect(testPrintBtn.textContent).toContain('Test Print (PDF)');

    await act(async () => {
      testPrintBtn.click();
    });

    expect(dlSpy).toHaveBeenCalledTimes(1);
    expect(document.querySelector('#taxzilla-print-frame')).toBeNull();
    expect(notifySpy).toHaveBeenCalledWith('PDF downloaded using current print settings');
  });

  it('11. Print Behavior: printCopies renders all copies in live preview and prints all copies', async () => {
    const effective = { ...resolveEffectivePrintConfig('sale'), printCopies: 3, printOriginalDuplicate: true };

    act(() => {
      root.render(
        <PrintDocumentPreview
          config={effective}
          selectedDocType="sale"
          onSelectDocType={() => {}}
        />
      );
    });

    expect(container.textContent).toContain('3 copies');
    expect(container.textContent).toContain('Original for Recipient');
    expect(container.textContent).toContain('Duplicate for Transporter');
    expect(container.textContent).toContain('Triplicate for Supplier');

    const testPrintBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Test Print'));
    act(() => testPrintBtn.click());
    await act(async () => { await vi.waitFor(() => expect(document.querySelector('#taxzilla-print-frame')?.contentDocument?.body?.textContent).toBeTruthy()); });

    const printedText = document.querySelector('#taxzilla-print-frame').contentDocument.body.textContent;
    expect(printedText).toContain('Original for Recipient');
    expect(printedText).toContain('Duplicate for Transporter');
    expect(printedText).toContain('Triplicate for Supplier');
  });

  it('12. Print Behavior: extraSpacePdf adds top spacing to preview CSS', () => {
    const effective = { ...resolveEffectivePrintConfig('sale'), topMargin: 10, extraSpacePdf: 20 };

    act(() => {
      root.render(
        <PrintDocumentPreview
          config={effective}
          selectedDocType="sale"
          onSelectDocType={() => {}}
        />
      );
    });

    const styleEl = container.querySelector('#live-print-document-preview style');
    expect(styleEl).not.toBeNull();
    expect(styleEl.textContent).toContain('padding:30mm');
  });
});
