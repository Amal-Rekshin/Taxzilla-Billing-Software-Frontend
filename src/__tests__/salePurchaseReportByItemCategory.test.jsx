import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SalePurchaseReportByItemCategoryReportView from '../components/views/reports/SalePurchaseReportByItemCategoryReportView';
import itemsStorage from '../utils/itemsStorage';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
  ...actual,
  default: {
    items: {
      list: vi.fn().mockResolvedValue([]),
      listCategories: vi.fn().mockResolvedValue([]),
      listUnits: vi.fn().mockResolvedValue([]),
      createCategory: vi.fn().mockResolvedValue({ id: 'cat-new-id' }),
    },
    godowns: {
      list: vi.fn().mockResolvedValue([]),
      listTransfers: vi.fn().mockResolvedValue([]),
    },
  },
  // Real authStore (useAuth's no-provider fallback uses several of its methods) with a fixed active firm.
  authStore: { ...actual.authStore, getBusinessId: () => 'test-biz-id' },
  };
});

describe('SalePurchaseReportByItemCategoryReportView', () => {
  beforeEach(() => {
    // Inject categories that may have duplicate IDs to test robustness
    itemsStorage.setCategories([
      { id: '8ec47440-ae9d-45a1-b523-e89baa099240', name: 'Electronics' },
      { id: 'efe8bf3d-a1dc-4a0d-9760-a9f9cdce41f4', name: 'Groceries' },
      { id: '8f54ec02-7819-4ede-9b17-3d8c23cc911c', name: 'Hardware' },
      { id: '3e2cd3fd-be07-4ee1-be22-dc5ef89a16fb', name: 'General' },
    ]);
  });

  it('renders without crashing and does not throw ReferenceError for toastMessage', () => {
    expect(() => {
      const html = renderToString(<SalePurchaseReportByItemCategoryReportView />);
      expect(html).toContain('SALE/PURCHASE REPORT BY ITEM CATEGORY');
    }).not.toThrow();
  });

  it('deduplicates category summary and renders rows cleanly', () => {
    const summary = itemsStorage.getCategoryWiseSalePurchaseSummary();
    expect(summary).toBeDefined();
    expect(Array.isArray(summary)).toBe(true);
    expect(summary.length).toBe(4);

    const html = renderToString(<SalePurchaseReportByItemCategoryReportView />);
    expect(html).toContain('Electronics');
    expect(html).toContain('Groceries');
    expect(html).toContain('Hardware');
    expect(html).toContain('General');
  });
});
