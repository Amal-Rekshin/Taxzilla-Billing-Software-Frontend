// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlatformBillingView from '../components/views/superadmin/PlatformBillingView';
import api from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 40));

function setInputValue(input, value) {
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  nativeSetter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function setSelectValue(select, value) {
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  nativeSetter.call(select, value);
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Owner Billing & Payments: Purchased Plans & Manual Offline Recording', () => {
  let container;
  let root;

  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, '', '/owner/billing');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    api.auth = {
      stepUp: vi.fn().mockResolvedValue({ stepUpToken: 'stepup-ok' }),
    };
    api.owner = {
      superAdmins: {
        list: vi.fn().mockResolvedValue({
          items: [
            {
              id: 'sa-1',
              name: 'Amal Rekshin A',
              email: 'amal@taxzilla.in',
              organizationId: null,
            },
          ],
        }),
      },
      plans: {
        list: vi.fn().mockResolvedValue([
          {
            id: 'plan-starter',
            code: 'starter',
            name: 'Starter Business',
            status: 'ACTIVE',
            priceMonthly: 499,
            priceYearly: 4999,
          },
        ]),
      },
      billing: {
        invoices: {
          list: vi.fn().mockResolvedValue([
            {
              id: 'inv-1',
              invoiceNo: 'TZ/2026-27/0001',
              orgName: 'Amal Rekshin A',
              orgCode: 'SUPER_ADMIN',
              issueDate: '2026-12-10',
              taxableValue: 422.88,
              cgst: 38.06,
              sgst: 38.06,
              igst: 0,
              total: 499.0,
              status: 'PAID',
            },
          ]),
          downloadPdf: vi.fn(),
        },
        creditNotes: {
          list: vi.fn().mockResolvedValue([]),
          downloadPdf: vi.fn(),
        },
        payments: {
          list: vi.fn().mockResolvedValue({
            content: [
              {
                id: 'pay-1',
                gatewayOrderId: 'order_123',
                gatewayPaymentId: 'pay_123',
                orgName: 'Amal Rekshin A',
                orgCode: 'SUPER_ADMIN',
                planName: 'Starter Business',
                billingCycle: 'MONTHLY',
                source: 'SUPER_ADMIN_PORTAL',
                method: 'RAZORPAY',
                amount: 499,
                taxableAmount: 422.88,
                taxAmount: 76.12,
                status: 'SUCCESS',
                invoiceId: 'inv-1',
                invoiceNo: 'TZ/2026-27/0001',
                paidAt: '2026-12-10T10:00:00Z',
              },
            ],
            totalPages: 1,
          }),
          stats: vi.fn().mockResolvedValue({
            grossInvoiced: 499,
            totalRefunded: 0,
            netRealized: 499,
          }),
          recordOffline: vi.fn().mockResolvedValue({
            id: 'pay-2',
            invoiceNo: 'TZ/2026-27/0002',
          }),
        },
      },
    };
    api.super = {
      admins: { list: vi.fn().mockResolvedValue({ content: [] }) },
      billing: {
        plans: { list: vi.fn().mockResolvedValue([]) },
        invoices: { list: vi.fn().mockResolvedValue([]) },
        creditNotes: { list: vi.fn().mockResolvedValue([]) },
        payments: {
          list: vi.fn().mockResolvedValue({ content: [] }),
          stats: vi.fn().mockResolvedValue({}),
          recordOffline: vi.fn(),
        },
      },
    };
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    vi.restoreAllMocks();
  });

  it('displays purchased Super Admin plan invoices and allows recording manual offline payment for a Super Admin', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <PlatformBillingView />
        </MemoryRouter>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    // Purchased plan invoice is visible
    expect(container.textContent).toContain('TZ/2026-27/0001');
    expect(container.textContent).toContain('Amal Rekshin A');
    expect(container.textContent).toContain('SUPER_ADMIN');
    expect(container.textContent).toContain('₹499.00');

    // Switch to Payments & Refunds tab and verify Owner endpoints are used + plan name shown
    const paymentsTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Payments & Refunds')
    );
    await act(async () => {
      paymentsTab.click();
    });
    await act(async () => {
      await flushPromises();
    });
    expect(api.owner.billing.payments.list).toHaveBeenCalled();
    expect(container.textContent).toContain('Starter Business');
    expect(container.textContent).toContain('order_123');

    // Open Record Offline Payment & Issue Invoice modal
    const openBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Record Offline Payment & Issue Invoice')
    );
    await act(async () => {
      openBtn.click();
    });
    await act(async () => {
      await flushPromises();
    });

    // Open SearchableOrgSelect dropdown and pick Amal Rekshin A (SUPER_ADMIN)
    const selectTrigger = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Search and select Super Admin or tenant organization')
    );
    await act(async () => {
      selectTrigger.click();
    });
    await act(async () => {
      await flushPromises();
    });

    const saOption = Array.from(container.querySelectorAll('div')).find(
      (d) => d.textContent.includes('Amal Rekshin A') && d.textContent.includes('SUPER_ADMIN') && d.className.includes('cursor-pointer')
    );
    expect(saOption).toBeDefined();
    await act(async () => {
      saOption.click();
    });

    // Pick Plan, verify auto-filled amount, fill UTR & password, submit
    const modalSelects = container.querySelectorAll('form select');
    await act(async () => {
      setSelectValue(modalSelects[0], 'plan-starter');
    });

    const refInput = container.querySelector('input[placeholder*="UTR123456789"]');
    const passInput = container.querySelector('input[type="password"]');
    await act(async () => {
      setInputValue(refInput, 'UTR-MANUAL-01');
      setInputValue(passInput, 'ownerpass');
    });

    const submitBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.type === 'submit' && b.textContent.includes('Record Payment & Issue Invoice')
    );
    await act(async () => {
      submitBtn.click();
    });
    await act(async () => {
      await flushPromises();
    });

    expect(api.auth.stepUp).toHaveBeenCalledWith('ownerpass');
    expect(api.owner.billing.payments.recordOffline).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'sa-1',
        planId: 'plan-starter',
        cycle: 'YEARLY',
        amount: 4999,
        bankReference: 'UTR-MANUAL-01',
      }),
      'stepup-ok',
      expect.any(String)
    );
  });
});
