// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperAlertsView from '../components/views/developer/DeveloperAlertsView';
import DeveloperHealthView from '../components/views/developer/DeveloperHealthView';
import DeveloperJobsView from '../components/views/developer/DeveloperJobsView';
import DeveloperLogsView from '../components/views/developer/DeveloperLogsView';
import api from '../services/api';

describe('Phase 4: Developer Monitoring Views', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Health, Logs (with Grouped toggle), Jobs, and Alerts views', async () => {
    vi.spyOn(api.dev.system, 'health').mockResolvedValue({
      components: [
        { name: 'Core API Server', status: 'UP' },
        { name: 'PostgreSQL Database', status: 'UP' },
      ],
    });
    vi.spyOn(api.dev, 'metrics').mockResolvedValue({
      range: '24h',
      summary: { uptime: '4h 12m', p95LatencyMs: 120, errorRate: 0.2, usersOnline: 9 },
      series: [],
    });
    vi.spyOn(api.dev.logs, 'list').mockResolvedValue({
      content: [{ id: 'log-1', level: 'ERROR', endpoint: '/api/sales', message: 'Masked [PHONE_REDACTED]', createdAt: '2026-11-12T10:00:00Z' }],
      totalPages: 1,
    });
    vi.spyOn(api.dev.logs, 'groups').mockResolvedValue([
      { fingerprint: 'fp-1', count: 3, exceptionClass: 'RuntimeException', message: 'Grouped err', endpoint: '/api/sales', lastSeen: '2026-11-12T10:00:00Z' },
    ]);
    vi.spyOn(api.dev.scheduler, 'overview').mockResolvedValue({ totalJobs: 1, activeJobs: 1, pendingApprovals: 0, upcoming: [] });
    vi.spyOn(api.dev.scheduler, 'jobs').mockResolvedValue([
      { code: 'metricsSnapshotJob', name: 'Capture system metrics snapshot', status: 'ACTIVE', tracked: true, schedule: 'Every 5 minutes after the previous run finishes', lastStatus: 'SUCCESS', approvalPolicy: 'AUTOMATIC', risk: 'LOW' },
    ]);
    vi.spyOn(api.dev.alerts, 'list').mockResolvedValue([
      { id: 'al-1', ruleName: 'High Error Rate', state: 'OPEN', value: 2.5, message: 'Error rate breached', openedAt: '2026-11-12T10:00:00Z' },
    ]);
    vi.spyOn(api.dev.alerts, 'rules').mockResolvedValue([
      { id: 'r-1', name: 'High Error Rate', metric: 'ERROR_RATE_PCT', comparison: 'GT', threshold: 1.0, windowMinutes: 10, enabled: true },
    ]);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    // 1. Health
    await act(async () => {
      root.render(<QueryClientProvider client={qc}><MemoryRouter><DeveloperHealthView /></MemoryRouter></QueryClientProvider>);
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(container.textContent).toContain('4h 12m');
    expect(container.textContent).toContain('Core API Server');
    expect(container.textContent).toContain('UP');

    // 2. Logs + Grouped toggle
    await act(async () => {
      root.render(<QueryClientProvider client={qc}><MemoryRouter><DeveloperLogsView /></MemoryRouter></QueryClientProvider>);
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(container.textContent).toContain('Masked [PHONE_REDACTED]');
    const groupedBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Grouped'));
    await act(async () => { groupedBtn.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(container.textContent).toContain('Grouped err');

    // 3. Jobs
    await act(async () => {
      root.render(<QueryClientProvider client={qc}><MemoryRouter key="jobs" initialEntries={['/developer/jobs?tab=jobs']}><DeveloperJobsView /></MemoryRouter></QueryClientProvider>);
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(container.textContent).toContain('Capture system metrics snapshot');
    expect(container.textContent).toContain('metricsSnapshotJob');

    // 4. Alerts
    await act(async () => {
      root.render(<QueryClientProvider client={qc}><MemoryRouter><DeveloperAlertsView /></MemoryRouter></QueryClientProvider>);
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(container.textContent).toContain('High Error Rate');
    expect(container.textContent).toContain('Acknowledge');

    await act(async () => { root.unmount(); });
    container.remove();
  });

  it('renders nested HealthReport without [object Object] and displays telemetry modal', async () => {
    vi.spyOn(api.dev.system, 'health').mockResolvedValue({
      overallStatus: 'DEGRADED',
      checkedAt: '2026-11-13T10:00:00Z',
      api: { status: 'UP', message: 'API service is responding normally', details: { uptimeFormatted: '1h 30m' } },
      database: { status: 'UP', message: 'Database ping time: 2 ms', details: { pingMs: 2, activeConnections: 3 } },
      storage: { status: 'UP', message: 'Storage capacity healthy', details: { usableMB: 40000 } },
      jobs: { status: 'UP', message: 'All scheduled jobs operating', details: { jobCount: 9 } },
      emailOutbox: { status: 'UP', message: 'Email outbox queue normal', details: { pendingCount: 0 } },
      auditQueue: { status: 'UP', message: 'Audit queue normal', details: { eventsLast24Hours: 12 } },
      backups: { status: 'DEGRADED', message: 'No backup recorded', details: { lastBackupSuccess: 'None' } },
      summaryFreshness: { status: 'UP', message: 'Fresh stats', details: { ageMinutes: 5 } },
    });
    vi.spyOn(api.dev, 'metrics').mockResolvedValue({
      range: '24h',
      summary: { uptime: '1h 30m', p95LatencyMs: 15, errorRate: 0.0, usersOnline: 1 },
      series: [
        { requestsPerMinute: 5, p95LatencyMs: 15, jvmMemoryUsedMb: 210, errorRate: 0, createdAt: '2026-11-13T10:00:00Z' },
      ],
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperHealthView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });

    // Verify it never contains "[object Object]"
    expect(container.textContent).not.toContain('[object Object]');
    expect(container.textContent).not.toContain('[OBJECT OBJECT]');
    expect(container.textContent).toContain('PostgreSQL Database');
    expect(container.textContent).toContain('Database ping time: 2 ms');
    expect(container.textContent).toContain('Backup Freshness');
    expect(container.textContent).toContain('DEGRADED');

    // Click on PostgreSQL Database row to open telemetry modal
    const dbRow = container.querySelector('[data-testid="service-row-PostgreSQL Database"]');
    expect(dbRow).toBeTruthy();
    await act(async () => {
      dbRow.click();
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });

    expect(container.textContent).toContain('Operational Parameters');
    expect(container.textContent).toContain('active Connections');

    await act(async () => { root.unmount(); });
    container.remove();
  });

  it('renders the background job registry and opens the job drawer on row click', async () => {
    vi.spyOn(api.dev.scheduler, 'overview').mockResolvedValue({ totalJobs: 2, activeJobs: 1, pausedJobs: 1, pendingApprovals: 0, upcoming: [] });
    vi.spyOn(api.dev.scheduler, 'jobs').mockResolvedValue([
      { code: 'metricsSnapshotJob', name: 'Capture system metrics snapshot', status: 'ACTIVE', tracked: true, paused: false,
        schedule: 'Every 5 minutes after the previous run finishes', lastStatus: 'SUCCESS', approvalPolicy: 'AUTOMATIC', risk: 'LOW', failures24h: 0 },
      { code: 'process-email-outbox', name: 'Send queued e-mails', status: 'PAUSED', tracked: true, paused: true,
        schedule: 'Every 30 seconds after the previous run finishes', lastStatus: 'IDLE', approvalPolicy: 'AUTOMATIC', risk: 'MEDIUM', failures24h: 0 },
    ]);
    vi.spyOn(api.dev.scheduler, 'job').mockResolvedValue({
      code: 'metricsSnapshotJob', name: 'Capture system metrics snapshot', categoryLabel: 'System Health', status: 'ACTIVE',
      tracked: true, essential: true, paused: false, approvalPolicy: 'AUTOMATIC', recommendedPolicy: 'AUTOMATIC',
      manualRunRequiresApproval: false, risk: 'LOW', schedule: 'Every 5 minutes after the previous run finishes',
      technical: { beanClass: 'MetricsSnapshotService', executionLock: 'tzjob:metricsSnapshotJob', schedulerLock: true, retrySafe: true },
      plan: { summary: 'Stores one row of system metrics.', steps: ['Insert one metrics_snapshot row.'],
        affectedResources: [{ resource: 'metrics_snapshot', operations: ['INSERT'], detail: 'one row per run' }],
        duration: { available: false, note: 'No successful run recorded yet: duration unavailable.' }, liveImpact: { available: false } },
      recentRuns: [], recentRequests: [], configHistory: [],
    });
    // Run now goes through the scheduler API (asynchronous, 202 STARTED) since 2026-12-03.
    const runNowSpy = vi.spyOn(api.dev.scheduler, 'runNow').mockResolvedValue({ status: 'STARTED' });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/developer/jobs?tab=jobs']}>
            <DeveloperJobsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });

    expect(container.textContent).toContain('Capture system metrics snapshot');
    expect(container.textContent).toContain('Send queued e-mails');
    expect(container.textContent).toContain('Paused');

    const jobRow = Array.from(container.querySelectorAll('tr')).find((tr) => tr.textContent.includes('Capture system metrics snapshot'));
    expect(jobRow).toBeTruthy();
    await act(async () => { jobRow.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });

    expect(container.textContent).toContain('Execution plan');
    expect(container.textContent).toContain('metrics_snapshot');
    expect(container.textContent).toContain('tzjob:metricsSnapshotJob');
    // A LOW-risk automatic job starts straight from its "Run" button (no confirmation dialog).
    const runNow = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Run' && !b.disabled);
    expect(runNow).toBeTruthy();
    await act(async () => { runNow.click(); });
    expect(runNowSpy).toHaveBeenCalledWith('metricsSnapshotJob');

    await act(async () => { root.unmount(); });
    container.remove();
  });

  it('formats minute durations into human-readable hours and days in diagnostics and cards', async () => {
    const { formatMinutesDuration, formatDiagnosticsMessage } = await import('../utils/dateUtils');

    expect(formatMinutesDuration(0)).toBe('0m');
    expect(formatMinutesDuration(45)).toBe('45m');
    expect(formatMinutesDuration(60)).toBe('1h');
    expect(formatMinutesDuration(448)).toBe('7h 28m');
    expect(formatMinutesDuration(1440)).toBe('1d');
    expect(formatMinutesDuration(1528)).toBe('1d 1h 28m');

    expect(formatDiagnosticsMessage('Email delivery backlogged (13 pending, oldest is 448m old)'))
      .toBe('Email delivery backlogged (13 pending, oldest is 7h 28m old)');
    expect(formatDiagnosticsMessage('Summary statistics refresh delayed (120 minutes since last refresh)'))
      .toBe('Summary statistics refresh delayed (2h since last refresh)');

    vi.spyOn(api.dev.system, 'health').mockResolvedValue({
      overallStatus: 'DEGRADED',
      checkedAt: '2026-11-13T10:00:00Z',
      emailOutbox: {
        status: 'DEGRADED',
        message: 'Email delivery backlogged (13 pending, oldest is 448m old)',
        details: { pendingCount: 13, failedCount: 0, oldestPendingMinutes: 448 },
      },
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/developer/health?service=emailOutbox']}>
            <DeveloperHealthView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });

    expect(container.textContent).toContain('7h 28m old');
    expect(container.textContent).toContain('7h 28m');
    expect(container.textContent).not.toContain('448m old');

    await act(async () => { root.unmount(); });
    container.remove();
  });

  it('downsamples large telemetry payloads to prevent chart freeze and omits dense point dots', async () => {
    vi.spyOn(api.dev.system, 'health').mockResolvedValue({
      overallStatus: 'UP',
      checkedAt: '2026-12-10T10:00:00Z',
    });

    const denseSeries = Array.from({ length: 600 }, (_, i) => ({
      createdAt: new Date(Date.UTC(2026, 11, 3, 0, i * 5)).toISOString(),
      requestsPerMinute: 4.5,
      p95LatencyMs: i === 250 ? 240 : 12,
      jvmMemoryUsedMb: 185,
      errorRate: i === 250 ? 96.4 : 0.2,
    }));

    vi.spyOn(api.dev, 'metrics').mockResolvedValue({
      range: '7d',
      bucketSeconds: 3600,
      summary: { uptime: '4h 10m', p95LatencyMs: 12, errorRate: 0.2, requestsPerMinute: 4.5, usersOnline: 1 },
      series: denseSeries,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperHealthView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });

    expect(container.textContent).toContain('(150 pts)');
    expect(container.textContent).toContain('Peak errors preserved');
    expect(container.querySelectorAll('.recharts-area-dots circle').length).toBe(0);

    await act(async () => { root.unmount(); });
    container.remove();
  });
});

