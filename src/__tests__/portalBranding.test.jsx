// @vitest-environment jsdom
// Super Admin-wise portal branding: the login page always shows the default Taxzilla logo; inside the portal each
// account sees its own hierarchy's logo (resolved by the backend from the session), never another account's, and the
// Super Admin manages it with upload / preview / replace / reset.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ value: { user: null } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth.value }));

const apiMock = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('../services/api', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, apiRequest: (...args) => apiMock.apiRequest(...args) };
});

import PortalLogo from '../components/branding/PortalLogo';
import PortalLogoManager, { precheckLogoFile } from '../components/branding/PortalLogoManager';
import { PortalBrandingProvider } from '../features/branding/PortalBrandingContext';
import { PORTAL_BRANDING_CHANGED_EVENT } from '../features/branding/portalBranding';
import api, { authStore } from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const LOGO_A = '/api/me/branding/logo?v=aaaaaaaa-0000-4000-8000-000000000001';
const LOGO_A2 = '/api/me/branding/logo?v=aaaaaaaa-0000-4000-8000-000000000002';
const LOGO_B = '/api/me/branding/logo?v=bbbbbbbb-0000-4000-8000-000000000001';

let container;
let root;
let blobSeq = 0;
/** Which account each GET /api/me/branding answers for: account id -> response. */
let brandingByAccount;

async function render(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<MemoryRouter>{element}</MemoryRouter>);
  });
  await flush();
}
const flush = async () => {
  for (let i = 0; i < 4; i += 1) await act(async () => {});
};
const rerender = async (element) => {
  await act(async () => root.render(<MemoryRouter>{element}</MemoryRouter>));
  await flush();
};
const signIn = (id) => {
  auth.value = { user: id ? { id, accountType: 'ADMIN' } : null };
};
const logo = () => container.querySelector('[data-testid="portal-logo"]');

beforeEach(() => {
  vi.restoreAllMocks();
  blobSeq = 0;
  brandingByAccount = {
    'admin-a1': { logoUrl: LOGO_A, source: 'SUPER_ADMIN', isCustomLogo: true },
    'user-b1': { logoUrl: LOGO_B, source: 'SUPER_ADMIN', isCustomLogo: true },
    'user-c1': { logoUrl: null, source: 'NONE', isCustomLogo: false },
  };
  globalThis.URL.createObjectURL = vi.fn((blob) => `blob:${blob.logo}#${++blobSeq}`);
  globalThis.URL.revokeObjectURL = vi.fn();
  vi.spyOn(authStore, 'getToken').mockReturnValue('token');
  // The backend answers for the signed-in account only (it resolves the Super Admin from the session).
  vi.spyOn(api.branding, 'getMine').mockImplementation(async () => brandingByAccount[auth.value.user?.id] || { logoUrl: null, source: 'NONE' });
  apiMock.apiRequest.mockReset();
  apiMock.apiRequest.mockImplementation(async (url, opts) => {
    if (opts?.responseType === 'blob') {
      const b = new Blob(['img'], { type: 'image/png' });
      b.logo = url.includes('bbbbbbbb') ? 'B' : url.endsWith('0002') ? 'A2' : 'A';
      return b;
    }
    return {};
  });
  signIn('admin-a1');
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = null;
});

const portal = (extra = null) => (
  <PortalBrandingProvider>
    <PortalLogo className="h-8" />
    {extra}
  </PortalBrandingProvider>
);

