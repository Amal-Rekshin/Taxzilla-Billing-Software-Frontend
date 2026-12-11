// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as PermissionGuardsModule from '../components/auth/PermissionGuards';
import OwnerAnalyticsView from '../components/views/owner/OwnerAnalyticsView';
import PlatformPaymentsView from '../components/views/superadmin/PlatformPaymentsView';
import api from '../services/api';

describe('Step 7: Billing, Payments and Analytics', () => {
  let queryClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    window.alert = vi.fn();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  });

  const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 40));

  const changeInput = (input, val) => {
    const proto = input instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    nativeSetter.call(input, val);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const sampleBySuperAdminRows = [
    {
      superAdminId: 'sa-1',
      name: 'Super Admin Alpha',
      email: 'sa.alpha@taxzilla.in',
      activeAdmins: 12,
      churnedAdmins: 2,
      newAdminsThisMonth: 3,
      mrr: 15000,
      arr: 180000,
    },
    {
      superAdminId: 'sa-2',
      name: 'Super Admin Beta',
      email: 'sa.beta@taxzilla.in',
      activeAdmins: 8,
      churnedAdmins: 1,
      newAdminsThisMonth: 1,
      mrr: 9000,
      arr: 108000,
    },
    {
      superAdminId: null,
      name: 'Unassigned / Direct',
      email: 'platform@taxzilla.in',
      activeAdmins: 5,
      churnedAdmins: 0,
      newAdminsThisMonth: 2,
      mrr: 6000,
      arr: 72000,
    },
  ];

  it('OwnerAnalyticsView renders By Super Admin tab, export options, and metric definitions footer', async () => {
    vi.spyOn(api.owner.analytics, 'bySuperAdmin').mockResolvedValue(sampleBySuperAdminRows);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerAnalyticsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(flushPromises);

    // Initial tab: Platform Overview
    expect(container.textContent).toContain('Platform Overview');
    expect(container.textContent).toContain('By Super Admin');

    // Click "By Super Admin" tab
    const bySaTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('By Super Admin')
    );
    expect(bySaTab).toBeTruthy();

    await act(async () => {
      bySaTab.click();
    });
    await act(flushPromises);

    // Verify CSV & Excel Export buttons exist
    const csvExport = container.querySelector('a[href*="export?format=csv"]');
    const xlsxExport = container.querySelector('a[href*="export?format=xlsx"]');
    expect(csvExport).toBeTruthy();
    expect(xlsxExport).toBeTruthy();

    // Verify Stat Cards & Totals (12 + 8 + 5 = 25 active admins; 15k + 9k + 6k = 30k MRR; 360k ARR)
    expect(container.textContent).toContain('Total MRR');
    expect(container.textContent).toContain('Total ARR');
    expect(container.textContent).toContain('Active Admins');
    expect(container.textContent).toContain('Churned Admins');
    expect(container.textContent).toContain('25'); // total active admins

    // Verify Super Admin table rows
    expect(container.textContent).toContain('Super Admin Alpha');
    expect(container.textContent).toContain('Super Admin Beta');
    expect(container.textContent).toContain('Unassigned / Direct');

    // Verify Metric Definitions Footer
    expect(container.textContent).toContain('Metric Definitions');
    expect(container.textContent).toContain('MRR (Monthly Recurring Revenue)');
    expect(container.textContent).toContain('ARR (Annual Recurring Revenue)');
    expect(container.textContent).toContain('Churned Admins:');

    root.unmount();
    container.remove();
  });

  it('PlatformPaymentsView filters automatically to FAILED when status=FAILED is in query params', async () => {
    const listSpy = vi.spyOn(api.super.billing.payments, 'list').mockResolvedValue({
      content: [
        {
          id: 'pay-fail-1',
          gatewayOrderId: 'order_fail_123',
          gatewayPaymentId: 'pay_fail_999',
          orgName: 'Failed Tenant Org',
          orgCode: 'ORG_FAIL',
          billingCycle: 'MONTHLY',
          source: 'GATEWAY',
          amount: 1180,
          status: 'FAILED',
          createdAt: new Date().toISOString(),
        },
      ],
      totalPages: 1,
    });
    vi.spyOn(api.super.billing.payments, 'stats').mockResolvedValue({
      totalRevenue: 50000,
      totalRefunded: 2000,
      netRevenue: 48000,
      successRate: 95,
      pendingPayments: 2,
    });
    vi.spyOn(api.super.admins, 'list').mockResolvedValue({ content: [] });
    vi.spyOn(api.super.billing.plans, 'list').mockResolvedValue([]);
    vi.spyOn(api.super.billing.creditNotes, 'list').mockResolvedValue([]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/payments?status=FAILED']}>
          <Routes>
            <Route path="/owner/payments" element={<PlatformPaymentsView />} />
          </Routes>
        </MemoryRouter>
      );
    });

    await act(flushPromises);

    // Verify API called with status: 'FAILED'
    expect(listSpy).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'FAILED' })
    );

    // Verify Failed Payments Alert Banner is visible
    expect(container.textContent).toContain('Failed Payments View Active');
    expect(container.textContent).toContain('order_fail_123');
    expect(container.textContent).toContain('FAILED');

    root.unmount();
    container.remove();
  });

  it('PlatformPaymentsView requires reason and step-up password when submitting refund', async () => {
    vi.spyOn(api.super.billing.payments, 'list').mockResolvedValue({
      content: [
        {
          id: 'pay-success-1',
          gatewayOrderId: 'order_succ_1',
          gatewayPaymentId: 'pay_succ_1',
          orgName: 'Happy Enterprise',
          orgCode: 'ORG_HAPPY',
          billingCycle: 'MONTHLY',
          source: 'GATEWAY',
          amount: 1180,
          refundedAmount: 0,
          status: 'SUCCESS',
          createdAt: new Date().toISOString(),
        },
      ],
      totalPages: 1,
    });
    vi.spyOn(api.super.billing.payments, 'stats').mockResolvedValue({
      totalRevenue: 1180,
      netRevenue: 1180,
      totalRefunded: 0,
    });
    vi.spyOn(api.super.admins, 'list').mockResolvedValue({ content: [] });
    vi.spyOn(api.super.billing.plans, 'list').mockResolvedValue([]);
    vi.spyOn(api.super.billing.creditNotes, 'list').mockResolvedValue([]);

    vi.spyOn(PermissionGuardsModule, 'usePermission').mockReturnValue(true);
    const stepUpSpy = vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'step-up-tok-789' });
    const refundSpy = vi.spyOn(api.super.billing.payments, 'refund').mockResolvedValue({
      id: 'cn-1',
      total: 1180,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <PlatformPaymentsView />
        </MemoryRouter>
      );
    });

    await act(flushPromises);

    // Open Refund Modal
    const refundBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Refund')
    );
    expect(refundBtn).toBeTruthy();

    await act(async () => {
      refundBtn.click();
    });
    await act(flushPromises);

    // Verify Modal has Reason field and Step-up Password field
    expect(container.textContent).toContain('Reason for Refund');
    expect(container.textContent).toContain('Super Admin Step-Up Password');

    const reasonInput = container.querySelector('textarea');
    const passwordInput = container.querySelector('input[type="password"]');
    const submitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Process Refund')
    );

    expect(reasonInput).toBeTruthy();
    expect(passwordInput).toBeTruthy();
    expect(submitBtn).toBeTruthy();

    // Fill in reason and password
    await act(async () => {
      changeInput(reasonInput, 'Billing dispute resolution requested by customer');
      changeInput(passwordInput, 'StepUpPass123!');
    });

    // Submit form (the second form is the refund modal form)
    const forms = container.querySelectorAll('form');
    const modalForm = forms[forms.length - 1];
    await act(async () => {
      modalForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await act(flushPromises);

    // Verify Step-up auth was executed with password and refund called with stepUpToken
    expect(stepUpSpy).toHaveBeenCalledWith('StepUpPass123!');
    expect(refundSpy).toHaveBeenCalledWith(
      'pay-success-1',
      expect.objectContaining({
        amount: 1180,
        reason: 'Billing dispute resolution requested by customer',
      }),
      'step-up-tok-789',
      expect.any(String)
    );

    root.unmount();
    container.remove();
  });

  it('PlatformAnalyticsView exposes Plan Revenue and MRR & ARR tabs, hides duplicate header when embedded, and passes granularity to invoices-and-sales', async () => {
    vi.spyOn(api.owner.analytics, 'bySuperAdmin').mockResolvedValue([]);
    vi.spyOn(api.super.analytics, 'getSummary').mockResolvedValue({
      totalAdmins: 1,
      activeAdmins: 1,
      expiringIn14Days: 0,
      inactive30Days: 0,
      totalUsers: 2,
      totalFirms: 1,
      invoicesIn30Days: 23,
    });
    const getReportSpy = vi.spyOn(api.super.analytics, 'getReport').mockImplementation(async (report) => {
      if (report === 'invoices-and-sales') {
        return {
          report: 'invoices-and-sales',
          granularity: 'day',
          summary: { totalSalesInPeriod: 2892, totalInvoicesInPeriod: 23 },
          series: [
            { date: '2026-12-02', value: 1400, breakdown: { invoices: 10, sales: 1400 } },
            { date: '2026-12-03', value: 350, breakdown: { invoices: 13, sales: 1492 } },
          ],
        };
      }
      return { report, granularity: 'day', summary: {}, series: [] };
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerAnalyticsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(flushPromises);

    expect(container.textContent).toContain('Business Analytics');
    expect(container.textContent).not.toContain('Platform Analytics');
    expect(container.textContent).toContain('Plan Revenue');
    expect(container.textContent).toContain('MRR & ARR');

    const invoicesBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Invoices & Sales')
    );
    expect(invoicesBtn).toBeTruthy();

    await act(async () => {
      invoicesBtn.click();
    });
    await act(flushPromises);

    expect(container.textContent).toContain('Tenant Sales in Period:');
    expect(container.textContent).toContain('2,892.00');
    expect(container.textContent).toContain('Tenant Invoices in Period:');
    expect(container.textContent).toContain('23');

    const granSelect = container.querySelector('select');
    expect(granSelect).toBeTruthy();
    await act(async () => {
      granSelect.value = 'week';
      granSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(flushPromises);

    expect(getReportSpy).toHaveBeenCalledWith(
      'invoices-and-sales',
      expect.objectContaining({ granularity: 'week' })
    );

    root.unmount();
    container.remove();
  });
});
