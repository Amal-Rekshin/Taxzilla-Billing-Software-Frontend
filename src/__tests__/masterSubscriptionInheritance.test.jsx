import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BillingView from '../components/views/admin/BillingView';
import PlansView from '../components/views/PlansView';
import PlansSubscriptionsView from '../components/views/superadmin/PlansSubscriptionsView';
import * as AuthContextModule from '../context/AuthContext';
import api from '../services/api';

function flushPromises() {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

describe('Master Subscription Inheritance Architecture Tests', () => {
  let queryClient;
  let container;
  let root;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    vi.restoreAllMocks();
  });

  it('1. Super Admin views Master Subscription Hub with quotas and coverage', async () => {
    const mockMasterSub = {
      id: 'sub-123',
      superAdminEmail: 'super@taxzilla.in',
      planName: 'Enterprise Master License',
      planCode: 'ENTERPRISE',
      status: 'ACTIVE',
      billingCycle: 'YEARLY',
      currentPeriodEnd: '2027-12-31T23:59:59Z',
      daysRemaining: 365,
      isExpired: false,
      limits: { maxFirms: -1, maxUsers: -1 },
      usage: { currentFirms: 3, currentUsers: 12 },
    };

    const mockOverview = {
      superAdminId: 'sa-1',
      coveredFirmsCount: 3,
      coveredUsersCount: 12,
      activeFirmsCount: 3,
      coveredFirms: [
        { id: 'f-1', name: 'Alpha Exports', status: 'ACTIVE' },
        { id: 'f-2', name: 'Beta Traders', status: 'ACTIVE' },
      ],
    };

    vi.spyOn(api.subscriptions, 'getMaster').mockResolvedValue(mockMasterSub);
    vi.spyOn(api.subscriptions, 'getOverview').mockResolvedValue(mockOverview);
    vi.spyOn(api.subscriptions, 'getHistory').mockResolvedValue([]);
    vi.spyOn(api.subscriptions, 'listPlans').mockResolvedValue([
      { id: 'p-1', name: 'Enterprise Master', code: 'ENTERPRISE', priceMonthly: 500, priceYearly: 5000 },
    ]);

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

    expect(container.textContent).toContain('Plans & Subscriptions');
    expect(container.textContent).toContain('Master Subscription & Quotas');
    expect(container.textContent).toContain('Enterprise Master');

    // Click Master Subscription & Quotas tab
    const masterTabBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Master Subscription & Quotas')
    );
    expect(masterTabBtn).toBeTruthy();
    await act(async () => {
      masterTabBtn.click();
    });
    await flushPromises();

    expect(container.textContent).toContain('Covered Tenant Firms');
    expect(container.textContent).toContain('Alpha Exports');
    expect(container.textContent).toContain('Beta Traders');
    expect(container.textContent).toContain('Firms Covered');
  });

  it('2. Firm Admin sees Read-Only Inherited Subscription Hub with NO purchase or checkout options', async () => {
    // Mock user as Firm Admin
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        id: 'admin-1',
        email: 'firmadmin@taxzilla.in',
        accountType: 'ADMIN',
        role: 'ROLE_ADMIN',
      },
      organization: { id: 'org-1' },
    });

    const mockInherited = {
      inherited: true,
      superAdminId: 'sa-1',
      superAdminName: 'Super Admin Alpha',
      superAdminEmail: 'super@taxzilla.in',
      planName: 'Enterprise Master Plan',
      planCode: 'ENTERPRISE',
      status: 'ACTIVE',
      billingCycle: 'YEARLY',
      currentPeriodEnd: '2027-12-31T23:59:59Z',
      daysRemaining: 340,
      isExpired: false,
      limits: { maxFirms: 10, maxUsers: 25 },
    };

    vi.spyOn(api.subscriptions, 'getInherited').mockResolvedValue(mockInherited);
    vi.spyOn(api.billing, 'getInvoices').mockResolvedValue([]);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <BillingView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await flushPromises();

    // Verify Read-Only Inherited Header and content
    expect(container.textContent).toContain('Inherited Master Subscription');
    expect(container.textContent).toContain('Active (Inherited)');
    expect(container.textContent).toContain('Plan-Governed Quotas & Centralized Ownership');
    expect(container.textContent).toContain('Enterprise Master Plan');
    expect(container.textContent).toContain('Governed by Super Admin Alpha');

    // Verify NO purchase or checkout buttons exist for Firm Admin
    const buttons = Array.from(container.querySelectorAll('button'));
    const purchaseButtons = buttons.filter((b) =>
      /buy|upgrade|checkout|select plan|choose plan/i.test(b.textContent)
    );
    expect(purchaseButtons.length).toBe(0);
  });

  it('3. Normal User views Read-Only Organization Subscription card in PlansView', async () => {
    const mockInherited = {
      inherited: true,
      superAdminEmail: 'super@taxzilla.in',
      planName: 'Enterprise Master License',
      daysRemaining: 180,
      isExpired: false,
      currentPeriodEnd: '2027-06-30T00:00:00Z',
    };

    vi.spyOn(api.subscriptions, 'getInherited').mockResolvedValue(mockInherited);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <PlansView />
        </MemoryRouter>
      );
    });
    await flushPromises();

    expect(container.textContent).toContain('Organization Subscription');
    expect(container.textContent).toContain('Master Subscription Inheritance');
    expect(container.textContent).toContain('Enterprise Master License');
    expect(container.textContent).toContain('Managed Centrally');

    // Verify no "Buy Now" CTA buttons exist
    const buttons = Array.from(container.querySelectorAll('button'));
    const buyButtons = buttons.filter((b) => /buy now|checkout/i.test(b.textContent));
    expect(buyButtons.length).toBe(0);
  });
});
