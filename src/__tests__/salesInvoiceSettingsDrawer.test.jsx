import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import InvoiceHeader from '../components/views/sales/InvoiceHeader';
import InvoiceSummary from '../components/views/sales/InvoiceSummary';
import settingsStorage from '../utils/settingsStorage';

// Mock matchMedia
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe('Sales Invoice Settings Drawer Workability Suite', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  it('1. Sale Prefix setting displays prefix badge in InvoiceHeader', async () => {
    settingsStorage.updateSettings({
      salePrefix: true,
      prefixes: { sale: 'INV' },
    });

    root = createRoot(container);
    await act(async () => {
      root.render(
        <InvoiceHeader
          saleType="Credit"
          invoiceNo="101"
          updateCurrentTab={() => {}}
        />
      );
    });

    expect(container.textContent).toContain('INV-');
    expect(container.textContent).toContain('Invoice Number');

    // Turn off prefix
    await act(async () => {
      settingsStorage.updateSetting('salePrefix', false);
    });
    expect(container.textContent).not.toContain('INV-');
  });

  it('2. Due dates & payment terms setting shows/hides terms and due date', async () => {
    settingsStorage.updateSetting('dueDatesPaymentTerms', true);

    root = createRoot(container);
    await act(async () => {
      root.render(
        <InvoiceHeader
          saleType="Credit"
          paymentTerms="Net 15"
          dueDate="2026-12-10"
          updateCurrentTab={() => {}}
        />
      );
    });

    expect(container.textContent).toContain('Payment Terms');
    expect(container.textContent).toContain('Due Date');

    // Turn off
    await act(async () => {
      settingsStorage.updateSetting('dueDatesPaymentTerms', false);
    });
    expect(container.textContent).not.toContain('Payment Terms');
  });

  it('3. Show Wholesale Price toggle controls wholesale checkbox visibility', async () => {
    settingsStorage.updateSettings({
      wholesalePrice: true,
      showWholesalePriceToggle: true,
    });

    root = createRoot(container);
    await act(async () => {
      root.render(
        <InvoiceHeader
          saleType="Cash"
          isWholesale={false}
          setIsWholesale={() => {}}
          updateCurrentTab={() => {}}
        />
      );
    });

    expect(container.textContent).toContain('Sell in Wholesale price');

    // Turn off wholesale toggle
    await act(async () => {
      settingsStorage.updateSetting('showWholesalePriceToggle', false);
    });
    expect(container.textContent).not.toContain('Sell in Wholesale price');
  });

  it('4. Additional Field 1 and Date Field 2 render when enabled', async () => {
    settingsStorage.updateSettings({
      additionalField1Enabled: true,
      additionalField1Text: 'Sales Executive',
      dateField2Enabled: true,
      dateField2Text: 'Delivery Date',
      dateFormat: 'dd/mm/yy',
    });

    root = createRoot(container);
    await act(async () => {
      root.render(
        <InvoiceHeader
          currentTab={{ additionalField1: 'Alex', dateField2: '2026-11-30' }}
          saleType="Credit"
          updateCurrentTab={() => {}}
        />
      );
    });

    const addInput = container.querySelector('input[placeholder="Sales Executive"]');
    expect(addInput).not.toBeNull();
    expect(addInput.value).toBe('Alex');
    expect(container.textContent).toContain('Delivery Date');
  });

  it('5. Link payment to invoices setting controls Payment Type and Received section in InvoiceSummary', async () => {
    settingsStorage.updateSetting('linkPaymentsInvoices', true);

    root = createRoot(container);
    await act(async () => {
      root.render(
        <InvoiceSummary
          saleType="Credit"
          paymentType="Cash"
          finalTotal={500}
          currentTab={{ rows: [] }}
          updateCurrentTab={() => {}}
        />
      );
    });

    expect(container.textContent).toContain('Payment Type');
    expect(container.textContent).toContain('Received');

    // Turn off link payment
    await act(async () => {
      settingsStorage.updateSetting('linkPaymentsInvoices', false);
    });
    expect(container.textContent).not.toContain('Payment Type');
    expect(container.textContent).not.toContain('Received');
  });

  it('6. Additional charges are rendered in InvoiceSummary when present', async () => {
    settingsStorage.updateSetting('linkPaymentsInvoices', true);

    root = createRoot(container);
    await act(async () => {
      root.render(
        <InvoiceSummary
          saleType="Cash"
          finalTotal={1200}
          currentTab={{
            rows: [],
            shippingCharge: '150',
            packagingCharge: '50',
            additionalChargesTotal: 200,
          }}
          updateCurrentTab={() => {}}
        />
      );
    });

    expect(container.textContent).toContain('Additional Charges');
    expect(container.textContent).toContain('+ ₹ 200.00');
    expect(container.textContent).toContain('Shipping: ₹150');
  });
});
