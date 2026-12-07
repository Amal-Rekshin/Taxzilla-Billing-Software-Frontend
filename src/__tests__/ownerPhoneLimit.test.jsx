// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerAccountSecurityView from '../components/views/owner/OwnerAccountSecurityView';
import { AuthProvider } from '../context/AuthContext';
import api, { authStore } from '../services/api';

describe('Owner Contact Phone Limit & Validation', () => {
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

    authStore.setUser({
      id: 'owner-uuid-1',
      name: 'Taxzilla Owner',
      email: 'owner@taxzilla.in',
      phone: '',
      role: 'ROLE_OWNER',
      accountType: 'OWNER',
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

  it('restricts phone input to maximum 10 digits and formats correctly', async () => {
    vi.spyOn(api.me, 'getProfile').mockResolvedValue({
      name: 'Taxzilla Owner',
      email: 'owner@taxzilla.in',
      phone: '',
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <AuthProvider>
          <QueryClientProvider client={queryClient}>
            <OwnerAccountSecurityView />
          </QueryClientProvider>
        </AuthProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // Find the Contact Phone input
    const inputs = container.querySelectorAll('input');
    const phoneInput = Array.from(inputs).find((inp) =>
      inp.placeholder?.includes('9876543210') || inp.type === 'tel'
    );
    expect(phoneInput).toBeDefined();

    // Type the 21-digit string from the user screenshot: 734934385334353453534
    await act(async () => {
      changeInput(phoneInput, '734934385334353453534');
    });

    // Must be sliced to exactly 10 digits
    expect(phoneInput.value).toBe('7349343853');
    expect(phoneInput.value.length).toBe(10);
    expect(phoneInput.maxLength).toBe(10);

    // Limit counter must show 10/10 digits
    expect(container.textContent).toContain('10/10 digits');

    act(() => root.unmount());
    container.remove();
  });

  it('rejects incomplete phone numbers on Save Profile', async () => {
    vi.spyOn(api.me, 'getProfile').mockResolvedValue({
      name: 'Taxzilla Owner',
      email: 'owner@taxzilla.in',
      phone: '',
    });
    const updateSpy = vi.spyOn(api.me, 'updateProfile').mockResolvedValue({});

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <AuthProvider>
          <QueryClientProvider client={queryClient}>
            <OwnerAccountSecurityView />
          </QueryClientProvider>
        </AuthProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    const inputs = container.querySelectorAll('input');
    const phoneInput = Array.from(inputs).find((inp) =>
      inp.placeholder?.includes('9876543210') || inp.type === 'tel'
    );

    // Type incomplete 5-digit phone
    await act(async () => {
      changeInput(phoneInput, '73493');
    });

    // Click Save Profile
    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Save Profile')
    );

    await act(async () => {
      saveBtn.click();
    });

    // Should NOT have called updateProfile
    expect(updateSpy).not.toHaveBeenCalled();

    // Feedback error must be displayed
    expect(container.textContent).toContain('Phone number must be a valid 10-digit mobile number');

    act(() => root.unmount());
    container.remove();
  });

  it('allows saving valid 10-digit phone number', async () => {
    vi.spyOn(api.me, 'getProfile').mockResolvedValue({
      name: 'Taxzilla Owner',
      email: 'owner@taxzilla.in',
      phone: '',
    });
    const updateSpy = vi.spyOn(api.me, 'updateProfile').mockResolvedValue({
      id: 'owner-uuid-1',
      name: 'Taxzilla Owner',
      phone: '7349343853',
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <AuthProvider>
          <QueryClientProvider client={queryClient}>
            <OwnerAccountSecurityView />
          </QueryClientProvider>
        </AuthProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    const inputs = container.querySelectorAll('input');
    const phoneInput = Array.from(inputs).find((inp) =>
      inp.placeholder?.includes('9876543210') || inp.type === 'tel'
    );

    await act(async () => {
      changeInput(phoneInput, '7349343853');
    });

    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Save Profile')
    );

    await act(async () => {
      saveBtn.click();
    });

    expect(updateSpy).toHaveBeenCalledWith({
      name: 'Taxzilla Owner',
      phone: '7349343853',
    });

    act(() => root.unmount());
    container.remove();
  });
});
