// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerAccountSecurityView from '../components/views/owner/OwnerAccountSecurityView';
import OwnerLayout from '../components/views/owner/OwnerLayout';
import api, { authStore } from '../services/api';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'owner-uuid-1',
      name: 'Taxzilla Owner',
      email: 'owner@taxzilla.in',
      accountType: 'OWNER',
      role: 'ROLE_OWNER',
      tokenVersion: 1,
    },
    isAuthenticated: true,
    isOwner: true,
    isDeveloper: false,
    isSuperAdmin: false,
    logout: vi.fn(),
  }),
}));

describe('Step 1: Owner Shell, Sign-In, Sessions', () => {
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

  it('renders OwnerLayout with header notification bell, account dropdown, and sidebar groups', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('mock-owner-token');
    vi.spyOn(authStore, 'isOwner').mockReturnValue(true);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/owner/dashboard']}>
            <Routes>
              <Route path="/owner" element={<OwnerLayout />}>
                <Route path="dashboard" element={<div data-testid="owner-content">DASHBOARD CONTENT</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    expect(container.textContent).toContain('Owner Panel');
    expect(container.textContent).toContain('Platform Owner Console');
    expect(container.textContent).toContain('Overview');
    expect(container.textContent).toContain('Super Admins');
    expect(container.textContent).toContain('Access control');
    expect(container.textContent).toContain('Platform business');
    expect(container.textContent).toContain('Oversight');
    expect(container.textContent).toContain('Settings');

    // Header notification bell
    const bellBtn = container.querySelector('button[aria-label="Notifications"]');
    expect(bellBtn).toBeTruthy();

    act(() => root.unmount());
    container.remove();
  });

  it('renders OwnerAccountSecurityView with sessions list and revocation buttons', async () => {
    const mockSessions = [
      {
        id: 'sess-1',
        device: 'Chrome on macOS',
        userAgent: 'Mozilla/5.0 Mac',
        ip: '192.168.1.50',
        createdAt: '2026-11-13T10:00:00Z',
        lastUsedAt: '2026-11-13T14:45:00Z',
        isCurrent: true,
        revoked: false,
      },
      {
        id: 'sess-2',
        device: 'Safari on iOS',
        userAgent: 'Mozilla/5.0 iPhone',
        ip: '10.0.0.12',
        createdAt: '2026-11-12T08:00:00Z',
        lastUsedAt: '2026-11-13T12:00:00Z',
        isCurrent: false,
        revoked: false,
      },
    ];

    vi.spyOn(api.sessions, 'list').mockResolvedValue(mockSessions);
    const revokeSpy = vi.spyOn(api.sessions, 'revoke').mockResolvedValue({ message: 'Session revoked' });
    const revokeOthersSpy = vi.spyOn(api.sessions, 'revokeOthers').mockResolvedValue({ revokedCount: 1 });
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <OwnerAccountSecurityView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(container.textContent).toContain('My Account & Security');
    expect(container.textContent).toContain('Active Login Sessions');
    expect(container.textContent).toContain('Chrome on macOS');
    expect(container.textContent).toContain('Current Device');
    expect(container.textContent).toContain('Safari on iOS');
    expect(container.textContent).toContain('192.168.1.50');
    expect(container.textContent).toContain('10.0.0.12');

    // Find the revoke button for sess-2
    const revokeButtons = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.textContent.trim() === 'Revoke'
    );
    expect(revokeButtons.length).toBe(1);

    await act(async () => {
      revokeButtons[0].click();
    });
    expect(revokeSpy).toHaveBeenCalledWith('sess-2');

    // Find "Sign out other devices" button
    const revokeOthersBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Sign out other devices')
    );
    expect(revokeOthersBtn).toBeTruthy();

    await act(async () => {
      revokeOthersBtn.click();
    });
    expect(revokeOthersSpy).toHaveBeenCalled();

    act(() => root.unmount());
    container.remove();
  });
});
