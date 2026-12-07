// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerAnalyticsView from '../components/views/owner/OwnerAnalyticsView';
import OwnerCouponsView from '../components/views/owner/OwnerCouponsView';
import CommunicationCenterView from '../components/views/superadmin/CommunicationCenterView';
import api, { authStore } from '../services/api';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u-1', accountType: 'SUPER_ADMIN', permissionCodes: [] },
    isAuthenticated: true,
    isSuperAdmin: true,
  }),
}));

describe('Phase 8: Owner Platform Business Pages & Scoped Super Admin Views', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders OwnerAnalyticsView (By Super Admin tab) and OwnerCouponsView', async () => {
    vi.spyOn(api.owner.analytics, 'bySuperAdmin').mockResolvedValue([
      {
        superAdminId: 'sa-1',
        name: 'Priya SA',
        email: 'priya@taxzilla.in',
        activeAdmins: 6,
        churnedAdmins: 1,
        newAdminsThisMonth: 2,
        mrr: 12000,
        arr: 144000,
      },
    ]);
    vi.spyOn(api.owner.coupons, 'list').mockResolvedValue([
      {
        id: 'c-1',
        code: 'SAVE20',
        discountType: 'PERCENT',
        discountValue: 20,
        usedCount: 3,
        maxUses: 100,
        active: true,
      },
    ]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <OwnerAnalyticsView />
            <OwnerCouponsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    const bySaBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('By Super Admin')
    );
    expect(bySaBtn).toBeTruthy();

    await act(async () => {
      bySaBtn.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.textContent).toContain('Priya SA');
    expect(container.textContent).toContain('1,44,000');
    expect(container.textContent).toMatch(/Platform Coupons|Coupons & Promotions/);
    expect(container.textContent).toContain('SAVE20');

    act(() => root.unmount());
    container.remove();
  });

  it('hides Create Announcement button when user lacks announcement.send permission', async () => {
    vi.spyOn(authStore, 'isOwner').mockReturnValue(false);
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(false);
    vi.spyOn(authStore, 'getUser').mockReturnValue({ accountType: 'SUPER_ADMIN', permissionCodes: ['org.view'] });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <CommunicationCenterView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(container.textContent).not.toContain('Create Announcement');

    act(() => root.unmount());
    container.remove();
  });

  it('registers Phase 8 Owner routes with RequirePermission in App.jsx', () => {
    const appPath = path.resolve(process.cwd(), 'src/App.jsx');
    const appContent = fs.readFileSync(appPath, 'utf8');
    expect(appContent).toMatch(/<Route path="plans" element={<RequirePermission code="plan\.view"><(PlansSubscriptionsView|OwnerPlansView) \/><\/RequirePermission>} \/>/);
    expect(appContent).toContain('<Route path="billing" element={<RequirePermission code="billing.view"><PlatformBillingView /></RequirePermission>} />');
    expect(appContent).toContain('<Route path="analytics" element={<RequirePermission code="analytics.view"><OwnerAnalyticsView /></RequirePermission>} />');
    expect(appContent).toMatch(/<Route path="settings" element={<RequirePermission code="settings\.platform\.edit"><(PlatformSettingsView|OwnerSettingsView) \/><\/RequirePermission>} \/>/);
    expect(appContent).toContain('<Route path="communications" element={<RequirePermission code="announcement.send"><CommunicationCenterView /></RequirePermission>} />');
    expect(appContent).toContain('<Route path="coupons" element={<RequirePermission code="plan.view"><OwnerCouponsView /></RequirePermission>} />');
  });
});
