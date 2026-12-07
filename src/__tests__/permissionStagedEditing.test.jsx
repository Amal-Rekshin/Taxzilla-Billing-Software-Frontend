// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OwnerPermissionMatrixView from '../components/views/owner/OwnerPermissionMatrixView';
import OwnerPermissionTemplatesView from '../components/views/owner/OwnerPermissionTemplatesView';
import { PERMISSION_LABELS } from '../components/views/owner/templateNamingUtils';
import { permissionDrafts } from '../features/permissions/permissionDrafts';
import api from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const AREAS = ['platform', 'billing', 'support', 'audit', 'analytics', 'technical'];
const permissions = Array.from({ length: 37 }, (_, i) => ({
  code: `code.${i}`, description: `Permission ${i}`, area: AREAS[i % 6], ownerHolds: i !== 36,
}));

let server; // what the "database" holds
let calls;
let root;
let container;
let queryClient;

const template = (id, name, codes, extra = {}) => ({
  id, name, description: '', permissionCodes: codes, permissionCount: codes.length, userCount: 0, version: `${id}-v1`, ...extra,
});

beforeEach(() => {
  vi.restoreAllMocks();
  permissionDrafts.reset();
  server = [
    template('t1', 'Alpha', ['code.0', 'code.1']),
    template('t2', 'Beta', ['code.2', 'code.36'], { userCount: 2 }),
    template('t3', 'DEVELOPER_DEFAULT', ['code.0']),
  ];
  calls = { get: 0, list: 0, save: [], create: [], delete: [], other: 0 };
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
    calls.other += 1;
    return Promise.reject(new Error('unexpected request'));
  });
  vi.spyOn(api.owner.permissionMatrix, 'get').mockImplementation(async () => {
    calls.get += 1;
    return { allPermissions: permissions, templates: structuredClone(server) };
  });
  vi.spyOn(api.owner.templates, 'list').mockImplementation(async () => {
    calls.list += 1;
    return structuredClone(server);
  });
  vi.spyOn(api.owner.permissionMatrix, 'updateTemplate').mockImplementation(async () => {
    calls.other += 1;
  });
  vi.spyOn(api.owner.templates, 'update').mockImplementation(async () => {
    calls.other += 1;
  });
  vi.spyOn(api.owner.permissionMatrix, 'applyChanges').mockImplementation(async (changes) => {
    calls.save.push(changes);
    const saved = changes.map((c) => {
      const t = server.find((x) => x.id === c.templateId);
      if (!t || t.version !== c.version) {
        throw Object.assign(new Error('conflict'), { status: 409, data: { code: 'TEMPLATE_VERSION_CONFLICT', message: 'Someone else changed it' } });
      }
      const codes = t.permissionCodes.filter((x) => !c.remove.includes(x)).concat(c.add);
      return { ...t, name: c.name ?? t.name, description: c.description ?? t.description, permissionCodes: codes, version: `${t.version}+` };
    });
    server = server.map((t) => saved.find((s) => s.id === t.id) || t);
    return { templates: structuredClone(saved) };
  });
  vi.spyOn(api.owner.templates, 'create').mockImplementation(async (payload) => {
    calls.create.push(payload);
    return template('t9', payload.name, payload.permissionCodes);
  });
  vi.spyOn(api.owner.templates, 'delete').mockImplementation(async (id) => {
    calls.delete.push(id);
  });
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

const settle = () => act(async () => {
  await new Promise((r) => setTimeout(r, 20));
});

async function open(path) {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 300_000 } } });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <QueryClientProvider client={queryClient}>
          <Link to="/owner/plans" data-testid="away">Plans</Link>
          <Link to="/login" data-testid="login">Login</Link>
          <Routes>
            {['owner', 'developer'].map((panel) => [
              <Route key={`${panel}m`} path={`/${panel}/permission-matrix`} element={<OwnerPermissionMatrixView />} />,
              <Route key={`${panel}t`} path={`/${panel}/templates`} element={<OwnerPermissionTemplatesView />} />,
            ])}
            <Route path="/owner/plans" element={<p>plans page</p>} />
            <Route path="/login" element={<p>login page</p>} />
          </Routes>
        </QueryClientProvider>
      </MemoryRouter>
    );
  });
  await settle();
}

