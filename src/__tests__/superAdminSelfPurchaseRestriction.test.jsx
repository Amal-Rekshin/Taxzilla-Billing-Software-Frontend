import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlansSubscriptionsView from '../components/views/superadmin/PlansSubscriptionsView';
import * as AuthContextModule from '../context/AuthContext';
import api from '../services/api';
import { buyPlan } from '../services/platformSubscriptionService';

// Razorpay Checkout + server verification (platformSubscriptionService) is tested separately; the plan changes only
// after a verified payment, never through the old /api/subscriptions/purchase.
vi.mock('../services/platformSubscriptionService', () => ({
  PAYMENT_NOT_COMPLETED: 'Payment was not completed. Your subscription has not been changed.',
  buyPlan: vi.fn().mockResolvedValue({ status: 'SUCCESS', validUntil: '2027-01-01' }),
}));

function flushPromises() {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

describe('Super Admin Self-Purchase Restriction Tests', () => {
  let queryClient;
  let container;
  let root;

  const mockPlans = [
    {
      id: 'plan-pro-1',
      code: 'PRO',
      name: 'Professional Business License',
      priceMonthly: 500,
      priceYearly: 5000,
      maxFirms: 5,
      maxUsers: 25,
      status: 'ACTIVE',
    },
    {
      id: 'plan-enterprise-1',
      code: 'ENTERPRISE',
      name: 'Enterprise Scale License',
      priceMonthly: 550,
      priceYearly: 5500,
      maxFirms: 15,
      maxUsers: 50,
      status: 'ACTIVE',
    },
  ];

  const mockMasterSub = {
    id: 'sub-sa-001',
    superAdminId: 'sa-user-1',
    superAdminEmail: 'superadmin@taxzilla.in',
    superAdminName: 'Super Admin User',
    superAdminOrgId: 'org-sa-master',
    planId: 'plan-pro-1',
    planName: 'Professional Business License',
    planCode: 'PRO',
    status: 'ACTIVE',
    billingCycle: 'MONTHLY',
    currentPeriodEnd: '2027-01-01T00:00:00Z',
    validUntil: '2027-01-01',
    daysRemaining: 180,
    isExpired: false,
    limits: { maxFirms: 5, maxUsers: 25 },
    usage: { currentFirms: 2, currentUsers: 8 },
  };

  const mockSubordinateOrgs = {
    content: [
      {
        id: 'org-sa-master',
        orgId: 'org-sa-master',
        orgName: 'Super Admin Master HQ',
        orgCode: 'HQ-MASTER',
        status: 'ACTIVE',
        validUntil: '2027-01-01',
        maxFirms: 5,
        maxUsers: 25,
      },
      {
        id: 'org-client-1',
        orgId: 'org-client-1',
        orgName: 'Tenant Client Firm A',
        orgCode: 'TC-001',
        status: 'ACTIVE',
        validUntil: '2027-01-01',
        maxFirms: 1,
        maxUsers: 3,
      },
      {
        id: 'org-client-2',
        orgId: 'org-client-2',
        orgName: 'Tenant Client Firm B',
        orgCode: 'TC-002',
        status: 'ACTIVE',
        validUntil: '2027-01-01',
        maxFirms: 1,
        maxUsers: 5,
      },
    ],
  };

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        id: 'sa-user-1',
        email: 'superadmin@taxzilla.in',
        name: 'Super Admin User',
        accountType: 'SUPER_ADMIN',
        role: 'ROLE_SUPER_ADMIN',
      },
      organization: { id: 'org-sa-master' },
    });

    vi.spyOn(api.subscriptions, 'getMaster').mockResolvedValue(mockMasterSub);
    vi.spyOn(api.subscriptions, 'getOverview').mockResolvedValue({
      superAdminId: 'sa-user-1',
      coveredFirmsCount: 2,
      coveredUsersCount: 8,
      activeFirmsCount: 2,
    });
    vi.spyOn(api.subscriptions, 'getHistory').mockResolvedValue([
      {
        id: 'h-1',
        eventType: 'MASTER_SUBSCRIPTION_PURCHASED',
        description: 'Super Admin self-purchased Professional Business License',
        createdAt: '2026-11-20T10:00:00Z',
      },
    ]);
    vi.spyOn(api.subscriptions, 'listPlans').mockResolvedValue(mockPlans);
    vi.spyOn(api.super.billing.plans, 'list').mockResolvedValue(mockPlans);
    vi.spyOn(api.super.admins, 'list').mockResolvedValue(mockSubordinateOrgs);
    vi.spyOn(api.subscriptions, 'purchase').mockResolvedValue({ success: true });

    window.alert = vi.fn();
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    vi.restoreAllMocks();
  });

  it('1. Super Admin views only their own subscription and plans without user/firm assignment picker', async () => {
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

    // Verify title and plan details
    expect(container.textContent).toContain('Plans & Subscriptions');
    expect(container.textContent).toContain('Professional Business License');
    expect(container.textContent).toContain('Master Active');

    // Verify NO "Assign Plan to Admin" modal or select picker
    expect(container.textContent).not.toContain('Assign Plan to Admin');
    expect(container.querySelector('select[name="targetUser"]')).toBeNull();
    expect(container.querySelector('select[name="targetFirm"]')).toBeNull();
  });

  it('2. Subordinate tenant organizations display read-only "Inherited" badge without individual purchase or extend actions', async () => {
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

    expect(container.textContent).toContain('Tenant Client Firm A');
    expect(container.textContent).toContain('Tenant Client Firm B');
    expect(container.textContent).toContain('Subscription Inheritance');

    // Inherited badges present for subordinate organizations
    const inheritedBadges = Array.from(container.querySelectorAll('span')).filter((s) =>
      s.textContent.includes('Inherited')
    );
    expect(inheritedBadges.length).toBeGreaterThanOrEqual(2);
  });

  it('3. Super Admin self-purchase sends only self-subscription request without external target parameters', async () => {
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

    // Find and click the Upgrade / Purchase Plan button for Enterprise Scale License
    const purchaseBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.trim().includes('Upgrade / Purchase Plan')
    );
    expect(purchaseBtn).toBeDefined();

    await act(async () => {
      purchaseBtn.click();
    });
    await flushPromises();

    expect(container.textContent).toContain('Upgrade / Purchase Plan');
    expect(container.textContent).toContain('Subordinate Auto-Inheritance');

    // Confirm purchase
    const confirmBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent.includes('Pay with Razorpay') || b.textContent.includes('Confirm & Purchase Plan')) && b.type === 'submit'
    );
    expect(confirmBtn).toBeDefined();

    await act(async () => {
      confirmBtn.click();
    });
    await flushPromises();

    expect(buyPlan).toHaveBeenCalledWith(expect.objectContaining({ planId: 'plan-enterprise-1', cycle: 'MONTHLY' }));
    expect(api.subscriptions.purchase).not.toHaveBeenCalled();

    const callArgs = buyPlan.mock.calls[0][0];
    // Must NOT contain external targets
    expect(callArgs.userId).toBeUndefined();
    expect(callArgs.firmId).toBeUndefined();
    expect(callArgs.organizationId).toBeUndefined();
  });
});
