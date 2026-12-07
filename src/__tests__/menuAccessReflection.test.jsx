// @vitest-environment jsdom
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PageAuthorityGuard } from '../App';
import { authStore } from '../services/api';

describe('Super Admin to Admin Menu & Feature Access Reflection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. authStore.canAccessPage strictly respects disabled menuKeys for Admins', () => {
    // Admin user where Super Admin has disabled 'plans'
    authStore.setUser({
      id: 'admin-1',
      accountType: 'ADMIN',
      role: 'ROLE_ADMIN',
      email: 'guna@gmail.com',
      menuKeys: ['home', 'parties', 'sale', 'settings'],
    });

    expect(authStore.isAdmin()).toBe(true);
    expect(authStore.canAccessPage('sale')).toBe(true);
    // 'plans' was disabled by Super Admin in Menu & Feature Switches
    expect(authStore.canAccessPage('plans')).toBe(false);
  });

  it('2. authStore.canAccessPage allows Super Admin universal bypass', () => {
    authStore.setUser({
      id: 'super-1',
      accountType: 'SUPER_ADMIN',
      role: 'ROLE_SUPER_ADMIN',
      email: 'superadmin@taxzilla.in',
      menuKeys: [],
    });

    expect(authStore.isSuperAdmin()).toBe(true);
    expect(authStore.canAccessPage('plans')).toBe(true);
    expect(authStore.canAccessPage('anything')).toBe(true);
  });

  it('3. PageAuthorityGuard displays Access Restricted when module is disabled for admin', () => {
    authStore.setUser({
      id: 'admin-1',
      accountType: 'ADMIN',
      role: 'ROLE_ADMIN',
      email: 'guna@gmail.com',
      menuKeys: ['home'],
    });

    const html = renderToString(
      <MemoryRouter initialEntries={['/plans']}>
        <PageAuthorityGuard pageId="plans" pageTitle="Plans & Billing">
          <div data-testid="protected-content">Secret Plans Content</div>
        </PageAuthorityGuard>
      </MemoryRouter>
    );

    expect(html).toContain('Access Restricted');
    expect(html).toContain('Your account does not have authority to access the');
    expect(html).not.toContain('Secret Plans Content');
  });
});
