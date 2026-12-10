import { describe, expect, it } from 'vitest';
import { buildBankStatement } from '../utils/bankLedger';

describe('Bank statement: a cheque appears only once it has cleared', () => {
  it('leaves out open / deposited / bounced cheques (chequeInBank false) and ends at the saved balance', () => {
    const accounts = [{ id: 'b1', name: 'HDFC', balance: 1500 }];
    const paymentsIn = [
      { id: 'p1', date: '2026-12-01', amount: 1000, paymentMode: 'UPI', accountId: 'b1' },
      { id: 'p2', date: '2026-12-02', amount: 700, paymentMode: 'Cheque', accountId: 'b1', chequeInBank: true },
      { id: 'p3', date: '2026-12-03', amount: 11800, paymentMode: 'Cheque', accountId: 'b1', chequeInBank: false },
    ];
    const paymentsOut = [{ id: 'o1', date: '2026-12-04', amount: 900, paymentMode: 'Cheque', accountId: 'b1', chequeInBank: false }];
    const expenses = [
      { id: 'e1', date: '2026-12-05', amount: 200, paymentType: 'Cheque', accountId: 'b1', chequeInBank: true },
      { id: 'e2', date: '2026-12-06', amount: 1180, paymentType: 'Cheque', accountId: 'b1', chequeInBank: false },
    ];
    const rows = buildBankStatement({ accounts, account: accounts[0], paymentsIn, paymentsOut, expenses, entries: [] });
    expect(rows.map((r) => r.id)).toEqual(['in-p1', 'in-p2', 'exp-e1']);
    // Opening 0: +1,000 +700 -200 = 1,500 = the saved (and ledger) balance.
    expect(rows.map((r) => r.balance)).toEqual([1000, 1700, 1500]);
  });
});
