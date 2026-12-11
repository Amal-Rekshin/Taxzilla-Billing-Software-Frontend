// @vitest-environment jsdom
import React, { Suspense, act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ErrorBoundary from '../components/common/ErrorBoundary';
import OwnerLayout from '../components/views/owner/OwnerLayout';
import * as AuthContextModule from '../context/AuthContext';
import { authStore } from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../components/views/owner/OwnerNotificationBell', () => ({
  default: () => <div data-testid="mock-bell" />,
}));
vi.mock('../components/views/scheduler/useSchedulerPendingCount', () => ({
  default: () => 0,
}));

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 30));

describe('OwnerLayout persistent sidebar and in-area loading', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isAuthenticated: true,
      isOwner: true,
      isLoading: false,
      user: { name: 'Taxzilla Owner', email: 'owner@taxzilla.in', accountType: 'OWNER' },
    });
    vi.spyOn(authStore, 'getToken').mockReturnValue('token');
    vi.spyOn(authStore, 'isOwner').mockReturnValue(true);
    vi.spyOn(authStore, 'getAccountType').mockReturnValue('OWNER');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ name: 'Taxzilla Owner', email: 'owner@taxzilla.in', accountType: 'OWNER' });
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    vi.restoreAllMocks();
  });

  it('keeps sidebar mounted and preserves scroll across route navigation without triggering whole-page fallback', async () => {
    function DashboardStub() {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => navigate('/owner/audit')}>
          Go Audit
        </button>
      );
    }

    function AppShell() {
      const location = useLocation();
      return (
        <ErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<div data-testid="outer-fallback">Whole Page Loader</div>}>
            <Routes>
              <Route path="/owner" element={<OwnerLayout />}>
                <Route path="dashboard" element={<DashboardStub />} />
                <Route path="audit" element={<div data-testid="audit-loaded">Loaded Audit</div>} />
              </Route>
            </Routes>
          </Suspense>
        </ErrorBoundary>
      );
    }

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/dashboard']}>
          <AppShell />
        </MemoryRouter>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    const nav = container.querySelector('nav[aria-label="Owner panel navigation"]');
    expect(nav).not.toBeNull();
    nav.scrollTop = 320;

    const goBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Go Audit');
    await act(async () => {
      goBtn.click();
    });
    await act(async () => {
      await flushPromises();
    });

    // Sidebar DOM node stayed mounted and did NOT jump back to scrollTop = 0
    const sameNav = container.querySelector('nav[aria-label="Owner panel navigation"]');
    expect(sameNav).toBe(nav);
    expect(sameNav.scrollTop).toBe(320);
    expect(container.querySelector('[data-testid="audit-loaded"]')).not.toBeNull();
  });

  it('renders lazy child route Suspense fallback inside <main> instead of replacing the whole page', async () => {
    let resolveLazy;
    const LazyAuditPage = React.lazy(
      () =>
        new Promise((resolve) => {
          resolveLazy = () => resolve({ default: () => <div data-testid="audit-loaded">Loaded Audit</div> });
        })
    );

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/owner/audit']}>
          <Suspense fallback={<div data-testid="outer-fallback">Whole Page Loader</div>}>
            <Routes>
              <Route path="/owner" element={<OwnerLayout />}>
                <Route path="audit" element={<LazyAuditPage />} />
              </Route>
            </Routes>
          </Suspense>
        </MemoryRouter>
      );
    });
    await act(async () => {
      await flushPromises();
    });

    // Outer fallback is NOT rendered; sidebar remains visible while in-area loader shows inside <main>
    expect(container.querySelector('[data-testid="outer-fallback"]')).toBeNull();
    expect(container.querySelector('nav[aria-label="Owner panel navigation"]')).not.toBeNull();
    expect(container.querySelector('main')?.textContent).toContain('Loading view...');

    await act(async () => {
      resolveLazy();
      await flushPromises();
    });
    expect(container.querySelector('[data-testid="audit-loaded"]')).not.toBeNull();
  });
});
