// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../services/api';
import SchedulerConsole from '../components/views/scheduler/SchedulerConsole';
import { formFromSchedule, scheduleFromForm } from '../components/views/scheduler/SchedulerPanels';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const plan = {
  summary: 'Recomputes daily sales totals.',
  steps: ['Aggregate invoices', 'Upsert usage_daily'],
  affectedResources: [{ resource: 'usage_daily', operations: ['UPSERT'], detail: 'last 3 days' }],
  modifiesData: true,
  deletesData: false,
  externalEffects: false,
  reversibility: 'Derived data.',
  failureBehaviour: 'Logged.',
  resourceUsage: 'Not measured: Taxzilla does not record CPU or memory per job.',
  duration: { available: false, note: 'No successful run recorded yet: duration unavailable.' },
  liveImpact: { available: false, note: 'Not requested' },
};

function request(overrides = {}) {
  return {
    id: 'req-1',
    jobCode: 'reconcile-usage-daily',
    jobName: 'Reconcile last 3 days of usage',
    jobSummary: 'Recomputes daily sales totals.',
    requestType: 'EXECUTION',
    source: 'MANUAL',
    status: 'PENDING_APPROVAL',
    risk: 'HIGH',
    reason: 'Monthly correction',
    requestedByRole: 'DEVELOPER',
    requestedByEmail: 'dev@example.test',
    createdAt: new Date().toISOString(),
    scheduledFor: new Date().toISOString(),
    approvalExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    parameters: { maxRetries: 0 },
    plan,
    actions: { canApprove: true, canReject: true, canRequestInfo: true, selfApprovalBlocked: false },
    ...overrides,
  };
}

const overview = {
  totalJobs: 15, activeJobs: 14, pausedJobs: 1, approvalRequiredJobs: 1, pendingApprovals: 1, infoRequested: 0,
  approvedWaiting: 0, successfulExecutions24h: 10, failedExecutions24h: 0, runningJobs: 0, runningApprovedExecutions: 0,
  upcoming: [], executionsHalted: false, globalJobsPaused: false, readOnlyMode: false,
};

let container;
let root;

async function renderConsole(variant, path) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <SchedulerConsole variant={variant} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
}

const buttonByText = (text) => [...container.querySelectorAll('button')].find((b) => b.textContent.includes(text));

