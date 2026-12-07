// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerAdminReassignmentView from '../components/views/owner/OwnerAdminReassignmentView';
import OwnerDashboardView from '../components/views/owner/OwnerDashboardView';
import OwnerPermissionMatrixView from '../components/views/owner/OwnerPermissionMatrixView';
import OwnerPermissionTemplatesView from '../components/views/owner/OwnerPermissionTemplatesView';
import OwnerSuperAdminsView from '../components/views/owner/OwnerSuperAdminsView';
import api, { authStore } from '../services/api';

describe('Phase 7: Owner Panel Shell, Super Admins & Permission Templates', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    // Owner panel views are Owner/Developer only; an unknown account is treated as USER and blocked.
    vi.spyOn(authStore, 'isOwner').mockReturnValue(true);
  });

  it('renders Owner Dashboard, Super Admins, Templates, Matrix (with disabled unheld cells), and Reassignment', async () => {
    vi.spyOn(api.owner, 'dashboard').mockResolvedValue({
      activeAdmins: 12,
      suspendedAdmins: 1,
      expiredAdmins: 2,
      superAdminCount: 3,
      revenue30d: 45000,
      expiringIn30Days: 4,
      adminsPerSuperAdmin: [{ superAdminId: 'sa-1', name: 'Priya SA', email: 'priya@taxzilla.in', adminCount: 5 }],
    });
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue([
      {
        id: 'sa-1',
        name: 'Priya SA',
        email: 'priya@taxzilla.in',
        adminCount: 5,
        status: 'ACTIVE',
        assignedTemplates: [{ id: 't-1', name: 'Support Admin' }],
      },
    ]);
    vi.spyOn(api.owner.templates, 'list').mockResolvedValue([
      {
        id: 't-1',
        name: 'Support Admin',
        description: 'Support operations',
        permissionCodes: ['org.view', 'support.manage'],
      },
    ]);
    vi.spyOn(api.owner.permissionMatrix, 'get').mockResolvedValue({
      allPermissions: [
        { code: 'org.view', description: 'View Orgs', ownerHolds: true },
        { code: 'killswitch.use', description: 'Kill switch', ownerHolds: false },
      ],
      templates: [
        { id: 't-1', name: 'Support Admin', permissionCodes: ['org.view'] },
      ],
    });
    vi.spyOn(api.owner.admins, 'list').mockResolvedValue([
      { id: 'adm-1', name: 'Acme Admin', email: 'acme@org.in', superAdminName: 'Priya SA', status: 'ACTIVE' },
    ]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <OwnerDashboardView />
            <OwnerSuperAdminsView />
            <OwnerPermissionTemplatesView />
            <OwnerPermissionMatrixView />
            <OwnerAdminReassignmentView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.textContent).toContain('Owner Business Dashboard');
    expect(container.textContent).toContain('45,000');
    expect(container.textContent).toContain('Priya SA');
    expect(container.textContent).toContain('Support Admin');
    expect(container.textContent).toContain('Permission Matrix');
    expect(container.textContent).toContain('Admin Reassignment');
    expect(container.textContent).toContain('Acme Admin');

    const disabledCheckbox = container.querySelector('input[aria-label="Support Admin - killswitch.use"]');
    const enabledCheckbox = container.querySelector('input[aria-label="Support Admin - org.view"]');
    expect(disabledCheckbox?.disabled).toBe(true);
    expect(enabledCheckbox?.disabled).toBe(false);

    act(() => root.unmount());
    container.remove();
  });

  it('registers /owner routes in App.jsx', () => {
    const appPath = path.resolve(process.cwd(), 'src/App.jsx');
    const appContent = fs.readFileSync(appPath, 'utf8');
    expect(appContent).toContain('<Route path="/owner" element={<OwnerLayout />}>');
    expect(appContent).toContain('<Route path="super-admins" element={<OwnerSuperAdminsView />} />');
    expect(appContent).toContain('<Route path="templates" element={<OwnerPermissionTemplatesView />} />');
    expect(appContent).toContain('<Route path="permission-matrix" element={<OwnerPermissionMatrixView />} />');
    expect(appContent).toContain('<Route path="reassign-admins" element={<OwnerAdminReassignmentView />} />');
  });
});

