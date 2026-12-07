// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AllPartiesReportView from '../components/views/reports/AllPartiesReportView';
import AllTransactionsReportView from '../components/views/reports/AllTransactionsReportView';
import CashFlowReportView from '../components/views/reports/CashFlowReportView';
import DayBookReportView from '../components/views/reports/DayBookReportView';
import ExpenseCategoryReportView from '../components/views/reports/ExpenseCategoryReportView';
import ExpenseItemReportView from '../components/views/reports/ExpenseItemReportView';
import ExpenseReportView from '../components/views/reports/ExpenseReportView';
import Gstr1ReportView from '../components/views/reports/Gstr1ReportView';
import LoanStatementReportView from '../components/views/reports/LoanStatementReportView';
import PartyStatementReportView from '../components/views/reports/PartyStatementReportView';
import PurchaseBillsReportView from '../components/views/reports/PurchaseBillsReportView';
import StockTransferReportView from '../components/views/reports/StockTransferReportView';
import ErrorBoundary from '../components/common/ErrorBoundary';
import { ReportAccessOverrideContext } from '../features/reports/ReportAccessContext';
import SharedReportsPortal from '../features/sharedReports/SharedReportsPortal';
import { portalState, sharedReportsApi } from '../features/sharedReports/sharedReportsApi';
import { authStore } from '../services/api';
import { formatDateDisplay } from '../utils/dateUtils';
import itemsStorage from '../utils/itemsStorage';
import partiesStorage from '../utils/partiesStorage';
import salesStorage from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => { await Promise.resolve(); });
  }
};

const sharedOverride = (overrides = {}) => ({
  allowedKeys: null,
  canExport: false,
  canPrint: false,
  readOnly: true,
  activeFirmId: 'firm-1',
  onExportEvent: vi.fn(),
  ...overrides,
});

const renderShared = (node, override = sharedOverride()) => (
  renderToString(
    <MemoryRouter>
      <ReportAccessOverrideContext.Provider value={override}>
        {node}
      </ReportAccessOverrideContext.Provider>
    </MemoryRouter>
  )
);

