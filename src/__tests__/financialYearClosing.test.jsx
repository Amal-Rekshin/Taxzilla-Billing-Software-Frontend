import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import CloseFinancialYearView from '../components/views/utilities/CloseFinancialYearView';
import FinancialYearPicker from '../components/common/FinancialYearPicker';
import ReadOnlyPageGuard from '../components/subscription/ReadOnlyPageGuard';
import api, { authStore } from '../services/api';

const FY_2026 = {
  id: 'fy-2026',
  businessId: 'firm-1',
  fyCode: '2026-2027',
  label: 'FY 2026-2027',
  startDate: '2026-04-01',
  endDate: '2027-03-31',
  status: 'ACTIVE',
  isCurrent: true,
  closingLocked: false,
  readOnly: false,
};

const FY_2025_CLOSED = {
  id: 'fy-2025',
  businessId: 'firm-1',
  fyCode: '2025-2026',
  label: 'FY 2025-2026',
  startDate: '2025-04-01',
  endDate: '2026-03-31',
  status: 'CLOSED',
  isCurrent: false,
  closingLocked: true,
  readOnly: true,
};

describe('Financial Year Closing & Management System', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    const user = {
      id: 'owner-1',
      email: 'owner@taxzilla.in',
      accountType: 'OWNER',
      role: 'OWNER',
      activeFirm: { id: 'firm-1', name: 'Alpha Traders' },
      firms: [{ id: 'firm-1', name: 'Alpha Traders' }],
      menuKeys: ['utilities', 'utilities.close-financial-year', 'reports'],
    };
    authStore.setToken('test-jwt');
    authStore.setUser(user);
    sessionStorage.setItem('taxzilla_active_firm', JSON.stringify(user.activeFirm));
    sessionStorage.setItem('taxzilla_active_firm_id', 'firm-1');

    vi.spyOn(api.auth, 'getMe').mockResolvedValue({
      user,
      activeFirm: user.activeFirm,
      firms: user.firms,
      menuKeys: user.menuKeys,
    });

    vi.spyOn(api.financialYears, 'current').mockResolvedValue({
      businessId: 'firm-1',
      firmName: 'Alpha Traders',
      currentFinancialYear: FY_2026,
      financialYears: [FY_2026, FY_2025_CLOSED],
      expiredPendingClosing: [],
      autoTransitionTriggered: false,
    });

    vi.spyOn(api.financialYears, 'summary').mockResolvedValue({
      financialYear: FY_2026,
      firmName: 'Alpha Traders',
      hasVerifiedBackup: false,
      validations: [],
      validationPassed: false,
      validationHasBlockers: false,
      transactionCount: 125,
      totalSales: 250000,
      totalPurchases: 140000,
      netProfitOrLoss: 65000,
      receivablesOutstanding: 35000,
      payablesOutstanding: 18000,
      cashAndBankBalance: 85000,
      stockValuation: 42000,
      nextFyCode: '2027-2028',
      nextFyLabel: 'FY 2027-2028',
      capabilities: {
        canView: true,
        canManageSequences: true,
        canValidateAndReport: true,
        canBackup: true,
        canRestore: true,
        canApproveOpeningBalances: true,
        canAdjustOpeningBalances: true,
        canClose: true,
        canReopen: true,
      },
    });

    vi.spyOn(api.financialYears, 'backupStatus').mockResolvedValue([]);
    vi.spyOn(api.financialYears, 'auditLogs').mockResolvedValue([]);
  });

  it('supports Card A sequence reset preview and full closing workflow steps', async () => {
    vi.spyOn(api.financialYears, 'getSequences').mockResolvedValue([
      {
        docType: 'SALE_INVOICE',
        docLabel: 'Sales Invoice',
        prefix: 'INV',
        startingNumber: 1,
        nextNumber: 1,
        paddingLength: 6,
        previousFyLastNumber: 'INV000125',
        previewNextNumber: 'INV000001',
        resetOnNewFy: true,
        active: true,
        hasConflict: false,
      },
    ]);

    vi.spyOn(api.financialYears, 'validate').mockResolvedValue({
      financialYearId: 'fy-2026',
      closingDate: '2027-03-31',
      validationPassed: true,
      hasBlockers: false,
      blockerCount: 0,
      warningCount: 1,
      passedCount: 11,
      checks: [
        { checkCode: 'LEDGER_BALANCES', checkName: 'General Ledger & Trial Balance Check', severity: 'PASS', passed: true, summary: 'Trial Balance is balanced.' },
        { checkCode: 'UNPAID_SALES_INVOICES', checkName: 'Unpaid Sales Invoices', severity: 'WARNING', passed: true, summary: '2 unpaid invoices carried forward.' },
      ],
    });

    vi.spyOn(api.financialYears, 'backup').mockResolvedValue({
      id: 'bkp-1',
      financialYearId: 'fy-2026',
      fileName: 'taxzilla_fy_2026-2027_alpha_traders.json',
      status: 'VERIFIED',
      checksumSha256: 'e'.repeat(64),
      sizeBytes: 4096,
      verified: true,
    });

    vi.spyOn(api.financialYears, 'calculateOpeningBalances').mockResolvedValue({
      financialYearId: 'fy-2027',
      targetFyCode: '2027-2028',
      targetFyLabel: 'FY 2027-2028',
      totalDebit: 162000,
      totalCredit: 162000,
      balanceDifference: 0,
      balanced: true,
      approved: false,
      netProfitTransferred: 65000,
      entries: [],
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <AuthProvider>
            <CloseFinancialYearView />
          </AuthProvider>
        </MemoryRouter>
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });

    expect(container.textContent).toContain('Close Books & Financial Year Management');
    expect(container.textContent).toContain('Restart Transaction Numbers');
    expect(container.textContent).toContain('Backup all data and start fresh.');

    // Open Card A modal and verify INV000125 -> INV000001 preview
    const seqBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Change Prefixes'));
    await act(async () => { seqBtn.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 60)); });

    expect(document.body.textContent).toContain('INV000125');
    expect(document.body.textContent).toContain('INV000001');

    const closeModalBtn = Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Cancel');
    await act(async () => { closeModalBtn.click(); });

    // Run Validation, Backup, and Opening Balances
    const valBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Run 12-Point Data Validation'));
    await act(async () => { valBtn.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(container.textContent).toContain('Trial Balance is balanced.');

    const bkpBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Generate & Verify Backup'));
    await act(async () => { bkpBtn.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(container.textContent).toContain('Integrity Verified');

    const opBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('Calculate & Verify Opening Balances'));
    await act(async () => { opBtn.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(container.textContent).toContain('FY 2027-2028');

    await act(async () => { root.unmount(); });
    container.remove();
  });

  it('switches into historical closed FY read-only mode via FinancialYearPicker and blocks edits', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <AuthProvider>
            <FinancialYearPicker />
            <ReadOnlyPageGuard isReadOnlyOverride={true} customReadOnlyMessage="Historical FY 2025-2026 is Closed (Read-Only).">
              <button type="button">Add Sale</button>
              <button type="button">Export PDF</button>
            </ReadOnlyPageGuard>
          </AuthProvider>
        </MemoryRouter>
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });

    expect(container.textContent).toContain('FY 2026-2027');

    const addBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Add Sale');
    const exportBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Export PDF');
    expect(addBtn.getAttribute('aria-disabled')).toBe('true');
    expect(exportBtn.getAttribute('aria-disabled')).toBeNull();

    await act(async () => { addBtn.click(); });
    expect(container.textContent).toContain('Historical FY 2025-2026 is Closed (Read-Only).');

    await act(async () => { root.unmount(); });
    container.remove();
  });
});
