// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RecycleBinView from '../components/views/utilities/RecycleBinView';
import * as AuthModule from '../context/AuthContext';
import { formatDateDisplay } from '../utils/dateUtils';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('RecycleBinView Filters & Functionality', () => {
  const todayDisplay = formatDateDisplay(new Date());

  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(AuthModule, 'useAuth').mockReturnValue({
      user: { id: 'sa-1', name: 'Amal Rekshin A', accountType: 'SUPER_ADMIN' },
      firms: [
        { id: 'f-1', name: 'Amal Rekshin A Space' },
        { id: 'f-2', name: 'Branch B' },
      ],
      activeFirm: { id: 'f-1', name: 'Amal Rekshin A Space' },
      hasMenuAccess: () => true,
      hasPermission: () => true,
    });
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('filters by deleted date vs txn date, firm, normalized txnType, combined search, and resets cleanly', async () => {
    const sampleBin = [
      {
        id: 'tx-1',
        date: '15/10/2026', // Older transaction date
        refNo: 'INV-101',
        partyName: 'Guna Traders',
        txnType: 'SALE_INVOICE',
        paymentType: 'Cash',
        amount: '₹ 270.00',
        numericAmount: 270,
        firm: 'Amal Rekshin A Space',
        deletedOn: todayDisplay, // Deleted this month / today
      },
      {
        id: 'tx-2',
        date: todayDisplay,
        refNo: 'BILL-202',
        partyName: 'Beta Supplier',
        txnType: 'Purchase',
        paymentType: 'Credit',
        amount: '₹ 500.00',
        numericAmount: 500,
        firm: 'Branch B',
        deletedOn: todayDisplay,
      },
      {
        id: 'tx-3',
        date: '10/09/2026',
        refNo: 'PF-303',
        partyName: 'Gamma Corp',
        txnType: 'Proforma',
        paymentType: 'Credit',
        amount: '₹ 1,000.00',
        numericAmount: 1000,
        firm: 'Amal Rekshin A Space',
        deletedOn: '12/09/2026', // Deleted earlier month
      },
    ];
    sessionStorage.setItem('taxzilla_recycle_bin', JSON.stringify(sampleBin));

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <RecycleBinView />
        </MemoryRouter>
      );
    });

    // Default: This Month + By Deleted Date -> shows tx-1 (deleted today despite Oct txn date) & tx-2, hides tx-3 (Sept deleted)
    expect(container.textContent).toContain('INV-101');
    expect(container.textContent).toContain('BILL-202');
    expect(container.textContent).not.toContain('PF-303');

    // Switch Date Field to By Txn Date -> tx-1 (Oct txn date) hides under This Month
    const dateFieldSelect = container.querySelector('select[aria-label="Date filter field"]');
    expect(dateFieldSelect).toBeTruthy();
    await act(async () => {
      dateFieldSelect.value = 'date';
      dateFieldSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.textContent).not.toContain('INV-101');
    expect(container.textContent).toContain('BILL-202');

    // Switch Date Preset to All Time -> all 3 visible including Proforma
    const presetSelect = container.querySelector('select[aria-label="Date preset"]');
    await act(async () => {
      presetSelect.value = 'All Time';
      presetSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.textContent).toContain('INV-101');
    expect(container.textContent).toContain('BILL-202');
    expect(container.textContent).toContain('PF-303');

    // Firm filter includes assigned firms ('Amal Rekshin A Space', 'Branch B') and filters cleanly
    const firmSelect = container.querySelector('select[aria-label="Firm filter"]');
    expect(firmSelect.textContent).toContain('Amal Rekshin A Space');
    expect(firmSelect.textContent).toContain('Branch B');
    await act(async () => {
      firmSelect.value = 'Amal Rekshin A Space';
      firmSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.textContent).toContain('INV-101');
    expect(container.textContent).toContain('PF-303');
    expect(container.textContent).not.toContain('BILL-202');

    // Type filter matches 'Sale' against 'SALE_INVOICE' and includes Proforma/Purchase Return/Expense
    const typeSelect = container.querySelector('select[aria-label="Transaction type filter"]');
    expect(typeSelect.textContent).toContain('Proforma');
    expect(typeSelect.textContent).toContain('Purchase Return');
    await act(async () => {
      typeSelect.value = 'Sale';
      typeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.textContent).toContain('INV-101');
    expect(container.textContent).not.toContain('PF-303');

    // Reset Filters restores default state cleanly
    const resetBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Reset Filters')
    );
    expect(resetBtn).toBeTruthy();
    await act(async () => {
      resetBtn.click();
    });
    expect(container.textContent).toContain('INV-101');
    expect(container.textContent).toContain('BILL-202');
    expect(container.textContent).not.toContain('PF-303');

    await act(async () => root.unmount());
    container.remove();
  });
});
