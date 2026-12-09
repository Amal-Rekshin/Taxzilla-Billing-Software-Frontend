// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ExpenseAttachmentsPanel, {
  commitExpenseAttachments,
  emptyAttachmentDraft,
  validateAttachmentFile,
} from '../components/views/reports/ExpenseAttachmentsPanel';
import api, { authStore } from '../services/api';
import { accountsStorage, mapBackendLoan } from '../utils/accountsStorage';
import journalStorage, { LEGACY_SAMPLE_VOUCHER_IDS, mapBackendJournalEntry } from '../utils/journalStorage';
import { readPaymentDiscount } from '../utils/salesStorage';

const FIRM = '0f6b3a52-8a3e-4d6f-9d0a-6c1f2e3d4b5a';
const LOAN_ID = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';
const EXPENSE_ID = 'aa1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e40';

beforeEach(() => {
  vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
  vi.spyOn(authStore, 'hasBusiness').mockReturnValue(true);
  vi.spyOn(authStore, 'getBusinessId').mockReturnValue(FIRM);
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const backendLoan = (over = {}) => ({
  id: LOAN_ID, name: 'HDFC Term Loan', lender: 'HDFC Bank', accountNumber: 'LA-77', sanctionedAmount: 500000,
  outstandingBalance: 434000, interestRate: 9.5, tenorMonths: 36, emiAmount: 16000, disbursedDate: '2026-04-01',
  status: 'ACTIVE', notes: 'Machinery', repayments: [{ id: 'r1', amount: 16000, repaymentDate: '2026-05-05', referenceNo: 'EMI-1', notes: 'May', balanceAfter: 434000 }],
  ...over,
});

describe('Loan accounts are stored on the server', () => {
  it('maps every saved field for the edit form', () => {
    expect(mapBackendLoan(backendLoan())).toMatchObject({
      id: LOAN_ID, name: 'HDFC Term Loan', bank: 'HDFC Bank', acNo: 'LA-77', loanAmount: 500000, balance: 434000,
      interestRate: '9.5%', tenorMonths: 36, emiAmount: 16000, disbursedDate: '01/04/2026', status: 'ACTIVE', notes: 'Machinery',
    });
    expect(mapBackendLoan(backendLoan()).repayments[0]).toMatchObject({ amount: 16000, date: '05/05/2026', refNo: 'EMI-1', balanceAfter: 434000 });
  });

  it('create / edit / repay / delete go through the API with the right payloads; the cache follows the server', async () => {
    const create = vi.spyOn(api.loans, 'create').mockResolvedValue(backendLoan({ repayments: [] }));
    const update = vi.spyOn(api.loans, 'update').mockResolvedValue(backendLoan({ name: 'Renamed', outstandingBalance: 0, status: 'CLOSED' }));
    const repay = vi.spyOn(api.loans, 'addRepayment').mockResolvedValue(backendLoan({ outstandingBalance: 418000 }));
    const del = vi.spyOn(api.loans, 'delete').mockResolvedValue(null);

    await accountsStorage.addLoanAccount({ name: 'HDFC Term Loan', bank: 'HDFC Bank', acNo: 'LA-77', loanAmount: 500000, balance: 434000,
      interestRate: '9.5%', tenorMonths: '36', emiAmount: 16000, disbursedDate: '01/04/2026', notes: 'Machinery' });
    expect(create.mock.calls[0][0]).toEqual({ name: 'HDFC Term Loan', lender: 'HDFC Bank', accountNumber: 'LA-77', sanctionedAmount: 500000,
      outstandingBalance: 434000, interestRate: 9.5, tenorMonths: 36, emiAmount: 16000, disbursedDate: '2026-04-01', notes: 'Machinery' });

    await accountsStorage.updateLoanAccount(LOAN_ID, { name: 'Renamed', balance: 0 });
    expect(update.mock.calls[0][1]).toMatchObject({ name: 'Renamed', outstandingBalance: 0, sanctionedAmount: 500000, lender: 'HDFC Bank' });
    expect(accountsStorage.getLoanAccounts()[0]).toMatchObject({ name: 'Renamed', status: 'CLOSED' });

    const syncAccounts = vi.spyOn(accountsStorage, 'syncFromBackend').mockResolvedValue([]);
    const BANK = '3b9e1c2d-4f5a-4b6c-8d7e-9f0a1b2c3d4e';
    const res = await accountsStorage.recordLoanRepayment(LOAN_ID, { amount: '16000', date: '05/06/2026', refNo: 'EMI-2', paidFromAccountId: BANK });
    expect(repay.mock.calls[0][1]).toMatchObject({ amount: 16000, repaymentDate: '2026-06-05', referenceNo: 'EMI-2', paidFromAccountId: BANK });
    expect(res.balance).toBe(418000);
    expect(syncAccounts).toHaveBeenCalled(); // the bank balance changed on the server
    await expect(accountsStorage.recordLoanRepayment(LOAN_ID, { amount: 0, paidFromAccountId: BANK })).rejects.toThrow(/greater than zero/);
    await expect(accountsStorage.recordLoanRepayment(LOAN_ID, { amount: 100 })).rejects.toThrow(/cash or bank/);
    // Item 5: the interest part of an EMI is sent separately (an expense; only the rest reduces the loan)
    await expect(accountsStorage.recordLoanRepayment(LOAN_ID, { amount: 100, interestAmount: 150, paidFromAccountId: BANK })).rejects.toThrow(/Interest cannot be more/);
    expect(repay.mock.calls[0][1]).not.toHaveProperty('interestAmount');
    expect(repay).toHaveBeenCalledTimes(1);
    await accountsStorage.recordLoanRepayment(LOAN_ID, { amount: '16000', interestAmount: '3400', paidFromAccountId: BANK });
    expect(repay.mock.calls[1][1]).toMatchObject({ amount: 16000, interestAmount: 3400 });

    const reverse = vi.spyOn(api.loans, 'reverseRepayment').mockResolvedValue(backendLoan({ outstandingBalance: 434000,
      repayments: [{ id: 'r2', amount: 16000, repaymentDate: '2026-06-05', reversedAt: '2026-06-06T10:00:00Z', reversalReason: 'Bounced' }] }));
    const reversed = await accountsStorage.reverseLoanRepayment(LOAN_ID, 'r2', 'Bounced');
    expect(reverse).toHaveBeenCalledWith(LOAN_ID, 'r2', 'Bounced');
    expect(reversed.balance).toBe(434000);
    expect(reversed.repayments[0]).toMatchObject({ reversedAt: '2026-06-06T10:00:00Z', reversalReason: 'Bounced' });

    await accountsStorage.deleteLoanAccount(LOAN_ID);
    expect(del).toHaveBeenCalledWith(LOAN_ID);
    expect(accountsStorage.getLoanAccounts().some((l) => l.id === LOAN_ID)).toBe(false);
  });

  it('a refused edit leaves the cached loan unchanged and reports the error', async () => {
    vi.spyOn(api.loans, 'list').mockResolvedValue([backendLoan()]);
    await accountsStorage.syncLoanAccounts();
    vi.spyOn(api.loans, 'update').mockRejectedValue(new Error('Loan name is required'));
    await expect(accountsStorage.updateLoanAccount(LOAN_ID, { name: '' })).rejects.toThrow('Loan name is required');
    expect(accountsStorage.getLoanAccounts()[0].name).toBe('HDFC Term Loan');
  });
});

describe('Journal entries are stored on the server; browser vouchers are moved once', () => {
  const key = `taxzilla_journal_vouchers_${FIRM}`;
  const own = {
    id: 'jv_1732960000000_ab12', voucherNo: 'JV-005', entryDate: '20/11/2026', type: 'General', narration: 'Rent',
    rows: [{ account: 'Rent Expense', type: 'Debit', debitAmount: 15000 }, { account: 'Bank Account', type: 'Credit', creditAmount: 15000 }],
  };
  const sample = { id: 'jv_seed_1', voucherNo: 'JV-001', rows: [{ account: 'Cash', type: 'Debit', amount: 4 }, { account: 'Sales Account', type: 'Credit', amount: 4 }] };

  it('uploads the firm\'s own browser vouchers (not the demo samples), then loads from the server', async () => {
    window.localStorage.setItem(key, JSON.stringify([sample, own]));
    const create = vi.spyOn(api.journal, 'create').mockResolvedValue({ id: 'x' });
    vi.spyOn(api.journal, 'list').mockResolvedValue([{ id: 'srv1', voucherNo: 'JV-005', entryDate: '2026-11-20', voucherType: 'General',
      narration: 'Rent', totalAmount: 15000, lines: [{ id: 'l1', account: 'Rent Expense', debitAmount: 15000, creditAmount: 0 }, { id: 'l2', account: 'Bank Account', debitAmount: 0, creditAmount: 15000 }] }]);

    const entries = await journalStorage.syncFromServer();

    expect(LEGACY_SAMPLE_VOUCHER_IDS.has('jv_seed_1')).toBe(true);
    expect(create).toHaveBeenCalledTimes(1); // the sample is not uploaded
    expect(create.mock.calls[0][0]).toMatchObject({
      voucherNo: 'JV-005', clientRef: 'jv_1732960000000_ab12', entryDate: '2026-11-20', narration: 'Rent',
      lines: [{ account: 'Rent Expense', debitAmount: 15000, creditAmount: 0 }, { account: 'Bank Account', debitAmount: 0, creditAmount: 15000 }],
    });
    expect(window.localStorage.getItem(key)).toBeNull();
    expect(entries[0]).toMatchObject({ id: 'srv1', voucherNo: 'JV-005', entryDate: '20/11/2026', type: 'General', totalAmount: 15000 });
    expect(entries[0].rows.map((r) => r.type)).toEqual(['Debit', 'Credit']);
  });

  it('keeps vouchers that could not be uploaded in the browser and reports them', async () => {
    window.localStorage.setItem(key, JSON.stringify([own]));
    vi.spyOn(api.journal, 'create').mockRejectedValue(new Error('Voucher number JV-005 is already used in this firm'));
    vi.spyOn(api.journal, 'list').mockResolvedValue([]);
    await journalStorage.syncFromServer();
    expect(JSON.parse(window.localStorage.getItem(key))).toHaveLength(1);
    expect(journalStorage.getMigrationIssues()[0]).toContain('JV-005');
  });

  it('maps a server voucher for the edit form', () => {
    const e = mapBackendJournalEntry({ id: 'j', voucherNo: 'JV-9', batch: '1101', entryDate: '2026-01-31', effectiveDate: '2026-02-01',
      referenceNo: 'R1', accountingCompany: '10 - CORPORATE', lines: [{ id: 'a', seq: '01', accountNumber: '1010-000', account: 'Cash', debitAmount: 5, creditAmount: 0 }] });
    expect(e).toMatchObject({ batch: '1101', entryDate: '31/01/2026', effectiveDate: '01/02/2026', referenceNo: 'R1', accountingCompany: '10 - CORPORATE' });
    expect(e.rows[0]).toMatchObject({ seq: '01', accountNumber: '1010-000', account: 'Cash', type: 'Debit', debitAmount: 5 });
  });
});

describe('Payment discounts are a structured field', () => {
  it('reads the discountAmount field, and the old notes marker only as a fallback', () => {
    expect(readPaymentDiscount({ discountAmount: 75, notes: 'Bill 12' })).toEqual({ discount: 75, notes: 'Bill 12' });
    expect(readPaymentDiscount({ notes: 'Bill 13 [Discount: ₹30]' })).toEqual({ discount: 30, notes: 'Bill 13' });
    expect(readPaymentDiscount({ discountAmount: 0, notes: 'plain' })).toEqual({ discount: 0, notes: 'plain' });
  });
});

describe('Expense attachments', () => {
  const file = (name, type, size = 10) => new File([new Uint8Array(size)], name, { type });

  it('accepts images and PDFs up to 5 MB only', () => {
    expect(validateAttachmentFile(file('r.png', 'image/png'))).toBeNull();
    expect(validateAttachmentFile(file('bill.pdf', 'application/pdf'))).toBeNull();
    expect(validateAttachmentFile(file('tool.exe', 'application/x-msdownload'))).toMatch(/only PNG/);
    expect(validateAttachmentFile(file('big.pdf', 'application/pdf', 5 * 1024 * 1024 + 1))).toMatch(/5 MB/);
  });

  it('on save: removes only the attachments marked for removal and uploads the new files', async () => {
    const del = vi.spyOn(api.expenses.attachments, 'delete').mockResolvedValue(null);
    const up = vi.spyOn(api.expenses.attachments, 'upload').mockResolvedValueOnce({ id: 'n1' }).mockRejectedValueOnce(new Error('too big'));
    const draft = { ...emptyAttachmentDraft(), saved: [{ id: 'keep' }, { id: 'gone', fileName: 'old.pdf' }], removedIds: ['gone'],
      pending: [file('a.png', 'image/png'), file('b.pdf', 'application/pdf')] };
    const { failed } = await commitExpenseAttachments(EXPENSE_ID, draft);
    expect(del).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledWith(EXPENSE_ID, 'gone');
    expect(up).toHaveBeenCalledTimes(2);
    expect(failed).toEqual(['b.pdf (not uploaded: too big)']);
  });

  it('editing an expense loads its saved attachments; removing one only marks it until save', async () => {
    vi.spyOn(api.expenses.attachments, 'list').mockResolvedValue([{ id: 'a1', fileName: 'receipt.png', contentType: 'image/png', sizeBytes: 2048 }]);
    const del = vi.spyOn(api.expenses.attachments, 'delete');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    let draft = emptyAttachmentDraft();
    const Host = () => {
      const [d, setD] = React.useState(draft);
      draft = d;
      return <ExpenseAttachmentsPanel expenseId={EXPENSE_ID} draft={d} onChange={(fn) => setD((prev) => fn(prev))} />;
    };
    await act(async () => { root.render(<Host />); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(container.querySelectorAll('[data-testid="expense-attachment-saved"]')).toHaveLength(1);
    expect(container.textContent).toContain('receipt.png');

    await act(async () => { container.querySelector('[aria-label="Remove receipt.png"]').click(); });
    expect(draft.removedIds).toEqual(['a1']);
    expect(del).not.toHaveBeenCalled(); // nothing deleted until the expense is saved
    act(() => root.unmount());
    container.remove();
  });
});
