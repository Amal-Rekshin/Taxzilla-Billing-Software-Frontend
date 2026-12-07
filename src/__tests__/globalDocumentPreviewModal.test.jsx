// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentPreviewModal, PreviewProvider } from '../context/PreviewContext';
import * as documentService from '../documents/documentService';
import { getPrintDocument, savePrintDocument } from '../utils/printConfigurationResolver';
import settingsStorage from '../utils/settingsStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../documents/documentService', async (importOriginal) => ({
  ...(await importOriginal()),
  printDocument: vi.fn(async () => ({ ok: true })),
  downloadDocumentPdf: vi.fn(async () => ({ ok: true })),
}));

const INVOICE = {
  docNo: 'INV-2026-999', date: '2026-11-19', partyName: 'Tata Consultancy Services', total: 45000, linesLoaded: true,
  items: [{ id: 'it-1', name: 'Cloud Consulting Service', qty: 10, price: 4500, amount: 45000 }],
};

describe('The document preview of the application', () => {
  let container;
  let root;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    settingsStorage.resetSettings();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    delete window.__TAXZILLA_OPEN_PREVIEW__;
  });

  const render = async (element) => {
    await act(async () => root.render(element));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    // The modal's code loads on demand the first time; wait until its loading state is gone.
    for (let i = 0; i < 100 && document.body.textContent.includes('Loading the document'); i += 1) {
      await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    }
  };
  const button = (label) => [...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
  const page = () => document.body.querySelector('.tzd');

  it('shows the pages of the document', async () => {
    await render(<DocumentPreviewModal data={INVOICE} type="sale" onClose={vi.fn()} />);
    expect(document.body.textContent).toContain('Tax Invoice Preview — INV-2026-999');
    expect(page().textContent).toContain('Cloud Consulting Service');
  });

  it('prints and downloads the document it shows, whatever the default action is', async () => {
    await render(<DocumentPreviewModal data={INVOICE} type="sale" onClose={vi.fn()} />);
    await act(async () => button('Print').click());
    expect(documentService.printDocument).toHaveBeenCalledWith(expect.objectContaining({ docNo: 'INV-2026-999' }), 'sale', { printer: 'regular', direct: true });
    await act(async () => button('Download PDF').click());
    expect(documentService.downloadDocumentPdf).toHaveBeenCalledWith(expect.objectContaining({ docNo: 'INV-2026-999' }), 'sale', { printer: 'regular' });
    await act(async () => button('Thermal').click());
    await act(async () => button('Print').click());
    expect(documentService.printDocument.mock.lastCall[2]).toEqual({ printer: 'thermal', direct: true });
  });

  it('shows saved settings at once, without a reload', async () => {
    await render(<DocumentPreviewModal data={INVOICE} type="sale" onClose={vi.fn()} />);
    expect(page().textContent).not.toContain('Fresh footer');
    const doc = getPrintDocument();
    await act(async () => {
      await savePrintDocument({ ...doc, global: { ...doc.global, footerText: 'Fresh footer' } });
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(page().textContent).toContain('Fresh footer');
  });

  it('every page opens it the same way, and a firm switch closes it', async () => {
    await render(<PreviewProvider><span /></PreviewProvider>);
    await act(async () => {
      documentService.openDocumentPreview({ ...INVOICE, docNo: 'PO-2026-001' }, 'purchase');
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(document.body.textContent).toMatch(/Purchase Bill Preview — PO-2026-001/i);
    await act(async () => window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed')));
    expect(document.body.textContent).not.toContain('PO-2026-001');
  });
});
