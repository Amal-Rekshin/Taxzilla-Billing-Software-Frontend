// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../services/api';
import { normalizePermissions, permissionForMenuKey, PERMISSION_PRESETS } from '../utils/firmPermissions';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM_A1 = { id: 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaa1', name: 'Firm A1', status: 'ACTIVE' };
const FIRM_A2 = { id: 'aaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaa2', name: 'Firm A2', status: 'ACTIVE' };

const USER_A1 = {
  id: 'u1111111-1111-4111-8111-111111111111',
  name: 'User A1',
  email: 'a1@example.com',
  phone: '9876543210',
  status: 'ACTIVE',
  accountType: 'USER',
  role: 'User',
  assignedAdmin: { id: 'admin-a', name: 'Admin A', email: 'admin@a.com' },
  createdAt: '2026-11-01T10:00:00Z',
  lastLoginAt: '2026-11-20T10:00:00Z',
  firms: [
    { firmId: FIRM_A1.id, firmName: 'Firm A1', permissions: ['sales.view', 'sales.create', 'sales.edit'] },
    { firmId: FIRM_A2.id, firmName: 'Firm A2', permissions: ['sales.view'] },
  ],
};

const auth = { hasMenuAccess: () => true, hasFirmPermission: () => true, isDeveloper: false, isOwner: false, isSuperAdmin: false };
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth, AuthProvider: ({ children }) => children }));

const { default: UserDrawer } = await import('../components/views/admin-console/UserDrawer');
const { default: UsersTab } = await import('../components/views/admin-console/UsersTab');
const { PageAuthorityGuard } = await import('../App');

let container;
let root;

async function render(el) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(el);
  });
  await act(async () => {});
}

const flush = async (ms = 0) => {
  await act(async () => {
    if (ms) await new Promise((r) => setTimeout(r, ms));
  });
  await act(async () => {});
};

async function click(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await act(async () => {});
}

