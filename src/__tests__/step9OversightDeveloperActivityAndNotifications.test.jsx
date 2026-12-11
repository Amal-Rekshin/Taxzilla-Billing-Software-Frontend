// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerAuditTrailView from '../components/views/owner/OwnerAuditTrailView';
import OwnerDeveloperActivityView from '../components/views/owner/OwnerDeveloperActivityView';
import OwnerNotificationBell from '../components/views/owner/OwnerNotificationBell';
import OwnerNotificationsView from '../components/views/owner/OwnerNotificationsView';
import * as AuthContextModule from '../context/AuthContext';
import api from '../services/api';

describe('Step 9: Oversight, Developer Activity, Notifications', () => {
  let queryClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'owner-1', email: 'owner@taxzilla.in', name: 'Platform Owner' },
      isOwner: true,
      isAuthenticated: true,
      level: 2,
    });
  });

  const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 50));

  const sampleAuditEntries = [
    {
      id: 'audit-1',
      actorId: 'dev-1',
      actorEmail: 'developer@taxzilla.in',
      actorRole: 'DEVELOPER',
      actorLevel: 1,
      action: 'DEV_VIEW_AS_STARTED',
      reason: 'Investigating customer ticket #402',
      result: 'SUCCESS',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'audit-2',
      actorId: 'sa-1',
      actorEmail: 'superadmin@taxzilla.in',
      actorRole: 'SUPER_ADMIN',
      actorLevel: 3,
      action: 'ADMIN_CREATED',
      reason: 'Onboarding new enterprise',
      result: 'SUCCESS',
      createdAt: new Date().toISOString(),
    },
  ];

  const sampleDeveloperActivities = [
    {
      id: 'dev-act-1',
      action: 'VIEW_AS_STARTED',
      eventType: 'VIEW_AS_STARTED',
      developer: 'lead.dev@taxzilla.in',
      developerEmail: 'lead.dev@taxzilla.in',
      target: 'Admin admin@enterprise.in',
      reason: 'Urgent debugging of GST calculation bug',
      result: 'SUCCESS',
      highlight: true,
      time: new Date().toISOString(),
    },
    {
      id: 'dev-act-2',
      action: 'DATABASE_RESTORE_EXECUTED',
      eventType: 'DATABASE_RESTORE_EXECUTED',
      developer: 'lead.dev@taxzilla.in',
      developerEmail: 'lead.dev@taxzilla.in',
      target: 'Backup backup_2026.dump',
      reason: 'Disaster recovery rehearsal',
      result: 'SUCCESS',
      highlight: true,
      time: new Date().toISOString(),
    },
    {
      id: 'dev-act-3',
      action: 'FEATURE_FLAG_UPDATED',
      eventType: 'FEATURE_FLAG_UPDATED',
      developer: 'lead.dev@taxzilla.in',
      developerEmail: 'lead.dev@taxzilla.in',
      target: 'Flag enable_einvoice_v2',
      reason: 'Rolling out to 10% beta users',
      result: 'SUCCESS',
      highlight: false,
      time: new Date().toISOString(),
    },
  ];

  const sampleNotifications = [
    {
      id: 'notif-1',
      type: 'VIEW_AS_STARTED',
      title: 'Developer View-as session started',
      body: 'Developer dev@taxzilla.in started a View-as session for admin@corp.com',
      link: '/owner/developer-activity',
      createdAt: new Date().toISOString(),
      read: false,
    },
    {
      id: 'notif-2',
      type: 'REFUND_ISSUED',
      title: 'Refund issued',
      body: 'Refund of ₹1500.00 issued for invoice INV-1002. Reason: Overcharge',
      link: '/owner/billing',
      createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
      read: true,
    },
  ];

  it('1. Owner Audit Trail renders level filter and export CSV button', async () => {
    vi.spyOn(api.audit, 'list').mockResolvedValue({
      content: sampleAuditEntries,
      page: 0,
      size: 25,
      totalElements: 2,
      totalPages: 1,
      last: true,
    });
    vi.spyOn(api.audit, 'exportUrl').mockReturnValue('/api/audit/export');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerAuditTrailView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(flushPromises);

    // Header check
    expect(container.textContent).toContain('Global Audit Trail');

    // Level filter chips check (e.g. L1 Developer, L2 Owner, etc.)
    expect(container.textContent).toContain('L1 Developer');
    expect(container.textContent).toContain('L2 Owner');

    // Export CSV button check
    const _exportBtn = container.querySelector('button[title*="Export"], button');
    expect(container.textContent).toContain('Export CSV');

    // Audit entries check
    expect(container.textContent).toContain('DEV_VIEW_AS_STARTED');
    expect(container.textContent).toContain('Investigating customer ticket #402');

    root.unmount();
    container.remove();
  });

  it('2. Owner Developer Activity renders timeline and highlights View-as & restores', async () => {
    vi.spyOn(api.owner.oversight, 'developerActivity').mockResolvedValue(sampleDeveloperActivities);
    vi.spyOn(api.owner, 'developerActivity').mockResolvedValue(sampleDeveloperActivities);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerDeveloperActivityView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(flushPromises);

    // Heading
    expect(container.textContent).toContain('Developer Activity Timeline');

    // Actions present
    expect(container.textContent).toContain('VIEW_AS_STARTED');
    expect(container.textContent).toContain('DATABASE_RESTORE_EXECUTED');
    expect(container.textContent).toContain('FEATURE_FLAG_UPDATED');

    // Highlight labels
    expect(container.textContent).toContain('View-As');
    expect(container.textContent).toContain('Restore');

    // Table rows check
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    const rows = container.querySelectorAll('tbody tr');
    expect(rows.length).toBe(3);

    // Highlighted row has amber styling or border
    expect(rows[0].className).toContain('amber');
    expect(rows[1].className).toContain('amber');

    // Clicking any row/field opens the full log detail modal
    await act(async () => {
      rows[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(flushPromises);

    expect(container.textContent).toContain('Developer Audit Log Details');
    expect(container.textContent).toContain('Urgent debugging of GST calculation bug');
    expect(container.textContent).toContain('lead.dev@taxzilla.in');

    // Close modal via close button
    const closeBtn = container.querySelector('button[title*="Close"]');
    expect(closeBtn).not.toBeNull();
    await act(async () => {
      closeBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(flushPromises);
    expect(container.textContent).not.toContain('Developer Audit Log Details');

    root.unmount();
    container.remove();
  });

  it('3. Owner Notification Bell displays unread badge and dropdown with top notifications', async () => {
    vi.spyOn(api.owner.notifications, 'unreadCount').mockResolvedValue({ unreadCount: 3 });
    vi.spyOn(api.owner.notifications, 'list').mockResolvedValue({
      content: sampleNotifications,
      totalElements: 2,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerNotificationBell />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(flushPromises);

    // Unread count badge check
    const badge = container.querySelector('[data-testid="notification-badge"]');
    expect(badge).not.toBeNull();
    expect(badge.textContent).toBe('3');

    // Click the bell button to open dropdown
    const bellBtn = container.querySelector('button[aria-label="Notifications"]');
    await act(async () => {
      bellBtn.click();
    });
    await act(flushPromises);

    // Dropdown content check
    expect(container.textContent).toContain('Owner Notifications');
    expect(container.textContent).toContain('Developer View-as session started');
    expect(container.textContent).toContain('Refund issued');
    expect(container.textContent).toContain('View all notifications');

    root.unmount();
    container.remove();
  });

  it('4. Owner Notifications View renders full list, unread filter, and mark-all-as-read', async () => {
    vi.spyOn(api.owner.notifications, 'list').mockResolvedValue({
      content: sampleNotifications,
      totalElements: 2,
      totalPages: 1,
    });
    const markAllReadSpy = vi.spyOn(api.owner.notifications, 'markAllRead').mockResolvedValue({ markedRead: 2 });
    const markReadSpy = vi.spyOn(api.owner.notifications, 'markRead').mockResolvedValue({ id: 'notif-1', read: true });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerNotificationsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(flushPromises);

    // Title and actions
    expect(container.textContent).toContain('Owner Notification Centre');
    expect(container.textContent).toContain('All Notifications');
    expect(container.textContent).toContain('Unread Only');
    expect(container.textContent).toContain('Mark all as read');

    // Notifications content
    expect(container.textContent).toContain('Developer View-as session started');
    expect(container.textContent).toContain('Refund of ₹1500.00 issued');

    // Click Mark all as read
    const markAllBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Mark all as read')
    );
    expect(markAllBtn).not.toBeUndefined();

    await act(async () => {
      markAllBtn.click();
    });
    await act(flushPromises);

    expect(markAllReadSpy).toHaveBeenCalled();

    // Click individual mark read on unread notification
    const singleMarkReadBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Mark read')
    );
    expect(singleMarkReadBtn).not.toBeUndefined();

    await act(async () => {
      singleMarkReadBtn.click();
    });
    await act(flushPromises);

    expect(markReadSpy).toHaveBeenCalledWith('notif-1');

    root.unmount();
    container.remove();
  });
});

