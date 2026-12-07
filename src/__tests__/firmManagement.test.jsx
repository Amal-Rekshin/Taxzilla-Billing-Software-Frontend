// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api, { authStore } from '../services/api';
import partiesStorage from '../utils/partiesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM_A = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'Alpha Traders', gstin: '29ABCDE1234F1Z5', stateCode: '29', status: 'ACTIVE', role: 'OWNER', canManage: true };
const FIRM_B = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', name: 'Beta Stores', gstin: '', stateCode: '33', status: 'ACTIVE', role: 'OWNER', canManage: true };

const auth = {
  activeFirm: FIRM_A,
  firms: [FIRM_A, FIRM_B],
  isAdmin: false,
  isUser: true,
  isSuperAdmin: false,
  switchFirm: vi.fn(),
  refreshMe: vi.fn(async () => {}),
};

vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../data/indianStates', async (importOriginal) => ({
  ...(await importOriginal()),
  useIndianStates: () => ({
    states: [
      { code: '29', name: 'Karnataka' },
      { code: '33', name: 'Tamil Nadu' },
    ],
    loading: false,
  }),
}));

const { FirmManagementPanel, validateFirmForm, friendlyError } = await import('../components/common/FirmManagement');
const { default: FirmPicker } = await import('../components/common/FirmPicker');

let container;
let root;

async function render(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
  await act(async () => {});
}

const byText = (text, selector = 'button') =>
  Array.from(document.querySelectorAll(selector)).find((el) => el.textContent.trim() === text || el.textContent.includes(text));

async function click(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await act(async () => {});
}

