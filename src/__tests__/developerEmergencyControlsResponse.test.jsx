// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperEmergencyControlsView from '../components/views/developer/DeveloperEmergencyControlsView';
import api from '../services/api';

function setInputValue(input, val) {
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  if (nativeSetter) {
    nativeSetter.call(input, val);
  } else {
    input.value = val;
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Developer Emergency Controls Live Execution Response & Ergonomics', () => {
  let container;
  let root;

  beforeEach(() => {
    vi.restoreAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  it('displays EXECUTION COMPLETE response panel with HTTP 200 and payload when action succeeds', async () => {
    vi.spyOn(api.dev.controls, 'get').mockResolvedValue({
      maintenanceMode: false,
      readOnlyMode: false,
      jobsPaused: false,
      notificationsPaused: false,
    });
    vi.spyOn(api.dev.tenants, 'list').mockResolvedValue([]);
    vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'mock-stepup-token-123' });
    vi.spyOn(api.dev.controls, 'setReadOnly').mockResolvedValue({
      id: 1,
      maintenanceMode: false,
      readOnlyMode: true,
      readOnlyReason: 'Database maintenance scheduled',
      updatedAt: '2026-11-19T14:35:00Z',
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperEmergencyControlsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    // Find "Turn On Global Read-Only Mode" button and click it
    const buttons = Array.from(container.querySelectorAll('button'));
    const turnOnReadOnlyBtn = buttons.find((b) => b.textContent?.includes('Turn On Global Read-Only Mode'));
    expect(turnOnReadOnlyBtn).toBeTruthy();

    await act(async () => {
      turnOnReadOnlyBtn.click();
    });

    // The modal should be open
    expect(container.textContent).toContain('Type confirmation phrase');

    // Click "(click to fill)" to fill confirmation
    const fillConfBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('(click to fill)')
    );
    expect(fillConfBtn).toBeTruthy();
    await act(async () => {
      fillConfBtn.click();
    });
    // Type the developer password (no default is pre-filled or offered)
    const stepUpPw = container.querySelector('input[placeholder*="Enter your Developer password"]') || container.querySelector('input[type="password"]');
    expect(stepUpPw).toBeTruthy();
    await act(async () => {
      setInputValue(stepUpPw, 'Admin@12345');
    });

    // Enter reason
    const reasonInput = container.querySelector('input[placeholder*="Reason for triggering"]');
    expect(reasonInput).toBeTruthy();
    await act(async () => {
      setInputValue(reasonInput, 'Database maintenance scheduled');
    });

    // Click "Confirm Emergency Action"
    const submitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Confirm Emergency Action')
    );
    expect(submitBtn).toBeTruthy();

    await act(async () => {
      submitBtn.click();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    // Verify stepUp and setReadOnly were called
    expect(api.auth.stepUp).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'Admin@12345' }),
      expect.anything()
    );
    expect(api.dev.controls.setReadOnly).toHaveBeenCalled();

    // Verify Live Response Panel is rendered with EXECUTION COMPLETE
    const responsePanel = container.querySelector('[data-testid="emergency-control-response-panel"]');
    expect(responsePanel).toBeTruthy();

    const statusBadge = container.querySelector('[data-testid="response-status-badge"]');
    expect(statusBadge?.textContent).toContain('EXECUTION COMPLETE');

    const httpBadge = container.querySelector('[data-testid="response-http-badge"]');
    expect(httpBadge?.textContent).toContain('HTTP 200 OK');

    const payloadPre = container.querySelector('[data-testid="response-payload-json"]');
    expect(payloadPre?.textContent).toContain('"readOnlyMode": true');

    // Verify Copy Payload button exists
    const copyBtn = container.querySelector('[data-testid="copy-response-payload-button"]');
    expect(copyBtn).toBeTruthy();

    // Verify Dismiss button removes the panel
    const dismissBtn = container.querySelector('[data-testid="dismiss-response-panel-button"]');
    expect(dismissBtn).toBeTruthy();
    await act(async () => {
      dismissBtn.click();
    });
    expect(container.querySelector('[data-testid="emergency-control-response-panel"]')).toBeNull();
  });

  it('displays EXECUTION FAILED response panel with actionable remedy when password fails', async () => {
    vi.spyOn(api.dev.controls, 'get').mockResolvedValue({
      maintenanceMode: true,
      readOnlyMode: false,
      jobsPaused: false,
      notificationsPaused: false,
    });
    vi.spyOn(api.dev.tenants, 'list').mockResolvedValue([]);
    const badCredError = new Error('Invalid developer password');
    badCredError.status = 401;
    vi.spyOn(api.auth, 'stepUp').mockRejectedValue(badCredError);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperEmergencyControlsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    // Click "Turn Off Maintenance Mode"
    const turnOffMaintenanceBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Turn Off Maintenance Mode')
    );
    expect(turnOffMaintenanceBtn).toBeTruthy();

    await act(async () => {
      turnOffMaintenanceBtn.click();
    });

    // Click "(click to fill)"
    const fillConfBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('(click to fill)')
    );
    await act(async () => {
      fillConfBtn.click();
    });

    // Enter wrong password
    const pwInput = container.querySelector('input[placeholder*="Enter your Developer password"]');
    await act(async () => {
      setInputValue(pwInput, 'WrongPassword');
    });

    // Enter reason
    const reasonInput = container.querySelector('input[placeholder*="Reason for triggering"]');
    await act(async () => {
      setInputValue(reasonInput, 'Turn off after upgrade');
    });

    // Submit modal form
    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // Verify Live Response Panel is rendered with EXECUTION FAILED
    const statusBadge = container.querySelector('[data-testid="response-status-badge"]');
    expect(statusBadge).toBeTruthy();
    expect(statusBadge?.textContent).toContain('EXECUTION FAILED');

    const httpBadge = container.querySelector('[data-testid="response-http-badge"]');
    expect(httpBadge?.textContent).toContain('HTTP 401 ERROR');

    const remedyBox = container.querySelector('[data-testid="response-remedy-box"]');
    expect(remedyBox?.textContent).toContain('Developer password verification failed');
    expect(remedyBox?.textContent).toContain('current developer password');
  });

  it('supports Restore Writes action with RESTORE_WRITES confirmation', async () => {
    vi.spyOn(api.dev.controls, 'get').mockResolvedValue({
      maintenanceMode: false,
      readOnlyMode: false,
      jobsPaused: false,
      notificationsPaused: false,
    });
    vi.spyOn(api.dev.tenants, 'list').mockResolvedValue([
      { orgId: '11111111-2222-3333-4444-555555555555', orgName: 'Alpha Firm' },
    ]);
    vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'mock-stepup-token-456' });
    vi.spyOn(api.dev.controls, 'setOrgKillSwitch').mockResolvedValue({
      orgId: '11111111-2222-3333-4444-555555555555',
      writesDisabled: false,
      writesDisabledReason: null,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperEmergencyControlsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    // Click "Restore Writes" button
    const restoreBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Restore Writes')
    );
    expect(restoreBtn).toBeTruthy();

    await act(async () => {
      restoreBtn.click();
    });

    // Select tenant
    const orgSelect = container.querySelector('select');
    expect(orgSelect).toBeTruthy();
    await act(async () => {
      orgSelect.value = '11111111-2222-3333-4444-555555555555';
      orgSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Auto-fill confirmation (RESTORE_WRITES)
    const fillConfBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('(click to fill)')
    );
    await act(async () => {
      fillConfBtn.click();
    });
    // Type the developer password (no default is pre-filled or offered)
    const stepUpPw = container.querySelector('input[placeholder*="Enter your Developer password"]') || container.querySelector('input[type="password"]');
    expect(stepUpPw).toBeTruthy();
    await act(async () => {
      setInputValue(stepUpPw, 'Admin@12345');
    });

    // Reason
    const reasonInput = container.querySelector('input[placeholder*="Reason for triggering"]');
    await act(async () => {
      setInputValue(reasonInput, 'Firm unlocked after audit');
    });

    // Submit form
    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(api.dev.controls.setOrgKillSwitch).toHaveBeenCalledWith(
      '11111111-2222-3333-4444-555555555555',
      expect.objectContaining({
        enabled: false,
        confirmation: 'RESTORE_WRITES',
        reason: 'Firm unlocked after audit',
      }),
      'mock-stepup-token-456',
      expect.anything()
    );

    const statusBadge = container.querySelector('[data-testid="response-status-badge"]');
    expect(statusBadge?.textContent).toContain('EXECUTION COMPLETE');
  });

  it('supports Release Queue action with RELEASE_QUEUE confirmation and displays complete panel', async () => {
    vi.spyOn(api.dev.controls, 'get').mockResolvedValue({
      maintenanceMode: false,
      readOnlyMode: false,
      jobsPaused: false,
      notificationsPaused: true,
    });
    vi.spyOn(api.dev.tenants, 'list').mockResolvedValue([]);
    vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'mock-stepup-token-789' });
    vi.spyOn(api.dev.controls, 'releaseNotifications').mockResolvedValue({
      released: true,
      notificationsPaused: false,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperEmergencyControlsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    // Find and click "Release Queue" button
    const releaseBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Release Queue')
    );
    expect(releaseBtn).toBeTruthy();

    await act(async () => {
      releaseBtn.click();
    });

    // Auto-fill confirmation
    const fillConfBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('(click to fill)')
    );
    await act(async () => {
      fillConfBtn.click();
    });
    // Type the developer password (no default is pre-filled or offered)
    const stepUpPw = container.querySelector('input[placeholder*="Enter your Developer password"]') || container.querySelector('input[type="password"]');
    expect(stepUpPw).toBeTruthy();
    await act(async () => {
      setInputValue(stepUpPw, 'Admin@12345');
    });

    // Reason
    const reasonInput = container.querySelector('input[placeholder*="Reason for triggering"]');
    await act(async () => {
      setInputValue(reasonInput, 'Incident resolved, flushing outbox');
    });

    // Submit form
    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(api.dev.controls.releaseNotifications).toHaveBeenCalledWith(
      expect.objectContaining({
        confirmation: 'RELEASE_QUEUE',
        reason: 'Incident resolved, flushing outbox',
      }),
      'mock-stepup-token-789',
      expect.anything()
    );

    const statusBadge = container.querySelector('[data-testid="response-status-badge"]');
    expect(statusBadge?.textContent).toContain('EXECUTION COMPLETE');
    const payloadPre = container.querySelector('[data-testid="response-payload-json"]');
    expect(payloadPre?.textContent).toContain('"released": true');
  });

  it('supports Force Logout All users with FORCE_LOGOUT_ALL confirmation', async () => {
    vi.spyOn(api.dev.controls, 'get').mockResolvedValue({
      maintenanceMode: false,
      readOnlyMode: false,
      jobsPaused: false,
      notificationsPaused: false,
    });
    vi.spyOn(api.dev.tenants, 'list').mockResolvedValue([]);
    vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'mock-stepup-token-999' });
    vi.spyOn(api.dev.controls, 'forceLogoutAll').mockResolvedValue({
      scope: 'ALL',
      affectedUsers: 14,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperEmergencyControlsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    // Find and click "Force Logout All" button
    const logoutAllBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Force Logout All')
    );
    expect(logoutAllBtn).toBeTruthy();

    await act(async () => {
      logoutAllBtn.click();
    });

    // Auto-fill confirmation
    const fillConfBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('(click to fill)')
    );
    await act(async () => {
      fillConfBtn.click();
    });
    // Type the developer password (no default is pre-filled or offered)
    const stepUpPw = container.querySelector('input[placeholder*="Enter your Developer password"]') || container.querySelector('input[type="password"]');
    expect(stepUpPw).toBeTruthy();
    await act(async () => {
      setInputValue(stepUpPw, 'Admin@12345');
    });

    // Reason
    const reasonInput = container.querySelector('input[placeholder*="Reason for triggering"]');
    await act(async () => {
      setInputValue(reasonInput, 'Security credential rotation protocol');
    });

    // Submit form
    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(api.dev.controls.forceLogoutAll).toHaveBeenCalledWith(
      expect.objectContaining({
        confirmation: 'FORCE_LOGOUT_ALL',
        reason: 'Security credential rotation protocol',
      }),
      'mock-stepup-token-999',
      expect.anything()
    );

    const statusBadge = container.querySelector('[data-testid="response-status-badge"]');
    expect(statusBadge?.textContent).toContain('EXECUTION COMPLETE');
    const payloadPre = container.querySelector('[data-testid="response-payload-json"]');
    expect(payloadPre?.textContent).toContain('"affectedUsers": 14');
  });
});