async function type(el, value) {
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  await act(async () => {
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}

const byLabel = (label) => document.querySelector(`[aria-label="${label}"]`);
const buttonText = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim().includes(text));

afterEach(() => {
  if (root) act(() => root.unmount());
  root = null;
  container?.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('Create / edit user with per-firm permissions', () => {
  it('creates a user with different permissions in two firms and never sends ownership IDs', async () => {
    const create = vi.spyOn(api.org.users, 'create').mockResolvedValue({ id: 'new', setupLink: '/setup?token=x' });
    await render(<UserDrawer isOpen onClose={() => {}} user={null} orgFirms={[FIRM_A1, FIRM_A2]} onSuccess={() => {}} />);

    await type(document.getElementById('user-name'), 'User A1');
    await type(document.getElementById('user-email'), 'A1@Example.com');
    await click(byLabel('Assign Firm A1'));
    await click(byLabel('Assign Firm A2'));
    // Firm A1: sales create and edit on top of the default view-only set
    await click(byLabel('Firm A1 Sales Create'));
    await click(byLabel('Firm A1 Sales Edit'));
    await click(buttonText('Create user'));

    expect(create).toHaveBeenCalledTimes(1);
    const payload = create.mock.calls[0][0];
    expect(payload.email).toBe('a1@example.com');
    expect(Object.keys(payload).join(',')).not.toMatch(/org|admin|owner|accountType|role/i);
    const byFirm = Object.fromEntries(payload.firmPermissions.map((f) => [f.firmId, f.permissions]));
    expect(byFirm[FIRM_A1.id]).toEqual(expect.arrayContaining(['sales.view', 'sales.create', 'sales.edit']));
    expect(byFirm[FIRM_A2.id]).not.toContain('sales.create');
    expect(byFirm[FIRM_A2.id]).toEqual(normalizePermissions(PERMISSION_PRESETS.viewOnly.permissions));
    expect(document.body.textContent).toContain('User created.');
  });

  it('refuses to save a firm without permissions', async () => {
    const create = vi.spyOn(api.org.users, 'create');
    await render(<UserDrawer isOpen onClose={() => {}} user={null} orgFirms={[FIRM_A1]} />);
    await type(document.getElementById('user-name'), 'X');
    await type(document.getElementById('user-email'), 'x@example.com');
    await click(byLabel('Assign Firm A1'));
    await type(byLabel('Preset for Firm A1'), 'viewOnly');
    for (const m of ['Dashboard', 'Sales', 'Purchase', 'Inventory', 'Customers & Suppliers', 'Accounting', 'Reports', 'Settings']) {
      await click(byLabel(`Firm A1 ${m} View`));
    }
    await click(buttonText('Create user'));
    expect(create).not.toHaveBeenCalled();
    expect(document.querySelector('[role="alert"]').textContent).toContain('Select at least one permission for Firm A1');
  });

  it('edits assignments: removing a firm and applying a preset to all firms', async () => {
    const update = vi.spyOn(api.org.users, 'update').mockResolvedValue({});
    await render(<UserDrawer isOpen onClose={() => {}} user={USER_A1} orgFirms={[FIRM_A1, FIRM_A2]} onSuccess={() => {}} />);
    expect(byLabel('Firm A2 Sales Create').checked).toBe(false);
    expect(byLabel('Firm A1 Sales Edit').checked).toBe(true);

    await click(buttonText('Apply to all assigned firms'));
    expect(byLabel('Firm A2 Sales Edit').checked).toBe(true);

    await click(byLabel('Assign Firm A2'));
    await click(buttonText('Save changes'));
    const payload = update.mock.calls[0][1];
    expect(payload.firmPermissions.map((f) => f.firmId)).toEqual([FIRM_A1.id]);
    expect(update.mock.calls[0][0]).toBe(USER_A1.id);
  });

  it('shows server refusals without the machine code', async () => {
    vi.spyOn(api.org.users, 'create').mockRejectedValue(new Error('FIRM_NOT_IN_ORGANIZATION: A firm can only be assigned when it belongs to your organization.'));
    await render(<UserDrawer isOpen onClose={() => {}} user={null} orgFirms={[FIRM_A1]} />);
    await type(document.getElementById('user-name'), 'X');
    await type(document.getElementById('user-email'), 'x@example.com');
    await click(buttonText('Create user'));
    expect(document.querySelector('[role="alert"]').textContent).toBe('A firm can only be assigned when it belongs to your organization.');
  });
});

describe('Users list', () => {
  beforeEach(() => {
    vi.spyOn(api.org.permissionCatalog, 'get').mockResolvedValue([]);
  });

  it('shows assigned admin, firms, role, status, dates and filters on the server', async () => {
    const list = vi.spyOn(api.org.users, 'list').mockResolvedValue({ content: [USER_A1], totalElements: 1 });
    await render(<UsersTab organization={{ maxUsers: 10 }} orgFirms={[FIRM_A1, FIRM_A2]} />);

    const text = container.textContent;
    for (const v of ['User A1', 'a1@example.com', 'Admin A', 'Firm A1, Firm A2', 'Active', 'User']) {
      expect(text).toContain(v);
    }
    expect(text).toContain('1 of 10 users used');

    await type(byLabel('Search users'), 'ravi');
    await flush(350);
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'ravi', page: 0 }));

    await type(byLabel('Filter by status'), 'SUSPENDED');
    await flush(350);
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'SUSPENDED' }));

    await type(byLabel('Filter by firm'), FIRM_A2.id);
    await flush(350);
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ firmId: FIRM_A2.id }));
  });

  it('user details show per-firm permissions and the user’s activity', async () => {
    vi.spyOn(api.org.users, 'list').mockResolvedValue({ content: [USER_A1], totalElements: 1 });
    const logs = vi.spyOn(api.org.auditLogs, 'list').mockResolvedValue({
      content: [{ id: 'l1', action: 'INVOICE_CREATED', summary: 'Created INV-0001', occurredAt: '2026-11-20T10:00:00Z' }],
      hasMore: false,
    });
    await render(<UsersTab organization={{ maxUsers: 10 }} orgFirms={[FIRM_A1, FIRM_A2]} />);
    await click(byLabel('View User A1'));
    await flush();

    expect(logs).toHaveBeenCalledWith(expect.objectContaining({ actorId: USER_A1.id }));
    const dialog = document.querySelector('[aria-label="User User A1"]').textContent;
    expect(dialog).toContain('Sales: Create');
    expect(dialog).toContain('Admin A (admin@a.com)');
    expect(dialog).toContain('INVOICE_CREATED');
  });

  it('deactivates after confirmation and offers a password reset link', async () => {
    vi.spyOn(api.org.users, 'list').mockResolvedValue({ content: [USER_A1], totalElements: 1 });
    const suspend = vi.spyOn(api.org.users, 'suspend').mockResolvedValue({});
    const reset = vi.spyOn(api.org.users, 'resetAccess').mockResolvedValue({ setupLink: '/setup?token=abc' });
    await render(<UsersTab organization={{ maxUsers: 10 }} orgFirms={[FIRM_A1]} />);

    await click(byLabel('Deactivate User A1'));
    expect(document.body.textContent).toContain('signed out everywhere');
    await click(buttonText('Confirm'));
    expect(suspend).toHaveBeenCalledWith(USER_A1.id);

    await click(byLabel('Reset password of User A1'));
    expect(reset).toHaveBeenCalledWith(USER_A1.id);
    const values = Array.from(document.querySelectorAll('input[readonly]')).map((i) => i.value);
    expect(values.some((v) => v.endsWith('/setup?token=abc'))).toBe(true);
  });

  it('Admin rows cannot be edited, deactivated or deleted from here', async () => {
    vi.spyOn(api.org.users, 'list').mockResolvedValue({ content: [{ ...USER_A1, id: 'adm', name: 'Admin A', accountType: 'ADMIN', role: 'Admin', firms: [] }], totalElements: 1 });
    await render(<UsersTab organization={{ maxUsers: 10 }} orgFirms={[FIRM_A1]} />);
    expect(byLabel('Edit Admin A')).toBeNull();
    expect(byLabel('Deactivate Admin A')).toBeNull();
    expect(container.textContent).toContain('All organization firms');
  });
});

