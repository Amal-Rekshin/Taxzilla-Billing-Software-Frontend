// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperEmergencyControlsView from '../components/views/developer/DeveloperEmergencyControlsView';
import DeveloperLayout from '../components/views/developer/DeveloperLayout';
import OwnerLayout from '../components/views/owner/OwnerLayout';
import api, { authStore } from '../services/api';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u-admin', accountType: 'ADMIN', permissionCodes: [] },
    isAuthenticated: true,
    isOwner: false,
    isDeveloper: false,
    isSuperAdmin: false,
    permissionCodes: new Set(),
  }),
}));

describe('Phase 10: Frontend Role Guards, Step-Up Dialogs & View-As Banner', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('redirects non-OWNER away from /owner and non-DEVELOPER away from /developer', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('token');
    vi.spyOn(authStore, 'isOwner').mockReturnValue(false);
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(false);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/dashboard']}>
          <Routes>
            <Route path="/owner" element={<OwnerLayout />}>
              <Route path="dashboard" element={<div>OWNER_SECRET</div>} />
            </Route>
            <Route path="/login" element={<div>LOGIN_REDIRECT</div>} />
          </Routes>
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('LOGIN_REDIRECT');
    expect(container.textContent).not.toContain('OWNER_SECRET');

    const container2 = document.createElement('div');
    document.body.appendChild(container2);
    const root2 = createRoot(container2);

    await act(async () => {
      root2.render(
        <MemoryRouter initialEntries={['/developer/dashboard']}>
          <Routes>
            <Route path="/developer" element={<DeveloperLayout />}>
              <Route path="dashboard" element={<div>DEV_SECRET</div>} />
            </Route>
            <Route path="/developer/login" element={<div>DEV_LOGIN_REDIRECT</div>} />
          </Routes>
        </MemoryRouter>
      );
    });

    expect(container2.textContent).toContain('DEV_LOGIN_REDIRECT');
    expect(container2.textContent).not.toContain('DEV_SECRET');

    act(() => {
      root.unmount();
      root2.unmount();
    });
    container.remove();
    container2.remove();
  });

  it('opens step-up and typed-confirmation modal on Emergency Controls', async () => {
    vi.spyOn(api.dev.controls, 'get').mockResolvedValue({
      maintenanceMode: false,
      readOnlyMode: false,
      jobsPaused: false,
      notificationsPaused: false,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperEmergencyControlsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    const btn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Turn On Global Read-Only Mode')
    );
    expect(btn).toBeTruthy();

    await act(async () => {
      btn.click();
    });

    expect(container.textContent).toContain('Step-Up Password');
    expect(container.textContent).toContain('READ_ONLY');

    act(() => root.unmount());
    container.remove();
  });
});
