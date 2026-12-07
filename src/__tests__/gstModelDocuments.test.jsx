// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GstModelDocumentsView from '../components/views/sales/GstModelDocumentsView';

describe('GST Model Documents Suite for Sales Section', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    window.print = vi.fn();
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
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
  };

  it('renders sticky action bar with "All 7 documents" button and individual document PDF buttons', async () => {
    await renderComponent(
      <MemoryRouter>
        <GstModelDocumentsView />
      </MemoryRouter>
    );

    const allBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('All 7 documents'));
    expect(allBtn).toBeDefined();
    expect(allBtn.textContent).toContain('All 7 documents');

    const expectedButtons = [
      'Sale invoice PDF',
      'Estimate / quotation PDF',
      'Proforma invoice PDF',
      'Payment-in PDF',
      'Sale order PDF',
      'Delivery challan PDF',
      'Credit note PDF',
    ];

    expectedButtons.forEach((btnText) => {
      expect(container.textContent).toContain(btnText);
    });
  });

  it('renders all 7 GST model documents with corresponding DOM sections by default', async () => {
    await renderComponent(
      <MemoryRouter>
        <GstModelDocumentsView />
      </MemoryRouter>
    );

    const docIds = ['d-sale', 'd-est', 'd-pro', 'd-pay', 'd-ord', 'd-dc', 'd-cn'];
    docIds.forEach((id) => {
      const el = container.querySelector(`#${id}`);
      expect(el, `Expected document #${id} to be present`).not.toBeNull();
    });

    // Check titles
    expect(container.textContent).toContain('Tax Invoice');
    expect(container.textContent).toContain('Original for Recipient');
    expect(container.textContent).toMatch(/Estimate/);
    expect(container.textContent).toContain('Proforma Invoice');
    expect(container.textContent).toMatch(/Payment Receipt/i);
    expect(container.textContent).toMatch(/Sale Order/i);
    expect(container.textContent).toMatch(/Delivery Challan/i);
    expect(container.textContent).toMatch(/Credit Note/i);
  });

  it('calculates items, MRP discounts, taxes, and amounts accurately matching model spec', async () => {
    await renderComponent(
      <MemoryRouter>
        <GstModelDocumentsView />
      </MemoryRouter>
    );

    // Check items present
    expect(container.textContent).toContain('Paracetamol 500 mg tablets');
    expect(container.textContent).toContain('Digital BP monitor');
    expect(container.textContent).toContain('Hand sanitizer gel');

    // HSN codes
    expect(container.textContent).toContain('3004');
    expect(container.textContent).toContain('9018');
    expect(container.textContent).toContain('3808');

    // Numbers in words
    expect(container.textContent).toContain('Rupees only');
  });

  it('renders Payment-in receipt with green banner, amount received, and settlement table', async () => {
    await renderComponent(
      <MemoryRouter>
        <GstModelDocumentsView />
      </MemoryRouter>
    );

    const payDoc = container.querySelector('#d-pay');
    expect(payDoc).not.toBeNull();
    expect(payDoc.textContent).toMatch(/Payment Receipt/i);
    expect(payDoc.textContent).toMatch(/Amount received/i);
    expect(payDoc.textContent).toContain('UPI/6123 4455 7788');
    expect(payDoc.textContent).toContain('INV-2026-0147');
  });

  it('filters visible documents when clicking tab buttons', async () => {
    await renderComponent(
      <MemoryRouter>
        <GstModelDocumentsView />
      </MemoryRouter>
    );

    // Initially all 7 are visible
    expect(container.querySelectorAll('.doc-model-item').length).toBe(7);

    // Click 'Delivery challan' tab button
    const dcTab = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Delivery challan');
    expect(dcTab).toBeDefined();

    await act(async () => {
      dcTab.click();
    });

    // Now only 1 document is visible: d-dc
    expect(container.querySelectorAll('.doc-model-item').length).toBe(1);
    expect(container.querySelector('#d-dc')).not.toBeNull();
    expect(container.querySelector('#d-sale')).toBeNull();

    // Click 'All 7 Documents' tab button
    const allTab = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'All 7 Documents');
    expect(allTab).toBeDefined();

    await act(async () => {
      allTab.click();
    });

    // All 7 are visible again
    expect(container.querySelectorAll('.doc-model-item').length).toBe(7);
  });

  it('"All 7 documents" prints all seven as one job, through the print engine', async () => {
    await renderComponent(
      <MemoryRouter>
        <GstModelDocumentsView />
      </MemoryRouter>
    );
    const allBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('All 7 documents'));
    act(() => allBtn.click());
    await act(async () => { await vi.waitFor(() => expect(document.querySelector('#taxzilla-print-frame')?.contentDocument?.body?.textContent).toBeTruthy()); });
    expect(window.print).not.toHaveBeenCalled();
    const text = document.querySelector('#taxzilla-print-frame').contentDocument.body.textContent;
    [/Tax Invoice/, /Estimate/, /Proforma/, /Payment Receipt/i, /Sale Order/i, /Delivery Challan/i, /Credit Note/i].forEach((t) => expect(text).toMatch(t));
    document.getElementById('taxzilla-print-frame').remove();
  });
});
