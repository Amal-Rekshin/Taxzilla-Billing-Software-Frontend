import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlansSubscriptionsView from '../components/views/superadmin/PlansSubscriptionsView';
import * as AuthContextModule from '../context/AuthContext';
import api from '../services/api';

const buyPlanMock = vi.fn();

vi.mock('../services/platformSubscriptionService', () => ({
  buyPlan: (...args) => buyPlanMock(...args),
  notifySubscription: vi.fn(),
  PAYMENT_NOT_COMPLETED: 'Payment was not completed. Your subscription has not been changed.',
}));

function flushPromises() {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

describe('PlansSubscriptionsView Error Handling & Toast Integration', () => {
  let queryClient;
  let container;
  let root;

  const mockPlans = [
    {
      id: 'plan-1',
      code: 'STARTER',
      name: 'Starter Business',
      status: 'ACTIVE',
      priceMonthly: 499,
      priceYearly: 4999,
      maxFirms: 1,
      maxUsers: 5,
      entitlements: {},
    },
    {
      id: 'plan-2',
      code: 'PRO',
      name: 'Pro Business',
      status: 'ACTIVE',
      priceMonthly: 999,
      priceYearly: 9999,
      maxFirms: 5,
      maxUsers: 20,
      entitlements: {},
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    buyPlanMock.mockReset();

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

    api.subscriptions = {
      getMaster: vi.fn().mockResolvedValue({
        id: 'master-sub-1',
        planId: 'plan-1',
        planCode: 'STARTER',
        status: 'ACTIVE',
        isExpired: false,
        validUntil: '2026-12-31',
      }),
      getOverview: vi.fn().mockResolvedValue({
        totalFirmsCovered: 1,
        totalUsersCovered: 2,
      }),
      getHistory: vi.fn().mockResolvedValue([]),
      listPlans: vi.fn().mockResolvedValue(mockPlans),
    };

    api.super = {
      billing: { plans: { list: vi.fn().mockResolvedValue(mockPlans) } },
      admins: { list: vi.fn().mockResolvedValue({ content: [] }) },
    };
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root.unmount();
      });
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    vi.restoreAllMocks();
  });

  it('triggers toast notification and renders error inside Extend/Renew modal on failure', async () => {
    const toastSpy = vi.fn();
    window.addEventListener('taxzilla:toast', toastSpy);

    buyPlanMock.mockRejectedValue(
      new Error('Razorpay platform credentials not configured on backend')
    );

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlansSubscriptionsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    // Open Extend Validity / Manage License Modal
    const manageBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Manage Master License') || b.textContent.includes('Extend Validity')
    );
    expect(manageBtn).toBeDefined();

    await act(async () => {
      manageBtn.click();
    });
    await act(async () => {
      await flushPromises();
    });

    // Verify modal is open
    expect(container.textContent).toContain('Extend Subscription Validity');

    // Click Renew with Razorpay
    const renewBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Renew with Razorpay')
    );
    expect(renewBtn).toBeDefined();

    await act(async () => {
      renewBtn.click();
    });
    await act(async () => {
      await flushPromises();
    });

    // 1. Toast notification dispatched with error
    expect(toastSpy).toHaveBeenCalled();
    const toastDetail = toastSpy.mock.calls[0][0].detail;
    expect(toastDetail.type).toBe('error');
    expect(toastDetail.message).toContain('Razorpay platform credentials not configured');

    // 2. In-modal error banner is visible
    expect(container.textContent).toContain('Razorpay platform credentials not configured');
    const modalErrorEl = container.querySelector('.p-3\\.5.bg-rose-50');
    expect(modalErrorEl).not.toBeNull();

    // 3. Background page-level error banner is NOT rendered behind the modal
    const backgroundErrorEl = container.querySelector('.p-4.bg-rose-50');
    expect(backgroundErrorEl).toBeNull();

    window.removeEventListener('taxzilla:toast', toastSpy);
  });

  it('triggers toast notification and renders error inside Upgrade/Purchase modal on failure', async () => {
    const toastSpy = vi.fn();
    window.addEventListener('taxzilla:toast', toastSpy);

    buyPlanMock.mockRejectedValue(
      new Error('Payment gateway unavailable')
    );

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlansSubscriptionsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    // Click "Upgrade / Purchase Plan" or "Upgrade Master Plan" button
    const upgradeBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Upgrade / Purchase Plan') || b.textContent.includes('Upgrade Master Plan')
    );
    expect(upgradeBtn).toBeDefined();

    await act(async () => {
      upgradeBtn.click();
    });
    await act(async () => {
      await flushPromises();
    });

    // Verify Purchase/Upgrade modal is open
    expect(container.textContent).toContain('Upgrade / Purchase Plan');

    // Click Pay with Razorpay
    const payBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Pay with Razorpay')
    );
    expect(payBtn).toBeDefined();

    await act(async () => {
      payBtn.click();
    });
    await act(async () => {
      await flushPromises();
    });

    // 1. Global toast was dispatched
    expect(toastSpy).toHaveBeenCalled();
    const toastDetail = toastSpy.mock.calls[0][0].detail;
    expect(toastDetail.type).toBe('error');
    expect(toastDetail.message).toContain('Payment gateway unavailable');

    // 2. In-modal error banner rendered
    expect(container.textContent).toContain('Payment gateway unavailable');
    const modalErrorEl = container.querySelector('.p-3\\.5.bg-rose-50');
    expect(modalErrorEl).not.toBeNull();

    // 3. Background page-level error banner is NOT rendered behind modal
    const backgroundErrorEl = container.querySelector('.p-4.bg-rose-50');
    expect(backgroundErrorEl).toBeNull();

    window.removeEventListener('taxzilla:toast', toastSpy);
  });

  it('displays both Current Plan and Upcoming Plan cards and table columns in Organization Subscriptions tab', async () => {
    const mockAdminList = {
      content: [
        {
          id: 'org-sa-1',
          orgId: 'org-sa-1',
          orgName: 'Rekshin Space',
          orgCode: 'ORG-SA-C5EA',
          status: 'ACTIVE',
          validUntil: '2026-12-30',
        },
      ],
    };

    api.super.admins.list = vi.fn().mockResolvedValue(mockAdminList);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlansSubscriptionsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    // Switch to Organization Subscriptions tab
    const orgSubTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Organization Subscriptions')
    );
    expect(orgSubTab).toBeDefined();

    await act(async () => {
      orgSubTab.click();
    });
    await act(async () => {
      await flushPromises();
    });

    // 1. Verify Current Active Plan Card is displayed
    expect(container.textContent).toContain('Current Plan');
    expect(container.textContent).toContain('Starter Business');
    expect(container.textContent).toContain('Active Plan');

    // 2. Verify Upcoming Plan Card is displayed
    expect(container.textContent).toContain('Upcoming Plan');
    expect(container.textContent).toContain('Effective From');
    expect(container.textContent).toContain('Renewal Rate');

    // 3. Verify Table Headers include Current Plan and Upcoming Plan
    const ths = Array.from(container.querySelectorAll('th')).map((th) => th.textContent.trim());
    expect(ths).toContain('Current Plan');
    expect(ths).toContain('Upcoming Plan');
    expect(ths).toContain('Organization');
    expect(ths).toContain('Status');
    expect(ths).toContain('Validity Date');

    // 4. Verify Organization row displays Current and Upcoming plan information
    expect(container.textContent).toContain('Rekshin Space');
    expect(container.textContent).toContain('ORG-SA-C5EA');
    expect(container.textContent).toContain('Active Plan');
    expect(container.textContent).toContain('Renews on 2026-12-30');
  });

  it('displays subscription purchase history in Subscription History tab with Statement action', async () => {
    const mockHistory = [
      {
        id: 'hist-1',
        eventType: 'PURCHASE',
        newStatus: 'ACTIVE',
        amount: 499,
        paymentMethod: 'ONLINE',
        transactionRef: 'TXN-INIT-C5EA1234',
        planName: 'Starter Business',
        notes: 'Master subscription activated until 2026-12-30',
        createdAt: '2026-11-01T10:00:00Z',
      },
    ];

    api.subscriptions.getHistory = vi.fn().mockResolvedValue(mockHistory);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlansSubscriptionsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    // Verify Tab count displays 1
    const historyTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Subscription History')
    );
    expect(historyTab).toBeDefined();
    expect(historyTab.textContent).toContain('Subscription History (1)');

    // Switch to Subscription History tab
    await act(async () => {
      historyTab.click();
    });
    await act(async () => {
      await flushPromises();
    });

    // Verify history audit trail contents
    expect(container.textContent).toContain('Subscription Audit Trail');
    expect(container.textContent).toContain('1 recorded events');
    expect(container.textContent).toContain('PURCHASE');
    expect(container.textContent).toContain('Starter Business');
    expect(container.textContent).toContain('₹499');
    expect(container.textContent).toContain('ONLINE');
    expect(container.textContent).toContain('TXN-INIT-C5EA1234');
    expect(container.textContent).toContain('Statement');
  });
});
