// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperOwnersView from '../components/views/developer/DeveloperOwnersView';
import api, { authStore } from '../services/api';

describe('Developer Owners Creation & Step-Up Authentication Flow', () => {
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

    authStore.setToken('mock-developer-jwt');
    authStore.setRefreshToken('mock-developer-refresh-token');
    authStore.setUser({
      id: 'dev-user-uuid',
      name: 'Platform Developer',
      email: 'developer@taxzilla.in',
      role: 'ROLE_DEVELOPER',
      accountType: 'DEVELOPER',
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

  it('successfully creates OWNER account with step-up verification without authentication required error', async () => {
    vi.spyOn(api.dev.owners, 'list').mockResolvedValue({
      content: [],
      total: 0,
    });

    const stepUpSpy = vi.spyOn(api.auth, 'stepUp').mockResolvedValue({
      stepUpToken: 'valid-step-up-token-12345',
      expiresInSeconds: 300,
    });

    const createSpy = vi.spyOn(api.dev.owners, 'create').mockResolvedValue({
      id: 'new-owner-uuid',
      name: 'Rahuman',
      email: 'rahumantaxzilla@gmail.com',
      accountType: 'OWNER',
      status: 'PENDING_SETUP',
      setupLink: '/setup-password?token=mock-token',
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
      await new Promise((r) => setTimeout(r, 40));
    });

    // Click "Create OWNER" button to open the drawer
    const buttons = Array.from(container.querySelectorAll('button'));
    const createBtn = buttons.find((btn) => btn.textContent?.includes('Create OWNER'));
    expect(createBtn).toBeDefined();

    await act(async () => {
      createBtn.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    // Fill in form inputs
    const nameInput = container.querySelector('#owner-name');
    const emailInput = container.querySelector('#owner-email');
    const phoneInput = container.querySelector('#owner-phone');
    const stepUpInput = container.querySelector('#owner-stepup');

    expect(nameInput).toBeDefined();
    expect(emailInput).toBeDefined();
    expect(stepUpInput).toBeDefined();

    await act(async () => {
      changeInput(nameInput, 'Rahuman');
      changeInput(emailInput, 'rahumantaxzilla@gmail.com');
      changeInput(phoneInput, '4697389444');
      changeInput(stepUpInput, 'Admin@12345');
    });

    // Submit form
    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(stepUpSpy).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'Admin@12345' }),
      expect.anything()
    );
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Rahuman',
        email: 'rahumantaxzilla@gmail.com',
        phone: '4697389444',
      }),
      'valid-step-up-token-12345'
    );

    // Verify success result is rendered in the drawer
    expect(container.textContent).toContain('OWNER account successfully created!');
    expect(container.textContent).toContain('/setup-password?token=mock-token');

    act(() => root.unmount());
    container.remove();
  });

  it('displays descriptive error when step-up verification fails and preserves session', async () => {
    vi.spyOn(api.dev.owners, 'list').mockResolvedValue({
      content: [],
      total: 0,
    });

    vi.spyOn(api.auth, 'stepUp').mockRejectedValue(new Error('Invalid password'));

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
      await new Promise((r) => setTimeout(r, 40));
    });

    const buttons = Array.from(container.querySelectorAll('button'));
    const createBtn = buttons.find((btn) => btn.textContent?.includes('Create OWNER'));
    await act(async () => {
      createBtn.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    const nameInput = container.querySelector('#owner-name');
    const emailInput = container.querySelector('#owner-email');
    const stepUpInput = container.querySelector('#owner-stepup');

    await act(async () => {
      changeInput(nameInput, 'Rahuman');
      changeInput(emailInput, 'rahumantaxzilla@gmail.com');
      changeInput(stepUpInput, 'WrongPassword123');
    });

    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    // Displays the actual error from stepUp
    expect(container.textContent).toContain('Invalid password');
    // Session is NOT wiped
    expect(authStore.getToken()).toBe('mock-developer-jwt');

    act(() => root.unmount());
    container.remove();
  });

  it('toggles password visibility with eye button', async () => {
    vi.spyOn(api.dev.owners, 'list').mockResolvedValue({ content: [], total: 0 });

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
      await new Promise((r) => setTimeout(r, 40));
    });

    const createBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Create OWNER'));
    await act(async () => {
      createBtn.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    const stepUpInput = container.querySelector('#owner-stepup');
    expect(stepUpInput.type).toBe('password');

    const toggleBtn = container.querySelector('button[aria-label="Show password"]');
    expect(toggleBtn).toBeDefined();

    await act(async () => {
      toggleBtn.click();
    });

    expect(stepUpInput.type).toBe('text');

    act(() => root.unmount());
    container.remove();
  });
});
