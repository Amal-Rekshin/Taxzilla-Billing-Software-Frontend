// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MENU_CATALOG } from '../config/menuCatalog';
import PlansSubscriptionsView from '../components/views/superadmin/PlansSubscriptionsView';
import { NotificationProvider } from '../context/NotificationContext';
import api, { authStore } from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => { await Promise.resolve(); });
  }
};

describe('Super Admin billing cleanup & Plan Purchase Bill PDF download', () => {
  const BILL_UUID = '11111111-2222-4333-8444-555555555555';
  let anchorClicks;
  let origCreateObjectURL;
  let origRevokeObjectURL;

  beforeEach(() => {
    vi.restoreAllMocks();
    anchorClicks = [];
    origCreateObjectURL = URL.createObjectURL;
    origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:plan-bill-test');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function recordClick() {
      anchorClicks.push({ download: this.download });
    });
  });

  afterEach(() => {
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('excludes Owner commercial Payments and Billing Invoices from Super Admin Config catalog', () => {
    const superAdminGroup = MENU_CATALOG.find((g) => g.key === 'super-admin-config');
    expect(superAdminGroup).toBeTruthy();
    const keys = (superAdminGroup.children || []).map((c) => c.key);
    expect(keys).not.toContain('super-admin-config.sa-payments');
    expect(keys).not.toContain('super-admin-config.sa-billing');
    expect(keys).toContain('super-admin-config.sa-plans');
    expect(keys).toContain('super-admin-config.sa-account');
  });

  it('lets Super Admin download their plan purchase bill PDF from Plans & Pricing and Subscription History', async () => {
    const pdfBlob = new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' });
    vi.spyOn(authStore, 'getUser').mockReturnValue({
      id: 'sa-1',
      name: 'Rekshin Super Admin',
      email: 'rekshin@taxzilla.in',
      accountType: 'SUPER_ADMIN',
    });
    vi.spyOn(api.subscriptions, 'getMaster').mockResolvedValue({
      id: 'sub-1',
      superAdminId: 'sa-1',
      superAdminName: 'Rekshin Super Admin',
      planId: 'plan-1',
      planCode: 'pro',
      planName: 'Pro Master Plan',
      billingCycle: 'MONTHLY',
      status: 'ACTIVE',
      isExpired: false,
      daysRemaining: 28,
      currentPeriodEnd: '2026-12-29T00:00:00Z',
    });
    vi.spyOn(api.subscriptions, 'getOverview').mockResolvedValue({ organizations: [] });
    vi.spyOn(api.subscriptions, 'getHistory').mockResolvedValue([
      {
        id: BILL_UUID,
        eventType: 'PURCHASE',
        newStatus: 'SUCCESS',
        amount: 1499,
        paymentMethod: 'RAZORPAY',
        transactionRef: 'pay_Rx12345',
        planName: 'Pro Master Plan',
        billingCycle: 'MONTHLY',
        createdAt: '2026-12-01T09:00:00Z',
      },
    ]);
    vi.spyOn(api.subscriptions, 'listPlans').mockResolvedValue([
      { id: 'plan-1', code: 'pro', name: 'Pro Master Plan', priceMonthly: 1499, priceYearly: 14999 },
    ]);
    vi.spyOn(api.super.billing.plans, 'list').mockResolvedValue([]);
    vi.spyOn(api.super.admins, 'list').mockResolvedValue({ content: [] });
    vi.spyOn(api.paymentGateway.platform, 'history').mockResolvedValue({ content: [] });

    const downloadPdfSpy = vi.spyOn(api.super.billing.invoices, 'downloadPdf').mockResolvedValue(pdfBlob);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <MemoryRouter>
            <NotificationProvider>
              <PlansSubscriptionsView />
            </NotificationProvider>
          </MemoryRouter>
        );
      });
      await flush();

      // 1. Banner button on Plans tab
      const bannerBtn = container.querySelector('[data-testid="download-latest-plan-bill-banner"]');
      expect(bannerBtn).not.toBeNull();
      await act(async () => {
        bannerBtn.click();
      });
      await flush();
      expect(downloadPdfSpy).toHaveBeenCalledWith(BILL_UUID);
      expect(anchorClicks[0]?.download).toBe('plan_purchase_bill_pay_Rx12345.pdf');

      // 2. Master Subscription & Quotas hero button
      const masterTab = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Master Subscription & Quotas')
      );
      expect(masterTab).toBeTruthy();
      await act(async () => {
        masterTab.click();
      });
      await flush();
      const heroBtn = container.querySelector('[data-testid="download-latest-plan-bill-hero"]');
      expect(heroBtn).not.toBeNull();

      // 3. Subscription History row Bill PDF button
      const historyTab = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Subscription History')
      );
      expect(historyTab).toBeTruthy();
      await act(async () => {
        historyTab.click();
      });
      await flush();
      const rowBtn = container.querySelector(`[data-testid="download-plan-bill-${BILL_UUID}"]`);
      expect(rowBtn).not.toBeNull();
      await act(async () => {
        rowBtn.click();
      });
      await flush();
      expect(downloadPdfSpy).toHaveBeenCalledTimes(2);
      expect(anchorClicks[1]?.download).toBe('plan_purchase_bill_pay_Rx12345.pdf');

      await act(async () => {
        root.unmount();
      });
    } finally {
      container.remove();
    }
  });
});
