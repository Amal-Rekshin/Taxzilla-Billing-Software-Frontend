// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
import PlansSubscriptionsView from '../components/views/superadmin/PlansSubscriptionsView';
import PlatformSubscriptionBillingView from '../components/views/superadmin/PlatformSubscriptionBillingView';
import * as AuthContextModule from '../context/AuthContext';
import api from '../services/api';
import { buyPlan } from '../services/platformSubscriptionService';

vi.mock('../services/platformSubscriptionService', () => ({
  PAYMENT_NOT_COMPLETED: 'Payment was not completed. Your subscription has not been changed.',
  buyPlan: vi.fn().mockResolvedValue({ status: 'SUCCESS', validUntil: '2027-01-01' }),
  payPlatformSubscription: vi.fn(),
}));

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 40));

function setInputValue(input, value) {
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  nativeSetter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Subscription Checkout Coupon Display & Price Reduction', () => {
  let queryClient;
  let container;
  let root;

  const samplePlans = [
    {
      id: 'plan-starter',
      code: 'STARTER',
      name: 'Starter Business',
      status: 'ACTIVE',
      priceMonthly: 499,
      priceYearly: 4999,
      maxFirms: 5,
      maxUsers: 5,
    },
    {
      id: 'plan-pro',
      code: 'PRO',
      name: 'Professional Enterprise',
      status: 'ACTIVE',
      priceMonthly: 1499,
      priceYearly: 14999,
      maxFirms: 10,
      maxUsers: 5,
    },
  ];

  const sampleCoupons = [
    {
      id: 'c-50',
      code: 'DIWALI50',
      type: 'PERCENT',
      value: 50,
      planIds: null,
    },
    {
      id: 'c-100',
      code: 'FREE100',
      type: 'PERCENT',
      value: 100,
      planIds: null,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        id: 'sa-1',
        name: 'Amal Rekshin A',
        email: 'sa@taxzilla.in',
        accountType: 'SUPER_ADMIN',
        role: 'ROLE_SUPER_ADMIN',
      },
      organization: { id: 'org-1' },
    });

    api.subscriptions = {
      getMaster: vi.fn().mockResolvedValue({
        id: null,
        planId: null,
        status: 'INACTIVE',
        isExpired: true,
        superAdminName: 'Amal Rekshin A',
      }),
      getOverview: vi.fn().mockResolvedValue({ totalFirmsCovered: 1, totalUsersCovered: 1 }),
      getHistory: vi.fn().mockResolvedValue([]),
      listPlans: vi.fn().mockResolvedValue(samplePlans),
    };
    api.super = {
      billing: { plans: { list: vi.fn().mockResolvedValue(samplePlans) } },
      admins: {
        list: vi.fn().mockResolvedValue({
          content: [
            {
              id: 'org-1',
              orgId: 'org-1',
              orgName: 'Amal Rekshin A',
              orgCode: 'ORG-SA-1',
              status: 'PENDING',
            },
          ],
        }),
      },
      account: {
        subscription: {
          get: vi.fn().mockResolvedValue({
            planName: 'Starter Business',
            isExpired: true,
            billingCycle: 'MONTHLY',
          }),
        },
      },
    };
    api.paymentGateway = {
      platform: {
        status: vi.fn().mockResolvedValue({ available: true, environment: 'TEST', status: 'ACTIVE' }),
        history: vi.fn().mockResolvedValue({ content: [] }),
        coupons: vi.fn().mockResolvedValue(sampleCoupons),
        quote: vi.fn().mockImplementation(async ({ planId, cycle, couponCode }) => {
          const plan = samplePlans.find((p) => p.id === planId) || samplePlans[0];
          const base = cycle === 'YEARLY' ? plan.priceYearly : plan.priceMonthly;
          if (couponCode === 'DIWALI50') {
            const discount = Math.round((base * 50) / 100 * 100) / 100;
            return {
              planId: plan.id,
              planName: plan.name,
              cycle,
              baseAmount: base,
              discountAmount: discount,
              finalAmount: Math.round((base - discount) * 100) / 100,
              couponCode: 'DIWALI50',
              discountType: 'PERCENT',
              discountValue: 50,
              zeroAmount: false,
            };
          }
          if (couponCode === 'FREE100') {
            return {
              planId: plan.id,
              planName: plan.name,
              cycle,
              baseAmount: base,
              discountAmount: base,
              finalAmount: 0,
              couponCode: 'FREE100',
              discountType: 'PERCENT',
              discountValue: 100,
              zeroAmount: true,
            };
          }
          throw new Error('INVALID_COUPON: Coupon not found');
        }),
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

  it('Choose Subscription Plan & Upgrade modal displays available coupons, reduces Payable Amount on apply, updates on plan switch, and sends couponCode to buyPlan', async () => {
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

    // Open Organization Subscriptions tab -> Extend Validity -> Choose Subscription Plan & Upgrade modal
    const orgTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Organization Subscriptions')
    );
    await act(async () => {
      orgTab.click();
    });
    await flushPromises();

    const extendBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === 'Extend Validity'
    );
    await act(async () => {
      extendBtn.click();
    });
    await flushPromises();

    expect(container.textContent).toContain('Choose Subscription Plan & Upgrade');
    expect(container.textContent).toContain('Promotional / Discount Coupon');
    expect(container.textContent).toContain('DIWALI50');
    expect(container.textContent).toContain('50% OFF');

    // Click available coupon chip DIWALI50
    const diwaliChip = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('DIWALI50')
    );
    await act(async () => {
      diwaliChip.click();
    });
    await flushPromises();

    expect(api.paymentGateway.platform.quote).toHaveBeenCalledWith({
      planId: 'plan-starter',
      cycle: 'MONTHLY',
      couponCode: 'DIWALI50',
    });
    expect(container.textContent).toContain('Coupon DIWALI50 applied');
    expect(container.textContent).toContain('249.5');

    // Switch plan to Professional Enterprise (₹1,499) -> automatically re-quotes to ₹749.5
    const proCard = Array.from(container.querySelectorAll('div')).find(
      (d) => d.textContent.includes('Professional Enterprise') && d.className.includes('cursor-pointer')
    );
    await act(async () => {
      proCard.click();
    });
    await flushPromises();

    expect(api.paymentGateway.platform.quote).toHaveBeenCalledWith({
      planId: 'plan-pro',
      cycle: 'MONTHLY',
      couponCode: 'DIWALI50',
    });
    expect(container.textContent).toContain('749.5');

    // Submit Upgrade with Razorpay -> buyPlan receives couponCode: 'DIWALI50'
    const upgradeBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.type === 'submit' && b.textContent.includes('Upgrade with Razorpay')
    );
    await act(async () => {
      upgradeBtn.click();
    });
    await flushPromises();

    expect(buyPlan).toHaveBeenCalledWith(
      expect.objectContaining({
        planId: 'plan-pro',
        cycle: 'MONTHLY',
        couponCode: 'DIWALI50',
      })
    );
  });

  it('100% coupon reduces payable to ₹0 and invalid coupon displays inline error', async () => {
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

    // Open Upgrade / Purchase Plan modal from Available Plans tab
    const purchaseBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Upgrade / Purchase Plan')
    );
    await act(async () => {
      purchaseBtn.click();
    });
    await flushPromises();

    const input = container.querySelector('input[aria-label="Coupon code"]');
    const applyBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.type === 'button' && b.textContent.trim() === 'Apply'
    );

    // Invalid coupon -> inline error
    await act(async () => {
      setInputValue(input, 'BADCODE');
    });
    await act(async () => {
      applyBtn.click();
    });
    await flushPromises();
    expect(container.textContent).toContain('Coupon not found');

    // Apply FREE100 -> reduces Total Due to ₹0 and updates CTA
    await act(async () => {
      setInputValue(input, 'FREE100');
    });
    await act(async () => {
      applyBtn.click();
    });
    await flushPromises();

    expect(container.textContent).toContain('Activate with Coupon (₹0)');
  });

  it('PlatformSubscriptionBillingView shows discount and reduced price on plan cards after coupon apply', async () => {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlatformSubscriptionBillingView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await flushPromises();

    const diwaliChip = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('DIWALI50')
    );
    await act(async () => {
      diwaliChip.click();
    });
    await flushPromises();

    expect(container.textContent).toMatch(/₹\s*249\.50/);
    expect(container.textContent).toMatch(/₹\s*749\.50/);
  });
});