describe('SchedulerConsole', () => {
  beforeEach(() => {
    vi.spyOn(api.owner.scheduler, 'overview').mockResolvedValue(overview);
    vi.spyOn(api.dev.scheduler, 'overview').mockResolvedValue({ ...overview, settings: {}, dispatcher: { status: 'HEALTHY' } });
  });

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    vi.restoreAllMocks();
  });

  it('shows a pending approval card with the plan facts and the pending badge', async () => {
    vi.spyOn(api.owner.scheduler, 'requests').mockResolvedValue({ content: [request()] });
    await renderConsole('owner', '/owner/scheduled-jobs?tab=approvals');
    expect(container.textContent).toContain('Reconcile last 3 days of usage');
    expect(container.textContent).toContain('usage_daily');
    expect(container.textContent).toContain('Not measured');
    expect(container.textContent).toContain('Unavailable'); // no fabricated duration
    expect(buttonByText('Approve')).toBeTruthy();
    expect(buttonByText('View full execution plan')).toBeTruthy();
    // Owners do not see raw execution parameters on the card.
    expect(container.textContent).not.toContain('maxRetries');
    expect(buttonByText('Pending approval').textContent).toContain('1');
  });

  it('hides Approve when the server says the viewer cannot approve (self-approval)', async () => {
    vi.spyOn(api.owner.scheduler, 'requests').mockResolvedValue({
      content: [request({ actions: { canApprove: false, canReject: true, canRequestInfo: true, selfApprovalBlocked: true } })],
    });
    await renderConsole('owner', '/owner/scheduled-jobs?tab=approvals');
    expect(buttonByText('Approve')).toBeFalsy();
    expect(container.textContent).toContain('a second person must approve');
  });

  it('approval needs a reason, an explicit confirmation and step-up before it is sent', async () => {
    vi.spyOn(api.owner.scheduler, 'requests').mockResolvedValue({ content: [request()] });
    const approve = vi.spyOn(api.owner.scheduler, 'approve').mockResolvedValue({});
    const stepUp = vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'tok-1' });
    await renderConsole('owner', '/owner/scheduled-jobs?tab=approvals');

    await act(async () => buttonByText('Approve').click());
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    const confirm = [...dialog.querySelectorAll('button')].find((b) => b.textContent.includes('Approve'));
    expect(confirm.disabled).toBe(true);

    const setValue = (el, value) => {
      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    await act(async () => setValue(dialog.querySelector('#sched-approve-reason'), 'Reviewed the plan carefully'));
    expect(confirm.disabled).toBe(true); // still needs the confirmation tick and password
    await act(async () => dialog.querySelector('input[type="checkbox"]').click());
    await act(async () => setValue(dialog.querySelector('#sched-stepup'), 'secret'));
    expect(confirm.disabled).toBe(false);

    await act(async () => confirm.click());
    expect(stepUp).toHaveBeenCalledWith({ password: 'secret' });
    expect(approve).toHaveBeenCalledWith('req-1', { reason: 'Reviewed the plan carefully', recurringDays: null }, 'tok-1');
  });

  it('developer view shows execution parameters and the configuration tabs', async () => {
    vi.spyOn(api.dev.scheduler, 'requests').mockResolvedValue({ content: [request()] });
    await renderConsole('developer', '/developer/jobs?tab=approvals');
    expect(container.textContent).toContain('maxRetries');
    expect(buttonByText('Emergency controls')).toBeTruthy();
    expect(buttonByText('Configuration')).toBeTruthy();
  });

  it('developer dashboard navigates when stat card clicked and shows recent failures with retry/details', async () => {
    vi.spyOn(api.dev.scheduler, 'overview').mockResolvedValue({
      ...overview,
      settings: {
        schedulerEnabled: true,
        approvalTtlMinutes: 1440,
        recurringMaxDays: 30,
        workerConcurrency: 2,
        allowSelfApprovalHighRisk: false,
        schedulerTimezone: 'Asia/Kolkata',
        version: 1,
      },
      dispatcher: { status: 'HEALTHY', activeWorkers: 0, workerPoolSize: 2, queuedExecutions: 0, instanceId: 'node-1' },
      database: { available: true, active: 2, max: 20, idle: 8, total: 10, waiting: 0 },
      runtime: { processCpuLoad: 12.5, heapUsedBytes: 100 * 1024 * 1024, heapMaxBytes: 512 * 1024 * 1024, availableProcessors: 4, note: 'JVM 21' },
      recentFailures: [{ runId: 'r-1', jobCode: 'metricsSnapshotJob', jobName: 'Capture system metrics snapshot', at: new Date().toISOString(), error: 'Timeout', retryAvailable: true }],
    });
    vi.spyOn(api.dev.scheduler, 'jobs').mockResolvedValue([
      { code: 'metricsSnapshotJob', name: 'Capture system metrics snapshot', status: 'ACTIVE', tracked: true, schedule: 'Every 5m', approvalPolicy: 'AUTOMATIC', risk: 'LOW', categoryLabel: 'Monitoring' },
    ]);
    await renderConsole('developer', '/developer/jobs');
    expect(container.textContent).toContain('12.5%');
    expect(container.textContent).toContain('Timeout');
    expect(buttonByText('Retry')).toBeTruthy();
    expect(buttonByText('View details')).toBeTruthy();

    await act(async () => buttonByText('Scheduled jobs').click());
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    expect(container.textContent).toContain('Job registry');
    expect(container.textContent).toContain('Capture system metrics snapshot');
  });

  it('developer configuration tab renders extended settings and emergency tab shows active/pending/history', async () => {
    vi.spyOn(api.dev.scheduler, 'overview').mockResolvedValue({
      ...overview,
      settings: {
        schedulerEnabled: true,
        approvalTtlMinutes: 1440,
        recurringMaxDays: 30,
        workerConcurrency: 2,
        maxConcurrentJobs: 8,
        queueCapacity: 100,
        defaultTimeoutSeconds: 300,
        defaultMaxRetries: 1,
        defaultRetryBackoffSeconds: 60,
        schedulerTimezone: 'Asia/Kolkata',
        allowSelfApprovalHighRisk: false,
        version: 1,
      },
      dispatcher: { status: 'HEALTHY', activeWorkers: 0, workerPoolSize: 2 },
      activeExecutions: [{ id: 'a1', jobCode: 'metricsSnapshotJob', type: 'DIRECT_EXECUTION', claimedBy: 'node-1', startedAt: new Date().toISOString() }],
      pendingQueue: [{ id: 'p1', jobCode: 'reconcile-usage-daily', status: 'PENDING_APPROVAL', scheduledFor: new Date().toISOString(), requesterEmail: 'dev@taxzilla.in' }],
      emergencyHistory: [{ id: 1, jobCode: 'scheduler', type: 'EMERGENCY_HALT', message: 'Maintenance drill', actorRole: 'DEVELOPER', at: new Date().toISOString() }],
    });

    await renderConsole('developer', '/developer/jobs?tab=config');
    expect(container.textContent).toContain('Scheduler configuration');
    expect(container.textContent).toContain('Scheduler timezone');
    expect(buttonByText('Reset to defaults')).toBeTruthy();

    await act(async () => buttonByText('Emergency controls').click());
    expect(container.textContent).toContain('Active jobs (1)');
    expect(container.textContent).toContain('Pending jobs (1)');
    expect(container.textContent).toContain('Maintenance drill');
    expect(buttonByText('Stop running jobs')).toBeTruthy();
    expect(buttonByText('Run emergency recovery')).toBeTruthy();
  });

  const rowJob = (over = {}) => ({
    code: 'invoice-qr-reconcile', name: 'Check invoice QR payments', status: 'ACTIVE', tracked: true, schedulable: true, canStop: true,
    schedule: 'Every 5 minutes', approvalPolicy: 'AUTOMATIC', risk: 'LOW', categoryLabel: 'Payments', enabled: true, paused: false, ...over,
  });
  const openJobs = async (jobs) => {
    vi.spyOn(api.dev.scheduler, 'jobs').mockResolvedValue(jobs);
    await renderConsole('developer', '/developer/jobs?tab=jobs');
  };
  const type = (id, value) => {
    const el = document.getElementById(id);
    const proto = { TEXTAREA: window.HTMLTextAreaElement, SELECT: window.HTMLSelectElement }[el.tagName] || window.HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, value);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  };
  const dialogButton = (text) =>
    [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.includes(text));

  it('runs a safe job from the list, without opening the job behind the button', async () => {
    const run = vi.spyOn(api.dev.scheduler, 'runNow').mockResolvedValue({ status: 'STARTED' });
    const detail = vi.spyOn(api.dev.scheduler, 'job');
    await openJobs([rowJob()]);
    await act(async () => buttonByText('Run').click());
    expect(run).toHaveBeenCalledWith('invoice-qr-reconcile');
    expect(container.textContent).toContain('Started.');
    expect(detail).not.toHaveBeenCalled();
  });

  it('a job that needs approval asks for it instead of running', async () => {
    const run = vi.spyOn(api.dev.scheduler, 'runNow');
    await openJobs([rowJob({ approvalPolicy: 'EVERY_EXECUTION', risk: 'HIGH' })]);
    await act(async () => buttonByText('Run').click());
    expect(run).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
  });

  it('Run is off for a paused or disabled job, and log writers have no buttons', async () => {
    await openJobs([
      rowJob({ paused: true, status: 'PAUSED' }),
      rowJob({ code: 'b', name: 'B', enabled: false, status: 'DISABLED' }),
      { code: 'AuditLogService.flushQueue', name: 'Saves audit log entries', status: 'INFRASTRUCTURE', tracked: false },
    ]);
    const runs = [...container.querySelectorAll('tbody button')].filter((b) => b.textContent.trim() === 'Run');
    expect(runs.map((b) => b.disabled)).toEqual([true, true]);
    expect(buttonByText('Resume')).toBeTruthy();
    expect(container.textContent).toContain('Always on');
  });

  it('stops a running job after a reason and step-up', async () => {
    vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'tok' });
    const stop = vi.spyOn(api.dev.scheduler, 'stop').mockResolvedValue({ message: 'Stopping. The job ends at its next safe point.' });
    await openJobs([rowJob({ currentlyRunning: true })]);
    await act(async () => buttonByText('Stop').click());
    expect(dialogButton('Stop job').disabled).toBe(true);
    await act(async () => { type('sched-reason', 'wrong time'); type('sched-stepup', 'pw'); });
    await act(async () => dialogButton('Stop job').click());
    expect(stop).toHaveBeenCalledWith('invoice-qr-reconcile', 'wrong time', 'tok');
    expect(container.textContent).toContain('next safe point');
  });

  it('changes a schedule, shows the next runs and can return to the default', async () => {
    vi.spyOn(api.auth, 'stepUp').mockResolvedValue({ stepUpToken: 'tok' });
    const preview = vi.spyOn(api.dev.scheduler, 'previewSchedule').mockResolvedValue({ nextRuns: ['2026-12-04T02:30:00+05:30'] });
    const update = vi.spyOn(api.dev.scheduler, 'updateSchedule').mockResolvedValue({});
    const reset = vi.spyOn(api.dev.scheduler, 'resetSchedule').mockResolvedValue({});
    await openJobs([rowJob({ customSchedule: { type: 'CRON', cron: '0 0 2 * * MON,FRI', zone: 'Asia/Kolkata' } })]);
    await act(async () => [...container.querySelectorAll('tbody button')].find((b) => b.textContent.includes('Schedule')).click());
    expect(document.getElementById('sched-mode').value).toBe('weekly');
    expect(document.getElementById('sched-time').value).toBe('02:00');
    await act(async () => type('sched-mode', 'interval'));
    await act(async () => { type('sched-every', '20'); });
    await act(async () => dialogButton('Show next runs').click());
    expect(preview).toHaveBeenCalledWith('invoice-qr-reconcile', { type: 'INTERVAL', intervalSeconds: 1200 });
    expect(document.querySelector('[role="dialog"]').textContent).toContain('Next runs');
    await act(async () => { type('sched-schedule-reason', 'less load'); type('sched-stepup', 'pw'); });
    await act(async () => dialogButton('Save schedule').click());
    expect(update).toHaveBeenCalledWith('invoice-qr-reconcile', { type: 'INTERVAL', intervalSeconds: 1200, reason: 'less load' }, 'tok');
    await act(async () => [...container.querySelectorAll('tbody button')].find((b) => b.textContent.includes('Schedule')).click());
    await act(async () => { type('sched-schedule-reason', 'undo this'); type('sched-stepup', 'pw'); });
    await act(async () => dialogButton('Use default schedule').click());
    expect(reset).toHaveBeenCalledWith('invoice-qr-reconcile', 'undo this', 'tok');
  });

  it('the schedule form and the saved pattern convert both ways', () => {
    for (const cron of ['0 5 3 * * *', '0 0 2 * * MON,FRI', '0 30 23 15 * *', '0 0/10 9-18 * * *']) {
      expect(scheduleFromForm(formFromSchedule({ type: 'CRON', cron }))).toEqual({ type: 'CRON', cron });
    }
    for (const intervalSeconds of [45, 900, 7200]) {
      expect(scheduleFromForm(formFromSchedule({ type: 'INTERVAL', intervalSeconds }))).toEqual({ type: 'INTERVAL', intervalSeconds });
    }
  });

  it('the Owner panel has no run, stop or schedule buttons', async () => {
    vi.spyOn(api.owner.scheduler, 'jobs').mockResolvedValue([rowJob({ currentlyRunning: true })]);
    await renderConsole('owner', '/owner/scheduled-jobs?tab=jobs');
    expect(container.querySelectorAll('tbody button')).toHaveLength(0);
  });
});
