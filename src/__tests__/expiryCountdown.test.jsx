// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LiveExpiryCountdown from '../components/common/LiveExpiryCountdown';
import SuperAdminLayout from '../components/views/superadmin/SuperAdminLayout';
import api, { authStore } from '../services/api';
import { formatSubDayCountdown, isSubDayExpiry, parseExpiryTargetMs } from '../utils/expiryCountdown';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => { await Promise.resolve(); });
  }
};

describe('Sub-day live expiry countdown (minutes, seconds, milliseconds)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('formats remaining sub-day time as hours, minutes and seconds', () => {
    expect(formatSubDayCountdown(5 * 60_000 + 9_042)).toBe('05m 09s');
    expect(formatSubDayCountdown(7 * 3_600_000 + 45 * 60_000 + 12_340)).toBe('07h 45m 12s');
    expect(formatSubDayCountdown(0)).toBe('00m 00s');

    const dateMs = parseExpiryTargetMs('2026-12-01');
    const localEnd = new Date(2026, 11, 1, 23, 59, 59, 999).getTime();
    expect(dateMs).toBe(localEnd);

    const now = new Date(2026, 11, 1, 16, 0, 0, 0).getTime();
    expect(isSubDayExpiry('2026-12-01', 0, now)).toBe(true);
    expect(isSubDayExpiry('2026-12-05', 4, now)).toBe(false);
  });

  it('ticks once per second, on the second boundary, in LiveExpiryCountdown', async () => {
    vi.useFakeTimers();
    const start = new Date(2026, 11, 1, 23, 55, 0, 0).getTime();
    const target = start + 65_432;
    vi.setSystemTime(start);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(<LiveExpiryCountdown target={target} daysRemaining={0} />);
      });
      expect(container.textContent).toBe('01m 05s');

      // Still the same second after 400 ms: no visible change is due yet.
      await act(async () => {
        vi.advanceTimersByTime(400);
      });
      expect(container.textContent).toBe('01m 05s');

      // Crossing the boundary (432 ms after start) shows the next second.
      await act(async () => {
        vi.advanceTimersByTime(40);
      });
      expect(container.textContent).toBe('01m 04s');

      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(container.textContent).toBe('01m 03s');

      await act(async () => {
        root.unmount();
      });
    } finally {
      vi.useRealTimers();
      container.remove();
    }
  });

  it('displays a live hours-minutes-seconds countdown in SuperAdminLayout when subscription expires in 0 days', async () => {
    const todayStr = (() => {
      const n = new Date();
      return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
    })();

    vi.spyOn(authStore, 'getToken').mockReturnValue('token-sa');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ accountType: 'SUPER_ADMIN', permissionCodes: ['plan.view'] });
    vi.spyOn(authStore, 'isPlatformRole').mockReturnValue(true);
    vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(true);
    vi.spyOn(api.super.account.subscription, 'get').mockResolvedValue({
      planName: 'Pro License',
      validUntil: todayStr,
      daysRemaining: 0,
      isExpired: false,
      status: 'ACTIVE',
    });
    vi.spyOn(api.hierarchy.viewAs, 'active').mockResolvedValue(null);
    vi.spyOn(api.systemStatus, 'get').mockResolvedValue({ status: 'UP' });
    if (api.super?.system?.getHealth) {
      vi.spyOn(api.super.system, 'getHealth').mockResolvedValue({ status: 'UP' });
    }

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={['/super-admin/dashboard']}>
              <Routes>
                <Route path="/super-admin" element={<SuperAdminLayout />}>
                  <Route path="dashboard" element={<div>SA Dashboard</div>} />
                </Route>
              </Routes>
            </MemoryRouter>
          </QueryClientProvider>
        );
      });
      await flush();
      // The subscription query resolves asynchronously; under full-suite load one flush is not always enough.
      // The header license badge was removed from SuperAdminLayout; the license notice banner carries the countdown.
      await vi.waitFor(() => {
        expect(container.querySelector('[role="alert"] [data-testid="live-expiry-countdown"]')).not.toBeNull();
      }, { timeout: 3000, interval: 25 });

      const alertBanner = container.querySelector('[role="alert"]');
      expect(alertBanner?.textContent).toContain('Super Admin License Notice:');
      expect(alertBanner?.textContent).not.toContain('expires in 0 days');
      expect(alertBanner?.querySelector('[data-testid="live-expiry-countdown"]')?.textContent).toMatch(/(\d{2}h )?\d{2}m \d{2}s/);

      await act(async () => {
        root.unmount();
      });
    } finally {
      container.remove();
    }
  });
});
