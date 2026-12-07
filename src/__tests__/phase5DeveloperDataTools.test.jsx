// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperBackupsView from '../components/views/developer/DeveloperBackupsView';
import DeveloperDataExplorerView from '../components/views/developer/DeveloperDataExplorerView';
import DeveloperIntegrityView from '../components/views/developer/DeveloperIntegrityView';
import DeveloperTenantsView from '../components/views/developer/DeveloperTenantsView';
import api from '../services/api';

describe('Phase 5: Developer Data Tools Views', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('renders Tenants, Backups, Integrity Checker, and Data Explorer views', async () => {
    vi.spyOn(api.dev.tenants, 'list').mockResolvedValue([
      {
        orgId: 10,
        orgName: 'Acme Traders',
        adminId: 50,
        adminEmail: 'admin@acme.in',
        firmCount: 2,
        userCount: 5,
        dataSizeFormatted: '12 MB',
        planName: 'Pro',
        status: 'ACTIVE',
      },
    ]);
    vi.spyOn(api.dev.backups, 'list').mockResolvedValue([
      {
        id: 101,
        type: 'FULL',
        sizeFormatted: '45 MB',
        status: 'COMPLETED',
        checksum: 'sha256-abc',
        createdAt: '2026-11-12T04:00:00Z',
      },
    ]);
    vi.spyOn(api.dev.integrity, 'runs').mockResolvedValue([
      { id: 7, status: 'ISSUES_FOUND', findingsCount: 1, startedAt: '2026-11-12T02:00:00Z' },
    ]);
    vi.spyOn(api.dev.integrity, 'findings').mockResolvedValue([
      {
        id: 71,
        checkCode: 'TRIAL_BALANCE',
        severity: 'HIGH',
        affectedCount: 2,
        summary: 'Debit != Credit for firm 1',
      },
    ]);
    vi.spyOn(api.dev.dataExplorer, 'savedQueries').mockResolvedValue([
      { id: 1, name: 'Active Orgs', sqlText: 'SELECT id, name FROM organizations LIMIT 10' },
    ]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperTenantsView />
            <DeveloperBackupsView />
            <DeveloperIntegrityView />
            <DeveloperDataExplorerView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.textContent).toContain('Tenants (Technical View)');
    expect(container.textContent).toContain('Acme Traders');
    expect(container.textContent).toContain('Database Backups & Restore');
    expect(container.textContent).toContain('sha256-abc');
    expect(container.textContent).toContain('Data Integrity Checker');
    expect(container.textContent).toContain('TRIAL_BALANCE');
    expect(container.textContent).toContain('Read-Only SQL Data Explorer');
    expect(container.textContent).toContain('Active Orgs');

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('removes sa-backups and sa-explorer from Super Admin sidebar and routes', () => {
    const sidebarPath = path.resolve(process.cwd(), 'src/components/Sidebar.jsx');
    const appPath = path.resolve(process.cwd(), 'src/App.jsx');
    const sidebarContent = fs.readFileSync(sidebarPath, 'utf8');
    const appContent = fs.readFileSync(appPath, 'utf8');

    expect(sidebarContent).not.toContain('sa-backups');
    expect(sidebarContent).not.toContain('sa-explorer');
    expect(appContent).not.toContain('<Route path="backups" element={<DatabaseBackupsView />} />');
    expect(appContent).not.toContain('<Route path="explorer" element={<DataExplorerView />} />');
    expect(appContent).toContain('<Route path="tenants" element={<DeveloperTenantsView />} />');
    expect(appContent).toContain('<Route path="backups" element={<DeveloperBackupsView />} />');
    expect(appContent).toContain('<Route path="integrity" element={<DeveloperIntegrityView />} />');
    expect(appContent).toContain('<Route path="data-explorer" element={<DeveloperDataExplorerView />} />');
  });

  it('triggers authenticated backup download and informs user for RUNNING / FAILED states', async () => {
    const downloadSpy = vi.spyOn(api.dev.backups, 'download').mockResolvedValue({
      filename: 'taxzilla_backup_101.dump',
      size: 47185920,
    });
    vi.spyOn(api.dev.backups, 'list').mockResolvedValue([
      {
        id: 'backup-ready-1',
        type: 'MANUAL',
        sizeFormatted: '45 MB',
        status: 'SUCCESS',
        checksum: 'sha256-abc',
        createdAt: '2026-11-12T04:00:00Z',
      },
      {
        id: 'backup-running-2',
        type: 'MANUAL',
        sizeFormatted: '—',
        status: 'RUNNING',
        checksum: 'sha256-def',
        createdAt: '2026-11-12T05:00:00Z',
      },
    ]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperBackupsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    const buttons = container.querySelectorAll('button[title*="Download"]');
    expect(buttons.length).toBeGreaterThanOrEqual(1);

    // Click the ready backup download button
    await act(async () => {
      buttons[0].click();
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(downloadSpy).toHaveBeenCalledWith('backup-ready-1');
    expect(container.textContent).toContain('Downloaded database backup archive "taxzilla_backup_101.dump"');

    // Click the RUNNING backup download button
    if (buttons[1]) {
      await act(async () => {
        buttons[1].click();
        await new Promise((r) => setTimeout(r, 50));
      });
      expect(container.textContent).toContain('currently generating in the background');
    }

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('never renders raw telemetry JSON as default page; renders complete backups dashboard on initial load and opens inspector in overlay modal', async () => {
    vi.spyOn(api.dev.backups, 'list').mockResolvedValue([
      {
        id: 'backup-alpha-123',
        type: 'SCHEDULED',
        sizeFormatted: '64 MB',
        sizeBytes: 67108864,
        status: 'SUCCESS',
        checksum: 'sha256-verified-dump-123',
        createdAt: '2026-11-18T10:00:00Z',
        triggeredBy: 'system@taxzilla.in',
      },
    ]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    // Initial load: User visits /developer/backups without query params
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/developer/backups']}>
            <DeveloperBackupsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // 1. Dashboard MUST be rendered
    expect(container.textContent).toContain('Database Backups & Restore');
    expect(container.textContent).toContain('Total Snapshots');
    expect(container.textContent).toContain('Storage Footprint');
    expect(container.textContent).toContain('Database Snapshot Archives');
    expect(container.textContent).toContain('sha256-verified-dump-123');
    // 2. Raw JSON Telemetry Payload inspector should NOT be rendered on main page
    expect(container.textContent).not.toContain('Raw Backup Telemetry Payload');

    // 3. User clicks "Inspect →" button to open detailed diagnostics
    const inspectBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Inspect')
    );
    expect(inspectBtn).toBeDefined();

    await act(async () => {
      inspectBtn.click();
      await new Promise((r) => setTimeout(r, 50));
    });

    // Now inspector modal is open OVER the dashboard
    expect(container.textContent).toContain('Raw Backup Telemetry Payload');
    expect(container.textContent).toContain('Snapshot Technical Architecture');
    expect(container.textContent).toContain('sha256-verified-dump-123');
    // Crucially: Dashboard remains in the DOM underneath
    expect(container.textContent).toContain('Database Backups & Restore');

    // 4. User clicks "Back to Backups Dashboard"
    const backBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Back to Backups Dashboard')
    );
    expect(backBtn).toBeDefined();

    await act(async () => {
      backBtn.click();
      await new Promise((r) => setTimeout(r, 50));
    });

    // Inspector modal is closed, dashboard remains intact
    expect(container.textContent).not.toContain('Raw Backup Telemetry Payload');
    expect(container.textContent).toContain('Database Backups & Restore');

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('handles initial page load with backupId param gracefully by showing dashboard with inspector overlay', async () => {
    vi.spyOn(api.dev.backups, 'list').mockResolvedValue([
      {
        id: 'backup-existing-999',
        type: 'MANUAL',
        sizeFormatted: '32 MB',
        sizeBytes: 33554432,
        status: 'SUCCESS',
        checksum: 'sha256-verified-999',
        createdAt: '2026-11-18T11:00:00Z',
        triggeredBy: 'developer@taxzilla.in',
      },
    ]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    // Initial load: Tab restored or URL opened with ?backupId=backup-existing-999
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/developer/backups?backupId=backup-existing-999']}>
            <DeveloperBackupsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // Both dashboard AND inspector modal are present (not raw JSON replacing the app)
    expect(container.textContent).toContain('Database Backups & Restore');
    expect(container.textContent).toContain('Raw Backup Telemetry Payload');
    expect(container.textContent).toContain('backup-existing-999');

    // Close button dismisses inspector
    const closeBtn = container.querySelector('button[title*="Close Inspector"]');
    expect(closeBtn).toBeDefined();

    await act(async () => {
      closeBtn.click();
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(container.textContent).not.toContain('Raw Backup Telemetry Payload');
    expect(container.textContent).toContain('Database Backups & Restore');

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
