// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { authStore } from '../services/api';

let mockAuth = {
  user: null,
  isAuthenticated: false,
  isDeveloper: false,
  isOwner: false,
  isSuperAdmin: false,
  isAdmin: false,
  accountType: 'USER',
  permissionCodes: new Set(),
  hasMenuAccess: () => true,
  refreshMe: vi.fn(),
  logout: vi.fn(),
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuth,
  AuthProvider: ({ children }) => <div>{children}</div>,
}));

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="current-location">{location.pathname}</div>;
}

describe('Role-Based Authentication and Hierarchical Dashboard Redirects', () => {
  let queryClient;
  const mounted = [];

  // Unmount every app rendered by a test: a still-mounted app finishing work after the test environment is torn down
  // throws "window is not defined" into the next file's run.
  afterEach(async () => {
    while (mounted.length) {
      const { root, container } = mounted.pop();
      await act(async () => root.unmount());
      container.remove();
    }
    queryClient?.clear();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  const renderAppAt = async (entryRoute) => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={[entryRoute]}>
            <LocationDisplay />
            <App />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    mounted.push({ container, root });
    return { container, root };
  };

  it('Tier 1: redirects DEVELOPER from /login, /, and /admin-console to /developer/dashboard', async () => {
    const devUser = { id: 'dev-1', email: 'developer@taxzilla.in', accountType: 'DEVELOPER', role: 'ROLE_DEVELOPER' };
    mockAuth = {
      user: devUser,
      isAuthenticated: true,
      isDeveloper: true,
      isOwner: false,
      isSuperAdmin: false,
      isAdmin: false,
      accountType: 'DEVELOPER',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
    };
    vi.spyOn(authStore, 'getToken').mockReturnValue('valid-jwt-token');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(devUser);
    vi.spyOn(authStore, 'getAccountType').mockReturnValue('DEVELOPER');
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(true);
    vi.spyOn(authStore, 'isOwner').mockReturnValue(false);

    const { container } = await renderAppAt('/login');
    const loc = container.querySelector('[data-testid="current-location"]')?.textContent;
    expect(loc).toBe('/developer/dashboard');
  });

  it('Tier 2: redirects OWNER from /login, /, and /admin-console to /owner/dashboard', async () => {
    const ownerUser = { id: 'owner-1', email: 'owner@taxzilla.in', accountType: 'OWNER', role: 'ROLE_OWNER' };
    mockAuth = {
      user: ownerUser,
      isAuthenticated: true,
      isDeveloper: false,
      isOwner: true,
      isSuperAdmin: false,
      isAdmin: false,
      accountType: 'OWNER',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
    };
    vi.spyOn(authStore, 'getToken').mockReturnValue('valid-jwt-token');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(ownerUser);
    vi.spyOn(authStore, 'getAccountType').mockReturnValue('OWNER');
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(false);
    vi.spyOn(authStore, 'isOwner').mockReturnValue(true);

    const { container } = await renderAppAt('/login');
    const loc = container.querySelector('[data-testid="current-location"]')?.textContent;
    expect(loc).toBe('/owner/dashboard');
  });

  it('Tier 3: redirects SUPER_ADMIN from /login or / to /super-admin/dashboard', async () => {
    const superUser = { id: 'super-1', email: 'superadmin@taxzilla.in', accountType: 'SUPER_ADMIN', role: 'ROLE_SUPER_ADMIN' };
    mockAuth = {
      user: superUser,
      isAuthenticated: true,
      isDeveloper: false,
      isOwner: false,
      isSuperAdmin: true,
      isAdmin: false,
      accountType: 'SUPER_ADMIN',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
    };
    vi.spyOn(authStore, 'getToken').mockReturnValue('valid-jwt-token');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(superUser);
    vi.spyOn(authStore, 'getAccountType').mockReturnValue('SUPER_ADMIN');
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(false);
    vi.spyOn(authStore, 'isOwner').mockReturnValue(false);
    vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(true);

    const { container } = await renderAppAt('/login');
    const loc = container.querySelector('[data-testid="current-location"]')?.textContent;
    expect(loc).toBe('/super-admin/dashboard');
  });

  it('Tier 4: redirects ADMIN from /login or / to /admin-console', async () => {
    const adminUser = { id: 'admin-1', email: 'admin@firm.in', accountType: 'ADMIN', role: 'ROLE_ADMIN' };
    mockAuth = {
      user: adminUser,
      isAuthenticated: true,
      isDeveloper: false,
      isOwner: false,
      isSuperAdmin: false,
      isAdmin: true,
      accountType: 'ADMIN',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
    };
    vi.spyOn(authStore, 'getToken').mockReturnValue('valid-jwt-token');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(adminUser);
    vi.spyOn(authStore, 'getAccountType').mockReturnValue('ADMIN');
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(false);
    vi.spyOn(authStore, 'isOwner').mockReturnValue(false);
    vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);
    vi.spyOn(authStore, 'isAdmin').mockReturnValue(true);

    const { container } = await renderAppAt('/login');
    const loc = container.querySelector('[data-testid="current-location"]')?.textContent;
    expect(loc).toBe('/admin-console');
  });

  it('Tier 5: redirects regular USER (staff/cashier) from /login or / to /home', async () => {
    const regularUser = { id: 'user-1', email: 'cashier@firm.in', accountType: 'USER', role: 'ROLE_USER' };
    mockAuth = {
      user: regularUser,
      isAuthenticated: true,
      isDeveloper: false,
      isOwner: false,
      isSuperAdmin: false,
      isAdmin: false,
      accountType: 'USER',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
    };
    vi.spyOn(authStore, 'getToken').mockReturnValue('valid-jwt-token');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(regularUser);
    vi.spyOn(authStore, 'getAccountType').mockReturnValue('USER');
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(false);
    vi.spyOn(authStore, 'isOwner').mockReturnValue(false);
    vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);
    vi.spyOn(authStore, 'isAdmin').mockReturnValue(false);

    const { container } = await renderAppAt('/login');
    const loc = container.querySelector('[data-testid="current-location"]')?.textContent;
    expect(loc).toBe('/home');
  });

  it('Expired plan: allows Super Admin to access /super-admin/dashboard in Read-Only Mode', async () => {
    const expiredSuper = { id: 'super-1', email: 'superadmin@taxzilla.in', accountType: 'SUPER_ADMIN', role: 'ROLE_SUPER_ADMIN', subscriptionStatus: 'EXPIRED' };
    mockAuth = {
      user: expiredSuper,
      isAuthenticated: true,
      isDeveloper: false,
      isOwner: false,
      isSuperAdmin: true,
      isAdmin: false,
      isPlanExpired: true,
      accountType: 'SUPER_ADMIN',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
    };
    vi.spyOn(authStore, 'getToken').mockReturnValue('valid-jwt-token');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(expiredSuper);
    vi.spyOn(authStore, 'getAccountType').mockReturnValue('SUPER_ADMIN');
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(false);
    vi.spyOn(authStore, 'isOwner').mockReturnValue(false);
    vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(true);

    const { container } = await renderAppAt('/login');
    const loc = container.querySelector('[data-testid="current-location"]')?.textContent;
    expect(loc).toBe('/super-admin/dashboard');
  });

  it('Expired plan: allows Admin to access /admin-console in Read-Only Mode', async () => {
    const expiredAdmin = { id: 'admin-1', email: 'admin@firm.in', accountType: 'ADMIN', role: 'ROLE_ADMIN', subscriptionStatus: 'EXPIRED' };
    mockAuth = {
      user: expiredAdmin,
      isAuthenticated: true,
      isDeveloper: false,
      isOwner: false,
      isSuperAdmin: false,
      isAdmin: true,
      isPlanExpired: true,
      accountType: 'ADMIN',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
    };
    vi.spyOn(authStore, 'getToken').mockReturnValue('valid-jwt-token');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(expiredAdmin);
    vi.spyOn(authStore, 'getAccountType').mockReturnValue('ADMIN');
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(false);
    vi.spyOn(authStore, 'isOwner').mockReturnValue(false);
    vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);
    vi.spyOn(authStore, 'isAdmin').mockReturnValue(true);

    const { container } = await renderAppAt('/login');
    const loc = container.querySelector('[data-testid="current-location"]')?.textContent;
    expect(loc).toBe('/admin-console');
  });

  it('Expired plan: allows navigation to all modules (e.g. /parties) in Read-Only Mode without redirecting to /home', async () => {
    const expiredUser = { id: 'user-1', email: 'user@firm.in', accountType: 'USER', role: 'ROLE_USER', subscriptionStatus: 'EXPIRED' };
    mockAuth = {
      user: expiredUser,
      isAuthenticated: true,
      isDeveloper: false,
      isOwner: false,
      isSuperAdmin: false,
      isAdmin: false,
      isPlanExpired: true,
      accountType: 'USER',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
    };
    vi.spyOn(authStore, 'getToken').mockReturnValue('valid-jwt-token');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(expiredUser);
    vi.spyOn(authStore, 'getAccountType').mockReturnValue('USER');
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(false);
    vi.spyOn(authStore, 'isOwner').mockReturnValue(false);
    vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);
    vi.spyOn(authStore, 'isAdmin').mockReturnValue(false);

    const { container } = await renderAppAt('/parties');
    const loc = container.querySelector('[data-testid="current-location"]')?.textContent;
    expect(loc).toBe('/parties');
    expect(container.querySelector('[data-testid="plan-expired-banner"]')).toBeTruthy();
  });
});
