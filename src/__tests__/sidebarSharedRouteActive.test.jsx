// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Sidebar from '../components/Sidebar';
import * as AuthContextModule from '../context/AuthContext';

vi.mock('../services/api', () => ({
  default: {},
  authStore: {
    getUser: vi.fn(),
    getToken: vi.fn(() => 'valid-jwt'),
    isSuperAdmin: vi.fn(),
    isAdmin: vi.fn(),
    canAccessPage: vi.fn(),
  },
}));

// Chart of Accounts and Other Income share one page; only one may be highlighted.
describe('Sidebar: sub-items sharing one route', () => {
  let root;
  let container;

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const render = async (entry) => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'u-1', accountType: 'USER' },
      accountType: 'USER',
      isSuperAdmin: false,
      isAdmin: false,
      isUser: true,
      hasMenuAccess: () => true,
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={[entry]}>
          <Sidebar appSettings={{ otherIncome: true }} />
        </MemoryRouter>
      );
    });
  };

  const activeLabels = () =>
    [...container.querySelectorAll('button.font-extrabold span')]
      .map((el) => el.textContent.trim())
      .filter((t) => ['Chart of Accounts', 'Other Income'].includes(t));

  it('highlights only Chart of Accounts on the plain page', async () => {
    await render('/chart-of-accounts');
    expect(activeLabels()).toEqual(['Chart of Accounts']);
  });

  it('highlights only Other Income for its shortcut', async () => {
    await render('/chart-of-accounts?group=other-income');
    expect(activeLabels()).toEqual(['Other Income']);
  });
});