describe('portal logo', () => {
  it('shows the signed-in account’s hierarchy logo, loaded with the session (no id sent by the browser)', async () => {
    await render(portal());
    expect(logo().getAttribute('data-state')).toBe('custom');
    expect(logo().getAttribute('src')).toMatch(/^blob:A#/);
    expect(api.branding.getMine).toHaveBeenCalledWith();
    expect(apiMock.apiRequest).toHaveBeenCalledWith(LOGO_A, { responseType: 'blob' });
  });

  it('switching to an account of another Super Admin never shows the previous logo, even while loading', async () => {
    await render(portal());
    expect(logo().getAttribute('src')).toMatch(/^blob:A#/);

    let release;
    api.branding.getMine.mockImplementationOnce(() => new Promise((r) => (release = r)));
    signIn('user-b1');
    await rerender(portal());
    expect(logo().getAttribute('data-state')).toBe('loading');
    expect(logo().getAttribute('src')).toBeNull();

    await act(async () => release(brandingByAccount['user-b1']));
    await flush();
    expect(logo().getAttribute('src')).toMatch(/^blob:B#/);
    // A's decoded logo is released from memory when the account changes
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(expect.stringMatching(/^blob:A#/));
  });

  it('a hierarchy without a logo, a failed request or a broken image shows the default Taxzilla logo', async () => {
    signIn('user-c1');
    await render(portal());
    expect(logo().getAttribute('data-state')).toBe('default');
    expect(logo().getAttribute('alt')).toBe('Taxzilla');
    expect(apiMock.apiRequest).not.toHaveBeenCalled();

    signIn('admin-a1');
    api.branding.getMine.mockRejectedValueOnce(new Error('offline'));
    await rerender(portal());
    expect(logo().getAttribute('data-state')).toBe('default');

    signIn('user-b1');
    await rerender(portal());
    expect(logo().getAttribute('data-state')).toBe('custom');
    await act(async () => logo().dispatchEvent(new Event('error')));
    expect(logo().getAttribute('data-state')).toBe('default');
  });

  it('signing out drops the branding; a logo change in this tab is picked up without signing in again', async () => {
    await render(portal());
    brandingByAccount['admin-a1'] = { logoUrl: LOGO_A2, source: 'SUPER_ADMIN', isCustomLogo: true };
    await act(async () => window.dispatchEvent(new CustomEvent(PORTAL_BRANDING_CHANGED_EVENT)));
    await flush();
    expect(logo().getAttribute('src')).toMatch(/^blob:A2#/);

    signIn(null);
    await rerender(portal());
    expect(logo().getAttribute('data-state')).toBe('default');
  });

  it('never takes a logo from the device-wide platform settings left by another account', async () => {
    localStorage.setItem('taxzilla_platform_settings', JSON.stringify({ logoUrl: 'https://other-super-admin.example/logo.png' }));
    signIn('user-c1');
    await render(portal());
    expect(logo().getAttribute('src')).not.toContain('other-super-admin');
    localStorage.removeItem('taxzilla_platform_settings');
  });
});

describe('login page', () => {
  it('always shows the bundled Taxzilla logo and asks no branding endpoint', async () => {
    signIn(null);
    vi.spyOn(api.public, 'getPlatformStatus').mockResolvedValue({});
    localStorage.setItem('taxzilla_login_brand', 'oldcode12345');
    const { default: LoginPage } = await import('../components/auth/LoginPage');
    await render(<LoginPage onLoginSuccess={() => {}} />);
    const img = container.querySelector('[data-testid="login-default-logo"]');
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toMatch(/Taxzilla_logo/);
    expect(api.branding.getMine).not.toHaveBeenCalled();
    const brandingCalls = apiMock.apiRequest.mock.calls.filter(([url]) => String(url).includes('/branding'));
    expect(brandingCalls).toEqual([]);
    localStorage.removeItem('taxzilla_login_brand');
  });
});

describe('PortalLogoManager (Super Admin)', () => {
  const saView = (custom) => ({
    customLogo: custom ? { url: LOGO_A, contentType: 'image/png', sizeBytes: 20480, width: 600, height: 200 } : null,
    ownerDefaultLogo: null,
    effectiveSource: custom ? 'SUPER_ADMIN' : 'NONE',
    effectiveLogoUrl: custom ? LOGO_A : null,
  });
  const status = () => container.querySelector('[data-testid="logo-status"]').textContent;
  const button = (label) => [...container.querySelectorAll('button')].find((b) => b.textContent.includes(label));
  const preview = () => container.querySelector('[data-testid="logo-preview"] img').getAttribute('src');
  const choose = async (file) => {
    const input = container.querySelector('[data-testid="logo-file-input"]');
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })));
  };
  const withManager = () => (
    <PortalBrandingProvider>
      <PortalLogo className="h-8" />
      <PortalLogoManager mode="superAdmin" />
    </PortalBrandingProvider>
  );

  beforeEach(() => {
    signIn('sa-a');
    brandingByAccount['sa-a'] = { logoUrl: null, source: 'NONE', isCustomLogo: false };
  });

  it('upload with preview, save (the portal updates at once), then reset to the default', async () => {
    vi.spyOn(api.branding.superAdmin, 'get').mockResolvedValue(saView(false));
    const upload = vi.spyOn(api.branding.superAdmin, 'upload').mockImplementation(async () => {
      brandingByAccount['sa-a'] = { logoUrl: LOGO_A, source: 'SUPER_ADMIN', isCustomLogo: true };
      return saView(true);
    });
    const remove = vi.spyOn(api.branding.superAdmin, 'remove').mockImplementation(async () => {
      brandingByAccount['sa-a'] = { logoUrl: null, source: 'NONE', isCustomLogo: false };
      return saView(false);
    });

    await render(withManager());
    expect(status()).toContain('Default Taxzilla logo');
    expect(preview()).toMatch(/Taxzilla_logo/);
    expect(container.textContent).not.toMatch(/sign-in link|login\?brand=/i);

    globalThis.URL.createObjectURL = vi.fn(() => 'blob:local-preview');
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'acme.png', { type: 'image/png' });
    await choose(file);
    expect(container.textContent).toContain('Preview (not saved yet)');
    expect(preview()).toBe('blob:local-preview');
    expect(upload).not.toHaveBeenCalled();

    globalThis.URL.createObjectURL = vi.fn((blob) => `blob:${blob.logo}#saved`);
    await act(async () => button('Save logo').click());
    await flush();
    expect(upload).toHaveBeenCalledWith(file);
    expect(status()).toContain('Custom logo');
    expect(logo().getAttribute('src')).toBe('blob:A#saved');
    expect(preview()).toBe('blob:A#saved');

    await act(async () => button('Reset to default').click());
    expect(remove).not.toHaveBeenCalled();
    const confirm = [...container.querySelectorAll('[role="alertdialog"] button')].find((b) => b.textContent.includes('Reset to default'));
    await act(async () => confirm.click());
    await flush();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(status()).toContain('Default Taxzilla logo');
    expect(logo().getAttribute('data-state')).toBe('default');
  });

  it('refuses unsupported or oversized files before uploading, and shows the server’s refusal', async () => {
    expect(precheckLogoFile(new File(['GIF89a'], 'anim.gif', { type: 'image/gif' }))).toMatch(/PNG, JPG\/JPEG or WebP/);
    expect(precheckLogoFile(new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }))).toMatch(/2 MB/);

    vi.spyOn(api.branding.superAdmin, 'get').mockResolvedValue(saView(false));
    vi.spyOn(api.branding.superAdmin, 'upload').mockRejectedValue(new Error('The file content does not match its type.'));
    await render(withManager());
    await choose(new File(['x'], 'a.png', { type: 'image/png' }));
    await act(async () => button('Save logo').click());
    await flush();
    expect(container.querySelector('[role="alert"]').textContent).toContain('does not match');
    expect(status()).toContain('Default Taxzilla logo');
  });
});
