// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerCouponsView from '../components/views/owner/OwnerCouponsView';
import OwnerPlansView from '../components/views/owner/OwnerPlansView';
import PlansSubscriptionsView from '../components/views/superadmin/PlansSubscriptionsView';
import api from '../services/api';
import { buyPlan } from '../services/platformSubscriptionService';

// Razorpay Checkout + server verification (platformSubscriptionService) is tested separately; the plan changes only
// after a verified payment, never through the old /api/subscriptions/purchase.
vi.mock('../services/platformSubscriptionService', () => ({
  PAYMENT_NOT_COMPLETED: 'Payment was not completed. Your subscription has not been changed.',
  buyPlan: vi.fn().mockResolvedValue({ status: 'SUCCESS', validUntil: '2027-01-01' }),
}));

describe('Step 6: Plans, Pricing and Coupons', () => {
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

  const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 30));

  const samplePlans = [
    {
      id: 'plan-1',
      code: 'standard',
      name: 'Standard Business',
      description: 'Standard plan for growing firms',
      priceMonthly: 999,
      priceYearly: 9999,
      trialDays: 14,
      maxFirms: 3,
      maxUsers: 5,
      supportLevel: 'STANDARD',
      currentVersionNumber: 2,
      active: true,
      menuKeys: ['sale.invoices', 'inventory.items'],
    },
    {
      id: 'plan-2',
      code: 'enterprise',
      name: 'Enterprise Plus',
      description: 'For large enterprises',
      priceMonthly: 2999,
      priceYearly: 29999,
      trialDays: 30,
      maxFirms: 10,
      maxUsers: 25,
      supportLevel: 'VIP_24_7',
      currentVersionNumber: 1,
      active: true,
      menuKeys: ['sale.invoices', 'inventory.items', 'banking.accounts'],
    },
  ];

  const sampleVersions = [
    {
      id: 'pv-1',
      planId: 'plan-1',
      versionNumber: 1,
      priceMonthly: 799,
      priceYearly: 7999,
      effectiveFrom: '2026-01-01T00:00:00Z',
      effectiveTo: '2026-06-01T00:00:00Z',
      changeReason: 'Initial Launch',
    },
    {
      id: 'pv-2',
      planId: 'plan-1',
      versionNumber: 2,
      priceMonthly: 999,
      priceYearly: 9999,
      effectiveFrom: '2026-06-01T00:00:00Z',
      effectiveTo: null,
      changeReason: 'GST feature expansion',
    },
  ];

  const sampleCoupons = [
    {
      id: 'cp-1',
      code: 'SUMMER50',
      type: 'PERCENT',
      value: 50,
      maxRedemptions: 100,
      redemptionCount: 25,
      usedCount: 25,
      perAdminLimit: 1,
      validFrom: '2026-06-01T00:00:00Z',
      validTo: '2026-12-31T23:59:59Z',
      planIds: [],
      active: true,
    },
    {
      id: 'cp-2',
      code: 'FLAT500',
      type: 'FLAT',
      value: 500,
      maxRedemptions: 50,
      redemptionCount: 0,
      usedCount: 0,
      perAdminLimit: 2,
      validFrom: '2026-06-01T00:00:00Z',
      validTo: '2026-12-31T23:59:59Z',
      planIds: ['plan-1'],
      active: false,
    },
  ];

  const sampleRedemptions = [
    {
      id: 'red-1',
      couponId: 'cp-1',
      couponCode: 'SUMMER50',
      adminId: 'admin-1',
      adminName: 'Acme Corp',
      appliedByName: 'Super Admin Alpha',
      appliedByRole: 'SUPER_ADMIN',
      planId: 'plan-1',
      planName: 'Standard Business',
      discountAmount: 499.5,
      appliedAt: '2026-07-01T10:00:00Z',
    },
  ];

  const sampleAdmins = [
    {
      id: 'org-1',
      orgId: 'org-1',
      organizationId: 'org-1',
      orgName: 'Acme Traders',
      businessName: 'Acme Traders',
      adminName: 'Alice Admin',
      adminEmail: 'alice@acmetraders.in',
      planCode: 'standard',
      status: 'ACTIVE',
    },
  ];

  it('OwnerPlansView renders plans, allows viewing version history and prompts step-up for price updates', async () => {
    vi.spyOn(api.owner.plans, 'list').mockResolvedValue(samplePlans);
    vi.spyOn(api.owner.plans, 'versions').mockResolvedValue(sampleVersions);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerPlansView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await flushPromises();

    expect(container.textContent).toContain('Standard Business');
    expect(container.textContent).toContain('Enterprise Plus');
    expect(container.textContent).toContain('₹999');

    // Click "Price History" for Standard Business
    const historyBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Price History')
    );
    expect(historyBtn).toBeDefined();

    await act(async () => {
      historyBtn.click();
    });
    await flushPromises();

    expect(api.owner.plans.versions).toHaveBeenCalledWith('plan-1');
    expect(container.textContent).toContain('Standard Business');
    expect(container.textContent).toContain('₹799');
    expect(container.textContent).toContain('₹7999');

    // Close version history modal
    const closeBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.trim() === 'Close'
    );
    await act(async () => {
      closeBtn.click();
    });
    await flushPromises();

    // Click "Edit Plan"
    const editBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Edit Plan')
    );
    expect(editBtn).toBeDefined();
    await act(async () => {
      editBtn.click();
    });
    await flushPromises();

    expect(container.textContent).toContain('Edit Plan: Standard Business');

    // Change monthly price to 1299
    const priceInput = container.querySelector('input[name="priceMonthly"]') ||
      Array.from(container.querySelectorAll('input[type="number"]'))[0];
    expect(priceInput).toBeDefined();

    await act(async () => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      nativeSetter.call(priceInput, '1299');
      priceInput.dispatchEvent(new Event('input', { bubbles: true }));
      priceInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flushPromises();

    // Submit form -> triggers Step-Up confirmation dialog
    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Save Changes')
    );
    await act(async () => {
      saveBtn.click();
    });
    await flushPromises();

    // Step-up confirmation modal should appear
    expect(container.textContent).toContain('Confirm Price Change & Step-Up');
    expect(container.textContent).toContain('Owner Password for Step-Up Verification');
    expect(container.textContent).toContain('₹999');
    expect(container.textContent).toContain('₹1299');

    root.unmount();
    container.remove();
  });

  it('OwnerCouponsView renders coupons, handles pause/resume, and locks code when redemptions exist', async () => {
    vi.spyOn(api.owner.coupons, 'list').mockResolvedValue(sampleCoupons);
    vi.spyOn(api.owner.coupons, 'redemptions').mockResolvedValue(sampleRedemptions);
    vi.spyOn(api.owner.coupons, 'pause').mockResolvedValue({ ...sampleCoupons[0], active: false });
    vi.spyOn(api.owner.plans, 'list').mockResolvedValue(samplePlans);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerCouponsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await flushPromises();

    expect(container.textContent).toContain('SUMMER50');
    expect(container.textContent).toContain('FLAT500');
    expect(container.textContent).toContain('25 / 100');

    // Pause coupon SUMMER50
    const pauseBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.getAttribute('title') === 'Pause Coupon' || b.textContent.trim() === 'Pause'
    );
    expect(pauseBtn).toBeDefined();
    await act(async () => {
      pauseBtn.click();
    });
    await flushPromises();
    expect(api.owner.coupons.pause).toHaveBeenCalledWith('cp-1');

    // Click "Edit" on SUMMER50 (has redemptions = 25)
    const editBtns = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.getAttribute('title') === 'Edit Coupon'
    );
    expect(editBtns.length).toBeGreaterThan(0);
    await act(async () => {
      editBtns[0].click();
    });
    await flushPromises();

    expect(container.textContent).toContain('Code cannot be changed after the first redemption');
    const codeInput = container.querySelector('input[value="SUMMER50"]');
    expect(codeInput).toBeDefined();
    expect(codeInput.disabled).toBe(true);

    // Switch to Redemptions tab
    const redemptionsTabBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Redemptions Log')
    );
    expect(redemptionsTabBtn).toBeDefined();
    await act(async () => {
      redemptionsTabBtn.click();
    });
    await flushPromises();

    expect(api.owner.coupons.redemptions).toHaveBeenCalled();
    expect(container.textContent).toContain('Acme Corp');
    expect(container.textContent).toContain('Super Admin Alpha');
    expect(container.textContent).toContain('₹499.5');

    root.unmount();
    container.remove();
  });

  it('SuperAdmin PlansSubscriptionsView hides plan creation/editing, removes individual assign button, and renders Upgrade / Purchase Plan with auto-inheritance modal', async () => {
    vi.spyOn(api.super.billing.plans, 'list').mockResolvedValue(samplePlans);
    vi.spyOn(api.super.admins, 'list').mockResolvedValue({ content: sampleAdmins });
    if (!api.subscriptions) {
      api.subscriptions = {};
    }
    const purchaseSpy = vi.spyOn(api.subscriptions, 'purchase').mockResolvedValue({ success: true });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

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

    // Verify Create Plan button is NOT present in Super Admin view
    expect(container.textContent).not.toContain('New Plan');
    expect(container.textContent).not.toContain('Create New Plan');

    // Verify plans are shown in read-only card mode
    expect(container.textContent).toContain('Standard Business');
    expect(container.textContent).toContain('Enterprise Plus');

    // Verify Edit / Archive buttons are NOT present on plan cards
    const editPlanBtns = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.textContent.trim() === 'Edit'
    );
    expect(editPlanBtns.length).toBe(0);

    // Verify "Assign to Admin" buttons are REMOVED from the plan cards
    expect(container.textContent).not.toContain('Assign to Admin');

    // Verify "Upgrade / Purchase Plan" buttons ARE present
    const purchaseBtns = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.textContent.includes('Upgrade / Purchase Plan')
    );
    expect(purchaseBtns.length).toBe(2);

    // Click "Upgrade / Purchase Plan" on the first plan
    await act(async () => {
      purchaseBtns[0].click();
    });
    await flushPromises();

    expect(container.textContent).toContain('Upgrade / Purchase Plan');
    expect(container.textContent).toContain('Subordinate Auto-Inheritance');
    expect(container.textContent).toContain('Select Billing Cycle');

    // Submit purchase
    const confirmPurchaseBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent.includes('Pay with Razorpay') || b.textContent.includes('Confirm & Purchase Plan')) && b.type === 'submit'
    );
    expect(confirmPurchaseBtn).toBeDefined();

    await act(async () => {
      confirmPurchaseBtn.click();
    });
    await flushPromises();

    expect(buyPlan).toHaveBeenCalledWith(expect.objectContaining({ planId: 'plan-1', cycle: 'MONTHLY' }));
    expect(purchaseSpy).not.toHaveBeenCalled();

    root.unmount();
    container.remove();
  });
});
