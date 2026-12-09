/** Item 12: menu hover starts loading a section once; unknown routes do nothing; a failed load can be retried. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefetchRoute, registerRoutePrefetch, resetRoutePrefetch } from '../utils/routePrefetch';

afterEach(() => resetRoutePrefetch());
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('route prefetch', () => {
  it('loads a section once for any of its routes', async () => {
    const load = vi.fn().mockResolvedValue({});
    registerRoutePrefetch(['sale', 'sale-invoices'], load);
    expect(prefetchRoute('/sale-invoices')).toBe(true);
    expect(prefetchRoute('sale')).toBe(false);
    await tick();
    expect(load).toHaveBeenCalledTimes(1);
    expect(prefetchRoute('/unknown')).toBe(false);
  });

  it('allows a retry after a failed load', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({});
    registerRoutePrefetch(['items'], load);
    prefetchRoute('items');
    await tick();
    expect(prefetchRoute('/items?tab=1')).toBe(true);
    await tick();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
