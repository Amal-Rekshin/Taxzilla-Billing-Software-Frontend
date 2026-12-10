// @vitest-environment jsdom
/**
 * Hierarchical support desk UI: each role panel calls its own role endpoint, `?ticket=` opens the request, the server's
 * `actions` decide which buttons exist, escalation needs a reason, internal notes are sent as internal, and the
 * Developer dashboard shows platform analytics.
 */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const desk = {
  categories: vi.fn(),
  create: vi.fn(),
  my: vi.fn(),
  queue: vi.fn(),
  get: vi.fn(),
  reply: vi.fn(),
  assignees: vi.fn(),
  assign: vi.fn(),
  escalate: vi.fn(),
  updateStatus: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
  reopen: vi.fn(),
  analytics: vi.fn(),
  auditLogs: vi.fn(),
  downloadAttachment: vi.fn(),
};
vi.mock('../services/api', () => ({ default: { supportDesk: desk } }));
const authState = { accountType: 'ADMIN' };
vi.mock('../context/AuthContext', () => ({ useAuth: () => authState }));

const { default: SupportCenter } = await import('../features/support/SupportCenter');
const { default: SupportDeskRoute } = await import('../features/support/SupportDeskRoute');

const summary = (over = {}) => ({
  id: 't1', ticketNumber: 'TKT-1001', subject: 'Cannot print invoice', category: 'TECHNICAL_ISSUE', categoryLabel: 'Technical Issue',
  priority: 'HIGH', status: 'OPEN', escalationLevel: 'ADMIN', requesterName: 'Uma', requesterRole: 'USER', assigneeName: 'Asha',
  createdAt: '2026-12-10T10:00:00Z', unread: 1, ...over,
});
const detail = (actions = {}, over = {}) => ({
  viewerRole: 'HANDLER',
  request: summary(over),
  description: 'Steps…',
  messages: [
    { id: 'm1', senderName: 'Uma', senderRole: 'USER', messageType: 'REPLY', message: 'It fails on print', internal: false, mine: false, createdAt: '2026-12-10T10:00:00Z', attachments: [] },
    { id: 'm2', senderName: 'Asha', senderRole: 'ADMIN', messageType: 'INTERNAL_NOTE', message: 'Checking template', internal: true, mine: true, createdAt: '2026-12-10T10:05:00Z', attachments: [] },
  ],
  timeline: [{ action: 'CREATED', actorName: 'Uma', actorRole: 'USER', newStatus: 'OPEN', createdAt: '2026-12-10T10:00:00Z' }],
  escalations: [],
  assignments: [],
  actions: { canReply: true, canAddInternalNote: true, canEscalate: true, escalateTo: 'SUPER_ADMIN', canChangeStatus: true, allowedStatuses: ['IN_PROGRESS', 'RESOLVED'], ...actions },
});

let container;
let root;
beforeEach(() => {
  Object.values(desk).forEach((f) => f.mockReset());
  desk.queue.mockResolvedValue({ content: [summary()], totalElements: 1, totalPages: 1 });
  desk.my.mockResolvedValue({ content: [], totalElements: 0, totalPages: 0 });
  desk.get.mockResolvedValue(detail());
  desk.categories.mockResolvedValue([{ code: 'TECHNICAL_ISSUE', label: 'Technical Issue' }]);
  authState.accountType = 'ADMIN';
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const render = async (ui, path = '/') => {
  await act(async () => { root.render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>); });
  await flush();
};
const button = (text) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim().includes(text));
const setValue = async (el, value) => {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  await act(async () => { el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); });
};

describe('hierarchical support desk', () => {
  it('role route picks the signed-in role panel and lists its queue', async () => {
    await render(<SupportDeskRoute />);
    expect(desk.queue).toHaveBeenCalledWith('admin', expect.objectContaining({ tab: 'incoming', page: 0 }));
    expect(container.textContent).toContain('TKT-1001');
    expect(container.textContent).toContain('Incoming User Requests');
    expect(container.textContent).toContain('1 new');
  });

  it('a user sees only their own requests through the requester endpoint', async () => {
    authState.accountType = 'USER';
    await render(<SupportDeskRoute />);
    expect(desk.my).toHaveBeenCalled();
    expect(desk.queue).not.toHaveBeenCalled();
    expect(container.textContent).toContain('No requests here.');
  });

  it('?ticket= opens the request; internal notes are labelled and escalation needs a reason', async () => {
    desk.escalate.mockResolvedValue({});
    await render(<SupportCenter panel="admin" />, '/admin-console/support?ticket=t1');
    expect(desk.get).toHaveBeenCalledWith('t1', 'admin');
    expect(document.body.textContent).toContain('Internal note');

    await act(async () => { button('Escalate to Super Admin').click(); });
    const confirm = button('Escalate');
    const dialogButtons = Array.from(document.querySelectorAll('[role="dialog"] button')).filter((b) => b.textContent.trim() === 'Escalate');
    expect(dialogButtons[0].disabled).toBe(true); // no reason yet
    const reason = document.querySelector('[role="dialog"] textarea[maxlength="2000"]');
    await setValue(reason, 'Template engine bug, needs platform access');
    await act(async () => { dialogButtons[0].click(); });
    await flush();
    expect(confirm).toBeTruthy();
    expect(desk.escalate).toHaveBeenCalledWith('admin', 't1', 'Template engine bug, needs platform access');
  });

  it('sends an internal note as internal on the role endpoint', async () => {
    desk.reply.mockResolvedValue({});
    await render(<SupportCenter panel="admin" />, '/admin-console/support?ticket=t1');
    await act(async () => { button('Internal note').click(); });
    const box = document.querySelector('textarea[maxlength="20000"]');
    await setValue(box, 'Asked SA for logs');
    await act(async () => { button('Send').click(); });
    await flush();
    expect(desk.reply).toHaveBeenCalledWith('t1', expect.objectContaining({ message: 'Asked SA for logs', internal: true, developerNote: false }), 'admin');
  });

  it('shows only actions the server allows (no approve/escalate for a requester)', async () => {
    desk.get.mockResolvedValue({ ...detail({ canEscalate: false, canAddInternalNote: false, canChangeStatus: false, canReopen: true }, { status: 'RESOLVED' }), viewerRole: 'REQUESTER' });
    await render(<SupportCenter panel="requester" />, '/support?ticket=t1');
    expect(button('Escalate')).toBeUndefined();
    expect(button('Approve')).toBeUndefined();
    expect(button('Reopen')).toBeTruthy();
    expect(button('Escalations & assignments')).toBeUndefined();
  });

  it('developer route shows the global dashboard with analytics', async () => {
    authState.accountType = 'DEVELOPER';
    desk.analytics.mockResolvedValue({
      totals: { total: 12, open: 5, critical: 2, overdue: 1 },
      sla30Days: { avg_first_response_minutes: 45, resolution_within_sla_pct: 80 },
      byTenant: [{ organization_id: 'o1', organization_name: 'Acme Traders', total: 7, open: 3, critical: 1, overdue: 0 }],
      byLevel: [{ key: 'DEVELOPER', count: 2 }],
      byPriority: [], byStatus: [], byRequesterRole: [{ key: 'USER', count: 9 }], byCategory: [],
    });
    await render(<SupportDeskRoute legacyHref="/developer/reports" />);
    expect(desk.analytics).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Global Support');
    expect(container.textContent).toContain('Acme Traders');
    expect(container.textContent).toContain('45 min');
    expect(container.textContent).toContain('80%');
  });
});
