import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperLogsView from '../components/views/developer/DeveloperLogsView';
import api from '../services/api';

vi.mock('../services/api', () => ({
  default: {
    dev: {
      logs: {
        list: vi.fn(),
        groups: vi.fn(),
        exportUrl: vi.fn(() => 'http://localhost:8080/export'),
        frontend: {
          list: vi.fn(),
          record: vi.fn(),
          clear: vi.fn(),
        },
        backend: {
          list: vi.fn(),
        },
        database: {
          get: vi.fn(),
        },
      },
    },
  },
  authStore: {
    getToken: vi.fn(() => 'fake-token'),
  },
}));

describe('DeveloperLogsView Diagnostics Test', () => {
  let qc;
  let container;

  beforeEach(() => {
    qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
    container = document.createElement('div');
    document.body.appendChild(container);

    api.dev.logs.list.mockResolvedValue({
      content: [
        {
          id: 'log-1',
          level: 'ERROR',
          message: 'Backend NullPointerException caught',
          exceptionClass: 'NullPointerException',
          endpoint: '/api/v1/billing',
          createdAt: new Date().toISOString(),
          stackTrace: 'java.lang.NullPointerException: at BillingService.process()',
        },
      ],
      totalElements: 1,
    });

    api.dev.logs.database.get.mockResolvedValue({
      connectionPool: {
        activeConnections: 2,
        idleConnections: 8,
        totalConnections: 10,
        maxPoolSize: 20,
      },
      activeQueries: [
        {
          pid: 1234,
          user: 'postgres',
          database: 'taxzilla_erp',
          clientAddr: '127.0.0.1',
          state: 'active',
          durationMs: 14.5,
          isSlow: false,
          query: 'SELECT * FROM users WHERE active = true',
          startedAt: '2026-11-15 19:00:00',
        },
      ],
      tableStats: [
        {
          tableName: 'organizations',
          seqScan: 10,
          idxScan: 45,
          inserted: 12,
          updated: 5,
          deleted: 0,
          totalWrites: 17,
        },
      ],
      databaseOverview: {
        databaseName: 'taxzilla_erp',
        sizePretty: '28 MB',
        cacheHitRatio: 99.8,
      },
    });
  });

  it('renders Backend and Database log sections and verifies Frontend Logs section is removed', async () => {
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <DeveloperLogsView />
          </MemoryRouter>
        </QueryClientProvider>
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // 1. Backend logs should be visible by default
    expect(container.textContent).toContain('Backend Logs');
    expect(container.textContent).toContain('Database Logs');
    expect(container.textContent).not.toContain('Frontend Logs');
    expect(container.textContent).toContain('Backend NullPointerException caught');

    // 2. Click Database Logs tab
    const dbTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Database Logs')
    );
    expect(dbTab).toBeTruthy();

    await act(async () => {
      dbTab.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(container.textContent).toContain('PostgreSQL Live & Recent Query Stream');
    expect(container.textContent).toContain('Connection Pool');
    expect(container.textContent).toContain('SELECT * FROM users WHERE active = true');
    expect(container.textContent).toContain('organizations');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
