import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: {
      ...actual.default,
      sales: {
        ...actual.default.sales,
        createInvoice: vi.fn().mockImplementation((payload) =>
          Promise.resolve({ id: '11111111-aaaa-bbbb-cccc-000000000001', number: payload.number, total: 231, balance: 0, paidAmount: 231, status: 'PAID', type: 'SALE_INVOICE', partyName: payload.partyName, lines: [] })),
        updateInvoice: vi.fn(),
        listInvoices: vi.fn().mockResolvedValue({ content: [] }),
      },
    },
    authStore: {
      getToken: vi.fn().mockReturnValue('t'),
      getBusinessId: vi.fn().mockReturnValue('biz'),
      getUser: vi.fn().mockReturnValue({ id: 'u', accountType: 'ADMIN', roleId: 'ROLE_ADMIN' }),
      setToken: vi.fn(), setBusinessId: vi.fn(), setUser: vi.fn(), clear: vi.fn(),
    },
  };
});

import api from '../services/api';
import salesStorage, { mapFrontendVoucherToBackend } from '../utils/salesStorage';

describe('Cash sale records its payment with the invoice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    salesStorage.setSaleInvoices([]);
  });

  it('mapper: every spelling of "received" produces receivedNow (regression: POS sent receivedAmount only)', () => {
    ['received', 'paidAmount', 'receivedAmount'].forEach((field) => {
      const payload = mapFrontendVoucherToBackend({ docNo: 'POS-0009', party: 'Ravi Stores', partyId: '77777777-7777-4777-8777-777777777777', date: '23/11/2026', paymentMode: 'Cash', total: 231, [field]: 231, items: [{ name: 'X', qty: 1, price: 231 }] });
      expect(payload.receivedNow?.amount, field).toBe(231);
      expect(payload.paymentMode).toBe('CASH');
    });
  });

  it('mapper: no money received -> CREDIT, no receivedNow', () => {
    const payload = mapFrontendVoucherToBackend({ docNo: 'INV-1', party: 'A', partyId: '77777777-7777-4777-8777-777777777777', date: '23/11/2026', paymentMode: 'Credit', total: 100, items: [{ name: 'X', qty: 1, price: 100 }] });
    expect(payload.receivedNow).toBeNull();
    expect(payload.paymentMode).toBe('CREDIT');
  });

  it('POS sale: the invoice sent to the backend carries the money received (capped at total, change excluded)', async () => {
    await salesStorage.savePosSale({
      billNo: 'POS-0009', billDate: '23/11/2026', billTime: '12:00 PM', customerName: 'Ravi Stores', partyId: '77777777-7777-4777-8777-777777777777',
      paymentMode: 'Cash', totalAmount: 231, amountReceived: 500,
      items: [{ itemName: 'X', qty: 1, priceWithoutTax: 231, total: 231 }],
    });
    expect(api.sales.createInvoice).toHaveBeenCalledTimes(1);
    const sent = api.sales.createInvoice.mock.calls[0][0];
    expect(sent.receivedNow).toEqual({ amount: 231, mode: 'CASH' });
    expect(sent.paymentMode).toBe('CASH');
  });
});
