import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerSuperAdminActivityView from '../components/views/owner/OwnerSuperAdminActivityView';
import api from '../services/api';

describe('OwnerSuperAdminActivityView - Real Live Logs and Seed Data Removal', () => {
  let queryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    vi.restoreAllMocks();
  });

  it('renders live logs indicator, refresh button, "All Super Admins" option, clean IPs, and NO seed demo buttons', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      items: [
        {
          id: 'sa-uuid-1',
          name: 'Rekx Technologies',
          email: 'amalrekshin@gmail.com',
          status: 'ACTIVE',
        },
      ],
    });

    vi.spyOn(api.owner.superAdmins, 'activity').mockResolvedValue({
      superAdminId: 'sa-uuid-1',
      name: 'Rekx Technologies',
      email: 'amalrekshin@gmail.com',
      status: 'ACTIVE',
      lastLoginAt: '2026-11-17T11:51:00Z',
      adminsCreated: 1,
      adminsCurrentlyOwned: 1,
      deniedCount: 0,
      deniedRequests: [],
      actions: {
        content: [
          {
            id: 'log-1',
            createdAt: '2026-11-17T11:51:00Z',
            action: 'USER_LOGIN_SUCCESS',
            result: 'SUCCESS',
            targetType: 'USER',
            targetId: '130fb9a2-9799-4023-b123',
            ip: '0:0:0:0:0:0:0:1',
            reason: 'Successful login',
          },
          {
            id: 'log-2',
            createdAt: '2026-11-16T06:54:00Z',
            action: 'ADMIN_CREATED_USER',
            result: 'SUCCESS',
            targetType: 'USER',
            targetId: 'user-uuid-99',
            ip: '::1',
            reason: 'Created User rekshinuser@gmail.com',
          },
        ],
        totalElements: 2,
        totalPages: 1,
        page: 0,
        size: 20,
      },
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <OwnerSuperAdminActivityView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    // 1. Live logs indicator and refresh button are present
    expect(container.textContent).toContain('Live Logs');
    expect(container.textContent).toContain('Refresh');

    // 2. NO Seed Demo buttons exist anywhere
    expect(container.textContent).not.toContain('Seed Demo Activity');
    expect(container.textContent).not.toContain('Seed Demo Activity for this Admin');
    expect(container.textContent).not.toContain('You can seed sample activity logs');

    // 3. Combined option exists in select
    const select = container.querySelector('select');
    expect(select).not.toBeNull();
    const options = Array.from(select.querySelectorAll('option')).map((o) => o.textContent);
    expect(options.some((opt) => opt.includes('All Super Admins (Combined Live Trail)'))).toBe(true);

    // 4. IP addresses formatted cleanly (no raw 0:0:0:0:0:0:0:1 or ::1)
    expect(container.textContent).toContain('127.0.0.1 (Local)');
    expect(container.textContent).not.toContain('0:0:0:0:0:0:0:1');

    // 5. Friendly email displayed in target column
    expect(container.textContent).toContain('rekshinuser@gmail.com');

    // 6. Action badges present
    expect(container.textContent).toContain('USER_LOGIN_SUCCESS');
    expect(container.textContent).toContain('ADMIN_CREATED_USER');

    root.unmount();
    container.remove();
  });

  it('displays clean real-time empty state with no seed advice when no logs are present', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      items: [
        {
          id: 'sa-uuid-empty',
          name: 'Empty Super Admin',
          email: 'empty@taxzilla.in',
          status: 'ACTIVE',
        },
      ],
    });

    vi.spyOn(api.owner.superAdmins, 'activity').mockResolvedValue({
      superAdminId: 'sa-uuid-empty',
      name: 'Empty Super Admin',
      email: 'empty@taxzilla.in',
      status: 'ACTIVE',
      lastLoginAt: null,
      adminsCreated: 0,
      adminsCurrentlyOwned: 0,
      deniedCount: 0,
      deniedRequests: [],
      actions: {
        content: [],
        totalElements: 0,
        totalPages: 0,
        page: 0,
        size: 20,
      },
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <OwnerSuperAdminActivityView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    expect(container.textContent).toContain('No activity logs found for the selected criteria.');
    expect(container.textContent).toContain('Live administrative events will appear here in real time.');
    expect(container.textContent).not.toContain('Seed Demo Activity');

    root.unmount();
    container.remove();
  });

  it('loads data immediately on initial mount with ALL selected by default without any user action required', async () => {
    const _listSpy = vi.spyOn(api.owner.superAdmins, 'list').mockImplementation(async () => {
      // Simulate slight network delay
      await new Promise((r) => setTimeout(r, 20));
      return {
        items: [
          {
            id: 'sa-uuid-1',
            name: 'Rekx Technologies',
            email: 'amalrekshin@gmail.com',
            status: 'ACTIVE',
          },
        ],
      };
    });

    const activitySpy = vi.spyOn(api.owner.superAdmins, 'activity').mockResolvedValue({
      superAdminId: 'ALL',
      name: 'All Super Admins',
      email: 'platform-wide',
      status: 'ACTIVE',
      lastLoginAt: null,
      adminsCreated: 36,
      adminsCurrentlyOwned: 36,
      deniedCount: 0,
      deniedRequests: [],
      actions: {
        content: [
          {
            id: 'log-initial-1',
            createdAt: '2026-11-23T10:00:00Z',
            action: 'USER_LOGIN_SUCCESS',
            result: 'SUCCESS',
            targetType: 'USER',
            targetId: 'sa-uuid-1',
            ip: '127.0.0.1',
            reason: 'Successful login',
          },
        ],
        totalElements: 1,
        totalPages: 1,
        page: 0,
        size: 20,
      },
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/super-admin-activity']}>
          <QueryClientProvider client={queryClient}>
            <OwnerSuperAdminActivityView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // Verify activity query was executed immediately with 'ALL' on mount
    expect(activitySpy).toHaveBeenCalledWith('ALL', expect.anything());

    // Verify select value is 'ALL' and does NOT select "Loading Super Admins..."
    const select = container.querySelector('select');
    expect(select.value).toBe('ALL');
    expect(select.options[select.selectedIndex].textContent).toContain('All Super Admins (Combined Live Trail)');

    // Verify stat cards and activity table are rendered with data without requiring user interaction
    expect(container.textContent).toContain('36');
    expect(container.textContent).toContain('Multi-Account Live Trail');
    expect(container.textContent).toContain('USER_LOGIN_SUCCESS');

    root.unmount();
    container.remove();
  });

  it('respects URL query param ?superAdminId to pre-select and fetch specific super admin on mount', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      items: [
        {
          id: 'sa-uuid-targeted',
          name: 'Targeted Admin',
          email: 'target@taxzilla.in',
          status: 'ACTIVE',
        },
      ],
    });

    const activitySpy = vi.spyOn(api.owner.superAdmins, 'activity').mockResolvedValue({
      superAdminId: 'sa-uuid-targeted',
      name: 'Targeted Admin',
      email: 'target@taxzilla.in',
      status: 'ACTIVE',
      lastLoginAt: '2026-11-20T12:00:00Z',
      adminsCreated: 5,
      adminsCurrentlyOwned: 4,
      deniedCount: 0,
      deniedRequests: [],
      actions: {
        content: [],
        totalElements: 0,
        totalPages: 0,
        page: 0,
        size: 20,
      },
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/super-admin-activity?superAdminId=sa-uuid-targeted']}>
          <QueryClientProvider client={queryClient}>
            <OwnerSuperAdminActivityView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(activitySpy).toHaveBeenCalledWith('sa-uuid-targeted', expect.anything());
    const select = container.querySelector('select');
    expect(select.value).toBe('sa-uuid-targeted');

    root.unmount();
    container.remove();
  });
});
