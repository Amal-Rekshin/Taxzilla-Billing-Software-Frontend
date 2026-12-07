import { describe, expect, it } from 'vitest';
import api, { authStore, isSharedPortalMode } from '../services/api';
import { loadFirmIntoReports } from '../features/sharedReports/portalHydration';
import salesStorage from '../utils/salesStorage';

describe('Accountant & CA portal mode', () => {
  it('ignores and never changes a signed-in Taxzilla session, refuses writes and loads the reports from the snapshot', async () => {
    localStorage.setItem('taxzilla_refresh_token', 'creator-refresh');
    const firm = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    await loadFirmIntoReports(firm, {
      transactions: [{ id: '11111111-1111-4111-8111-111111111111', type: 'SALE_INVOICE', number: 'INV-9', date: '2026-11-10', total: 118, creatorAccountType: 'ADMIN' }],
      parties: [], items: [], accounts: [], payments: [], expenses: [],
    });
    expect(isSharedPortalMode()).toBe(true);
    expect(authStore.getToken()).toBeNull();
    expect(authStore.getUser()).toBeNull();
    expect(authStore.getBusinessId()).toBe(firm);
    authStore.clear();
    authStore.setToken('x');
    expect(localStorage.getItem('taxzilla_refresh_token')).toBe('creator-refresh');

    await expect(api.sales.createInvoice({})).rejects.toMatchObject({ status: 403 });
    await expect(api.sales.deleteInvoice('11111111-1111-4111-8111-111111111111')).rejects.toMatchObject({ status: 403 });
    expect(salesStorage.getSaleInvoices().map((i) => i.invoiceNo || i.number || i.refNo)).toContain('INV-9');
  });
});
