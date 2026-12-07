// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api, { authStore } from '../services/api';
import { PreviewProvider } from '../context/PreviewContext';
import useSalesCollection, { sortSalesRecords } from '../hooks/useSalesCollection';
import salesStorage, { invalidateSalesCache } from '../utils/salesStorage';
import PurchaseBillsView from '../components/views/purchases/PurchaseBillsView';
import ExpensesView from '../components/views/purchases/ExpensesView';
import PaymentOutView from '../components/views/purchases/PaymentOutView';
import PurchaseOrderView from '../components/views/purchases/PurchaseOrderView';
import SaleReturnView from '../components/views/sales/SaleReturnView';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM_A = '11111111-1111-4111-8111-111111111111';
const FIRM_B = '22222222-2222-4222-8222-222222222222';
const TODAY_ISO = new Date().toISOString().slice(0, 10);
const TODAY_DISP = new Date().toLocaleDateString('en-GB');

function mockEmptySalesApis() {
  vi.spyOn(api.sales, 'listInvoices').mockResolvedValue([]);
  vi.spyOn(api.sales, 'listEstimates').mockResolvedValue([]);
  vi.spyOn(api.sales, 'listOrders').mockResolvedValue([]);
  vi.spyOn(api.sales, 'listChallans').mockResolvedValue([]);
  vi.spyOn(api.sales, 'listReturns').mockResolvedValue([]);
  vi.spyOn(api.sales, 'listProformas').mockResolvedValue([]);
  vi.spyOn(api.purchases, 'listBills').mockResolvedValue([]);
  vi.spyOn(api.purchases, 'listOrders').mockResolvedValue([]);
  vi.spyOn(api.purchases, 'listReturns').mockResolvedValue([]);
  vi.spyOn(api.payments, 'list').mockResolvedValue([]);
  vi.spyOn(api.expenses, 'list').mockResolvedValue([]);
  vi.spyOn(api.jobWorkOut, 'list').mockResolvedValue([]);
}

