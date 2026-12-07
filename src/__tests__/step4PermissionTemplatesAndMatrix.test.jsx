// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerPermissionMatrixView from '../components/views/owner/OwnerPermissionMatrixView';
import OwnerPermissionTemplatesView from '../components/views/owner/OwnerPermissionTemplatesView';
import OwnerSuperAdminsView from '../components/views/owner/OwnerSuperAdminsView';
import api from '../services/api';
import { permissionDrafts } from '../features/permissions/permissionDrafts';

describe('Step 4: Permission Templates and Matrix', () => {
  let queryClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    permissionDrafts.reset();
    sessionStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  });

  const changeInput = (input, val) => {
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    ).set;
    nativeSetter.call(input, val);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const sampleTemplates = [
    {
      id: 'tmpl-1',
      name: 'Finance Admin',
      description: 'Financial management: plans, billing, and analytics',
      permissionCodes: ['plan.view', 'billing.view', 'analytics.view'],
      permissionCount: 3,
      userCount: 2,
    },
    {
      id: 'tmpl-2',
      name: 'Support Admin',
      description: 'Customer support, tenant visibility, and broadcast announcements',
      permissionCodes: ['support.manage', 'org.view', 'announcement.send'],
      permissionCount: 3,
      userCount: 1,
    },
  ];

  const sampleMatrix = {
    allPermissions: [
      { code: 'org.view', description: 'View organizations', area: 'platform', ownerHolds: true },
      { code: 'owner.create', description: 'Create owners', area: 'platform', ownerHolds: false },
      { code: 'plan.view', description: 'View plans', area: 'billing', ownerHolds: true },
      { code: 'support.manage', description: 'Manage support', area: 'support', ownerHolds: true },
    ],
    templates: sampleTemplates,
    ownerPermissions: ['org.view', 'plan.view', 'support.manage'],
  };

  const sampleSuperAdmins = [
    {
      id: 'sa-uuid-1',
      name: 'Ravi Kumar',
      email: 'ravi.sa@taxzilla.in',
      phone: '9876543210',
      status: 'ACTIVE',
      adminCount: 4,
      lastActiveAt: '2026-11-12T10:00:00Z',
      assignedTemplates: [{ id: 'tmpl-2', name: 'Support Admin' }],
    },
  ];

  const sampleDetail = {
    id: 'sa-uuid-1',
    name: 'Ravi Kumar',
    email: 'ravi.sa@taxzilla.in',
    phone: '9876543210',
    status: 'ACTIVE',
    adminScope: 'OWN',
    adminCount: 4,
    lastActiveAt: '2026-11-12T10:00:00Z',
    assignedTemplates: [{ id: 'tmpl-2', name: 'Support Admin', description: 'Customer support' }],
    managedAdmins: [],
    recentActivity: [],
  };

  it('renders Permission Templates list with permission count and user count', async () => {
    vi.spyOn(api.owner.templates, 'list').mockResolvedValue(sampleTemplates);
    vi.spyOn(api.owner.permissionMatrix, 'get').mockResolvedValue(sampleMatrix);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <OwnerPermissionTemplatesView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(container.textContent).toContain('Permission Templates');
    expect(container.textContent).toContain('Finance Admin');
    expect(container.textContent).toContain('3 permissions');
    expect(container.textContent).toContain('2 Super Admins');
    expect(container.textContent).toContain('Support Admin');
    expect(container.textContent).toContain('1 Super Admins');

    act(() => root.unmount());
    container.remove();
  });

  it('opens Template Drawer grouping codes by area and creates a new template', async () => {
    vi.spyOn(api.owner.templates, 'list').mockResolvedValue(sampleTemplates);
    vi.spyOn(api.owner.permissionMatrix, 'get').mockResolvedValue(sampleMatrix);
    const createSpy = vi.spyOn(api.owner.templates, 'create').mockResolvedValue({
      id: 'tmpl-3',
      name: 'Custom Admin',
      description: 'Custom description',
      permissionCodes: ['org.view'],
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <OwnerPermissionTemplatesView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Click "New Template"
    const newBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('New Template'));
    await act(async () => {
      newBtn.click();
    });

    expect(container.textContent).toContain('Create Permission Template');
    expect(container.textContent).toContain('Platform & Governance');
    expect(container.textContent).toContain('Billing & Commercial');
    expect(container.textContent).toContain('Support & Announcements');
    expect(container.textContent).toContain('Not held by Owner');

    // Fill name
    const nameInput = container.querySelector('input[placeholder="e.g. Finance Admin"]');
    await act(async () => {
      changeInput(nameInput, 'Custom Admin');
    });

    // Check org.view
    const orgViewCheckbox = Array.from(container.querySelectorAll('input[type="checkbox"]')).find(
      (cb) => cb.closest('label')?.textContent.includes('org.view')
    );
    await act(async () => {
      orgViewCheckbox.click();
    });

    // Submit
    const formEl = container.querySelector('form');
    await act(async () => {
      formEl.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Custom Admin',
        permissionCodes: expect.arrayContaining(['org.view']),
      })
    );

    act(() => root.unmount());
    container.remove();
  });

  it('renders Permission Matrix grouped by area and toggles a template permission cell', async () => {
    vi.spyOn(api.owner.permissionMatrix, 'get').mockResolvedValue(sampleMatrix);
    const saveSpy = vi.spyOn(api.owner.permissionMatrix, 'applyChanges').mockResolvedValue({ templates: [] });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <OwnerPermissionMatrixView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(container.textContent).toContain('Permission Matrix');
    expect(container.textContent).toContain('Platform & Governance');
    expect(container.textContent).toContain('Billing & Commercial');
    expect(container.textContent).toContain('Support & Announcements');
    expect(container.textContent).toContain('Finance Admin');
    expect(container.textContent).toContain('Support Admin');

    // Find checkbox for Finance Admin - org.view (aria-label="Finance Admin - org.view")
    const cellCheckbox = container.querySelector('input[aria-label="Finance Admin - org.view"]');
    expect(cellCheckbox).toBeTruthy();
    expect(cellCheckbox.disabled).toBe(false);

    // Toggle it
    await act(async () => {
      cellCheckbox.click();
    });

    // Only the draft changes until Save Changes is clicked
    expect(saveSpy).not.toHaveBeenCalled();
    expect(cellCheckbox.checked).toBe(true);
    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Save Changes'));
    await act(async () => {
      saveBtn.click();
    });
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(saveSpy.mock.calls[0][0]).toEqual([
      expect.objectContaining({ templateId: 'tmpl-1', add: ['org.view'], remove: [] }),
    ]);

    // Unheld permission: owner.create should be disabled
    const unheldCheckbox = container.querySelector('input[aria-label="Finance Admin - owner.create"]');
    expect(unheldCheckbox.disabled).toBe(true);

    act(() => root.unmount());
    container.remove();
  });

  it('Super Admin details drawer has Templates tab allowing assignment and removal', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      items: sampleSuperAdmins,
      totalElements: 1,
      totalPages: 1,
      page: 0,
      size: 10,
    });
    vi.spyOn(api.owner.templates, 'list').mockResolvedValue(sampleTemplates);
    vi.spyOn(api.owner.superAdmins, 'detail').mockResolvedValue(sampleDetail);
    const removeSpy = vi.spyOn(api.owner.superAdmins, 'removeTemplate').mockResolvedValue({});
    const assignSpy = vi.spyOn(api.owner.superAdmins, 'assignTemplate').mockResolvedValue({});

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/super-admins']}>
          <QueryClientProvider client={queryClient}>
            <OwnerSuperAdminsView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Open Details
    const detailsBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Details');
    await act(async () => {
      detailsBtn.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Click "Templates" tab
    const templatesTab = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Templates'));
    await act(async () => {
      templatesTab.click();
    });

    expect(container.textContent).toContain('Assigned Permission Templates');
    expect(container.textContent).toContain('Support Admin');
    expect(container.textContent).toContain('Available Templates to Assign');
    expect(container.textContent).toContain('Finance Admin');

    // Click "Remove" on Support Admin
    const removeBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Remove'));
    await act(async () => {
      removeBtn.click();
    });

    expect(removeSpy).toHaveBeenCalledWith('sa-uuid-1', 'tmpl-2');

    // Click "Assign" on Finance Admin
    const assignBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Assign'));
    await act(async () => {
      assignBtn.click();
    });

    expect(assignSpy).toHaveBeenCalledWith('sa-uuid-1', 'tmpl-1');

    act(() => root.unmount());
    container.remove();
  });

  it('renders Permission Matrix and Templates with Developer dark console styling when accessed via /developer routes', async () => {
    vi.spyOn(api.owner.templates, 'list').mockResolvedValue(sampleTemplates);
    vi.spyOn(api.owner.permissionMatrix, 'get').mockResolvedValue(sampleMatrix);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    // Test matrix view in developer route
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/developer/permission-matrix']}>
          <QueryClientProvider client={queryClient}>
            <OwnerPermissionMatrixView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Check title has text-white instead of dark text on dark bg
    const heading = container.querySelector('h1');
    expect(heading.className).toContain('text-white');
    // Check table has dark styling (bg-slate-900 border-slate-800)
    const tableCard = container.querySelector('div[data-testid="owner-permission-matrix-view"] .border.rounded-2xl');
    expect(tableCard.className).toContain('bg-slate-900');

    // Test templates view in developer route
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/developer/templates']}>
          <QueryClientProvider client={queryClient}>
            <OwnerPermissionTemplatesView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    const tmplHeading = container.querySelector('h1');
    expect(tmplHeading.className).toContain('text-white');

    act(() => root.unmount());
    container.remove();
  });
});

