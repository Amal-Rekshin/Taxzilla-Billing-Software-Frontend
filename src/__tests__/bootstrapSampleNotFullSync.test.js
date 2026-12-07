// /api/bootstrap carries only the latest N transactions of all types together. It must not count as a full sync:
// a list page opened right after login has to load its complete list (purchase returns were missing until 15 s later).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api, { authStore } from '../services/api';
import salesStorage from '../utils/salesStorage';

const FIRM = '11111111-1111-1111-1111-111111111111';
const page = (content) => ({ content, totalElements: content.length });
const purchaseReturn = {
  id: '99999999-0000-0000-0000-000000000001', type: 'PURCHASE_RETURN', prefix: 'DN-', number: 1, documentNumber: 'DN-0001',
  date: new Date().toISOString().slice(0, 10), partyName: 'Vendor From Full Sync', partyId: 'p1', status: 'UNPAID', total: 250, balance: 250,
};

describe('bootstrap sample vs full sync', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    authStore.setToken('test-token');
    authStore.setBusinessId(FIRM);
    authStore.setUser({ id: 'u1', accountType: 'ADMIN', role: 'ADMIN', firmIds: [FIRM] });
    for (const [ns, fns] of Object.entries({
      sales: ['listInvoices', 'listEstimates', 'listOrders', 'listChallans', 'listReturns', 'listProformas'],
      purchases: ['listBills', 'listOrders'],
      expenses: ['list'], jobWorkOut: ['list'], payments: ['list'],
    })) {
      for (const fn of fns) vi.spyOn(api[ns], fn).mockResolvedValue(page([]));
    }
  });

  it('loads purchase returns from the backend right after a bootstrap sample that had none', async () => {
    const listReturns = vi.spyOn(api.purchases, 'listReturns').mockResolvedValue(page([purchaseReturn]));

    // Login: bootstrap sample with one sale invoice and no purchase returns.
    salesStorage.hydrateFromBootstrap([
      { id: '99999999-0000-0000-0000-000000000002', type: 'SALE_INVOICE', documentNumber: 'INV-1', date: purchaseReturn.date, partyName: 'C', total: 10, balance: 10, status: 'UNPAID' },
    ]);
    expect(salesStorage.getPurchaseReturns()).toHaveLength(0);

    // The Purchase Return page opens immediately (non-forced sync, as the page does).
    await salesStorage.syncFromBackend();

    expect(listReturns).toHaveBeenCalled();
    expect(salesStorage.getPurchaseReturns().map((r) => r.partyName)).toContain('Vendor From Full Sync');
  });
});
