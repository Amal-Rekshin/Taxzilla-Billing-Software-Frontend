import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlansSubscriptionsView from '../components/views/superadmin/PlansSubscriptionsView';
import * as AuthContextModule from '../context/AuthContext';
import api from '../services/api';

function flushPromises() {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

describe('Extend Validity: Active Plan Renewal vs Catalog Upgrade Flow', () => {
  let queryClient;
  let container;
  let root;

  const mockAvailablePlans = [
    {
      id: 'plan-standard-1',
      code: 'STANDARD',
      name: 'Standard Business Plan',
      status: 'ACTIVE',
      priceMonthly: 1499,
      priceYearly: 14999,
      maxFirms: 3,
      maxUsers: 10,
    },
    {
      id: 'plan-growth-1',
      code: 'GROWTH',
      name: 'Growth Enterprise Plan',
      status: 'ACTIVE',
      priceMonthly: 2999,
      priceYearly: 29999,
      maxFirms: 10,
      maxUsers: 50,
    },
  ];

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        id: 'super-admin-1',
        email: 'super@taxzilla.in',
        accountType: 'SUPER_ADMIN',
        role: 'ROLE_SUPER_ADMIN',
      },
      organization: { id: 'org-sa-1' },
    });

    window.alert = vi.fn();
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    vi.restoreAllMocks();
  });

  it('1. Displays renewal option at SAME plan price when user has an active subscription', async () => {
    // Active master subscription for Growth Enterprise Plan
    const mockActiveMasterSub = {
      id: 'sub-active-1',
      planId: 'plan-growth-1',
      planName: 'Growth Enterprise Plan',
      planCode: 'GROWTH',
      status: 'ACTIVE',
      billingCycle: 'MONTHLY',
      validUntil: '2026-12-18',
      currentPeriodEnd: '2026-12-18T00:00:00Z',
      isExpired: false,
      limits: { maxFirms: 10, maxUsers: 50 },
    };

    const mockAdminList = {
      content: [
        {
          id: 'org-sa-1',
          orgId: 'org-sa-1',
          orgName: 'Rekshin Super Admin',
          orgCode: 'ORG-SA-81DA',
          status: 'ACTIVE',
          subscriptionPlanId: 'plan-growth-1',
          planCode: 'GROWTH',
          validUntil: '2026-12-18',
          maxFirms: 10,
          maxUsers: 50,
        },
      ],
    };

    vi.spyOn(api.subscriptions, 'getMaster').mockResolvedValue(mockActiveMasterSub);
    vi.spyOn(api.subscriptions, 'listPlans').mockResolvedValue(mockAvailablePlans);
    vi.spyOn(api.super.billing.plans, 'list').mockResolvedValue(mockAvailablePlans);
    vi.spyOn(api.super.admins, 'list').mockResolvedValue(mockAdminList);
    vi.spyOn(api.subscriptions, 'purchase').mockResolvedValue({ success: true });

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlansSubscriptionsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await flushPromises();

    // Navigate to Organization Subscriptions tab
    const orgSubTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Organization Subscriptions')
    );
    expect(orgSubTab).toBeDefined();
    await act(async () => {
      orgSubTab.click();
    });
    await flushPromises();

    expect(container.textContent).toContain('Rekshin Super Admin');
    expect(container.textContent).toContain('ORG-SA-81DA');

    // Click "Extend Validity"
    const extendBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === 'Extend Validity'
    );
    expect(extendBtn).toBeDefined();

    await act(async () => {
      extendBtn.click();
    });
    await flushPromises();

    // Verify Renewal modal is opened with same plan price
    expect(container.textContent).toContain('Extend Subscription Validity');
    expect(container.textContent).toContain('Renew Active Plan (Same Price)');
    expect(container.textContent).toContain('Same Plan Price Guaranteed');
    expect(container.textContent).toContain('Growth Enterprise Plan');
    expect(container.textContent).toContain('2,999'); // Monthly price locked at ₹2,999

    // Check that validity preview is calculated
    expect(container.textContent).toContain('New Expiration Date Preview:');
    expect(container.textContent).toContain('+30 Days');

    // Can switch to Upgrade to Different Tier
    const upgradeTabBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Upgrade to Different Tier')
    );
    expect(upgradeTabBtn).toBeDefined();
    await act(async () => {
      upgradeTabBtn.click();
    });
    await flushPromises();

    // Now in catalog view
    expect(container.textContent).toContain('Choose Available Plan');
    expect(container.textContent).toContain('Standard Business Plan');
    expect(container.textContent).toContain('Growth Enterprise Plan');
  });

  it('2. Displays all available subscription plans to choose and upgrade when no active plan exists or plan is retired', async () => {
    // Inactive / No active subscription
    const mockInactiveMasterSub = {
      id: null,
      planId: null,
      planName: null,
      status: 'INACTIVE',
      isExpired: true,
      validUntil: null,
    };

    const mockAdminList = {
      content: [
        {
          id: 'org-sub-2',
          orgId: 'org-sub-2',
          orgName: 'New Sub Firm Admin',
          orgCode: 'ORG-SUB-002',
          status: 'PENDING',
          subscriptionPlanId: null,
          validUntil: null,
          maxFirms: 1,
          maxUsers: 5,
        },
      ],
    };

    vi.spyOn(api.subscriptions, 'getMaster').mockResolvedValue(mockInactiveMasterSub);
    vi.spyOn(api.subscriptions, 'listPlans').mockResolvedValue(mockAvailablePlans);
    vi.spyOn(api.super.billing.plans, 'list').mockResolvedValue(mockAvailablePlans);
    vi.spyOn(api.super.admins, 'list').mockResolvedValue(mockAdminList);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlansSubscriptionsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await flushPromises();

    // Navigate to Organization Subscriptions tab
    const orgSubTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Organization Subscriptions')
    );
    await act(async () => {
      orgSubTab.click();
    });
    await flushPromises();

    // Click "Extend Validity" on the inactive organization
    const extendBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === 'Extend Validity'
    );
    await act(async () => {
      extendBtn.click();
    });
    await flushPromises();

    // Should directly display Choose Subscription Plan & Upgrade catalog mode
    expect(container.textContent).toContain('Choose Subscription Plan & Upgrade');
    expect(container.textContent).toContain('No active subscription found');
    expect(container.textContent).toContain('Please select a plan from the catalog below');
    expect(container.textContent).toContain('Standard Business Plan');
    expect(container.textContent).toContain('Growth Enterprise Plan');
    // Upgrades are paid through the Razorpay checkout.
    expect(container.textContent).toContain('Upgrade with Razorpay');
  });
});