describe('Shared Reports strict view-only mode', () => {
  const today = formatDateDisplay(new Date());

  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.location.hash = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('strips add/edit/delete/share/bulk controls across shared report views while preserving data', () => {
    vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
      {
        id: 'pur-1',
        billNo: 'BILL-001',
        date: today,
        partyName: 'North Traders',
        paymentType: 'Cash',
        total: 1200,
        paid: 1200,
        balance: 0,
      },
    ]);
    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
      {
        id: 'inv-1',
        invoiceNo: 'INV-001',
        date: today,
        partyName: 'Alpha Buyers',
        paymentType: 'Cash',
        total: 2400,
        received: 2400,
        balance: 0,
      },
    ]);
    vi.spyOn(salesStorage, 'getExpenses').mockReturnValue([
      {
        id: 'exp-1',
        expenseNo: 'EXP-001',
        date: today,
        categoryName: 'Electricity & Power',
        partyName: 'EB',
        paymentType: 'Cash',
        total: 1000,
        amount: 1000,
        balance: 0,
        status: 'Paid',
        items: [{ item: 'EB Service', qty: 1, priceUnit: 1000, amount: 1000 }],
      },
    ]);
    vi.spyOn(partiesStorage, 'getParties').mockReturnValue([
      { id: 'party-1', name: 'Alpha Buyers', phone: '9999999999', currentBalance: 500, balance: 500 },
    ]);
    vi.spyOn(itemsStorage, 'getGodownTransfers').mockReturnValue([
      {
        id: 'trf-1',
        transferNo: 'TRF-001',
        date: today,
        fromGodown: 'Main Godown',
        toGodown: 'Branch Godown',
        items: [{ itemId: 'i1', name: 'Soap', transferQty: 2, unit: 'PCS' }],
      },
    ]);

    const purchaseHtml = renderShared(<PurchaseBillsReportView />);
    expect(purchaseHtml).toContain('BILL-001');
    expect(purchaseHtml).not.toContain('View / Edit');
    expect(purchaseHtml).not.toContain('Print Bill');
    expect(purchaseHtml).not.toContain('Share with party');

    const dayBookHtml = renderShared(<DayBookReportView />);
    expect(dayBookHtml).toContain('INV-001');
    expect(dayBookHtml).not.toContain('PRINT / SHARE');
    expect(dayBookHtml).not.toContain('Delete Transaction');

    const allTxHtml = renderShared(<AllTransactionsReportView />);
    expect(allTxHtml).toContain('INV-001');
    expect(allTxHtml).not.toContain('PRINT / SHARE');
    expect(allTxHtml).not.toContain('More actions');

    const expenseHtml = renderShared(<ExpenseReportView />);
    expect(expenseHtml).toContain('EXP-001');
    expect(expenseHtml).not.toContain('Add Expense');
    expect(expenseHtml).not.toContain('Delete Expense');
    expect(expenseHtml).toContain('View Details');

    const emptyExpenseHtml = (() => {
      vi.spyOn(salesStorage, 'getExpenses').mockReturnValueOnce([]);
      return renderShared(<ExpenseReportView />);
    })();
    expect(emptyExpenseHtml).not.toContain('Add your 1st Expense');
    expect(emptyExpenseHtml).not.toContain('Add Expenses');

    const expItemHtml = renderShared(<ExpenseItemReportView />);
    expect(expItemHtml).toContain('EXPENSE ITEM');
    expect(expItemHtml).not.toContain('Add Expense');

    const expCatHtml = renderShared(<ExpenseCategoryReportView />);
    expect(expCatHtml).toContain('EXPENSE');
    expect(expCatHtml).not.toContain('Add Expense');

    const stockTransferHtml = renderShared(<StockTransferReportView />);
    expect(stockTransferHtml).toContain('TRF-001');
    expect(stockTransferHtml).not.toContain('Delete Entry');
    expect(stockTransferHtml).not.toContain('Print Challan');
    expect(stockTransferHtml).toContain('View Transfer Details');

    const partyStmtHtml = renderShared(<PartyStatementReportView />);
    expect(partyStmtHtml).not.toContain('PRINT / SHARE');
    expect(partyStmtHtml).not.toContain('title="Share"');

    const cashFlowHtml = renderShared(<CashFlowReportView />);
    expect(cashFlowHtml).toContain('Closing Cash-in Hand');
    expect(cashFlowHtml).not.toContain('title="Share"');

    const loanHtml = renderShared(<LoanStatementReportView />);
    expect(loanHtml).toContain('Loan Account Summary');
    expect(loanHtml).not.toContain('Manage Loan Accounts');

    const gstrHtml = renderShared(<Gstr1ReportView />);
    expect(gstrHtml).not.toContain('Download GSTR-1 JSON');

    const allPartiesHtml = renderShared(<AllPartiesReportView />);
    expect(allPartiesHtml).toContain('Alpha Buyers');
    expect(allPartiesHtml).not.toContain('type="checkbox"');

    // Verify no inline editable table inputs or contentEditable attributes exist in shared bodies
    for (const html of [purchaseHtml, dayBookHtml, allTxHtml, expenseHtml, allPartiesHtml]) {
      const tbodyMatch = html.match(/<tbody[\s\S]*?<\/tbody>/g) || [];
      for (const tbody of tbodyMatch) {
        expect(tbody).not.toContain('contenteditable="true"');
        expect(tbody).not.toContain('type="checkbox"');
      }
    }
  });

  it('preserves management buttons in original Reports owner mode', () => {
    vi.spyOn(salesStorage, 'getExpenses').mockReturnValue([
      { id: 'exp-1', expenseNo: 'EXP-001', date: today, categoryName: 'Rent', total: 5000, amount: 5000 },
    ]);
    vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
      { id: 'pur-1', billNo: 'BILL-001', date: today, partyName: 'North Traders', paymentType: 'Cash', total: 1200 },
    ]);
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(false);

    const ownerExpenseHtml = renderToString(
      <MemoryRouter>
        <ExpenseReportView />
      </MemoryRouter>
    );
    expect(ownerExpenseHtml).toContain('Add Expense');
    expect(ownerExpenseHtml).toContain('Delete Expense');

    const ownerPurchaseHtml = renderToString(
      <MemoryRouter>
        <PurchaseBillsReportView />
      </MemoryRouter>
    );
    expect(ownerPurchaseHtml).toContain('aria-label="Share Purchase Bill #BILL-001"');

    const ownerLoanHtml = renderToString(
      <MemoryRouter>
        <LoanStatementReportView />
      </MemoryRouter>
    );
    expect(ownerLoanHtml).toContain('Manage Loan Accounts');
  });

  it('renders SharedReportsPortal with View Only badge, metadata header, search, zoom, and export-gated Print', async () => {
    portalState.set('session', 'sess-123');
    window.print = vi.fn();

    const makeManifest = (canExport) => ({
      recipientName: 'CA Meera',
      caFirmName: 'Meera & Co.',
      creator: { id: 'user-1', name: 'Rekshin Owner', email: 'owner@rekshin.in', role: 'ADMIN' },
      organizationName: 'Rekshin Space',
      createdAt: '2026-11-28T10:00:00Z',
      dataAsOf: '2026-12-01T09:30:00Z',
      expiresAt: '2026-12-30T10:00:00Z',
      sessionExpiresAt: '2026-12-01T15:30:00Z',
      firms: [
        {
          id: 'firm-1',
          name: 'Rekshin Trading',
          gstin: '33AABCR1234F1Z5',
          canExport,
          reportKeys: ['sale', 'purchase'],
        },
      ],
    });

    const getManifestSpy = vi.spyOn(sharedReportsApi, 'manifest').mockResolvedValue(makeManifest(false));
    vi.spyOn(sharedReportsApi, 'firmData').mockResolvedValue({
      datasets: {
        business: { id: 'firm-1', name: 'Rekshin Trading' },
        transactions: [
          { id: 't1', type: 'SALE', number: 'INV-100', date: '2026-12-01', totalAmount: 5000, partyName: 'Alpha' },
        ],
        payments: [],
        expenses: [],
        parties: [],
        items: [],
      },
    });
    vi.spyOn(sharedReportsApi, 'event').mockResolvedValue(undefined);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(<SharedReportsPortal />);
      });
      await flush();

      expect(getManifestSpy).toHaveBeenCalledWith('sess-123');
      const mainHeader = container.querySelector('[data-testid="shared-portal-main-header"]');
      const infoBar = container.querySelector('[data-testid="shared-report-info-bar"]');
      expect(mainHeader).not.toBeNull();
      expect(infoBar).not.toBeNull();
      expect(mainHeader.contains(infoBar)).toBe(false);
      expect(mainHeader.querySelector('img[alt="Taxzilla"]')).not.toBeNull();
      expect(mainHeader.querySelector('[data-testid="shared-org-button"]')?.textContent).toContain('Rekshin Trading');
      expect(mainHeader.querySelector('button[aria-label="Close shared reports"]')).not.toBeNull();
      expect(infoBar.querySelector('.shared-report-info')).not.toBeNull();
      expect(infoBar.querySelectorAll('.shared-report-info-item').length).toBe(5);
      expect(infoBar.querySelector('[data-testid="shared-info-shared-by"]')?.textContent).toContain('Rekshin Owner (Admin)');
      expect(infoBar.querySelector('[data-testid="shared-info-organisation"]')?.textContent).toContain('Rekshin Space');
      expect(infoBar.querySelector('[data-testid="shared-info-shared-date"]')?.textContent).toContain('28 Nov 2026 at');
      expect(infoBar.querySelector('[data-testid="shared-info-last-updated"]')?.textContent).toContain('01 Dec 2026 at');
      expect(infoBar.querySelector('[data-testid="shared-info-valid-until"]')?.textContent).toContain('30 Dec 2026');
      expect(container.querySelector('[data-testid="shared-access-status"]')?.textContent).toContain('View Only');
      expect(container.querySelector('[data-testid="shared-report-title"]')?.textContent).toContain('Shared reports');
      expect(container.textContent).toContain('Rekshin Owner');
      expect(container.querySelector('[data-testid="shared-portal-toolbar"]')).not.toBeNull();
      const toolbarButtonsText = (rootEl) =>
        Array.from(rootEl.querySelectorAll('[data-testid="shared-portal-toolbar"] button')).map((b) => b.textContent?.trim());
      // Print button hidden when canExport is false
      expect(toolbarButtonsText(container)).not.toContain('Print');

      // Zoom control works cleanly
      const mainEl = container.querySelector('main[data-zoom]');
      expect(mainEl?.getAttribute('data-zoom')).toBe('1');
      await act(async () => {
        container.querySelector('button[aria-label="Zoom in"]')?.click();
      });
      expect(container.querySelector('main[data-zoom]')?.getAttribute('data-zoom')).toBe('1.1');

      // Open Sale Invoices report
      const reportButtons = Array.from(container.querySelectorAll('a, button'));
      const saleBtn = reportButtons.find((el) => el.textContent?.includes('Sale Invoices'));
      expect(saleBtn).toBeTruthy();
      await act(async () => {
        saleBtn.click();
      });
      await flush();

      expect(container.querySelector('[data-testid="shared-report-title"]')?.textContent).toContain('Sale Invoices');
      expect(container.querySelector('[data-read-only="true"]')).not.toBeNull();
      expect(container.textContent).toContain('Back');

      // Export-disabled banner appears when canExport is false, and clears when canExport is true
      expect(container.querySelector('[data-testid="shared-portal-toolbar"]')?.textContent).toContain('downloads and printing are disabled');
      getManifestSpy.mockResolvedValue(makeManifest(true));
      await act(async () => {
        root.unmount();
      });
      const root2 = createRoot(container);
      await act(async () => {
        root2.render(<SharedReportsPortal />);
      });
      await flush();
      expect(container.querySelector('[data-testid="shared-portal-toolbar"]')?.textContent).not.toContain('downloads and printing are disabled');
      await act(async () => {
        root2.unmount();
      });
    } finally {
      container.remove();
    }
  });

  it('supports horizontal info-bar scrolling, long names, varied date formats, and accessible Close', async () => {
    portalState.set('session', 'sess-456');
    const futureExpiry = Date.now() + 12 * 86_400_000;
    const epochCreated = String(Date.UTC(2026, 11, 1, 6, 33, 0));

    vi.spyOn(sharedReportsApi, 'manifest').mockResolvedValue({
      recipientName: 'CA Subramanian Swaminathan',
      caFirmName: 'Swaminathan Chartered Accountants LLP',
      creator: { id: 'u2', name: 'Ananthakrishnan Venkatachalam Iyer', role: 'SUPER_ADMIN' },
      organizationName: 'Super Long Organization Enterprises Private Limited (South India)',
      createdAt: epochCreated,
      dataAsOf: 'not-a-valid-date',
      expiresAt: futureExpiry,
      firms: [
        { id: 'f-1', name: 'Branch Alpha Long Name Pvt Ltd', canExport: false, reportKeys: ['sale'] },
        { id: 'f-2', name: 'Branch Beta Logistics Pvt Ltd', canExport: true, reportKeys: ['purchase'] },
      ],
    });
    vi.spyOn(sharedReportsApi, 'firmData').mockResolvedValue({ datasets: { transactions: [], payments: [], expenses: [], parties: [], items: [] } });
    const logoutSpy = vi.spyOn(sharedReportsApi, 'logout').mockResolvedValue(undefined);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(<SharedReportsPortal />);
      });
      await flush();

      const infoList = container.querySelector('.shared-report-info');
      expect(infoList).not.toBeNull();
      expect(container.querySelector('[data-testid="shared-info-shared-by"]')?.textContent).toContain('Ananthakrishnan Venkatachalam Iyer (Super Admin)');
      expect(container.querySelector('[data-testid="shared-info-organisation"]')?.textContent).toContain('Super Long Organization Enterprises Private Limited (South India)');
      expect(container.querySelector('[data-testid="shared-info-shared-date"]')?.textContent).toContain('01 Dec 2026 at');
      expect(container.querySelector('[data-testid="shared-info-last-updated"]')?.textContent).toContain('—');
      expect(container.querySelector('[data-testid="shared-info-valid-until"]')?.textContent).toContain('12 days left');

      // Multi-firm select is accessible inside Section A
      const orgSelect = container.querySelector('select[data-testid="shared-org-button"]');
      expect(orgSelect).not.toBeNull();
      expect(orgSelect.querySelectorAll('option').length).toBe(2);

      // Simulate horizontal overflow and track mouse-wheel scrolling from start to end
      Object.defineProperty(infoList, 'scrollWidth', { value: 980, configurable: true });
      Object.defineProperty(infoList, 'clientWidth', { value: 360, configurable: true });
      infoList.scrollLeft = 0;
      await act(async () => {
        infoList.dispatchEvent(new WheelEvent('wheel', { deltaY: 240, bubbles: true, cancelable: true }));
      });
      expect(infoList.scrollLeft).toBe(240);

      // Close button logs out cleanly
      const closeBtn = container.querySelector('button[aria-label="Close shared reports"]');
      expect(closeBtn).not.toBeNull();
      await act(async () => {
        closeBtn.click();
      });
      await flush();
      expect(logoutSpy).toHaveBeenCalledWith('sess-456');

      await act(async () => {
        root.unmount();
      });
    } finally {
      container.remove();
    }
  });

  it('recognizes stale Vite optimize-dep module script errors in ErrorBoundary for recovery', () => {
    expect(ErrorBoundary.isStaleModuleError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(ErrorBoundary.isStaleModuleError(new Error('504 (Outdated Optimize Dep)'))).toBe(true);
    expect(ErrorBoundary.isStaleModuleError(new Error('Failed to fetch dynamically imported module'))).toBe(true);
    expect(ErrorBoundary.isStaleModuleError(new Error('Normal component error'))).toBe(false);
  });
});
