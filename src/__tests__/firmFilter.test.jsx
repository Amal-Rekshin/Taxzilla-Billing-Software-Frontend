// @vitest-environment jsdom
// Firm filter on the Sales & Purchase lists: options are the account's real firms (from /auth/me), the default is the
// active firm, "All Firms" / another firm loads that scope from the server with X-Business-Id, rows of different firms
// never merge, the selection is shared per module, and a row of another firm opens only after switching firm.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const FIRM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FIRM_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const FIRM_OFF = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const auth = vi.hoisted(() => ({ value: null }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth.value }));

const apiMock = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('../services/api', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, apiRequest: (...args) => apiMock.apiRequest(...args) };
});

import FirmFilter from '../components/common/FirmFilter';
import DocumentHydrationGate from '../components/common/DocumentHydrationGate';
import SaleReturnView from '../components/views/sales/SaleReturnView';
import { PreviewProvider } from '../context/PreviewContext';
import useFirmFilter, { ALL_FIRMS } from '../hooks/useFirmFilter';
import useOtherFirmGuard from '../hooks/useOtherFirmGuard';
import { authStore } from '../services/api';
import { deduplicatePerFirm, fetchFirmScopedCollection, invalidateFirmScopedLists } from '../utils/firmScopedLists';
import salesStorage from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const TODAY = new Date().toLocaleDateString('en-GB');
const ISO_TODAY = new Date().toISOString().slice(0, 10);

let container;
let root;
let switchFirm;

async function render(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<MemoryRouter>{element}</MemoryRouter>);
  });
  await act(async () => {});
}

function setAuth(activeId = FIRM_A) {
  const firms = [
    { id: FIRM_A, name: 'Alpha Traders', status: 'ACTIVE' },
    { id: FIRM_B, name: 'Beta Stores', status: 'ACTIVE' },
    { id: FIRM_OFF, name: 'Closed Branch', status: 'INACTIVE' },
    { id: 'ALL', name: 'All Firms (Hierarchy Consolidated)' },
  ];
  auth.value = {
    firms,
    activeFirm: firms.find((f) => f.id === activeId),
    switchFirm,
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  invalidateFirmScopedLists();
  apiMock.apiRequest.mockReset();
  switchFirm = vi.fn(async (id) => {
    setAuth(id);
    return auth.value.activeFirm;
  });
  setAuth(FIRM_A);
  vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'user-1', accountType: 'ADMIN' });
  vi.spyOn(authStore, 'getBusinessId').mockImplementation(() => auth.value?.activeFirm?.id || null);
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = null;
});

function Probe({ module, onValue }) {
  const f = useFirmFilter(module);
  onValue(f);
  return <FirmFilter filter={f} />;
}

