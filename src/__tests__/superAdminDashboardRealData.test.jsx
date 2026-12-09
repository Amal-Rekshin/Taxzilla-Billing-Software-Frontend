// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlatformStatusPill from '../components/views/superadmin/PlatformStatusPill';
import SuperAdminDashboardView from '../components/views/superadmin/SuperAdminDashboardView';
import api from '../services/api';

vi.mock('recharts', async () => {
  const React = await import('react');
  const Stub = ({ children }) => React.createElement('div', null, children);
  return {
    ResponsiveContainer: Stub,
    AreaChart: ({ data, children }) => React.createElement('div', { 'data-testid': 'area-chart', 'data-points': JSON.stringify(data) }, children),
    BarChart: Stub, Bar: () => null, Area: () => null, CartesianGrid: () => null, Legend: () => null,
    Tooltip: () => null, XAxis: () => null, YAxis: () => null,
  };
});

const EMPTY_OVERVIEW = {
  scope: { role: 'SUPER_ADMIN', visibility: 'v', organizations: 0, firms: 0 },
  totals: {}, byAdmin: [], byFirm: [], monthly: [], topCustomers: [], topSuppliers: [], lowStock: [], recentTransactions: [],
};

const isoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('Super Admin dashboard shows only backend data', () => {
  let container;
  let root;

  beforeEach(() => {
    window.localStorage?.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    vi.spyOn(api.hierarchy, 'businessOverview').mockResolvedValue(EMPTY_OVERVIEW);
    vi.spyOn(api.super.auditLogs, 'list').mockResolvedValue({ logs: [] });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  const render = async (ui) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>{ui}</MemoryRouter>
        </QueryClientProvider>,
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  };

  it('renders KPI badges from the backend and no placeholder status text', async () => {
    const today = new Date();
    const fiveDaysAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 5);
    vi.spyOn(api.super.dashboard, 'get').mockResolvedValue({
      kpis: {
        activeAdmins: 3, suspendedAdmins: 1, expiredAdmins: 0, expiring14d: 2, expiring7d: 1,
        totalUsers: 9, totalFirms: 4, sales30d: 12500, invoicesToday: 5, refreshedAt: '2026-11-30T10:15:00Z',
      },
      topAdmins: [],
      expiringAdmins: [],
    });
    vi.spyOn(api.super.dashboard, 'getTrend').mockResolvedValue([{ date: isoDay(fiveDaysAgo), value: 700, count: 2 }]);

    await render(<SuperAdminDashboardView />);
    const text = container.textContent;

    for (const placeholder of ['LIVE TELEMETRY NOMINAL', '100% OK', 'Synchronized', 'PostgreSQL 16', 'All 6 Nominal']) {
      expect(text).not.toContain(placeholder);
    }
    expect(text).toContain('75% active'); // 3 active of 4 Admins
    expect(text).toContain('3 Organizations');
    expect(text).toMatch(/as of \d/);
    expect(text).toContain('₹12,500');

    // Every day of the 30-day window is plotted, with the backend value on its day and 0 elsewhere.
    const points = JSON.parse(container.querySelector('[data-testid="area-chart"]').dataset.points);
    expect(points).toHaveLength(31);
    expect(points.find((p) => p.fullDate === isoDay(fiveDaysAgo)).value).toBe(700);
    expect(points.filter((p) => p.value !== 0)).toHaveLength(1);
    expect(text).toContain('₹700');
  });

  it('never invents a tenant count when the backend sends none', async () => {
    vi.spyOn(api.super.dashboard, 'get').mockResolvedValue({ kpis: {}, topAdmins: [], expiringAdmins: [] });
    vi.spyOn(api.super.dashboard, 'getTrend').mockResolvedValue([]);

    await render(<SuperAdminDashboardView />);

    expect(container.textContent).toContain('0 Organizations');
    expect(container.textContent).not.toContain('% active'); // no Admins, so no percentage
  });

  it('status pill reflects the health check', async () => {
    vi.spyOn(api.super.system, 'getHealth').mockResolvedValue({ status: 'DEGRADED', database: 'UP', jobs: 'DEGRADED' });
    await render(<PlatformStatusPill />);
    const pill = container.querySelector('[data-testid="platform-status-pill"]');
    expect(pill.dataset.status).toBe('DEGRADED');
    expect(pill.title).toContain('Background jobs: DEGRADED');
  });

  it('status pill says the status is unavailable when the health check fails', async () => {
    vi.spyOn(api.super.system, 'getHealth').mockRejectedValue(new Error('offline'));
    await render(<PlatformStatusPill />);
    await act(async () => { await new Promise((r) => setTimeout(r, 1200)); }); // one retry (default 1s delay)
    const pill = container.querySelector('[data-testid="platform-status-pill"]');
    expect(pill.dataset.status).toBe('UNKNOWN');
    expect(pill.textContent).not.toContain('operational');
  });

  it('renders Customize buttons for Platform Executive Overview and Hierarchy Business Overview and toggles widgets', async () => {
    vi.spyOn(api.super.dashboard, 'get').mockResolvedValue({
      kpis: { activeAdmins: 2, suspendedAdmins: 0, expiredAdmins: 0, expiring14d: 1, expiring7d: 0, totalUsers: 5, totalFirms: 3, sales30d: 945, invoicesToday: 0 },
      topAdmins: [],
      expiringAdmins: [],
    });
    vi.spyOn(api.super.dashboard, 'getTrend').mockResolvedValue([]);

    await render(<SuperAdminDashboardView />);

    const customizeButtons = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.textContent.includes('Customize')
    );
    expect(customizeButtons).toHaveLength(2);
    expect(container.textContent).toContain('30-Day GMV');
    expect(container.textContent).toContain('Total Sales');

    // Toggle a Super Admin KPI via first Customize button
    await act(async () => {
      customizeButtons[0].click();
    });
    const gmvLabel = Array.from(container.querySelectorAll('label')).find((l) => l.textContent.includes('30-Day GMV'));
    expect(gmvLabel).toBeDefined();
    await act(async () => {
      gmvLabel.click();
    });
    expect(container.textContent).not.toContain('₹945');
    expect(container.textContent).toContain('1 hidden');
    // Close first Customize popover before asserting card label removal
    await act(async () => {
      customizeButtons[0].click();
    });
    expect(container.textContent).not.toContain('30-Day GMV');

    // Toggle a Hierarchy widget via second Customize button
    await act(async () => {
      customizeButtons[1].click();
    });
    const totalSalesLabel = Array.from(container.querySelectorAll('label')).find((l) => l.textContent.includes('Total Sales'));
    expect(totalSalesLabel).toBeDefined();
    await act(async () => {
      totalSalesLabel.click();
    });
    await act(async () => {
      customizeButtons[1].click();
    });
    expect(container.textContent).not.toContain('Total Sales');
  });
});
