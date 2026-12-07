// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAllPages, unwrapListResponse } from '../utils/paginationUtils';
import itemsStorage from '../utils/itemsStorage';
import partiesStorage from '../utils/partiesStorage';
import { invalidateFirmScopedLists } from '../utils/firmScopedLists';
import JobWorkOutView from '../components/views/sales/JobWorkOutView';
import OwnerAdminReassignmentView from '../components/views/owner/OwnerAdminReassignmentView';
import PlatformBillingView from '../components/views/superadmin/PlatformBillingView';
import SaleSummaryByHsnReportView from '../components/views/reports/SaleSummaryByHsnReportView';
import Gstr2ReportView from '../components/views/reports/Gstr2ReportView';
import api, { authStore } from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  invalidateFirmScopedLists();
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.restoreAllMocks();
});

describe('paginationUtils', () => {
  it('unwraps arrays, PageResponse.content, and .items uniformly', () => {
    expect(unwrapListResponse([{ id: 1 }])).toEqual([{ id: 1 }]);
    expect(unwrapListResponse({ content: [{ id: 2 }] })).toEqual([{ id: 2 }]);
    expect(unwrapListResponse({ items: [{ id: 3 }] })).toEqual([{ id: 3 }]);
    expect(unwrapListResponse(null)).toEqual([]);
  });

  it('fetches every page until last === true so older records are never truncated', async () => {
    const fetchPage = vi.fn(async ({ page }) => {
      if (page === 0) return { content: [{ id: 'new-1' }], page: 0, totalPages: 3, last: false };
      if (page === 1) return { content: [{ id: 'mid-2' }], page: 1, totalPages: 3, last: false };
      return { content: [{ id: 'old-3' }], page: 2, totalPages: 3, last: true };
    });

    const rows = await fetchAllPages(fetchPage, { type: 'SALE_INVOICE' });
    expect(fetchPage).toHaveBeenCalledTimes(3);
    expect(rows.map((r) => r.id)).toEqual(['new-1', 'mid-2', 'old-3']);
  });
});

describe('Storage hydration & sync completeness', () => {
  it('itemsStorage.hydrateFromBootstrap resolves legacy items missing denormalized categoryName/unitName', () => {
    itemsStorage.hydrateFromBootstrap({
      categories: [{ id: 'cat-1', name: 'Hardware' }],
      units: [{ id: 'unit-1', name: 'Kilograms', shortName: 'KGS' }],
      items: [
        {
          id: 'item-old',
          name: 'Legacy Bolt',
          type: 'PRODUCT',
          categoryId: 'cat-1',
          categoryName: null,
          unitId: 'unit-1',
          unitName: null,
          salePrice: 50,
          currentStock: 10,
        },
      ],
    });

    const products = itemsStorage.getProducts();
    const bolt = products.find((p) => p.id === 'item-old');
    expect(bolt).toBeDefined();
    expect(bolt.category).toBe('Hardware');
    expect(bolt.unit).toBe('KGS');
  });

  it('partiesStorage.syncFromBackend paginates >1 page and recovers cleanly if firm switches mid-flight', async () => {
    vi.spyOn(authStore, 'getToken').mockReturnValue('tok');
    vi.spyOn(authStore, 'shouldSkipFirmSync').mockReturnValue(false);
    vi.spyOn(authStore, 'getUser').mockReturnValue({ firmIds: ['firm-a', 'firm-b'] });
    const getBizSpy = vi.spyOn(authStore, 'getBusinessId').mockReturnValue('firm-a');

    vi.spyOn(api.parties, 'list').mockImplementation(async ({ page }) => {
      if (page === 0) {
        // Simulate firm switching away during page 0 fetch
        getBizSpy.mockReturnValue('firm-b');
        return { content: [{ id: 'p-1', name: 'Alpha Old', type: 'CUSTOMER' }], last: true };
      }
      return { content: [{ id: 'p-2', name: 'Beta Party', type: 'CUSTOMER' }], last: true };
    });

    await partiesStorage.syncFromBackend();

    // Now sync again as firm-b: must NOT deadlock on partiesSyncInFlight
    vi.spyOn(api.parties, 'list').mockImplementation(async ({ page }) => {
      if (page === 0) return { content: [{ id: 'p-b1', name: 'Firm B Page 0', type: 'CUSTOMER' }], last: false, totalPages: 2 };
      return { content: [{ id: 'p-b2', name: 'Firm B Older Page 1', type: 'CUSTOMER' }], last: true, totalPages: 2 };
    });

    const synced = await partiesStorage.syncFromBackend();
    expect(synced.map((p) => p.name)).toEqual(['Firm B Page 0', 'Firm B Older Page 1']);
  });

});

