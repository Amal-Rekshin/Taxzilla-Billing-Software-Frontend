// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerSuperAdminsView from '../components/views/owner/OwnerSuperAdminsView';
import api from '../services/api';

describe('Step 3: Super Admins Management', () => {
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

  const changeInput = (input, val) => {
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    ).set;
    nativeSetter.call(input, val);
    input.dispatchEvent(new Event('input', { bubbles: true }));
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
      assignedTemplates: [{ id: 't-1', name: 'Billing Manager' }],
    },
    {
      id: 'sa-uuid-2',
      name: 'Anita Verma',
      email: 'anita.sa@taxzilla.in',
      phone: '9123456789',
      status: 'SUSPENDED',
      adminCount: 2,
      lastActiveAt: null,
      assignedTemplates: [],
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
    assignedTemplates: [{ id: 't-1', name: 'Billing Manager' }],
    managedAdmins: [
      { id: 'adm-1', name: 'Admin One', email: 'adm1@org.in', status: 'ACTIVE', needsReassignment: false },
      { id: 'adm-2', name: 'Admin Two', email: 'adm2@org.in', status: 'ACTIVE', needsReassignment: true },
    ],
    recentActivity: [
      {
        id: 'aud-1',
        action: 'SUPER_ADMIN_CREATED',
        reason: 'Created Super Admin ravi.sa@taxzilla.in',
        ip: '127.0.0.1',
        createdAt: '2026-11-12T09:00:00Z',
      },
    ],
  };

  it('renders Super Admins list with search, status filters, and status words next to colours', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      items: sampleSuperAdmins,
      totalElements: 2,
      totalPages: 1,
      page: 0,
      size: 10,
    });
    vi.spyOn(api.owner.templates, 'list').mockResolvedValue([
      { id: 't-1', name: 'Billing Manager' },
    ]);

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

    // Check titles & controls
    expect(container.textContent).toContain('Super Admins');
    expect(container.textContent).toContain('New Super Admin');

    // Check rows & status words
    expect(container.textContent).toContain('Ravi Kumar');
    expect(container.textContent).toContain('ravi.sa@taxzilla.in');
    expect(container.textContent).toContain('4 Admins');
    expect(container.textContent).toContain('Billing Manager');
    expect(container.textContent).toContain('Status: Active');

    expect(container.textContent).toContain('Anita Verma');
    expect(container.textContent).toContain('anita.sa@taxzilla.in');
    expect(container.textContent).toContain('Status: Suspended');

    act(() => root.unmount());
    container.remove();
  });

  it('opens Create drawer with step-up verification and confirms invite was sent', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      items: sampleSuperAdmins,
      totalElements: 2,
      totalPages: 1,
      page: 0,
      size: 10,
    });
    vi.spyOn(api.owner.templates, 'list').mockResolvedValue([
      { id: 't-1', name: 'Billing Manager' },
    ]);
    const stepUpSpy = vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'tok-123' });
    const createSpy = vi.spyOn(api.owner.superAdmins, 'create').mockResolvedValue({
      id: 'sa-new',
      name: 'Sunil Gupta',
      email: 'sunil@taxzilla.in',
    });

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

    // Click "New Super Admin"
    const newBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('New Super Admin'));
    await act(async () => {
      newBtn.click();
    });

    expect(container.textContent).toContain('Provision Super Admin');
    expect(container.textContent).toContain('Step-Up Verification (Owner Password)');

    // Fill form
    const inputs = container.querySelectorAll('input');
    const nameInput = Array.from(inputs).find((i) => i.placeholder && i.placeholder.includes('Anand Kumar'));
    const emailInput = Array.from(inputs).find((i) => i.type === 'email') || Array.from(inputs).find((i) => i.placeholder && i.placeholder.includes('@'));
    const passwordInput = Array.from(inputs).find((i) => i.type === 'password');

    await act(async () => {
      changeInput(nameInput, 'Sunil Gupta');
      changeInput(emailInput, 'sunil@taxzilla.in');
      changeInput(passwordInput, 'OwnerSecretPass!');
    });

    // Submit create
    const createFormEl = container.querySelector('[data-testid="create-super-admin-drawer"] form') || container.querySelector('form');
    await act(async () => {
      createFormEl.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(stepUpSpy).toHaveBeenCalledWith({ password: 'OwnerSecretPass!' });
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Sunil Gupta',
        email: 'sunil@taxzilla.in',
      }),
      'tok-123'
    );

    expect(container.textContent).toContain('invite email with setup link has been sent');

    act(() => root.unmount());
    container.remove();
  });

  it('opens Details drawer with Overview, Admins, and Activity tabs', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      items: [sampleSuperAdmins[0]],
      totalElements: 1,
      totalPages: 1,
      page: 0,
      size: 10,
    });
    vi.spyOn(api.owner.templates, 'list').mockResolvedValue([
      { id: 't-1', name: 'Billing Manager' },
    ]);
    vi.spyOn(api.owner.superAdmins, 'detail').mockResolvedValue(sampleDetail);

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

    // Click Details button
    const detailsBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Details');
    await act(async () => {
      detailsBtn.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Check Overview tab
    expect(container.textContent).toContain('Profile Details');
    expect(container.textContent).toContain('ravi.sa@taxzilla.in');
    expect(container.textContent).toContain('Assigned Permission Templates');

    // Click "Managed Admins" tab
    const adminsTab = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Managed Admins'));
    await act(async () => {
      adminsTab.click();
    });

    expect(container.textContent).toContain('Admin One');
    expect(container.textContent).toContain('Admin Two');
    expect(container.textContent).toContain('Needs Reassignment');

    // Click "Activity & Audit" tab
    const activityTab = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Activity & Audit'));
    await act(async () => {
      activityTab.click();
    });

    expect(container.textContent).toContain('SUPER_ADMIN_CREATED');
    expect(container.textContent).toContain('Created Super Admin ravi.sa@taxzilla.in');

    act(() => root.unmount());
    container.remove();
  });

  it('action modals require reason and step-up verification for suspend', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      items: [sampleSuperAdmins[0]],
      totalElements: 1,
      totalPages: 1,
      page: 0,
      size: 10,
    });
    vi.spyOn(api.owner.templates, 'list').mockResolvedValue([]);
    const stepUpSpy = vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'suspend-tok-456' });
    const suspendSpy = vi.spyOn(api.owner.superAdmins, 'suspend').mockResolvedValue({ id: 'sa-uuid-1', status: 'SUSPENDED' });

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

    // Click Suspend button on active row
    const suspendBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Suspend'));
    await act(async () => {
      suspendBtn.click();
    });

    expect(container.textContent).toContain('Suspend Super Admin');
    expect(container.textContent).toContain('Reason for action * (Audit log entry)');

    // Fill reason and step-up password
    const inputs = container.querySelectorAll('input');
    const reasonInput = Array.from(inputs).find((i) => i.placeholder && i.placeholder.includes('justification'));
    const stepUpInput = Array.from(inputs).find((i) => i.type === 'password');

    await act(async () => {
      changeInput(reasonInput, 'Policy breach reported');
      changeInput(stepUpInput, 'OwnerPassword123!');
    });

    const actionFormEl = container.querySelector('form');
    await act(async () => {
      actionFormEl.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(stepUpSpy).toHaveBeenCalledWith({ password: 'OwnerPassword123!' });
    expect(suspendSpy).toHaveBeenCalledWith('sa-uuid-1', 'Policy breach reported', 'suspend-tok-456');
    expect(container.textContent).toContain('suspended. Managed Admins flagged for reassignment');

    act(() => root.unmount());
    container.remove();
  });
});
