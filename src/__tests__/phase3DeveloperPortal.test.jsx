// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperDashboardView from '../components/views/developer/DeveloperDashboardView';
import DeveloperLayout from '../components/views/developer/DeveloperLayout';
import DeveloperLoginView from '../components/views/developer/DeveloperLoginView';
import api, { authStore } from '../services/api';

describe('Phase 3: Developer Portal Shell, Login, and Accounts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    authStore.clear(true);
  });

  it('redirects non-developer users from /developer/* to /developer/login', async () => {
    authStore.setUser({ email: 'user@taxzilla.in', accountType: 'USER', role: 'ROLE_USER' });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter initialEntries={['/developer/dashboard']}>
            <Routes>
              <Route path="/developer/login" element={<DeveloperLoginView />} />
              <Route path="/developer" element={<DeveloperLayout />}>
                <Route path="dashboard" element={<DeveloperDashboardView />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    expect(container.textContent).toContain('Developer Portal Sign In');
    expect(container.textContent).not.toContain('Developer Overview');

    await act(async () => { root.unmount(); });
    container.remove();
  });

  it('renders DeveloperDashboardView with role counts and /api/public/health for DEVELOPER', async () => {
    vi.spyOn(api.dev, 'dashboard').mockResolvedValue({
      owners: 2,
      superAdmins: 5,
      admins: 18,
      users: 74,
    });
    vi.spyOn(api.public, 'health').mockResolvedValue({
      status: 'UP',
      timestamp: '2026-11-12T10:00:00Z',
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter>
            <DeveloperDashboardView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });

    expect(container.textContent).toContain('Developer Overview');
    expect(container.textContent).toContain('Owners (Level 2)');
    expect(container.textContent).toContain('74');
    expect(container.textContent).toContain('UP');

    await act(async () => { root.unmount(); });
    container.remove();
  });

  it('handles Auto-refresh controls (Off, 15s, 30s, 60s) and manual refresh in DeveloperDashboardView', async () => {
    const dashboardSpy = vi.spyOn(api.dev, 'dashboard').mockResolvedValue({
      owners: 54,
      superAdmins: 77,
      admins: 61,
      users: 2,
    });
    vi.spyOn(api.public, 'health').mockResolvedValue({ status: 'UP' });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter>
            <DeveloperDashboardView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });

    expect(container.textContent).toContain('Auto-refresh');
    expect(container.textContent).toContain('Refresh');

    // Click '15s' option
    const btn15s = container.querySelector('[data-testid="auto-refresh-15s"]');
    expect(btn15s).toBeTruthy();
    await act(async () => {
      btn15s.click();
    });
    expect(container.textContent).toContain('15s');

    // Click 'Off' option
    const btnOff = container.querySelector('[data-testid="auto-refresh-off"]');
    expect(btnOff).toBeTruthy();
    await act(async () => {
      btnOff.click();
    });
    expect(container.querySelector('[data-testid="auto-refresh-off"]').className).toContain('bg-violet-600');

    // Click manual Refresh button
    const refreshBtn = container.querySelector('[data-testid="dev-refresh-all-btn"]');
    expect(refreshBtn).toBeTruthy();
    const callCountBefore = dashboardSpy.mock.calls.length;
    await act(async () => {
      refreshBtn.click();
    });
    expect(dashboardSpy.mock.calls.length).toBeGreaterThanOrEqual(callCountBefore + 1);

    await act(async () => { root.unmount(); });
    container.remove();
  });
});
