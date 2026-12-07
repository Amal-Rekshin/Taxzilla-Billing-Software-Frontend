// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { RequirePermission, RequireRole, usePermission } from '../components/auth/PermissionGuards';
import { authStore } from '../services/api';

function Probe({ code }) {
  const allowed = usePermission(code);
  return <span data-testid="probe">{allowed ? 'ALLOWED' : 'DENIED'}</span>;
}

describe('Phase 1 Frontend Role & Permission Guards', () => {
  beforeEach(() => {
    authStore.clear(true);
  });

  it('usePermission, RequireRole, and RequirePermission enforce role level and permissionCodes', async () => {
    authStore.setUser({
      email: 'sa@taxzilla.in',
      accountType: 'SUPER_ADMIN',
      role: 'ROLE_SUPER_ADMIN',
      level: 3,
      permissionCodes: ['org.view', 'audit.view'],
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <div>
            <Probe code="org.view" />
            <RequirePermission code="org.view" fallback={<span>NO_ORG_VIEW</span>}>
              <span>CAN_VIEW_ORG</span>
            </RequirePermission>
            <RequirePermission code="owner.create" fallback={<span>NO_OWNER_CREATE</span>}>
              <span>CAN_CREATE_OWNER</span>
            </RequirePermission>
            <RequireRole roles={['OWNER', 'DEVELOPER']} fallback={<span>ROLE_BLOCKED</span>}>
              <span>OWNER_ONLY_PANEL</span>
            </RequireRole>
            <RequireRole maxLevel={3} fallback={<span>LEVEL_BLOCKED</span>}>
              <span>LEVEL_3_OR_HIGHER</span>
            </RequireRole>
          </div>
        </MemoryRouter>
      );
    });

    const text = container.textContent || '';
    expect(text).toContain('ALLOWED');
    expect(text).toContain('CAN_VIEW_ORG');
    expect(text).toContain('NO_OWNER_CREATE');
    expect(text).not.toContain('CAN_CREATE_OWNER');
    expect(text).toContain('ROLE_BLOCKED');
    expect(text).not.toContain('OWNER_ONLY_PANEL');
    expect(text).toContain('LEVEL_3_OR_HIGHER');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});