const box = (label) => container.querySelector(`input[aria-label="${label}"]`);
const button = (text, scope = container) => Array.from(scope.querySelectorAll('button')).find((b) => b.textContent.trim().startsWith(text));
const labelled = (label) => container.querySelector(`[aria-label="${label}"]`);
const click = async (el) => {
  await act(async () => el.click());
  await settle();
};
const type = (el, value) => act(async () => {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
const dialog = () => container.querySelector('[data-testid="unsaved-changes-dialog"]');
const writes = () => calls.save.length + calls.create.length + calls.delete.length + calls.other;
const submit = async () => {
  await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await settle();
};

describe('Permission Matrix staged editing', () => {
  it('sends nothing while editing, then one request with only the differences', async () => {
    await open('/owner/permission-matrix');
    expect(button('Save Changes')).toBeUndefined();
    for (let i = 3; i < 13; i += 1) await click(box(`Alpha - code.${i}`));
    await click(box('Alpha - code.0'));
    await click(labelled('Select all shown permissions for Beta'));
    await click(labelled('Deselect all shown permissions for Beta'));
    await type(container.querySelector('input[type="text"]'), 'code.1');
    await click(button('Billing'));
    expect(writes()).toBe(0);
    expect(calls.get).toBe(1);
    expect(calls.list).toBe(0);
    expect(container.textContent).toContain('12 unsaved changes in 2 templates');

    await click(button('Save Changes'));
    expect(calls.save).toHaveLength(1);
    const alpha = calls.save[0].find((c) => c.templateId === 't1');
    expect(alpha).toMatchObject({ version: 't1-v1', remove: ['code.0'] });
    expect(alpha.add).toHaveLength(10);
    // Beta's locked code.36 is untouched
    expect(calls.save[0].find((c) => c.templateId === 't2')).toMatchObject({ add: [], remove: ['code.2'] });
    expect(writes()).toBe(1);
    expect(calls.get).toBe(1); // no reload after saving
    expect(container.textContent).toContain('Saved 12 changes in 2 templates');
    expect(button('Save Changes')).toBeUndefined();
  });

  it('undoing a change by hand or with Discard leaves nothing to save', async () => {
    await open('/owner/permission-matrix');
    await click(box('Alpha - code.5'));
    expect(box('Alpha - code.5').closest('td').dataset.changed).toBe('true');
    await click(box('Alpha - code.5'));
    expect(button('Save Changes')).toBeUndefined();
    await click(box('Alpha - code.5'));
    await click(button('Discard Changes'));
    expect(box('Alpha - code.5').checked).toBe(false);
    expect(button('Save Changes')).toBeUndefined();
    expect(writes()).toBe(0);
  });

  it('Select All skips locked codes, and a locked code can be neither added nor removed', async () => {
    await open('/owner/permission-matrix');
    await click(labelled('Select all shown permissions for Alpha'));
    expect(permissionDrafts.get().drafts.t1.codes['code.36']).toBeUndefined();
    expect(Object.keys(permissionDrafts.get().drafts.t1.codes)).toHaveLength(34);
    expect(box('Alpha - code.36').disabled).toBe(true);
    expect(box('Beta - code.36').disabled).toBe(true);
    expect(box('Beta - code.36').checked).toBe(true);
  });

  it('a failed save keeps the draft and can be retried; a double click saves once', async () => {
    await open('/owner/permission-matrix');
    await click(box('Alpha - code.5'));
    api.owner.permissionMatrix.applyChanges.mockRejectedValueOnce(new Error('Unable to connect'));
    await click(button('Save Changes'));
    expect(container.textContent).toContain('Unable to connect');
    expect(box('Alpha - code.5').checked).toBe(true);
    const save = button('Save Changes');
    await act(async () => {
      save.click();
      save.click();
    });
    await settle();
    expect(calls.save).toHaveLength(1);
    expect(button('Save Changes')).toBeUndefined();
  });

  it('a conflict keeps the edits, shows the latest version and needs a decision before saving', async () => {
    await open('/owner/permission-matrix');
    await click(box('Alpha - code.5'));
    server[0] = template('t1', 'Alpha', ['code.0', 'code.1', 'code.7'], { version: 't1-v2' });
    await click(button('Save Changes'));
    expect(container.querySelector('[data-testid="permission-conflict"]').textContent).toContain('Alpha');
    expect(box('Alpha - code.7').checked).toBe(true);
    expect(box('Alpha - code.5').checked).toBe(true);
    expect(button('Save Changes').disabled).toBe(true);
    await click(button('Keep My Changes'));
    await click(button('Save Changes'));
    expect(calls.save[1]).toEqual([{ templateId: 't1', version: 't1-v2', add: ['code.5'], remove: [] }]);
    expect(server[0].permissionCodes).toEqual(['code.0', 'code.1', 'code.7', 'code.5']);
  });

  it('a retry after a lost response finds its change already saved', async () => {
    await open('/owner/permission-matrix');
    await click(box('Alpha - code.5'));
    server[0] = template('t1', 'Alpha', ['code.0', 'code.1', 'code.5'], { version: 't1-v2' });
    await click(button('Save Changes'));
    expect(button('Save Changes')).toBeUndefined();
    expect(container.querySelector('[data-testid="permission-conflict"]')).toBeNull();
    expect(box('Alpha - code.5').checked).toBe(true);
  });

  it('asks before leaving, and never holds back the login page', async () => {
    await open('/owner/permission-matrix');
    await click(box('Alpha - code.5'));
    await click(container.querySelector('[data-testid="away"]'));
    expect(dialog()).toBeTruthy();
    await click(button('Cancel', dialog()));
    expect(dialog()).toBeNull();
    expect(box('Alpha - code.5').checked).toBe(true);
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    await click(container.querySelector('[data-testid="away"]'));
    await click(button('Save Changes', dialog()));
    expect(calls.save).toHaveLength(1);
    expect(container.textContent).toContain('plans page');
  });

  it('lets the session end without a question', async () => {
    await open('/owner/permission-matrix');
    await click(box('Alpha - code.5'));
    await click(container.querySelector('[data-testid="login"]'));
    expect(container.textContent).toContain('login page');
  });

  it.each([37, 300])('a click redraws one row of a %i-permission matrix', async (size) => {
    const all = Array.from({ length: size }, (_, i) => ({ code: `code.${i}`, description: '', area: AREAS[i % 6], ownerHolds: true }));
    api.owner.permissionMatrix.get.mockImplementation(async () => ({ allPermissions: all, templates: structuredClone(server) }));
    // every row reads its label once per render
    let rowRenders = 0;
    all.forEach((p) => Object.defineProperty(PERMISSION_LABELS, p.code, {
      configurable: true,
      get() {
        rowRenders += 1;
        return undefined;
      },
    }));
    try {
      await open('/developer/permission-matrix');
      expect(rowRenders).toBeGreaterThanOrEqual(size);
      rowRenders = 0;
      await click(box('Alpha - code.5'));
      expect(rowRenders).toBe(1);
    } finally {
      all.forEach((p) => delete PERMISSION_LABELS[p.code]);
    }
  });

  it('the Developer template is locked for an Owner and editable in the Developer panel', async () => {
    await open('/owner/permission-matrix');
    expect(box('DEVELOPER_DEFAULT - code.1').disabled).toBe(true);
    act(() => root.unmount());
    container.remove();
    await open('/developer/permission-matrix');
    expect(box('DEVELOPER_DEFAULT - code.1').disabled).toBe(false);
    await click(box('DEVELOPER_DEFAULT - code.1'));
    await click(button('Save Changes'));
    expect(calls.save[0]).toEqual([{ templateId: 't3', version: 't3-v1', add: ['code.1'], remove: [] }]);
  });
});

describe('Permission Templates staged editing', () => {
  const codeBox = (code) => Array.from(container.querySelectorAll('form label'))
    .find((l) => l.querySelector('input[type="checkbox"]') && l.querySelector('span')?.textContent === code)
    ?.querySelector('input');

  it('loads once and creates a complete template with one request', async () => {
    await open('/owner/templates');
    expect(calls.get).toBe(1);
    expect(calls.list).toBe(0);
    await click(button('New Template'));
    await type(container.querySelector('input[placeholder="e.g. Finance Admin"]'), 'Fresh');
    for (const code of ['code.3', 'code.4', 'code.5']) await click(codeBox(code));
    expect(writes()).toBe(0);
    await submit();
    expect(calls.create).toEqual([{ name: 'Fresh', description: '', permissionCodes: ['code.3', 'code.4', 'code.5'] }]);
    expect(writes()).toBe(1);
    expect(calls.get).toBe(1);
    expect(container.textContent).toContain('Fresh');
    expect(container.querySelector('form')).toBeNull();
  });

  it('saves only the changed fields and codes of an edited template', async () => {
    await open('/owner/templates');
    await click(labelled('Edit Alpha'));
    expect(button('Save Changes').disabled).toBe(true);
    await type(container.querySelector('input[placeholder="e.g. Finance Admin"]'), 'Alpha Two');
    await click(codeBox('code.5'));
    expect(writes()).toBe(0);
    await submit();
    expect(calls.save).toEqual([[{ templateId: 't1', version: 't1-v1', name: 'Alpha Two', add: ['code.5'], remove: [] }]]);
    expect(writes()).toBe(1);
    expect(calls.get).toBe(1);
    expect(container.textContent).toContain('Alpha Two');
  });

  it('closing with changes asks: Cancel keeps, Discard drops, Save saves', async () => {
    await open('/owner/templates');
    await click(labelled('Edit Alpha'));
    await click(codeBox('code.5'));
    const closeForm = () => click(button('Cancel', container.querySelector('form')));
    await closeForm();
    await click(button('Cancel', dialog()));
    expect(codeBox('code.5').checked).toBe(true);
    await closeForm();
    await click(button('Discard', dialog()));
    expect(container.querySelector('form')).toBeNull();
    expect(writes()).toBe(0);
    await click(labelled('Edit Alpha'));
    expect(codeBox('code.5').checked).toBe(false);
    await click(codeBox('code.5'));
    await closeForm();
    await click(button('Save Changes', dialog()));
    expect(calls.save).toHaveLength(1);
    expect(container.querySelector('form')).toBeNull();
  });

  it('a template edited in the Matrix shows the same draft in the Templates page', async () => {
    await open('/owner/permission-matrix');
    await click(box('Alpha - code.5'));
    await click(Array.from(container.querySelectorAll('a')).find((a) => a.textContent.includes('Manage Templates')));
    expect(dialog()).toBeNull();
    expect(container.textContent).toContain('1 unsaved change in 1 template');
    await click(labelled('Edit Alpha'));
    expect(codeBox('code.5').checked).toBe(true);
    expect(calls.get).toBe(1);
  });

  it('a copy starts without codes the user does not hold and is created once', async () => {
    await open('/owner/templates');
    await click(labelled('Duplicate Beta'));
    expect(writes()).toBe(0);
    await type(container.querySelector('input[placeholder="e.g. Finance Admin"]'), 'Beta Copy');
    await submit();
    expect(calls.create).toEqual([{ name: 'Beta Copy', description: '', permissionCodes: ['code.2'] }]);
  });

  it('deletes with one request after confirmation, and not while assigned', async () => {
    await open('/owner/templates');
    await click(labelled('Delete Beta'));
    expect(container.textContent).toContain('assigned to 2 Super Admins');
    expect(button('Confirm Delete').disabled).toBe(true);
    await click(button('Cancel'));
    await click(labelled('Delete Alpha'));
    expect(calls.delete).toEqual([]);
    await click(button('Confirm Delete'));
    expect(calls.delete).toEqual(['t1']);
    expect(writes()).toBe(1);
    expect(calls.get).toBe(1);
    expect(labelled('Edit Alpha')).toBeNull();
  });

  it('drafts of one account are not shown to the next one', () => {
    permissionDrafts.switchAccount('first');
    permissionDrafts.setCodes(server[0], ['code.5'], true);
    permissionDrafts.switchAccount('second');
    expect(permissionDrafts.get().drafts).toEqual({});
    permissionDrafts.switchAccount(null);
  });
});
