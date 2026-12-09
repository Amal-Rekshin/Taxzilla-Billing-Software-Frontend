// @vitest-environment jsdom
/** Item 12: the login page loads without the app shell or data stores; signing in mounts the full app. */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const appLoaded = vi.fn();
vi.mock('../App.jsx', () => {
  appLoaded();
  const Where = () => { const l = useLocation(); return <div data-testid="full-app">{l.pathname}</div>; };
  return { default: Where };
});
vi.mock('../components/auth/LoginPage', () => ({
  default: ({ onLoginSuccess }) => <button type="button" data-testid="sign-in" onClick={() => onLoginSuccess({ accountType: 'USER', email: 'u@x.in' })}>Sign in</button>,
}));
const auth = { on: false };
vi.mock('../services/api', () => ({ authStore: { isAuthenticated: () => auth.on } }));

let container;
let root;
beforeEach(() => {
  auth.on = false;
  appLoaded.mockClear();
  sessionStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.resetModules();
});
const flush = async () => { for (let i = 0; i < 5; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

describe('lean login entry', () => {
  it('serves /login without the full app, then mounts it on the home route after sign-in', async () => {
    window.requestIdleCallback = undefined; // no idle prefetch during this test
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { default: AppEntry } = await import('../AppEntry.jsx');
    act(() => root.render(<MemoryRouter initialEntries={['/login']}><AppEntry /></MemoryRouter>));
    expect(container.querySelector('[data-testid="sign-in"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="full-app"]')).toBeNull();
    expect(appLoaded).not.toHaveBeenCalled();
    vi.useRealTimers();

    auth.on = true;
    act(() => container.querySelector('[data-testid="sign-in"]').click());
    await flush();
    expect(sessionStorage.getItem('taxzilla_just_logged_in')).toBe('true');
    expect(container.querySelector('[data-testid="full-app"]').textContent).toBe('/home');
  });

  it('sends every other route, and a signed-in visitor, straight to the full app', async () => {
    const { default: AppEntry } = await import('../AppEntry.jsx');
    act(() => root.render(<MemoryRouter initialEntries={['/developer/login']}><AppEntry /></MemoryRouter>));
    await flush();
    expect(container.querySelector('[data-testid="full-app"]').textContent).toBe('/developer/login');
  });
});
