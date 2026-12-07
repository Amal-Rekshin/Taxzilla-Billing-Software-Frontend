// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RoleHierarchyGovernanceView from '../components/views/superadmin/RoleHierarchyGovernanceView';
import api, { authStore } from '../services/api';

describe('RoleHierarchyGovernanceView & 5-Tier Auth Helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    authStore.clear(true);
  });

  it('renders caller rank, permission codes, accounts, and upward audit logs via TanStack Query', async () => {
    vi.spyOn(api.hierarchy, 'capabilities').mockResolvedValue({
      userId: 'u-owner',
      name: 'Platform Owner',
      email: 'owner@taxzilla.in',
      accountType: 'OWNER',
      rank: 2,
      directSubordinate: 'SUPER_ADMIN',
      permissionCodes: ['PORTAL_OWNER', 'ADMIN_REASSIGN', 'AUDIT_READ_DEVELOPER', 'VIEW_AS_START'],
      canUseViewAs: true,
      canReassignAdmins: true,
      readOnlyOrgView: false,
    });

    vi.spyOn(api.hierarchy.accounts, 'list').mockResolvedValue({
      content: [
        {
          id: 'u-sa1',
          name: 'Super Admin One',
          email: 'sa1@taxzilla.in',
          accountType: 'SUPER_ADMIN',
          rank: 3,
          status: 'ACTIVE',
          organizationName: null,
          createdByName: 'Platform Owner',
          canManage: true,
          canViewAs: false,
        },
        {
          id: 'u-admin1',
          name: 'Org Admin One',
          email: 'admin1@taxzilla.in',
          accountType: 'ADMIN',
          rank: 4,
          status: 'ACTIVE',
          organizationName: 'Acme Traders',
          createdByName: 'Super Admin One',
          canManage: true,
          canViewAs: true,
        },
      ],
      totalElements: 2,
      totalPages: 1,
    });

    vi.spyOn(api.hierarchy.auditLogs, 'list').mockResolvedValue({
      items: [
        {
          id: 'log-1',
          occurredAt: '2026-11-12T10:00:00Z',
          actorEmail: 'developer@taxzilla.in',
          actorType: 'DEVELOPER',
          action: 'HIERARCHY_ACCOUNT_CREATED',
          summary: 'Created OWNER account',
          ip: '127.0.0.1',
        },
      ],
      hasMore: false,
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <RoleHierarchyGovernanceView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    // Wait for TanStack Query async resolution
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    const text = container.textContent || '';
    expect(text).toContain('Owner Panel (Super Super Admin)');
    expect(text).toContain('Level 2 · OWNER');
    expect(text).toContain('ADMIN_REASSIGN');
    expect(text).toContain('Create SUPER_ADMIN');
    expect(text).toContain('Super Admin One');
    expect(text).toContain('Org Admin One');
    expect(text).toContain('Reassign');
    expect(text).toContain('View as');

    // Switch to Upward Audit Logs tab
    const auditTab = Array.from(container.querySelectorAll('[role="tab"]')).find((el) =>
      el.textContent.includes('Upward Audit Logs')
    );
    await act(async () => {
      auditTab.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(container.textContent).toContain('developer@taxzilla.in');
    expect(container.textContent).toContain('HIERARCHY_ACCOUNT_CREATED');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('identifies DEVELOPER and OWNER roles in authStore without breaking existing roles', () => {
    authStore.setUser({ email: 'developer@taxzilla.in', accountType: 'DEVELOPER', role: 'ROLE_DEVELOPER' });
    expect(authStore.getAccountType()).toBe('DEVELOPER');
    expect(authStore.isDeveloper()).toBe(true);
    expect(authStore.isOwner()).toBe(false);
    expect(authStore.isPlatformRole()).toBe(true);

    authStore.setUser({ email: 'owner@taxzilla.in', accountType: 'OWNER', role: 'ROLE_OWNER' });
    expect(authStore.getAccountType()).toBe('OWNER');
    expect(authStore.isOwner()).toBe(true);
    expect(authStore.isDeveloper()).toBe(false);
    expect(authStore.isPlatformRole()).toBe(true);
  });
});
