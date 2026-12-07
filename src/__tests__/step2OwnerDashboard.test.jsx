// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerDashboardView from '../components/views/owner/OwnerDashboardView';
import api, { authStore } from '../services/api';

describe('Step 2: Owner Dashboard', () => {
  let queryClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    // The dashboard is Owner/Developer only; an unknown account is treated as USER and blocked.
    vi.spyOn(authStore, 'isOwner').mockReturnValue(true);
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  });

  it('renders all stat cards with explicit status words next to every colour', async () => {
    vi.spyOn(api.owner, 'dashboard').mockResolvedValue({
      adminCounts: {
        active: 14,
        suspended: 2,
        expired: 1,
      },
      superAdminCount: 3,
      adminsPerSuperAdmin: [
        { superAdminId: 'sa-1', name: 'Super Admin Alpha', email: 'alpha@taxzilla.in', adminCount: 8 },
        { superAdminId: 'sa-2', name: 'Super Admin Beta', email: 'beta@taxzilla.in', adminCount: 6 },
      ],
      revenue30d: 125000,
      expiringSoonCount: 2,
      expiringSoonList: [
        {
          orgId: 'org-1',
          orgName: 'Acme Traders',
          adminName: 'Rajesh Sharma',
          plan: 'Premium ERP',
          validUntil: '2026-11-20',
          daysRemaining: 7,
        },
      ],
      attention: [
        {
          type: 'ADMINS_WITHOUT_ACTIVE_SUPER_ADMIN',
          title: 'Admins with no active Super Admin',
          count: 1,
          link: '/owner/reassign-admins',
        },
        {
          type: 'SUPER_ADMINS_WITHOUT_TEMPLATES',
          title: 'Super Admins with no permission template assigned',
          count: 0,
          link: '/owner/templates',
        },
      ],
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <OwnerDashboardView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Verify main title
    expect(container.textContent).toContain('Owner Business Dashboard');

    // Verify stat cards and status words
    expect(container.textContent).toContain('Active Admins');
    expect(container.textContent).toContain('14');
    expect(container.textContent).toContain('Status: Active');

    expect(container.textContent).toContain('Suspended Admins');
    expect(container.textContent).toContain('2');
    expect(container.textContent).toContain('Status: Suspended');

    expect(container.textContent).toContain('Expired Admins');
    expect(container.textContent).toContain('1');
    expect(container.textContent).toContain('Status: Expired');

    expect(container.textContent).toContain('Super Admins');
    expect(container.textContent).toContain('3');
    expect(container.textContent).toContain('Role: Super Admin');

    expect(container.textContent).toContain('30-Day Platform Revenue');
    expect(container.textContent).toContain('1,25,000');
    expect(container.textContent).toContain('Period: Last 30 Days');

    expect(container.textContent).toContain('Expiring Soon (30 Days)');
    expect(container.textContent).toContain('Status: Renewal Due');

    // Verify Admins per Super Admin table
    expect(container.textContent).toContain('Super Admin Alpha');
    expect(container.textContent).toContain('alpha@taxzilla.in');
    expect(container.textContent).toContain('8 Admins');

    // Verify Expiring Soon table
    expect(container.textContent).toContain('Rajesh Sharma');
    expect(container.textContent).toContain('Acme Traders');
    expect(container.textContent).toContain('Premium ERP');
    expect(container.textContent).toContain('Status: 7d left');

    act(() => root.unmount());
    container.remove();
  });

  it('hides attention rows with count zero and displays active ones with links', async () => {
    vi.spyOn(api.owner, 'dashboard').mockResolvedValue({
      adminCounts: { active: 5, suspended: 0, expired: 0 },
      superAdminCount: 1,
      adminsPerSuperAdmin: [],
      revenue30d: 50000,
      expiringSoonCount: 0,
      expiringSoonList: [],
      attention: [
        {
          type: 'ADMINS_WITHOUT_ACTIVE_SUPER_ADMIN',
          title: 'Admins with no active Super Admin',
          count: 3,
          link: '/owner/reassign-admins',
        },
        {
          type: 'SUPER_ADMINS_WITHOUT_TEMPLATES',
          title: 'Super Admins with no permission template assigned',
          count: 0, // MUST BE HIDDEN
          link: '/owner/templates',
        },
        {
          type: 'SUPPORT_TICKETS_OVERDUE',
          title: 'Support tickets open for more than 48 hours',
          count: 2,
          link: '/owner/support',
        },
        {
          type: 'FAILED_PAYMENTS_7D',
          title: 'Failed payments in the last 7 days',
          count: 0, // MUST BE HIDDEN
          link: '/owner/payments',
        },
      ],
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <OwnerDashboardView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Count > 0 rows must be present
    expect(container.textContent).toContain('Admins with no active Super Admin');
    expect(container.textContent).toContain('3 flagged');
    expect(container.textContent).toContain('Support tickets open for more than 48 hours');
    expect(container.textContent).toContain('2 flagged');

    // Count === 0 rows MUST be hidden
    expect(container.textContent).not.toContain('Super Admins with no permission template assigned');
    expect(container.textContent).not.toContain('Failed payments in the last 7 days');

    // Links to resolution pages
    const resolveLinks = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(resolveLinks).toContain('/owner/reassign-admins');
    expect(resolveLinks).toContain('/owner/support');
    expect(resolveLinks).not.toContain('/owner/templates');
    expect(resolveLinks).not.toContain('/owner/payments');

    // Empty state for expiring subscriptions is shown
    expect(container.textContent).toContain('No subscriptions expiring within the next 30 days');

    act(() => root.unmount());
    container.remove();
  });

  it('renders all-clear state when all attention counts are zero', async () => {
    vi.spyOn(api.owner, 'dashboard').mockResolvedValue({
      adminCounts: { active: 10, suspended: 0, expired: 0 },
      superAdminCount: 2,
      adminsPerSuperAdmin: [],
      revenue30d: 90000,
      expiringSoonCount: 0,
      expiringSoonList: [],
      attention: [
        { type: 'ADMINS_WITHOUT_ACTIVE_SUPER_ADMIN', count: 0, link: '/owner/reassign-admins' },
        { type: 'SUPER_ADMINS_WITHOUT_TEMPLATES', count: 0, link: '/owner/templates' },
        { type: 'SUPPORT_TICKETS_OVERDUE', count: 0, link: '/owner/support' },
        { type: 'FAILED_PAYMENTS_7D', count: 0, link: '/owner/payments' },
      ],
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <OwnerDashboardView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(container.textContent).toContain('All Clear — No Items Require Action');
    expect(container.textContent).toContain('Status: Operational');

    act(() => root.unmount());
    container.remove();
  });

  it('renders error state when dashboard query fails', async () => {
    vi.spyOn(api.owner, 'dashboard').mockRejectedValue(new Error('Internal server error loading KPIs'));

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <OwnerDashboardView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(container.textContent).toContain('Failed to load Owner Dashboard');
    expect(container.textContent).toContain('Internal server error loading KPIs');
    expect(container.querySelector('button')).not.toBeNull();
    expect(container.querySelector('button').textContent).toContain('Retry');

    act(() => root.unmount());
    container.remove();
  });

  it('supports setting page limit and paginating Admins per Super Admin table', async () => {
    const mockAdmins = Array.from({ length: 25 }, (_, i) => ({
      superAdminId: `sa-${i + 1}`,
      name: `Super Admin ${i + 1}`,
      email: `sa${i + 1}@taxzilla.in`,
      adminCount: i * 2,
    }));

    vi.spyOn(api.owner, 'dashboard').mockResolvedValue({
      adminCounts: { active: 10, suspended: 0, expired: 0 },
      superAdminCount: 25,
      adminsPerSuperAdmin: mockAdmins,
      revenue30d: 50000,
      expiringSoonCount: 0,
      expiringSoonList: [],
      attention: [],
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <OwnerDashboardView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Page limit select should exist with 10 / page as default
    const limitSelect = container.querySelector('select[aria-label="Set page limit for Admins per Super Admin"]');
    expect(limitSelect).not.toBeNull();
    expect(limitSelect.value).toBe('10');

    // Page 1 should show Super Admin 1 and Super Admin 10, but not Super Admin 11
    expect(container.textContent).toContain('Super Admin 1');
    expect(container.textContent).toContain('Super Admin 10');
    expect(container.textContent).not.toContain('Super Admin 11');
    expect(container.textContent).toContain('Showing 1–10 of 25');
    expect(container.textContent).toContain('Page 1 of 3');

    // Change page limit to 5 / page
    await act(async () => {
      limitSelect.value = '5';
      limitSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(container.textContent).toContain('Super Admin 1');
    expect(container.textContent).toContain('Super Admin 5');
    expect(container.textContent).not.toContain('Super Admin 6');
    expect(container.textContent).toContain('Showing 1–5 of 25');
    expect(container.textContent).toContain('Page 1 of 5');

    // Click next page button
    const nextBtn = container.querySelector('button[title="Next page"]');
    expect(nextBtn).not.toBeNull();
    await act(async () => {
      nextBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('Super Admin 6');
    expect(container.textContent).toContain('Showing 6–10 of 25');
    expect(container.textContent).toContain('Page 2 of 5');

    act(() => root.unmount());
    container.remove();
  });
});
