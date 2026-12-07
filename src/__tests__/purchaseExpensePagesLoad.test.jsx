// @vitest-environment jsdom
// Purchase & Expense pages must show their data whenever the page is open: loaded on open, updated by the consolidated
// 'all' sync/firm-switch event, and refreshed when the browser tab becomes visible again.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ExpensesView from '../components/views/purchases/ExpensesView';
import PaymentOutView from '../components/views/purchases/PaymentOutView';
import PurchaseBillsView from '../components/views/purchases/PurchaseBillsView';
import PurchaseOrderView from '../components/views/purchases/PurchaseOrderView';
import SaleReturnView from '../components/views/sales/SaleReturnView';
import { PreviewProvider } from '../context/PreviewContext';
import salesStorage from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Lists default to "This Month", so fixtures are dated today.
const TODAY = new Date().toLocaleDateString('en-GB');

const PAGES = [
  {
    name: 'Purchase Bills',
    element: <PurchaseBillsView onNavigateToCreatePurchase={() => {}} />,
    getter: 'getPurchaseBills',
    marker: 'Vendor Loaded From Backend',
    record: { id: 'b-1', billNo: 'BILL-7001', partyName: 'Vendor Loaded From Backend', type: 'Purchase Bill', total: 1200, receivedPaid: 0, balance: 1200, status: 'Unpaid', date: TODAY },
  },
  {
    name: 'Expenses',
    element: <ExpensesView onNavigateToAddExpense={() => {}} />,
    getter: 'getExpenses',
    marker: 'EXP-7001',
    record: { id: 'e-1', expenseNo: 'EXP-7001', categoryName: 'Rent', partyName: 'Landlord', total: 5000, amount: 5000, paid: 5000, balance: 0, date: TODAY },
  },
  {
    name: 'Payment-Out',
    element: <PaymentOutView onNavigateToCreatePaymentOut={() => {}} />,
    getter: 'getPaymentsOut',
    marker: 'Supplier Paid From Backend',
    record: { id: 'p-1', receiptNo: 'PO-PAY-7001', partyName: 'Supplier Paid From Backend', party: 'Supplier Paid From Backend', amount: 900, total: 900, paid: 900, paymentType: 'Cash', date: TODAY },
  },
  {
    name: 'Purchase Order',
    element: <PurchaseOrderView onNavigateToCreatePO={() => {}} />,
    getter: 'getPurchaseOrders',
    marker: 'Order Vendor From Backend',
    record: { id: 'o-1', orderNo: 'PORD-7001', poNo: 'PORD-7001', partyName: 'Order Vendor From Backend', total: 700, balance: 700, status: 'Open', date: TODAY, dueDate: TODAY },
  },
  {
    name: 'Purchase Return',
    element: <SaleReturnView mode="purchase-return" onNavigateToCreateDebitNote={() => {}} />,
    getter: 'getPurchaseReturns',
    marker: 'Returned To Vendor From Backend',
    record: { id: 'r-1', returnNo: 'DN-7001', billNo: 'DN-7001', partyName: 'Returned To Vendor From Backend', type: 'Debit Note', total: 300, balance: 0, date: TODAY },
  },
];

let container;
let root;

async function render(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <PreviewProvider>{element}</PreviewProvider>
      </MemoryRouter>
    );
  });
  await act(async () => {});
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = null;
});

