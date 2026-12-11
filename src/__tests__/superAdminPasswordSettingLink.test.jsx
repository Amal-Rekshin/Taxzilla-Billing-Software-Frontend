// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerSuperAdminsView from '../components/views/owner/OwnerSuperAdminsView';
import { resolveFrontendLink } from '../config/env';
import api from '../services/api';

describe('Super Admin Password Setting Link Modal', () => {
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

  it('displays the password setting link modal with copy button upon Super Admin creation', async () => {
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      items: [],
      totalElements: 0,
      totalPages: 1,
    });
    vi.spyOn(api.owner.templates, 'list').mockResolvedValue([]);
    const stepUpSpy = vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'tok-mock-stepup' });
    const createSpy = vi.spyOn(api.owner.superAdmins, 'create').mockResolvedValue({
      id: 'mock-sa-uuid-1',
      name: 'Priya Sharma',
      email: 'priya.sa@taxzilla.in',
      phone: '9876543210',
      status: 'ACTIVE',
      passwordSettingLink: 'http://localhost:5173/setup-password?token=mocktoken123456789',
      setupLink: 'http://localhost:5173/setup?token=mocktoken123456789',
      rawToken: 'mocktoken123456789',
      expiresAt: '2026-11-22T10:00:00Z',
    });

    const writeTextMock = vi.fn().mockResolvedValue();
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <OwnerSuperAdminsView />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    // Open creation drawer
    const newBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('New Super Admin')
    );
    expect(newBtn).toBeTruthy();

    await act(async () => {
      newBtn.click();
    });

    const drawer = container.querySelector('[data-testid="create-super-admin-drawer"]');
    expect(drawer).toBeTruthy();

    const inputs = drawer.querySelectorAll('input');
    await act(async () => {
      changeInput(inputs[0], 'Priya Sharma');
      changeInput(inputs[1], 'priya.sa@taxzilla.in');
      changeInput(inputs[2], '9876543210');
      changeInput(inputs[inputs.length - 1], 'OwnerSecretPass!');
    });

    // Submit form
    const form = drawer.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    });

    expect(stepUpSpy).toHaveBeenCalledWith({ password: 'OwnerSecretPass!' });
    expect(createSpy).toHaveBeenCalled();

    // Verify Password Setting Link Modal appears
    const setupModal = container.querySelector('[data-testid="setup-link-modal"]');
    expect(setupModal).toBeTruthy();
    expect(setupModal.textContent).toContain('Super Admin Provisioned Successfully');
    expect(setupModal.textContent).toContain('Priya Sharma');
    expect(setupModal.textContent).toContain('Password Setting Link');

    const linkInput = setupModal.querySelector('[data-testid="password-setting-link-input"]');
    expect(linkInput).toBeTruthy();
    expect(linkInput.value).toBe('http://localhost:5173/setup-password?token=mocktoken123456789');

    // Click Copy button
    const copyBtn = setupModal.querySelector('[data-testid="copy-password-setting-link-btn"]');
    expect(copyBtn).toBeTruthy();

    await act(async () => {
      copyBtn.click();
    });

    expect(writeTextMock).toHaveBeenCalledWith('http://localhost:5173/setup-password?token=mocktoken123456789');
    expect(copyBtn.textContent).toContain('Copied!');

    act(() => root.unmount());
    container.remove();
  });

  it('uses hosted VITE_FRONTEND_URL from env instead of localhost when rewriting reset links', () => {
    vi.stubEnv('VITE_FRONTEND_URL', 'https://billing.taxzilla.in/');
    try {
      expect(resolveFrontendLink('http://localhost:5173/reset-password?token=abc123')).toBe(
        'https://billing.taxzilla.in/reset-password?token=abc123'
      );
      expect(resolveFrontendLink('/setup-password?token=xyz999')).toBe(
        'https://billing.taxzilla.in/setup-password?token=xyz999'
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
