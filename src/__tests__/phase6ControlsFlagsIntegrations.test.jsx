// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SystemStatusBanner from '../components/common/SystemStatusBanner';
import DeveloperEmergencyControlsView from '../components/views/developer/DeveloperEmergencyControlsView';
import DeveloperFeatureFlagsView from '../components/views/developer/DeveloperFeatureFlagsView';
import api, { authStore } from '../services/api';

describe('Phase 6: Feature Flags & Emergency Controls', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Feature Flags and Emergency Controls views', async () => {
    vi.spyOn(api.dev.flags, 'list').mockResolvedValue([
      {
        id: 'f-1',
        key: 'beta_gst_ai',
        description: 'GST AI Assistant',
        enabled: true,
        scopeType: 'ORG_LIST',
        organizationIds: ['org-1'],
        updatedBy: 'dev-1',
        updatedAt: '2026-11-12T10:00:00Z',
      },
    ]);
    vi.spyOn(api.dev.controls, 'get').mockResolvedValue({
      maintenanceMode: false,
      readOnlyMode: true,
      jobsPaused: false,
      notificationsPaused: false,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperFeatureFlagsView />
            <DeveloperEmergencyControlsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.textContent).toContain('Feature Flags');
    expect(container.textContent).toContain('beta_gst_ai');
    expect(container.textContent).toContain('Emergency Controls');
    expect(container.textContent).toContain('Global Read-Only Mode');

    act(() => root.unmount());
    container.remove();
  });

  it('renders SystemStatusBanner', async () => {
    vi.spyOn(api.systemStatus, 'get').mockResolvedValue({
      maintenance: false,
      readOnly: true,
      bannerMessage: 'System is currently in Read-Only Mode: Incident #42',
    });
    vi.spyOn(authStore, 'getToken').mockReturnValue('fake-jwt');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <SystemStatusBanner />
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.querySelector('[data-testid="system-status-banner"]')?.textContent).toContain('Read-Only Mode: Incident #42');

    act(() => root.unmount());
    container.remove();
  });

  it('registers Phase 6 routes in App.jsx and verifies removed routes', () => {
    const appPath = path.resolve(process.cwd(), 'src/App.jsx');
    const appContent = fs.readFileSync(appPath, 'utf8');
    expect(appContent).toContain('<Route path="flags" element={<DeveloperFeatureFlagsView />} />');
    expect(appContent).toContain('<Route path="controls" element={<DeveloperEmergencyControlsView />} />');
    expect(appContent).not.toContain('<Route path="api-keys"');
    expect(appContent).not.toContain('<Route path="webhooks"');
  });
});
