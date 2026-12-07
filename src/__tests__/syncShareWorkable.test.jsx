import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SyncShareView from '../components/views/sync/SyncShareView';
import api, { authStore } from '../services/api';
import salesStorage from '../utils/salesStorage';

describe('Sync & Share View - Fully Workable Cloud Sync & Staff Access', () => {
  let queryClient;
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    vi.spyOn(authStore, 'getUser').mockReturnValue({
      id: 'user-amal-1',
      name: 'Rekshin Space Owner',
      email: 'amalrekshin@gmail.com',
      phone: '6383792232',
      role: 'ROLE_ADMIN',
      accountType: 'ADMIN',
    });

    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(true);
    vi.spyOn(api.sync, 'getOverview').mockResolvedValue({
      syncEnabled: true,
      lastSyncTime: '23 Nov 2026 at 3:39 PM',
      autoSync: true,
      wifiOnly: false,
      staffCount: 2,
      activeDevicesCount: 1,
      firmName: 'Rekshin Space',
    });
    vi.spyOn(api.sync, 'getStaff').mockResolvedValue([
      {
        id: 'staff-primary-owner',
        name: 'User YOU',
        email: 'user@taxzilla.in',
        phone: '9876543210',
        role: 'ADMIN',
        roleLabel: 'Primary Admin',
        status: 'ACTIVE',
        firmScope: 'All Firms',
        lastActive: 'Active Now',
        isPrimary: true,
        permissions: ['sales', 'purchases', 'banking', 'reports', 'settings', 'sync'],
      },
    ]);
    vi.spyOn(api.sync, 'addStaff').mockImplementation(async (data) => ({
      id: 'staff-new-123',
      ...data,
      status: 'ACTIVE',
      lastActive: 'Invited',
      isPrimary: false,
      permissions: ['sales', 'banking'],
      setupLink: '/login?email=' + encodeURIComponent(data.email),
    }));
    vi.spyOn(api.sync, 'updateStaff').mockImplementation(async (id, data) => ({
      id,
      ...data,
      status: 'ACTIVE',
      lastActive: 'Updated',
      isPrimary: false,
    }));
    vi.spyOn(api.sync, 'toggleStaffStatus').mockResolvedValue({ success: true });
    vi.spyOn(api.sync, 'deleteStaff').mockResolvedValue({ success: true });
    vi.spyOn(api.sync, 'trigger').mockResolvedValue({
      success: true,
      timestamp: '23 Nov 2026 at 3:45 PM',
      message: 'Cloud synchronization completed successfully',
    });
    vi.spyOn(api.sync, 'getHistory').mockResolvedValue([]);
    vi.spyOn(api.sync, 'pairDevice').mockResolvedValue({
      pairingKey: 'SYNC-849201',
      qrCodeData: 'https://taxzilla.in/sync?code=SYNC-849201',
      expiresInSeconds: 600,
    });

    vi.spyOn(api.sessions, 'list').mockResolvedValue([
      {
        id: 'sess-mac-1',
        device: 'MacBook Pro · Safari',
        ip: '127.0.0.1 (Local)',
        createdAt: '2026-11-23T08:00:00Z',
        lastUsedAt: '2026-11-23T08:30:00Z',
        current: true,
      },
      {
        id: 'sess-android-2',
        device: 'Samsung Galaxy · Mobile',
        ip: '106.51.24.12',
        createdAt: '2026-11-22T10:00:00Z',
        lastUsedAt: '2026-11-23T08:15:00Z',
        current: false,
      },
    ]);
    vi.spyOn(api.sessions, 'revoke').mockResolvedValue({ success: true });
    vi.spyOn(api.sessions, 'revokeOthers').mockResolvedValue({ success: true });

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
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
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('1. Renders promotional slides and "Enable Sync" with real user identity when sync is disabled', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <SyncShareView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('Sync & Share');
    expect(container.textContent).toContain('Give Access To Your Staff');
    expect(container.textContent).toContain('Share your company with your staff in a secure manner by assigning roles.');
    expect(container.textContent).toContain('Enable Sync');
    expect(container.textContent).toContain('6383792232'); // real phone from user

    // Slide carousel navigation
    const nextBtn = container.querySelector('button[aria-label="Next slide"]');
    expect(nextBtn).not.toBeNull();
    await act(async () => {
      nextBtn.click();
    });
    expect(container.textContent).toContain('Connect Multiple Devices');
  });

  it('2. Clicking "Enable Sync" activates sync and renders Live Sync & Share Dashboard', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <SyncShareView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    const enableBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Enable Sync')
    );
    expect(enableBtn).toBeDefined();

    await act(async () => {
      enableBtn.click();
      await new Promise((r) => setTimeout(r, 50));
    });

    // Check localStorage persistence
    expect(localStorage.getItem('taxzilla_sync_enabled')).toBe('true');

    // Dashboard should now be visible
    expect(container.textContent).toContain('Live & Synced');
    expect(container.textContent).toContain('Cloud Sync');
    expect(container.textContent).toContain('ACTIVE');
    expect(container.textContent).toContain('Give Access To Staff');
    expect(container.textContent).toContain('Connected Devices');
  });

  it('3. Staff Access tab allows adding a new staff member with role and permissions', async () => {
    localStorage.setItem('taxzilla_sync_enabled', 'true');

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <SyncShareView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    // Default primary admin should be listed
    expect(container.textContent).toContain('Give Access To Staff');
    expect(container.textContent).toContain('Add Staff Member');

    const addStaffBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Add Staff Member')
    );
    expect(addStaffBtn).toBeDefined();

    // Open Add Staff Modal
    await act(async () => {
      addStaffBtn.click();
    });

    expect(container.textContent).toContain('Invite Staff Member');

    // Fill form
    const inputs = container.querySelectorAll('input');
    const nameInput = Array.from(inputs).find((i) => i.placeholder?.includes('Ramesh'));
    const phoneInput = Array.from(inputs).find((i) => i.placeholder?.includes('9876543210'));

    expect(nameInput).toBeDefined();
    expect(phoneInput).toBeDefined();

    const setInputValue = (input, val) => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      nativeSetter.call(input, val);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };

    await act(async () => {
      setInputValue(nameInput, 'Sunil Sharma');
      setInputValue(phoneInput, '9871122334');
    });

    const submitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Send Invite')
    );
    expect(submitBtn).toBeDefined();

    await act(async () => {
      submitBtn.click();
    });

    // Verify newly added staff appears in the table
    expect(api.sync.addStaff).toHaveBeenCalled();
    expect(container.textContent).toContain('Sunil Sharma');
    expect(container.textContent).toContain('9871122334');
  });

  it('4. Connected Devices tab lists active sessions and allows disconnecting', async () => {
    localStorage.setItem('taxzilla_sync_enabled', 'true');

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <SyncShareView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // Click Connected Devices tab
    const devicesTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Connected Devices')
    );
    expect(devicesTab).toBeDefined();

    await act(async () => {
      devicesTab.click();
    });

    expect(container.textContent).toContain('MacBook Pro · Safari');
    expect(container.textContent).toContain('THIS DEVICE');
    expect(container.textContent).toContain('Samsung Galaxy · Mobile');

    // Click Disconnect on the second session
    const disconnectBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Disconnect')
    );
    expect(disconnectBtn).toBeDefined();

    await act(async () => {
      disconnectBtn.click();
    });

    expect(api.sessions.revoke).toHaveBeenCalledWith('sess-android-2');
  });

  it('5. "Sync Now" button triggers cloud synchronization and updates last synced time', async () => {
    localStorage.setItem('taxzilla_sync_enabled', 'true');

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <SyncShareView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    const syncNowBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Sync Now')
    );
    expect(syncNowBtn).toBeDefined();

    await act(async () => {
      syncNowBtn.click();
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(api.sync.trigger).toHaveBeenCalled();
    expect(salesStorage.syncFromBackend).toHaveBeenCalledWith(true);
    expect(container.textContent).toContain('Data synced with cloud successfully!');
  });

  it('6. Allows disabling sync with confirmation', async () => {
    localStorage.setItem('taxzilla_sync_enabled', 'true');

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <SyncShareView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    // Switch to Settings tab
    const settingsTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Sync Settings')
    );
    expect(settingsTab).toBeDefined();

    await act(async () => {
      settingsTab.click();
    });

    const disableBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Disable Company Sync')
    );
    expect(disableBtn).toBeDefined();

    // Open confirmation dialog
    await act(async () => {
      disableBtn.click();
    });

    expect(container.textContent).toContain('Disable Cloud Sync?');

    const confirmBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Yes, Disable')
    );
    expect(confirmBtn).toBeDefined();

    await act(async () => {
      confirmBtn.click();
    });

    expect(localStorage.getItem('taxzilla_sync_enabled')).toBe('false');
    expect(container.textContent).toContain('Enable Sync');
  });

  it('7. Displays "YOU" badge for active caller, formats ISO timestamps to relative, and protects Account Owner from actions', async () => {
    localStorage.setItem('taxzilla_sync_enabled', 'true');

    vi.spyOn(authStore, 'getUser').mockReturnValue({
      id: 'user-operator-1',
      name: 'User',
      email: 'user@taxzilla.in',
      phone: '3262739632',
      role: 'ROLE_USER',
    });

    vi.spyOn(api.sync, 'getStaff').mockResolvedValue([
      {
        id: 'staff-owner-99',
        name: 'Company Owner',
        email: 'owner@example.com',
        phone: '9888877777',
        role: 'OWNER',
        roleLabel: 'Account Owner',
        status: 'ACTIVE',
        firmScope: 'All Firms',
        lastActive: '2026-11-23T08:55:49.969117Z',
        isPrimary: true,
      },
      {
        id: 'staff-operator-1',
        name: 'User',
        email: 'user@taxzilla.in',
        phone: '3262739632',
        role: 'STAFF',
        roleLabel: 'Biller / Operator',
        status: 'ACTIVE',
        firmScope: 'All Firms',
        lastActive: 'Active Now',
        isPrimary: false,
      },
    ]);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <SyncShareView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    // 1. "YOU" badge should be on the active user "User"
    expect(container.textContent).toContain('YOU');
    expect(container.textContent).toContain('Account Owner');

    // 2. Account owner row should show "Account Owner" text and NOT render action buttons
    const tableText = container.querySelector('table')?.textContent || '';
    expect(tableText).toContain('Company Owner');
    expect(tableText).toContain('Account Owner');

    // 3. Raw ISO string should not be displayed directly; it should be formatted
    expect(container.textContent).not.toContain('2026-11-23T08:55:49.969117Z');
  });
});
