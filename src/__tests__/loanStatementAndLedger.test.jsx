// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LedgerTrialBalancePanel from '../components/views/reports/LedgerTrialBalancePanel';
import LoanStatementReportView from '../components/views/reports/LoanStatementReportView';
import api, { authStore } from '../services/api';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const LOAN_A = '11111111-2222-4333-8444-555555555555';
const LOAN_B = '66666666-7777-4888-9999-000000000000';

let container;
let root;

beforeEach(() => {
  vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
  vi.spyOn(authStore, 'hasBusiness').mockReturnValue(true);
  vi.spyOn(authStore, 'getBusinessId').mockReturnValue('0f6b3a52-8a3e-4d6f-9d0a-6c1f2e3d4b5a');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const flush = async () => {
  for (let i = 0; i < 5; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => { await Promise.resolve(); });
  }
};

const statement = (over = {}) => ({
  loanAccountId: LOAN_A, loanName: 'HDFC Term Loan', lender: 'HDFC Bank', accountNumber: 'LA-77',
  from: '2026-02-01', to: '2026-02-28',
  openingBalance: 55000, totalIncreases: 0, totalRepaid: 5000, totalRepaymentsReversed: 0, closingBalance: 50000,
  outstandingBalance: 50000, reconciled: true,
  entries: [{ date: '2026-02-20', type: 'REPAYMENT', description: 'Repayment', increase: 0, decrease: 5000, balance: 50000,
    referenceNo: 'FEB-EMI', paidFromAccountName: 'HDFC Current A/c', postingStatus: 'POSTED' }],
  ...over,
});

describe('Loan Statement report reads the firm\'s real loans from the server', () => {
  it('lists the loans, loads the chosen loan\'s statement for the period and shows server totals', async () => {
    vi.spyOn(api.loanStatements, 'list').mockResolvedValue([
      { id: LOAN_A, name: 'HDFC Term Loan', lender: 'HDFC Bank' },
      { id: LOAN_B, name: 'SBI Car Loan', lender: 'SBI' },
    ]);
    const get = vi.spyOn(api.loanStatements, 'get').mockResolvedValue(statement());

    act(() => root.render(<MemoryRouter><LoanStatementReportView /></MemoryRouter>));
    await flush();

    expect(get).toHaveBeenCalled();
    const [loanId, range] = get.mock.calls.at(-1);
    expect(loanId).toBe(LOAN_A);
    expect(range.from).toMatch(/^\d{4}-\d{2}-\d{2}$/); // ISO dates go to the API
    expect(range.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const options = [...container.querySelectorAll('select[aria-label="Loan account"] option')].map((o) => o.textContent);
    expect(options.join('|')).toContain('HDFC Term Loan');
    expect(options.join('|')).toContain('SBI Car Loan');

    expect(container.querySelector('[data-testid="loan-statement-opening"]').textContent).toContain('55,000.00');
    const rows = container.querySelectorAll('[data-testid="loan-statement-row"]');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('FEB-EMI');
    expect(rows[0].textContent).toContain('HDFC Current A/c');
    const summary = container.querySelector('[data-testid="loan-statement-summary"]').textContent;
    expect(summary).toContain('50,000.00');
    expect(summary).toContain('Matches the recorded outstanding balance');
    // No demo data is left in the report.
    expect(container.textContent).not.toMatch(/Add Loan|Interest Paid/i);

    // Choosing another loan asks the server for that loan.
    const select = container.querySelector('select[aria-label="Loan account"]');
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(select, LOAN_B);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush();
    expect(get.mock.calls.at(-1)[0]).toBe(LOAN_B);
  });

  it('shows an empty state when the firm has no loans and never invents rows', async () => {
    vi.spyOn(api.loanStatements, 'list').mockResolvedValue([]);
    const get = vi.spyOn(api.loanStatements, 'get');
    act(() => root.render(<MemoryRouter><LoanStatementReportView /></MemoryRouter>));
    await flush();
    expect(get).not.toHaveBeenCalled();
    expect(container.textContent).toContain('No loan accounts in this firm yet.');
    expect(container.querySelectorAll('[data-testid="loan-statement-row"]')).toHaveLength(0);
  });

  it('reports a server error with a retry instead of failing silently', async () => {
    vi.spyOn(api.loanStatements, 'list').mockResolvedValue([{ id: LOAN_A, name: 'HDFC Term Loan' }]);
    const get = vi.spyOn(api.loanStatements, 'get').mockRejectedValueOnce(new Error('Loan account not found'))
      .mockResolvedValue(statement());
    act(() => root.render(<MemoryRouter><LoanStatementReportView /></MemoryRouter>));
    await flush();
    expect(container.textContent).toContain('Loan account not found');
    const retry = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Retry');
    await act(async () => retry.click());
    await flush();
    expect(get.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('[data-testid="loan-statement-row"]')).toHaveLength(1);
  });
});

describe('General ledger trial balance panel', () => {
  it('shows each posted account on its debit or credit side and confirms the totals agree', async () => {
    const tb = vi.spyOn(api.ledger, 'trialBalance').mockResolvedValue({
      asOf: '2026-03-31', balanced: true, totalDebit: 100000, totalCredit: 100000,
      accounts: [
        { accountKey: 'name:opening balance equity', accountName: 'Opening Balance Equity', balance: 100000 },
        { accountKey: `loan:${LOAN_A}`, accountName: 'Loan: HDFC Term Loan', balance: -85000 },
        { accountKey: 'acct:x', accountName: 'Cash in Hand', cashBankAccountId: 'x', balance: -15000 },
        { accountKey: 'name:suspense', accountName: 'Suspense', balance: 0 },
      ],
    });
    act(() => root.render(<LedgerTrialBalancePanel asOf="31/03/2026" />));
    await flush();

    expect(tb).toHaveBeenCalledWith({ asOf: '2026-03-31' });
    expect(container.querySelectorAll('[data-testid="ledger-tb-row"]')).toHaveLength(3); // zero balances hidden
    expect(container.querySelector('[data-testid="ledger-total-debit"]').textContent).toBe('1,00,000.00');
    expect(container.querySelector('[data-testid="ledger-total-credit"]').textContent).toBe('1,00,000.00');
    expect(container.querySelector('[data-testid="ledger-balanced"]').textContent).toContain('Debits equal credits');
    expect(container.textContent).toContain('(cash / bank)');
  });

  it('shows a difference instead of hiding it', async () => {
    vi.spyOn(api.ledger, 'trialBalance').mockResolvedValue({
      accounts: [{ accountKey: 'a', accountName: 'A', balance: 10 }, { accountKey: 'b', accountName: 'B', balance: -9 }],
    });
    act(() => root.render(<LedgerTrialBalancePanel asOf="31/03/2026" />));
    await flush();
    expect(container.querySelector('[data-testid="ledger-balanced"]').textContent).toContain('Out of balance by ₹ 1.00');
  });
});