describe('Firm permissions in the app', () => {
  it('maps menus to the permission they need in the active firm', () => {
    expect(permissionForMenuKey('sale')).toBe('sales.view');
    expect(permissionForMenuKey('sale.payment-in')).toBe('accounting.view');
    expect(permissionForMenuKey('purchase.purchase-bills')).toBe('purchase.view');
    expect(permissionForMenuKey('items')).toBe('inventory.view');
    expect(permissionForMenuKey('reports')).toBe('reports.view');
    expect(permissionForMenuKey('home')).toBeNull();
  });

  it('a create page is refused when the user may only view in this firm', async () => {
    auth.hasFirmPermission = (p) => p !== 'sales.create';
    await render(
      <MemoryRouter>
        <PageAuthorityGuard pageId="sale.create-sale" pageTitle="Create Sale Invoice" permission="sales.create">
          <div>invoice form</div>
        </PageAuthorityGuard>
      </MemoryRouter>
    );
    expect(container.textContent).toContain('Access Restricted');
    expect(container.textContent).not.toContain('invoice form');

    act(() => root.unmount());
    auth.hasFirmPermission = () => true;
    await render(
      <MemoryRouter>
        <PageAuthorityGuard pageId="sale.create-sale" pageTitle="Create Sale Invoice" permission="sales.create">
          <div>invoice form</div>
        </PageAuthorityGuard>
      </MemoryRouter>
    );
    expect(container.textContent).toContain('invoice form');
  });
});
