// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerAdminOwnershipView from '../components/views/owner/OwnerAdminOwnershipView';
import OwnerAuditTrailView from '../components/views/owner/OwnerAuditTrailView';
import OwnerDeveloperActivityView from '../components/views/owner/OwnerDeveloperActivityView';
import OwnerNotificationsView from '../components/views/owner/OwnerNotificationsView';
import OwnerSuperAdminActivityView from '../components/views/owner/OwnerSuperAdminActivityView';
import SuperAdminLayout from '../components/views/superadmin/SuperAdminLayout';
import api, { authStore } from '../services/api';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'sa-empty', accountType: 'SUPER_ADMIN', permissionCodes: [] },
    isAuthenticated: true,
    isSuperAdmin: true,
    isPlatformRole: true,
    isOwner: false,
    permissionCodes: new Set(),
  }),
}));

describe('Phase 9: Super Admin Re-Scope & Owner Oversight', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Owner Audit Trail, Developer Activity + Notifications, Admin Ownership, and Super Admin Activity', async () => {
    const auditPayload = {
      content: [
        {
          id: 'a-1',
          actorEmail: 'dev@taxzilla.in',
          actorLevel: 1,
          actorRole: 'DEVELOPER',
          action: 'DEV_VIEW_AS_STARTED',
          reason: 'Ticket #42',
          result: 'SUCCESS',
          createdAt: '2026-11-12T09:00:00Z',
        },
      ],
    };
    if (api.audit?.list) vi.spyOn(api.audit, 'list').mockResolvedValue(auditPayload);
    vi.spyOn(api.owner.oversight, 'audit').mockResolvedValue(auditPayload);
    const devActivityPayload = [
      {
        id: 'da-1',
        actorEmail: 'dev@taxzilla.in',
        action: 'DATABASE_RESTORE_EXECUTED',
        reason: 'Recovery drill',
        ip: '10.0.0.5',
        createdAt: '2026-11-12T08:00:00Z',
      },
    ];
    if (api.owner?.developerActivity) vi.spyOn(api.owner, 'developerActivity').mockResolvedValue(devActivityPayload);
    vi.spyOn(api.owner.oversight, 'developerActivity').mockResolvedValue(devActivityPayload);
    vi.spyOn(api.owner.oversight, 'notifications').mockResolvedValue([
      {
        id: 'n-1',
        title: 'Developer View-As Started for admin@org.in',
        message: 'Reason: Ticket #42',
        readAt: null,
      },
    ]);
    vi.spyOn(api.owner.oversight, 'adminOwnership').mockResolvedValue([
      {
        adminId: 'adm-1',
        name: 'Acme Admin',
        email: 'admin@acme.in',
        currentSuperAdminName: 'Priya SA',
        backfilledInPhase1: true,
        status: 'ACTIVE',
      },
    ]);
    vi.spyOn(api.owner.oversight, 'superAdminActivity').mockResolvedValue([
      {
        superAdminId: 'sa-1',
        name: 'Priya SA',
        email: 'priya@taxzilla.in',
        adminsCreated: 4,
        actionsCount: 12,
        deniedCount: 1,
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
            <OwnerAuditTrailView />
            <OwnerDeveloperActivityView />
            <OwnerNotificationsView />
            <OwnerAdminOwnershipView />
            <OwnerSuperAdminActivityView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.textContent).toContain('Global Audit Trail (Including Developer)');
    expect(container.textContent).toContain('DEV_VIEW_AS_STARTED');
    expect(container.textContent).toMatch(/(Owner Security Notifications|Owner Notification Centre)/);
    expect(container.textContent).toContain('DATABASE_RESTORE_EXECUTED');
    expect(container.textContent).toMatch(/(Backfilled · Review|Backfilled \(Phase 1\)|Phase 1 Backfilled)/);
    expect(container.textContent).toMatch(/(Super Admin Activity & Denied Actions|Super Admin Activity & Audit Trail)/);

    act(() => root.unmount());
    container.remove();
  });

  it('shows No Access Assigned screen when Super Admin has no permission templates', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('fake-token');
    vi.spyOn(authStore, 'isOwner').mockReturnValue(false);
    vi.spyOn(authStore, 'getUser').mockReturnValue({ accountType: 'SUPER_ADMIN', permissionCodes: [] });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <SuperAdminLayout />
        </MemoryRouter>
      );
    });

    expect(container.querySelector('[data-testid="no-access-assigned"]')?.textContent).toContain('No Access Assigned');
    expect(container.textContent).toContain('contact the Owner');

    act(() => root.unmount());
    container.remove();
  });

  it('removes moved pages from Super Admin sidebar & routes and adds Owner oversight routes', () => {
    const sidebarPath = path.resolve(process.cwd(), 'src/components/Sidebar.jsx');
    const appPath = path.resolve(process.cwd(), 'src/App.jsx');
    const sidebarContent = fs.readFileSync(sidebarPath, 'utf8');
    const appContent = fs.readFileSync(appPath, 'utf8');

    expect(sidebarContent).toContain('My Users');
    expect(sidebarContent).not.toContain('sa-system');
    expect(sidebarContent).not.toContain('sa-menu-control');
    expect(sidebarContent).not.toContain('sa-settings');

    expect(appContent).not.toContain('<Route path="system" element={<SystemMonitoringView />} />');
    expect(appContent).not.toContain('<Route path="settings" element={<PlatformSettingsView />} />');
    expect(appContent).toContain('<Route path="audit" element={<RequirePermission code="audit.view_developer"><OwnerAuditTrailView /></RequirePermission>} />');
    expect(appContent).toContain('<Route path="developer-activity" element={<RequirePermission code="audit.view_developer"><OwnerDeveloperActivityView /></RequirePermission>} />');
    expect(appContent).toContain('<Route path="admin-ownership" element={<RequirePermission code="org.view"><OwnerAdminOwnershipView /></RequirePermission>} />');
    expect(appContent).toContain('<Route path="super-admin-activity" element={<RequirePermission code="audit.view"><OwnerSuperAdminActivityView /></RequirePermission>} />');
  });
});

