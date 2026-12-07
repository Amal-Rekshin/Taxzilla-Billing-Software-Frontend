// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperLayout from '../components/views/developer/DeveloperLayout';
import OwnerLayout from '../components/views/owner/OwnerLayout';
import { authStore } from '../services/api';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'mock-user-1',
      name: 'Test Administrator',
      email: 'admin@taxzilla.in',
      accountType: 'DEVELOPER',
      role: 'ROLE_DEVELOPER',
    },
    isAuthenticated: true,
    isOwner: true,
    isDeveloper: true,
    isSuperAdmin: false,
    logout: vi.fn(),
    requestLogout: vi.fn(),
  }),
}));

describe('Owner & Developer Sidebar Collapse/Open Actions', () => {
  let queryClient;
  let container;
  let root;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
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
  });

  it('OwnerLayout toggles sidebar between expanded and collapsed states and persists to localStorage', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('mock-token');
    vi.spyOn(authStore, 'isOwner').mockReturnValue(true);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/owner/dashboard']}>
            <Routes>
              <Route path="/owner" element={<OwnerLayout />}>
                <Route path="dashboard" element={<div>OWNER DASHBOARD</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    const aside = container.querySelector('aside');
    expect(aside).not.toBeNull();
    // Default is expanded (contains lg:w-64)
    expect(aside.className).toContain('lg:w-64');

    // Find desktop collapse button
    const collapseBtn = container.querySelector('header button[title="Collapse sidebar"]');
    expect(collapseBtn).not.toBeNull();

    // Click collapse
    await act(async () => {
      collapseBtn.click();
    });

    // Now aside should be collapsed (contains lg:w-20)
    expect(aside.className).toContain('lg:w-20');
    expect(localStorage.getItem('taxzilla_owner_sidebar_collapsed')).toBe('true');

    // Click expand
    const expandBtn = container.querySelector('header button[title="Expand sidebar"]');
    expect(expandBtn).not.toBeNull();
    await act(async () => {
      expandBtn.click();
    });

    expect(aside.className).toContain('lg:w-64');
    expect(localStorage.getItem('taxzilla_owner_sidebar_collapsed')).toBe('false');
  });

  it('OwnerLayout opens and closes mobile drawer on mobile toggle button click', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('mock-token');
    vi.spyOn(authStore, 'isOwner').mockReturnValue(true);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/owner/dashboard']}>
            <Routes>
              <Route path="/owner" element={<OwnerLayout />}>
                <Route path="dashboard" element={<div>OWNER DASHBOARD</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    const aside = container.querySelector('aside');
    // Initially closed on mobile (-translate-x-full)
    expect(aside.className).toContain('-translate-x-full');

    // Find mobile menu toggle button
    const mobileToggle = container.querySelector('header button[title="Open Navigation Menu"]');
    expect(mobileToggle).not.toBeNull();

    // Click to open mobile drawer
    await act(async () => {
      mobileToggle.click();
    });

    // Aside is now open (translate-x-0)
    expect(aside.className).toContain('translate-x-0');

    // Backdrop overlay is rendered
    const backdrop = container.querySelector('div[aria-label="Close sidebar overlay"]');
    expect(backdrop).not.toBeNull();

    // Clicking backdrop closes drawer
    await act(async () => {
      backdrop.click();
    });

    expect(aside.className).toContain('-translate-x-full');
  });

  it('DeveloperLayout toggles sidebar between expanded and collapsed states and persists to localStorage', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('mock-token');
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(true);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/developer/dashboard']}>
            <Routes>
              <Route path="/developer" element={<DeveloperLayout />}>
                <Route path="dashboard" element={<div>DEV DASHBOARD</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    const aside = container.querySelector('aside');
    expect(aside).not.toBeNull();
    // Default is expanded
    expect(aside.className).toContain('lg:w-64');

    // Find header collapse button
    const collapseBtn = container.querySelector('header button[title="Collapse sidebar"]');
    expect(collapseBtn).not.toBeNull();

    // Click collapse
    await act(async () => {
      collapseBtn.click();
    });

    expect(aside.className).toContain('lg:w-20');
    expect(localStorage.getItem('taxzilla_dev_sidebar_collapsed')).toBe('true');

    // Click expand
    const expandBtn = container.querySelector('header button[title="Expand sidebar"]');
    expect(expandBtn).not.toBeNull();
    await act(async () => {
      expandBtn.click();
    });

    expect(aside.className).toContain('lg:w-64');
    expect(localStorage.getItem('taxzilla_dev_sidebar_collapsed')).toBe('false');
  });

  it('DeveloperLayout opens and closes mobile drawer on mobile toggle button click', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('mock-token');
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(true);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/developer/dashboard']}>
            <Routes>
              <Route path="/developer" element={<DeveloperLayout />}>
                <Route path="dashboard" element={<div>DEV DASHBOARD</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    const aside = container.querySelector('aside');
    expect(aside.className).toContain('-translate-x-full');

    const mobileToggle = container.querySelector('header button[title="Open Navigation Menu"]');
    expect(mobileToggle).not.toBeNull();

    await act(async () => {
      mobileToggle.click();
    });

    expect(aside.className).toContain('translate-x-0');

    // Close via sidebar close button
    const closeBtn = aside.querySelector('button[title="Close sidebar"]');
    expect(closeBtn).not.toBeNull();

    await act(async () => {
      closeBtn.click();
    });

    expect(aside.className).toContain('-translate-x-full');
  });
});
