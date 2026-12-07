// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import PaymentInView from '../components/views/sales/PaymentInView';
import EstimatesQuotationView from '../components/views/sales/EstimatesQuotationView';
import ProformaInvoiceView from '../components/views/sales/ProformaInvoiceView';
import SaleOrderView from '../components/views/sales/SaleOrderView';
import SaleReturnView from '../components/views/sales/SaleReturnView';
import salesStorage from '../utils/salesStorage';
import api, { authStore } from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

async function renderComponent(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<MemoryRouter>{element}</MemoryRouter>);
  });
  await act(async () => {});
  await act(async () => {});
}


// The list defaults to the current month, so fixtures must be dated today (fixed dates expire at month end).
const TODAY_DDMMYYYY = (() => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
})();

describe('Sales Sub-pages Database Persistence and Payment-In Fetching Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    authStore.setToken('test-valid-jwt-token');
    authStore.setBusinessId('11111111-1111-1111-1111-111111111111');
    authStore.setUser({
      id: '22222222-2222-2222-2222-222222222222',
      name: 'Test Staff',
      role: 'USER',
      accountType: 'USER',
      firmIds: ['11111111-1111-1111-1111-111111111111'],
    });
  });

  afterEach(() => {
    if (root && container) {
      act(() => {
        root.unmount();
      });
      container.remove();
      container = null;
      root = null;
    }
    vi.restoreAllMocks();
  });

  it('PaymentInView triggers syncFromBackend(true) on mount and displays fetched payment records', async () => {
    const mockPayment = {
      id: '33333333-3333-3333-3333-333333333333',
      date: TODAY_DDMMYYYY,
      receiptNo: 'RCPT-1001',
      partyName: 'Acme Corp',
      party: 'Acme Corp',
      paymentType: 'Cash',
      referenceNo: 'REF-001',
      amount: 5000,
      total: 5000,
      receivedAmount: 5000,
      status: 'Received',
    };

    const syncSpy = vi.spyOn(salesStorage, 'syncFromBackend').mockImplementation(async () => {
      salesStorage.savePaymentIn(mockPayment);
    });
    vi.spyOn(salesStorage, 'getPaymentsIn').mockReturnValue([mockPayment]);

    await renderComponent(<PaymentInView />);

    // Verify sync was called on mount with force=true
    expect(syncSpy).toHaveBeenCalledWith(true);

    // Verify payment details are rendered
    expect(container.textContent).toContain('Acme Corp');
    expect(container.textContent).toContain('RCPT-1001');
    expect(container.textContent).toContain('5,000');
  });

  it('PaymentInView reacts to taxzilla_sales_data_updated event with key=all', async () => {
    const initialPayment = {
      id: '44444444-4444-4444-4444-444444444444',
      date: TODAY_DDMMYYYY,
      receiptNo: 'RCPT-1002',
      partyName: 'Beta Logistics',
      paymentType: 'UPI',
      amount: 2500,
      receivedAmount: 2500,
    };

    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue();
    const getPaymentsSpy = vi.spyOn(salesStorage, 'getPaymentsIn').mockReturnValue([initialPayment]);

    await renderComponent(<PaymentInView />);

    expect(container.textContent).toContain('Beta Logistics');

    const updatedPayment = {
      id: '55555555-5555-5555-5555-555555555555',
      date: TODAY_DDMMYYYY,
      receiptNo: 'RCPT-1003',
      partyName: 'Gamma Industries',
      paymentType: 'Bank Transfer',
      amount: 10000,
      receivedAmount: 10000,
    };
    getPaymentsSpy.mockReturnValue([initialPayment, updatedPayment]);

    // Dispatch 'all' update event
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent('taxzilla_sales_data_updated', {
          detail: { key: 'all' },
        })
      );
    });

    expect(container.textContent).toContain('Gamma Industries');
  });

  it('EstimatesQuotationView triggers syncFromBackend on mount to load DB records', async () => {
    const syncSpy = vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue();
    await renderComponent(<EstimatesQuotationView />);
    expect(syncSpy).toHaveBeenCalled();
  });

  it('ProformaInvoiceView triggers syncFromBackend on mount to load DB records', async () => {
    const syncSpy = vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue();
    await renderComponent(<ProformaInvoiceView />);
    expect(syncSpy).toHaveBeenCalled();
  });

  it('SaleOrderView triggers syncFromBackend on mount to load DB records', async () => {
    const syncSpy = vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue();
    await renderComponent(<SaleOrderView />);
    expect(syncSpy).toHaveBeenCalled();
  });

  it('SaleReturnView triggers syncFromBackend on mount to load DB records', async () => {
    const syncSpy = vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue();
    await renderComponent(<SaleReturnView />);
    expect(syncSpy).toHaveBeenCalled();
  });
});
