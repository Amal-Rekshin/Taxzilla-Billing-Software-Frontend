import { describe, expect, it } from 'vitest';
import {
  buildReturnPrefillRows,
  getReturnableQuantities,
  validateReturnQuantities,
} from '../utils/returnQuantities';

const invoice = {
  id: 'inv-1',
  items: [
    { itemId: 'a', item: 'Apple', qty: 10, amount: '1000', taxAmount: '180', discountAmount: '' },
    { itemId: 'b', item: 'Banana', qty: 4, amount: '400' },
  ],
};
const ret = (qtyA, status = 'Unpaid', invId = 'inv-1') => ({ originalInvoiceId: invId, status, items: [{ itemId: 'a', item: 'Apple', qty: qtyA }] });

describe('return quantities', () => {
  it('sold minus already returned (ignores cancelled returns and returns of other invoices)', () => {
    const q = getReturnableQuantities(invoice, [ret(3), ret(2, 'Cancelled'), ret(5, 'Unpaid', 'other')]);
    expect(q.get('name:apple')).toMatchObject({ sold: 10, returned: 3, available: 7 });
    expect(q.get('name:banana')).toMatchObject({ sold: 4, returned: 0, available: 4 });
  });

  it('prefill uses the remaining quantity and scales amounts proportionally', () => {
    const rows = buildReturnPrefillRows(invoice, [ret(4)]);
    const apple = rows.find((r) => r.item === 'Apple');
    expect(apple.qty).toBe('6');
    expect(apple.amount).toBe('600');
    expect(apple.taxAmount).toBe('108');
    expect(rows.find((r) => r.item === 'Banana').qty).toBe('4');
  });

  it('fully returned lines disappear from the prefill', () => {
    const full = [ret(10), { originalInvoiceId: 'inv-1', status: 'Unpaid', items: [{ itemId: 'b', item: 'Banana', qty: 4 }] }];
    expect(buildReturnPrefillRows(invoice, full)).toEqual([]);
    expect(buildReturnPrefillRows(invoice, [ret(3)]).length).toBeGreaterThan(0);
  });

  it('validation blocks returning more than sold minus returned', () => {
    expect(validateReturnQuantities([{ itemId: 'a', item: 'Apple', qty: '7' }], invoice, [ret(3)])).toEqual([]);
    const errs = validateReturnQuantities([{ itemId: 'a', item: 'Apple', qty: '8' }], invoice, [ret(3)]);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatch(/only 7 can still be returned/);
  });

  it('validation rejects items that were never on the invoice and sums repeated lines', () => {
    expect(validateReturnQuantities([{ item: 'Mango', qty: '1' }], invoice, []).join()).toMatch(/not sold/);
    expect(validateReturnQuantities([{ itemId: 'b', item: 'Banana', qty: '3' }, { itemId: 'b', item: 'Banana', qty: '2' }], invoice, []).join()).toMatch(/only 4/);
  });
});
