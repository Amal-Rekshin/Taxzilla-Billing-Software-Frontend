// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CashInHandView from '../components/views/cashbank/CashInHandView';
import ChequesView from '../components/views/cashbank/ChequesView';
import LoanAccountsView from '../components/views/cashbank/LoanAccountsView';
import api, { authStore } from '../services/api';
import accountsStorage from '../utils/accountsStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => {
      await Promise.resolve();
    });
  }
};

beforeEach(() => {
  vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
  vi.spyOn(authStore, 'hasBusiness').mockReturnValue(true);
  vi.spyOn(authStore, 'getBusinessId').mockReturnValue('11111111-1111-4111-8111-111111111111');
  vi.spyOn(authStore, 'shouldSkipFirmSync').mockReturnValue(false);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('Cash & Bank views persist and fetch records from backend', () => {
  it('CashInHandView loads stored cash summary and persists Adjust Cash', async () => {
    vi.spyOn(api.accounts, 'list').mockResolvedValue([]);
    vi.spyOn(api.accounts, 'getCashInHand').mockResolvedValue({
      primaryCashAccountId: 'cash-1',
      primaryCashAccountName: 'Cash in Hand',
      cashBalance: 65,
      entries: [
        {
          id: 'pos-1',
          type: 'POS Sale',
          direction: 'IN',
          amount: 35,
          balanceAfter: 65,
          date: '2026-12-01',
          description: 'POS Sale POS-001 — Cash Sale',
          referenceNo: 'POS-001',
        },
        {
          id: 'pay-1',
          type: 'Payment-In',
          direction: 'IN',
          amount: 30,
          balanceAfter: 30,
          date: '2026-12-01',
          description: 'Cash received from Guna',
          referenceNo: 'RCPT-001',
        },
      ],
    });
    const adjustSpy = vi.spyOn(api.accounts, 'adjustCash').mockResolvedValue({
      primaryCashAccountId: 'cash-1',
      primaryCashAccountName: 'Cash in Hand',
      cashBalance: 565,
      entries: [
        {
          id: 'adj-1',
          type: 'Add Cash',
          direction: 'IN',
          amount: 500,
          balanceAfter: 565,
          date: '2026-12-01',
          description: 'Opening drawer float',
        },
      ],
    });

    act(() => root.render(<MemoryRouter><CashInHandView /></MemoryRouter>));
    await flush();

    expect(container.textContent).toContain('65');
    expect(container.textContent).toContain('POS Sale POS-001');
    expect(container.textContent).toContain('Cash received from Guna');

    const adjustBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.includes('Adjust Cash'));
    act(() => adjustBtn.click());
    await flush();

    const amountInput = container.querySelector('input[type="number"]');
    const descInput = container.querySelector('input[placeholder="Enter Description"]');
    await act(async () => {
      const numSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      numSetter.call(amountInput, '500');
      amountInput.dispatchEvent(new Event('input', { bubbles: true }));
      numSetter.call(descInput, 'Opening drawer float');
      descInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const form = container.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(adjustSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        adjustmentType: 'ADD',
        amount: 500,
        description: 'Opening drawer float',
      })
    );
    expect(container.textContent).toContain('565');
    expect(container.textContent).toContain('Opening drawer float');
  });

  it('ChequesView fetches stored cheques and persists Deposit & Mark as Cleared', async () => {
    const bankId = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
    const chqId = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
    accountsStorage.saveAccounts([]);
    vi.spyOn(api.accounts, 'list').mockResolvedValue([
      { id: bankId, name: 'HDFC Current', bankName: 'HDFC Bank', type: 'BANK', currentBalance: 10000, openingBalance: 10000 },
    ]);
    vi.spyOn(api.accounts, 'listCheques').mockResolvedValue([
      {
        id: chqId,
        sourceType: 'PAYMENT',
        type: 'Payment-In',
        partyName: 'Guna Enterprises',
        refNo: 'CHQ-9021',
        date: '2026-12-01',
        amount: 4500,
        status: 'Open',
      },
    ]);
    const depositSpy = vi.spyOn(api.accounts, 'depositCheque').mockResolvedValue({
      id: chqId,
      sourceType: 'PAYMENT',
      type: 'Payment-In',
      partyName: 'Guna Enterprises',
      refNo: 'CHQ-9021',
      date: '2026-12-01',
      amount: 4500,
      status: 'Deposited',
      bankAccountId: bankId,
      bankName: 'HDFC Current',
      depositDate: '2026-12-01',
    });

    act(() => root.render(<MemoryRouter><ChequesView /></MemoryRouter>));
    await flush();

    expect(container.textContent).toContain('Guna Enterprises');
    expect(container.textContent).toContain('CHQ-9021');
    expect(container.textContent).toContain('4,500.00');

    const depositBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Deposit');
    act(() => depositBtn.click());
    await flush();

    const select = container.querySelector('select');
    expect(select.textContent).toContain('HDFC Current');

    const confirmBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.includes('Confirm Deposit'));
    await act(async () => {
      confirmBtn.click();
    });
    await flush();

    expect(depositSpy).toHaveBeenCalledWith(
      chqId,
      expect.objectContaining({
        sourceType: 'PAYMENT',
        bankAccountId: bankId,
      })
    );
    expect(container.textContent).toContain('Deposited');
  });

  it('LoanAccountsView fetches loans from backend and displays metrics', async () => {
    vi.spyOn(api.accounts, 'list').mockResolvedValue([]);
    vi.spyOn(api.loans, 'list').mockResolvedValue([
      {
        id: 'cccccccc-3333-4333-8333-cccccccccccc',
        name: 'SBI Term Loan',
        lender: 'State Bank of India',
        accountNumber: 'LA-4401',
        sanctionedAmount: 500000,
        outstandingBalance: 350000,
        interestRate: 9.5,
        tenorMonths: 36,
        emiAmount: 16000,
        disbursedDate: '2026-12-01',
        status: 'ACTIVE',
        repayments: [],
      },
    ]);

    act(() => root.render(<MemoryRouter><LoanAccountsView /></MemoryRouter>));
    await flush();

    expect(container.textContent).toContain('SBI Term Loan');
    expect(container.textContent).toContain('State Bank of India');
    expect(container.textContent).toContain('3,50,000.00');
  });
});
