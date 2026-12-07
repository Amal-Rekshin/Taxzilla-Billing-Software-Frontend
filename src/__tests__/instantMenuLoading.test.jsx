// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Sidebar from '../components/Sidebar';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { authStore } from '../services/api';

describe('Instant Menu Loading & Zero Latency Hydration', () => {
  const sampleUser = {
    id: 'user-uuid-1234',
    email: 'staff@taxzilla.in',
    name: 'Staff Member',
    role: 'ROLE_USER',
    accountType: 'USER',
    organizationId: 'org-uuid-5678',
    allowedPages: 'home,parties,items,sale,purchase,cashBank,accounting,reports,sync,utilities,settings,plans',
    menuKeys: [
      'home',
      'parties',
      'items',
      'sale',
      'purchase',
      'cashbank',
      'accounting',
      'reports',
      'settings',
      // The server lists every enabled submenu explicitly (an enabled parent does not imply its submenus)
      'parties.party-details',
      'items.item-details',
      'sale.sale-invoices',
      'purchase.purchase-bills',
      'cashBank.bank-accounts',
      'reports.report-sale',
    ],
    firms: [{ id: 'firm-uuid-9999', name: 'Taxzilla Firm' }],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    authStore.clear();
  });

  it('1. authStore preserves menuKeys, firms, and handles string allowedPages', () => {
    authStore.setUser(sampleUser);

    const user = authStore.getUser();
    expect(user).toBeDefined();
    expect(user.menuKeys).toContain('sale');
    expect(user.firms.length).toBe(1);

    // Tests string allowedPages parsing
    expect(authStore.canAccessPage('parties')).toBe(true);
    expect(authStore.canAccessPage('sale')).toBe(true);
    expect(authStore.canAccessPage('items')).toBe(true);
    expect(authStore.canAccessPage('accounting')).toBe(true);
    expect(authStore.canAccessPage('unauthorized-page')).toBe(false);
  });

  it('2. AuthContext initializes menuKeys synchronously on Frame 1 without delay', () => {
    // Simulate pre-login cached session in sessionStorage
    authStore.setUser(sampleUser);
    sessionStorage.setItem('taxzilla_menu_keys', JSON.stringify(sampleUser.menuKeys));

    let capturedAuth = null;
    function TestConsumer() {
      capturedAuth = useAuth();
      return <div data-testid="ready">{capturedAuth.menuKeys.size}</div>;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <AuthProvider>
          <TestConsumer />
        </AuthProvider>
      );
    });

    // Synchronous Frame 1 verification: menuKeys must NOT be empty
    expect(capturedAuth.menuKeys.size).toBeGreaterThan(0);
    expect(capturedAuth.hasMenuAccess('parties')).toBe(true);
    expect(capturedAuth.hasMenuAccess('items')).toBe(true);
    expect(capturedAuth.hasMenuAccess('sale')).toBe(true);
    expect(capturedAuth.hasMenuAccess('purchase')).toBe(true);
    expect(capturedAuth.hasMenuAccess('cashbank')).toBe(true);
    expect(capturedAuth.hasMenuAccess('reports')).toBe(true);

    act(() => root.unmount());
    container.remove();
  });

  it('3. AuthContext handleAuthSync immediately updates menuKeys and firms on custom event', () => {
    let capturedAuth = null;
    function TestConsumer() {
      capturedAuth = useAuth();
      return <div data-testid="menu-size">{capturedAuth.menuKeys.size}</div>;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <AuthProvider>
          <TestConsumer />
        </AuthProvider>
      );
    });

    // Dispatch auth sync event as LoginPage does after login
    act(() => {
      window.dispatchEvent(
        new CustomEvent('taxzilla_auth_changed', {
          detail: sampleUser,
        })
      );
    });

    // menuKeys and user should be synchronously updated immediately
    expect(capturedAuth.user?.email).toBe('staff@taxzilla.in');
    expect(capturedAuth.menuKeys.size).toBeGreaterThan(0);
    expect(capturedAuth.hasMenuAccess('sale')).toBe(true);
    expect(capturedAuth.hasMenuAccess('purchase')).toBe(true);

    act(() => root.unmount());
    container.remove();
  });

  it('4. Sidebar renders all core menu items immediately on login without 5-8 second delay', () => {
    authStore.setUser(sampleUser);
    sessionStorage.setItem('taxzilla_menu_keys', JSON.stringify(sampleUser.menuKeys));

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <MemoryRouter initialEntries={['/home']}>
          <AuthProvider>
            <Sidebar />
          </AuthProvider>
        </MemoryRouter>
      );
    });

    // Verify all primary navigation menu items are rendered immediately on initial paint
    const text = container.textContent;
    expect(text).toContain('Home');
    expect(text).toContain('Parties');
    expect(text).toContain('Items');
    expect(text).toContain('Sale');
    expect(text).toContain('Purchase');
    expect(text).toContain('Cash & Bank');
    expect(text).toContain('Reports');

    act(() => root.unmount());
    container.remove();
  });

  it('5. hasMenuAccess fallback handles comma-separated allowedPages for staff users', () => {
    // User with string allowedPages and empty menuKeys
    const staffUserWithStringPages = {
      id: 'staff-2',
      email: 'staff2@taxzilla.in',
      role: 'ROLE_USER',
      accountType: 'USER',
      allowedPages: 'home,parties,items,sale,purchase',
      menuKeys: [],
    };
    authStore.setUser(staffUserWithStringPages);

    let capturedAuth = null;
    function TestConsumer() {
      capturedAuth = useAuth();
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <AuthProvider>
          <TestConsumer />
        </AuthProvider>
      );
    });

    // Fallback must parse comma-separated string
    expect(capturedAuth.hasMenuAccess('home')).toBe(true);
    expect(capturedAuth.hasMenuAccess('parties')).toBe(true);
    expect(capturedAuth.hasMenuAccess('items')).toBe(true);
    expect(capturedAuth.hasMenuAccess('sale')).toBe(true);
    expect(capturedAuth.hasMenuAccess('purchase')).toBe(true);

    act(() => root.unmount());
    container.remove();
  });
});
