// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminDetailView from '../components/views/superadmin/AdminDetailView';
import AdminListView from '../components/views/superadmin/AdminListView';
import GlobalUsersView from '../components/views/superadmin/GlobalUsersView';
import api from '../services/api';

describe('Admin and User List Automatic Page Updates', () => {
  let queryClient;
  let container;
  let root;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root.unmount();
      });
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
  });

  const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 50));

  it('AdminDetailView reloads users and updates count when refreshKey changes', async () => {
    const orgId = 'org-123';
    let usersList = [
      { id: 'u1', name: 'User 1', email: 'user1@acme.com', accountType: 'ADMIN' },
      { id: 'u2', name: 'User 2', email: 'user2@acme.com', accountType: 'USER' },
    ];

    vi.spyOn(api.super.admins, 'get').mockResolvedValue({
      id: orgId,
      orgId,
      name: 'Acme Space',
      orgName: 'Acme Space',
      orgCode: 'ORG-ACME',
      maxUsers: 50,
      maxFirms: 10,
      totalUsers: usersList.length,
      firms: [],
      menuAccess: [],
    });

    vi.spyOn(api.super.admins, 'getUsers').mockImplementation(async () => ({
      content: usersList,
      totalElements: usersList.length,
    }));

    vi.spyOn(api.super.menuTemplates, 'list').mockResolvedValue([]);
    vi.spyOn(api.super.billing.subscriptions, 'get').mockResolvedValue(null);
    vi.spyOn(api.super.billing.payments, 'getOrgPayments').mockResolvedValue([]);

    // Initial render with refreshKey = 0
    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <AdminDetailView orgId={orgId} isMasterDetail={true} hideBack={true} refreshKey={0} />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    expect(container.textContent).toContain('Acme Space');

    // Simulate adding a 3rd user in DB
    usersList = [
      ...usersList,
      { id: 'u3', name: 'New User 3', email: 'user3@acme.com', accountType: 'USER' },
    ];

    // Re-render with refreshKey = 1
    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <AdminDetailView orgId={orgId} isMasterDetail={true} hideBack={true} refreshKey={1} />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    // Verify getUsers was invoked and users are refreshed
    expect(api.super.admins.getUsers).toHaveBeenCalledTimes(2);
  });

  it('AdminDetailView automatically reloads on taxzilla:users-updated custom event', async () => {
    const orgId = 'org-456';
    let usersList = [
      { id: 'u1', name: 'User 1', email: 'user1@test.com', accountType: 'ADMIN' },
    ];

    vi.spyOn(api.super.admins, 'get').mockResolvedValue({
      id: orgId,
      orgId,
      name: 'Test Space',
      orgName: 'Test Space',
      orgCode: 'ORG-TEST',
      maxUsers: 50,
      totalUsers: 1,
      firms: [],
      menuAccess: [],
    });

    const getUsersSpy = vi.spyOn(api.super.admins, 'getUsers').mockImplementation(async () => ({
      content: usersList,
      totalElements: usersList.length,
    }));

    vi.spyOn(api.super.menuTemplates, 'list').mockResolvedValue([]);
    vi.spyOn(api.super.billing.subscriptions, 'get').mockResolvedValue(null);
    vi.spyOn(api.super.billing.payments, 'getOrgPayments').mockResolvedValue([]);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <AdminDetailView orgId={orgId} isMasterDetail={true} hideBack={true} />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    expect(getUsersSpy).toHaveBeenCalledTimes(1);

    // Now dispatch window event
    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla:users-updated', { detail: { orgId } }));
      await flushPromises();
    });

    expect(getUsersSpy).toHaveBeenCalledTimes(2);
  });

  it('GlobalUsersView automatically reloads on taxzilla:users-updated custom event', async () => {
    let globalUsers = [
      { id: 'u1', name: 'Admin One', email: 'admin1@tax.in', accountType: 'ADMIN', status: 'ACTIVE' },
    ];

    const listSpy = vi.spyOn(api.super.users, 'list').mockImplementation(async () => ({
      content: globalUsers,
      totalElements: globalUsers.length,
      totalPages: 1,
    }));

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <GlobalUsersView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    expect(listSpy).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('admin1@tax.in');

    // Simulate new user created in backend
    globalUsers = [
      ...globalUsers,
      { id: 'u2', name: 'User Two', email: 'user2@tax.in', accountType: 'USER', status: 'ACTIVE' },
    ];

    // Dispatch custom event
    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla:users-updated'));
      await flushPromises();
    });

    expect(listSpy).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain('user2@tax.in');
  });
});
