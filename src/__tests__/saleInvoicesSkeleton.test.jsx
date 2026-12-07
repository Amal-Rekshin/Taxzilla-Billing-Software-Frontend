// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PreviewProvider } from '../context/PreviewContext';
import api, { authStore } from '../services/api';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FIRM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PARTY_ID = '11111111-1111-4111-8111-111111111111';
const INV = (n) => `2222222${n}-2222-4222-8222-222222222222`;

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const TODAY_DISPLAY = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
const TODAY_ISO = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

const baseInvoice = (n, extra = {}) => ({
  id: INV(n),
  docNo: `INV-000${n}`,
  invoiceNo: `INV-000${n}`,
  party: 'Ravi Traders',
  partyId: PARTY_ID,
  date: TODAY_DISPLAY,
  rawDate: TODAY_ISO,
  dueDate: TODAY_DISPLAY,
  total: 5000,
  received: 2000,
  balance: 3000,
  status: 'Partial',
  paymentType: 'Cash',
  items: [{ id: 'l1', item: 'Widget', name: 'Widget', qty: 10, unit: 'NOS', hsn: '1001', amount: '5000' }],
  ...extra,
});

const { default: SaleInvoicesView } = await import('../components/views/sales/SaleInvoicesView');

let container;
let root;
let props;

async function renderView() {
  props = {
    onNavigateToCreateSale: vi.fn(),
    onNavigateToCreatePurchase: vi.fn(),
    onNavigateToCreateCreditNote: vi.fn(),
    onNavigateToCreateDeliveryChallan: vi.fn(),
    onNavigateToSettings: vi.fn(),
  };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <PreviewProvider>
          <SaleInvoicesView {...props} />
        </PreviewProvider>
      </MemoryRouter>
    );
  });
}

describe('SaleInvoicesView Skeleton Loading', () => {
  beforeEach(() => {
    vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM);
    vi.spyOn(authStore, 'getToken').mockReturnValue('token');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ id: 'u1', firmIds: [FIRM] });
    vi.spyOn(authStore, 'isSuperAdmin').mockReturnValue(false);
    vi.spyOn(api.invoiceTemplates, 'list').mockResolvedValue([]);
    vi.spyOn(api.invoiceTemplates, 'resolve').mockResolvedValue({});
    vi.spyOn(partiesStorage, 'getParties').mockReturnValue([
      { id: PARTY_ID, name: 'Ravi Traders', phone: '9876543210', gstin: '29ABCDE1234F1Z5' },
    ]);
    salesStorage.setSaleInvoices([]);
  });

  afterEach(() => {
    if (root) act(() => root.unmount());
    root = null;
    container?.remove();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('renders skeleton rows and KPI skeleton while api response is in-flight', async () => {
    let resolveSync;
    const syncPromise = new Promise((resolve) => {
      resolveSync = resolve;
    });
    vi.spyOn(salesStorage, 'syncFromBackend').mockReturnValue(syncPromise);

    await renderView();

    // While API response is in-flight:
    // 1. Skeleton table rows must be displayed
    const skeletonRows = container.querySelectorAll('[data-testid="invoice-skeleton-row"]');
    expect(skeletonRows.length).toBe(6);

    // 2. Metric card must show skeleton loading state
    const kpiSkeleton = container.querySelector('[data-testid="kpi-skeleton"]');
    expect(kpiSkeleton).not.toBeNull();

    // 3. "No matching sale invoices found" empty state should NOT be displayed
    expect(container.textContent).not.toContain('No matching sale invoices found');

    // Finish the API response
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    await act(async () => {
      resolveSync();
    });

    // Skeletons are replaced by actual invoice content
    expect(container.querySelectorAll('[data-testid="invoice-skeleton-row"]').length).toBe(0);
    expect(container.querySelector('[data-testid="kpi-skeleton"]')).toBeNull();
    expect(container.textContent).toContain('INV-0001');
    expect(container.textContent).toContain('₹ 5,000.00');
  });

  it('shows empty state only AFTER API response finishes with zero records', async () => {
    let resolveSync;
    const syncPromise = new Promise((resolve) => {
      resolveSync = resolve;
    });
    vi.spyOn(salesStorage, 'syncFromBackend').mockReturnValue(syncPromise);

    await renderView();

    // While sync is in-flight, empty state is NOT visible
    expect(container.textContent).not.toContain('No matching sale invoices found');
    expect(container.querySelectorAll('[data-testid="invoice-skeleton-row"]').length).toBe(6);

    // Backend responds with 0 records
    salesStorage.setSaleInvoices([]);
    await act(async () => {
      resolveSync();
    });

    // Now empty state is displayed properly
    expect(container.querySelectorAll('[data-testid="invoice-skeleton-row"]').length).toBe(0);
    expect(container.textContent).toContain('No matching sale invoices found');
    expect(container.textContent).toContain('Total Sales Amount');
  });

  it('triggers skeleton loading when switching active firm', async () => {
    // Start with resolved initial invoices
    salesStorage.setSaleInvoices([baseInvoice(1)]);
    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);

    await renderView();
    expect(container.textContent).toContain('INV-0001');

    // Simulate switching active firm with a pending backend sync
    let resolveFirmSync;
    const firmSyncPromise = new Promise((resolve) => {
      resolveFirmSync = resolve;
    });
    vi.spyOn(salesStorage, 'syncFromBackend').mockReturnValue(firmSyncPromise);

    await act(async () => {
      window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed'));
    });

    // Skeleton loader should activate during the new firm sync
    expect(container.querySelectorAll('[data-testid="invoice-skeleton-row"]').length).toBe(6);
    expect(container.querySelector('[data-testid="kpi-skeleton"]')).not.toBeNull();

    // Once finished:
    salesStorage.setSaleInvoices([baseInvoice(2, { docNo: 'INV-FIRM2-001' })]);
    await act(async () => {
      resolveFirmSync();
    });

    expect(container.querySelectorAll('[data-testid="invoice-skeleton-row"]').length).toBe(0);
    expect(container.textContent).toContain('INV-FIRM2-001');
  });
});
