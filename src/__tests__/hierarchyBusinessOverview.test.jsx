import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HierarchyBusinessOverview from '../components/views/superadmin/HierarchyBusinessOverview';
import api from '../services/api';

vi.mock('../services/api', () => ({
  default: {
    hierarchy: {
      businessOverview: vi.fn(),
    },
  },
}));

vi.mock('recharts', async () => {
  const React = await import('react');
  const Stub = ({ children }) => React.createElement('div', null, children);
  return {
    ResponsiveContainer: Stub, BarChart: Stub, Bar: () => null, CartesianGrid: () => null,
    Legend: () => null, Tooltip: () => null, XAxis: () => null, YAxis: () => null,
  };
});

const totals = (sales) => ({
  sales, salesCount: 2, purchases: 40, purchaseCount: 1, expenses: 11, netProfit: sales - 51,
  receivables: 300, payables: 40, paymentsIn: 30, paymentsOut: 0,
});

const SA_OVERVIEW = {
  scope: { role: 'SUPER_ADMIN', visibility: 'Your records and those of every Admin you created and their Users', organizations: 2, firms: 3 },
  from: '2025-12-01',
  to: '2026-11-26',
  totals: totals(6300),
  byAdmin: [
    { id: 'org-b', name: 'Org B', adminName: 'Admin B', firmCount: 1, totals: totals(5000) },
    { id: 'org-a', name: 'Org A', adminName: 'Admin A', firmCount: 2, totals: totals(1300) },
  ],
  byFirm: [],
  monthly: [{ month: '2026-11', sales: 6300, purchases: 40, expenses: 11 }],
  topCustomers: [{ name: 'Acme Traders', amount: 5000, documents: 1 }],
  topSuppliers: [],
  lowStock: [{ firmId: 'f1', firmName: 'Firm A', itemName: 'Steel Rod', currentStock: 2, lowStockAlert: 10 }],
  recentTransactions: [
    { id: 't1', firmId: 'f1', firmName: 'Firm A', type: 'SALE_INVOICE', number: 'INV-77', date: '2026-11-26', partyName: 'Acme Traders', total: 100, ownerName: 'User A1' },
  ],
};

describe('HierarchyBusinessOverview', () => {
  let qc;
  let container;
  let root;

  beforeEach(() => {
    qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  const renderView = async () => {
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <HierarchyBusinessOverview />
        </QueryClientProvider>,
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  };

  it('renders the backend-computed hierarchy totals, a row per Admin, recent documents and low stock', async () => {
    api.hierarchy.businessOverview.mockResolvedValue(SA_OVERVIEW);
    await renderView();

    expect(api.hierarchy.businessOverview).toHaveBeenCalledWith(expect.objectContaining({ from: expect.any(String), to: expect.any(String) }));
    const text = container.textContent;
    expect(text).toContain('Hierarchy Business Overview');
    expect(text).toContain('every Admin you created');
    expect(text).toContain('3 firms');
    expect(text).toContain('₹6,300');
    expect(text).toContain('By Admin');
    expect(text).toContain('Admin A');
    expect(text).toContain('Admin B');
    expect(text).toContain('INV-77');
    expect(text).toContain('User A1');
    expect(text).toContain('Steel Rod');
  });

  it('shows a firm breakdown (no Admin rows) for an Admin or User scope', async () => {
    api.hierarchy.businessOverview.mockResolvedValue({
      ...SA_OVERVIEW,
      scope: { role: 'USER', visibility: 'Your own records', organizations: 1, firms: 1 },
      totals: totals(100),
      byAdmin: [],
      byFirm: [{ id: 'f1', name: 'Firm A', organizationId: 'org-a', firmCount: 1, totals: totals(100) }],
    });
    await renderView();
    const text = container.textContent;
    expect(text).toContain('Your own records');
    expect(text).toContain('By Firm');
    expect(text).not.toContain('By Admin');
  });

  it('reports a load failure instead of showing stale or empty figures', async () => {
    api.hierarchy.businessOverview.mockRejectedValue(new Error('Forbidden'));
    await renderView();
    expect(container.textContent).toContain('Could not load the hierarchy overview');
  });
});
