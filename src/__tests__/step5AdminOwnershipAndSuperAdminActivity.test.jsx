// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerAdminOwnershipView from '../components/views/owner/OwnerAdminOwnershipView';
import OwnerSuperAdminActivityView from '../components/views/owner/OwnerSuperAdminActivityView';
import OwnerSuperAdminsView from '../components/views/owner/OwnerSuperAdminsView';
import api from '../services/api';

describe('Step 5: Admin Ownership and Super Admin Activity', () => {
  let queryClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  });

  const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 20));

  const changeInput = (input, val) => {
    const nativeSetter = Object.getOwnPropertyDescriptor(
      input instanceof HTMLTextAreaElement
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype,
      'value'
    ).set;
    nativeSetter.call(input, val);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const sampleAdmins = [
    {
      id: 'admin-1',
      adminId: 'admin-1',
      name: 'Alice Admin',
      email: 'alice@acme.in',
      businessName: 'Acme Corp',
      superAdminId: 'sa-1',
      superAdminName: 'Super Admin Alpha',
      superAdminEmail: 'sa.alpha@taxzilla.in',
      plan: 'Growth Plan',
      status: 'ACTIVE',
      needsReassignment: true,
      backfilled: true,
    },
    {
      id: 'admin-2',
      adminId: 'admin-2',
      name: 'Bob Admin',
      email: 'bob@stark.in',
      businessName: 'Stark Enterprises',
      superAdminId: 'sa-2',
      superAdminName: 'Super Admin Beta',
      superAdminEmail: 'sa.beta@taxzilla.in',
      plan: 'Enterprise',
      status: 'ACTIVE',
      needsReassignment: false,
      backfilled: false,
    },
  ];

  const sampleSuperAdmins = [
    { id: 'sa-1', name: 'Super Admin Alpha', email: 'sa.alpha@taxzilla.in', status: 'ACTIVE' },
    { id: 'sa-2', name: 'Super Admin Beta', email: 'sa.beta@taxzilla.in', status: 'ACTIVE' },
  ];

  it('renders Admin Ownership table with business name, plan, backfilled and needs reassignment chips', async () => {
    vi.spyOn(api.owner.admins, 'list').mockResolvedValue({
      content: sampleAdmins,
      totalElements: 2,
      totalPages: 1,
      page: 0,
      size: 15,
    });
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue(sampleSuperAdmins);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <OwnerAdminOwnershipView />
          </QueryClientProvider>
        </MemoryRouter>
      );
      await flushPromises();
    });

    await act(async () => {
      await flushPromises();
    });

    expect(container.textContent).toContain('Admin Ownership & Account Scoping');
    expect(container.textContent).toContain('Acme Corp');
    expect(container.textContent).toContain('Stark Enterprises');
    expect(container.textContent).toContain('Needs Reassignment');
    expect(container.textContent).toContain('Backfilled (Phase 1)');
    expect(container.textContent).toContain('Direct');

    root.unmount();
    container.remove();
  });

  it('multi-selects admins and triggers reassignment modal with validation and step-up', async () => {
    vi.spyOn(api.owner.admins, 'list').mockResolvedValue({
      content: [sampleAdmins[0]],
      totalElements: 1,
      totalPages: 1,
      page: 0,
      size: 15,
    });
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue(sampleSuperAdmins);
    const stepUpSpy = vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'stepup-token-123' });
    const reassignSpy = vi.spyOn(api.owner.admins, 'reassign').mockResolvedValue({
      reassignedCount: 1,
      toSuperAdminId: 'sa-2',
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <OwnerAdminOwnershipView />
          </QueryClientProvider>
        </MemoryRouter>
      );
      await flushPromises();
    });

    await act(async () => {
      await flushPromises();
    });

    // Find row checkbox button
    const buttons = Array.from(container.querySelectorAll('tbody button'));
    const rowCheckboxBtn = buttons.find((b) => b.querySelector('svg.lucide-square'));
    expect(rowCheckboxBtn).toBeDefined();

    await act(async () => {
      rowCheckboxBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await flushPromises();
    });

    // Selected count appears
    expect(container.textContent).toContain('1 Admin account(s) selected');

    // Click Reassign Selected button
    const reassignSelectedBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Reassign Selected')
    );
    expect(reassignSelectedBtn).toBeDefined();

    await act(async () => {
      reassignSelectedBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('Reassign Admin Accounts');

    // Fill in destination Super Admin
    const selectEl = container.querySelector('select[required]');
    expect(selectEl).toBeDefined();
    await act(async () => {
      selectEl.value = 'sa-2';
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Fill in written reason (min 10 chars)
    const reasonTextarea = container.querySelector('textarea');
    expect(reasonTextarea).toBeDefined();
    await act(async () => {
      changeInput(reasonTextarea, 'Account territory rebalancing and support restructuring');
    });

    // Fill in step-up password
    const pwdInput = container.querySelector('input[type="password"]');
    expect(pwdInput).toBeDefined();
    await act(async () => {
      changeInput(pwdInput, 'OwnerPassword@2026');
    });

    // Submit reassignment form
    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(stepUpSpy).toHaveBeenCalledWith({ password: 'OwnerPassword@2026' });
    expect(reassignSpy).toHaveBeenCalledWith(
      {
        adminIds: ['admin-1'],
        toSuperAdminId: 'sa-2',
        reason: 'Account territory rebalancing and support restructuring',
      },
      'stepup-token-123'
    );

    root.unmount();
    container.remove();
  });

  it('renders Super Admin Activity view with picker, stat cards, and activity table', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue(sampleSuperAdmins);
    vi.spyOn(api.owner.superAdmins, 'activity').mockResolvedValue({
      superAdminId: 'sa-1',
      name: 'Super Admin Alpha',
      email: 'sa.alpha@taxzilla.in',
      status: 'ACTIVE',
      lastLoginAt: '2026-11-13T10:00:00Z',
      adminsCreated: 12,
      adminsCurrentlyOwned: 8,
      deniedCount: 2,
      deniedRequests: [
        {
          id: 'denied-1',
          action: 'PERMISSION_DENIED',
          result: 'DENIED',
          targetType: 'PLATFORM',
          ip: '192.168.1.10',
          reason: 'Missing required permission: settings.platform.edit',
          createdAt: '2026-11-13T09:30:00Z',
        },
      ],
      actions: {
        content: [
          {
            id: 'act-1',
            action: 'ADMIN_CREATE',
            result: 'SUCCESS',
            targetType: 'ADMIN',
            ip: '192.168.1.10',
            reason: 'Created Acme Corp Admin',
            createdAt: '2026-11-13T09:00:00Z',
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
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <OwnerSuperAdminActivityView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(container.textContent).toContain('Super Admin Activity & Audit Trail');
    expect(container.textContent).toContain('12'); // admins created
    expect(container.textContent).toContain('8'); // currently owned
    expect(container.textContent).toContain('ADMIN_CREATE');

    // Switch to Denied Requests tab
    const deniedTabBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Denied Requests')
    );
    expect(deniedTabBtn).toBeDefined();

    await act(async () => {
      deniedTabBtn.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.textContent).toContain('Missing required permission: settings.platform.edit');

    root.unmount();
    container.remove();
  });

  it('Super Admin Details drawer Admins tab displays real managed customer list', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      items: [
        {
          id: 'sa-1',
          name: 'Super Admin Alpha',
          email: 'sa.alpha@taxzilla.in',
          phone: '9876543210',
          status: 'ACTIVE',
          adminCount: 1,
          lastActiveAt: '2026-11-13T10:00:00Z',
          assignedTemplates: [],
        },
      ],
      totalElements: 1,
      totalPages: 1,
      page: 0,
      size: 10,
    });

    vi.spyOn(api.owner.superAdmins, 'detail').mockResolvedValue({
      id: 'sa-1',
      name: 'Super Admin Alpha',
      email: 'sa.alpha@taxzilla.in',
      phone: '9876543210',
      status: 'ACTIVE',
      adminCount: 1,
      lastActiveAt: '2026-11-13T10:00:00Z',
      assignedTemplates: [],
      managedAdmins: [
        {
          id: 'admin-1',
          name: 'Alice Admin',
          email: 'alice@acme.in',
          businessName: 'Acme Corp',
          plan: 'Growth Plan',
          status: 'ACTIVE',
          needsReassignment: true,
          backfilled: true,
        },
      ],
    });

    vi.spyOn(api.owner.templates, 'list').mockResolvedValue([]);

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
    expect(detailsBtn).toBeDefined();

    await act(async () => {
      detailsBtn.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Click Managed Admins tab
    const adminsTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Managed Admins')
    );
    expect(adminsTab).toBeDefined();

    await act(async () => {
      adminsTab.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.textContent).toContain('Acme Corp');
    expect(container.textContent).toContain('Growth Plan');
    expect(container.textContent).toContain('Needs Reassignment');
    expect(container.textContent).toContain('Reassign in Admin Ownership');

    root.unmount();
    container.remove();
  });

  it('clicking an Admin row opens the detail drawer with all details and allows editing and updating', async () => {
    vi.spyOn(api.owner.admins, 'list').mockResolvedValue({
      content: [sampleAdmins[0]],
      totalElements: 1,
      totalPages: 1,
      page: 0,
      size: 15,
    });
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue(sampleSuperAdmins);
    const getSpy = vi.spyOn(api.owner.admins, 'get').mockResolvedValue({
      ...sampleAdmins[0],
      phone: '9876543210',
      organizationId: 'org-1',
      orgCode: 'ORG-ACME-01',
      orgStatus: 'ACTIVE',
      planTier: 'GROWTH',
      maxFirms: 2,
      maxUsers: 10,
      effectiveMaxFirms: 2,
      effectiveMaxUsers: 10,
      menuLocked: false,
      writesDisabled: false,
      firms: [{ id: 'f-1', name: 'Acme Main Branch', gstin: '33AAAAA0000A1Z5', stateCode: '33', status: 'ACTIVE' }],
      users: [{ id: 'admin-1', name: 'Alice Admin', email: 'alice@acme.in', accountType: 'ADMIN', status: 'ACTIVE' }],
      recentActivity: [{ id: 'act-1', action: 'ADMIN_CREATED', actorRole: 'SUPER_ADMIN', reason: 'Onboarded' }],
    });
    const updateSpy = vi.spyOn(api.owner.admins, 'update').mockResolvedValue({
      ...sampleAdmins[0],
      name: 'Alice Updated',
      businessName: 'Acme Corp Global',
      status: 'ACTIVE',
      phone: '9876543210',
      organizationId: 'org-1',
      orgCode: 'ORG-ACME-01',
      maxFirms: 5,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <OwnerAdminOwnershipView />
          </QueryClientProvider>
        </MemoryRouter>
      );
      await flushPromises();
    });
    await act(async () => {
      await flushPromises();
    });

    // Click row to open detail drawer
    const row = container.querySelector('tbody tr');
    expect(row).toBeDefined();
    await act(async () => {
      row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await flushPromises();
    });
    await act(async () => {
      await flushPromises();
    });

    expect(getSpy).toHaveBeenCalledWith('admin-1');
    expect(container.textContent).toContain('ORG-ACME-01');
    expect(container.textContent).toContain('Admin Account Details');
    expect(container.textContent).toContain('Organization, Plan & Controls');

    // Switch to Firms & Users tab
    const entitiesTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Firms & Users')
    );
    await act(async () => {
      entitiesTab.click();
      await flushPromises();
    });
    expect(container.textContent).toContain('Acme Main Branch');

    // Click Edit & Update button
    const editBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Edit & Update')
    );
    expect(editBtn).toBeDefined();
    await act(async () => {
      editBtn.click();
      await flushPromises();
    });

    const nameInput = container.querySelector('#edit-admin-name');
    const bizInput = container.querySelector('#edit-business-name');
    expect(nameInput).toBeDefined();
    expect(bizInput).toBeDefined();

    await act(async () => {
      changeInput(nameInput, 'Alice Updated');
      changeInput(bizInput, 'Acme Corp Global');
    });

    const editForm = container.querySelector('[data-testid="owner-admin-detail-drawer"] form');
    await act(async () => {
      editForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await flushPromises();
    });

    expect(updateSpy).toHaveBeenCalledWith(
      'admin-1',
      expect.objectContaining({
        name: 'Alice Updated',
        businessName: 'Acme Corp Global',
      })
    );
    expect(container.textContent).toContain('Updated Alice Updated');

    root.unmount();
    container.remove();
  });
});