describe.each(PAGES)('$name page shows its data while open', ({ element, getter, marker, record }) => {
  it('loads from the backend when the page opens (empty cache before)', async () => {
    let rows = [];
    vi.spyOn(salesStorage, getter).mockImplementation(() => rows);
    const sync = vi.spyOn(salesStorage, 'syncFromBackend').mockImplementation(async () => {
      rows = [record];
    });

    await render(element);

    expect(sync).toHaveBeenCalled();
    expect(container.textContent).toContain(marker);
  });

  it("updates on the consolidated 'all' event (a backend sync or firm switch elsewhere)", async () => {
    let rows = [];
    vi.spyOn(salesStorage, getter).mockImplementation(() => rows);
    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);

    await render(element);
    expect(container.textContent).not.toContain(marker);

    rows = [record];
    await act(async () => {
      window.dispatchEvent(new CustomEvent(salesStorage.EVENT_NAME, { detail: { key: 'all', data: {} } }));
    });
    expect(container.textContent).toContain(marker);

    // A firm switch empties the collection with the same event: the old firm's rows must disappear.
    rows = [];
    await act(async () => {
      window.dispatchEvent(new CustomEvent(salesStorage.EVENT_NAME, { detail: { key: 'all', data: {} } }));
    });
    expect(container.textContent).not.toContain(marker);
  });

  it('refreshes from the backend when the browser tab becomes visible again', async () => {
    let rows = [];
    vi.spyOn(salesStorage, getter).mockImplementation(() => rows);
    const sync = vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);

    await render(element);
    const callsAfterOpen = sync.mock.calls.length;

    sync.mockImplementation(async () => {
      rows = [record];
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await act(async () => {});

    expect(sync.mock.calls.length).toBe(callsAfterOpen + 1);
    expect(container.textContent).toContain(marker);
  });
});

describe.each(PAGES)('$name page shows a skeleton until the first response', ({ element, getter, marker, record }) => {
  const skeletonRows = () => container.querySelectorAll('[data-testid="table-skeleton-row"]').length;

  it('shows skeleton rows while the backend response is pending, then the data', async () => {
    let rows = [];
    let respond;
    vi.spyOn(salesStorage, getter).mockImplementation(() => rows);
    vi.spyOn(salesStorage, 'syncFromBackend').mockImplementation(
      () => new Promise((resolve) => { respond = () => { rows = [record]; resolve(); }; })
    );

    await render(element);
    expect(skeletonRows()).toBeGreaterThan(0);
    expect(container.textContent).not.toContain(marker);

    await act(async () => respond());
    await act(async () => {});
    expect(skeletonRows()).toBe(0);
    expect(container.textContent).toContain(marker);
  });

  it('replaces the skeleton with the empty state when the response has no records', async () => {
    let respond;
    vi.spyOn(salesStorage, getter).mockReturnValue([]);
    vi.spyOn(salesStorage, 'syncFromBackend').mockImplementation(() => new Promise((resolve) => { respond = resolve; }));

    await render(element);
    expect(skeletonRows()).toBeGreaterThan(0);
    await act(async () => respond());
    await act(async () => {});
    expect(skeletonRows()).toBe(0);
  });

  it('shows cached rows at once (no skeleton) while it refreshes in the background', async () => {
    vi.spyOn(salesStorage, getter).mockReturnValue([record]);
    vi.spyOn(salesStorage, 'syncFromBackend').mockImplementation(() => new Promise(() => {}));

    await render(element);
    expect(skeletonRows()).toBe(0);
    expect(container.textContent).toContain(marker);
  });
});

describe('Purchase Return page opens debit notes, never the credit-note form', () => {
  const debitNote = { id: 'r-2', refNo: 'DN-8001', returnNo: 'DN-8001', partyName: 'Debit Vendor', type: 'Purchase Return', total: 300, balance: 0, status: 'Unpaid', date: TODAY };

  it('clicking a Ref No. opens the debit-note editor for that row', async () => {
    vi.spyOn(salesStorage, 'getPurchaseReturns').mockReturnValue([debitNote]);
    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);
    const toDebit = vi.fn();
    const toCredit = vi.fn();

    await render(
      <SaleReturnView mode="purchase-return" onNavigateToCreateDebitNote={toDebit} onNavigateToCreateCreditNote={toCredit} />
    );
    const link = Array.from(container.querySelectorAll('td')).find((td) => td.textContent === 'DN-8001');
    await act(async () => link.click());

    expect(toDebit).toHaveBeenCalledWith(debitNote);
    expect(toCredit).not.toHaveBeenCalled();
  });
});
