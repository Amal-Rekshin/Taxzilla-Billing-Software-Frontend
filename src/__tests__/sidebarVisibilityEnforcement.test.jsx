// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Sidebar from '../components/Sidebar';
import * as AuthContextModule from '../context/AuthContext';

vi.mock('../services/api', () => ({
  default: {},
  authStore: {
    getUser: vi.fn(),
    getToken: vi.fn(() => 'valid-jwt'),
    isSuperAdmin: vi.fn(),
    isAdmin: vi.fn(),
    canAccessPage: vi.fn(),
  },
}));

describe('Sidebar Visibility Enforcement for Customer Roles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderSidebar = async (authValue) => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue(authValue);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/home']}>
          <Sidebar />
        </MemoryRouter>
      );
    });

    return { container, root };
  };

  it('1. Super Admin sidebar respects configured menu visibility (no universal bypass)', async () => {
    // Super Admin user with 'reports' disabled in their effective menuKeys
    const accessibleKeys = new Set([
      'home',
      'parties',
      'parties.party-details',
      'items',
      'items.item-details',
      'sale',
      'sale.sale-invoices',
      // 'reports' is intentionally disabled
    ]);

    const { container, root } = await renderSidebar({
      user: { id: 'sa-1', email: 'superadmin@taxzilla.in', accountType: 'SUPER_ADMIN' },
      accountType: 'SUPER_ADMIN',
      isSuperAdmin: true,
      isAdmin: false,
      isUser: false,
      menuKeys: accessibleKeys,
      hasMenuAccess: (key) => accessibleKeys.has(key),
    });

    // Enabled items are rendered
    expect(container.textContent).toContain('Parties');
    expect(container.textContent).toContain('Sale');

    // 'Reports' is disabled and must NOT be rendered, proving Super Admin universal bypass is removed!
    expect(container.textContent).not.toContain('Reports');
    act(() => root.unmount());
  });

  it('2. Admin sidebar hides parent and submenus when parent is disabled', async () => {
    // Admin user where parent 'purchase' is disabled
    const accessibleKeys = new Set([
      'home',
      'parties',
      'parties.party-details',
      'sale',
      'sale.sale-invoices',
      'admin-console',
    ]);

    const { container, root } = await renderSidebar({
      user: { id: 'admin-1', email: 'admin@taxzilla.in', accountType: 'ADMIN' },
      accountType: 'ADMIN',
      isSuperAdmin: false,
      isAdmin: true,
      isUser: false,
      menuKeys: accessibleKeys,
      hasMenuAccess: (key) => accessibleKeys.has(key),
    });

    expect(container.textContent).toContain('Sale');
    expect(container.textContent).toContain('Admin Console');
    // 'Purchase & Expense' is disabled
    expect(container.textContent).not.toContain('Purchase & Expense');
    expect(container.textContent).not.toContain('Purchase Bills');
    act(() => root.unmount());
  });

  it('3. User sidebar renders only permitted customer items and hides Super Admin / Admin Console', async () => {
    // User with permitted items
    const accessibleKeys = new Set([
      'home',
      'parties',
      'parties.party-details',
      'issue-reports',
    ]);

    const { container, root } = await renderSidebar({
      user: { id: 'user-1', email: 'staff@taxzilla.in', accountType: 'USER' },
      accountType: 'USER',
      isSuperAdmin: false,
      isAdmin: false,
      isUser: true,
      menuKeys: accessibleKeys,
      hasMenuAccess: (key) => accessibleKeys.has(key),
    });

    expect(container.textContent).toContain('Parties');
    expect(container.textContent).toContain('Issue Reports');

    // Never renders internal governance or Admin Console for User
    expect(container.textContent).not.toContain('Admin Console');
    expect(container.textContent).not.toContain('Super Admin Config');
    act(() => root.unmount());
  });

  it('4. Fail-closed: when hasMenuAccess fails or returns false, restricted menus remain hidden', async () => {
    const { container, root } = await renderSidebar({
      user: { id: 'admin-1', email: 'admin@taxzilla.in', accountType: 'ADMIN' },
      accountType: 'ADMIN',
      isSuperAdmin: false,
      isAdmin: true,
      isUser: false,
      menuKeys: new Set(['home']),
      hasMenuAccess: (key) => key === 'home', // fail-closed for all other modules
    });

    expect(container.textContent).toContain('Home');
    expect(container.textContent).not.toContain('Sale');
    expect(container.textContent).not.toContain('Purchase');
    expect(container.textContent).not.toContain('Accounting');
    act(() => root.unmount());
  });
});
