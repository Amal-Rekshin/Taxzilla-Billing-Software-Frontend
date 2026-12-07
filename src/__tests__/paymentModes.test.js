import { describe, expect, it } from 'vitest';
import { mapFrontendVoucherToBackend } from '../utils/salesStorage';
import {
  encodeBankAccountMode,
  extractAccountIdFromPaymentMode,
  formatBankAccountLabel,
  paymentModeLabel,
  pickAccountForMode,
  settlesThroughBank,
  toPaymentCode,
  toPaymentModeCode,
} from '../utils/paymentModes';

describe('paymentModes', () => {
  it('maps every UI label to the backend code', () => {
    expect(toPaymentModeCode('Cash')).toBe('CASH');
    expect(toPaymentModeCode('Bank Transfer')).toBe('BANK_TRANSFER');
    expect(toPaymentModeCode('Bank')).toBe('BANK_TRANSFER');
    expect(toPaymentModeCode('Net Banking')).toBe('NET_BANKING');
    expect(toPaymentModeCode('UPI / QR')).toBe('UPI');
    expect(toPaymentModeCode('UPI_DIRECT')).toBe('UPI');
    expect(toPaymentModeCode('Card')).toBe('CARD');
    expect(toPaymentModeCode('Cheque')).toBe('CHEQUE');
    expect(toPaymentModeCode('Credit')).toBe('CREDIT');
    expect(toPaymentModeCode('')).toBeNull();
  });

  it('maps backend codes back to the dropdown labels', () => {
    expect(paymentModeLabel('BANK_TRANSFER')).toBe('Bank Transfer');
    expect(paymentModeLabel('NET_BANKING')).toBe('Net Banking');
    expect(paymentModeLabel('UPI')).toBe('UPI');
    expect(paymentModeLabel('CARD')).toBe('Card');
    expect(paymentModeLabel(null, 'Credit')).toBe('Credit');
  });

  it('never records an actual payment as CREDIT', () => {
    expect(toPaymentCode('Credit')).toBe('CASH');
    expect(toPaymentCode(undefined)).toBe('CASH');
  });

  it('routes non-cash modes to a bank account', () => {
    const accounts = [
      { id: '11111111-1111-1111-1111-111111111111', type: 'CASH' },
      { id: '22222222-2222-2222-2222-222222222222', type: 'BANK' },
    ];
    expect(settlesThroughBank('UPI')).toBe(true);
    expect(pickAccountForMode(accounts, 'UPI').type).toBe('BANK');
    expect(pickAccountForMode(accounts, 'Card').type).toBe('BANK');
    expect(pickAccountForMode(accounts, 'Cash').type).toBe('CASH');
    expect(pickAccountForMode([accounts[0]], 'Cheque').type).toBe('CASH');
  });

  it('sends the chosen invoice payment mode instead of falling back to CASH', () => {
    const base = { invoiceNo: 'INV-1', date: '20/11/2026', partyName: 'Walk-in', partyId: '77777777-7777-4777-8777-777777777777', items: [] };
    expect(mapFrontendVoucherToBackend({ ...base, paymentType: 'Bank Transfer', received: 100 }).receivedNow.mode).toBe('BANK_TRANSFER');
    expect(mapFrontendVoucherToBackend({ ...base, paymentType: 'Net Banking', received: 100 }).receivedNow.mode).toBe('NET_BANKING');
    expect(mapFrontendVoucherToBackend({ ...base, paymentType: 'Credit', received: 0 }).paymentMode).toBe('CREDIT');
  });

  it('supports selecting a specific bank account as the payment mode and forwards accountId', () => {
    const bank1 = '22222222-2222-2222-2222-222222222222';
    const bank2 = '33333333-3333-3333-3333-333333333333';
    const encoded = encodeBankAccountMode(bank2);
    expect(encoded).toBe(`BANK_ACC:${bank2}`);
    expect(extractAccountIdFromPaymentMode(encoded)).toBe(bank2);
    expect(toPaymentModeCode(encoded)).toBe('BANK_TRANSFER');
    expect(toPaymentCode(encoded)).toBe('BANK_TRANSFER');
    expect(settlesThroughBank(encoded)).toBe(true);

    const accounts = [
      { id: '11111111-1111-1111-1111-111111111111', type: 'CASH', name: 'Cash' },
      { id: bank1, type: 'BANK', bank: 'HDFC Bank', acNo: '1234567890' },
      { id: bank2, type: 'BANK', bank: 'ICICI Bank', acNo: '9876543210' },
    ];
    expect(pickAccountForMode(accounts, encoded)?.id).toBe(bank2);
    expect(formatBankAccountLabel(accounts[1])).toBe('HDFC Bank (7890)');
    expect(paymentModeLabel(encoded, 'Cash', accounts)).toBe('ICICI Bank (3210)');

    const mapped = mapFrontendVoucherToBackend({
      invoiceNo: 'INV-2',
      date: '20/11/2026',
      partyName: 'Walk-in',
      partyId: '77777777-7777-4777-8777-777777777777',
      paymentMode: encoded,
      received: 250,
      items: [],
    });
    expect(mapped.paymentMode).toBe('BANK_TRANSFER');
    expect(mapped.receivedNow.mode).toBe('BANK_TRANSFER');
    expect(mapped.receivedNow.accountId).toBe(bank2);
  });
});
