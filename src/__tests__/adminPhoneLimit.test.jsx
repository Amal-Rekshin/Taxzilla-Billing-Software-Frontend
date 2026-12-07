// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperOwnersView from '../components/views/developer/DeveloperOwnersView';
import AdminListView from '../components/views/superadmin/AdminListView';
import api, { authStore } from '../services/api';

describe('Admin & Developer Phone Limit and Validation', () => {
  let queryClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    authStore.clear();

    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });

    authStore.setToken('mock-token');
    authStore.setUser({
      id: 'super-admin-uuid',
      name: 'Rekx Technologies',
      email: 'amalrekshin@gmail.com',
      role: 'ROLE_SUPER_ADMIN',
      accountType: 'SUPER_ADMIN',
    });
  });

  const changeInput = (input, val) => {
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    ).set;
    nativeSetter.call(input, val);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  it('restricts Admin Phone input in Create Administrator modal to 10 digits', async () => {
    vi.spyOn(api.super.admins, 'list').mockResolvedValue({
      content: [
        {
          orgId: 'org-123',
          orgName: 'Acme Corp',
          orgCode: 'ACM001',
          adminCount: 1,
          userCount: 3,
        },
      ],
    });

    if (api.super?.admins?.getOrg) {
      vi.spyOn(api.super.admins, 'getOrg').mockResolvedValue({
        id: 'org-123',
        name: 'Acme Corp',
        orgCode: 'ACM001',
        members: [],
        firms: [],
      });
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <BrowserRouter>
          <QueryClientProvider client={queryClient}>
            <AdminListView />
          </QueryClientProvider>
        </BrowserRouter>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    // Click "New Admin" button to open the Create Administrator modal
    const buttons = Array.from(container.querySelectorAll('button'));
    const newAdminBtn = buttons.find((btn) => btn.textContent?.includes('New Admin'));
    expect(newAdminBtn).toBeDefined();

    await act(async () => {
      newAdminBtn.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    // Modal title "Create New Administrator" should now be in document
    expect(container.textContent).toContain('Create New Administrator');

    // Locate the Admin Phone input field
    const inputs = Array.from(container.querySelectorAll('input'));
    const phoneInput = inputs.find(
      (inp) =>
        inp.placeholder?.includes('9876543210') ||
        inp.placeholder?.includes('+91') ||
        inp.type === 'tel'
    );
    expect(phoneInput).toBeDefined();

    // Type 21 digits: 734934385334353453534
    await act(async () => {
      changeInput(phoneInput, '734934385334353453534');
    });

    // Must be sliced to exactly 10 digits
    expect(phoneInput.value).toBe('7349343853');
    expect(phoneInput.value.length).toBe(10);
    expect(phoneInput.maxLength).toBe(10);
    expect(container.textContent).toContain('10/10 digits');

    // With +91 prefix
    await act(async () => {
      changeInput(phoneInput, '+9198765432109999');
    });
    expect(phoneInput.value).toBe('+919876543210');
    expect(phoneInput.value.length).toBe(13);
    expect(phoneInput.maxLength).toBe(13);

    act(() => root.unmount());
    container.remove();
  });

  it('restricts Developer Portal owner phone input to 10 digits', async () => {
    vi.spyOn(api.dev.owners, 'list').mockResolvedValue({
      content: [],
      total: 0,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <DeveloperOwnersView />
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 60));
    });

    // Open add owner drawer with "Create OWNER" button
    const buttons = Array.from(container.querySelectorAll('button'));
    const addBtn = buttons.find((btn) => btn.textContent?.includes('Create OWNER'));
    expect(addBtn).toBeDefined();

    await act(async () => {
      addBtn.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    const phoneInput = container.querySelector('#owner-phone');
    expect(phoneInput).toBeDefined();

    // Type 15 digits -> restricted to 10 digits
    await act(async () => {
      changeInput(phoneInput, '987654321055555');
    });
    expect(phoneInput.value).toBe('9876543210');
    expect(phoneInput.value.length).toBe(10);
    expect(phoneInput.maxLength).toBe(10);
    expect(container.textContent).toContain('10/10 digits');

    // With +91
    await act(async () => {
      changeInput(phoneInput, '+91 98765 43210 999');
    });
    expect(phoneInput.value).toBe('+919876543210');
    expect(phoneInput.value.length).toBe(13);
    expect(phoneInput.maxLength).toBe(13);

    act(() => root.unmount());
    container.remove();
  });
});
