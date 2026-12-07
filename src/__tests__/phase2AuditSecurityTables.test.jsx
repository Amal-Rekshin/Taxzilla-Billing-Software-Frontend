// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GlobalAuditLogsView from '../components/views/superadmin/GlobalAuditLogsView';
import api from '../services/api';

describe('Phase 2: GlobalAuditLogsView & Reusable Audit/Security Tables', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders AuditTrailTable, LoginHistoryTable, Failed Logins, and SecurityEventsTable', async () => {
    vi.spyOn(api.audit, 'list').mockResolvedValue({
      content: [
        {
          id: 'a-1',
          createdAt: '2026-11-12T10:00:00Z',
          actorEmail: 'owner@taxzilla.in',
          actorRole: 'OWNER',
          actorLevel: 2,
          action: 'PLAN_CHANGED',
          organizationName: 'Platform',
          result: 'SUCCESS',
          reason: 'Upgraded tier',
          metadata: '{"plan":"PRO"}',
        },
      ],
      totalPages: 1,
    });
    vi.spyOn(api.security, 'loginHistory').mockResolvedValue({
      content: [
        {
          id: 'l-1',
          createdAt: '2026-11-12T10:05:00Z',
          email: 'admin1@taxzilla.in',
          success: true,
          ip: '10.0.0.1',
        },
      ],
      totalPages: 1,
    });
    vi.spyOn(api.security, 'failedLogins').mockResolvedValue({
      content: [
        {
          id: 'f-1',
          createdAt: '2026-11-12T10:06:00Z',
          email: 'user1@taxzilla.in',
          success: false,
          ip: '10.0.0.2',
          failureReason: 'Invalid password',
        },
      ],
      totalPages: 1,
    });
    vi.spyOn(api.security, 'events').mockResolvedValue({
      content: [
        {
          id: 'e-1',
          createdAt: '2026-11-12T10:07:00Z',
          type: 'LOCKOUT',
          ip: '10.0.0.2',
          details: 'Account locked for 15 minutes after 5 failed login attempts',
        },
      ],
      totalPages: 1,
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <GlobalAuditLogsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });

    expect(container.textContent).toContain('PLAN_CHANGED');
    expect(container.textContent).toContain('owner@taxzilla.in');

    // Switch to Login History
    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));
    await act(async () => { tabs.find((t) => t.textContent.includes('Login History')).click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(container.textContent).toContain('admin1@taxzilla.in');

    // Switch to Failed Logins
    await act(async () => { tabs.find((t) => t.textContent.includes('Failed Logins')).click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(container.textContent).toContain('Invalid password');

    // Switch to Security Events
    await act(async () => { tabs.find((t) => t.textContent.includes('Security Events')).click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(container.textContent).toContain('LOCKOUT');

    await act(async () => { root.unmount(); });
    container.remove();
  });
});