describe('Views, Reports & Portals render backend PageResponse datasets cleanly', () => {
  it('JobWorkOutView unwraps PageResponse across multiple pages instead of discarding non-array responses', async () => {
    vi.spyOn(api.jobWorkOut, 'list').mockImplementation(async ({ page }) => {
      if (page === 0) {
        return {
          content: [{ id: 'jw-1', jobNo: 'JOB-002', partyName: 'Recent Party', finishedGood: 'Shirt', totalCost: 500, status: 'In Progress', invoiceDate: '2026-12-01' }],
          totalPages: 2,
          last: false,
        };
      }
      return {
        content: [{ id: 'jw-2', jobNo: 'JOB-001', partyName: 'Earlier Party', finishedGood: 'Trouser', totalCost: 800, status: 'Completed', invoiceDate: '2026-01-15' }],
        totalPages: 2,
        last: true,
      };
    });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <JobWorkOutView />
        </MemoryRouter>
      );
    });

    expect(container.textContent).toContain('Recent Party');
    expect(container.textContent).toContain('Earlier Party');
  });

  it('OwnerAdminReassignmentView renders admins from PageResponse.content instead of empty .items', async () => {
    vi.spyOn(api.owner.admins, 'list').mockResolvedValue({
      content: [
        { id: 'adm-1', name: 'Legacy Acme Corp', email: 'acme@test.com', superAdminName: 'SA One', status: 'ACTIVE' },
      ],
      totalPages: 1,
      last: true,
    });
    vi.spyOn(api.owner.superAdmins, 'list').mockResolvedValue({
      content: [{ id: 'sa-2', name: 'SA Two', email: 'sa2@test.com' }],
      totalPages: 1,
      last: true,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <OwnerAdminReassignmentView />
        </QueryClientProvider>
      );
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(container.textContent).toContain('Legacy Acme Corp');
    expect(container.textContent).toContain('SA Two');
  });

  it('PlatformBillingView calls super billing endpoints (not owner endpoints) when opened outside /owner', async () => {
    window.history.pushState({}, '', '/super-admin/billing');
    const ownerInvSpy = vi.spyOn(api.owner.billing.invoices, 'list').mockResolvedValue([]);
    const superInvSpy = vi.spyOn(api.super.billing.invoices, 'list').mockResolvedValue({
      content: [{ id: 'pinv-1', invoiceNo: 'PLAT-2026-009', orgName: 'SuperTenant Ltd', totalAmount: 9999, status: 'PAID' }],
    });
    vi.spyOn(api.super.billing.creditNotes, 'list').mockResolvedValue({ content: [] });
    vi.spyOn(api.super.admins, 'list').mockResolvedValue({ content: [] });
    vi.spyOn(api.super.billing.plans, 'list').mockResolvedValue([]);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/super-admin/billing']}>
          <PlatformBillingView />
        </MemoryRouter>
      );
    });

    expect(ownerInvSpy).not.toHaveBeenCalled();
    expect(superInvSpy).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('PLAT-2026-009');
  });

  it('SaleSummaryByHsnReportView requests includeLines=true and renders multi-page backend invoices', async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const invSpy = vi.spyOn(api.sales, 'listInvoices').mockResolvedValue({
      content: [
        {
          id: 'inv-hsn-1',
          type: 'SALE_INVOICE',
          prefix: 'INV-',
          number: '0099',
          date: todayIso,
          partyName: 'HSN Buyer',
          total: 1180,
          lines: [
            {
              id: 'line-1',
              itemName: 'Copper Wire',
              hsnSac: '7408',
              quantity: 2,
              rate: 500,
              taxableAmount: 1000,
              cgst: 90,
              sgst: 90,
              igst: 0,
              lineTotal: 1180,
            },
          ],
        },
      ],
      totalPages: 1,
      last: true,
    });
    vi.spyOn(api.items, 'list').mockResolvedValue({ content: [], totalPages: 1, last: true });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <SaleSummaryByHsnReportView />
        </MemoryRouter>
      );
    });

    expect(invSpy).toHaveBeenCalledWith(expect.objectContaining({ includeLines: true }));
    expect(container.textContent).toContain('7408');
  });

  it('Gstr2ReportView unwraps PageResponse, requests includeLines=true, and renders existing purchase bills', async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const billsSpy = vi.spyOn(api.purchases, 'listBills').mockResolvedValue({
      content: [
        {
          id: 'bill-gstr2-1',
          type: 'PURCHASE_BILL',
          prefix: 'BILL-',
          number: '0042',
          date: todayIso,
          partyName: 'Old Supplier Pvt Ltd',
          total: 2360,
          taxableTotal: 2000,
          cgstTotal: 180,
          sgstTotal: 180,
          igstTotal: 0,
          lines: [
            {
              id: 'bl-1',
              itemName: 'Raw Polymer',
              taxRate: 18,
              taxableAmount: 2000,
              cgst: 180,
              sgst: 180,
              igst: 0,
              lineTotal: 2360,
            },
          ],
        },
      ],
      totalPages: 1,
      last: true,
    });
    vi.spyOn(api.parties, 'list').mockResolvedValue({
      content: [{ id: 'sup-1', name: 'Old Supplier Pvt Ltd', gstin: '27AAAAA0000A1Z5', stateCode: '27' }],
      totalPages: 1,
      last: true,
    });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <Gstr2ReportView />
        </MemoryRouter>
      );
    });

    expect(billsSpy).toHaveBeenCalledWith(expect.objectContaining({ includeLines: true }));
    expect(container.textContent).toContain('Old Supplier Pvt Ltd');
    expect(container.textContent).toContain('BILL-0042');
  });
});