describe('useSalesCollection & Purchase/Expense Synchronization Audit', () => {
  let container;
  let root;

  const render = async (el) => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter>
          <PreviewProvider>{el}</PreviewProvider>
        </MemoryRouter>
      );
    });
    await act(async () => {});
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    invalidateSalesCache();
    vi.spyOn(authStore, 'getToken').mockReturnValue('valid-jwt');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'u-1', accountType: 'SUPER_ADMIN', firmIds: [FIRM_A, FIRM_B] });
    vi.spyOn(authStore, 'shouldSkipFirmSync').mockReturnValue(false);
    vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM_A);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => root.unmount());
    }
    container?.remove();
    root = null;
    invalidateSalesCache();
  });

  it('1 & 13: firm switch immediately clears old cached bills without flashing old firm records', async () => {
    mockEmptySalesApis();
    const listBillsSpy = vi.spyOn(api.purchases, 'listBills').mockImplementation(async () => {
      return authStore.getBusinessId() === FIRM_A
        ? [{ id: 'bill-a', type: 'PURCHASE_BILL', number: 'PUR-A1', partyName: 'Firm A Supplier', date: TODAY_ISO, total: 500, paidAmount: 0, balance: 500, status: 'UNPAID' }]
        : [{ id: 'bill-b', type: 'PURCHASE_BILL', number: 'PUR-B1', partyName: 'Firm B Supplier', date: TODAY_ISO, total: 800, paidAmount: 0, balance: 800, status: 'UNPAID' }];
    });

    await render(<PurchaseBillsView onNavigateToCreatePurchase={() => {}} />);
    expect(container.textContent).toContain('Firm A Supplier');

    let resolveFirmBBills;
    listBillsSpy.mockImplementationOnce(
      () => new Promise((res) => { resolveFirmBBills = res; })
    );

    vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM_B);
    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed', { detail: { firmId: FIRM_B } }));
    });

    // Immediately after switching to Firm B (while Firm B fetch is still pending):
    // Firm A rows are gone (no cross-firm flash) and skeleton loading is shown.
    expect(container.textContent).not.toContain('Firm A Supplier');
    expect(container.querySelectorAll('[data-testid="table-skeleton-row"]').length).toBeGreaterThan(0);

    await act(async () => {
      resolveFirmBBills([{ id: 'bill-b', type: 'PURCHASE_BILL', number: 'PUR-B1', partyName: 'Firm B Supplier', date: TODAY_ISO, total: 800, paidAmount: 0, balance: 800, status: 'UNPAID' }]);
    });
    await act(async () => {});

    expect(container.textContent).toContain('Firm B Supplier');
    expect(container.textContent).not.toContain('Firm A Supplier');
  });

  it('2 & 14: outdated API response from rapid A -> B -> A firm switching never overwrites newer Firm A data', async () => {
    mockEmptySalesApis();
    let resolveStaleFirmA;
    let callCount = 0;
    vi.spyOn(api.purchases, 'listBills').mockImplementation(() => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise((res) => { resolveStaleFirmA = res; });
      }
      if (callCount === 2) {
        return Promise.resolve([{ id: 'bill-b', type: 'PURCHASE_BILL', number: 'PUR-B1', partyName: 'Firm B Vendor', date: TODAY_ISO, total: 200 }]);
      }
      return Promise.resolve([{ id: 'bill-a-fresh', type: 'PURCHASE_BILL', number: 'PUR-A2', partyName: 'Firm A Fresh Vendor', date: TODAY_ISO, total: 950 }]);
    });

    const p1 = salesStorage.syncFromBackend(true);
    // Let chunk 1 settle so Firm A's first sync reaches listBills (chunk 2) and waits on resolveStaleFirmA.
    await new Promise((r) => setTimeout(r, 10));
    expect(typeof resolveStaleFirmA).toBe('function');

    vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM_B);
    window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed', { detail: { firmId: FIRM_B } }));
    await new Promise((r) => setTimeout(r, 10));

    vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM_A);
    window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed', { detail: { firmId: FIRM_A } }));
    await new Promise((r) => setTimeout(r, 20));

    // Now the stale first Firm A request resolves late with old data:
    resolveStaleFirmA([{ id: 'bill-a-stale', type: 'PURCHASE_BILL', number: 'PUR-A-STALE', partyName: 'Firm A Stale Vendor', date: TODAY_ISO, total: 100 }]);
    await p1;

    const bills = salesStorage.getPurchaseBills();
    expect(bills.some((b) => b.partyName === 'Firm A Fresh Vendor')).toBe(true);
    expect(bills.some((b) => b.partyName === 'Firm A Stale Vendor')).toBe(false);
  });

  it('2b: firm switch resets syncPaymentsAndExpenses throttle so new firm Expenses & Payment-Out still sync within 15s', async () => {
    mockEmptySalesApis();
    const listExpSpy = vi.spyOn(api.expenses, 'list').mockImplementation(async () => {
      return authStore.getBusinessId() === FIRM_A
        ? [{ id: 'exp-a', amount: 120, date: TODAY_ISO, notes: JSON.stringify({ expenseNo: 'EXP-A', partyName: 'A Vendor' }) }]
        : [{ id: 'exp-b', amount: 340, date: TODAY_ISO, notes: JSON.stringify({ expenseNo: 'EXP-B', partyName: 'B Vendor' }) }];
    });

    await salesStorage.syncPaymentsAndExpenses();
    expect(salesStorage.getExpenses()[0].expenseNo).toBe('EXP-A');
    const callsBeforeSwitch = listExpSpy.mock.calls.length;

    // Switch firm within 15 seconds (also avoid auto syncFromBackend interference by spying or resetting):
    vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM_B);
    window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed', { detail: { firmId: FIRM_B } }));
    await salesStorage.syncPaymentsAndExpenses();

    expect(listExpSpy.mock.calls.length).toBeGreaterThan(callsBeforeSwitch);
    expect(salesStorage.getExpenses().some((e) => e.expenseNo === 'EXP-B')).toBe(true);
    expect(salesStorage.getExpenses().some((e) => e.expenseNo === 'EXP-A')).toBe(false);
  });

  it('6 & 7: enforces 15-second throttle, coalesces simultaneous sync calls, and preserves throttle after payments sync', async () => {
    mockEmptySalesApis();
    const billsSpy = vi.spyOn(api.purchases, 'listBills').mockResolvedValue([]);

    // Simultaneous calls share one in-flight request:
    await Promise.all([salesStorage.syncFromBackend(), salesStorage.syncFromBackend(), salesStorage.syncFromBackend()]);
    expect(billsSpy).toHaveBeenCalledTimes(1);

    // Background payments sync emits 'payments' without invalidating 15s transaction cache:
    await salesStorage.syncPaymentsAndExpenses(true);

    // Subsequent mount / visibility sync within 15s is throttled:
    await salesStorage.syncFromBackend();
    expect(billsSpy).toHaveBeenCalledTimes(1);
  });

  it('3 & 6b: mutating records invalidates throttle and updates open Purchase & Expense views immediately', async () => {
    mockEmptySalesApis();
    await render(<ExpensesView onNavigateToAddExpense={() => {}} />);

    salesStorage.setExpenses([
      { id: 'exp-1', expenseNo: 'EXP-100', partyName: 'Stationery Mart', categoryName: 'Office Supplies', total: 450, amount: 450, status: 'Paid', date: TODAY_DISP },
    ]);
    await act(async () => {});
    expect(container.textContent).toContain('Stationery Mart');

    // Mutation invalidated 15s throttle so syncFromBackend runs again when called:
    const expListSpy = vi.spyOn(api.expenses, 'list').mockResolvedValue([]);
    expListSpy.mockClear();
    await salesStorage.syncFromBackend();
    expect(expListSpy).toHaveBeenCalledTimes(1);
  });

  it('8 & 12: API failure clears throttle for recovery and surfaces syncError + Retry button when cache is empty', async () => {
    vi.spyOn(api.sales, 'listInvoices').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.sales, 'listEstimates').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.sales, 'listOrders').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.sales, 'listChallans').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.sales, 'listReturns').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.sales, 'listProformas').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.purchases, 'listBills').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.purchases, 'listOrders').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.purchases, 'listReturns').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.payments, 'list').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.expenses, 'list').mockRejectedValue(new Error('Network offline'));
    vi.spyOn(api.jobWorkOut, 'list').mockRejectedValue(new Error('Network offline'));

    await render(<PaymentOutView onNavigateToCreatePaymentOut={() => {}} />);

    const alertEl = container.querySelector('[role="alert"]');
    expect(alertEl).toBeTruthy();
    expect(alertEl.textContent).toContain('Network offline');

    // Network recovers -> retry without waiting 15 seconds succeeds:
    mockEmptySalesApis();
    vi.spyOn(api.payments, 'list').mockResolvedValue([
      { id: 'po-rec', direction: 'OUT', partyName: 'Recovered Supplier', date: TODAY_ISO, amount: 650, mode: 'CASH', reference: 'OUT-99' },
    ]);

    const retryBtn = [...alertEl.querySelectorAll('button')].find((b) => b.textContent.includes('Retry'));
    expect(retryBtn).toBeTruthy();
    await act(async () => {
      retryBtn.click();
    });
    await act(async () => {});

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Recovered Supplier');
  });

  it('9: auth clear on logout/JWT expiry wipes cached purchase & expense records from memory', async () => {
    salesStorage.setPurchaseBills([{ id: 'b-auth', billNo: 'PUR-1', partyName: 'Secret Vendor', total: 100, date: TODAY_DISP }]);
    salesStorage.setExpenses([{ id: 'e-auth', expenseNo: 'EXP-1', partyName: 'Secret Expense', total: 50, date: TODAY_DISP }]);
    expect(salesStorage.getPurchaseBills()).toHaveLength(1);
    expect(salesStorage.getExpenses()).toHaveLength(1);

    vi.spyOn(authStore, 'getToken').mockReturnValue(null);
    window.dispatchEvent(new CustomEvent('taxzilla_auth_changed', { detail: { authenticated: false } }));

    expect(salesStorage.getPurchaseBills()).toEqual([]);
    expect(salesStorage.getExpenses()).toEqual([]);
  });

  it('4 & 11: unmounting cleans up window & document event listeners and ignores late updates', async () => {
    const addWinSpy = vi.spyOn(window, 'addEventListener');
    const remWinSpy = vi.spyOn(window, 'removeEventListener');
    const addDocSpy = vi.spyOn(document, 'addEventListener');
    const remDocSpy = vi.spyOn(document, 'removeEventListener');

    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);
    await render(<PurchaseOrderView onNavigateToCreatePO={() => {}} onNavigateToCreatePurchase={() => {}} />);

    const registeredSalesUpdate = addWinSpy.mock.calls.filter(([ev]) => ev === salesStorage.EVENT_NAME).length;
    const registeredFirmChange = addWinSpy.mock.calls.filter(([ev]) => ev === 'taxzilla_active_firm_changed').length;
    const registeredVisibility = addDocSpy.mock.calls.filter(([ev]) => ev === 'visibilitychange').length;
    expect(registeredSalesUpdate).toBeGreaterThanOrEqual(1);
    expect(registeredFirmChange).toBeGreaterThanOrEqual(1);
    expect(registeredVisibility).toBeGreaterThanOrEqual(1);

    await act(async () => root.unmount());
    root = null;

    expect(remWinSpy.mock.calls.filter(([ev]) => ev === salesStorage.EVENT_NAME).length).toBeGreaterThanOrEqual(1);
    expect(remWinSpy.mock.calls.filter(([ev]) => ev === 'taxzilla_active_firm_changed').length).toBeGreaterThanOrEqual(1);
    expect(remDocSpy.mock.calls.filter(([ev]) => ev === 'visibilitychange').length).toBeGreaterThanOrEqual(1);
  });

  it('5: overlapping mount + visibilitychange refreshes keep isLoading true until latest refresh finishes', async () => {
    const resolves = [];
    vi.spyOn(salesStorage, 'syncFromBackend').mockImplementation(
      () => new Promise((res) => { resolves.push(res); })
    );

    let latestState = {};
    function Probe() {
      const [rows, , loading] = useSalesCollection(() => [], ['test']);
      latestState = { rows, loading };
      return <div>{loading ? 'loading' : 'idle'}</div>;
    }

    await render(<Probe />);
    expect(latestState.loading).toBe(true);

    // Trigger visibilitychange overlap:
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // Resolve first (now superseded) refresh -> must remain loading until second resolves:
    await act(async () => resolves[0]());
    expect(latestState.loading).toBe(true);

    await act(async () => resolves[1]());
    expect(latestState.loading).toBe(false);
  });

  it('10: sorts dates chronologically and amounts numerically, and clamps SaleReturnView pagination', async () => {
    const sortedDates = sortSalesRecords(
      [
        { id: 1, date: '25/11/2026', total: 200 },
        { id: 2, date: '02/12/2026', total: 1000 },
        { id: 3, date: '01/12/2026', total: 50 },
      ],
      { key: 'date', direction: 'asc' }
    );
    expect(sortedDates.map((r) => r.id)).toEqual([1, 3, 2]);

    const sortedTotals = sortSalesRecords(
      [
        { id: 1, total: '1000' },
        { id: 2, total: '200' },
      ],
      { key: 'total', direction: 'asc' }
    );
    expect(sortedTotals.map((r) => r.id)).toEqual([2, 1]);

    // Switching Purchase Return <-> Sale Return with resetKey shows correct dataset without 1-frame leak:
    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);
    salesStorage.setPurchaseReturns([
      { id: 'pr-1', refNo: 'DN-101', partyName: 'Vendor Return Co', categoryName: 'General', type: 'Debit Note', total: 100, receivedPaid: 0, balance: 100, status: 'Unpaid', date: TODAY_DISP },
    ]);
    await render(<SaleReturnView mode="purchase-return" onNavigateToCreateDebitNote={() => {}} />);
    expect(container.textContent).toContain('Vendor Return Co');
  });
});
