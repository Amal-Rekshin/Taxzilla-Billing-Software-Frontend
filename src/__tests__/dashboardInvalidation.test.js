import { describe, expect, it, vi } from 'vitest';
import { registerDashboardInvalidation } from '../features/dashboard/dashboardInvalidation';

describe('dashboard refresh after invoice actions', () => {
  it('a sales change invalidates the dashboard queries once per burst', () => {
    vi.useFakeTimers();
    const target = new EventTarget();
    const queryClient = { invalidateQueries: vi.fn() };
    const stop = registerDashboardInvalidation(queryClient, { target, delayMs: 100 });

    target.dispatchEvent(new Event('taxzilla_sales_data_updated'));
    target.dispatchEvent(new Event('taxzilla_sales_data_updated'));
    expect(queryClient.invalidateQueries).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(1);
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['dashboard'] });

    stop();
    target.dispatchEvent(new Event('taxzilla_sales_data_updated'));
    vi.advanceTimersByTime(100);
    expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('a background sync alone does not reload widgets that were just loaded, but a real change does', () => {
    vi.useFakeTimers();
    const target = new EventTarget();
    const queryClient = { invalidateQueries: vi.fn() };
    const stop = registerDashboardInvalidation(queryClient, { target, delayMs: 100 });
    const fire = (key) => {
      target.dispatchEvent(new CustomEvent('taxzilla_sales_data_updated', { detail: { key } }));
      vi.advanceTimersByTime(100);
      return queryClient.invalidateQueries.mock.lastCall[0];
    };

    const sync = fire('all');
    expect(sync.predicate({ state: { dataUpdatedAt: Date.now() - 1_000 } })).toBe(false);
    expect(sync.predicate({ state: { dataUpdatedAt: Date.now() - 60_000 } })).toBe(true);
    expect(sync.predicate({ state: { dataUpdatedAt: 0, fetchStatus: 'fetching' } })).toBe(false);

    expect(fire('invoices').predicate).toBeUndefined();
    // The sync that follows a change carries the server's result of it.
    expect(fire('all').predicate).toBeUndefined();
    expect(fire('all').predicate).toBeTypeOf('function');

    stop();
    vi.useRealTimers();
  });
});
