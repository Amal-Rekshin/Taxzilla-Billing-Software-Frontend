// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GstModelDocumentsView from '../components/views/sales/GstModelDocumentsView';
import {
  ALL_CUSTOMIZABLE_COLUMNS,
  amountInWords,
  computeHsnSummary,
  getDefaultColumnsForDocType,
  mapRecordToDocument,
  resolveGstType,
} from '../utils/documentDataService';
import { loadDocConfig, resetDocConfig, saveDocConfig } from '../utils/gstDocumentConfig';
import { resolveEffectivePrintConfig } from '../utils/printConfigurationResolver';
import salesStorage from '../utils/salesStorage';

describe('GST Model Documents Customization and Independent Templates Suite', () => {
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

  it('provides independent default column configurations for each document type', () => {
    const saleCols = getDefaultColumnsForDocType('sale');
    const dcCols = getDefaultColumnsForDocType('dc');
    const estCols = getDefaultColumnsForDocType('est');

    expect(saleCols.length).toBe(ALL_CUSTOMIZABLE_COLUMNS.length);
    expect(dcCols.length).toBe(ALL_CUSTOMIZABLE_COLUMNS.length);

    // Delivery Challan defaults do not show prices
    const dcVisibleKeys = dcCols.filter((c) => c.visible).map((c) => c.key);
    expect(dcVisibleKeys).not.toContain('price_tax');
    expect(dcVisibleKeys).toContain('qty_unit');

    // Sale invoice shows price and tax
    const saleVisibleKeys = saleCols.filter((c) => c.visible).map((c) => c.key);
    expect(saleVisibleKeys).toContain('price_tax');
    expect(saleVisibleKeys).toContain('tax_rate_amount');
  });

  it('saves, loads, and resets document configurations per document type independently', async () => {
    const customConfig = {
      columns: getDefaultColumnsForDocType('sale').map((c) =>
        c.key === 'item_name' ? { ...c, visible: true, label: 'Custom Product Title' } : c
      ),
      orientation: 'Landscape',
    };

    await saveDocConfig('sale', customConfig, 'test-firm-1');
    const loaded = await loadDocConfig('sale', 'test-firm-1');

    expect(loaded.orientation).toBe('Landscape');
    const customCol = loaded.columns.find((c) => c.key === 'item_name');
    expect(customCol.label).toBe('Custom Product Title');

    // Quotation config is independent and unaffected
    const estLoaded = await loadDocConfig('est', 'test-firm-1');
    const estCustomCol = estLoaded.columns.find((c) => c.key === 'item_name');
    expect(estCustomCol?.label).not.toBe('Custom Product Title');

    // Reset works
    await resetDocConfig('sale', 'test-firm-1');
    const resetLoaded = await loadDocConfig('sale', 'test-firm-1');
    const resetCol = resetLoaded.columns.find((c) => c.key === 'item_name');
    expect(resetCol?.label).not.toBe('Custom Product Title');
  });

  it('correctly calculates intra-state vs inter-state GST breakdown', () => {
    const company = { stateCode: '27', state: 'Maharashtra (27)' };

    // Same state -> INTRA (CGST + SGST)
    const intraRecord = {
      stateOfSupply: 'Maharashtra (27)',
      items: [{ name: 'Test Item', quantity: 1, sellingPrice: 1000, taxPercent: 18 }],
    };
    expect(resolveGstType(intraRecord, company)).toBe('INTRA');
    const intraDoc = mapRecordToDocument(intraRecord, 'sale', company);
    expect(intraDoc.cgstTotal).toBe(90);
    expect(intraDoc.sgstTotal).toBe(90);
    expect(intraDoc.igstTotal).toBe(0);

    // Different state -> INTER (IGST)
    const interRecord = {
      stateOfSupply: 'Karnataka (29)',
      items: [{ name: 'Test Item', quantity: 1, sellingPrice: 1000, taxPercent: 18 }],
    };
    expect(resolveGstType(interRecord, company)).toBe('INTER');
    const interDoc = mapRecordToDocument(interRecord, 'sale', company);
    expect(interDoc.cgstTotal).toBe(0);
    expect(interDoc.sgstTotal).toBe(0);
    expect(interDoc.igstTotal).toBe(180);
  });

  it('renders "Customize Columns" button and opens customization modal', async () => {
    await renderComponent(
      <MemoryRouter>
        <GstModelDocumentsView />
      </MemoryRouter>
    );

    const customizeBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Customize Columns')
    );
    expect(customizeBtn).toBeDefined();

    await act(async () => {
      customizeBtn.click();
    });

    expect(container.textContent).toContain('Customization Studio —');
    expect(container.textContent).toContain('Restore Default Columns');
    expect(container.textContent).toContain('Save Configuration');
  });

  it('a saved layout is a print setting of that document, used by every preview, print and PDF', async () => {
    await saveDocConfig('sale', { orientation: 'Landscape' });
    expect(resolveEffectivePrintConfig('sale').orientation).toBe('Landscape');
    expect(resolveEffectivePrintConfig('est').orientation).toBe('Portrait');
  });

  it('uses real database records when available in salesStorage', async () => {
    const realInvoice = {
      id: 'real-inv-101',
      docNo: 'INV-REAL-2026-999',
      linesLoaded: true,
      date: '21-11-2026',
      partyName: 'Reliance Industries Limited',
      items: [
        {
          name: 'Industrial Valve Stainless 316',
          quantity: 5,
          sellingPrice: 12500,
          hsn: '8481',
          taxPercent: 18,
        },
      ],
      taxableTotal: 62500,
      totalTax: 11250,
      total: 73750,
      received: 50000,
      balance: 23750,
    };

    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([realInvoice]);

    await renderComponent(
      <MemoryRouter>
        <GstModelDocumentsView />
      </MemoryRouter>
    );

    // Switch to Sale invoice tab
    const saleTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === 'Sale invoice'
    );
    await act(async () => {
      saleTab.click();
    });

    expect(container.textContent).toContain('INV-REAL-2026-999');
    expect(container.textContent).toContain('Reliance Industries Limited');
    expect(container.textContent).toContain('Industrial Valve Stainless 316');
  });
});