describe('useFirmFilter', () => {
  it('lists All Firms plus the active accessible firms (never inactive firms or the ALL pseudo-firm)', async () => {
    let f;
    await render(<Probe module="sales" onValue={(v) => (f = v)} />);
    expect(f.options).toEqual([
      { value: ALL_FIRMS, label: 'All Firms' },
      { value: FIRM_A, label: 'Alpha Traders' },
      { value: FIRM_B, label: 'Beta Stores' },
    ]);
  });

  it('defaults to the active firm (no extra scope), and All Firms / another firm become the scope', async () => {
    let f;
    await render(<Probe module="sales" onValue={(v) => (f = v)} />);
    expect(f.value).toBe(FIRM_A);
    expect(f.scope).toBeNull();
    expect(f.label).toBe('Alpha Traders');

    await act(async () => f.select(FIRM_B));
    expect(f.scope).toBe(FIRM_B);
    await act(async () => f.select(ALL_FIRMS));
    expect(f.scope).toBe(ALL_FIRMS);
    expect(f.label).toBe('All Firms');

    // Choosing the active firm again goes back to the default (no scope).
    await act(async () => f.select(FIRM_A));
    expect(f.scope).toBeNull();
  });

  it('shares the selection between pages of one module, not with the other module', async () => {
    let sales1;
    let sales2;
    let purchase;
    await render(
      <>
        <Probe module="sales" onValue={(v) => (sales1 = v)} />
        <Probe module="sales" onValue={(v) => (sales2 = v)} />
        <Probe module="purchase" onValue={(v) => (purchase = v)} />
      </>
    );
    await act(async () => sales1.select(ALL_FIRMS));
    expect(sales2.scope).toBe(ALL_FIRMS);
    expect(purchase.scope).toBeNull();
  });

  it('a stored firm the account can no longer access falls back to the active firm', async () => {
    sessionStorage.setItem('taxzilla_firm_filter:user-1:sales', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd');
    let f;
    await render(<Probe module="sales" onValue={(v) => (f = v)} />);
    expect(f.value).toBe(FIRM_A);
    expect(f.scope).toBeNull();
  });
});

describe('FirmFilter dropdown', () => {
  it('searches firms by name, selects one, and Clear resets to All Firms', async () => {
    let f;
    await render(<Probe module="purchase" onValue={(v) => (f = v)} />);
    await act(async () => container.querySelector('button[aria-haspopup="listbox"]').click());
    const search = container.querySelector('input[aria-label="Search firms"]');
    expect(search).not.toBeNull();
    expect(container.textContent).toContain('Active');

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(search, 'beta');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const options = () => Array.from(container.querySelectorAll('[role="option"]')).map((o) => o.textContent);
    expect(options()).toEqual(['Beta Stores']);

    await act(async () => container.querySelector('[role="option"]').click());
    expect(f.value).toBe(FIRM_B);
    expect(container.querySelector('[data-testid="firm-filter-label"]').textContent).toBe('Beta Stores');

    await act(async () => container.querySelector('button[aria-label^="Clear firm filter"]').click());
    expect(f.value).toBe(ALL_FIRMS);
  });

  it('says so when no firm matches the search', async () => {
    await render(<Probe module="sales" onValue={() => {}} />);
    await act(async () => container.querySelector('button[aria-haspopup="listbox"]').click());
    const search = container.querySelector('input[aria-label="Search firms"]');
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(search, 'zzz');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container.textContent).toContain('No firm matches');
  });
});

const txn = (n, firm, number = `DN-${n}`) => ({
  id: `21111111-2222-4222-8222-${String(n).padStart(12, '0')}`, type: 'PURCHASE_RETURN', prefix: 'DN-', number,
  date: ISO_TODAY, partyName: `Vendor ${n}`, businessId: firm, total: 100, paidAmount: 0, balance: 100, status: 'UNPAID', lines: [],
});

describe('firm-scoped list fetch', () => {
  it('asks the server for the scope with X-Business-Id and keeps each firm’s rows (same numbers in two firms)', async () => {
    apiMock.apiRequest.mockResolvedValue({ content: [txn(1, FIRM_A, 'DN-1'), txn(2, FIRM_B, 'DN-1')] });
    const rows = await fetchFirmScopedCollection('purchaseReturns', ALL_FIRMS);

    expect(apiMock.apiRequest).toHaveBeenCalledWith('/purchases/returns?size=500', { headers: { 'X-Business-Id': 'ALL' } });
    expect(rows.map((r) => r.businessId)).toEqual([FIRM_A, FIRM_B]);
    expect(rows.every((r) => r.sourceKey === 'purchaseReturns')).toBe(true);
  });

  it('still removes a real duplicate inside one firm', () => {
    const rows = deduplicatePerFirm([
      { id: 'x1', refNo: 'DN-1', businessId: FIRM_A },
      { id: 'x1', refNo: 'DN-1', businessId: FIRM_A },
      { id: 'y1', refNo: 'DN-1', businessId: FIRM_B },
    ]);
    expect(rows).toHaveLength(2);
  });

  it('shares one request per scope and invalidates on a data change', async () => {
    apiMock.apiRequest.mockResolvedValue({ content: [] });
    await Promise.all([fetchFirmScopedCollection('expenses', FIRM_B), fetchFirmScopedCollection('expenses', FIRM_B)]);
    expect(apiMock.apiRequest).toHaveBeenCalledTimes(1);
    await fetchFirmScopedCollection('expenses', FIRM_B);
    expect(apiMock.apiRequest).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new CustomEvent(salesStorage.EVENT_NAME, { detail: { key: 'expenses', data: [] } }));
    await fetchFirmScopedCollection('expenses', FIRM_B);
    expect(apiMock.apiRequest).toHaveBeenCalledTimes(2);
  });
});