async function type(el, value) {
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  await act(async () => {
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}

beforeEach(() => {
  auth.activeFirm = FIRM_A;
  auth.firms = [FIRM_A, FIRM_B];
  auth.switchFirm = vi.fn(async (f) => f);
  auth.refreshMe = vi.fn(async () => {});
  vi.spyOn(api.firms, 'list').mockResolvedValue([FIRM_A, FIRM_B]);
});

afterEach(() => {
  if (root) act(() => root.unmount());
  container?.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('Firm form validation', () => {
  it('requires a name and a state, checks GSTIN/state consistency and PAN format', () => {
    expect(validateFirmForm({ name: '', gstin: '', stateCode: '', pan: '', phone: '', email: '', invoicePrefix: 'INV-' })).toMatchObject({
      name: expect.any(String),
      stateCode: expect.any(String),
    });
    expect(validateFirmForm({ name: 'A', gstin: '29ABCDE1234F1Z5', stateCode: '27', pan: '', phone: '', email: '', invoicePrefix: '' }).stateCode).toMatch(/29/);
    expect(validateFirmForm({ name: 'A', gstin: '', stateCode: '29', pan: 'BAD', phone: '', email: '', invoicePrefix: '' }).pan).toBeTruthy();
    expect(validateFirmForm({ name: 'A', gstin: '', stateCode: '29', pan: 'ABCDE1234F', phone: '', email: '', invoicePrefix: 'INV-' })).toEqual({});
  });

  it('shows server messages without their machine code', () => {
    expect(friendlyError(new Error('FIRM_HAS_DATA: Deactivate it instead.'))).toBe('Deactivate it instead.');
  });
});

describe('Firm Management panel', () => {
  it('lists firms and filters them by search', async () => {
    await render(<FirmManagementPanel />);
    expect(container.textContent).toContain('Alpha Traders');
    expect(container.textContent).toContain('Beta Stores');

    await type(container.querySelector('input[aria-label="Search firms"]'), 'beta');
    expect(container.textContent).not.toContain('Alpha Traders');
    expect(container.textContent).toContain('Beta Stores');
  });

  it('creates a firm directly (no request, no ownership IDs sent) and offers to switch to it', async () => {
    const created = { ...FIRM_B, id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'Gamma Exports' };
    const create = vi.spyOn(api.firms, 'create').mockResolvedValue(created);
    await render(<FirmManagementPanel />);

    await click(byText('Create New Firm'));
    await type(document.getElementById('firm-name'), 'Gamma Exports');
    await type(document.getElementById('firm-state'), '33');
    await click(byText('Create firm'));

    expect(create).toHaveBeenCalledTimes(1);
    const payload = create.mock.calls[0][0];
    expect(payload).toMatchObject({ name: 'Gamma Exports', stateCode: '33' });
    expect(Object.keys(payload).join(',')).not.toMatch(/org|admin|owner|user/i);
    expect(document.body.textContent).toContain('Gamma Exports created.');

    await click(byText('Switch to Gamma Exports'));
    expect(auth.switchFirm).toHaveBeenCalledWith(created);
  });

  it('does not submit when validation fails', async () => {
    const create = vi.spyOn(api.firms, 'create');
    await render(<FirmManagementPanel />);
    await click(byText('Create New Firm'));
    await click(byText('Create firm'));
    expect(create).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Firm name is required');
  });

  it('switches through the server-validated switch and shows its errors', async () => {
    auth.switchFirm = vi.fn().mockRejectedValueOnce(new Error('FIRM_INACTIVE: This firm is deactivated'));
    await render(<FirmManagementPanel />);
    await click(byText('Switch'));
    expect(auth.switchFirm).toHaveBeenCalledWith(FIRM_B);
    expect(container.textContent).toContain('This firm is deactivated');
  });

  it('cannot deactivate or delete the firm currently in use', async () => {
    await render(<FirmManagementPanel />);
    expect(container.querySelector(`button[aria-label="Deactivate ${FIRM_A.name}"]`).disabled).toBe(true);
    expect(container.querySelector(`button[aria-label="Delete ${FIRM_A.name}"]`).disabled).toBe(true);
    expect(container.querySelector(`button[aria-label="Delete ${FIRM_B.name}"]`).disabled).toBe(false);
  });

  it('explains that a firm with records must be deactivated instead of deleted', async () => {
    vi.spyOn(api.firms, 'remove').mockRejectedValue(new Error('FIRM_HAS_DATA: This firm has business records and must be kept for your financial history. Deactivate it instead.'));
    await render(<FirmManagementPanel />);
    await click(container.querySelector(`button[aria-label="Delete ${FIRM_B.name}"]`));
    await click(byText('Delete firm'));
    expect(container.textContent).toContain('Deactivate it instead.');
    expect(container.textContent).not.toContain('FIRM_HAS_DATA');
  });

  it('only shows management actions for firms the server marks as manageable', async () => {
    api.firms.list.mockResolvedValue([FIRM_A, { ...FIRM_B, canManage: false, role: 'MEMBER' }]);
    await render(<FirmManagementPanel />);
    expect(container.querySelector(`button[aria-label="Edit ${FIRM_B.name}"]`)).toBeNull();
    expect(container.querySelector(`button[aria-label="Edit ${FIRM_A.name}"]`)).not.toBeNull();
  });
});

describe('Firm picker', () => {
  it('offers Create / Manage instead of the old request flow and switches via the server', async () => {
    await render(<FirmPicker />);
    await click(container.querySelector('button[aria-haspopup="listbox"]'));
    expect(document.body.textContent).toContain('Create new firm');
    expect(document.body.textContent).toContain('Manage firms');
    expect(document.body.textContent).not.toMatch(/request/i);

    await click(Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent.includes('Beta Stores')));
    expect(auth.switchFirm).toHaveBeenCalledWith(FIRM_B);
  });

  it('keeps the current firm and shows the reason when the server refuses a switch', async () => {
    auth.switchFirm = vi.fn().mockRejectedValue(new Error('Firm not found'));
    await render(<FirmPicker />);
    await click(container.querySelector('button[aria-haspopup="listbox"]'));
    await click(Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent.includes('Beta Stores')));
    expect(document.querySelector('[role="alert"]').textContent).toContain('Firm not found');
  });

  it('lets a user without firms create one', async () => {
    auth.firms = [];
    auth.activeFirm = null;
    await render(<FirmPicker />);
    expect(byText('Create firm')).toBeTruthy();
  });

  it('deduplicates repeated firms across Super Admin hierarchy groups', async () => {
    const sharedFirm = { id: 'f-shared', name: 'Amal Rekshin A Space', status: 'ACTIVE' };
    vi.spyOn(api.hierarchy, 'accessibleFirms').mockResolvedValue([
      { groupType: 'ALL', groupName: 'All Hierarchy Firms', firms: [sharedFirm] },
      { groupType: 'MY_FIRMS', groupName: 'My Direct Firms', firms: [sharedFirm] },
      { groupType: 'ADMIN', groupName: 'Admin: Rekshin Admin', firms: [{ ...sharedFirm, parentAdminName: 'Rekshin Admin' }] },
      { groupType: 'DIRECT_USER', groupName: 'Direct User: Rekshin User', firms: [sharedFirm] },
    ]);
    auth.isSuperAdmin = true;
    auth.firms = [sharedFirm];
    auth.activeFirm = sharedFirm;
    await render(<FirmPicker />);
    await click(container.querySelector('button[aria-haspopup="listbox"]'));

    const options = Array.from(document.querySelectorAll('[role="option"]'));
    expect(options).toHaveLength(1);
    expect(document.body.textContent).toContain('1 firm');
    expect(document.body.textContent).toContain('My Direct Firms');
    expect(document.body.textContent).not.toContain('Admin: Rekshin Admin');
    expect(document.body.textContent).not.toContain('Direct User: Rekshin User');
  });
});

describe('Firm switch never shows the previous firm’s data', () => {
  it('discards a parties response that started under the previous firm', async () => {
    let activeFirm = FIRM_A.id;
    vi.spyOn(authStore, 'getToken').mockReturnValue('token');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'u1', firmIds: [FIRM_A.id, FIRM_B.id] });
    vi.spyOn(authStore, 'getBusinessId').mockImplementation(() => activeFirm);
    vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);

    let resolveA;
    const list = vi.spyOn(api.parties, 'list')
      .mockImplementationOnce(() => new Promise((r) => { resolveA = r; }))
      .mockImplementationOnce(async () => ({ content: [{ id: 'p-b', name: 'Customer of B', type: 'CUSTOMER', stateCode: '33' }] }));

    const pendingA = partiesStorage.syncFromBackend();

    activeFirm = FIRM_B.id;
    window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed', { detail: { firmId: FIRM_B.id } }));
    await act(async () => {});

    resolveA({ content: [{ id: 'p-a', name: 'Customer of A', type: 'CUSTOMER', stateCode: '29' }] });
    await pendingA;
    await act(async () => {});

    expect(list).toHaveBeenCalledTimes(2);
    const names = partiesStorage.getParties().map((p) => p.name);
    expect(names).toContain('Customer of B');
    expect(names).not.toContain('Customer of A');
  });
});
