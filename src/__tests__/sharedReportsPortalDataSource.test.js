import { describe, expect, it } from 'vitest';
import { createPortalDataSource } from '../features/sharedReports/portalDataSource';
import { sharedCategories } from '../features/sharedReports/SharedReportsPortal';

const INV = { id: '11111111-1111-4111-8111-111111111111', type: 'SALE_INVOICE', number: 'INV-1', date: '2026-11-10', partyId: 'p1', partyName: 'Ravi', status: 'UNPAID', total: 100 };
const BILL = { id: '22222222-2222-4222-8222-222222222222', type: 'PURCHASE_BILL', number: 'BILL-1', date: '2026-10-01', partyId: 'p2', total: 50 };
const datasets = {
  transactions: [INV, BILL],
  payments: [{ id: 'a', direction: 'IN', partyId: 'p1', amount: 40, date: '2026-11-11' }, { id: 'b', direction: 'OUT', amount: 10, date: '2026-11-12' }],
  expenses: [{ id: 'e', amount: 5, date: '2026-11-01' }],
  parties: [{ id: 'p1', name: 'Ravi', type: 'CUSTOMER' }, { id: 'p2', name: 'Metro', type: 'SUPPLIER' }],
  items: [{ id: 'i', name: 'Widget', currentStock: 1, lowStockAlert: 2 }],
  accounts: [{ id: 'acc', name: 'Cash' }],
  business: { id: 'f', name: 'Firm' },
};

describe('Accountant & CA portal data source', () => {
  const ds = createPortalDataSource(datasets);

  it('answers the bootstrap and list endpoints the report pages use, in backend shapes', async () => {
    const boot = await ds('/api/bootstrap');
    expect(boot.transactions).toHaveLength(2);
    expect(boot.business.name).toBe('Firm');
    const invoices = await ds('/sales/invoices?size=500');
    expect(invoices.content.map((t) => t.number)).toEqual(['INV-1']);
    expect(invoices.totalPages).toBe(1);
    expect((await ds('/sales/invoices?page=1')).content).toEqual([]);
    expect((await ds('/purchases/bills')).content.map((t) => t.number)).toEqual(['BILL-1']);
    expect((await ds(`/sales/invoices/${INV.id}`)).number).toBe('INV-1');
    expect((await ds('/payments?direction=IN')).content.map((p) => p.id)).toEqual(['a']);
    expect((await ds('/sales/invoices?fromDate=2026-11-11')).content).toEqual([]);
    expect((await ds('/parties?type=SUPPLIER')).content.map((p) => p.name)).toEqual(['Metro']);
    expect((await ds('/items?lowStockOnly=true')).content).toHaveLength(1);
    expect(await ds('/accounts')).toHaveLength(1);
  });

  it('refuses every write and anything not shared', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      await expect(ds('/sales/invoices', { method })).rejects.toMatchObject({ status: 403, code: 'READ_ONLY' });
    }
    await expect(ds('/api/accountant-access/links')).rejects.toMatchObject({ status: 404 });
    await expect(ds('/reports/profit-loss?fromDate=2026-01-01')).rejects.toMatchObject({ status: 404 });
    await expect(ds(`/purchases/bills/${INV.id}`)).rejects.toMatchObject({ status: 404 });
  });

  it('never lets a caller change the snapshot', async () => {
    const first = await ds('/sales/invoices');
    first.content[0].total = 999;
    expect((await ds('/sales/invoices')).content[0].total).toBe(100);
  });

  it('shows only shared reports, grouped by the Reports catalog', () => {
    const cats = sharedCategories(['sale', 'gstr-1', 'not-a-report']);
    expect(cats.map((c) => c.key)).toEqual(['transaction', 'gst']);
    expect(cats.flatMap((c) => c.reports.map((r) => r.id))).toEqual(['sale', 'gstr-1']);
  });
});
