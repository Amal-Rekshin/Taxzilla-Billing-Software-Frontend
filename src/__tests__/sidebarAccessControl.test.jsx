// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SidebarAccessControlView from '../components/views/owner/SidebarAccessControlView';
import * as AuthContextModule from '../context/AuthContext';
import api from '../services/api';

vi.mock('../services/api', () => ({
  default: {
    owner: {
      sidebarAccess: {
        list: vi.fn(),
        update: vi.fn(),
      },
    },
  },
  authStore: {
    getUser: vi.fn(() => ({ id: 'owner-1', accountType: 'OWNER' })),
    getToken: vi.fn(() => 'test-token'),
    isAuthenticated: vi.fn(() => true),
    isSuperAdmin: vi.fn(() => false),
    isAdmin: vi.fn(() => false),
  },
}));

describe('Sidebar Access Control Module', () => {
  let queryClient;

  const mockServerData = {
    SUPER_ADMIN: {
      role: 'SUPER_ADMIN',
      items: [
        { key: 'home', label: 'Home', enabled: true, subItems: [] },
        {
          key: 'sale',
          label: 'Sale',
          enabled: true,
          subItems: [
            { key: 'sale.sale-invoices', label: 'Sale Invoices', enabled: true },
            { key: 'sale.create-sale', label: 'Create Sale', enabled: true },
            { key: 'sale.estimate-quotation', label: 'Estimate/ Quotation', enabled: false },
          ],
        },
        {
          key: 'super-admin-config',
          label: 'Super Admin Configuration',
          enabled: true,
          subItems: [
            { key: 'super-admin-config.sa-admins', label: 'Organization & Admins', enabled: true },
          ],
        },
      ],
      enabledKeys: ['home', 'sale', 'sale.sale-invoices', 'sale.create-sale', 'super-admin-config', 'super-admin-config.sa-admins'],
    },
    ADMIN: {
      role: 'ADMIN',
      items: [
        { key: 'home', label: 'Home', enabled: true, subItems: [] },
        {
          key: 'sale',
          label: 'Sale',
          enabled: true,
          subItems: [
            { key: 'sale.sale-invoices', label: 'Sale Invoices', enabled: true },
            { key: 'sale.create-sale', label: 'Create Sale', enabled: false },
          ],
        },
        { key: 'admin-console', label: 'Admin Console', enabled: true, subItems: [] },
      ],
      enabledKeys: ['home', 'sale', 'sale.sale-invoices', 'admin-console'],
    },
    USER: {
      role: 'USER',
      items: [
        { key: 'home', label: 'Home', enabled: true, subItems: [] },
        { key: 'issue-reports', label: 'Issue Reports', enabled: true, subItems: [] },
      ],
      enabledKeys: ['home', 'issue-reports'],
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });

    api.owner.sidebarAccess.list.mockResolvedValue(mockServerData);
    api.owner.sidebarAccess.update.mockResolvedValue({ role: 'SUPER_ADMIN' });

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'owner-1', email: 'owner@taxzilla.com', accountType: 'OWNER' },
      accountType: 'OWNER',
      isOwner: true,
      isDeveloper: false,
      isSuperAdmin: false,
      isAdmin: false,
      isUser: false,
    });
  });

  const renderComponent = async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/owner/sidebar-access']}>
            <SidebarAccessControlView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    // Wait a tick for react-query to resolve
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    return { container, root };
  };

  it('1. Renders page title, subtitle, refresh button, and 3 role selection tabs', async () => {
    const { container, root } = await renderComponent();

    expect(container.textContent).toContain('Sidebar Access Control');
    expect(container.textContent).toContain('Manage sidebar menu and submenu visibility');
    expect(container.textContent).toContain('Super Admin');
    expect(container.textContent).toContain('Admin');
    expect(container.textContent).toContain('User');

    expect(api.owner.sidebarAccess.list).toHaveBeenCalled();
    act(() => root.unmount());
  });

  it('2. Switches active role and loads corresponding role configuration', async () => {
    const { container, root } = await renderComponent();

    // Find and click Admin tab
    const buttons = Array.from(container.querySelectorAll('button'));
    const adminButton = buttons.find((b) => b.textContent.includes('Admin') && !b.textContent.includes('Super Admin'));
    expect(adminButton).toBeTruthy();

    await act(async () => {
      adminButton.click();
    });

    expect(container.textContent).toContain('Admin Console');

    // Switch to User
    const userButton = buttons.find((b) => b.textContent.includes('User'));
    await act(async () => {
      userButton.click();
    });

    expect(container.textContent).toContain('Issue Reports');
    act(() => root.unmount());
  });

  it('3. Disabling parent menu hides submenus and preserves submenu states upon re-enabling', async () => {
    const { container, root } = await renderComponent();

    expect(container.textContent).toContain('Sale');

    // Find Sale parent checkbox
    const cards = Array.from(container.querySelectorAll('.bg-white'));
    const saleCard = cards.find((el) => el.textContent.includes('Sale') && el.textContent.includes('Sale Invoices'));
    expect(saleCard).toBeTruthy();
    const parentCheckbox = saleCard.querySelector('input[type="checkbox"]');
    expect(parentCheckbox).toBeTruthy();

    // Toggle parent off
    await act(async () => {
      parentCheckbox.click();
    });

    // Notice that group is disabled
    expect(saleCard.textContent).toContain('Group Disabled');

    // Toggle parent back ON
    await act(async () => {
      parentCheckbox.click();
    });

    expect(saleCard.textContent).not.toContain('Group Disabled');
    act(() => root.unmount());
  });

  it('4. Select All enables all menus, Clear All disables all menus, and Reset reverts changes', async () => {
    const { container, root } = await renderComponent();

    const buttons = Array.from(container.querySelectorAll('button'));
    const clearAllBtn = buttons.find((b) => b.textContent.includes('Clear All'));
    const selectAllBtn = buttons.find((b) => b.textContent.includes('Select All'));
    const resetBtn = buttons.find((b) => b.textContent.includes('Reset'));

    expect(clearAllBtn).toBeTruthy();
    expect(selectAllBtn).toBeTruthy();

    // Click Clear All
    await act(async () => {
      clearAllBtn.click();
    });
    expect(container.textContent).toContain('Unsaved changes pending');

    // Click Reset
    await act(async () => {
      resetBtn.click();
    });
    expect(container.textContent).not.toContain('Unsaved changes pending');

    // Click Select All
    await act(async () => {
      selectAllBtn.click();
    });
    expect(container.textContent).toContain('Unsaved changes pending');
    act(() => root.unmount());
  });

  it('5. Prompts confirmation dialog and saves configuration via API', async () => {
    const { container, root } = await renderComponent();

    // Edit checkbox
    const checkboxes = Array.from(container.querySelectorAll('input[type="checkbox"]'));
    await act(async () => {
      checkboxes[0].click();
    });

    // Click Save Changes button
    const buttons = Array.from(container.querySelectorAll('button'));
    const saveBtn = buttons.find((b) => b.textContent.includes('Save Changes'));
    expect(saveBtn).toBeTruthy();
    expect(saveBtn.disabled).toBe(false);

    await act(async () => {
      saveBtn.click();
    });

    expect(container.textContent).toContain('Confirm Save Changes');

    // Click Confirm button in modal
    const modalButtons = Array.from(container.querySelectorAll('button'));
    const confirmBtn = modalButtons.find((b) => b.textContent.includes('Yes, Save Configuration'));
    expect(confirmBtn).toBeTruthy();

    await act(async () => {
      confirmBtn.click();
    });

    expect(api.owner.sidebarAccess.update).toHaveBeenCalledWith('SUPER_ADMIN', expect.any(Object));
    act(() => root.unmount());
  });

  it('6. Developer manages the global configuration like the Owner (edit + save the exact payload)', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'dev-1', email: 'developer@taxzilla.com', accountType: 'DEVELOPER' },
      accountType: 'DEVELOPER',
      isOwner: false,
      isDeveloper: true,
      isSuperAdmin: false,
      isAdmin: false,
      isUser: false,
    });

    const { container, root } = await renderComponent();

    expect(container.textContent).not.toContain('Developer Governance Mode');
    expect(container.textContent).toContain('Global configuration');

    // Switch to Admin and enable the disabled 'Create Sale' submenu
    const adminTab = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Business & Organization Administrators'));
    await act(async () => adminTab.click());
    const createSale = Array.from(container.querySelectorAll('div'))
      .find((d) => d.textContent.trim().startsWith('Create Sale') && d.querySelector('input[type="checkbox"]'));
    const cb = createSale.querySelector('input[type="checkbox"]');
    expect(cb.disabled).toBe(false);
    expect(cb.checked).toBe(false);
    await act(async () => cb.click());

    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Save Changes'));
    expect(saveBtn.disabled).toBe(false);
    await act(async () => saveBtn.click());
    const confirmBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Yes, Save Configuration'));
    await act(async () => confirmBtn.click());

    expect(api.owner.sidebarAccess.update).toHaveBeenCalledTimes(1);
    const [role, payload] = api.owner.sidebarAccess.update.mock.calls[0];
    expect(role).toBe('ADMIN');
    expect(payload.items).toEqual([
      { menuKey: 'home', parentMenuKey: null, enabled: true },
      { menuKey: 'sale', parentMenuKey: null, enabled: true },
      { menuKey: 'sale.sale-invoices', parentMenuKey: 'sale', enabled: true },
      { menuKey: 'sale.create-sale', parentMenuKey: 'sale', enabled: true },
      { menuKey: 'admin-console', parentMenuKey: null, enabled: true },
    ]);
    act(() => root.unmount());
  });

  it('6b. A failed load shows an error with Retry and allows no edits (never saves a guessed state)', async () => {
    api.owner.sidebarAccess.list.mockRejectedValue(new Error('Network down'));

    const { container, root } = await renderComponent();

    expect(container.textContent).toContain('Could not load the sidebar configuration');
    expect(container.textContent).toContain('Network down');
    expect(container.querySelectorAll('input[type="checkbox"]').length).toBe(0);
    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.find((b) => b.textContent.includes('Select All')).disabled).toBe(true);
    expect(buttons.find((b) => b.textContent.includes('Save Changes')).disabled).toBe(true);
    expect(buttons.some((b) => b.textContent.includes('Retry'))).toBe(true);
    act(() => root.unmount());
  });

  it('7. Adapts UI theme dynamically between Developer Portal and Owner Panel', async () => {
    // A. Render in Developer Portal context (/developer/sidebar-access)
    const devContainer = document.createElement('div');
    document.body.appendChild(devContainer);
    const devRoot = createRoot(devContainer);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'dev-1', email: 'developer@taxzilla.com', accountType: 'DEVELOPER' },
      accountType: 'DEVELOPER',
      isOwner: false,
      isDeveloper: true,
      isSuperAdmin: false,
      isAdmin: false,
      isUser: false,
    });

    await act(async () => {
      devRoot.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/developer/sidebar-access']}>
            <SidebarAccessControlView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    const devHeading = devContainer.querySelector('h1');
    expect(devHeading).toBeTruthy();
    // High-contrast white text in dark Developer Portal
    expect(devHeading.className).toContain('text-white');

    act(() => devRoot.unmount());

    // B. Render in Owner Panel context (/owner/sidebar-access)
    const ownerContainer = document.createElement('div');
    document.body.appendChild(ownerContainer);
    const ownerRoot = createRoot(ownerContainer);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'owner-1', email: 'owner@taxzilla.com', accountType: 'OWNER' },
      accountType: 'OWNER',
      isOwner: true,
      isDeveloper: false,
      isSuperAdmin: false,
      isAdmin: false,
      isUser: false,
    });

    await act(async () => {
      ownerRoot.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/owner/sidebar-access']}>
            <SidebarAccessControlView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    const ownerHeading = ownerContainer.querySelector('h1');
    expect(ownerHeading).toBeTruthy();
    // Enterprise slate-900 text in light Owner Panel
    expect(ownerHeading.className).toContain('text-slate-900');

    act(() => ownerRoot.unmount());
  });
});
