import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

const getOverview = vi.fn();
vi.mock('../services/api', () => ({ default: { emailManagement: { getOverview: (...a) => getOverview(...a) } } }));
import EmailHealthPanel from '../components/views/owner/EmailHealthPanel';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
let box;

async function show() {
  box = document.createElement('div');
  document.body.appendChild(box);
  root = createRoot(box);
  await act(async () => root.render(<EmailHealthPanel />));
}

describe('EmailHealthPanel', () => {
  beforeEach(() => {
    getOverview.mockReset();
  });
  afterEach(() => {
    act(() => root.unmount());
    box.remove();
  });

  it('shows approved types, jobs, queue figures and the last failure', async () => {
    getOverview.mockResolvedValue({
      approvedTypes: [
        { featureKey: 'auth.forgot_password', name: 'Password Reset', trigger: 'Reset requested', recipients: 'Owner', mandatory: true, enabled: true },
        { featureKey: 'system.backup_notification', name: 'Backup', trigger: 'Backup failed', recipients: 'Super Admins', mandatory: false, enabled: false },
      ],
      notApprovedTypes: ['inventory.low_stock_alert'],
      jobs: [{ name: 'process-email-outbox', active: true }, { name: 'validity-reminders', active: false }],
      pending: 4, waitingForRetry: 2, failed: 3, skipped: 1, paused: true, retryPolicy: 'Up to 5 attempts',
      lastFailureReason: 'The mail server could not be reached.',
    });
    await show();
    for (const text of ['Password Reset', 'Always on', 'Disabled', 'Off', 'The mail server could not be reached.', 'inventory.low_stock_alert', 'Sending is paused', 'Up to 5 attempts']) {
      expect(box.textContent).toContain(text);
    }
  });

  it('shows an error when the status cannot be loaded', async () => {
    getOverview.mockRejectedValue(new Error('No access'));
    await show();
    expect(box.querySelector('[role="alert"]').textContent).toBe('No access');
  });
});