describe('Purchase Return page with the Firm filter', () => {
  it('shows the active firm’s rows by default and the server’s All Firms rows when chosen; never a mix', async () => {
    const activeNote = { id: 'local-1', refNo: 'DN-ACTIVE', partyName: 'Active Vendor', type: 'Purchase Return', total: 50, status: 'Unpaid', date: TODAY, businessId: FIRM_A };
    vi.spyOn(salesStorage, 'getPurchaseReturns').mockReturnValue([activeNote]);
    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);
    let resolveAll;
    apiMock.apiRequest.mockImplementation(() => new Promise((r) => (resolveAll = r)));

    await render(
      <PreviewProvider>
        <SaleReturnView mode="purchase-return" onNavigateToCreateDebitNote={() => {}} />
      </PreviewProvider>
    );
    expect(container.textContent).toContain('DN-ACTIVE');
    expect(apiMock.apiRequest).not.toHaveBeenCalled();

    // All Firms: the active firm's rows disappear at once (loading), then the server's rows appear.
    await act(async () => {
      sessionStorage.setItem('taxzilla_firm_filter:user-1:purchase', ALL_FIRMS);
      window.dispatchEvent(new CustomEvent('taxzilla_firm_filter_changed', { detail: { module: 'purchase' } }));
    });
    expect(container.textContent).not.toContain('DN-ACTIVE');
    expect(apiMock.apiRequest).toHaveBeenCalledWith('/purchases/returns?size=500', { headers: { 'X-Business-Id': 'ALL' } });

    await act(async () => resolveAll({ content: [txn(7, FIRM_A, 'DN-7'), txn(8, FIRM_B, 'DN-8')] }));
    await act(async () => {});
    expect(container.textContent).toContain('DN-7');
    expect(container.textContent).toContain('DN-8');
    expect(container.textContent).not.toContain('DN-ACTIVE');
  });
});

function GuardProbe({ row, action }) {
  const { guard, dialog } = useOtherFirmGuard();
  return (
    <div>
      <button type="button" data-testid="act" onClick={() => guard(row, action)}>act</button>
      {dialog}
    </div>
  );
}

describe('rows of another firm', () => {
  it('runs at once for a row of the active firm', async () => {
    const action = vi.fn();
    await render(<GuardProbe row={{ id: 'r1', businessId: FIRM_A }} action={action} />);
    await act(async () => container.querySelector('[data-testid="act"]').click());
    expect(action).toHaveBeenCalledTimes(1);
    expect(switchFirm).not.toHaveBeenCalled();
  });

  it('asks to switch for a row of another firm, switches through the server, then runs the action', async () => {
    const action = vi.fn();
    await render(<GuardProbe row={{ id: 'r2', businessId: FIRM_B }} action={action} />);
    await act(async () => container.querySelector('[data-testid="act"]').click());
    expect(action).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Switch to Beta Stores?');

    const confirm = Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'Switch firm');
    await act(async () => confirm.click());
    expect(switchFirm).toHaveBeenCalledWith(FIRM_B);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('cancelling keeps the active firm and does nothing', async () => {
    const action = vi.fn();
    await render(<GuardProbe row={{ id: 'r3', businessId: FIRM_B }} action={action} />);
    await act(async () => container.querySelector('[data-testid="act"]').click());
    const cancel = Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'Cancel');
    await act(async () => cancel.click());
    expect(switchFirm).not.toHaveBeenCalled();
    expect(action).not.toHaveBeenCalled();
  });

  it('an edit screen for another firm’s document switches firm before loading it (no cross-firm load)', async () => {
    const editData = { id: '21111111-2222-4222-8222-000000000009', businessId: FIRM_B, type: 'Purchase Return', rawType: 'PURCHASE_RETURN' };
    await render(
      <DocumentHydrationGate editData={editData} routeType="PURCHASE_RETURN">
        {() => <div data-testid="form">form</div>}
      </DocumentHydrationGate>
    );
    expect(container.querySelector('[data-testid="document-firm-switch"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="form"]')).toBeNull();
    expect(container.querySelector('[data-testid="document-loading"]')).toBeNull();
    expect(container.textContent).toContain('Switch to Beta Stores');
  });
});
