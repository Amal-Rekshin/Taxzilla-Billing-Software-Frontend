// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerAccountSecurityView from '../components/views/owner/OwnerAccountSecurityView';
import OwnerMenuCatalogView from '../components/views/owner/OwnerMenuCatalogView';
import OwnerSettingsView from '../components/views/owner/OwnerSettingsView';
import api from '../services/api';

const mockUser = {
  id: 'owner-uuid-1',
  name: 'Taxzilla Owner',
  email: 'owner@taxzilla.in',
  accountType: 'OWNER',
  role: 'ROLE_OWNER',
  tokenVersion: 1,
};

const mockAuthReturn = {
  user: mockUser,
  isAuthenticated: true,
  isOwner: true,
  isDeveloper: false,
  isSuperAdmin: false,
  logout: vi.fn(),
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthReturn,
}));

describe('Step 10: Menu Catalog, Platform Settings, My Account', () => {
  let queryClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0, refetchInterval: false },
      },
    });
  });

  it('renders Global Menu Catalog and lists tree items', async () => {
    vi.spyOn(api.owner.menuCatalog, 'list').mockResolvedValue([
      { key: 'accounting', label: 'Accounting', parentKey: null, sortOrder: 10, route: '/accounting' },
      { key: 'accounting.journal', label: 'Journal Entries', parentKey: 'accounting', sortOrder: 20, route: '/accounting/journal' },
    ]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <OwnerMenuCatalogView />
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    expect(container.textContent).toContain('Global Menu Catalog');
    expect(container.textContent).toContain('Accounting');
    expect(container.textContent).toContain('Total Catalog Nodes');

    act(() => {
      root.unmount();
      container.remove();
    });
  });

  it('renders Platform Settings with read-only Maintenance mode and masked secrets', async () => {
    vi.spyOn(api.owner.settings, 'get').mockResolvedValue({
      maintenance: { enabled: false, message: 'Standby' },
      email: {
        provider: 'AUTO',
        host: 'smtp.custom.test',
        port: 587,
        username: 'admin@taxzilla.in',
        password: { isSet: true },
        brevoApiKey: { isSet: true },
      },
      defaults: { maxFirms: 1, maxUsers: 5, validityDays: 365, setupLinkHours: 48 },
      legal: { termsUrl: '/terms', privacyUrl: '/privacy' },
    });
    vi.spyOn(api.owner.ipAllowlist, 'list').mockResolvedValue([]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <OwnerSettingsView />
        </QueryClientProvider>
      );
    });

    expect(container.textContent).toContain('Platform Settings & Delivery');
    expect(container.textContent).toContain('Controlled exclusively by the Developer');
    // The Email tab is the centralized email management view (the old SMTP form is retired).
    expect(container.textContent).toContain('Email Management & Routing Hub');

    act(() => {
      root.unmount();
      container.remove();
    });
  });

  it('renders My Account & Security with profile, strength meter, sessions, and last 10 logins', async () => {
    vi.spyOn(api.me, 'getProfile').mockResolvedValue({
      name: 'Owner Superuser',
      email: 'owner@taxzilla.in',
      phone: '+91 99999 88888',
      role: 'ROLE_OWNER',
      accountType: 'OWNER',
    });
    vi.spyOn(api.sessions, 'list').mockResolvedValue([
      { id: 's1', ip: '127.0.0.1', device: 'Mac Chrome', isCurrent: true, lastUsedAt: new Date().toISOString() },
    ]);
    vi.spyOn(api.me, 'getLoginHistory').mockResolvedValue([
      { id: 'l1', ip: '127.0.0.1', userAgent: 'Mac Chrome', success: true, createdAt: new Date().toISOString() },
      { id: 'l2', ip: '198.51.100.1', userAgent: 'Unknown Bot', success: false, failureReason: 'BAD_CREDENTIALS', createdAt: new Date().toISOString() },
    ]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerAccountSecurityView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    expect(container.textContent).toContain('My Account & Security');
    expect(container.textContent).toContain('Personal Profile');
    expect(container.textContent).toContain('Change Password');
    expect(container.textContent).toContain('Active Login Sessions');
    expect(container.textContent).toContain('Last 10 Sign-In Attempts');

    root.unmount();
    container.remove();
  });
});
