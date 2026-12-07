// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import SignOutConfirmModal from '../components/common/SignOutConfirmModal';
import Sidebar from '../components/Sidebar';
import DeveloperLayout from '../components/views/developer/DeveloperLayout';
import OwnerLayout from '../components/views/owner/OwnerLayout';
import api, { authStore } from '../services/api';

let mockAuth = {
  user: null,
  isAuthenticated: false,
  isDeveloper: false,
  isOwner: false,
  isSuperAdmin: false,
  isAdmin: false,
  accountType: 'USER',
  permissionCodes: new Set(),
  hasMenuAccess: () => true,
  refreshMe: vi.fn(),
  logout: vi.fn(),
  requestLogout: vi.fn(() => {
    window.dispatchEvent(new CustomEvent('taxzilla_request_logout'));
  }),
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuth,
  AuthProvider: ({ children }) => <div>{children}</div>,
}));

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="current-location">{location.pathname}</div>;
}

describe('Sign Out Confirmation Modal and Sign-In Page Redirection', () => {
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

  it('renders SignOutConfirmModal with correct title, description, and action buttons', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    act(() => {
      root.render(
        <SignOutConfirmModal
          isOpen={true}
          onConfirm={onConfirm}
          onCancel={onCancel}
          isLoggingOut={false}
        />
      );
    });

    const modal = container.querySelector('[data-testid="signout-confirm-modal"]');
    expect(modal).not.toBeNull();
    expect(container.textContent).toContain('Sign Out Confirmation');
    expect(container.textContent).toContain('Are you sure you want to sign out');
    expect(container.textContent).toContain('Cancel');
    expect(container.textContent).toContain('Yes, Sign Out');

    // Click Cancel
    const cancelBtn = container.querySelector('[data-testid="signout-modal-cancel-btn"]');
    act(() => {
      cancelBtn.click();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Click Confirm
    const confirmBtn = container.querySelector('[data-testid="signout-modal-confirm-btn"]');
    act(() => {
      confirmBtn.click();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('closes SignOutConfirmModal on backdrop click and Escape key', () => {
    const onCancel = vi.fn();

    act(() => {
      root.render(
        <SignOutConfirmModal
          isOpen={true}
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />
      );
    });

    // Click backdrop
    const backdrop = container.querySelector('[data-testid="signout-modal-backdrop"]');
    act(() => {
      backdrop.click();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Press Escape
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('Sidebar signout button dispatches request logout event and opens modal', async () => {
    const listener = vi.fn();
    window.addEventListener('taxzilla_request_logout', listener);

    act(() => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <Sidebar activeRoute="home" setActiveRoute={vi.fn()} />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    const signOutBtn = container.querySelector('[data-testid="sidebar-signout-btn"], [data-testid="sidebar-signout-btn-collapsed"]');
    expect(signOutBtn).not.toBeNull();

    act(() => {
      signOutBtn.click();
    });

    expect(listener).toHaveBeenCalled();
    window.removeEventListener('taxzilla_request_logout', listener);
  });

  it('OwnerLayout signout button dispatches request logout event without directly terminating session', async () => {
    const ownerUser = { id: 'owner-1', email: 'owner@taxzilla.in', accountType: 'OWNER', role: 'ROLE_OWNER', name: 'Platform Owner' };
    mockAuth = {
      user: ownerUser,
      isAuthenticated: true,
      isDeveloper: false,
      isOwner: true,
      isSuperAdmin: false,
      isAdmin: false,
      accountType: 'OWNER',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
      logout: vi.fn(),
      requestLogout: vi.fn(() => {
        window.dispatchEvent(new CustomEvent('taxzilla_request_logout'));
      }),
    };

    vi.spyOn(authStore, 'getToken').mockReturnValue('jwt-token-owner');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(ownerUser);
    vi.spyOn(authStore, 'isOwner').mockReturnValue(true);

    const listener = vi.fn();
    window.addEventListener('taxzilla_request_logout', listener);

    act(() => {
      root.render(
        <MemoryRouter initialEntries={['/owner/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <OwnerLayout />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    const signOutButtons = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.textContent.includes('Sign Out')
    );
    expect(signOutButtons.length).toBeGreaterThan(0);

    act(() => {
      signOutButtons[0].click();
    });

    expect(mockAuth.requestLogout).toHaveBeenCalled();
    expect(listener).toHaveBeenCalled();
    // Direct logout must NOT be called without confirmation
    expect(mockAuth.logout).not.toHaveBeenCalled();

    window.removeEventListener('taxzilla_request_logout', listener);
  });

  it('DeveloperLayout signout button dispatches request logout event without directly terminating session', async () => {
    const devUser = { id: 'dev-1', email: 'dev@taxzilla.in', accountType: 'DEVELOPER', role: 'ROLE_DEVELOPER', name: 'Developer User' };
    mockAuth = {
      user: devUser,
      isAuthenticated: true,
      isDeveloper: true,
      isOwner: false,
      isSuperAdmin: false,
      isAdmin: false,
      accountType: 'DEVELOPER',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
      logout: vi.fn(),
      requestLogout: vi.fn(() => {
        window.dispatchEvent(new CustomEvent('taxzilla_request_logout'));
      }),
    };

    vi.spyOn(authStore, 'getToken').mockReturnValue('jwt-token-dev');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(devUser);
    vi.spyOn(authStore, 'isDeveloper').mockReturnValue(true);

    const listener = vi.fn();
    window.addEventListener('taxzilla_request_logout', listener);

    act(() => {
      root.render(
        <MemoryRouter initialEntries={['/developer/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <DeveloperLayout />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    const signOutButtons = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.textContent.includes('Sign Out')
    );
    expect(signOutButtons.length).toBeGreaterThan(0);

    act(() => {
      signOutButtons[0].click();
    });

    expect(mockAuth.requestLogout).toHaveBeenCalled();
    expect(listener).toHaveBeenCalled();
    expect(mockAuth.logout).not.toHaveBeenCalled();

    window.removeEventListener('taxzilla_request_logout', listener);
  });

  it('In full App, clicking signout opens confirmation modal, confirming clears session and shows /login', async () => {
    const staffUser = { id: 'u-1', email: 'staff@firm.in', accountType: 'USER', role: 'ROLE_USER', name: 'Staff User' };
    mockAuth = {
      user: staffUser,
      isAuthenticated: true,
      isDeveloper: false,
      isOwner: false,
      isSuperAdmin: false,
      isAdmin: false,
      accountType: 'USER',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
      logout: vi.fn(),
      requestLogout: vi.fn(() => {
        window.dispatchEvent(new CustomEvent('taxzilla_request_logout'));
      }),
    };

    vi.spyOn(authStore, 'getToken').mockReturnValue('jwt-staff');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(staffUser);
    vi.spyOn(api.auth, 'logout').mockResolvedValue({});
    const clearSpy = vi.spyOn(authStore, 'clear');

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/home']}>
            <LocationDisplay />
            <App />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    // Trigger signout request (e.g. from Sidebar)
    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla_request_logout'));
    });

    // Modal should now be open
    const modal = container.querySelector('[data-testid="signout-confirm-modal"]');
    expect(modal).not.toBeNull();
    expect(container.textContent).toContain('Sign Out Confirmation');

    // Confirm signout
    const confirmBtn = container.querySelector('[data-testid="signout-modal-confirm-btn"]');
    await act(async () => {
      confirmBtn.click();
    });

    expect(clearSpy).toHaveBeenCalled();
    expect(api.auth.logout).toHaveBeenCalled();

    // After signout, location must be /login (never /home)
    const loc = container.querySelector('[data-testid="current-location"]')?.textContent;
    expect(loc).toBe('/login');
  });

  it('Cancelling the modal preserves active session and leaves user on current page', async () => {
    const staffUser = { id: 'u-1', email: 'staff@firm.in', accountType: 'USER', role: 'ROLE_USER', name: 'Staff User' };
    mockAuth = {
      user: staffUser,
      isAuthenticated: true,
      isDeveloper: false,
      isOwner: false,
      isSuperAdmin: false,
      isAdmin: false,
      accountType: 'USER',
      permissionCodes: new Set(),
      hasMenuAccess: () => true,
      logout: vi.fn(),
      requestLogout: vi.fn(() => {
        window.dispatchEvent(new CustomEvent('taxzilla_request_logout'));
      }),
    };

    vi.spyOn(authStore, 'getToken').mockReturnValue('jwt-staff');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'getUser').mockReturnValue(staffUser);
    const clearSpy = vi.spyOn(authStore, 'clear');

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/home']}>
            <LocationDisplay />
            <App />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    // Open confirmation modal
    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla_request_logout'));
    });

    expect(container.querySelector('[data-testid="signout-confirm-modal"]')).not.toBeNull();

    // Click Cancel
    const cancelBtn = container.querySelector('[data-testid="signout-modal-cancel-btn"]');
    await act(async () => {
      cancelBtn.click();
    });

    // Modal is dismissed
    expect(container.querySelector('[data-testid="signout-confirm-modal"]')).toBeNull();
    // No logout occurred
    expect(clearSpy).not.toHaveBeenCalled();
    // User stays on /home
    const loc = container.querySelector('[data-testid="current-location"]')?.textContent;
    expect(loc).toBe('/home');
  });
});
